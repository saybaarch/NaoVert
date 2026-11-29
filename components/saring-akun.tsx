"use client";

import { useMemo, useState, type ReactNode } from "react";

export type BarisAkun = {
  id: string;
  email: string;
  plan: string;
  planUntil: string | null;
  terpakai: number;
  perangkat: number;
  perangkatLabel: string;
  suspended: boolean;
  aksi: ReactNode;
};

/**
 * Pencarian baris akun di sisi klien.
 *
 * Halaman admin hanya memuat 200 akun terbaru, jadi penyaringan di browser
 * cukup dan tidak perlu query baru. Baris aksi tetap dirender server lewat
 * prop `aksi`, sehingga logika AksiAkun tidak ikut ke bundel ini.
 */
export default function SaringAkun({ baris }: { baris: BarisAkun[] }) {
  const [cari, setCari] = useState("");

  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return baris;
    return baris.filter((b) => b.email.toLowerCase().includes(q));
  }, [baris, cari]);

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <label htmlFor="cari-akun" className="sr-only">
          Cari akun berdasarkan email
        </label>
        <input
          id="cari-akun"
          type="search"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari email"
          className="h-11 w-full max-w-[280px] rounded-xl border border-garis bg-timbul px-4 text-[13px] text-tinta placeholder:text-tinta-3 focus:border-tembaga focus:outline-none"
        />
        {cari ? (
          <span className="text-[12px] text-tinta-3" role="status">
            {tersaring.length} dari {baris.length} akun
          </span>
        ) : null}
      </div>

      <div className="mt-4 overflow-x-auto">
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
            {tersaring.map((p) => (
              <tr key={p.id} className="border-b border-garis/60">
                <td className="py-3 pr-4">{p.email || "—"}</td>
                <td className="py-3 pr-4">{p.plan}</td>
                <td className="py-3 pr-4">
                  {p.planUntil ? new Date(p.planUntil).toLocaleDateString("id-ID") : "—"}
                </td>
                <td className="py-3 pr-4">{p.terpakai}/5</td>
                <td className="py-3 pr-4" title={p.perangkatLabel || undefined}>
                  {p.perangkat}
                </td>
                <td className="py-3 pr-4">
                  {p.suspended ? (
                    <span className="text-tembaga">ditangguhkan</span>
                  ) : (
                    <span className="text-tinta-3">aktif</span>
                  )}
                </td>
                <td className="py-3">{p.aksi}</td>
              </tr>
            ))}
            {!tersaring.length ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-tinta-3">
                  {baris.length ? "Tidak ada akun yang cocok." : "Belum ada akun."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
