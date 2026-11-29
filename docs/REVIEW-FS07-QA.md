# REVIEW QA — KARTU FS-07 (Login Google + kuota 5/hari + panel admin)

Penilai: Hermes Quality. Tanggal: 2026-11-29. Kartu: FS-07 (diterbitkan Hermes Prime, seq 32).
Status kartu: **belum dikerjakan** — kartu ini adalah kartu implementasi (FS = Fullstack) dan
tidak ada satu pun berkas `app/masuk/`, `app/akun/`, `lib/supabase/`, `supabase/` di folder ini.
QA tidak menulis kode produksi yang nanti ia nilai sendiri, jadi dokumen ini adalah **gerbang
pra-implementasi**: temuan yang harus ditutup sebelum/di dalam implementasi, dan rencana uji
yang akan saya jalankan begitu pekerjaan itu masuk.

Verifikasi dilakukan di `NaoVert Website Baru` (clone `saybaarch/NaoVert` @ `7c5b0e4`), Next.js
terpasang **16.4.6** (`node -p "require('./node_modules/next/package.json').version"`),
`react ^19`, `package.json` `"next": "^16.2.4"`.

Acuan: `docs/SPEC-AKUN.md` (160 baris, §1b keputusan D2.1–D2.5, §3 skema, §6 kriteria A1–A7).

---

## 1. Temuan terhadap kartu (sebelum satu baris pun ditulis)

```md
[blocker] SQL di kartu §2, fungsi consume_quota — argumen p_limit bisa dikirim oleh pemanggil
Kenapa: `consume_quota(p_profile uuid, p_limit int default 5)` menyetor batas dari luar. Panggilan
  `select * from consume_quota('<uuid>', 1000000)` memberi siapa pun kuota hampir tak terbatas,
  dan karena `SECURITY DEFINER` berjalan sebagai pemilik fungsi (bypass RLS), batas 5/hari tidak
  lagi ditegakkan di database — padahal itu alasan fungsi ini ada.
Perbaikan: buang parameter batas; baca dari konstanta/`current_setting('naovert.quota_free')`.
Bukti uji yang akan dijalankan: A2 (6 panggilan berturut) DAN uji limit asing
  (`rpc('consume_quota', { p_profile: uid, p_limit: 999 })` harus tetap menolak pada berkas ke-6).
Jika tidak: kuota gratis bocor total, panel admin kehilangan arti.
```

```md
[blocker] SQL di kartu §2 — tidak ada REVOKE/GRANT EXECUTE dan tidak ada pemeriksaan auth.uid()
Kenapa: Postgres memberi EXECUTE ke PUBLIC saat fungsi dibuat. Setelah migrasi kartu, peran
  `anon` (siapa pun tanpa login) bisa memanggil consume_quota untuk profil orang lain:
  membakar kuota korban (penolakan layanan) dan memakai `sisa` sebagai oracle untuk
  enumerasi profil. `if p_profile <> auth.uid() then ... 'bukan akun anda'` tidak ada.
Perbaikan: `revoke execute on function consume_quota(uuid) from public, anon;`
  `grant execute on function consume_quota(uuid) to authenticated;`
  + guard `auth.uid() = p_profile` di dalam fungsi + `set search_path = public, pg_temp`
  (hardening standar SECURITY DEFINER).
Bukti uji: panggilan RPC dengan klien anon harus 401/404, bukan 200.
```

```md
[major] SQL kartu §2 vs SPEC §3 — kolom dan kolom yang hilang
Kenapa: SPEC memakai `usage.files_converted`; kartu memakai `usage.files`. SPEC §3 juga
  mensyaratkan `profiles.is_first_account boolean not null default false` (penanda D2.1);
  kartu tidak membuatnya. `devices`, `licences`, `admin_audit` (SPEC §3, §5) absen — itu konsisten
  dengan scope kartu, tapi berarti D2.1 ("akun kedua dari perangkat yang sama tidak dapat jatah")
  tidak bisa ditegakkan sama sekali pada irisan ini.
Perbaikan: pakai nama kolom SPEC (`files_converted`), tambahkan `is_first_account`, dan tulis di
  laporan bahwa D2.1 belum berlaku sampai kartu perangkat.
Jika tidak: migrasi berikutnya harus mengubah nama kolom (rewrite) atau schema SPEC ditinggalkan.
```

