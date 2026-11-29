import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/**
 * Tindakan admin pada satu akun.
 *
 * Tiga aksi, semuanya menulis jejak ke `admin_audit` lewat fungsi
 * `catat_admin()` supaya tidak ada perubahan yang lolos tanpa catatan:
 *   - `plan`    : ubah paket + tanggal berakhir (billing manual). `lifetime`
 *                 berarti permanen: `plan_until` selalu null.
 *   - `suspend` : tangguhkan atau buka
 *   - `revoke`  : cabut lisensi (kembali ke gratis)
 *
 * Hanya email di ADMIN_EMAILS. Service key tidak pernah meninggalkan server.
 */
const AKSI = new Set(["plan", "suspend", "revoke"]);

function daftarAdmin(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export async function POST(request: Request) {
  const sb = await supabaseServer({ tulisCookie: true });
  const admin = await supabaseAdmin();
  if (!sb || !admin) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Supabase belum dikonfigurasi." } },
      { status: 503 },
    );
  }

  const {
    data: { user },
  } = await sb.auth.getUser();
  const diizinkan = daftarAdmin();
  if (!user || !user.email || !diizinkan.includes(user.email.toLowerCase())) {
    // 404, bukan 403: halaman admin tidak mengumumkan keberadaannya.
    return NextResponse.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  }

  let body: {
    profileId?: string;
    aksi?: string;
    plan?: string;
    planUntil?: string | null;
    suspended?: boolean;
    alasan?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Body bukan JSON." } },
      { status: 400 },
    );
  }

  const { profileId, aksi } = body;
  if (!profileId || !aksi || !AKSI.has(aksi)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "profileId dan aksi wajib." } },
      { status: 400 },
    );
  }

  const patch: Record<string, unknown> = {};
  let detail: Record<string, unknown> = {};

  if (aksi === "plan") {
    const plan = String(body.plan || "");
    if (!["free", "monthly", "yearly", "lifetime"].includes(plan)) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "plan harus free, monthly, yearly, atau lifetime.",
          },
        },
        { status: 400 },
      );
    }
    // Tanggal berakhir dihitung di sini kalau tidak dikirim: bulanan 30 hari,
    // tahunan 365 hari. Admin boleh menimpanya untuk kasus khusus.
    //
    // `lifetime` selalu tanpa tanggal berakhir. Kalau ada planUntil yang ikut
    // terkirim dari klien lama, nilainya dibuang: paket permanen yang punya
    // tanggal berakhir akan berhenti jadi permanen pada tanggal itu, dan itu
    // bukan yang dibeli client.
    let until: string | null = body.planUntil ?? null;
    if (plan === "lifetime") {
      until = null;
    } else if (!until && plan !== "free") {
      const d = new Date();
      d.setDate(d.getDate() + (plan === "yearly" ? 365 : 30));
      until = d.toISOString();
    }
    if (plan === "free") until = null;
    patch.plan = plan;
    patch.plan_until = until;
    detail = { plan, plan_until: until };
  }

  if (aksi === "suspend") {
    const suspended = Boolean(body.suspended);
    patch.suspended = suspended;
    patch.suspended_reason = suspended ? String(body.alasan || "ditangguhkan admin") : null;
    detail = { suspended, alasan: patch.suspended_reason };
  }

  if (aksi === "revoke") {
    patch.plan = "free";
    patch.plan_until = null;
    detail = { plan: "free", dicabut: true };
  }

  const { error } = await admin.from("profiles").update(patch).eq("id", profileId);
  if (error) {
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: error.message } },
      { status: 500 },
    );
  }

  // Jejak wajib. Kalau gagal, perubahan sudah terjadi tetapi admin harus tahu.
  const { error: auditErr } = await admin.rpc("catat_admin", {
    p_admin: user.email,
    p_profile: profileId,
    p_aksi: aksi,
    p_detail: detail,
  });

  return NextResponse.json({
    ok: true,
    aksi,
    tercatat: !auditErr,
    peringatan: auditErr ? `Perubahan tersimpan tetapi jejak gagal: ${auditErr.message}` : null,
  });
}
