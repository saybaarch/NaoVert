"use client";

import { useRef, useState } from "react";
import { supabaseBrowser, supabaseSiap } from "@/lib/supabase/browser";

/**
 * Jalur masuk.
 *
 * Email adalah jalur utama: Supabase mengirim tautan sekali pakai lewat
 * provider email yang selalu aktif. Google hanya dirender bila operator sudah
 * mengisi kredensialnya di Supabase dan menyalakan `NEXT_PUBLIC_GOOGLE_AKTIF=1`,
 * jadi tidak ada tombol yang pasti gagal.
 *
 * Google ditaruh di atas form email: satu klik dibanding menunggu surel.
 */
const GOOGLE_AKTIF = process.env.NEXT_PUBLIC_GOOGLE_AKTIF === "1";

/**
 * Masa berlaku tautan. Supabase memakai 3600 detik sebagai bawaan, dan proyek
 * ini tidak punya supabase/config.toml untuk menimpanya. Kalau nilainya diubah
 * di dashboard Supabase, ubah angka ini juga.
 */
const MENIT_BERLAKU = 60;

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
  const isianEmail = useRef<HTMLInputElement>(null);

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

  async function masukGoogle() {
    setSibuk("google");
    setGalat(null);
    setTerkirim(null);

    const sb = supabaseBrowser();
    if (!sb) {
      setGalat("Klien Supabase tidak bisa dibuat.");
      setSibuk(null);
      return;
    }

    tulisPair();

    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setGalat(`Gagal membuka Google: ${error.message}`);
      setSibuk(null);
    }
    // Kalau berhasil, browser sudah dialihkan ke Google.
  }

  return (
    <div className="space-y-6">
      {GOOGLE_AKTIF ? (
        <div className="space-y-4">
          <button
            type="button"
            className="tombol tombol-garis w-full"
            onClick={masukGoogle}
            disabled={sibuk !== null}
          >
            {sibuk === "google" ? "Membuka Google…" : "Masuk dengan Google"}
          </button>
          <p className="flex items-center gap-3 text-[11.5px] uppercase tracking-[0.12em] text-tinta-3">
            <span className="h-px flex-1 bg-garis" aria-hidden="true" />
            atau
            <span className="h-px flex-1 bg-garis" aria-hidden="true" />
          </p>
        </div>
      ) : (
        <p className="text-[12px] leading-relaxed text-tinta-3">
          Masuk dengan Google belum tersedia.
        </p>
      )}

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
          className="h-12 w-full rounded-xl border border-garis bg-timbul px-4 text-[14px] text-tinta placeholder:text-tinta-3 focus:border-tembaga focus:outline-none"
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
        <p role="alert" className="text-[12.5px] leading-relaxed text-tembaga">
          {galat}
        </p>
      ) : null}
    </div>
  );
}
