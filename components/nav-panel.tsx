"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Sub-navigasi panel admin.
 *
 * Aktif ditebak dari `usePathname`, bukan dari parameter yang dikirim layout:
 * dua halaman bisa berada di bawah segmen yang sama, dan hanya URL yang tahu
 * halaman mana yang sedang tampil.
 *
 * Batas klik minimal 44px tinggi (`py-2.5` + teks 13px) karena panel ini
 * dipakai di laptop dengan trackpad dan kadang di layar sentuh.
 */
const TAB: { href: string; label: string }[] = [
  { href: "/admin", label: "Ringkasan" },
  { href: "/admin/accounts", label: "Akun" },
  { href: "/admin/devices", label: "Perangkat" },
  { href: "/admin/orders", label: "Pesanan" },
  { href: "/admin/quota", label: "Kuota" },
];

export default function NavPanel() {
  const path = usePathname();

  return (
    <nav aria-label="Bagian panel admin" className="mt-5 -mx-1 overflow-x-auto">
      <ul className="flex min-w-max items-center gap-1 px-1">
        {TAB.map((t) => {
          const aktif = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-[44px] items-center rounded-lg border px-3.5 text-[13px] font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tembaga",
                  aktif
                    ? "border-tembaga/45 bg-sorot text-tembaga-teks"
                    : "border-transparent text-tinta-2 hover:bg-timbul hover:text-tinta",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
