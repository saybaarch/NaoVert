"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { supabaseBrowser, supabaseSiap } from "@/lib/supabase/browser";

/**
 * Jalur masuk.
 *
 * Email adalah jalur utama: Supabase mengirim tautan sekali pakai lewat
 * provider email yang selalu aktif.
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
 * Authorized redirect URI tidak dipakai jalur ini. Kalau origin belum daftar,
 * tombolnya tetap tampil tapi kliknya gagal, dan pesan galat di bawah sudah
 * menyiapkan kalimatnya.
 */
const GOOGLE_AKTIF = process.env.NEXT_PUBLIC_GOOGLE_AKTIF !== "0";

/**
 * Client ID GIS bersifat publik: nilainya ada di HTML siapa pun yang membuka
 * halaman ini. Yang menjaganya tetap aman adalah daftar origin di Google Cloud,
 * bukan kerahasiaan angkanya. Environment dipakai supaya proyek lain (staging)
 * bisa memakai client ID sendiri tanpa mengubah kode.
 */
const CLIENT_ID_PUBLIK =
  "460842408018-1mvaoomemu0aopc62divlpia0fba9e56.apps.googleusercontent.com";
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || CLIENT_ID_PUBLIK;

/**
 * Masa berlaku tautan. Supabase memakai 3600 detik sebagai bawaan, dan proyek
 * ini tidak punya supabase/config.toml untuk menimpanya. Kalau nilainya diubah
 * di dashboard Supabase, ubah angka ini juga.
 */
const MENIT_BERLAKU = 60;

const ALAMAT_GSI = "https://accounts.google.com/gsi/client";

/** Hanya bentuk yang dipakai di file ini; GIS tidak diekspor sebagai tipe. */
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

/**
 * Galat Google/Supabase diterjemahkan, tidak pernah ditampilkan mentah.
 * Pesan aslinya berbahasa Inggris dan berisi nama parameter internals.
 */
function terjemahkanGalat(error: { message?: string }): string {
  const teks = error?.message || "";
  if (/nonce/i.test(teks)) {
    return "Token Google ditolak karena sesi verifikasi kedaluwarsa. Muat ulang halaman, lalu klik lagi.";
  }
  if (/invalid id_token|invalid grant|not a valid/i.test(teks)) {
    return "Token Google tidak dikenali. Muat ulang halaman, lalu coba lagi.";
  }
  if (/provider|not enabled|forbidden/i.test(teks)) {
    return "Masuk dengan Google belum diizinkan di server ini. Pakai tautan email dulu.";
  }
  if (/failed to fetch|network|timeout/i.test(teks)) {
    return "Koneksi ke server terputus saat menukar token Google. Coba lagi beberapa saat.";
  }
  return "Masuk dengan Google gagal. Coba lagi, atau gunakan tautan email di bawah.";
}

