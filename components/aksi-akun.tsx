"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Props = {
  profileId: string;
  email: string;
  plan: string;
  suspended: boolean;
};

/** Nama paket untuk pesan konfirmasi, sama dengan yang dipakai halaman akun. */
const NAMA_PAKET: Record<string, string> = {
  free: "Gratis",
  monthly: "Bulanan",
  yearly: "Tahunan",
  lifetime: "Permanen",
};

/**
 * Tiga tindakan admin untuk satu akun.
 *
 * Semua lewat /api/admin/aksi, yang memverifikasi sesi + email admin di server.
 * Tidak ada kunci service di berkas ini.
 */
export default function AksiAkun({ profileId, email, plan, suspended }: Props) {
  const router = useRouter();
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [gagal, setGagal] = useState(false);
  const [, mulai] = useTransition();

  async function kirim(aksi: string, isi: Record<string, unknown>, label: string) {
    setSibuk(label);
    setPesan(null);
    setGagal(false);
    try {
      const r = await fetch("/api/admin/aksi", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profileId, aksi, ...isi }),
      });
      const j = await r.json();
      if (!r.ok) {
        setGagal(true);
        setPesan(j?.error?.message || "Gagal.");
      } else if (j.peringatan) {
        setGagal(true);
        setPesan(j.peringatan);
      } else {
        setPesan(`${label} tersimpan.`);
        mulai(() => router.refresh());
      }
    } catch (e) {
      setGagal(true);
      setPesan(String((e as Error).message || e));
    } finally {
      setSibuk(null);
    }
  }

  const dasar = "rounded-md border border-garis px-2.5 py-1 text-[12px] transition-colors";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        key={plan}
        className={`${dasar} bg-panel`}
        defaultValue={plan}
        disabled={sibuk !== null}
        onChange={(e) =>
          kirim(
            "plan",
            { plan: e.target.value },
            `Paket → ${NAMA_PAKET[e.target.value] ?? e.target.value}`,
          )
        }
        aria-label={`Paket untuk ${email}`}
      >
        <option value="free">Gratis</option>
        <option value="monthly">Bulanan</option>
        <option value="yearly">Tahunan</option>
        <option value="lifetime">Permanen</option>
      </select>

      <button
        type="button"
        className={`${dasar} hover:bg-panel-2`}
        disabled={sibuk !== null}
        onClick={() =>
          kirim(
            "suspend",
            { suspended: !suspended, alasan: suspended ? "" : "ditangguhkan admin" },
            suspended ? "Buka suspend" : "Suspend",
          )
        }
      >
        {sibuk === "Suspend" || sibuk === "Buka suspend"
          ? "…"
          : suspended
            ? "Buka"
            : "Suspend"}
      </button>

      <button
        type="button"
        className={`${dasar} hover:bg-panel-2 text-tembaga`}
        disabled={sibuk !== null}
        onClick={() => kirim("revoke", {}, "Cabut lisensi")}
      >
        Cabut
      </button>

      {pesan ? (
        <span
          className={`text-[11px] ${gagal ? "text-tembaga" : "text-tinta-3"}`}
          role={gagal ? "alert" : "status"}
        >
          {pesan}
        </span>
      ) : null}
    </div>
  );
}
