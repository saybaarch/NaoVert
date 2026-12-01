/**
 * Pemberitahuan bahwa server belum punya kredensial.
 *
 * Dulu pesan ini ada di dalam `app/admin/page.tsx`. Setelah panel dipecah
 * menjadi beberapa halaman, pesan yang sama tidak boleh disalin lima kali:
 * kalau suatu hari nama variabelnya berubah, salinan yang tertinggal justru
 * menyesatkan orang yang sedang men-debug.
 */
export default function BelumKonfigurasi() {
  return (
    <div className="border-l-2 border-tembaga bg-sorot/60 px-4 py-3 text-[13px] leading-relaxed text-tinta-2">
      <b className="text-tinta">Panel admin belum dikonfigurasi.</b> Isi{" "}
      <code className="font-mono text-[12px] text-tinta">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
      <code className="font-mono text-[12px] text-tinta">SUPABASE_SERVICE_ROLE_KEY</code>, dan{" "}
      <code className="font-mono text-[12px] text-tinta">ADMIN_EMAILS</code> di{" "}
      <code className="font-mono text-[12px] text-tinta">.env.local</code>.
    </div>
  );
}
