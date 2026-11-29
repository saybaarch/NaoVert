import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { cors } from "@/lib/cors";

/**
 * Status dan konsumsi kuota.
 *
 * Dua jalur identitas, satu bentuk jawaban:
 *   * **Bearer token perangkat** — dipakai aplikasi desktop. Token dicari lewat
 *     `token_perangkat.token_hash`; tidak ada sesi, tidak ada cookie.
 *   * **Cookie sesi Supabase** — perilaku lama, dipakai peramban. Tidak berubah.
 *
 * Semua balasan membawa header CORS karena aplikasi berjalan di origin
 * `http://tauri.localhost`.
 */

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: cors(request.headers.get("origin")),
  });
}

/** `Bearer <token>` → profile_id, atau null bila tidak ada/kedaluwarsa. */
async function profilDariToken(
  admin: NonNullable<Awaited<ReturnType<typeof supabaseAdmin>>>,
  request: Request,
): Promise<string | null> {
  const kepala = request.headers.get("authorization") || "";
  const cocok = /^Bearer\s+(\S+)$/i.exec(kepala.trim());
  if (!cocok) return null;

  const token_hash = crypto.createHash("sha256").update(cocok[1]).digest("hex");
  const { data } = await admin
    .from("token_perangkat")
    .select("id, profile_id")
    .eq("token_hash", token_hash)
    .maybeSingle();
  if (!data?.profile_id) return null;

  await admin
    .from("token_perangkat")
    .update({ terakhir: new Date().toISOString() })
    .eq("id", data.id);

  return data.profile_id as string;
}

/**
 * Catat perangkat yang dipakai, lalu tanya server apakah akun ini dipakai di
 * lebih dari satu mesin. `true` = akun baru saja ditangguhkan.
 *
 * Kegagalan di sini tidak boleh menggagalkan permintaan: pencatatan perangkat
 * adalah pengaman tambahan, bukan syarat memakai kuota. Token tidak pernah
 * dicetak, hanya kode galatnya.
 */
async function catatPerangkat(
  admin: NonNullable<Awaited<ReturnType<typeof supabaseAdmin>>>,
  request: Request,
  profileId: string,
): Promise<boolean> {
  const sidik = (request.headers.get("x-perangkat") || "").trim();
  if (sidik && sidik.length <= 200) {
    const { error } = await admin
      .from("devices")
      .upsert(
        { profile_id: profileId, fingerprint: sidik, last_seen: new Date().toISOString() },
        { onConflict: "profile_id,fingerprint" },
      );
    if (error) console.error("devices upsert gagal:", error.code, error.message);
  }

  const { data, error } = await admin.rpc("cek_perangkat_ganda", { p_profile: profileId });
  if (error) {
    console.error("cek_perangkat_ganda gagal:", error.code, error.message);
    return false;
  }
  return data === true;
}

function hariIni() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }))
    .toISOString()
    .slice(0, 10);
}

/** Bentuk jawaban GET, sama untuk kedua jalur. */
async function statusKuota(
  admin: NonNullable<Awaited<ReturnType<typeof supabaseAdmin>>>,
  profileId: string,
) {
  const { data: profil } = await admin
    .from("profiles")
    .select("plan, plan_until, suspended")
    .eq("id", profileId)
    .maybeSingle();

  const { data: pakai } = await admin
    .from("usage")
    .select("files_converted")
    .eq("profile_id", profileId)
    .eq("day", hariIni())
    .maybeSingle();

  const premium =
    profil && profil.plan !== "free" && (!profil.plan_until || new Date(profil.plan_until) > new Date());

  return {
    plan: profil?.plan ?? "free",
    premium: Boolean(premium),
    suspended: Boolean(profil?.suspended),
    terpakai: pakai?.files_converted ?? 0,
    sisa: premium ? null : Math.max(0, 5 - (pakai?.files_converted ?? 0)),
  };
}

