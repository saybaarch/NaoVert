/**
 * CORS untuk aplikasi desktop.
 *
 * WebView2 menjalankan aplikasi dari `http://tauri.localhost`, bukan dari
 * `https://naovert.sayba.id`, jadi setiap `fetch` ke `/api/kuota` dan
 * `/api/pair` adalah lintas origin. Tanpa header di bawah hasilnya
 * `Failed to fetch`, yang persis gejala yang dilaporkan.
 *
 * Hanya dua origin aplikasi yang dikenal. Origin lain tidak mendapat ACAO,
 * sehingga peramban tetap menolak membaca jawabannya.
 */
export const ASAL_APLIKASI = ["http://tauri.localhost", "https://tauri.localhost"];

export function cors(asal: string | null): Record<string, string> {
  const h: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    // `x-perangkat` ikut di sini. Tanpa itu peramban menolak permintaan yang
    // membawa sidik perangkat, dan seluruh jalur token tampak "offline"
    // padahal servernya sehat. Header ini sudah dipakai bridge.js sejak
    // pencatatan perangkat ditambahkan.
    "Access-Control-Allow-Headers": "authorization, content-type, x-perangkat",
    "Access-Control-Max-Age": "600",
  };
  if (asal && ASAL_APLIKASI.includes(asal)) {
    h["Access-Control-Allow-Origin"] = asal;
  }
  return h;
}