export default function TombolMasuk({
  kode,
  adaGalat = false,
}: {
  kode?: string;
  adaGalat?: boolean;
}) {
  const [sibuk, setSibuk] = useState<"email" | "google" | null>(null);
  const [email, setEmail] = useState("");
  const [galat, setGalat] = useState<string | null>(null);
  const [terkirim, setTerkirim] = useState<string | null>(null);
  const [tombolSiap, setTombolSiap] = useState(false);
  const isianEmail = useRef<HTMLInputElement>(null);
  const wadahGoogle = useRef<HTMLDivElement>(null);
  /** Nonce mentah; hash-nya yang dikirim ke Google. */
  const nonceRef = useRef<string | null>(null);
  const siapRef = useRef(false);

  // Satu nonce per kunjungan halaman. Nonce baru dipakai untuk klik berikutnya
  // hanya bila halaman dimuat ulang — sama seperti perilaku GIS yang baku.
  if (!nonceRef.current) nonceRef.current = buatNonce();

  // Skrip GIS dimuat lewat next/script. `initialize` hanya boleh dipanggil
  // setelah objek `window.google` ada, jadi titik masuknya ada dua: `onLoad`
  // untuk kunjungan pertama, dan efek di bawah untuk navigasi klien kembali ke
  // halaman ini, saat skripnya sudah terpasang dan `onLoad` tidak berbunyi lagi.
  useEffect(() => {
    if (window.google?.accounts?.id) void siapkan();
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
      setGalat("Masuk dengan Google butuh halaman ber-HTTPS. Pakai tautan email.");
      return;
    }

    gsi.initialize({
      client_id: GOOGLE_CLIENT_ID,
      nonce: hash,
      callback: (respon) => void terimaKredential(respon),
    });

    // Tombol dirender setelah initialize: Google yang menggambar antarmuka
    // resmi, jadi tidak ada layar "continue to <host>" yang kita bikin sendiri.
    // `prompt()` sengaja tidak dipanggil — jendela pemilihan akun hanya boleh
    // terbuka atas satu klik eksplisit.
    gsi.renderButton(wadah, {
      type: "standard",
      theme: "filled_black",
      size: "large",
      shape: "pill",
      text: "continue_with",
      logo_alignment: "left",
      locale: "id",
      width: Math.min(400, wadah.clientWidth || 320),
    });
    setTombolSiap(true);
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
    setSibuk("google");
    setGalat(null);
    setTerkirim(null);

    const sb = supabaseBrowser();
    if (!sb) {
      setGalat("Klien Supabase tidak bisa dibuat.");
      setSibuk(null);
      return;
    }

    const { error } = await sb.auth.signInWithIdToken({
      provider: "google",
      token,
      nonce: nonceRef.current ?? undefined,
    });
    if (error) {
      setGalat(terjemahkanGalat(error));
      setSibuk(null);
      return;
    }

    if (kode) {
      const { status } = await tukarKode(kode);
      if (status === 404) {
        setGalat(
          "Anda sudah masuk, tapi kode di aplikasi desktop tidak dikenali. Tutup jendela masuk di aplikasi, lalu minta kode baru.",
        );
        setSibuk(null);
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

  /**
   * Aplikasi desktop mengirim kode pairing di `?kode=`. Cookie ini dibaca
   * `/auth/callback` setelah sesi terbentuk, lalu dipasangkan ke profil. Tanpa
   * kode, tidak ada cookie yang ditulis.
   */
  function tulisPair() {
    if (!kode) return;
    document.cookie = `naovert_pair=${encodeURIComponent(kode)}; path=/; max-age=600; samesite=lax`;
  }

  async function kirimTautan(e: React.FormEvent) {
    e.preventDefault();
    const alamat = email.trim();
    if (!alamat) {
      setGalat("Isi alamat email lebih dulu.");
      return;
    }
    setSibuk("email");
    setGalat(null);
    setTerkirim(null);

    const sb = supabaseBrowser();
    if (!sb) {
      setGalat("Klien Supabase tidak bisa dibuat.");
      setSibuk(null);
      return;
    }

    tulisPair();

    const { error } = await sb.auth.signInWithOtp({
      email: alamat,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });

    if (error) {
      const terlaluSering =
        error.status === 429 || /rate limit|too many/i.test(error.message);
      setGalat(
        terlaluSering
          ? "Terlalu banyak percobaan. Tunggu beberapa menit."
          : `Tautan gagal dikirim: ${error.message}`,
      );
      setSibuk(null);
      return;
    }

    setTerkirim(alamat);
    setSibuk(null);
  }

  if (!supabaseSiap) {
    return (
      <div className="rounded-2xl border border-tembaga/30 bg-sorot px-5 py-4 text-[13px] leading-relaxed text-tinta-2">
        <b className="text-tinta">Supabase belum dikonfigurasi.</b> Isi{" "}
        <code className="rounded bg-panel-3 px-1.5 py-0.5 text-[12px]">
          NEXT_PUBLIC_SUPABASE_URL
        </code>{" "}
        dan{" "}
        <code className="rounded bg-panel-3 px-1.5 py-0.5 text-[12px]">
          NEXT_PUBLIC_SUPABASE_ANON_KEY
        </code>{" "}
        di <code className="rounded bg-panel-3 px-1.5 py-0.5 text-[12px]">.env.local</code>,
        lalu jalankan ulang server.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {GOOGLE_AKTIF ? (
        <div className="space-y-4">
          <Script src={ALAMAT_GSI} strategy="afterInteractive" />
          <div
            ref={wadahGoogle}
            role="group"
            aria-label="Masuk dengan akun Google"
            className="flex min-h-[44px] w-full items-center justify-center"
          >
            {!tombolSiap ? (
              <span className="text-[12px] text-tinta-3">Menyiapkan tombol Google…</span>
            ) : null}
          </div>
          <p className="flex items-center gap-3 text-[11.5px] uppercase tracking-[0.12em] text-tinta-3">
            <span className="h-px flex-1 bg-garis" aria-hidden="true" />
            atau
            <span className="h-px flex-1 bg-garis" aria-hidden="true" />
          </p>
        </div>
      ) : null}

      <form onSubmit={kirimTautan} className="space-y-3">
        <label
          htmlFor="email-masuk"
          className="block text-[12px] font-semibold text-tinta-2"
        >
          Alamat email
        </label>
        <input
          id="email-masuk"
          ref={isianEmail}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@contoh.com"
          className="h-12 w-full rounded-xl border border-garis bg-timbul px-4 text-[14px] text-tinta placeholder:text-tinta-3 focus:border-tembaga"
        />
        <button
          type="submit"
          className="tombol w-full"
          disabled={sibuk !== null}
        >
          {sibuk === "email" ? "Mengirim…" : "Kirim tautan masuk"}
        </button>
        <p className="text-[12px] leading-relaxed text-tinta-3">
          Kami kirim tautan sekali pakai. Tidak ada kata sandi.
        </p>
      </form>

      {adaGalat ? (
        <button
          type="button"
          className="tombol tombol-garis w-full"
          onClick={() => isianEmail.current?.focus()}
        >
          Kirim tautan baru
        </button>
      ) : null}

      {terkirim ? (
        <p role="status" className="text-[13px] leading-relaxed text-tinta-2">
          Tautan masuk sudah dikirim ke {terkirim}. Periksa kotak masuk dan folder
          spam. Tautan berlaku {MENIT_BERLAKU} menit dan hanya bisa dipakai sekali.
        </p>
      ) : null}

      {galat ? (
        <div
          role="alert"
          className="border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[12.5px] leading-relaxed text-tinta-2"
        >
          {galat}{" "}
          <a
            href="/account"
            className="text-tembaga underline underline-offset-4 hover:text-tinta"
          >
            Buka akun
          </a>
          .
        </div>
      ) : null}
    </div>
  );
}
