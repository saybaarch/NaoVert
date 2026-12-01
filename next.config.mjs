/** @type {import('next').NextConfig} */
const nextConfig = {
  // Gambar disajikan apa adanya. Tangkapan layar aplikasi sudah berukuran
  // pas, jadi tidak perlu pengoptimalan yang menambah ketergantungan.
  images: {
    unoptimized: true,
  },

  // Alamat lama situs statis dan nama route lama diarahkan ke alamat baru,
  // supaya tautan yang sudah tersebar tidak berakhir di halaman kosong.
  //
  // `permanent: true` di App Router menghasilkan 308, bukan 301. Keduanya
  // berarti permanen, tapi 308 mewajibkan klien menjaga metode request, jadi
  // POST ke salah satu alamat ini tidak diam-diam berubah menjadi GET. Query
  // string (`?kode=`, `?galat=`, `?terhubung=`) dipertahankan Next, jadi
  // pairing aplikasi desktop tetap berjalan lewat alamat lama.
  //
  // Urutan array adalah urutan pencocokan: `/harga/bayar` harus disebut sebelum
  // `/harga/:path*`, kalau tidak halaman bayar ikut terbawa ke `/pricing/bayar`
  // yang tidak pernah ada.
  //
  // `/unduh` dipakai dua hal — halaman daftar unduhan dan folder berkas pemasang
  // di `public/unduh`. Yang pertama berganti nama, yang kedua tidak, karena
  // berkas .exe yang sudah diunduh orang tidak boleh berpindah. Source persis
  // `/unduh` tidak cocok dengan `/unduh/NaoVert_1.0.0_x64-setup.exe`, jadi
  // berkasnya tetap dilayani seperti biasa.
  async redirects() {
    return [
      { source: '/masuk', destination: '/login', permanent: true },
      { source: '/akun', destination: '/account', permanent: true },
      { source: '/keluar', destination: '/logout', permanent: true },
      { source: '/privasi', destination: '/privacy', permanent: true },
      { source: '/fitur', destination: '/features', permanent: true },
      { source: '/format', destination: '/formats', permanent: true },
      { source: '/panduan', destination: '/guide', permanent: true },
      { source: '/tentang', destination: '/about', permanent: true },
      { source: '/harga/bayar', destination: '/checkout', permanent: true },
      { source: '/harga/:path*', destination: '/pricing/:path*', permanent: true },
      { source: '/unduh', destination: '/download', permanent: true },
      // alamat lama berbentuk .html dari versi situs statis
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/format.html', destination: '/formats', permanent: true },
      { source: '/panduan.html', destination: '/guide', permanent: true },
      { source: '/tentang.html', destination: '/about', permanent: true },
      { source: '/unduh.html', destination: '/download', permanent: true },
    ]
  },

  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },

}

export default nextConfig
