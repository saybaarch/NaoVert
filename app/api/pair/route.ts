import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { cors } from "@/lib/cors";

/**
 * Tukar kode pairing menjadi token perangkat.
 *
 * Aplikasi desktop menampilkan kode 10 karakter; pengguna menyelesaikan login
 * Google di peramban, dan `/auth/callback` menulis baris `pairing`. Di sini kode
 * itu ditukar menjadi token yang disimpan di mesin pengguna.
 *
 * Yang disimpan server hanya sha256(token). Token mentah tidak pernah masuk log,
 * pesan galat, atau database.
 */
export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: cors(request.headers.get("origin")),
  });
}

function jawab(
  asal: string | null,
  body: unknown,
  status: number,
) {
  return NextResponse.json(body, { status, headers: cors(asal) });
}

export async function POST(request: Request) {
  const asal = request.headers.get("origin");

  let kode = "";
  try {
    const isi = (await request.json()) as { kode?: unknown };
    kode = typeof isi?.kode === "string" ? isi.kode.trim() : "";
  } catch {
    kode = "";
  }
  if (kode.length < 4 || kode.length > 32) {
    return jawab(asal, { error: { code: "NOT_FOUND" } }, 404);
  }

  const admin = await supabaseAdmin();
  if (!admin) {
    return jawab(asal, { error: { code: "NOT_CONFIGURED" } }, 503);
  }

  // Satu operasi: baris hanya terhapus bila belum kedaluwarsa, sehingga kode
  // tidak bisa dipakai dua kali meski dua permintaan datang bersamaan.
  const { data: baris, error } = await admin
    .from("pairing")
    .delete()
    .eq("kode", kode)
    .gt("kedaluwarsa", new Date().toISOString())
    .select("profile_id")
    .maybeSingle();

  if (error) {
    // Tabel belum ada = migrasi 0003 belum diterapkan, bukan kesalahan pemanggil.
    // Dibedakan supaya pesan di log server menunjuk penyebabnya, bukan "500".
    const belumDimigrasi = error.code === "PGRST205" || /does not exist/i.test(error.message || "");
    return jawab(
      asal,
      { error: { code: belumDimigrasi ? "NOT_CONFIGURED" : "INTERNAL_ERROR" } },
      belumDimigrasi ? 503 : 500,
    );
  }
  if (!baris?.profile_id) {
    return jawab(asal, { error: { code: "NOT_FOUND" } }, 404);
  }

  const token = crypto.randomBytes(32).toString("hex");
  const token_hash = crypto.createHash("sha256").update(token).digest("hex");

  const { error: galatSimpan } = await admin
    .from("token_perangkat")
    .insert({ profile_id: baris.profile_id, token_hash });

  if (galatSimpan) {
    return jawab(asal, { error: { code: "INTERNAL_ERROR" } }, 500);
  }

  return jawab(asal, { token }, 200);
}
