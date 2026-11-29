export const HARGA_BULANAN = 15_000;

export const paket = [
  {
    id: "bulanan",
    nama: "Bulanan",
    harga: HARGA_BULANAN,
    hargaAsli: HARGA_BULANAN,
    periode: "/ bulan",
    durasi: "Aktif 30 hari",
    unggulan: false,
    badge: "Fleksibel",
  },
  {
    id: "tahunan",
    nama: "Tahunan",
    harga: 150_000,
    hargaAsli: HARGA_BULANAN * 12,
    periode: "/ tahun",
    durasi: "Aktif 365 hari",
    unggulan: true,
    badge: "Paling hemat",
  },
] as const;

export const fiturLisensi = [
  "Seluruh 13 kategori format",
  // Dibaca dari data/format.json yang dihasilkan biner 1.0.0, bukan dari registry
  // lama. Angka lama 150 menjanjikan target yang biner tolak (DWG, MOBI, WOFF2,
  // XLSX). Bila kemampuan aplikasi berubah, ubah di sini setelah regenerasi.
  "130 tujuan konversi",
  "4 mesin konversi siap pakai",
  "Konversi lokal tanpa unggahan",
  "Tanpa batas jumlah berkas",
] as const;

export const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
