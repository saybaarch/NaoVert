import Link from "next/link";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { apakahAdmin } from "@/lib/admin";

/**
 * Tautan ke panel admin, hanya untuk admin.
 *
 * Server Component: pemeriksaan sesi terjadi di server dan tautannya tidak
 * pernah dikirim ke pengunjung biasa. Halaman /admin sendiri menjawab 404 untuk
 * non-admin, jadi menautkannya ke semua orang hanya akan membocorkan
 * keberadaannya tanpa memberi akses.
 *
 * ponytail: footer dipakai di layout, jadi membaca cookie membuat semua halaman
 * ikut dirender dinamis. Pintasan di bawah melewati panggilan jaringan ke
 * Supabase Auth untuk pengunjung tanpa sesi (hampir semua). Kalau biaya render
 * dinamis ini mengganggu, pindahkan tautan ini ke dalam halaman /akun saja.
 */
export default async function TautanAdmin() {
  const jar = await cookies();
  if (!jar.getAll().some((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"))) {
    return null;
  }

  const sb = await supabaseServer();
  if (!sb) return null;

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!apakahAdmin(user?.email)) return null;

  return (
    <li>
      <Link
        href="/admin"
        className="inline-flex min-h-9 items-center text-[13px] text-tinta/65 transition-colors hover:text-tinta"
      >
        Admin
      </Link>
    </li>
  );
}
