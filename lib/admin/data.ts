import "server-only";

import { supabaseAdmin } from "@/lib/supabase/server";
import type { CatatanAudit, PerangkatAkun } from "@/components/saring-akun";

/**
 * Satu sumber data untuk semua halaman panel admin.
 *
 * `Ringkasan`, `Akun`, `Perangkat`, dan `Kuota` membaca angka yang sama dari
 * tabel yang sama, jadi query-nya ditaruh di satu tempat. Versi sebelumnya
 * menaruh semuanya di `app/admin/page.tsx`; begitu panel dipecah menjadi
 * beberapa halaman, menyalin blok query itu ke setiap halaman berarti satu
 * perubahan bisa diterapkan di tiga tempat dan terlupakan di tempat keempat.
 */

/** Nama paket dalam bahasa yang dipakai halaman harga dan halaman akun. */
export const NAMA_PAKET: Record<string, string> = {
  free: "Gratis",
  monthly: "Bulanan",
  yearly: "Tahunan",
  lifetime: "Permanen",
};

/** Batas baris pendukung. PostgREST memotong jumlah baris per permintaan, jadi
 *  semua query diambil halaman demi halaman; batas ini pagar supaya riwayat tak
 *  terbatas tidak masuk ke memori. */
export const BATAS_PAKAI = 50_000;
export const BATAS_PERANGKAT = 20_000;
export const BATAS_AUDIT = 5_000;

/** Jumlah akun yang dimuat ke tabel. Sisanya tetap dihitung di kartu. */
export const BATAS_AKUN = 500;

const TANGGAL = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const TANGGAL_JAM = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

/**
 * Tanggal hari ini menurut WIB.
 *
 * `current_date` di Postgres memakai UTC, jadi pukul 00:00–07:00 WIB tanggalnya
 * masih kemarin. Semua perhitungan hari di situs memakai zona ini.
 */
export function hariJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function tanggal(nilai: string | null | undefined): string {
  if (!nilai) return "—";
  const d = new Date(nilai);
  return Number.isNaN(d.getTime()) ? "—" : TANGGAL.format(d);
}

export function tanggalJam(nilai: string | null | undefined): string {
  if (!nilai) return "—";
  const d = new Date(nilai);
  return Number.isNaN(d.getTime()) ? "—" : TANGGAL_JAM.format(d);
}

/** jsonb dari `admin_audit` menjadi satu baris yang bisa dibaca. */
export function ringkasDetail(detail: unknown): string {
  if (detail === null || detail === undefined) return "—";
  if (typeof detail !== "object") return String(detail);
  const bagian = Object.entries(detail as Record<string, unknown>).map(([k, v]) => {
    const isi = v === null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return `${k}: ${isi}`;
  });
  return bagian.length ? bagian.join(" · ") : "—";
}

/**
 * Ambil semua baris sebuah query, halaman demi halaman.
 *
 * Satu `.select()` tanpa `range()` bisa berhenti di batas baris server tanpa
 * error, dan angka total yang dihitung dari data terpotong akan salah tanpa ada
 * yang tahu. `terpotong` dikembalikan supaya halaman bisa jujur.
 */
