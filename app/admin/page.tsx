import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { apakahAdmin } from "@/lib/admin";
import AksiAkun from "@/components/aksi-akun";
import SaringAkun, {
  type BarisAkun,
  type CatatanAudit,
  type PerangkatAkun,
} from "@/components/saring-akun";

export const metadata: Metadata = {
  title: "Panel admin",
  robots: { index: false, follow: false },
};

/** Nama paket dalam bahasa yang dipakai halaman harga dan halaman akun. */
const NAMA_PAKET: Record<string, string> = {
  free: "Gratis",
  monthly: "Bulanan",
  yearly: "Tahunan",
  lifetime: "Permanen",
};

/** Batas baris yang dibaca untuk data pendukung. PostgREST memotong jumlah
 *  baris per permintaan, jadi semua query di bawah diambil halaman demi
 *  halaman; batas ini hanya pagar supaya panel tidak menarik riwayat tak
 *  terbatas ke memori. */
const BATAS_PAKAI = 50_000;
const BATAS_PERANGKAT = 20_000;
const BATAS_AUDIT = 5_000;

/** Jumlah akun yang dimuat ke tabel. Sisanya dihitung di kartu ringkasan. */
const BATAS_AKUN = 500;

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
function hariJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function tanggal(nilai: string | null | undefined): string {
  if (!nilai) return "—";
  const d = new Date(nilai);
  return Number.isNaN(d.getTime()) ? "—" : TANGGAL.format(d);
}

function tanggalJam(nilai: string | null | undefined): string {
  if (!nilai) return "—";
  const d = new Date(nilai);
  return Number.isNaN(d.getTime()) ? "—" : TANGGAL_JAM.format(d);
}

