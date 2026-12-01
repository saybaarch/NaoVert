import type { Metadata } from "next";
import BelumKonfigurasi from "@/components/belum-konfigurasi";
import KartuRingkasan from "@/components/kartu-ringkasan";
import { BATAS_PERANGKAT, muatDataAdmin, tanggalJam } from "@/lib/admin/data";
import { penjagaAdmin } from "@/lib/admin/penjaga";

export const metadata: Metadata = {
  title: "Perangkat · Panel admin",
  robots: { index: false, follow: false },
};

/** Baris yang dirender; sisanya tetap dihitung di kartu. */
const TAMPIL = 300;

const HARI_WIB = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Bagian Perangkat.
 *
 * Sidik perangkat adalah kunci lisensi berjalan: satu akun bisa punya beberapa
 * mesin, dan satu mesin bisa dipakai beberapa akun (akun turunan tidak mendapat
 * kuota gratis). Halaman ini memperlihatkan pasangan itu apa adanya, termasuk
 * perangkat yang profilnya sudah tidak ada di daftar 500 akun terbaru.
 */
export default async function HalamanPerangkat({
  searchParams,
}: {
  searchParams: Promise<{ cari?: string }>;
}) {
  const { cari } = await searchParams;
  const q = (cari || "").trim().toLowerCase();

  // Lihat alasannya di `app/admin/page.tsx`.
  await penjagaAdmin();

  const data = await muatDataAdmin();
  if (!data) {
    return (
      <section>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Perangkat</h1>
        <div className="mt-4">
          <BelumKonfigurasi />
        </div>
      </section>
    );
  }

  const semua = data.perangkatSemua;
  const cocok = q
    ? semua.filter((d) => {
        const email = (data.email.get(d.profile_id) || "").toLowerCase();
        return email.includes(q) || d.fingerprint.toLowerCase().includes(q);
      })
    : semua;

  const aktifHariIni = semua.filter(
    (d) => d.last_seen && HARI_WIB.format(new Date(d.last_seen)) === data.hariIni,
  ).length;
  const akunTanpaProfil = new Set(
    semua.filter((d) => !data.profil.has(d.profile_id)).map((d) => d.profile_id),
  ).size;

  return (
    <section>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
        Panel admin
      </p>
      <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.02em]">Perangkat</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tinta-2">
        {data.totalPerangkat} perangkat terdaftar. Urutan terbaru lebih dulu.
        {semua.length >= BATAS_PERANGKAT
          ? ` Data dibatasi ${BATAS_PERANGKAT.toLocaleString("id-ID")} baris terbaru.`
          : ""}
      </p>

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuRingkasan
          label="Total perangkat"
          nilai={data.totalPerangkat}
          catatan="Seluruh baris tabel devices"
        />
        <KartuRingkasan
          label="Aktif hari ini"
          nilai={aktifHariIni}
          catatan={`Terlihat sejak 00.00 WIB, ${data.hariIni}`}
        />
        <KartuRingkasan
          label="Baris dimuat"
          nilai={semua.length}
          catatan="Dari tabel yang dibaca panel"
        />
        <KartuRingkasan
          label="Profil tidak dikenal"
          nilai={akunTanpaProfil}
          catatan="Perangkat milik akun di luar daftar terbaru"
        />
      </div>

      <form method="get" className="mt-7 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="cari-perangkat" className="block text-[12px] font-semibold text-tinta-2">
            Cari
          </label>
          <input
            id="cari-perangkat"
            name="cari"
            type="search"
            defaultValue={cari || ""}
            placeholder="email atau sidik"
            className="mt-1.5 h-11 w-full min-w-[240px] max-w-[320px] rounded-xl border border-garis bg-timbul px-4 text-[13px] text-tinta placeholder:text-tinta-2 focus:border-tembaga"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-11 items-center rounded-xl border border-garis-2 bg-timbul px-4 text-[13px] font-semibold text-tinta transition-colors hover:bg-panel-3"
        >
          Cari
        </button>
        {q ? (
          <a
            href="/admin/devices"
            className="inline-flex h-11 items-center rounded-xl px-3 text-[12.5px] text-tinta-2 underline decoration-garis underline-offset-4 hover:text-tinta"
          >
            Bersihkan
          </a>
        ) : null}
        <p className="text-[12px] tabular-nums text-tinta-2" role="status">
          {cocok.length.toLocaleString("id-ID")} dari {semua.length.toLocaleString("id-ID")}{" "}
          perangkat
        </p>
      </form>

      {cocok.length ? (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <caption className="sr-only">Daftar perangkat terakhir yang terlihat</caption>
            <thead>
              <tr className="border-b border-garis">
                <th
                  scope="col"
                  className="py-2 pr-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Sidik
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Akun
                </th>
                <th
                  scope="col"
                  className="py-2 text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Terakhir terlihat
                </th>
              </tr>
            </thead>
            <tbody>
              {cocok.slice(0, TAMPIL).map((d) => {
                const email = data.email.get(d.profile_id) || "";
                return (
                  <tr key={`${d.profile_id}-${d.fingerprint}`} className="border-b border-garis/70">
                    <td className="py-2 pr-3">
                      <code
                        className="font-mono text-[11.5px] text-tinta"
                        title={d.fingerprint}
                      >
                        {d.fingerprint.slice(0, 16)}
                      </code>
                    </td>
                    <td className="max-w-[280px] py-2 pr-3">
                      {email ? (
                        <span className="block truncate text-[12.5px] text-tinta" title={email}>
                          {email}
                        </span>
                      ) : (
                        <span className="text-[12px] text-tinta-3">
                          akun di luar daftar dimuat
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right text-[12px] text-tinta-2">
                      {tanggalJam(d.last_seen)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {cocok.length > TAMPIL ? (
            <p className="mt-3 text-[11.5px] leading-relaxed text-tinta-2">
              {TAMPIL} baris pertama ditampilkan; {cocok.length - TAMPIL} lainnya cocok
              dengan pencarian tetapi tidak dirender. Persempit pencarian untuk
              melihat sisanya.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 text-[12.5px] leading-relaxed text-tinta-2">
          {semua.length
            ? "Tidak ada perangkat yang cocok dengan kata kunci itu."
            : "Belum ada perangkat tercatat. Perangkat muncul setelah aplikasi dipakai masuk."}
        </p>
      )}
    </section>
  );
}
