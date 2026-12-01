/**
 * Ukur halaman pada lebar ponsel sempit (320px).
 *
 * Yang diukur apa yang benar-benar terjadi di peramban, bukan niat di kelas
 * Tailwind: apakah dokumen bisa digeser ke samping, apakah semua target klik
 * cukup besar, dan apakah tombol/tautan memperlihatkan cincin fokus saat
 * ditabulasi dari papan tik.
 *
 *   AKAR=http://127.0.0.1:3213 HALAMAN=/login,/ node alat/uji/ukur-320.js
 */
const puppeteer = require('puppeteer-core');

const AKAR = process.env.AKAR || 'http://127.0.0.1:3213';
const HALAMAN = (process.env.HALAMAN || '/login,/').split(',').filter(Boolean);
const LEBAR = Number(process.env.LEBAR || 320);
const BATAS_KLIK = 32;

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu'],
  });

  let masalah = 0;

  for (const h of HALAMAN) {
    const p = await b.newPage();
    await p.setViewport({ width: LEBAR, height: 640, deviceScaleFactor: 1 });
    await p.goto(AKAR + h, { waitUntil: 'networkidle2', timeout: 60000 });

    const hasil = await p.evaluate((batas) => {
      const dok = document.documentElement;
      const geser = dok.scrollWidth - window.innerWidth;

      const interaksi = [...document.querySelectorAll(
        'a[href], button, input, select, textarea, [role="button"]',
      )].filter((e) => e.getClientRects().length > 0);

      const kecil = [];
      for (const e of interaksi) {
        const r = e.getBoundingClientRect();
        if (r.height < batas || r.width < 24) {
          kecil.push({
            tag: e.tagName.toLowerCase(),
            teks: (e.getAttribute('aria-label') || e.textContent || e.type || '').trim().slice(0, 30),
            tinggi: Math.round(r.height),
            lebar: Math.round(r.width),
          });
        }
      }

      // Setiap tabel harus berada di dalam pembungkus yang boleh digeser,
      // kalau tidak ia merentangkan dokumen dan seluruh halaman ikut bergeser.
      const tabel = [...document.querySelectorAll('table')].map((t) => ({
        lebarTabel: Math.round(t.getBoundingClientRect().width),
        overflow: t.parentElement ? getComputedStyle(t.parentElement).overflowX : '-',
      }));

      return {
        geser,
        jumlahInteraksi: interaksi.length,
        kecil,
        tabel,
        punyaFokus: [...dok.querySelectorAll('[id],[class]')].some((e) =>
          (e.getAttribute('class') || '').includes('focus-visible'),
        ),
      };
    }, BATAS_KLIK);

    // Cincin fokus: tabulasi sungguhan, lalu baca gaya outline elemen aktif.
    const fokus = [];
    for (let i = 0; i < Math.min(6, hasil.jumlahInteraksi); i++) {
      await p.keyboard.press('Tab');
      const f = await p.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        const g = getComputedStyle(e);
        const cincin =
          (g.outlineStyle !== 'none' && Number.parseFloat(g.outlineWidth) > 0) ||
          (g.boxShadow && g.boxShadow !== 'none');
        return {
          tag: e.tagName.toLowerCase(),
          teks: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24),
          outline: `${g.outlineWidth} ${g.outlineStyle} ${g.outlineColor}`,
          cincin: Boolean(cincin),
        };
      });
      if (f) fokus.push(f);
    }

    const tanpaCincin = fokus.filter((f) => !f.cincin);
    console.log(`\n── ${h} (${LEBAR}px) ──`);
    console.log(`  geser horizontal : ${hasil.geser}px ${hasil.geser > 0 ? '← MASALAH' : 'OK'}`);
    console.log(`  target klik      : ${hasil.jumlahInteraksi} elemen, ${hasil.kecil.length} di bawah ${BATAS_KLIK}px tinggi`);
    for (const k of hasil.kecil.slice(0, 8)) {
      console.log(`    kecil: <${k.tag}> "${k.teks}" ${k.lebar}x${k.tinggi}`);
    }
    console.log(`  tabel            : ${hasil.tabel.length} tabel → ${hasil.tabel.map((t) => `${t.lebarTabel}px overflow-x:${t.overflow}`).join(', ') || 'tidak ada'}`);
    console.log(`  cincin fokus     : ${fokus.length} elemen ditabulasi, ${tanpaCincin.length} tanpa cincin`);
    for (const f of tanpaCincin.slice(0, 5)) {
      console.log(`    tanpa cincin: <${f.tag}> "${f.teks}" outline=${f.outline}`);
    }

    masalah += (hasil.geser > 0 ? 1 : 0) + hasil.kecil.length + tanpaCincin.length;
    await p.close();
  }

  await b.close();
  console.log(`\nRINGKASAN MASALAH=${masalah}`);
  process.exit(masalah ? 1 : 0);
})();
