/**
 * Hitung kontras antar token warna situs.
 *
 * Angka dibaca dari `app/globals.css` (satu-satunya sumber token), bukan dari
 * tangkapan layar, supaya halaman yang tidak bisa dibuka tanpa sesi — seluruh
 * isi `/admin` — tetap punya angka yang sama benarnya dengan halaman publik.
 * Permintaan latar buram (`bg-panel/95`, `bg-sorot/60`) dikomposisi lebih dulu
 * ke warna di bawahnya sebelum rasionya dihitung.
 *
 *   node alat/uji/kontras-token.js
 */
const fs = require('fs');
const path = require('path');

const CSS = path.resolve(__dirname, '..', '..', 'app', 'globals.css');
const TEKS = fs.readFileSync(CSS, 'utf8');

/** Ambil nilai token: "--nama: #rrggbb" atau "--nama: rgba(r, g, b, a)". */
const TOKEN = {};
for (const m of TEKS.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6}|rgba?\([^)]*\))/g)) {
  if (!(m[1] in TOKEN)) TOKEN[m[1]] = m[2];
}

function urai(nilai) {
  if (nilai.startsWith('#')) {
    return [parseInt(nilai.slice(1, 3), 16), parseInt(nilai.slice(3, 5), 16), parseInt(nilai.slice(5, 7), 16), 1];
  }
  const angka = nilai.replace(/^rgba?\(/, '').replace(/\)$/, '').split(/[,/\s]+/).filter(Boolean);
  return [Number(angka[0]), Number(angka[1]), Number(angka[2]), angka[3] === undefined ? 1 : Number(angka[3])];
}

/** alpha/60 gaya Tailwind: angka persen di akhir nama token. */
function warna(nama) {
  const [dasar, alpha] = nama.split('@');
  const [r, g, b, a] = urai(TOKEN[dasar]);
  return [r, g, b, alpha === undefined ? a : a * (Number(alpha) / 100)];
}

/** Taruh warna berkisi di atas warna padat. */
function komposisi(depan, belakang) {
  const [r1, g1, b1, a1] = depan;
  const [r2, g2, b2] = belakang;
  return [r1 * a1 + r2 * (1 - a1), g1 * a1 + g2 * (1 - a1), b1 * a1 + b2 * (1 - a1), 1];
}

function luminans([r, g, b]) {
  const kanal = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * kanal[0] + 0.7152 * kanal[1] + 0.0722 * kanal[2];
}

function rasio(teks, latar) {
  const a = luminans(teks);
  const b = luminans(latar);
  const [tinggi, rendah] = a > b ? [a, b] : [b, a];
  return (tinggi + 0.05) / (rendah + 0.05);
}

/**
 * Pasangan yang benar-benar dipakai halaman masuk dan panel admin.
 * Kolom pertama warna teks, kedua warna latar (sudah termasuk lapisan buram).
 */
const PASANGAN = [
  ['tinta', 'latar', 'judul & isi utama di halaman publik'],
  ['tinta-2', 'latar', 'teks sekunder di halaman publik'],
  ['tinta-3', 'latar', 'teks keterangan (hanya untuk 12px+ yang tidak wajib dibaca)'],
  ['tembaga-teks', 'latar', 'tautan & sorot tembaga'],
  ['latar', 'tinta', 'teks tombol utama (.tombol)'],
  ['di-atas-tembaga', 'tembaga', 'teks tombol tembaga'],
  ['tinta', 'latar-panel', 'judul kartu panel admin'],
  ['tinta-2', 'latar-panel', 'label & keterangan panel admin'],
  ['tinta-3', 'latar-panel', 'keterangan kecil di panel admin'],
  ['tembaga-teks', 'latar-panel', 'penanda peringatan di panel'],
  ['tinta', 'latar@95 atas latar-panel', 'teks di header panel yang buram'],
  ['tinta-2', 'latar@95 atas latar-panel', 'email admin di header yang buram'],
  ['tinta-2', 'sorot@60 atas latar', 'isi kotak pesan galat'],
  ['tinta', 'sorot@60 atas latar', 'judul pesan galat'],
];

let terendah = Infinity;
let gagal = 0;
console.log('teks'.padEnd(16) + 'latar'.padEnd(30) + 'rasio    batas  pakai');
for (const [teks, latarKasar, pakai] of PASANGAN) {
  const cocok = latarKasar.match(/^(.+?)@(\d+) atas (.+)$/);
  let latar;
  if (cocok) {
    latar = komposisi(warna(`${cocok[1]}@${cocok[2]}`), warna(cocok[3]));
  } else {
    latar = warna(latarKasar);
  }
  const r = rasio(warna(teks), latar);
  const batas = 4.5;
  const status = r >= batas ? 'LULUS' : 'GAGAL';
  if (r < batas) gagal++;
  terendah = Math.min(terendah, r);
  console.log(
    teks.padEnd(16) + latarKasar.padEnd(30) + `${r.toFixed(2)}:1    ${batas}    ${status} — ${pakai}`,
  );
}
console.log(`\nRASIO_TERENDAH=${terendah.toFixed(2)}:1  PASANGAN=${PASANGAN.length}  GAGAL=${gagal}`);
process.exit(gagal ? 1 : 0);
