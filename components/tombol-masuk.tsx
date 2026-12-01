"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { supabaseBrowser, supabaseSiap } from "@/lib/supabase/browser";

/**
 * Jalur masuk: Google saja.
 *
 * Google memakai Google Identity Services (GIS), bukan `signInWithOAuth`
 * Supabase. Alasannya konkret: `signInWithOAuth` melompat ke
 * `https://<proyek>.supabase.co/auth/authorize`, jadi layar pemilihan akun
 * Google menunjukkan alamat Supabase, bukan `naovert.sayba.id`. GIS memintas
 * lompatan itu — token identitas diserahkan langsung ke peramban, lalu
 * `signInWithIdToken` menukarnya ke sesi Supabase. Nama yang terlihat pengguna
 * hanya nama kita.
 *
 * Syarat di sisi Google Cloud (sekali, manual): client ID ini harus punya
 * Authorized JavaScript origins untuk setiap alamat situs ini —
 * `https://naovert.sayba.id` dan, untuk uji lokal, `http://localhost:3000`.
 * Authorized redirect URI tidak dipakai jalur ini.
 *
 * Catatan kegagalan nyata 2026-12-02: skrip GIS dimuat `afterInteractive`,
 * sehingga `window.google` belum ada saat efek pertama berjalan. Tanpa
 * `onLoad`, `siapkan()` tidak pernah dipanggil ulang dan halaman berhenti di
 * "Menyiapkan tombol Google…". Sekarang ada tiga titik masuk: onLoad, efek
 * saat skrip sudah terpasang (navigasi klien), dan jajak 200 ms sampai 10
 * detik sebagai jaring terakhir. Setelah `renderButton`, isi wadah diperiksa;
 * bila Google menolak (origin belum terdaftar), pesan yang tampil menyebut
 * sebab yang bisa ditindaklanjuti, bukan layar kosong.
 */
const GOOGLE_AKTIF = process.env.NEXT_PUBLIC_GOOGLE_AKTIF !== "0";

/**
 * Client ID GIS bersifat publik: nilainya ada di HTML siapa pun yang membuka
 * halaman ini. Yang menjaganya tetap aman adalah daftar origin di Google Cloud,
 * bukan kerahasiaan angkanya.
 */
const CLIENT_ID_PUBLIK =
  "460842408018-1mvaoomemu0aopc62divlpia0fba9e56.apps.googleusercontent.com";
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || CLIENT_ID_PUBLIK;

const ALAMAT_GSI = "https://accounts.google.com/gsi/client";

interface TanggapanKredential {
  credential?: string;
}

interface GsiId {
  initialize(opsi: {
    client_id: string;
    nonce?: string;
    callback: (respon: TanggapanKredential) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }): void;
  renderButton(
    el: HTMLElement,
    opsi: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_black" | "filled_blue" | "filled_white";
      size?: "large" | "medium" | "small";
      text?: string;
      shape?: "rectangular" | "pill" | "circle";
      logo_alignment?: "left" | "center";
      width?: number;
      locale?: string;
    },
  ): void;
  disableAutoSelect?(): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GsiId } };
  }
}

/** Nonce Google: 32 karakter dari set yang direkomendasikan dokumentasi GIS. */
function buatNonce(): string {
  const set =
    "0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._~";
  const acak = new Uint8Array(32);
  crypto.getRandomValues(acak);
  return Array.from(acak, (b) => set[b % set.length]).join("");
}

/**
 * GIS mengirim nilai ini apa adanya ke klaim `nonce` di token ID, sedangkan
 * Supabase menerima nonce mentah dan menghajinya sendiri. Jadi yang masuk ke
 * `initialize` adalah SHA-256-nya, dan yang masuk ke `signInWithIdToken`
 * adalah teks aslinya.
 */
