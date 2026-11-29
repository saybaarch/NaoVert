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

/** Tiga alasan singkat, satu ikon masing-masing dari components/ikon.tsx. */
const MANFAAT: { ikon: NamaIkon; judul: string; isi: string }[] = [
  {
    ikon: "perisai",
    judul: "Berkas tidak pernah diunggah",
    isi: "Konversi berjalan di komputer Anda. Server hanya tahu akun mana yang sedang aktif.",
  },
  {
    ikon: "mesin",
    judul: "Lima mesin, satu pemasang",
    isi: "Gambar, dokumen, media, data, dan arsip ditangani tanpa memasang apa pun lagi.",
  },
  {
    ikon: "timbangan",
    judul: "Lima berkas gratis per hari",
    isi: "Tanpa akun pun bisa dipakai. Masuk membuka batas itu, paket permanen menghapusnya.",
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
    <div className="wadah py-10 md:py-16">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-14">
        {/*
         * Kolom kiri: alasan produk, bukan pengulangan formulir. Di ponsel ia
         * muncul sebagai satu blok ringkas di atas formulir supaya pengguna
         * masih melihat apa yang ia dapat sebelum mengetik email.
         */}
        <section className="relative overflow-hidden rounded-3xl border border-garis bg-panel px-6 py-10 md:px-10 md:py-14">
          {/* Satu lapisan cahaya tembaga di pojok, di dalam panel yang sama.
              Bukan kartu tambahan, jadi tidak ada sudut ganda. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(120% 80% at 100% 0%, color-mix(in oklab, var(--color-tembaga) 14%, transparent), transparent 60%)",
            }}
          />

          <div className="relative">
            <p className="label">NaoVert 1.0.0</p>

            <h1 className="mt-4 text-[30px] font-semibold leading-[1.12] tracking-[-0.03em] md:text-[40px]">
              Satu akun,
              <br />
              <span className="text-tinta-3">tanpa batas harian.</span>
            </h1>

            <p className="mt-5 max-w-[46ch] text-[14px] leading-relaxed text-tinta-2 md:text-[15px]">
              Aplikasi tetap bisa dipakai tanpa akun dengan lima berkas per hari.
              Masuk hanya perlu bila Anda ingin batas itu hilang, atau ingin
              lisensi berlaku di lebih dari satu perangkat.
            </p>

            <ul className="mt-9 space-y-6 border-t border-garis pt-8">
              {MANFAAT.map((m) => (
                <li key={m.judul} className="flex gap-4">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-garis bg-panel-3 text-tembaga">
                    <Ikon nama={m.ikon} ukuran={17} />
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-tinta">{m.judul}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-tinta-2">{m.isi}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/*
         * Kolom kanan: satu-satunya tempat yang bisa diklik. Menempel di atas
         * saat menggulir supaya formulir tidak hilang di layar lebar.
         */}
        <section className="lg:sticky lg:top-8">
          <div className="rounded-2xl border border-garis bg-panel p-6 shadow-[var(--bayang-kartu)] md:p-7">
            <h2 className="text-[17px] font-semibold tracking-[-0.015em]">Masuk</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-tinta-2">
              Pilih salah satu. Keduanya membuka akun yang sama.
            </p>

            {pesanGalat ? (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-tembaga/30 bg-sorot px-4 py-3 text-[13px] leading-relaxed text-tinta-2"
              >
                <b className="text-tinta">Masuk gagal.</b> {pesanGalat}
              </p>
            ) : null}

            <div className="mt-6">
              <TombolMasuk kode={kodeAplikasi} adaGalat={Boolean(pesanGalat)} />
            </div>
          </div>

          <nav aria-label="Tautan bantuan" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 px-1">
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
        </section>
      </div>

      {/* Rincian data: dua kolom ringkas, bukan tiga paragraf panjang. */}
      <div className="mt-12 grid gap-6 border-t border-garis pt-8 text-[13px] leading-relaxed text-tinta-2 md:grid-cols-2 md:gap-10">
        <p>
          <b className="text-tinta">Yang dikirim ke server:</b> alamat email Anda dan
          sidik jari perangkat. Tidak ada berkas yang Anda konversi, tidak ada isi
          dokumen, tidak ada riwayat konversi.
        </p>
        <p>
          <b className="text-tinta">Yang tidak kami minta:</b> kontak, kalender, Drive,
          atau izin lain. Hanya identitas dasar untuk tahu akun mana yang sedang
          memakai aplikasi.{" "}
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
  );
}
