import type { Metadata } from "next";
import BelumKonfigurasi from "@/components/belum-konfigurasi";
import KartuRingkasan from "@/components/kartu-ringkasan";
import { BATAS_PAKAI, muatDataAdmin } from "@/lib/admin/data";
import { penjagaAdmin } from "@/lib/admin/penjaga";

export const metadata: Metadata = {
  title: "Kuota · Panel admin",
  robots: { index: false, follow: false },
};

/** Batas kuota gratis harian — angka yang sama dengan yang dipakai /api/kuota. */
const KUOTA_GRATIS = 5;
const TAMPIL = 300;

/**
 * Bagian Kuota.
 *
 * Memakai kolom `usage.files_converted` untuk hari ini, bukan kolom terhitung
 * di profil: kuota adalah soal "hari ini sudah berapa", dan satu-satunya sumber
 * jawabannya adalah baris pemakaian harian.
 *
 * Akun turunan perangkat (`is_first_account = false`) sengaja tidak dapat kuota
 * gratis — itu aturan yang membuat satu mesin tidak bisa dipakai banyak orang
 * sekaligus. Halaman ini menandainya supaya yang terlihat penuh tidak disangka
 * penyalahgunaan.
 */
export default async function HalamanKuota({
  searchParams,
}: {
  searchParams: Promise<{ saring?: string }>;
}) {
  const { saring } = await searchParams;
  const mode =
    saring === "penuh" || saring === "gratis" || saring === "turunan" ? saring : "semua";

  // Lihat alasannya di `app/admin/page.tsx`.
  await penjagaAdmin();

  const data = await muatDataAdmin();
  if (!data) {
    return (
      <section>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Kuota</h1>
        <div className="mt-4">
          <BelumKonfigurasi />
        </div>
      </section>
    );
  }

  const baris = Array.from(data.pakaiHariIni, ([id, terpakai]) => {
    const profil = data.profil.get(id);
    const plan = profil?.plan ?? "free";
    const premium =
      plan !== "free" &&
      (!profil?.plan_until || new Date(profil.plan_until) > new Date());
    const bolehKuota = profil?.is_first_account !== false;
    return {
      id,
      email: data.email.get(id) || "",
      terpakai,
      plan,
      premium,
      bolehKuota,
      label: premium ? "∞" : bolehKuota ? `${terpakai}/${KUOTA_GRATIS}` : "—",
      status: premium
        ? "tanpa batas"
        : !bolehKuota
          ? "akun turunan"
          : terpakai >= KUOTA_GRATIS
            ? "kuota penuh"
            : "masih ada sisa",
    };
  });

  const cocok = baris.filter((b) => {
    if (mode === "penuh") return b.status === "kuota penuh";
    if (mode === "gratis") return b.premium === false && b.bolehKuota;
    if (mode === "turunan") return b.premium === false && !b.bolehKuota;
    return true;
  });

  const gratis = baris.filter((b) => !b.premium);
  const penuh = baris.filter((b) => b.status === "kuota penuh").length;
  const rata = baris.length
    ? (baris.reduce((n, b) => n + b.terpakai, 0) / baris.length).toFixed(1)
    : "0";

  return (
    <section>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
        Panel admin
      </p>
      <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.02em]">Kuota</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tinta-2">
        Pemakaian harian {data.hariIni}. Batas gratis {KUOTA_GRATIS} berkas per hari
        untuk akun pertama di sebuah perangkat; paket berbayar tidak dibatasi.
        {data.pakaiTerpotong
          ? ` Total seumur akun dihitung dari ${BATAS_PAKAI.toLocaleString("id-ID")} baris terbaru.`
          : ""}
      </p>

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuRingkasan
          label="Akun memakai hari ini"
          nilai={baris.length}
          catatan="Baris usage untuk tanggal ini"
        />
        <KartuRingkasan
          label="Konversi hari ini"
          nilai={data.konversiHariIni}
          catatan="Jumlah seluruh berkas terkonversi"
        />
        <KartuRingkasan
          label="Kuota penuh"
          nilai={penuh}
          catatan={`Pakai ${KUOTA_GRATIS} berkas, akun gratis`}
        />
        <KartuRingkasan
          label="Rata-rata per akun"
          nilai={rata}
          catatan="Berkas per akun yang aktif hari ini"
        />
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-2">
        {[
          { nilai: "semua", label: "Semua" },
          { nilai: "gratis", label: "Akun gratis" },
          { nilai: "penuh", label: "Kuota penuh" },
          { nilai: "turunan", label: "Akun turunan" },
        ].map((o) => {
          const aktif = mode === o.nilai;
          return (
            <a
              key={o.nilai}
              href={o.nilai === "semua" ? "/admin/quota" : `/admin/quota?saring=${o.nilai}`}
              aria-current={aktif ? "true" : undefined}
              className={
                aktif
                  ? "inline-flex min-h-[36px] items-center rounded-lg border border-tembaga/45 bg-sorot px-3 text-[12.5px] font-semibold text-tembaga-teks"
                  : "inline-flex min-h-[36px] items-center rounded-lg border border-garis px-3 text-[12.5px] text-tinta-2 transition-colors hover:bg-timbul hover:text-tinta"
              }
            >
              {o.label}
            </a>
          );
        })}
        <p className="text-[12px] tabular-nums text-tinta-2" role="status">
          {cocok.length.toLocaleString("id-ID")} dari {baris.length.toLocaleString("id-ID")} akun
        </p>
      </div>

      {cocok.length ? (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <caption className="sr-only">Pemakaian kuota hari ini per akun</caption>
            <thead>
              <tr className="border-b border-garis">
                <th
                  scope="col"
                  className="py-2 pr-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Email
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Paket
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Terpakai
                </th>
                <th
                  scope="col"
                  className="py-2 text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {cocok.slice(0, TAMPIL).map((b) => (
                <tr key={b.id} className="border-b border-garis/70">
                  <td className="max-w-[280px] py-2 pr-3">
                    <span
                      className="block truncate text-[12.5px] text-tinta"
                      title={b.email || b.id}
                    >
                      {b.email || b.id.slice(0, 8)}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-[12px] text-tinta-2">{b.plan}</td>
                  <td className="py-2 pr-3 text-right text-[12.5px] tabular-nums text-tinta">
                    {b.label}
                  </td>
                  <td className="py-2 text-right text-[12px] text-tinta-2">{b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {cocok.length > TAMPIL ? (
            <p className="mt-3 text-[11.5px] leading-relaxed text-tinta-2">
              {TAMPIL} baris pertama ditampilkan. Saring untuk mempersempit daftar.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 text-[12.5px] leading-relaxed text-tinta-2">
          {baris.length
            ? "Tidak ada akun pada kelompok itu hari ini."
            : "Belum ada konversi hari ini."}
        </p>
      )}
    </section>
  );
}