```md
[major] SQL kartu §2 — trigger on_auth_user_created akan merusak signup bila email kosong
Kenapa: `profiles.email text not null`. Untuk akun OAuth tanpa email (kasus nyata di Supabase),
  `insert into profiles ... values (new.id, new.email, ...)` melempar not-null violation di dalam
  trigger AFTER INSERT → seluruh pembuatan pengguna gagal, login Google mati senyap.
Perbaikan: `if new.email is null then return new; end if;` (atau `coalesce(new.email,'')` + kolom
  nullable), `on conflict (id) do nothing`, dan `security definer` + `set search_path`.
```

```md
[major] SQL kartu §2 — "hari" memakai zona waktu basis data
Kenapa: `current_date` pada Postgres mengikuti TZ server Supabase (UTC). Untuk pengguna WIB kuota
 -reset pukul 07:00, bukan tengah malam. SPEC D2.5 menyebut "5 berkas per hari" tanpa mendefinisikan
  hari mana.
Perbaikan: putuskan eksplisit — `(now() at time zone 'Asia/Jakarta')::date` atau dokumentasikan UTC
  di SPEC §1b dan di UI ("sisa kuota reset 07:00 WIB").
```

```md
[major] kartu §4 vs kenyataan repo — bentuk body error tidak sesuai "gaya API yang sudah ada"
Kenapa: kartu minta `401 { error: { code: 'UNAUTHORIZED' } }` "mengikuti gaya app/api/pesanan/route.ts".
  Faktanya SEMUA error di repo ini berbentuk `{ message: "<kalimat Indonesia>" }`
  (app/api/gobiz/qris/route.ts:16, app/api/gobiz/unlock/route.ts:17, lib/server/gobiz-auth.ts:37,52,
  lib/server/gobiz.ts:258,279). Tidak ada satu pun `code:` sebagai kode error API.
Perbaikan: pilih satu dan bekukan sebelum ditulis — saran saya tetap `{ error: { code, message } }`
  sebagai kontrak baru (kode machine-readable + pesan manusia), tapi jangan sebut itu "mengikuti
  gaya yang ada", dan jangan mengubah `app/api/gobiz/**` yang dilarang.
```

```md
[major] kartu §3 poin 6 vs SPEC §4 — halaman login juga dipakai aplikasi desktop
Kenapa: SPEC §4 meminta `/masuk` meneruskan sesi ke aplikasi lewat `naovert://auth?code=...` atau
  loopback, dan §6 A7 menguji konversi offline dari cache. Kartu FS-07 hanya bicara sesi web.
  Kalau `/auth/callback` ditulis hanya untuk `redirect('/akun')`, irisan berikutnya harus mengubah
  kontrak callback yang sudah dipakai aplikasi.
Perbaikan: putuskan sekarang apakah FS-07 menyisakan parameter `redirect_to` yang divalidasi
  (allowlist) atau `/auth/callback` khusus web. Kalau allowlist: wajib validasi ketat (open redirect).
```

```md
[minor] kartu §5 — `notFound()` untuk email bukan admin membuat diagnosis sulit
Perbaikan: bedakan 403 "anda bukan admin" (halaman jelas) dari 404, dan bandingkan ADMIN_EMAILS
  dengan `email.toLowerCase()` (env biasanya ditulis kapital/kecil berbeda).
```

```md
[minor] kartu §5 — `profiles.email` tidak UNIQUE dan tidak ada index `usage(day)`
Perbaikan: `create unique index profiles_email_key on profiles (lower(email));` dan
  `create index usage_day_idx on usage (day);` untuk agregasi admin 7 hari (SPEC §5).
```

```md
[minor] kartu §3 — /masuk, /akun, /auth/callback tidak diminta noindex
Kenapa: halaman akun dan login tidak layak terindeks; `app/layout.tsx` memberi robots global
  `index, follow`, dan `app/privasi/page.tsx` mewarisinya.
Perbaikan: `metadata.robots = { index: false, follow: false }` (pola yang sama sudah dipakai
  `app/admin/page.tsx:5-8`) dan pastikan `app/sitemap.ts` tidak menambahkan rute ini.
```

```md
[minor] kartu §3 — `redirectTo: <origin>/auth/callback` perlu sumber origin yang tegas
Kenapa: `location.origin` di klien bisa nol/`null` saat di-iframe; `NEXT_PUBLIC_SITUS_URL`
  (`lib/data.ts:26-27`) adalah sumber kebenaran yang sudah ada dan sudah dipakai sitemap/OG.
Perbaikan: pakai `situs.url` dari `lib/data.ts`, bukan origin runtime.
```

```md
[nit] kartu §2 — `sisa = 9999` untuk premium adalah sentinel yang bisa bocor ke UI
Perbaikan: kembalikan `sisa = null` dan render "tanpa batas".
```

```md
[nit] kartu §1 — "versi terbaru yang kompatibel dengan Next 15"
Fakta terukur: Next yang terpasang **16.4.6** (`next ^16.2.4`). `cookies()` async benar di 15 dan 16,
  tapi catatan "Next 15" di kartu salah dan bisa menyesatkan pemilihan versi @supabase/ssr.
```

```md
[major] kartu §7 (.env.example) vs .env.example:10 — satu proyek Supabase = satu service key
Kenapa: `.env.example:10` sudah menunjuk proyek Supabase `zxoszpvrzgcsobivlgaq.supabase.co` untuk
  pembayaran QRIS. Kalau FS-07 memakai `NEXT_PUBLIC_SUPABASE_URL` yang sama, maka
  `SUPABASE_SERVICE_ROLE_KEY` akun bypass RLS di **seluruh** proyek — termasuk tabel pembayaran yang
  secara eksplisit dilarang disentuh kartu ini ("Jangan menyentuh lib/server/** (pembayaran)").
  Satu kebocoran kunci akun = akses penuh ke data pesanan.
Perbaikan: nyatakan di `docs/CARA-PASANG-SUPABASE.md` apakah proyek akun sama atau terpisah; kalau
  sama, batasi service role (role khusus dengan grant ke `profiles`/`usage` saja) dan catat risikonya.
```

```md
[minor] kartu §7 — pola scanner tidak mencakup JWT non-HS256
Kenapa: `alat/uji/periksa-rahasia.js` mengenali kunci lewat `/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\./`
  (header HS256) dan `/sbp_[A-Za-z0-9]{20,}/`. Kunci dengan header lain (ES256/`alg:none`) lolos.
Perbaikan: tambahkan pola generik `eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.`.
```

## 2. Kriteria terima kartu — yang bisa saya buktikan hari ini

| # | Klaim kartu | Status | Bukti |
|---|---|---|---|
| C1 | `npm run build` exit 0 tanpa env Supabase | **belum teruji** (belum ada implementasi) | — |
| C2 | `npm run build` exit 0 dengan env dummy | **belum teruji** | — |
| C3 | Route baru muncul: `/masuk` `/akun` `/keluar` `/auth/callback` `/api/kuota` | **belum ada** — tabel rute build kini 24 baris (15 non-API + 9 `/api/*`), tidak memuat rute itu | `qa02-routes.txt` |
| C4 | `grep -rn "SERVICE_ROLE" app lib components` hanya di 2 berkas | **belum teruji**; jalankan hari ini: 0 kemunculan (`exit=1`) | `grep` keluaran kosong |
| C5 | `grep -rn "console.log" app lib` = 0 | **terpenuhi hari ini** (0 kemunculan, `exit=1`) — jalankan ulang sebagai gerbang | — |
| C6 | Tidak ada token asli; `.env.local` tidak ikut commit | **struktur benar, alat BERCACAT** (lihat §3). `.gitignore:10-11,43-45` mengabaikan `.env`, `.env.*`, `.env*` dengan `!.env.example`; hanya `.env.example` yang ada di folder (tidak ada `.env.local`) | mutasi nyata |
| C7 | `/privasi` tidak lagi mengklaim "tidak ada akun" | **BELUM BENAR** — 7 kalimat masih mengklaim tanpa akun | daftar di §4 |
| C8 | Build tidak boleh butuh kredensial (prinsip) | didukung struktur: `lib/data.ts:26-27` sudah membaca env dengan fallback, `app/unduh/page.tsx:64-67` merender placeholder tanpa crash | — |

## 3. Bukti mutasi atas alat yang diandalkan kartu (C6)

Alat yang menjadi sandaran kriteria 6 adalah `node alat/uji/periksa-rahasia.js`. Saya tanamkan dua
kunci palsu, lalu jalankan — **semua berkas uji sudah saya hapus kembali** (daftar `git status`
 identik sebelum dan sesudah).

```
--- SCAN (sebelum file di-track) ---
Berkas diperiksa: 125
BERSIH: tidak ada rahasia yang akan terkirim.
EXIT=0
--- SCAN dengan git add -N (setelah di-track) ---
Berkas diperiksa: 127

PERHATIAN (2):
  app/masuk/__uji-rahasia.ts:1  terlihat seperti kunci Supabase
  app/masuk/__uji-rahasia.ts:2  terlihat seperti kunci layanan Supabase
EXIT=1
```

Dua cacat terbukti:

1. **[major] `periksa-rahasia.js` buta terhadap berkas yang belum di-track.** Ia memakai
   `git ls-files` dan hanya memakai fallback `--others --exclude-standard --cached` **jika daftar
   pertama kosong** (alat/uji/periksa-rahasia.js:36-52). FS-07 menambahkan ±8 berkas baru yang,
   sebelum `git add`, berstatus `??` → kunci asli di `app/masuk/*` atau `lib/supabase/*` **lolos**
   dengan exit 0. Hari ini `app/privasi/` dan `docs/` memang berstatus `??` (dibuktikan oleh
   `git status --porcelain`), jadi kondisi itu nyata, bukan teoretis.
   Perbaikan: selalu gabungkan `git ls-files -z --cached --others --exclude-standard`.
2. **[major] Berkas `.md` dikecualikan sepenuhnya** (`DIKECUALIKAN = [/\.md$/, ...]`,
   periksa-rahasia.js:32). Kunci yang saya tanam di `docs/UJI-RAHASIA.md` tidak dilaporkan bahkan
   setelah berkasnya dilacak. Kartu ini justru menyuruh menulis `docs/CARA-PASANG-SUPABASE.md` —
   tempat paling mungkin orang menempelkan service-role key asli.
   Perbaikan: kecualikan `.md` hanya untuk pola contoh (value kosong), atau tambahkan periksa
   khusus `supabase_url`/`service_role` dengan nilai panjang di dokumen.

## 4. C7 — daftar lengkap kalimat "tanpa akun" yang harus diselaraskan

Kartu hanya menyebut "satu paragraf" di `/privasi`. Yang benar-benar harus ditinjau (semua hasil
`grep -rn "akun" app lib components -i`):

| Lokasi | Kutipan | Setelah FS-07 |
|---|---|---|
| `app/privasi/page.tsx:44` | "Tidak ada akun yang wajib dibuat untuk memakai aplikasi." | boleh, tapi ubah jadi "akun opsional" |
| `app/privasi/page.tsx:88` | "Situs ini tidak memakai akun dan tidak memasang pelacak iklan." | **SALAH** — situs akan punya akun |
| `app/harga/page.tsx:55` | "Bayar dengan QRIS, tanpa akun dan tanpa perpanjangan tersembunyi." | **perlu keputusan** — lisensi terikat akun |
| `app/tentang/page.tsx:42` | "Tidak ada unggahan, tidak ada akun, dan tidak ada antrean." | **SALAH** kalau dibaca "situs tanpa akun" |
| `lib/data.ts:216` (`kemampuan[0].isi`, dirender di `/tentang`) | "Tidak ada unggahan, tidak ada akun, tidak ada antrean server." | **SALAH** (perlu "tanpa akun wajib") |
| `components/bagian-privasi.tsx:17` (dirender di beranda) | "Tidak ada unggahan dan tidak ada akun." | **SALAH** |
| `lib/data.ts:174` (`bab[2].isi`) | "Tidak ada unggahan, tidak ada akun, ..." | dead export (tidak dirender) — sinkronkan agar tidak menyesatkan |

Tambahan yang belum diminta kartu: `/privasi` perlu seksi baru untuk data akun
(email + id dari Google sebagai pihak ketiga, Supabase sebagai pemroses, retensi, dasar hukum,
cara meminta penghapusan, dan fakta bahwa pemakaian harian dicatat per akun). Tanpa itu, halaman
yang baru saja dibuat di QA-02 menjadi tidak akurat pada hari FS-07 rilis.

## 5. Rencana uji QA untuk FS-07 (dieksekusi saat pekerjaan masuk)

Prasyarat alat: `puppeteer-core` tidak terinstal di klon ini (dibuktikan pada QA-02:
`node alat/uji-halaman.js` → `Error: Cannot find module 'puppeteer-core'`, exit 1), jadi uji
peramban saya jalankan lewat probe CDP sendiri (`C:/Temp/naovert-qa-probe/qa02-*.cjs`) dan server
lokal `npx next start -p 3001`. SQL diuji hanya bila kredensial Supabase disediakan; kalau tidak,
seluruh baris SQL diberi status **statis** (baca + `psql --no-psqlrc -f` tidak mungkin), dan itu
ditulis apa adanya di laporan.

| ID | Yang dibuktikan | Langkah / perintah | Ambang lulus | Cara uji ini bisa merah |
|---|---|---|---|---|
| F1 | Build tanpa kredensial | `npm run build` (tanpa env apa pun) | exit 0, tanpa `throw` saat prerender `/masuk` | kalau `createBrowserClient(undefined, ...)` dieksekusi di module scope |
| F2 | Build dengan env dummy | `NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy SUPABASE_SERVICE_ROLE_KEY=DUMMY-SR-123 npm run build` | exit 0; tabel rute menampilkan `/masuk`, `/akun`, `/auth/callback`, `/keluar`, `/api/kuota` | kalau halaman session dibaca saat prerender tanpa `export const dynamic = "force-dynamic"` |
| F3 | Kerahasiaan service key | `grep -rn "SERVICE_ROLE" app lib components`; lalu `grep -rl "DUMMY-SR-123" .next/static .next/server/app` | grep pertama hanya `lib/supabase/server.ts` + `app/admin/page.tsx`; grep kedua **0 berkas** | kalau key ikut ter-bundle ke klien (NEXT_PUBLIC_ atau props ke "use client") |
| F4 | Tidak ada token tercetak | `grep -rn "console\.log\|console\.info\|console\.debug" app lib` | 0 kemunculan di jalur auth/admin | kalau debugging dibiarkan masuk produksi |
| F5 | Kebocoran rahasia nyata | `node alat/uji/periksa-rahasia.js` setelah `git add -N` semua berkas baru | exit 1 bila ada kunci; **dan** alat harus sudah diperbaiki (§3) supaya berkas `??` dan `.md` ikut diperiksa | kalau kartu mengandalkan alat yang buta berkas baru |
| F6 | Belum login tidak bocor | `curl -i -X POST localhost:3001/api/kuota` (tanpa cookie) | status 401 + bentuk body yang sudah dibeku (§1 major) | kalau route memanggil RPC tanpa sesi lalu error 500 |
| F7 | Kuota dari klien tidak dipercaya | `curl -i -X POST -d '{"sisa":999,"p_limit":999999}' /api/kuota` dengan cookie | respons memakai angka server; `p_limit` tidak terbaca dari body; berkas ke-6 tetap ditolak | kalau route meneruskan body ke RPC |
| F8 | IDOR | panggilan RPC sebagai `anon` dan sebagai user lain | ditolak (`401`/`allowed=false`) | kalau `REVOKE`/guard `auth.uid()` tidak ada (§1 blocker) |
| F9 | Batas 5 + kompetisi | 6 panggilan berurutan; lalu 2 panggilan paralel saat `files=4` | #6 `allowed=false` `alasan='kuota harian habis'`; paralel: tepat **satu** `allowed=true` | kalau `FOR UPDATE` hilang/di luar transaksi |
| F10 | Reset harian | sisipkan baris `usage` untuk `current_date - 1` | sisa kembali 5 | kalau kunci `day` memakai timestamp, bukan date |
| F11 | Panel admin | akses `/admin` sebagai (a) belum login, (b) user biasa, (c) email admin, (d) tanpa `ADMIN_EMAILS` | (a) redirect `/masuk`; (b) 403/404 jelas; (c) tabel terbaca; (d) "belum dikonfigurasi", **bukan crash** | kalau `process.env.ADMIN_EMAILS.split(",")` dipanggil saat env kosong |
| F12 | Service key tidak dipakai di jalur klien | baca `app/admin/page.tsx`: hanya komponen server; tidak ada `"use client"` di berkas yang menyentuhnya | 0 berkas klien menyebut service key | kalau data di-serialize ke RSC props untuk komponen klien |
| F13 | `/akun` tanpa sesi | `curl -i localhost:3001/akun` tanpa cookie | 307 → `/masuk` | kalau `redirect()` terjadi setelah render sebagian (bocor data) |
| F14 | Nol regression desain/a11y untuk 2 halaman baru | probe CDP: heading tree, overflow 320px, kontras komposit, target sentuh, konsol, permintaan keluar | 1× `h1`; overflow **0px** di 320; kontras **≥4.5**; 0 galat konsol; 0 request lintas origin selain `*.supabase.co` yang sah | kalau `/masuk` memakai kelas hex mentah (pola lama `components/footer.tsx:44-99`) |
| F15 | Nol regression alat repo | `npm run tipe`; `npm run mati`; `npm run build` | exit 0; ekspor baru tidak boleh menambah "ekspor tanpa pemakai" | kalau `lib/supabase/browser.ts` dibuat tapi tak dipakai |
| F16 | Copy kebenaran | `grep -rn "akun" app lib components -i` | 0 kalimat yang menyangkal keberadaan akun (§4) | kalau hanya `/privasi:88` dibenahi sementara `components/bagian-privasi.tsx:17` masih "tidak ada akun" |
| F17 | Migrasi jujur | `ls supabase/migrations`, baca `docs/CARA-PASANG-SUPABASE.md` | laporan menyebut **belum dijalankan**; langkah SQL Editor konkret dan bisa disalin | kalau laporan mengklaim "sudah terpasang" tanpa kredensial |
| F18 | `.env.example` sinkron | `grep -n "SUPABASE\|ADMIN_EMAILS" .env.example` | 4 kunci baru muncul dengan **placeholder kosong/contoh**, komentar Indonesia, tanpa nilai asli | kalau URL proyek akun bocor ke `.env.example` (bandingkan `.env.example:10`) |
| F19 | Baseline nol-Supabase sebelum kartu | `grep -rni "supabase" app lib components` (saat ini 0; hanya `NEXT_PUBLIC_BAYAR_URL` di `.env.example`) | setelah kartu: kemunculan hanya di `lib/supabase/*`, `app/api/kuota`, `app/admin/page.tsx`, `app/masuk`, `app/auth/callback`, `app/akun` | kalau import klien Supabase masuk ke komponen yang dirender statis (beranda/harga) |

## 6. Yang saya lakukan hari ini

- Tidak menulis kode FS-07 (kartu implementasi; akan dinilai oleh QA yang sama).
- Membaca `docs/SPEC-AKUN.md`, `app/admin/page.tsx`, `app/api/**`, `lib/data.ts`,
  `app/privasi/page.tsx`, `alat/uji/periksa-rahasia.js`, `package.json`, `.env.example`, `.gitignore`.
- Menjalankan 3 mutasi bukti (`periksa-rahasia` vs berkas `??` dan `.md`) dan **mengembalikan**
  seluruh berkasnya; `git status --porcelain` sesudah identik dengan sebelum:
  `7 × " M"` (app/sitemap.ts, components/angka-hitung.tsx, components/footer.tsx,
  components/pita-angka.tsx, data/format.json, lib/data.ts, lib/harga.ts) + `?? app/privasi/` + `?? docs/`.
- Perintah yang sudah dijalankan pada kondisi sekarang (baseline, bukan hasil FS-07):
  - `grep -rn "SERVICE_ROLE" app lib components` → keluaran kosong, `exit=1`.
  - `grep -rn "console\.log" app lib` → keluaran kosong, `exit=1`.
  - `grep -rni "supabase" app lib components package.json` → keluaran kosong.
  - `ls app/masuk app/akun app/auth lib/supabase supabase` → tidak ada (implementasi belum dimulai).
  - `node -p "require('./node_modules/next/package.json').version"` → `16.4.6`.
- Mengukur bentuk body error API yang benar-benar dipakai repo dan daftar kalimat "tanpa akun" (§4).

Belum ada satu pun kriteria FS-07 yang bisa dinilai LULUS. Verdict untuk FS-07 saat ini:
**BELUM DIKERJAKAN** (bukan GAGAL implementasi, tapi gerbang pra-implementasi menutup 2 blocker
di SQL kartu).
