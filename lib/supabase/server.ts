import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { OPSI_COOKIE } from "./opsi";

/**
 * Klien Supabase untuk komponen server dan route handler.
 *
 * Cookie disimpan lewat `cookies()` milik Next 15 (async), sehingga sesi
 * mengikuti permintaan yang sedang dilayani dan tidak bocor antar pengguna.
 *
 * Variabel lingkungan dibaca di dalam fungsi, bukan di module scope: kalau
 * dibaca di atas, `next build` akan gagal hanya karena kunci belum diisi, dan
 * build tanpa kredensial adalah keadaan yang sah (halaman /login menampilkan
 * pesan "belum dikonfigurasi").
 *
 * `tulisCookie` membedakan dua konteks yang memakai fungsi ini:
 * - Route handler boleh menulis cookie, jadi galat penulisan dilempar ulang
 *   supaya kegagalan verifier PKCE terlihat di log, bukan menyamar sebagai
 *   "PKCE code verifier not found" di callback.
 * - Server Component tidak boleh menulis cookie; galatnya ditelan karena
 *   memang di luar kendali komponen.
 */
export async function supabaseServer(opsi?: { tulisCookie?: boolean }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const jar = await cookies();

  return createServerClient(url, anon, {
    cookieOptions: OPSI_COOKIE,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list: { name: string; value: string; options?: Record<string, unknown> }[]) => {
        for (const c of list) {
          try {
            jar.set(c.name, c.value, c.options);
          } catch (galat) {
            if (opsi?.tulisCookie) throw galat;
            // Dipanggil dari Server Component yang tidak boleh menulis cookie.
            // Route handler dan middleware tetap bisa; abaikan di sini.
          }
        }
      },
    },
  });
}

/**
 * Klien dengan service role. HANYA untuk kode server yang perlu membaca semua
 * baris (panel admin). Kunci ini mem-bypass RLS, jadi tidak boleh pernah
 * mencapai browser: berkas ini ditandai `server-only`.
 */
export async function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !svc) return null;

  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, svc, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
