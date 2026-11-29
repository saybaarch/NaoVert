# Konfigurasi bersama: aplikasi ↔ website

Berikut satu-satunya tempat alamat produk dituliskan, dan cara membuktikan
kedua proyek masih sepakat. Ditulis sebagai bagian dari kartu FS-06.

## Alamat

| Nama | Nilai | Di aplikasi | Di website |
|------|-------|-------------|------------|
| Situs produk | `https://naovert.sayba.id` | `SITUS_URL` — `rust/src/situs.rs:19` | cadangan `NEXT_PUBLIC_SITUS_URL` — `lib/data.ts:33` |
| Situs studio | `https://sayba.id` | `STUDIO_URL` — `rust/src/situs.rs:23` | `situs.pembuatUrl` — `lib/data.ts:41` |

Sisi website tetap membaca variabel lingkungan `NEXT_PUBLIC_SITUS_URL`
(`.env.example:7`) supaya domain bisa dipindah di Vercel tanpa mengubah kode.
Nilai cadangan di `lib/data.ts` **harus** sama dengan `SITUS_URL` aplikasi: kalau
variabelnya belum diisi, situs menampilkan alamat yang salah dan tautan dari
aplikasi menunjuk ke tempat yang berbeda.

## Halaman

Fungsi di `rust/src/situs.rs` membentuk tautan dari `SITUS_URL` tanpa garis miring
penutup, jadi hasilnya tidak pernah berisi `//`:

| Fungsi aplikasi | Hasil | Rute website | Ada di repo |
|-----------------|-------|--------------|-------------|
| `kebijakan_privasi()` | `https://naovert.sayba.id/privasi` | `app/privasi/` | ya |
| `halaman_unduh()` | `https://naovert.sayba.id/unduh` | `app/unduh/` | ya |
| `halaman_harga()` | `https://naovert.sayba.id/harga` | `app/harga/` | ya |

Halaman lain yang dikenal aplikasi hanya lewat nilai dasar: `/harga/bayar`
(wilayah pembayaran, `app/api/**` dan `lib/server/**` tidak disentuh kartu ini).

## Bagaimana aplikasi memakainya

1. `rust/src/main.rs` → `app_info()` mengirim `website`, `studio`, `privacy`,
   `download`. Tidak ada literal alamat di sana.
2. `ui/index.html` → tiga tautancredit (`splash-by`, `status-link`, `sidebar-by`)
   hanya membawa `data-credit-key="studio|privacy"` dan `data-credit-url=""`.
3. `ui/app.js` → `applyInfoLinks()` menyalin nilai `app_info` ke
   `data-credit-url`, dan menyembunyikan tautan yang alamatnya kosong supaya tidak
   ada tombol mati.
4. Sheet **Pengaturan → Tentang aplikasi** menampilkan Versi, Situs, Unduh, dan
   Kebijakan privasi dari objek yang sama (`openSettings()` di `ui/app.js`).
5. Klik tetap lewat `shell.openExternal` dan hanya menerima `http(s)`.

## Periksa keduanya cocok

Dari folder aplikasi:

```powershell
# 1) alamat situs + studio sama?
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/cek-situs-sama.ps1
#   SAMA: https://naovert.sayba.id
#   SAMA (studio): https://sayba.id
#   exit 0 = cocok, 1 = BEDA, 2 = berkas tidak ditemukan

# 2) tautan aplikasi tidak lagi ditulis tangan
grep -rn "sayba.id" ui/*.js ui/index.html          # harus 0 hasil

# 3) penjaga di sisi Rust
cd rust && cargo test --lib situs                   # 4 test lulus
```

## Kalau domain berpindah

1. Ganti `SITUS_URL` (dan `STUDIO_URL` bila perlu) di `rust/src/situs.rs`.
2. Ganti cadangan di `lib/data.ts` situs ini.
3. Isi `NEXT_PUBLIC_SITUS_URL` di Vercel dan `.env.local`.
4. Jalankan `scripts/cek-situs-sama.ps1` — sampai langkah 2 dan 1 sama, alat itu
   keluar dengan kode 1.

## Batas

Login Google dan kuota premium belum memakai konfigurasi ini; itu kartu terpisah.
Urusan pembayaran (`app/api/**`, `lib/server/**`) sengaja tidak disentuh.