/** jsonb dari `admin_audit` menjadi satu baris yang bisa dibaca. */
function ringkasDetail(detail: unknown): string {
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
 * error, dan angka total konversi yang dihitung dari data terpotong akan salah
 * tanpa ada yang tahu. `terpotong` dikembalikan supaya halaman bisa jujur.
 */
async function ambilSemua<T>(
  buat: (dari: number, sampai: number) => PromiseLike<{
    data: T[] | null;
    error: unknown;
  }>,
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

/** Kartu ringkasan: angka besar, label kecil. */
function KartuRingkasan({
  label,
  nilai,
  catatan,
}: {
  label: string;
  nilai: number | string;
  catatan?: string;
}) {
  return (
    <div className="kartu p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-tinta-2">
        {label}
      </p>
      <p className="mt-2 font-mono text-[27px] font-medium leading-none tabular-nums text-tinta sm:text-[31px]">
        {nilai}
      </p>
      {catatan ? <p className="mt-2 text-[11.5px] leading-snug text-tinta-2">{catatan}</p> : null}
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

  const hariIni = hariJakarta();
  const sekarangIso = new Date().toISOString();

  // Service role: satu-satunya tempat yang boleh membaca semua baris. RLS tidak
  // berlaku di sini, jadi kunci ini tidak pernah dikirim ke browser.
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

  const totalAkun = hitungAkun.count ?? profil?.length ?? 0;
  const totalPerangkat = hitungPerangkat.count ?? 0;

  // Pemakaian hari ini: satu baris per akun per hari.
  const { data: pakaiHariIni } = await admin
    .from("usage")
    .select("profile_id, files_converted")
    .eq("day", hariIni)
    .limit(10_000);

  // Total konversi seumur akun. PostgREST proyek ini menolak fungsi agregat
  // (PGRST123), jadi jumlahnya dihitung di sini dari baris yang dipetakan.
  const { baris: semuaPakai, terpotong: pakaiTerpotong } = await ambilSemua<{
    profile_id: string;
    files_converted: number | null;
    day: string;
  }>(
    (dari, sampai) =>
      admin
        .from("usage")
        .select("profile_id, files_converted, day")
        .order("day", { ascending: false })
        .order("profile_id", { ascending: true })
        .range(dari, sampai),
    BATAS_PAKAI,
  );

  const { baris: semuaPerangkat } = await ambilSemua<{
    profile_id: string;
    fingerprint: string;
    last_seen: string | null;
  }>(
    (dari, sampai) =>
      admin
        .from("devices")
        .select("profile_id, fingerprint, last_seen")
        .order("last_seen", { ascending: false })
        .order("fingerprint", { ascending: true })
        .range(dari, sampai),
    BATAS_PERANGKAT,
  );

  const { baris: semuaAudit } = await ambilSemua<{
    profile_id: string | null;
    admin_email: string;
    aksi: string;
    detail: unknown;
    dibuat_pada: string;
  }>(
    (dari, sampai) =>
      admin
        .from("admin_audit")
        .select("profile_id, admin_email, aksi, detail, dibuat_pada")
        .order("dibuat_pada", { ascending: false })
        .range(dari, sampai),
    BATAS_AUDIT,
  );

  const pakaiMap = new Map(
    (pakaiHariIni ?? []).map((p) => [p.profile_id, p.files_converted ?? 0]),
  );

  const totalMap = new Map<string, number>();
  for (const p of semuaPakai) {
    totalMap.set(p.profile_id, (totalMap.get(p.profile_id) ?? 0) + (p.files_converted ?? 0));
  }

  // Perangkat dikelompokkan per profil, yang terbaru lebih dulu. Urutan dari
  // query sudah menurun menurut `last_seen`, jadi cukup didorong ke belakang.
  const perangkatMap = new Map<string, PerangkatAkun[]>();
  for (const d of semuaPerangkat) {
    const daftar = perangkatMap.get(d.profile_id) ?? [];
    daftar.push({ sidik: d.fingerprint, terakhir: d.last_seen });
    perangkatMap.set(d.profile_id, daftar);
  }

  // Lima catatan audit terakhir per profil. `semuaAudit` sudah menurun menurut
  // waktu, jadi lima yang pertama ditemukan adalah lima yang terbaru.
  const auditMap = new Map<string, CatatanAudit[]>();
  for (const a of semuaAudit) {
    if (!a.profile_id) continue;
    const daftar = auditMap.get(a.profile_id) ?? [];
    if (daftar.length >= 5) continue;
    daftar.push({
      aksi: a.aksi,
      detail: ringkasDetail(a.detail),
      waktu: tanggalJam(a.dibuat_pada),
      admin: a.admin_email,
    });
    auditMap.set(a.profile_id, daftar);
  }

  const konversiHariIni = (pakaiHariIni ?? []).reduce(
    (n, p) => n + (p.files_converted ?? 0),
    0,
  );

  // Satu sumber data: baris tabel dibentuk di sini, dipakai untuk ringkasan dan
  // untuk pencarian, filter, dan ekspor di komponen klien.
  const baris: BarisAkun[] = (profil ?? []).map((p) => {
    const daftarPerangkat = perangkatMap.get(p.id) ?? [];
    const premium =
      p.plan !== "free" && (!p.plan_until || new Date(p.plan_until) > new Date());
    const terpakai = pakaiMap.get(p.id) ?? 0;
    const terakhirPerangkat = daftarPerangkat[0]?.terakhir ?? null;
    const terakhirAktif = terakhirPerangkat ?? p.created_at;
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
      total: totalMap.get(p.id) ?? 0,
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
      audit: auditMap.get(p.id) ?? [],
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
    <main className="wadah py-14 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
            Admin
          </p>
          <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.02em]">Akun</h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tinta-2">
            {totalAkun} akun, {totalPerangkat} perangkat terdaftar.
            {totalAkun > baris.length
              ? ` Tabel memuat ${baris.length} akun terbaru; angkanya di kartu mencakup semua akun.`
              : ""}{" "}
            Perubahan paket, suspend, dan pencabutan lisensi tercatat di jejak admin.
          </p>
        </div>
      </div>

      {error ? (
        <p className="mt-6 rounded-xl border border-tembaga/40 bg-sorot px-4 py-3 text-[13px]">
          Gagal membaca akun: {error.message}
        </p>
      ) : null}

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuRingkasan label="Total akun" nilai={totalAkun} catatan="Seluruh profil terdaftar" />
        <KartuRingkasan
          label="Premium aktif"
          nilai={hitungPremium.count ?? 0}
          catatan="Berlaku hari ini, termasuk permanen"
        />
        <KartuRingkasan
          label="Ditangguhkan"
          nilai={hitungSuspend.count ?? 0}
          catatan="Perlu ditinjau ulang"
        />
        <KartuRingkasan
          label="Konversi hari ini"
          nilai={konversiHariIni}
          catatan={`Sejak 00.00 WIB, ${tanggal(hariIni)}`}
        />
      </div>

      {pakaiTerpotong ? (
        <p className="mt-4 rounded-xl border border-garis bg-timbul px-4 py-3 text-[12px] leading-relaxed text-tinta-2">
          Total konversi dihitung dari {BATAS_PAKAI.toLocaleString("id-ID")} baris
          pemakaian terbaru. Angka bisa lebih kecil dari sebenarnya pada akun yang
          sangat lama.
        </p>
      ) : null}

      <SaringAkun baris={baris} />
    </main>
  );
}
