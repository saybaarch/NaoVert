-- 0004_lifetime.sql — paket permanen (lifetime) untuk NaoVert 1.0.0
--
-- Kenapa ada: pemilik produk meminta opsi lisensi "selamanya" untuk client yang
-- membeli sekali bayar. Tanpa paket ini, admin hanya bisa memilih bulanan atau
-- tahunan, dan lisensi permanen harus ditulis sebagai tanggal jauh di masa depan
-- yang tetap akan kedaluwarsa suatu hari.
--
-- Yang berubah hanya daftar nilai pada CHECK constraint. Tidak ada kolom baru:
-- `plan_until` sudah nullable, dan NULL di sana berarti "tanpa tanggal berakhir"
-- (logika premium di server sudah membaca NULL sebagai aktif selamanya).
--
-- 0001 sampai 0003 TIDAK diubah: ketiganya sudah terpasang di produksi.
-- Idempoten: aman dijalankan dua kali. Jalankan di Supabase SQL Editor.

alter table profiles drop constraint if exists profiles_plan_check;
alter table profiles add constraint profiles_plan_check
  check (plan in ('free','monthly','yearly','lifetime'));
