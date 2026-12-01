import type { Metadata } from "next";
import Link from "next/link";
import KepalaHalaman from "@/components/kepala-halaman";
import Muncul from "@/components/muncul";
import Ikon from "@/components/ikon";
import { situs } from "@/lib/data";

// Satu tempat untuk nama berkas pemasang. Kalau versi naik, ubah di sini dan
// ganti berkas di public/unduh.
const pemasang = `/unduh/NaoVert_${situs.versi}_x64-setup.exe`;

export const metadata: Metadata = {
  title: "Unduh",
  description: `Unduh NaoVert ${situs.versi} untuk Windows 10 dan 11, 64 bit. Pilih paket lisensi bulanan atau tahunan.`,
};

const isi = [
  {
    judul: "Satu pemasang",
    isi: "Berkas pemasang tunggal berisi aplikasi dan seluruh mesin konversi. Tidak ada unduhan terpisah setelahnya.",
  },
  {
    judul: "Tanpa izin administrator",
    isi: "Pemasangan berjalan untuk pengguna Anda sendiri, jadi tidak perlu izin administrator dan tidak mengubah sistem secara menyeluruh.",
  },
  {
    judul: "Bisa dicopot bersih",
    isi: "Mencopot pemasangan menghapus aplikasi beserta mesin dan entri menunya. Tidak ada sisa yang tertinggal di sistem.",
  },
];

const langkahPasang = [
  "Unduh berkas pemasang, lalu jalankan.",
  "Ikuti langkahnya sampai selesai. Tidak ada pilihan mesin yang perlu dicentang.",
  "Buka NaoVert dari menu Mulai, lalu seret berkas ke jendelanya.",
];

export default function HalamanUnduh() {
  return (
    <>
      <KepalaHalaman
        label="Unduh"
        judul={
          <>
            Pasang sekali,
            <br />
            <span className="text-tinta-3">langsung bekerja.</span>
          </>
        }
        penjelas={`NaoVert ${situs.versi} untuk ${situs.sistem}. Tersedia dalam paket bulanan dan tahunan, dengan konversi lokal tanpa batas jumlah berkas.`}
      >
        <div className="flex flex-wrap gap-3">
          {/* Berkas pemasang 1.0.0 sudah terbit di public/unduh. Tombol ini
              menautkan ke berkas nyata; kalau berkasnya hilang dari build,
              tautan akan 404 dan itu terlihat, bukan disembunyikan. */}
          <a className="tombol" href={pemasang} download>
            <Ikon nama="unduh" ukuran={18} />
            Unduh pemasang
          </a>
          <Link href="/pricing" className="tombol tombol-garis">
            Lihat paket lisensi
            <Ikon nama="panah" ukuran={17} />
          </Link>
        </div>
      </KepalaHalaman>

      <div className="wadah pb-24">
        <p className="mb-10 rounded-2xl border border-tembaga/30 bg-sorot px-5 py-4 text-[13px] leading-relaxed text-tinta-2">
          <b className="text-tinta">Pemasang {situs.versi} sudah tersedia.</b>{" "}
          Ukuran berkas sekitar 78 MB dan seluruh mesin konversi sudah di
          dalamnya. Aplikasi bisa dipakai tanpa akun dengan 5 berkas per hari;
          paket bulanan membuka batas itu.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          {isi.map((b, i) => (
            <Muncul key={b.judul} jeda={i * 60} className="kartu p-7 md:p-8">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em]">{b.judul}</h2>
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-tinta-2">{b.isi}</p>
            </Muncul>
          ))}
        </div>

        <Muncul className="mt-14">
          <p className="label">Langkah pemasangan</p>
          <ol className="mt-5 border-t border-garis">
            {langkahPasang.map((l, i) => (
              <li key={l} className="flex gap-5 border-b border-garis py-5">
                <span className="w-6 shrink-0 font-mono text-[11.5px] text-tembaga">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="text-[14.5px] leading-relaxed text-tinta-2">{l}</p>
              </li>
            ))}
          </ol>
        </Muncul>
      </div>
    </>
  );
}
