import type { Metadata } from "next";
import Link from "next/link";
import Ikon from "@/components/ikon";
import TombolMasuk from "@/components/tombol-masuk";
import type { NamaIkon } from "@/lib/data";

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

/**
 * Tiga alasan, satu ikon masing-masing.
 *
 * Disimpan sebagai daftar datar, bukan kartu: halaman ini sudah punya satu
 * permukaan (panel formulir). Menambahkan kotak per alasan di sebelahnya
 * menghasilkan dua lapisan yang saling menimpa di layar lebar — persis yang
 * diminta dihapus.
 */
const MANFAAT: { ikon: NamaIkon; judul: string; isi: string }[] = [
  {
    ikon: "perisai",
    judul: "Berkas tidak pernah diunggah",
    isi: "Konversi berjalan di komputer Anda. Server hanya tahu akun mana yang aktif.",
  },
  {
    ikon: "mesin",
    judul: "Lima mesin, satu pemasang",
    isi: "Gambar, dokumen, media, data, dan arsip tanpa memasang apa pun lagi.",
  },
  {
    ikon: "timbangan",
    judul: "Lima berkas gratis per hari",
    isi: "Tanpa akun pun bisa. Masuk membuka batas itu, paket permanen menghapusnya.",
  },
];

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
    <main className="wadah py-12 md:py-20">
      {/*
       * Satu kolom di tengah, lebar baca 560px. Tidak ada panel kiri berbingkai
       * dan tidak ada kartu di dalam kartu: judul, alasan, lalu formulir, semua
       * di atas latar halaman yang sama. Pemisahnya ruang dan satu hairline,
       * bukan kotak.
       */}
      <div className="mx-auto max-w-[560px]">
        <p className="label">NaoVert 1.0.0</p>

        <h1 className="mt-3 text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] md:text-[40px]">
          Satu akun,
          <br />
          <span className="text-tinta-3">tanpa batas harian.</span>
        </h1>

        <p className="mt-5 text-[14.5px] leading-relaxed text-tinta-2">
          Aplikasi tetap bisa dipakai tanpa akun dengan lima berkas per hari. Masuk
          hanya perlu bila Anda ingin batas itu hilang, atau ingin lisensi berlaku
          di lebih dari satu perangkat.
        </p>

        {/* Alasan: daftar datar dengan hairline di antaranya. */}
        <ul className="mt-10 border-t border-garis">
          {MANFAAT.map((m) => (
            <li key={m.judul} className="flex gap-4 border-b border-garis py-5">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center text-tembaga">
                <Ikon nama={m.ikon} ukuran={18} />
              </span>
              <div>
                <p className="text-[14px] font-medium text-tinta">{m.judul}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-tinta-2">{m.isi}</p>
              </div>
            </li>
          ))}
        </ul>

        <section className="mt-12" aria-labelledby="judul-masuk">
          <h2 id="judul-masuk" className="text-[17px] font-semibold tracking-[-0.015em]">
            Masuk
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-tinta-2">
            Pilih salah satu. Keduanya membuka akun yang sama.
          </p>

          {pesanGalat ? (
            <p
              role="alert"
              className="mt-5 border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[13px] leading-relaxed text-tinta-2"
            >
              <b className="text-tinta">Masuk gagal.</b> {pesanGalat}
            </p>
          ) : null}

          <div className="mt-6">
            <TombolMasuk kode={kodeAplikasi} adaGalat={Boolean(pesanGalat)} />
          </div>
        </section>

        <nav aria-label="Tautan bantuan" className="mt-10 flex flex-wrap gap-x-6 gap-y-2">
          {[
            { href: "/privasi", label: "Privasi" },
            { href: "/harga", label: "Harga" },
            { href: "/unduh", label: "Unduh" },
          ].map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="text-[12.5px] text-tinta-2 underline decoration-garis underline-offset-4 transition-colors hover:text-tinta"
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {/* Rincian data: dua paragraf ringkas, tanpa kotak pembungkus. */}
        <div className="mt-12 space-y-4 border-t border-garis pt-8 text-[12.5px] leading-relaxed text-tinta-2">
          <p>
            <b className="text-tinta">Yang dikirim ke server:</b> alamat email Anda dan
            sidik jari perangkat. Tidak ada berkas yang Anda konversi, tidak ada isi
            dokumen, tidak ada riwayat konversi.
          </p>
          <p>
            <b className="text-tinta">Yang tidak kami minta:</b> kontak, kalender, Drive,
            atau izin lain.{" "}
            <Link
              href="/privasi"
              className="text-aksen underline decoration-aksen/40 underline-offset-4 hover:decoration-aksen"
            >
              Kebijakan privasi
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
