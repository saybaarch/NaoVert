"use client";

import { useState } from "react";
import Ikon from "@/components/ikon";

/**
 * Kalimat per kode jawaban. Nama statusnya ikut `lib/server/pair.ts`; yang
 * penting bagi pengguna adalah apa yang harus dia lakukan selanjutnya, bukan
 * bahwa server menjawab `UNAUTHORIZED`.
 */
const PESAN: Record<number, string> = {
  401: "Sesi Anda belum terbaca di peramban ini. Muat ulang halaman, masuk, lalu klik lagi.",
  404: "Kode di aplikasi desktop tidak dikenali. Buka aplikasinya, jalankan " +
    "Hubungkan lagi untuk mendapat kode baru, lalu klik tombol ini.",
  503: "Server belum siap menyimpan hubungan perangkat. Coba beberapa menit lagi.",
};

/**
 * Menghubungkan perangkat untuk orang yang sudah punya sesi.
 *
 * `/login?kode=...` dibuka dari tombol Hubungkan di aplikasi desktop. Kalau
 * pengujung sudah masuk, formulir masuk tidak lagi berguna — yang perlu terjadi
 * hanyalah menuliskan kode itu ke tabel pairing. Tombol ini melakukan tepat itu:
 * satu klik, satu POST memakai cookie sesi, lalu pindah ke halaman akun.
 *
 * Tidak ada panggilan otomatis saat halaman dimuat. Perangkat baru masuk ke
 * daftar lisensi atas satu tindakan yang disengaja, sama seperti jalur masuk.
 */
export default function HubungkanPerangkat({ kode }: { kode: string }) {
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function kirim() {
    setMengirim(true);
    setGalat(null);
    try {
      const respon = await fetch("/api/pair/buat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ kode }),
      });
      if (respon.status === 200) {
        window.location.assign("/account?terhubung=1");
        return;
      }
      setGalat(PESAN[respon.status] ?? "Penghubungan gagal. Coba lagi.");
    } catch {
      setGalat("Tidak ada hubungan ke server. Pastikan koneksi aktif, lalu coba lagi.");
    }
    setMengirim(false);
  }

  return (
    <div>
      <button
        type="button"
        onClick={kirim}
        disabled={mengirim}
        className="tombol w-full"
      >
        <Ikon nama="mesin" ukuran={17} />
        {mengirim ? "Menghubungkan…" : "Hubungkan perangkat ini"}
      </button>
      {galat ? (
        <p
          role="alert"
          className="mt-3 border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[13px] leading-relaxed text-tinta-2"
        >
          <b className="text-tinta">Belum terhubung.</b> {galat}
        </p>
      ) : (
        <p className="mt-3 text-[12.5px] leading-relaxed text-tinta-3">
          Kode {kode} akan ditautkan ke akun ini. Berlaku sepuluh menit sejak
          aplikasi desktop menampilkannya.
        </p>
      )}
    </div>
  );
}