async function sha256Hex(teks: string): Promise<string> {
  const bytes = new TextEncoder().encode(teks);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** Galat Google/Supabase diterjemahkan, tidak pernah ditampilkan mentah. */
function terjemahkanGalat(error: { message?: string }): string {
  const teks = error?.message || "";
  if (/nonce/i.test(teks)) {
    return "Token Google ditolak karena sesi verifikasi kedaluwarsa. Muat ulang halaman, lalu klik lagi.";
  }
  if (/invalid id_token|invalid grant|not a valid/i.test(teks)) {
    return "Token Google tidak dikenali. Muat ulang halaman, lalu coba lagi.";
  }
  if (/provider|not enabled|forbidden/i.test(teks)) {
    return "Masuk dengan Google belum diizinkan di server ini. Hubungi sayba.arch@gmail.com.";
  }
  if (/failed to fetch|network|timeout/i.test(teks)) {
    return "Koneksi ke server terputus saat menukar token Google. Coba lagi beberapa saat.";
  }
  return "Masuk dengan Google gagal. Coba lagi; bila tetap gagal, hubungi sayba.arch@gmail.com.";
}

export default function TombolMasuk({
  kode,
  adaGalat = false,
}: {
  kode?: string;
  adaGalat?: boolean;
}) {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [tombolSiap, setTombolSiap] = useState(false);
  const wadahGoogle = useRef<HTMLDivElement>(null);
  /** Nonce mentah; hash-nya yang dikirim ke Google. */
  const nonceRef = useRef<string | null>(null);
  const siapRef = useRef(false);

  if (!nonceRef.current) nonceRef.current = buatNonce();

  // Tiga titik masuk, karena skrip GIS dimuat setelah komponen ini mount:
  // (1) onLoad pada <Script>, (2) efek ini untuk navigasi klien, (3) jajak.
  useEffect(() => {
    if (!GOOGLE_AKTIF) return;
    void siapkan();
    const mulai = Date.now();
    const jaring = window.setInterval(() => {
      if (siapRef.current || Date.now() - mulai > 10_000) {
        window.clearInterval(jaring);
        if (!siapRef.current) {
          setGalat(
            "Tombol Google tidak bisa dimuat. Periksa koneksi, muat ulang halaman; bila tetap, hubungi sayba.arch@gmail.com.",
          );
        }
        return;
      }
      if (window.google?.accounts?.id) void siapkan();
    }, 200);
    return () => window.clearInterval(jaring);
  }, []);

  async function siapkan() {
    if (!GOOGLE_AKTIF || siapRef.current) return;
    const gsi = window.google?.accounts?.id;
    const wadah = wadahGoogle.current;
    if (!gsi || !wadah) return;
    siapRef.current = true;

    const nonceMentah = nonceRef.current as string;
    let hash: string;
    try {
      hash = await sha256Hex(nonceMentah);
    } catch {
      // crypto.subtle hanya hilang di konteks non-aman (http tanpa tls).
      setGalat("Masuk dengan Google butuh halaman ber-HTTPS.");
      siapRef.current = false;
      return;
    }

    try {
      gsi.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hash,
        callback: (respon) => void terimaKredential(respon),
      });

      // Tombol dirender ke node yang dibuat manual, BUKAN ke wadah milik React.
      // `renderButton` mengganti seluruh isi elemennya; bila elemen itu juga
      // dikelola React (mis. berisi placeholder), React kemudian mencoba
      // menghapus node yang sudah lenyap dan melempar `removeChild` →
      // halaman blank. Node ini tidak pernah ada di JSX, jadi React tidak
      // menyentuhnya.
      const slot = document.createElement("div");
      slot.setAttribute("data-gsi", "1");
      slot.className = "flex w-full justify-center";
      wadah.replaceChildren(slot);

      // Tombol dirender setelah initialize: Google yang menggambar antarmuka
      // resmi, jadi tidak ada layar "continue to <host>" yang kita bikin sendiri.
      // `prompt()` sengaja tidak dipanggil — jendela pemilihan akun hanya boleh
      // terbuka atas satu klik eksplisit.
      gsi.renderButton(slot, {
        type: "standard",
        theme: "filled_black",
        size: "large",
        shape: "pill",
        text: "continue_with",
        logo_alignment: "left",
        locale: "id",
        width: Math.min(400, wadah.clientWidth || 320),
      });
    } catch {
      setGalat(
        "Tombol Google gagal dipasang di alamat ini. Hubungi sayba.arch@gmail.com.",
      );
      siapRef.current = false;
      return;
    }

    // renderButton tidak melempar galat saat origin ditolak; slot-nya hanya
    // tetap kosong. Diperiksa supaya pengguna tidak menatap ruang hampa.
    window.setTimeout(() => {
      const terisi = Boolean(wadah.querySelector('[data-gsi] > *'));
      if (terisi) {
        setTombolSiap(true);
      } else {
        setGalat(
          "Google menolak alamat situs ini. Pemilik situs perlu mendaftarkan https://naovert.sayba.id di Authorized JavaScript origins Google Cloud.",
        );
        siapRef.current = false;
      }
    }, 1200);
  }

  /**
   * Token ID dari Google ditukar menjadi sesi Supabase di peramban.
   *
   * Kalau halaman ini dibuka dari aplikasi desktop (`?kode=`), baris pairing
   * dibuat lewat `/api/pair/buat` supaya desktop bisa menukar kodenya menjadi
   * token perangkat tanpa menunggu tautan masuk.
   */
  async function terimaKredential(respon: TanggapanKredential) {
    const token = respon?.credential;
    if (!token) {
      setGalat("Google tidak mengirim token. Muat ulang halaman, lalu klik lagi.");
      return;
    }
    setSibuk(true);
    setGalat(null);

    const sb = supabaseBrowser();
    if (!sb) {
      setGalat("Klien sesi tidak bisa dibuat. Muat ulang halaman.");
      setSibuk(false);
      return;
    }

    const { error } = await sb.auth.signInWithIdToken({
      provider: "google",
      token,
      nonce: nonceRef.current ?? undefined,
    });
    if (error) {
      setGalat(terjemahkanGalat(error));
      setSibuk(false);
      // Nonce hanya boleh dipakai sekali; minta halaman memuat nonce baru.
      return;
    }

    if (kode) {
      const { status } = await tukarKode(kode);
      if (status === 404) {
        setGalat(
          "Anda sudah masuk, tapi kode di aplikasi desktop tidak dikenali. Tutup jendela masuk di aplikasi, lalu minta kode baru.",
        );
        setSibuk(false);
        return;
      }
      window.location.assign("/account?terhubung=1");
      return;
    }

    window.location.assign("/account");
  }

  /** Jawaban POST /api/pair/buat; hanya statusnya yang dibutuhkan di sini. */
  async function tukarKode(kode: string): Promise<{ status: number }> {
    try {
      const respon = await fetch("/api/pair/buat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ kode }),
      });
      return { status: respon.status };
    } catch {
      // Jaringan gagal: sesi tetap terbentuk, jadi pengguna diarahkan ke akun.
      return { status: 200 };
    }
  }

  if (!supabaseSiap) {
    return (
      <div className="border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[13px] leading-relaxed text-tinta-2">
        Server sesi belum dikonfigurasi. Hubungi sayba.arch@gmail.com.
      </div>
    );
  }

  if (!GOOGLE_AKTIF) {
    return (
      <div className="border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[13px] leading-relaxed text-tinta-2">
        Masuk dengan Google sedang dimatikan. Hubungi sayba.arch@gmail.com.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Script
        src={ALAMAT_GSI}
        strategy="afterInteractive"
        onLoad={() => void siapkan()}
        onReady={() => void siapkan()}
        onError={() =>
          setGalat(
            "Skrip Google gagal dimuat. Periksa koneksi, lalu muat ulang halaman.",
          )
        }
      />

      {/*
       * Wadah ini tidak boleh punya anak dari React: `renderButton` mengganti
       * isinya, dan placeholder anak-React di dalamnya menyebabkan crash
       * `removeChild` saat hidrasi. Placeholder ditaruh sebagai saudara.
       */}
      <div
        ref={wadahGoogle}
        role="group"
        aria-label="Masuk dengan akun Google"
        className="flex min-h-[44px] w-full items-center justify-center"
      />

      {!tombolSiap && !galat ? (
        <p className="text-center text-[12px] text-tinta-3">Menyiapkan tombol Google…</p>
      ) : null}

      {sibuk ? (
        <p role="status" className="text-center text-[12.5px] text-tinta-2">
          Menyelesaikan masuk…
        </p>
      ) : null}

      {adaGalat && !galat ? (
        <p className="text-[12.5px] leading-relaxed text-tinta-3">
          Percobaan sebelumnya gagal. Klik tombol Google sekali lagi.
        </p>
      ) : null}

      {galat ? (
        <p
          role="alert"
          className="border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[12.5px] leading-relaxed text-tinta-2"
        >
          {galat}
        </p>
      ) : null}

      <p className="text-[11.5px] leading-relaxed text-tinta-3">
        NaoVert hanya memakai email Google untuk mengenali akun. Tidak ada
        kata sandi, tidak ada akses ke kontak atau Drive.
      </p>
    </div>
  );
}
