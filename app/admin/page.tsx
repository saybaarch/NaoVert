import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { apakahAdmin } from "@/lib/admin";
import AksiAkun from "@/components/aksi-akun";
import SaringAkun, { type BarisAkun } from "@/components/saring-akun";

export const metadata: Metadata = {
  title: "Panel admin",
  robots: { index: false, follow: false },
};

/** Angka ringkasan yang benar benar dipakai admin saat membuka halaman ini. */
function Ringkasan({ label, nilai }: { label: string; nilai: number }) {
  return (
    <div className="rounded-xl border border-garis px-4 py-3">
      <p className="font-angka text-[20px] font-medium tabular-nums text-tinta">{nilai}</p>
      <p className="mt-0.5 text-[11.5px] text-tinta-3">{label}</p>
    </div>
  );
}

export default async function HalamanAdmin() {
  const sb = await supabaseServer();
  const admin = await supabaseAdmin();

  if (!sb || !admin) {
    return (
      <main className="wadah py-24">
        <h1 className="text-[22px] font-semibold">Panel admin belum dikonfigurasi</h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-tinta-2">
          Isi <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
          <code>SUPABASE_SERVICE_ROLE_KEY</code>, dan <code>ADMIN_EMAILS</code> di{" "}
          <code>.env.local</code>.
        </p>
      </main>
    );
  }

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/masuk");

  if (!apakahAdmin(user.email)) {
    // notFound(), bukan 403: halaman admin tidak mengumumkan keberadaannya.
    notFound();
  }

  // Service role: satu-satunya tempat yang boleh membaca semua baris. RLS tidak
  // berlaku di sini, jadi kunci ini tidak pernah dikirim ke browser.
  const { data: profil, error } = await admin
    .from("profiles")
    .select("id, email, plan, plan_until, suspended, is_first_account, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  const hariIni = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }),
  )
    .toISOString()
    .slice(0, 10);

  const { data: pakai } = await admin
    .from("usage")
    .select("profile_id, files_converted")
    .eq("day", hariIni);

  const { data: perangkat } = await admin
    .from("devices")
    .select("profile_id, fingerprint, last_seen");

  const pakaiMap = new Map((pakai ?? []).map((p) => [p.profile_id, p.files_converted]));
  const devMap = new Map<string, string[]>();
  for (const d of perangkat ?? []) {
    const daftar = devMap.get(d.profile_id) ?? [];
    daftar.push(d.fingerprint);
    devMap.set(d.profile_id, daftar);
  }

  const sekarang = new Date();
  const premiumAktif = (profil ?? []).filter(
    (p) => p.plan !== "free" && (!p.plan_until || new Date(p.plan_until) > sekarang),
  ).length;
  const ditangguhkan = (profil ?? []).filter((p) => p.suspended).length;
  const konversiHariIni = (pakai ?? []).reduce(
    (n, p) => n + (p.files_converted ?? 0),
    0,
  );

  // Satu sumber data: baris tabel dibentuk di sini, dipakai untuk ringkasan dan
  // untuk pencarian di komponen klien.
  const baris: BarisAkun[] = (profil ?? []).map((p) => {
    const sidik = devMap.get(p.id) ?? [];
    return {
      id: p.id,
      email: p.email || "",
      plan: p.plan,
      planUntil: p.plan_until,
      terpakai: pakaiMap.get(p.id) ?? 0,
      perangkat: sidik.length,
      perangkatLabel: sidik.length
        ? sidik.slice(0, 3).map((f) => f.slice(0, 8)).join(", ") + (sidik.length > 3 ? "…" : "")
        : "",
      suspended: p.suspended,
      aksi: (
        <AksiAkun
          profileId={p.id}
          email={p.email || "—"}
          plan={p.plan}
          suspended={p.suspended}
        />
      ),
    };
  });

  return (
    <main className="wadah py-16">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-3">
        Admin
      </p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.02em]">Akun</h1>
      <p className="mt-2 text-[13px] text-tinta-2">
        {profil?.length ?? 0} akun, {perangkat?.length ?? 0} perangkat terdaftar.
        Perubahan paket, suspend, dan pencabutan lisensi tercatat di jejak admin.
      </p>

      {error ? (
        <p className="mt-6 rounded-xl border border-tembaga/40 bg-sorot px-4 py-3 text-[13px]">
          Gagal membaca akun: {error.message}
        </p>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Ringkasan label="Premium aktif" nilai={premiumAktif} />
        <Ringkasan label="Ditangguhkan" nilai={ditangguhkan} />
        <Ringkasan label="Konversi hari ini" nilai={konversiHariIni} />
      </div>

      <SaringAkun baris={baris} />
    </main>
  );
}
