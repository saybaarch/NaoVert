import type { MetadataRoute } from "next";
import { situs } from "@/lib/data";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Halaman yang hanya berisi data milik satu orang, atau yang tidak
        // berguna bagi pencarian: `/login` selalu kosong untuk crawler karena
        // tautan masuknya butuh interaksi, `/account` dan `/checkout` di balik
        // sesi, `/admin` tidak mengumumkan dirinya sendiri (menonjol di robots
        // justru mengundang), dan `/api/` bukan halaman.
        disallow: ["/gobiz", "/admin", "/login", "/account", "/checkout", "/api/"],
      },
    ],
    sitemap: `${situs.url}/sitemap.xml`,
    host: situs.url,
  };
}
