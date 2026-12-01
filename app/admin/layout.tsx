import type { Metadata } from "next";
import Link from "next/link";
import { Tanda } from "@/components/ikon";
import NavPanel from "@/components/nav-panel";
import { penjagaAdmin } from "@/lib/admin/penjaga";

export const metadata: Metadata = {
  title: "Panel admin",
  robots: { index: false, follow: false },
};

/**
 * Cangkang panel admin.
 *
 * Sengaja tidak memakai Header/Footer situs. Halaman pemasaran dan panel kerja
 * punya tugas yang berbeda, jadi bentuknya juga berbeda: navigasi utama situs
 * (Fitur, Harga, Unduh ...) tidak berguna di dalam panel, dan "Panel admin"
 * tidak boleh muncul di situs publik.
 *
 * Cangkang ini juga pagar. `penjagaAdmin()` dijalankan sekali di sini, jadi
 * setiap rute baru di bawah `/admin` ikut terjaga tanpa penulisnya harus
 * mengingatnya. Mutasi tetap memeriksa ulang di `/api/admin/aksi`.
 */
export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const { email, konfigurasi } = await penjagaAdmin();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-garis bg-panel/95 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-garis-2 text-tinta">
              <Tanda ukuran={19} />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-tinta-2">
                Panel admin
              </p>
              <p className="truncate text-[14px] font-semibold tracking-[-0.01em] text-tinta">
                NaoVert
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {konfigurasi ? (
              <span
                className="max-w-[220px] truncate text-[12px] text-tinta-2"
                title={email}
              >
                {email}
              </span>
            ) : (
              <span className="text-[12px] text-tembaga">Supabase belum diisi</span>
            )}
            <Link
              href="/account"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-garis px-3 text-[12.5px] text-tinta-2 transition-colors hover:bg-timbul hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tembaga"
            >
              Akun saya
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-garis px-3 text-[12.5px] text-tinta-2 transition-colors hover:bg-timbul hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tembaga"
            >
              Ke situs
            </Link>
            <Link
              href="/logout"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-garis-2 px-3 text-[12.5px] font-medium text-tinta transition-colors hover:bg-timbul focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tembaga"
            >
              Keluar
            </Link>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1200px] px-4 pb-2 sm:px-6">
          <NavPanel />
        </div>
      </header>

      <main id="utama" className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 md:py-10">
        {children}
      </main>
    </div>
  );
}
