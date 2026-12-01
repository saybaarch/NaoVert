import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import KepalaHalaman from "@/components/kepala-halaman";
import { supabaseServer } from "@/lib/supabase/server";
import { apakahAdmin } from "@/lib/admin";
import { rupiah } from "@/lib/harga";

export const metadata: Metadata = {
  title: "Akun",
  description: "Status akun, paket, dan sisa kuota konversi hari ini.",
  robots: { index: false, follow: false },
};

/** Nama paket dalam bahasa yang dipakai halaman harga. */
const NAMA_PAKET: Record<string, string> = {
  free: "Gratis",
  monthly: "Bulanan",
  yearly: "Tahunan",
  lifetime: "Permanen",
};

/** Paket yang tidak punya tanggal berakhir. */
const PERMANEN = "lifetime";

export default async function HalamanAkun({
  searchParams,
}: {
  searchParams: Promise<{ terhubung?: string }>;
}) {
  const { terhubung } = await searchParams;

  const sb = await supabaseServer();
  if (!sb) {
    return (
      <>
        <KepalaHalaman label="Akun" judul="Supabase belum dikonfigurasi" />
        <div className="wadah pb-24">
          <p className="text-[13.5px] leading-relaxed text-tinta-2">
            Isi kredensial Supabase di <code>.env.local</code> lalu jalankan ulang
            server.
          </p>
        </div>
      </>
    );
  }

  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/login");

  // Profil dibaca lewat RLS: policy "baca profil sendiri" hanya mengembalikan
  // baris milik pengguna yang sedang masuk.
  const { data: profil } = await sb
    .from("profiles")
    .select("id, email, plan, plan_until, suspended, suspended_reason, is_first_account, created_at")
    .eq("id", user.id)
    .maybeSingle();

  const hariIni = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }),
  )
    .toISOString()
    .slice(0, 10);

  const { data: pakai } = await sb
    .from("usage")
    .select("files_converted")
    .eq("profile_id", user.id)
    .eq("day", hariIni)
    .maybeSingle();

  const terpakai = pakai?.files_converted ?? 0;
  const premium =
    profil && profil.plan !== "free" && (!profil.plan_until || new Date(profil.plan_until) > new Date());
  // Akun turunan perangkat yang sudah terdaftar tidak dapat jatah gratis.
  const kuotaBerlaku = !premium && profil?.is_first_account !== false;
  const sisa = kuotaBerlaku ? Math.max(0, 5 - terpakai) : null;

  const penyedia = user.app_metadata?.provider as string | undefined;

  const baris = [
    { label: "Email", isi: profil?.email || user.email || "—" },
    {
      label: "Cara masuk",
      isi: penyedia === "email" ? "Tautan email" : penyedia === "google" ? "Google" : penyedia || "—",
    },
    { label: "Paket", isi: NAMA_PAKET[profil?.plan ?? "free"] ?? "Gratis" },
    {
      label: "Berlaku sampai",
      isi:
        profil?.plan === PERMANEN
          ? "Selamanya"
          : profil?.plan_until
            ? new Date(profil.plan_until).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })
            : "—",
    },
    {
      label: "Kuota hari ini",
      isi: premium
        ? "Tanpa batas"
        : kuotaBerlaku
          ? `${terpakai} dari 5 berkas terpakai`
          : "Tidak berlaku",
    },
  ];

  return (
    <>
      <KepalaHalaman
        label="Akun"
        judul={
          <>
            {profil?.email?.split("@")[0] || "Akun Anda"}
            <span className="text-tinta-3">.</span>
          </>
        }
        penjelas={
          premium
            ? "Paket aktif. Konversi tanpa batas harian, dan lisensi berlaku di perangkat yang Anda pakai."
            : "Paket gratis. Lima berkas per hari; paket bulanan membuka batas itu."
        }
      />

      <div className="wadah pb-24">
        <div className="max-w-[560px]">
          {terhubung === "1" ? (
            <p className="mb-8 text-[13px] leading-relaxed text-tinta-2">
              Aplikasi terhubung. Kembali ke NaoVert.
            </p>
          ) : null}

          {profil?.suspended ? (
            <div className="mb-8 rounded-2xl border border-tembaga/40 bg-sorot px-5 py-4">
              <p className="text-[13px] leading-relaxed text-tinta-2">
                <b className="text-tinta">Akun ditangguhkan.</b>{" "}
                {profil.suspended_reason || "Hubungi kami untuk membukanya kembali."}
              </p>
              <a
                href={`mailto:sayba.arch@gmail.com?subject=${encodeURIComponent(
                  `Buka suspend akun NaoVert ${profil.id}`,
                )}`}
                className="tombol tombol-garis mt-4"
              >
                Hubungi dukungan
              </a>
            </div>
          ) : null}

          {profil && !profil.is_first_account ? (
            <p className="mb-8 rounded-2xl border border-garis px-5 py-4 text-[13px] leading-relaxed text-tinta-2">
              <b className="text-tinta">Kuota gratis tidak berlaku.</b> Akun ini
              dibuat dari perangkat yang sudah punya akun NaoVert, jadi jatah
              gratis 5 berkas per hari tidak berlaku.
            </p>
          ) : null}

          <dl className="divide-y divide-garis border-y border-garis">
            {baris.map((b) => (
              <div key={b.label} className="flex items-baseline justify-between gap-6 py-4">
                <dt className="text-[12px] uppercase tracking-[0.12em] text-tinta-3">
                  {b.label}
                </dt>
                <dd className="text-right text-[14px] text-tinta">{b.isi}</dd>
              </div>
            ))}
          </dl>

          {sisa !== null ? (
            <p className="mt-4 text-[12.5px] leading-relaxed text-tinta-3">
              Sisa {sisa} berkas hari ini. Kuota direset tengah malam WIB.
            </p>
          ) : null}

          <div className="mt-10 flex flex-wrap gap-3">
            {!premium ? (
              <Link href="/pricing" className="tombol">
                Lihat paket lisensi
              </Link>
            ) : null}
            <a href="/logout" className="tombol tombol-garis">
              Keluar
            </a>
            {apakahAdmin(profil?.email || user.email) ? (
              <Link href="/admin" className="tombol tombol-garis">
                Kelola akun di panel admin
              </Link>
            ) : null}
          </div>

          <p className="mt-10 border-t border-garis pt-6 text-[12.5px] leading-relaxed text-tinta-3">
            {rupiah.format(15_000)} per bulan, atau {rupiah.format(150_000)} per
            tahun. Pembayaran lewat QRIS.{" "}
            <Link href="/privacy" className="underline decoration-garis underline-offset-4">
              Cara data Anda disimpan
            </Link>
            .
          </p>
        </div>
      </div>
    </>
  );
}
