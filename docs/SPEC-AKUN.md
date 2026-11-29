# SPEC — Akun, Kuota, dan Panel Admin (NaoVert 1.0.0)

Status: **DRAF untuk persetujuan**. Belum ada implementasi.
Pemilik: Hermes Prime. Pelaksana usul: Hermes Fullstack + Hermes Prime Ops.
Verifikator: Hermes Quality.

## 1. Masalah

Situs punya pembayaran QRIS tapi tidak punya akun. Akibatnya tidak ada cara
mengetahui siapa yang sudah membayar, berapa perangkat yang dipakai satu pembeli,
dan siapa yang menyalahgunakan uji coba gratis.

## 1b. Keputusan yang SUDAH DIAMBIL (default leader, 2026-11-29)

Empat pertanyaan di §2 dijawab dengan default berikut supaya pekerjaan bisa jalan.
Semua bisa diubah nanti, tapi skema dibangun di atas ini.

**D2.1 "Akun kedua" = perangkat, bukan email.** Akun pertama yang mendaftar dari
sebuah perangkat mendapat jatah gratis; akun berikutnya dari perangkat yang sama
tidak. Alasannya: email mudah dibuat ulang, perangkat tidak. Konsekuensi jujur:
satu orang dengan dua laptop tetap dapat dua jatah — itu batas yang saya terima
daripada memblokir pengguna sah yang berganti perangkat.

**D2.2 Syarat = akun Google apa pun + lisensi NaoVert aktif.** Kata "Google
premium" TIDAK dipakai, karena tidak ada API yang bisa memeriksanya. Yang
diperiksa hanya: (a) token Google valid, (b) `profiles.plan` bukan `free` dan
`plan_until > now()`. Situs tidak boleh menjanjikan yang tidak bisa ditegakkan.

**D2.3 Kuota dihitung di server, cache 24 jam di aplikasi.** Server yang
memutuskan; aplikasi menyimpan jawaban terakhir dan menolak hanya bila cache
sudah menyatakan habis. Konversi tetap jalan saat internet putus selama jatah
hari itu belum habis menurut cache.

**D2.4 Suspend dengan tenggang.** Dua perangkat **bersamaan** (keduanya aktif
dalam 24 jam terakhir) memicu `suspended = true`. Berganti perangkat sekali
dalam sehari tidak memicu suspend. Admin bisa membatalkan suspend manual.

**D2.5 Tanpa login = 5 berkas per hari per instalasi**, dicatat lokal di
`%APPDATA%\NaoVert\usage.json`, tidak dikirim ke mana pun. Login membuka jatah
yang sama tetapi lintas perangkat.

## 2. Keputusan yang dibutuhkan lebih dulu

**D2.1 Batas percobaan gratis.** Permintaan awal: 5 berkas per hari, dan akun
kedua ke atas tidak dapat jatah gratis. Yang perlu diputuskan: dasar penentuan
"akun kedua" — email? perangkat? keduanya? Ini menentukan skema dan tidak bisa
diubah setelah ada data.

**D2.2 "Google premium".** Tidak ada API Google yang memberi tahu apakah sebuah
akun berlangganan Google One. Yang bisa diperiksa hanya domain email
(`@gmail.com` vs domain lain). Usul: ganti syarat menjadi **"akun Google apa pun
+ lisensi NaoVert aktif"**, karena itulah yang benar-benar bisa ditegakkan.

**D2.3 Sumber kebenaran kuota.** Dihitung di server (aman, tapi aplikasi harus
online) atau di aplikasi (bisa offline, tapi bisa diakali). Usul: server, dengan
cache 24 jam di aplikasi supaya konversi tetap jalan saat internet putus.

**D2.4 Suspend otomatis.** Dua perangkat pada satu akun → suspend. Yang perlu
diputuskan: suspend langsung, atau beri tenggang (mis. 3 perangkat berpindah
dalam 24 jam baru suspend) supaya pengguna yang ganti laptop tidak terblokir.

## 3. Skema usulan (Supabase, Postgres)

