import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Penukar kode masuk.
 *
 * Dua bentuk datang ke sini:
 * - `?code=`         OAuth Google, atau tautan email saat PKCE aktif.
 * - `?token_hash=&type=` tautan email (magic link / OTP) tanpa PKCE.
 *
 * Keduanya ditukar di server, bukan di browser.
 *
 * Aplikasi desktop menitipkan kode pairing lewat cookie `naovert_pair` sebelum
 * masuk. Setelah sesi terbentuk, kode itu dipasangkan ke profil di tabel
 * `pairing` (berlaku 10 menit), lalu cookienya dihapus. Aplikasi menukar kode
 * itu menjadi token perangkat lewat `/api/pair`.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const galat = url.searchParams.get("error_description") || url.searchParams.get("error");

  if (galat) {
    return NextResponse.redirect(
      new URL(`/login?galat=${encodeURIComponent(galat)}`, url.origin),
    );
  }
  if (!code && !(token_hash && type)) {
    return NextResponse.redirect(new URL("/login?galat=kode-kosong", url.origin));
  }

  const sb = await supabaseServer({ tulisCookie: true });
  if (!sb) {
    return NextResponse.redirect(new URL("/login?galat=supabase-belum-diisi", url.origin));
  }

  const { error } = token_hash && type
    ? await sb.auth.verifyOtp({ token_hash, type: type as EmailOtpType })
    : await sb.auth.exchangeCodeForSession(code as string);

  if (error) {
    return NextResponse.redirect(
      new URL(`/login?galat=${encodeURIComponent(error.message)}`, url.origin),
    );
  }

  // Kode pairing dari aplikasi desktop. Tidak ada cookie berarti login biasa
  // dari peramban: alurnya tetap sama seperti sebelumnya.
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  const kodePair = (jar.get("naovert_pair")?.value || "").trim();
  const adaPair = kodePair.length >= 4 && kodePair.length <= 32;

  if (adaPair) {
    const admin = await supabaseAdmin();
    const {
      data: { user },
    } = await sb.auth.getUser();

    // Gagal memasangkan bukan alasan menggagalkan login: pengguna tetap masuk di
    // peramban, hanya aplikasi yang harus mencoba lagi.
    if (admin && user) {
      await admin.from("pairing").upsert(
        {
          kode: kodePair,
          profile_id: user.id,
          dibuat: new Date().toISOString(),
          kedaluwarsa: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        },
        { onConflict: "kode" },
      );
    }
  }

  const tujuan = new URL(adaPair ? "/account?terhubung=1" : "/account", url.origin);
  const res = NextResponse.redirect(tujuan);
  if (adaPair) res.cookies.delete("naovert_pair");
  return res;
}
