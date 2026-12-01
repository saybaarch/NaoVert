"use client";

import { useMemo, useState, type ReactNode } from "react";
import Ikon from "@/components/ikon";
import { cn } from "@/lib/utils";

// `terakhir` boleh kosong: baris `devices` lama yang belum pernah diperbarui
// tidak punya `last_seen`, dan memaksanya menjadi string akan membuat tipe
// berbohong tentang data yang sebenarnya.
export type PerangkatAkun = { sidik: string; terakhir: string | null };

export type CatatanAudit = {
  aksi: string;
  detail: string;
  waktu: string;
  admin: string;
};

export type BarisAkun = {
  id: string;
  email: string;
  admin: boolean;
  plan: string;
  planLabel: string;
  berlaku: string;
  premium: boolean;
  terpakai: number;
  total: number;
  /** Sisa kuota hari ini; null berarti tidak berlaku (premium atau akun turunan). */
  sisa: number | null;
  kuotaLabel: string;
  kuotaCatatan: string;
  perangkat: number;
  perangkatDaftar: PerangkatAkun[];
  perangkatLabel: string;
  terakhirAktif: string;
  dibuat: string;
  dibuatJam: string;
  firstAccount: boolean;
  audit: CatatanAudit[];
  suspended: boolean;
  aksi: ReactNode;
};

/**
 * Dua saringan terpisah, bukan satu daftar gabungan.
 *
 * Versi sebelumnya mencampur paket dan status dalam satu `<select>`, jadi
 * "premium yang ditangguhkan" tidak bisa dicari. `paket` dibandingkan langsung
 * dengan kolom `plan` (free|monthly|yearly|lifetime); nilai lain di luar itu
 * hanya muncul di "Semua", supaya tidak ada akun yang hilang diam-diam.
 */
type SaringPaket = "semua" | "free" | "monthly" | "yearly" | "lifetime";
type SaringStatus = "semua" | "aktif" | "ditangguhkan";

const PILIHAN_PAKET: { nilai: SaringPaket; label: string }[] = [
  { nilai: "semua", label: "Semua paket" },
  { nilai: "free", label: "Gratis" },
  { nilai: "monthly", label: "Bulanan" },
  { nilai: "yearly", label: "Tahunan" },
  { nilai: "lifetime", label: "Permanen" },
];

const PILIHAN_STATUS: { nilai: SaringStatus; label: string }[] = [
  { nilai: "semua", label: "Semua status" },
  { nilai: "aktif", label: "Aktif" },
  { nilai: "ditangguhkan", label: "Ditangguhkan" },
];

/**
 * Kisi kolom tabel.
 *
 * Satu string dipakai bersama oleh baris kepala dan setiap baris akun, supaya
 * kolomnya tidak pernah bergeser. Di bawah `lg` barisnya menumpuk satu kolom:
 * tabel delapan kolom tidak bisa dibaca di ponsel, dan menggulir mendatar untuk
 * melihat aksi akun bukan pilihan yang baik.
 */
const KISI =
  "grid min-w-0 flex-1 grid-cols-1 gap-x-3 gap-y-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.05fr)_62px_82px_76px_minmax(0,0.95fr)_88px_252px] lg:items-center";

/** Tanggal hari ini menurut WIB, bentuk YYYY-MM-DD untuk nama berkas. */
function tanggalBerkas(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Satu sel CSV.
 *
 * Selalu dikutip, kutip ganda di dalam isi digandakan, dan nilai yang diawali
 * `=`, `+`, `-`, atau `@` diberi awalan kutip tunggal. Tanpa itu, email yang
 * kebetulan berbentuk seperti rumus akan dieksekusi Excel saat berkasnya dibuka.
 */
function selCsv(nilai: string): string {
  const aman = /^[=+\-@]/.test(nilai) ? `'${nilai}` : nilai;
  return `"${aman.replace(/"/g, '""')}"`;
}

const KEPALA_CSV = [
  "email",
  "paket",
  "berlaku",
  "terpakai hari ini",
  "total konversi",
  "perangkat",
  "status",
  "dibuat",
];

function buatCsv(baris: BarisAkun[]): string {
  const isi = baris.map((b) =>
    [
      b.email || "—",
      b.planLabel,
      b.berlaku,
      String(b.terpakai),
      String(b.total),
      String(b.perangkat),
      b.suspended ? "Ditangguhkan" : "Aktif",
      b.dibuat,
    ]
      .map(selCsv)
      .join(","),
  );
  return [KEPALA_CSV.map(selCsv).join(","), ...isi].join("\r\n");
}

/** Label kecil yang hanya tampil di tumpukan ponsel. */
function Label({ children }: { children: ReactNode }) {
  return (
    <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-tinta-2 lg:hidden">
      {children}
    </span>
  );
}

function Lencana({ children, aksen = false }: { children: ReactNode; aksen?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]",
        aksen
          ? "border-tembaga/40 bg-sorot text-tembaga-teks"
          : "border-garis-2 bg-timbul text-tinta-2",
      )}
    >
      {children}
    </span>
  );
}