```sql
-- profil, satu baris per akun Google
profiles(
  id uuid pk references auth.users,
  email text not null,
  created_at timestamptz default now(),
  plan text not null default 'free',      -- free | monthly | yearly
  plan_until timestamptz,
  suspended boolean not null default false,
  suspended_reason text,
  is_first_account boolean not null default false  -- D2.1
)

-- perangkat yang pernah dipakai akun
devices(
  id uuid pk,
  profile_id uuid references profiles,
  fingerprint text not null,              -- hash, bukan hardware id mentah
  first_seen timestamptz,
  last_seen timestamptz,
  unique(profile_id, fingerprint)
)

-- pemakaian harian, satu baris per akun per hari
usage(
  profile_id uuid references profiles,
  day date,
  files_converted int not null default 0,
  primary key (profile_id, day)
)

-- pesanan & lisensi (melengkapi tabel pesanan yang sudah ada)
licences(
  id uuid pk,
  profile_id uuid references profiles,
  order_id text,
  plan text,
  issued_at timestamptz,
  expires_at timestamptz,
  revoked boolean default false
)
```

Aturan yang ditegakkan di **database**, bukan di UI:

- `usage` hanya boleh naik; batas 5 dicek oleh fungsi `SECURITY DEFINER`
  `consume_quota(profile_id)` yang mengembalikan sisa jatah atau menolak.
- `devices` dengan `count(distinct fingerprint) > 1` untuk satu profil memicu
  `suspended = true` lewat trigger (atau job harian, sesuai D2.4).
- `profiles.plan_until < now()` dianggap `free` saat dibaca; tidak ada job yang
  perlu jalan agar akun kedaluwarsa.

## 4. Alur aplikasi desktop

1. Pengguna menekan "Masuk dengan Google" → aplikasi membuka browser ke
   `https://naovert.sayba.id/masuk` (OAuth lewat Supabase, PKCE).
2. Situs mengembalikan kode sekali pakai ke aplikasi lewat skema kustom
   `naovert://auth?code=...` (loopback 127.0.0.1 juga bisa; pilih satu).
3. Aplikasi menukar kode itu jadi sesi, menyimpan token di
   `%APPDATA%\NaoVert\session.json` (bukan `settings.json`, supaya tidak
   tercampur dengan pengaturan tampilan).
4. Sebelum konversi, aplikasi memanggil `consume_quota`. Bila offline, pakai
   cache dan tolak hanya bila cache sudah menyatakan habis.
5. Tanpa login: **5 berkas per hari per instalasi**, dicatat lokal. Ini yang
   membuat aplikasi tetap berguna tanpa akun.

## 5. Panel admin (halaman `/admin` yang sudah ada, sekarang hanya redirect)

- Daftar akun: email, plan, `plan_until`, jumlah perangkat, pemakaian 7 hari.
- Aksi: ubah plan manual, perpanjang, cabut lisensi, suspend/unsuspend, catat
  pembayaran manual (nominal, tanggal, catatan).
- Daftar perangkat per akun, dengan penanda mana yang memicu suspend.
- Semua aksi tulis ke tabel `admin_audit` (siapa, kapan, apa).

## 6. Kriteria terima

| # | Kriteria | Perintah | Ambang |
|---|---|---|---|
| A1 | RLS aktif di semua tabel baru | `supabase db lint` atau query `pg_policies` | 4 tabel, 0 tabel tanpa policy |
| A2 | Kuota tidak bisa dilampaui dari klien | uji: 6 panggilan `consume_quota` berturut | panggilan ke-6 ditolak |
| A3 | Dua perangkat memicu suspend | uji: login dari 2 fingerprint | `suspended = true` |
| A4 | Akun tanpa lisensi tetap 5/hari | uji: akun `free` | berkas ke-6 ditolak |
| A5 | Admin hanya untuk email di daftar | uji: akses `/admin` dengan akun biasa | 403 / redirect |
| A6 | Token tidak pernah di log | `grep -rn "access_token\|refresh_token" app lib` | 0 kemunculan di `console.*` |
| A7 | Aplikasi tetap konversi saat offline | uji: putus jaringan, konversi | berhasil dari cache |

## 7. Non-goal

- Bukan multi-tenant. Satu akun = satu orang.
- Tidak ada login email/sandi. Hanya Google.
- Tidak ada aplikasi mobile.

## 8. Yang belum bisa saya putuskan sendiri

D2.1, D2.2, D2.3, D2.4. Semuanya mengubah skema atau perilaku pengguna, dan
salah satunya (D2.2) menyangkut janji yang **tidak bisa ditepati** kalau tetap
memakai kata "Google premium".
