import type { Metadata } from "next";
import KepalaHalaman from "@/components/kepala-halaman";
import Muncul from "@/components/muncul";
import { situs } from "@/lib/data";

export const metadata: Metadata = {
  title: "Privasi",
  description: `Kebijakan privasi ${situs.nama}: apa yang disimpan, apa yang tidak, dan ke mana data pergi.`,
};

/**
 * Kebijakan privasi.
 *
 * Isinya harus sama dengan yang benar-benar dilakukan aplikasi dan situs. Tiap
 * pernyataan di sini bisa diperiksa: berkas konversi tidak pernah keluar dari
 * komputer, dan situs hanya mencatat pesanan saat Anda memesan.
 */
export default function HalamanPrivasi() {
  return (
    <>
      <KepalaHalaman
        label="Privasi"
        judul={
          <>
            Berkas Anda
            <br />
            <span className="text-tinta-3">tidak pernah kami lihat.</span>
          </>
        }
        penjelas="Konversi berjalan di komputer Anda. Situs ini hanya menangani hal yang memang perlu: pesanan, lisensi, dan unduhan."
      />

      <div className="wadah pb-24">
        <div className="grid gap-12 lg:grid-cols-[0.42fr_1fr] lg:gap-16">
          <Muncul>
            <div className="rounded-2xl border border-garis bg-panel/60 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tinta-3">
                Ringkasnya
              </p>
              <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-tinta-2">
                <li>Berkas yang Anda konversi tidak diunggah ke mana pun.</li>
                <li>Tidak ada telemetri, tidak ada pelacak iklan.</li>
                <li>Situs hanya menyimpan data pesanan saat Anda memesan.</li>
                <li>Tidak ada akun yang wajib dibuat untuk memakai aplikasi.</li>
              </ul>
            </div>
          </Muncul>

          <Muncul>
            <div className="space-y-9 text-[15px] leading-relaxed text-tinta-2">
              <section>
                <h2 className="mb-3 text-[19px] font-semibold text-tinta">
                  Yang diproses di komputer Anda
                </h2>
                <p>
                  Seluruh konversi berjalan di dalam aplikasi {situs.nama} di
                  perangkat Anda. Berkas yang Anda buka tidak dikirim ke server
                  mana pun, tidak disalin ke layanan pihak ketiga, dan tidak
                  meninggalkan komputer. Aplikasi bekerja tanpa koneksi internet.
                </p>
              </section>

              <section>
                <h2 className="mb-3 text-[19px] font-semibold text-tinta">
                  Yang disimpan aplikasi
                </h2>
                <ul className="space-y-2">
                  <li>
                    Pengaturan tampilan, folder keluaran, dan pilihan mesin, di
                    berkas <code className="rounded bg-panel-3 px-1.5 py-0.5 text-[13px]">settings.json</code>{" "}
                    di folder data aplikasi.
                  </li>
                  <li>
                    Riwayat konversi: nama berkas, format tujuan, ukuran hasil,
                    durasi, cap waktu, jalur hasil, sidik jari SHA-256 hasil,
                    dan status berhasil atau gagal beserta pesan galatnya.
                    Riwayat ini tidak pernah dikirim ke situs, dan bisa Anda
                    hapus dari aplikasi kapan saja.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="mb-3 text-[19px] font-semibold text-tinta">
                  Yang disimpan situs
                </h2>
                <p>
                  Situs ini tidak memakai akun dan tidak memasang pelacak iklan.
                  Data baru tercatat ketika Anda memesan lisensi: nomor pesanan,
                  alamat email yang Anda berikan, dan status pembayaran. Data itu
                  dipakai untuk mengirim kunci lisensi dan menangani pertanyaan
                  pesanan, tidak untuk hal lain.
                </p>
              </section>

              <section>
                <h2 className="mb-3 text-[19px] font-semibold text-tinta">
                  Pembayaran
                </h2>
                <p>
                  Pembayaran diproses oleh penyedia pembayaran QRIS yang dipakai
                  situs. Kami tidak pernah melihat dan tidak pernah menyimpan
                  nomor kartu, PIN, atau kredensial perbankan Anda.
                </p>
              </section>

              <section>
                <h2 className="mb-3 text-[19px] font-semibold text-tinta">
                  Yang tidak kami lakukan
                </h2>
                <ul className="space-y-2">
                  <li>Tidak menjual atau membagikan data Anda ke pihak ketiga.</li>
                  <li>Tidak membaca isi berkas yang Anda konversi.</li>
                  <li>Tidak memasang iklan atau skrip pelacak di situs.</li>
                </ul>
              </section>

              <section>
                <h2 className="mb-3 text-[19px] font-semibold text-tinta">
                  Menghapus data
                </h2>
                <p>
                  Riwayat dan pengaturan di aplikasi bisa dihapus dari dalam
                  aplikasi sendiri. Untuk data pesanan, hubungi {situs.pembuat}{" "}
                  lewat{" "}
                  <a
                    className="text-aksen underline decoration-aksen/40 underline-offset-4 hover:decoration-aksen"
                    href={situs.pembuatUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {situs.pembuatUrl.replace("https://", "")}
                  </a>
                  , dan data akan dihapus kecuali yang wajib disimpan untuk
                  pembukuan.
                </p>
              </section>

              <p className="border-t border-garis pt-6 text-[13px] text-tinta-3">
                Terakhir diperbarui: 29 November 2026.
              </p>
            </div>
          </Muncul>
        </div>
      </div>
    </>
  );
}
