import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { cors } from "@/lib/cors";

/**
 * Buat baris pairing dari peramban yang sudah punya sesi.
 *
 * Alur desktop: aplikasi menampilkan kode 10 karakter dan membuka `/login?kode=`
 * di peramban. Setelah pengguna selesai masuk, halaman itu memanggil endpoint
 * ini; baris `pairing` terbentuk dan aplikasi menukar kode tersebut menjadi token
 * perangkat lewat `/api/pair`.
 *
 * Kenapa sesi dibaca dari cookie, bukan header `Authorization`: yang berhak
 * membuat pairing hanyalah peramban yang baru saja membuktikan identitasnya ke
 * Supabase. Token perangkat dikirim di header `Authorization` oleh aplikasi
 * desktop, dan menerima header itu di sini berarti memungkinkan satu mesin yang
 * sudah terdaftar memasang akun lain ke dirinya sendiri. Cookie `sb-*` bersifat
 * `same-origin` + HttpOnly, jadi hanya peramban pemilik sesi yang bisa memakainya.
 */
const UMUR_MENIT = 10;

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: cors(request.headers.get("origin")),
  });
}

function jawab(asal: string | null, body: unknown, status: number) {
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

  // Bentuk yang sama dengan `/api/pair`: kode terlalu pendek atau terlalu
  // panjang dijawab 404, bukan 400, supaya endpoint ini tidak memberi tahu
  // panjang kode yang sah.
  if (kode.length < 4 || kode.length > 32) {
    return jawab(asal, { error: { code: "NOT_FOUND" } }, 404);
  }

  const sb = await supabaseServer({ tulisCookie: false });
  if (!sb) {
    return jawab(asal, { error: { code: "NOT_CONFIGURED" } }, 503);
  }

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user?.id) {
    return jawab(asal, { error: { code: "UNAUTHORIZED" } }, 401);
  }

  const admin = await supabaseAdmin();
  if (!admin) {
    return jawab(asal, { error: { code: "NOT_CONFIGURED" } }, 503);
  }

  const sekarang = Date.now();
  const { error } = await admin.from("pairing").upsert(
    {
      kode,
      profile_id: user.id,
      dibuat: new Date(sekarang).toISOString(),
      kedaluwarsa: new Date(sekarang + UMUR_MENIT * 60 * 1000).toISOString(),
    },
    { onConflict: "kode" },
  );

  if (error) {
    // Tabel belum ada = migrasi pairing belum diterapkan; bukan salah pemanggil.
    const belumDimigrasi =
      error.code === "PGRST205" || /does not exist/i.test(error.message || "");
    return jawab(
      asal,
      { error: { code: belumDimigrasi ? "NOT_CONFIGURED" : "INTERNAL_ERROR" } },
      belumDimigrasi ? 503 : 500,
    );
  }

  return jawab(asal, { ok: true }, 200);
}
