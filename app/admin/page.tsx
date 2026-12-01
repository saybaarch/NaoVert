import type { Metadata } from "next";
import Link from "next/link";
import BelumKonfigurasi from "@/components/belum-konfigurasi";
import Ikon from "@/components/ikon";
import KartuRingkasan from "@/components/kartu-ringkasan";
import {
  BATAS_AUDIT,
  BATAS_PAKAI,
  muatDataAdmin,
  ringkasDetail,
  tanggal,
  tanggalJam,
} from "@/lib/admin/data";
import { penjagaAdmin } from "@/lib/admin/penjaga";

export const metadata: Metadata = {
  title: "Ringkasan · Panel admin",
  robots: { index: false, follow: false },
};

/** Batas daftar pendek di halaman Ringkasan; daftar lengkap ada di bagiannya. */
const TERATAS = 10;
const JEJAK = 12;

/** Tanggal WIB bentuk YYYY-MM-DD, untuk membandingkan "hari ini". */
const HARI_WIB = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Ringkasan panel admin.
 *
 * Jawabannya pertanyaan "situs ini hari ini bagaimana": berapa akun, berapa yang
 * membayar, berapa konversi terpakai, dan apa yang terakhir dilakukan admin.
 * Tabel lengkap ada di bagian Akun, Perangkat, dan Kuota — halaman ini sengaja
 * tidak menyalinnya, supaya satu angka tidak punya dua sumber.
 */
