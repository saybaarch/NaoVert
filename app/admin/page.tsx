import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import AksiAkun from "@/components/aksi-akun";

export const metadata: Metadata = {
  title: "Panel admin",
  robots: { index: false, follow: false },
};

/** Hanya email di ADMIN_EMAILS yang boleh masuk. Dipisah koma. */
function daftarAdmin(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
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

  const diizinkan = daftarAdmin();
  if (!user.email || !diizinkan.includes(user.email.toLowerCase())) {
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
  const devMap = new Map<string, number>();
  for (const d of perangkat ?? []) {
    devMap.set(d.profile_id, (devMap.get(d.profile_id) ?? 0) + 1);
  }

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

      <div className="mt-8 overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-garis text-[11px] uppercase tracking-[0.1em] text-tinta-3">
              <th className="py-3 pr-4 font-semibold">Email</th>
              <th className="py-3 pr-4 font-semibold">Paket</th>
              <th className="py-3 pr-4 font-semibold">Berlaku</th>
              <th className="py-3 pr-4 font-semibold">Hari ini</th>
              <th className="py-3 pr-4 font-semibold">Perangkat</th>
              <th className="py-3 pr-4 font-semibold">Status</th>
              <th className="py-3 font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {(profil ?? []).map((p) => (
              <tr key={p.id} className="border-b border-garis/60">
                <td className="py-3 pr-4">{p.email || "—"}</td>
                <td className="py-3 pr-4">{p.plan}</td>
                <td className="py-3 pr-4">
                  {p.plan_until
                    ? new Date(p.plan_until).toLocaleDateString("id-ID")
                    : "—"}
                </td>
                <td className="py-3 pr-4">{pakaiMap.get(p.id) ?? 0}/5</td>
                <td className="py-3 pr-4">{devMap.get(p.id) ?? 0}</td>
                <td className="py-3 pr-4">
                  {p.suspended ? (
                    <span className="text-tembaga">ditangguhkan</span>
                  ) : (
                    <span className="text-tinta-3">aktif</span>
                  )}
                </td>
                <td className="py-3">
                  <AksiAkun
                    profileId={p.id}
                    email={p.email || "—"}
                    plan={p.plan}
                    suspended={p.suspended}
                  />
                </td>
              </tr>
            ))}
            {!profil?.length ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-tinta-3">
                  Belum ada akun.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}
