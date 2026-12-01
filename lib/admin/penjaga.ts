import "server-only";

import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { apakahAdmin } from "@/lib/admin";

/**
 * Pagar satu pintu untuk seluruh segmen `/admin`.
 *
 * Dipanggil dari `app/admin/layout.tsx`, jadi setiap halaman baru di bawah
 * `/admin` otomatis ikut terjaga; lupa memanggilnya di satu file tidak lagi
 * berarti membuka data semua pengguna.
 *
 * Dua jawaban berbeda karena dua keadaan berbeda:
 * - belum punya sesi -> `redirect("/login")`, sebab memang itu tindakannya;
 * - punya sesi tapi bukan admin -> `notFound()`, bukan 403. Panel admin tidak
 *   mengumumkan keberadaannya kepada siapa pun yang bukan admin.
 *
 * Mutasi (ubah paket, tangguhkan, cabut lisensi) tetap memeriksa `apakahAdmin`
 * sendiri di `/api/admin/aksi`. Pagar tampilan dan pagar aksi tidak boleh
 * berbagi nasib: kalau suatu hari ada yang melepas layout, mutasinya tetap
 * tertutup.
 */
export async function penjagaAdmin(): Promise<{ email: string; konfigurasi: boolean }> {
  const sb = await supabaseServer();
  if (!sb) return { email: "", konfigurasi: false };

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/login");
  if (!apakahAdmin(user.email)) notFound();

  return { email: user.email || "", konfigurasi: true };
}
