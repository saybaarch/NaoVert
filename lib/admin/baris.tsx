import "server-only";

import AksiAkun from "@/components/aksi-akun";
import type { BarisAkun } from "@/components/saring-akun";
import { apakahAdmin } from "@/lib/admin";
import { NAMA_PAKET, tanggal, tanggalJam, type DataAdmin } from "./data";

/**
 * Bentuk baris tabel akun dari data panel.
 *
 * Berada di sini supaya halaman Akun dan halaman Ringkasan memakai baris yang
 * identik: kalau label paket atau arti "premium" berubah, keduanya berubah
 * bersama-sama.
 *
 * `aksi` dirender di server: tombol ubah paket dan tangguhkan memanggil
 * `/api/admin/aksi`, dan komponen `AksiAkun` tidak perlu ikut ke bundel browser
 * sebelum barisnya benar-benar dibuka.
 */
export function bentukBaris(data: DataAdmin): BarisAkun[] {
  const sekarang = new Date();

  return data.akun.map((p) => {
    const daftarPerangkat = data.perangkat.get(p.id) ?? [];
    const premium = p.plan !== "free" && (!p.plan_until || new Date(p.plan_until) > sekarang);
    const terpakai = data.pakaiHariIni.get(p.id) ?? 0;
    const terakhirAktif = daftarPerangkat[0]?.terakhir ?? p.created_at;
    const berlaku =
      p.plan === "lifetime" ? "Selamanya" : p.plan_until ? tanggal(p.plan_until) : "—";
    const bolehKuota = p.is_first_account !== false;

    return {
      id: p.id,
      email: p.email || "",
      admin: apakahAdmin(p.email),
      plan: p.plan,
      planLabel: NAMA_PAKET[p.plan] ?? p.plan,
      berlaku,
      premium,
      terpakai,
      total: data.totalPakai.get(p.id) ?? 0,
      sisa: premium || !bolehKuota ? null : Math.max(0, 5 - terpakai),
      kuotaLabel: premium ? "∞" : bolehKuota ? `${terpakai}/5` : "—",
      kuotaCatatan: premium
        ? "Premium: tanpa batas harian"
        : bolehKuota
          ? `${terpakai} dari 5 berkas terpakai hari ini`
          : "Kuota gratis tidak berlaku: akun turunan perangkat",
      perangkat: daftarPerangkat.length,
      perangkatDaftar: daftarPerangkat.slice(0, 12),
      perangkatLabel: daftarPerangkat
        .slice(0, 3)
        .map((d) => d.sidik.slice(0, 8))
        .join(", "),
      terakhirAktif: tanggalJam(terakhirAktif),
      dibuat: tanggal(p.created_at),
      dibuatJam: tanggalJam(p.created_at),
      firstAccount: p.is_first_account !== false,
      audit: data.audit.get(p.id) ?? [],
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
}
