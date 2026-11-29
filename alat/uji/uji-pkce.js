/**
 * Bukti PKCE: cookie `code_verifier` benar-benar ditulis klien browser dan
 * benar-benar terbaca route callback di server.
 *
 *   1. Buka /masuk, klik "Masuk dengan Google", baca cookie lewat CDP
 *      (`document.cookie` tidak bisa dipakai setelah navigasi dibatalkan).
 *   2. Bawa cookie yang sama ke /auth/callback?code=<palsu>.
 *      - Verifier tidak terbaca  -> "PKCE code verifier not found" (gagal)
 *      - Verifier terbaca        -> Supabase menolak kode palsunya
 *                                   ("invalid flow state") (lulus)
 *
 *   node alat/uji/uji-pkce.js [http://localhost:3121]
 */
const puppeteer = require("puppeteer-core");

const DASAR = process.argv[2] || "http://localhost:3121";
const CHROME =
  process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";

function gagal(pesan) {
  console.error("GAGAL:", pesan);
  process.exit(1);
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox"],
  });

  try {
    const page = await browser.newPage();
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable");

    // Hentikan tepat sebelum ke Google; verifier sudah ditulis di titik ini.
    await page.setRequestInterception(true);
    page.on("request", (r) =>
      /supabase\.co\/auth\/v1\/authorize|accounts\.google\.com/.test(r.url())
        ? r.abort()
        : r.continue(),
    );

    await page.goto(`${DASAR}/masuk`, { waitUntil: "domcontentloaded", timeout: 20000 });
    // Tunggu hidrasi: tombol dirender server, tapi handler-nya baru menempel
    // setelah React mengambil alih.
    await page.waitForFunction(
      () => [...document.querySelectorAll("button")].some((n) => /Masuk dengan Google/.test(n.textContent)),
      { timeout: 15000 },
    );
    await new Promise((r) => setTimeout(r, 2500));
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((n) =>
        /Masuk dengan Google/.test(n.textContent),
      );
      if (!b) throw new Error("tombol Google tidak ada (NEXT_PUBLIC_GOOGLE_AKTIF?)");
      b.click();
    });
    await new Promise((r) => setTimeout(r, 4000));

    const { cookies } = await cdp.send("Storage.getCookies");
    const verifier = cookies.filter((c) => /code-verifier/.test(c.name));

    if (verifier.length === 0) {
      const ada = cookies.map((c) => `${c.name} @ ${c.domain}`).join("\n  ") || "(kosong)";
      gagal(`cookie verifier tidak muncul. Cookie yang ada:\n  ${ada}`);
    }

    console.log("TAHAP 1 — cookie verifier ditulis browser:");
    for (const c of verifier) {
      console.log(`  nama=${c.name}`);
      console.log(`  domain=${c.domain} path=${c.path} secure=${c.secure} sameSite=${c.sameSite}`);
      console.log(`  httpOnly=${c.httpOnly} nilai=${c.value.slice(0, 16)}… (${c.value.length} char)`);
    }

    // Tanpa `sb_flow_id` di URL, auth-js memakai kunci tetap
    // `<storageKey>-code-verifier` — persis jalur callback produksi.
    // Hati-hati: `-flows-code-verifier` (indeks) juga berakhiran sama.
    const tetap = cookies.find(
      (c) => c.name === "sb-auth-code-verifier" || /^[^-]+-[^-]+-code-verifier$/.test(c.name),
    );
    if (!tetap) gagal("kunci verifier tetap (`<storageKey>-code-verifier`) tidak ada.");

    const kue = `${tetap.name}=${tetap.value}`;
    const res = await fetch(`${DASAR}/auth/callback?code=palsu123`, {
      headers: { cookie: kue },
      redirect: "manual",
    });
    const lokasi = decodeURIComponent(res.headers.get("location") || "");
    console.log(`\nTAHAP 2 — callback dengan kode palsu: HTTP ${res.status}`);
    console.log(`  location=${lokasi}`);

    if (/pkce code verifier not found/i.test(lokasi)) {
      gagal("verifier tetap tidak terbaca server (masih 'PKCE code verifier not found').");
    }
    if (!/invalid flow state|invalid request/i.test(lokasi)) {
      gagal("galat tidak sesuai dugaan; verifier mungkin terkirim tapi ditolak cara lain.");
    }
    console.log(
      "\nLULUS: verifier ditulis browser dan terbaca server. " +
        "Kode palsu ditolak Supabase ('invalid flow state'), bukan lagi verifier-nya.",
    );
  } finally {
    await browser.close();
  }
})();
