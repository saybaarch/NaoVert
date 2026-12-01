import type { Metadata } from "next";
import KartuRingkasan from "@/components/kartu-ringkasan";
import { rupiah } from "@/lib/harga";
import { daftarPesanan, type StatusPesanan } from "@/lib/server/pesanan";
import { tanggalJam } from "@/lib/admin/data";
import { penjagaAdmin } from "@/lib/admin/penjaga";

export const metadata: Metadata = {
  title: "Pesanan · Panel admin",
  robots: { index: false, follow: false },
};

const NAMA_STATUS: Record<StatusPesanan, string> = {
  menunggu: "Menunggu",
  lunas: "Lunas",
  kedaluwarsa: "Kedaluwarsa",
};

/**
 * Bagian Pesanan.
 *
 * Sumbernya berkas `.pesanan.json` di server, tempat antrean permintaan bayar
 * QRIS ditulis. Pembayaran di produk ini bersifat informasional: yang menandai
 * akun premium adalah aksi admin di tabel akun, bukan berkas ini. Angka pada
 * halaman ini jadi alat cek "orang mencoba membeli apa", bukan laporan pendapatan.
 *
 * Konversi nominal → rupiah memakai format yang sama dengan halaman harga supaya
 * satu pesanan tidak tampil dengan dua angka berbeda.
 */
export default async function HalamanPesanan({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const mode: "semua" | StatusPesanan =
    status === "menunggu" || status === "lunas" || status === "kedaluwarsa"
      ? status
      : "semua";

  // Halaman ini tidak menyentuh Supabase: sumbernya berkas pesanan. Karena itu
  // ia tidak perlu ikut memindai 50.000 baris pemakaian seperti halaman Akun —
  // alasan yang sama dipakai untuk tidak memanggil muatDataAdmin() di sini.
  // Berkas itu tetap berisi email pembeli, jadi pagarnya dipanggil lebih dulu.
  await penjagaAdmin();

  const pesanan = await daftarPesanan({ batas: 500 });

  const cocok = mode === "semua" ? pesanan : pesanan.filter((p) => p.status === mode);
  const lunas = pesanan.filter((p) => p.status === "lunas");
  const menunggu = pesanan.filter((p) => p.status === "menunggu").length;

  return (
    <section>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
        Panel admin
      </p>
      <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.02em]">Pesanan</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tinta-2">
        Permintaan bayar yang tercatat di server ini. Status &ldquo;lunas&rdquo; diisi
        saat nominal transaksi cocok ditemukan di GoBiz; paket akun berubah lewat
        tindakan admin, bukan lewat berkas pesanan.
      </p>

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuRingkasan
          label="Pesanan terbaca"
          nilai={pesanan.length}
          catatan="Dari berkas pesanan server"
        />
        <KartuRingkasan
          label="Menunggu"
          nilai={menunggu}
          catatan="Batas bayar 30 menit sejak dibuat"
        />
        <KartuRingkasan
          label="Lunas"
          nilai={lunas.length}
          catatan="Nominalnya ditemukan di daftar transaksi"
        />
        <KartuRingkasan
          label="Nilai lunas"
          nilai={rupiah.format(lunas.reduce((n, p) => n + p.harga, 0))}
          catatan="Harga paket, bukan biaya layanan"
        />
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-2">
        {[
          { nilai: "semua", label: "Semua" },
          { nilai: "menunggu", label: "Menunggu" },
          { nilai: "lunas", label: "Lunas" },
          { nilai: "kedaluwarsa", label: "Kedaluwarsa" },
        ].map((o) => {
          const aktif = mode === o.nilai;
          return (
            <a
              key={o.nilai}
              href={o.nilai === "semua" ? "/admin/orders" : `/admin/orders?status=${o.nilai}`}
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
          {cocok.length} pesanan
        </p>
      </div>

      {cocok.length ? (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className="sr-only">Daftar pesanan bayar QRIS</caption>
            <thead>
              <tr className="border-b border-garis">
                <th
                  scope="col"
                  className="py-2 pr-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Nomor
                </th>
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
                  Harga
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Nominal QRIS
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-tinta-2"
                >
                  Dibuat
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
              {cocok.slice(0, 200).map((p) => (
                <tr key={p.id} className="border-b border-garis/70">
                  <td className="py-2 pr-3">
                    <code className="select-all font-mono text-[11.5px] text-tinta">{p.id}</code>
                  </td>
                  <td className="max-w-[220px] py-2 pr-3">
                    <span className="block truncate text-[12.5px] text-tinta" title={p.email}>
                      {p.email || "—"}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-[12px] text-tinta-2">{p.paketNama}</td>
                  <td className="py-2 pr-3 text-right text-[12.5px] tabular-nums text-tinta">
                    {rupiah.format(p.harga)}
                  </td>
                  <td
                    className="py-2 pr-3 text-right text-[12px] tabular-nums text-tinta-2"
                    title="Nominal unik yang dipakai mencocokkan transaksi"
                  >
                    {p.nominal.toLocaleString("id-ID")}
                  </td>
                  <td className="py-2 pr-3 text-[12px] text-tinta-2">{tanggalJam(p.dibuat)}</td>
                  <td className="py-2 text-right">
                    <span
                      className={
                        p.status === "lunas"
                          ? "inline-flex items-center gap-1.5 rounded-md border border-tembaga/40 bg-sorot px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-tembaga-teks"
                          : "inline-flex items-center gap-1.5 rounded-md border border-garis-2 bg-timbul px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-tinta-2"
                      }
                    >
                      {p.status !== "menunggu" ? (
                        <span
                          className={
                            p.status === "lunas"
                              ? "size-1.5 rounded-full bg-tembaga"
                              : "size-1.5 rounded-full bg-tinta-3"
                          }
                          aria-hidden="true"
                        />
                      ) : null}
                      {NAMA_STATUS[p.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {cocok.length > 200 ? (
            <p className="mt-3 text-[11.5px] leading-relaxed text-tinta-2">
              200 baris pertama ditampilkan; {cocok.length - 200} lainnya cocok dengan
              saringan. Persempit saringan untuk melihat sisanya.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 text-[12.5px] leading-relaxed text-tinta-2">
          {pesanan.length
            ? "Tidak ada pesanan pada status itu."
            : "Belum ada pesanan yang tersimpan di server ini. Pada fungsi serverless, berkas pesanan dapat kosong karena disknya tidak permanen."}
        </p>
      )}
    </section>
  );
}