/**
 * Tabel akun: pencarian, saringan, detail per baris, dan ekspor CSV.
 *
 * Halaman admin hanya memuat ratusan akun terbaru, jadi penyaringan di browser
 * cukup dan tidak perlu query baru. Baris aksi tetap dirender server lewat prop
 * `aksi`, sehingga logika AksiAkun tidak ikut ke bundel ini.
 *
 * Detail per akun memakai `<details>` bawaan peramban: membuka dan menutupnya
 * tidak butuh JavaScript, dan isinya tetap ada walau skrip halaman gagal.
 */
export default function SaringAkun({ baris }: { baris: BarisAkun[] }) {
  const [cari, setCari] = useState("");
  const [paket, setPaket] = useState<SaringPaket>("semua");
  const [status, setStatus] = useState<SaringStatus>("semua");
  const [pesan, setPesan] = useState<string | null>(null);
  const [salinId, setSalinId] = useState<string | null>(null);

  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return baris.filter((b) => {
      if (q && !b.email.toLowerCase().includes(q)) return false;
      if (paket !== "semua" && b.plan !== paket) return false;
      if (status === "aktif" && b.suspended) return false;
      if (status === "ditangguhkan" && !b.suspended) return false;
      return true;
    });
  }, [baris, cari, paket, status]);

  const adaSaringan =
    cari.trim() !== "" || paket !== "semua" || status !== "semua";

  function ekspor() {
    if (!tersaring.length) {
      setPesan("Tidak ada akun untuk diekspor.");
      return;
    }
    const blob = new Blob([`\ufeff${buatCsv(tersaring)}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const tautan = document.createElement("a");
    tautan.href = url;
    tautan.download = `naovert-akun-${tanggalBerkas()}.csv`;
    document.body.appendChild(tautan);
    tautan.click();
    tautan.remove();
    // Dicabut setelah unduhan mulai; mencabut langsung bisa membatalkannya di
    // sebagian peramban.
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setPesan(`${tersaring.length} akun diekspor ke CSV.`);
  }

  async function salin(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setSalinId(id);
      setTimeout(() => setSalinId((kini) => (kini === id ? null : kini)), 2000);
    } catch {
      // Clipboard ditolak (bukan HTTPS, atau izin dicabut). ID tetap bisa
      // diseleksi manual karena ditampilkan dengan `select-all`.
      setSalinId(null);
      setPesan("Penyalinan otomatis ditolak peramban. Pilih ID lalu salin manual.");
    }
  }

  return (
    <>
      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="min-w-0">
            <label htmlFor="cari-akun" className="sr-only">
              Cari akun berdasarkan email
            </label>
            <input
              id="cari-akun"
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari email"
              className="h-11 w-full min-w-[220px] max-w-[300px] rounded-xl border border-garis bg-timbul px-4 text-[13px] text-tinta placeholder:text-tinta-2 focus:border-tembaga"
            />
          </div>

          <div className="min-w-0">
            <label htmlFor="saring-paket" className="sr-only">
              Saring akun menurut paket
            </label>
            <select
              id="saring-paket"
              value={paket}
              onChange={(e) => setPaket(e.target.value as SaringPaket)}
              className="h-11 rounded-xl border border-garis bg-timbul px-3 pr-8 text-[13px] text-tinta focus:border-tembaga"
            >
              {PILIHAN_PAKET.map((p) => (
                <option key={p.nilai} value={p.nilai}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="saring-status" className="sr-only">
              Saring akun menurut status
            </label>
            <select
              id="saring-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as SaringStatus)}
              className="h-11 rounded-xl border border-garis bg-timbul px-3 pr-8 text-[13px] text-tinta focus:border-tembaga"
            >
              {PILIHAN_STATUS.map((p) => (
                <option key={p.nilai} value={p.nilai}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[12px] tabular-nums text-tinta-2" role="status">
            {tersaring.length} dari {baris.length} akun
            {adaSaringan ? " (tersaring)" : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={ekspor}
          className="tombol-garis inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold text-tinta transition-colors disabled:opacity-50"
          disabled={!tersaring.length}
        >
          <Ikon nama="unduh" ukuran={16} />
          Ekspor CSV
        </button>
      </div>

      {pesan ? (
        <p role="status" className="mt-3 text-[12px] leading-relaxed text-tinta-2">
          {pesan}
        </p>
      ) : null}

      {/* Kepala tabel: hanya tampil di layar lebar, tempat kedelapan kolomnya
          benar-benar sejajar dengan baris di bawahnya. */}
      <div className="mt-6 hidden items-center gap-2 border-b border-garis px-1 pb-2 lg:flex">
        <div className={KISI}>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Email
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Paket
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Hari ini
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Total
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Perangkat
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Terakhir aktif
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Status
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
            Aksi
          </span>
        </div>
        <span className="size-5 shrink-0" aria-hidden="true" />
      </div>

      <ul className="divide-y divide-garis border-b border-garis">
        {tersaring.map((b) => (
          <li key={b.id}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-start gap-2 px-1 py-3.5 transition-colors hover:bg-timbul/50 focus-visible:bg-timbul/50 [&::-webkit-details-marker]:hidden">
                <div className={KISI}>
                  {/* Ponsel: identitas di atas, angka di tengah, aksi di bawah. */}
                  <div className="min-w-0 lg:hidden">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="break-all text-[13.5px] font-medium text-tinta">
                        {b.email || "—"}
                      </span>
                      {b.admin ? <Lencana aksen>admin</Lencana> : null}
                      {b.suspended ? <Lencana>ditangguhkan</Lencana> : null}
                    </div>
                    <p className="mt-1 text-[12px] text-tinta-2">
                      {b.planLabel}
                      {b.plan === "lifetime" ? " · Selamanya" : b.berlaku !== "—" ? ` · s.d. ${b.berlaku}` : ""}
                    </p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] text-tinta-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <dt>Hari ini</dt>
                        <dd className="tabular-nums text-tinta">{b.kuotaLabel}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt>Total konversi</dt>
                        <dd className="tabular-nums text-tinta">{b.total}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt>Perangkat</dt>
                        <dd className="tabular-nums text-tinta">{b.perangkat}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt>Terakhir aktif</dt>
                        <dd className="text-tinta">{b.terakhirAktif}</dd>
                      </div>
                    </dl>
                    <div className="mt-2.5">{b.aksi}</div>
                  </div>

                  {/* Lebar: delapan sel sejajar dengan kepala tabel. */}
                  <div className="hidden min-w-0 lg:contents">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] text-tinta" title={b.email}>
                          {b.email || "—"}
                        </span>
                        {b.admin ? <Lencana aksen>admin</Lencana> : null}
                      </div>
                      <span className="mt-0.5 block truncate font-mono text-[10.5px] text-tinta-2">
                        {b.id.slice(0, 8)}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className="block text-[12.5px] text-tinta">{b.planLabel}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-tinta-2">
                        {b.plan === "lifetime" ? "Selamanya" : b.berlaku}
                      </span>
                    </div>

                    <span
                      className="text-[12.5px] tabular-nums text-tinta"
                      title={b.kuotaCatatan}
                    >
                      {b.kuotaLabel}
                    </span>

                    <span className="text-[12.5px] tabular-nums text-tinta" title="Seluruh konversi akun ini">
                      {b.total}
                    </span>

                    <span
                      className="text-[12.5px] tabular-nums text-tinta"
                      title={b.perangkatLabel || "Belum ada perangkat tercatat"}
                    >
                      {b.perangkat}
                    </span>

                    <span className="truncate text-[12px] text-tinta-2" title={b.terakhirAktif}>
                      {b.terakhirAktif}
                    </span>

                    <span>
                      {b.suspended ? (
                        <Lencana>ditangguhkan</Lencana>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-tinta-2">
                          <span
                            className="size-1.5 rounded-full bg-tembaga"
                            aria-hidden="true"
                          />
                          aktif
                        </span>
                      )}
                    </span>

                    <div className="min-w-0">{b.aksi}</div>
                  </div>
                </div>

                <span
                  className="mt-1 shrink-0 text-tinta-2 transition-transform group-open:rotate-90"
                  aria-hidden="true"
                >
                  <Ikon nama="panah" ukuran={16} />
                </span>
              </summary>

              <div className="border-t border-garis bg-timbul/40 px-4 py-5">
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                  <div className="min-w-0 space-y-5">
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
                        ID profil
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <code className="select-all break-all rounded-md border border-garis bg-panel px-2 py-1 font-mono text-[11.5px] text-tinta">
                          {b.id}
                        </code>
                        <button
                          type="button"
                          onClick={() => salin(b.id)}
                          className="rounded-md border border-garis-2 px-2 py-1 text-[11.5px] text-tinta-2 transition-colors hover:bg-panel hover:text-tinta"
                        >
                          {salinId === b.id ? "Tersalin" : "Salin"}
                        </button>
                      </div>
                    </div>

                    <dl className="grid gap-x-6 gap-y-2 text-[12.5px] sm:grid-cols-2">
                      <div className="flex items-baseline justify-between gap-3 border-b border-garis/70 pb-1.5">
                        <dt className="text-tinta-2">Dibuat</dt>
                        <dd className="text-right text-tinta">{b.dibuatJam}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 border-b border-garis/70 pb-1.5">
                        <dt className="text-tinta-2">Akun pertama</dt>
                        <dd className="text-right text-tinta">
                          {b.firstAccount ? "Ya" : "Tidak"}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 border-b border-garis/70 pb-1.5">
                        <dt className="text-tinta-2">Sisa kuota hari ini</dt>
                        <dd className="text-right text-tinta">
                          {b.sisa === null ? b.kuotaCatatan : `${b.sisa} dari 5`}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 border-b border-garis/70 pb-1.5">
                        <dt className="text-tinta-2">Total konversi</dt>
                        <dd className="text-right tabular-nums text-tinta">{b.total}</dd>
                      </div>
                    </dl>

                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
                        Perangkat ({b.perangkatDaftar.length}
                        {b.perangkat > b.perangkatDaftar.length
                          ? ` dari ${b.perangkat}`
                          : ""}
                        )
                      </p>
                      {b.perangkatDaftar.length ? (
                        <ul className="mt-2 divide-y divide-garis/70">
                          {b.perangkatDaftar.map((d) => (
                            <li
                              key={d.sidik}
                              className="flex flex-wrap items-baseline justify-between gap-2 py-1.5"
                            >
                              <code
                                className="font-mono text-[11.5px] text-tinta"
                                title={d.sidik}
                              >
                                {d.sidik.slice(0, 12)}
                              </code>
                              <span className="text-[11.5px] text-tinta-2">
                                terakhir {d.terakhir}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-[12px] leading-relaxed text-tinta-2">
                          Belum ada perangkat tercatat. Perangkat muncul setelah
                          akun dipakai di aplikasi.
                        </p>
                      )}
                      {b.perangkat > b.perangkatDaftar.length ? (
                        <p className="mt-2 text-[11.5px] leading-relaxed text-tinta-2">
                          Hanya {b.perangkatDaftar.length} perangkat terbaru yang
                          ditampilkan.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2">
                      Jejak admin terakhir
                    </p>
                    {b.audit.length ? (
                      <ol className="mt-2 space-y-2.5">
                        {b.audit.map((a, i) => (
                          <li
                            key={`${a.waktu}-${a.aksi}-${i}`}
                            className="rounded-lg border border-garis bg-panel px-3 py-2"
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-[12px] font-semibold text-tinta">
                                {a.aksi}
                              </span>
                              <span className="text-[11px] text-tinta-2">{a.waktu}</span>
                            </div>
                            <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-tinta-2">
                              {a.detail}
                            </p>
                            <p className="mt-1 text-[11px] text-tinta-2">oleh {a.admin}</p>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-2 text-[12px] leading-relaxed text-tinta-2">
                        Belum ada tindakan admin untuk akun ini.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </details>
          </li>
        ))}

        {!tersaring.length ? (
          <li className="px-1 py-12 text-center">
            <p className="text-[13.5px] text-tinta">
              {baris.length ? "Tidak ada akun yang cocok." : "Belum ada akun."}
            </p>
            <p className="mt-1.5 text-[12px] text-tinta-2">
              {baris.length
                ? "Ubah kata kunci atau saringan untuk melihat akun lain."
                : "Akun muncul di sini setelah pengguna masuk lewat /login."}
            </p>
            {adaSaringan ? (
              <button
                type="button"
                onClick={() => {
                  setCari("");
                  setPaket("semua");
                  setStatus("semua");
                }}
                className="mt-4 rounded-lg border border-garis-2 px-3 py-1.5 text-[12px] text-tinta transition-colors hover:bg-timbul"
              >
                Bersihkan saringan
              </button>
            ) : null}
          </li>
        ) : null}
      </ul>
    </>
  );
}
