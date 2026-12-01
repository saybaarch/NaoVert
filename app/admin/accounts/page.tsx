import type { Metadata } from "next";
import BelumKonfigurasi from "@/components/belum-konfigurasi";
import KartuRingkasan from "@/components/kartu-ringkasan";
import SaringAkun from "@/components/saring-akun";
import { bentukBaris } from "@/lib/admin/baris";
import { BATAS_PAKAI, muatDataAdmin, tanggal } from "@/lib/admin/data";
import { penjagaAdmin } from "@/lib/admin/penjaga";

export const metadata: Metadata = {
  title: "Akun · Panel admin",
  robots: { index: false, follow: false },
};

/**
 * Bagian Akun dari panel admin.
 *
 * Isinya sama dengan `/admin` versi lama: tabel akun, pencarian email, saringan
 * paket dan status, detail per akun, dan ekspor CSV. Yang berubah hanya
 * tempatnya — angkanya sekarang diambil dari `lib/admin/data.ts` supaya halaman
 * Ringkasan, Perangkat, dan Kuota membaca sumber yang sama.
 */
export default async function HalamanAkun() {
  // Lihat alasannya di `app/admin/page.tsx`: halaman tidak boleh membaca data
  // sebelum pagarnya sendiri terbukti lulus.
  await penjagaAdmin();

  const data = await muatDataAdmin();
  if (!data) {
    return (
      <section>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Akun</h1>
        <div className="mt-4">
          <BelumKonfigurasi />
        </div>
      </section>
    );
  }

  const baris = bentukBaris(data);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
            Panel admin
          </p>
          <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.02em]">Akun</h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tinta-2">
            {data.totalAkun} akun, {data.totalPerangkat} perangkat terdaftar.
            {data.totalAkun > baris.length
              ? ` Tabel memuat ${baris.length} akun terbaru; angkanya di kartu mencakup semua akun.`
              : ""}{" "}
            Perubahan paket, suspend, dan pencabutan lisensi tercatat di jejak admin.
          </p>
        </div>
      </div>

      {data.galat ? (
        <p className="mt-6 rounded-xl border border-tembaga/40 bg-sorot px-4 py-3 text-[13px]">
          Gagal membaca akun: {data.galat}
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
          catatan={`Sejak 00.00 WIB, ${tanggal(data.hariIni)}`}
        />
      </div>

      {data.pakaiTerpotong ? (
        <p className="mt-4 rounded-xl border border-garis bg-timbul px-4 py-3 text-[12px] leading-relaxed text-tinta-2">
          Total konversi dihitung dari {BATAS_PAKAI.toLocaleString("id-ID")} baris
          pemakaian terbaru. Angka bisa lebih kecil dari sebenarnya pada akun yang
          sangat lama.
        </p>
      ) : null}

      <SaringAkun baris={baris} />
    </section>
  );
}