export default async function HalamanRingkasan() {
  // Pagar dijalankan di halaman, bukan hanya di layout. Slot `children` bisa
  // dikerjakan paralel dengan `await` pertama layout, jadi kalau halaman
  // membaca Supabase lebih dulu, isinya ikut terbawa ke body 307 redirect.
  await penjagaAdmin();

  const data = await muatDataAdmin();
  if (!data) {
    return (
      <section>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Ringkasan</h1>
        <div className="mt-4">
          <BelumKonfigurasi />
        </div>
      </section>
    );
  }

  const hariIni = data.hariIni;
  const akunBaru = data.akun.filter(
    (p) => p.created_at && HARI_WIB.format(new Date(p.created_at)) === hariIni,
  ).length;

  const teratas = Array.from(data.pakaiHariIni, ([id, terpakai]) => ({
    id,
    terpakai,
    email: data.email.get(id) || "",
    plan: data.profil.get(id)?.plan ?? "—",
    dikenal: data.profil.has(id),
  }))
    .sort((a, b) => b.terpakai - a.terpakai)
    .slice(0, TERATAS);

  const jejak = data.auditSemua.slice(0, JEJAK);
  const terpakaiBatas = Array.from(data.pakaiHariIni.values()).filter((n) => n >= 5).length;

  return (
    <section>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
        Panel admin
      </p>
      <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.02em]">Ringkasan</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tinta-2">
        Angka di bawah dihitung atas seluruh tabel, bukan atas baris yang tampil di
        layar. Tanggal memakai WIB; hari ini dimulai pukul 00.00.
      </p>

      {data.galat ? (
        <p className="mt-6 rounded-xl border border-tembaga/40 bg-sorot px-4 py-3 text-[13px]">
          Gagal membaca data: {data.galat}
        </p>
      ) : null}

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuRingkasan
          label="Total akun"
          nilai={data.totalAkun}
          catatan="Seluruh profil terdaftar"
        />
        <KartuRingkasan
          label="Premium aktif"
          nilai={data.totalPremium}
          catatan="Berlaku hari ini, termasuk permanen"
        />
        <KartuRingkasan
          label="Ditangguhkan"
          nilai={data.totalSuspend}
          catatan="Perlu ditinjau ulang"
        />
        <KartuRingkasan
          label="Konversi hari ini"
          nilai={data.konversiHariIni}
          catatan={`Sejak 00.00 WIB, ${tanggal(hariIni)}`}
        />
        <KartuRingkasan
          label="Perangkat"
          nilai={data.totalPerangkat}
          catatan="Sidik yang pernah dipakai masuk"
        />
        <KartuRingkasan
          label="Akun baru hari ini"
          nilai={akunBaru}
          catatan="Dari profil yang dimuat terbaru"
        />
        <KartuRingkasan
          label="Total konversi"
          nilai={data.totalKonversi}
          catatan={
            data.pakaiTerpotong
              ? `Dihitung dari ${BATAS_PAKAI.toLocaleString("id-ID")} baris terbaru`
              : "Seluruh baris pemakaian terbaca"
          }
        />
        <KartuRingkasan
          label="Kuota gratis penuh"
          nilai={terpakaiBatas}
          catatan="Akun yang mencapai 5 berkas hari ini"
        />
      </div>

      <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* Pemakaian tertinggi hari ini: tanda kuota benar-benar terpakai. */}
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-tinta">
              Paling aktif hari ini
            </h2>
            <Link
              href="/admin/quota"
              className="inline-flex min-h-[32px] items-center gap-1 text-[12.5px] text-tinta-2 underline decoration-garis underline-offset-4 transition-colors hover:text-tinta"
            >
              Semua kuota
              <Ikon nama="panah" ukuran={14} />
            </Link>
          </div>

          {teratas.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left">
                <caption className="sr-only">
                  Sepuluh akun dengan konversi terbanyak hari ini
                </caption>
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
                      className="py-2 pr-3 text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                    >
                      Berkas
                    </th>
                    <th
                      scope="col"
                      className="py-2 text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                    >
                      Paket
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {teratas.map((t) => (
                    <tr key={t.id} className="border-b border-garis/70">
                      <td className="max-w-[240px] py-2 pr-3">
                        <span
                          className="block truncate text-[12.5px] text-tinta"
                          title={t.email || t.id}
                        >
                          {t.email || t.id.slice(0, 8)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right text-[12.5px] tabular-nums text-tinta">
                        {t.terpakai}
                      </td>
                      <td className="py-2 text-right text-[12px] text-tinta-2">
                        {t.dikenal ? t.plan : "akun lama"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-[12.5px] leading-relaxed text-tinta-2">
              Belum ada konversi hari ini.
            </p>
          )}

          <p className="mt-4 flex flex-wrap gap-2 text-[12px]">
            <Link
              href="/admin/accounts"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-garis px-3 text-tinta-2 transition-colors hover:bg-timbul hover:text-tinta"
            >
              Tabel akun
            </Link>
            <Link
              href="/admin/devices"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-garis px-3 text-tinta-2 transition-colors hover:bg-timbul hover:text-tinta"
            >
              Perangkat
            </Link>
            <Link
              href="/admin/orders"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-garis px-3 text-tinta-2 transition-colors hover:bg-timbul hover:text-tinta"
            >
              Pesanan
            </Link>
          </p>
        </div>

        {/* Jejak admin: siapa mengubah apa. Setiap mutasi panel muncul di sini. */}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-tinta">
            Tindakan admin terakhir
          </h2>
          {jejak.length ? (
            <ol className="mt-3 space-y-3">
              {jejak.map((a, i) => (
                <li key={`${a.dibuat_pada}-${i}`} className="border-l-2 border-garis pl-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-tinta">{a.aksi}</span>
                    <span className="text-[11px] text-tinta-2">{tanggalJam(a.dibuat_pada)}</span>
                  </div>
                  <p className="mt-0.5 break-words font-mono text-[11px] leading-relaxed text-tinta-2">
                    {ringkasDetail(a.detail)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-tinta-3">
                    oleh {a.admin_email}
                    {a.profile_id
                      ? ` · ${data.email.get(a.profile_id) || a.profile_id.slice(0, 8)}`
                      : ""}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-[12.5px] leading-relaxed text-tinta-2">
              Belum ada tindakan admin yang tercatat.
            </p>
          )}
          {data.auditSemua.length >= BATAS_AUDIT ? (
            <p className="mt-3 text-[11.5px] leading-relaxed text-tinta-3">
              Jejak dibatasi {BATAS_AUDIT.toLocaleString("id-ID")} catatan terbaru.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