export async function ambilSemua<T>(
  buat: (
    dari: number,
    sampai: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
  batas: number,
): Promise<{ baris: T[]; terpotong: boolean }> {
  const HALAMAN = 1000;
  const baris: T[] = [];
  for (let dari = 0; dari < batas; dari += HALAMAN) {
    const { data, error } = await buat(dari, dari + HALAMAN - 1);
    if (error) return { baris, terpotong: false };
    const halaman = data ?? [];
    baris.push(...halaman);
    if (halaman.length < HALAMAN) return { baris, terpotong: false };
  }
  return { baris, terpotong: true };
}

export type ProfilBaris = {
  id: string;
  email: string | null;
  plan: string;
  plan_until: string | null;
  suspended: boolean;
  is_first_account: boolean | null;
  created_at: string;
};

export type PerangkatBaris = {
  profile_id: string;
  fingerprint: string;
  last_seen: string | null;
};

export type AuditBaris = {
  profile_id: string | null;
  admin_email: string;
  aksi: string;
  detail: unknown;
  dibuat_pada: string;
};

export type PakaiBaris = {
  profile_id: string;
  files_converted: number | null;
  day: string;
};

export type DataAdmin = {
  hariIni: string;
  /** Galat query profil; halaman tetap dirender, angkanya tidak dipercaya. */
  galat: string | null;
  totalAkun: number;
  totalPremium: number;
  totalSuspend: number;
  totalPerangkat: number;
  konversiHariIni: number;
  /** Total konversi dari baris pemakaian yang terbaca (lihat `pakaiTerpotong`). */
  totalKonversi: number;
  pakaiTerpotong: boolean;
  akun: ProfilBaris[];
  /** Pemakaian hari ini per akun, satu baris per akun. */
  pakaiHariIni: Map<string, number>;
  /** Total konversi seumur akun per profil. */
  totalPakai: Map<string, number>;
  /** Perangkat per profil, terbaru lebih dulu. */
  perangkat: Map<string, PerangkatAkun[]>;
  /** Rata-rakan `perangkat` untuk halaman Perangkat yang datar. */
  perangkatSemua: PerangkatBaris[];
  /** Lima catatan audit terakhir per profil. */
  audit: Map<string, CatatanAudit[]>;
  /** Catatan audit terbaru secara menyeluruh (halaman Ringkasan). */
  auditSemua: AuditBaris[];
  /** Email per profil, termasuk profil di luar `BATAS_AKUN`. */
  email: Map<string, string>;
  /** Profil per id, untuk halaman Perangkat dan Kuota. */
  profil: Map<string, ProfilBaris>;
};

/**
 * Baca semua yang dibutuhkan panel admin.
 *
 * `null` berarti Supabase service role belum terisi — halaman menampilkan pesan
 * konfigurasi, bukan galat kosong.
 */
export async function muatDataAdmin(): Promise<DataAdmin | null> {
  const admin = await supabaseAdmin();
  if (!admin) return null;

  const hariIni = hariJakarta();
  const sekarangIso = new Date().toISOString();

  const { data: profil, error } = await admin
    .from("profiles")
    .select("id, email, plan, plan_until, suspended, is_first_account, created_at")
    .order("created_at", { ascending: false })
    .limit(BATAS_AKUN);

  // Angka ringkasan dihitung di server atas seluruh tabel, bukan atas 500 baris
  // yang dimuat: pemilik produk perlu tahu jumlah sebenarnya.
  const [hitungAkun, hitungPremium, hitungSuspend, hitungPerangkat] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .neq("plan", "free")
      .or(`plan_until.is.null,plan_until.gt.${sekarangIso}`),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("suspended", true),
    admin.from("devices").select("id", { count: "exact", head: true }),
  ]);

  // Pemakaian hari ini: satu baris per akun per hari.
  const { data: pakaiHari } = await admin
    .from("usage")
    .select("profile_id, files_converted")
    .eq("day", hariIni)
    .limit(10_000);

  // Total konversi seumur akun. PostgREST proyek ini menolak fungsi agregat
  // (PGRST123), jadi jumlahnya dihitung di sini dari baris yang dipetakan.
  const { baris: semuaPakai, terpotong: pakaiTerpotong } = await ambilSemua<PakaiBaris>(
    (dari, sampai) =>
      admin
        .from("usage")
        .select("profile_id, files_converted, day")
        .order("day", { ascending: false })
        .order("profile_id", { ascending: true })
        .range(dari, sampai),
    BATAS_PAKAI,
  );

  const { baris: semuaPerangkat } = await ambilSemua<PerangkatBaris>(
    (dari, sampai) =>
      admin
        .from("devices")
        .select("profile_id, fingerprint, last_seen")
        .order("last_seen", { ascending: false })
        .order("fingerprint", { ascending: true })
        .range(dari, sampai),
    BATAS_PERANGKAT,
  );

  const { baris: semuaAudit } = await ambilSemua<AuditBaris>(
    (dari, sampai) =>
      admin
        .from("admin_audit")
        .select("profile_id, admin_email, aksi, detail, dibuat_pada")
        .order("dibuat_pada", { ascending: false })
        .range(dari, sampai),
    BATAS_AUDIT,
  );

  const pakaiHariIni = new Map<string, number>();
  for (const p of pakaiHari ?? []) {
    pakaiHariIni.set(p.profile_id, p.files_converted ?? 0);
  }

  const totalPakai = new Map<string, number>();
  let totalKonversi = 0;
  for (const p of semuaPakai) {
    const n = p.files_converted ?? 0;
    totalPakai.set(p.profile_id, (totalPakai.get(p.profile_id) ?? 0) + n);
    totalKonversi += n;
  }

  // Perangkat dikelompokkan per profil, yang terbaru lebih dulu. Urutan dari
  // query sudah menurun menurut `last_seen`, jadi cukup didorong ke belakang.
  const perangkat = new Map<string, PerangkatAkun[]>();
  for (const d of semuaPerangkat) {
    const daftar = perangkat.get(d.profile_id) ?? [];
    daftar.push({ sidik: d.fingerprint, terakhir: d.last_seen });
    perangkat.set(d.profile_id, daftar);
  }

  // Lima catatan audit terakhir per profil. `semuaAudit` sudah menurun menurut
  // waktu, jadi lima yang pertama ditemukan adalah lima yang terbaru.
  const audit = new Map<string, CatatanAudit[]>();
  for (const a of semuaAudit) {
    if (!a.profile_id) continue;
    const daftar = audit.get(a.profile_id) ?? [];
    if (daftar.length >= 5) continue;
    daftar.push({
      aksi: a.aksi,
      detail: ringkasDetail(a.detail),
      waktu: tanggalJam(a.dibuat_pada),
      admin: a.admin_email,
    });
    audit.set(a.profile_id, daftar);
  }

  const profilMap = new Map<string, ProfilBaris>();
  const email = new Map<string, string>();
  for (const p of profil ?? []) {
    profilMap.set(p.id, p);
    email.set(p.id, p.email || "");
  }

  // Halaman Perangkat dan Kuota menampilkan baris yang profilnya bisa jadi
  // berada di luar 500 akun terbaru. Emailnya dicari terpisah, per 200 id,
  // supaya kolom "akun" tidak kosong untuk akun lama.
  const kehilangan = new Set<string>();
  for (const d of semuaPerangkat.slice(0, 2_000)) {
    if (!profilMap.has(d.profile_id)) kehilangan.add(d.profile_id);
  }
  for (const id of pakaiHariIni.keys()) {
    if (!profilMap.has(id)) kehilangan.add(id);
  }
  const ids = Array.from(kehilangan);
  for (let i = 0; i < ids.length; i += 200) {
    const bagian = ids.slice(i, i + 200);
    const { data } = await admin
      .from("profiles")
      .select("id, email, plan, plan_until, suspended, is_first_account, created_at")
      .in("id", bagian);
    for (const p of data ?? []) {
      profilMap.set(p.id, p);
      email.set(p.id, p.email || "");
    }
  }

  return {
    hariIni,
    galat: error ? String(error.message) : null,
    totalAkun: hitungAkun.count ?? profil?.length ?? 0,
    totalPremium: hitungPremium.count ?? 0,
    totalSuspend: hitungSuspend.count ?? 0,
    totalPerangkat: hitungPerangkat.count ?? 0,
    konversiHariIni: Array.from(pakaiHariIni.values()).reduce((n, v) => n + v, 0),
    totalKonversi,
    pakaiTerpotong,
    akun: profil ?? [],
    pakaiHariIni,
    totalPakai,
    perangkat,
    perangkatSemua: semuaPerangkat,
    audit,
    auditSemua: semuaAudit,
    email,
    profil: profilMap,
  };
}