export async function GET(request: Request) {
  const asal = request.headers.get("origin");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return NextResponse.json({ error: { code: "NOT_CONFIGURED" } }, { status: 503, headers: cors(asal) });
  }

  // ---------------------------------------------------------- jalur bearer
  if (/^Bearer\s+\S+/i.test((request.headers.get("authorization") || "").trim())) {
    const admin = await supabaseAdmin();
    if (!admin) {
      return NextResponse.json({ error: { code: "NOT_CONFIGURED" } }, { status: 503, headers: cors(asal) });
    }
    const profileId = await profilDariToken(admin, request);
    if (!profileId) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401, headers: cors(asal) });
    }
    if (await catatPerangkat(admin, request, profileId)) {
      return NextResponse.json(
        { error: { code: "ACCOUNT_SUSPENDED" } },
        { status: 403, headers: cors(asal) },
      );
    }
    return NextResponse.json(await statusKuota(admin, profileId), { headers: cors(asal) });
  }

  // ---------------------------------------------------------- jalur cookie
  const { createServerClient } = await import("@supabase/ssr");
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: () => {},
    },
  });

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401, headers: cors(asal) });
  }

  const { data: profil } = await sb
    .from("profiles")
    .select("plan, plan_until, suspended")
    .eq("id", user.id)
    .maybeSingle();

  const { data: pakai } = await sb
    .from("usage")
    .select("files_converted")
    .eq("profile_id", user.id)
    .eq("day", hariIni())
    .maybeSingle();

  const premium =
    profil && profil.plan !== "free" && (!profil.plan_until || new Date(profil.plan_until) > new Date());

  return NextResponse.json(
    {
      plan: profil?.plan ?? "free",
      premium: Boolean(premium),
      suspended: Boolean(profil?.suspended),
      terpakai: pakai?.files_converted ?? 0,
      sisa: premium ? null : Math.max(0, 5 - (pakai?.files_converted ?? 0)),
    },
    { headers: cors(asal) },
  );
}

export async function POST(request: Request) {
  const asal = request.headers.get("origin");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Supabase belum dikonfigurasi." } },
      { status: 503, headers: cors(asal) },
    );
  }

  // ---------------------------------------------------------- jalur bearer
  if (/^Bearer\s+\S+/i.test((request.headers.get("authorization") || "").trim())) {
    const admin = await supabaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: { code: "NOT_CONFIGURED", message: "Supabase belum dikonfigurasi." } },
        { status: 503, headers: cors(asal) },
      );
    }
    const profileId = await profilDariToken(admin, request);
    if (!profileId) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Masuk dulu untuk memakai kuota." } },
        { status: 401, headers: cors(asal) },
      );
    }

    // profile_id berasal dari token yang sudah diverifikasi server, bukan body.
    // Diperiksa sebelum kuota dikonsumsi: akun yang baru ditangguhkan tidak
    // boleh memakai jatahnya lagi.
    if (await catatPerangkat(admin, request, profileId)) {
      return NextResponse.json(
        { error: { code: "ACCOUNT_SUSPENDED" } },
        { status: 403, headers: cors(asal) },
      );
    }

    const { data, error } = await admin.rpc("consume_quota_untuk", { p_profile: profileId });
    if (error) {
      return NextResponse.json(
        { error: { code: "INTERNAL_ERROR", message: "Fungsi kuota gagal dijalankan." } },
        { status: 500, headers: cors(asal) },
      );
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return NextResponse.json(
        { error: { code: "INTERNAL_ERROR", message: "Fungsi kuota tidak menjawab." } },
        { status: 500, headers: cors(asal) },
      );
    }
    return NextResponse.json(
      {
        allowed: Boolean(row.allowed),
        sisa: row.sisa === null ? null : Number(row.sisa),
        alasan: String(row.alasan ?? ""),
      },
      { headers: cors(asal) },
    );
  }

  // ---------------------------------------------------------- jalur cookie
  // Sesi dibaca dengan klien ber-cookie, bukan dengan service role: `auth.uid()`
  // di dalam fungsi database bergantung pada JWT pengguna yang sebenarnya.
  const { createServerClient } = await import("@supabase/ssr");
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list: { name: string; value: string; options?: Record<string, unknown> }[]) => {
        for (const c of list) {
          try {
            jar.set(c.name, c.value, c.options);
          } catch {
            // Server Component tidak boleh menulis cookie; route handler bisa.
          }
        }
      },
    },
  });

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Masuk dulu untuk memakai kuota." } },
      { status: 401, headers: cors(asal) },
    );
  }

  // Identitas datang dari sesi yang sudah diverifikasi di atas, bukan dari body.
  // RPC-nya dijalankan dengan service role: `consume_quota()` sendiri hanya
  // memberi EXECUTE ke service_role (0001), jadi memanggilnya dengan JWT pengguna
  // selalu ditolak. `consume_quota_untuk` menerima profile_id yang sudah pasti.
  const admin = await supabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED" } },
      { status: 503, headers: cors(asal) },
    );
  }
  const { data, error } = await admin.rpc("consume_quota_untuk", { p_profile: user.id });
  if (error) {
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Fungsi kuota gagal dijalankan." } },
      { status: 500, headers: cors(asal) },
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Fungsi kuota tidak menjawab." } },
      { status: 500, headers: cors(asal) },
    );
  }

  return NextResponse.json(
    {
      allowed: Boolean(row.allowed),
      sisa: row.sisa === null ? null : Number(row.sisa),
      alasan: String(row.alasan ?? ""),
    },
    { headers: cors(asal) },
  );
}
