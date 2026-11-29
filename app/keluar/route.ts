import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Keluar: hapus sesi, kembali ke beranda. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const sb = await supabaseServer();
  if (sb) await sb.auth.signOut();
  return NextResponse.redirect(new URL("/", url.origin));
}
