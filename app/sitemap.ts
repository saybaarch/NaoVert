import type { MetadataRoute } from "next";
import { situs } from "@/lib/data";

export default function sitemap(): MetadataRoute.Sitemap {
  const sekarang = new Date();
  const halaman = [
    "",
    "/features",
    "/formats",
    "/pricing",
    "/pricing/bulanan",
    "/pricing/tahunan",
    "/checkout",
    "/download",
    "/guide",
    "/about",
    "/privacy",
  ];

  return halaman.map((h) => ({
    url: `${situs.url}${h}`,
    lastModified: sekarang,
    changeFrequency: h === "" ? "monthly" : "yearly",
    priority: h === "" ? 1 : h.startsWith("/pricing") ? 0.8 : 0.7,
  }));
}
