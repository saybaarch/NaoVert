/**
 * Satu set opsi cookie untuk klien browser dan klien server.
 *
 * PKCE menaruh `code_verifier` di cookie ini. Kalau kedua sisi tidak memakai
 * nama dan atribut yang persis sama, verifier ditulis di satu tempat dan dicari
 * di tempat lain, lalu callback gagal dengan "PKCE code verifier not found".
 *
 * `name` menjadi `storageKey` auth-js, jadi semua cookie sesi ikut berawalan
 * ini: `<name>`, `<name>-code-verifier`, `<name>-flow-<id>-code-verifier`.
 * Mengubahnya membuat semua sesi lama tidak terbaca.
 */
export const OPSI_COOKIE = {
  name: "sb-auth",
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 400,
};
