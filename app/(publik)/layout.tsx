import Footer from "@/components/footer";
import Header from "@/components/header";

/**
 * Cangkang halaman pemasaran.
 *
 * Header dan Footer dulu dipasang di `app/layout.tsx`. Mereka dipindah ke sini
 * supaya `/admin` punya cangkangnya sendiri: panel kerja tidak boleh memakai
 * navigasi yang sama dengan halaman harga, dan selama chrome situs hidup di root
 * layout, halaman admin tidak bisa melepasnya.
 *
 * `#utama` tetap ada di sini karena tautan "Lompat ke isi utama" di root layout
 * menunjuk ke id itu.
 */
export default function LayoutSitus({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="utama">{children}</main>
      <Footer />
    </>
  );
}
