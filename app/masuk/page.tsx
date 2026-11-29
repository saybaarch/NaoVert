import type { Metadata } from "next";
import Link from "next/link";
import KepalaHalaman from "@/components/kepala-halaman";
import TombolMasuk from "@/components/tombol-masuk";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk dengan akun email atau Google untuk membuka batas konversi harian NaoVert.",
  robots: { index: false, follow: false },
};

/** Galat dari /auth/callback yang punya kalimat tetap. Sisanya ditampilkan apa adanya. */
const GALAT_DIKENAL: Record<string, string> = {
  "kode-kosong": "Tautan tidak lengkap. Minta tautan baru.",
  "supabase-belum-diisi": "Server belum dikonfigurasi.",
};

/**
 * Kegagalan PKCE dari Supabase datang sebagai kalimat panjang berbahasa
 * Inggris yang menyebut `@supabase/ssr` dan "code verifier". Pengguna tidak
 * bisa berbuat apa-apa dengan itu; yang perlu dia tahu hanya bahwa cookienya
 * harus diizinkan, dan bahwa email tetap bisa dipakai.
 */
const PKCE_GAGAL =
  "Masuk lewat Google gagal karena cookie sesi tidak tersimpan. Pastikan cookie situs ini diizinkan, lalu coba lagi. Sebagai alternatif, gunakan tautan email.";

export default async function HalamanMasuk({
  searchParams,
}: {
  searchParams: Promise<{ kode?: string; galat?: string }>;
}) {
  // Kode pairing dari aplikasi desktop. Hanya diteruskan bila bentuknya masuk
  // akal; tombolnya sendiri yang memutuskan menulis cookie atau tidak.
  const { kode, galat } = await searchParams;
  const kodeAplikasi =
    typeof kode === "string" && kode.length >= 4 && kode.length <= 32 ? kode : undefined;

  // Pesan dari Supabase bisa panjang dan berisi detail teknis; dipotong supaya
  // tidak merusak tata letak dan tidak membocorkan jejak internal.
  const pesanGalat =
    typeof galat === "string" && galat
      ? /pkce code verifier/i.test(galat)
        ? PKCE_GAGAL
        : (GALAT_DIKENAL[galat] ?? galat.slice(0, 160))
      : null;

  return (
    <>
      <KepalaHalaman
        label="Masuk"
        judul={
          <>
            Satu akun,
            <br />
            <span className="text-tinta-3">batas harian terbuka.</span>
          </>
        }
        penjelas="Masuk dengan akun email atau Google, keduanya membuka batas harian. Aplikasi tetap bisa dipakai tanpa akun dengan 5 berkas per hari."
      />

      <div className="wadah pb-24">
        <div className="max-w-[440px]">
          {pesanGalat ? (
            <p
              role="alert"
              className="mb-6 rounded-2xl border border-tembaga/30 bg-sorot px-5 py-4 text-[13px] leading-relaxed text-tinta-2"
            >
              <b className="text-tinta">Masuk gagal.</b> {pesanGalat}
            </p>
          ) : null}

          <TombolMasuk kode={kodeAplikasi} adaGalat={Boolean(pesanGalat)} />

          <div className="mt-10 space-y-4 border-t border-garis pt-8 text-[13.5px] leading-relaxed text-tinta-2">
            <p>
              <b className="text-tinta">Yang dikirim ke server:</b> alamat email
              Anda dan sidik jari perangkat. Tidak ada berkas yang Anda konversi,
              tidak ada isi dokumen, tidak ada riwayat konversi.
            </p>
            <p>
              <b className="text-tinta">Yang tidak kami minta:</b> kontak, kalender,
              Drive, atau izin lain. Hanya identitas dasar untuk tahu akun mana
              yang sedang memakai aplikasi.
            </p>
            <p>
              Baca{" "}
              <Link
                href="/privasi"
                className="text-aksen underline decoration-aksen/40 underline-offset-4 hover:decoration-aksen"
              >
                kebijakan privasi
              </Link>{" "}
              untuk rincian penyimpanan dan cara menghapusnya.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
