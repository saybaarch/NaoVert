/**
 * Satu definisi "siapa admin".
 *
 * Dipakai halaman admin, route aksi, dan dua tempat yang menampilkan tautan
 * admin (footer, halaman akun). Kalau daftarnya dihitung di tiga tempat, cepat
 * atau lambat ketiganya berbeda pendapat.
 */
export function apakahAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const diizinkan = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return diizinkan.includes(email.trim().toLowerCase());
}
