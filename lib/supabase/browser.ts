"use client";

import { createBrowserClient } from "@supabase/ssr";
import { OPSI_COOKIE } from "./opsi";

/**
 * Klien Supabase untuk komponen klien.
 *
 * Hanya kunci anon yang dipakai di sini; kunci itu memang publik dan dilindungi
 * RLS. Service role tidak pernah masuk ke bundel browser.
 */
export function supabaseBrowser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  return createBrowserClient(url, anon, { cookieOptions: OPSI_COOKIE });
}

/** Apakah Supabase sudah dikonfigurasi. Dipakai untuk pesan di halaman /masuk. */
export const supabaseSiap = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);
