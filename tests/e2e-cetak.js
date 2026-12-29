'use strict';
/* Cetak kwitansi dan formulir tamu (F4, A4, A5) dan laporan: hasil cetak = 1 halaman berisi, tanpa halaman kosong di depan.
   window.print diganti: saat dipanggil, halaman dicetak ke PDF (sama seperti dialog cetak Chrome) lalu halamannya dihitung. */
const assert = require('assert'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8112), URL_ = 'http://localhost:8112/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'rina.admin', nama: 'Rina', role: 'admin' }, sa)); ok(api('aktivasi', { username: 'rina.admin', kode: r.kode, kunci: kunci('Kerang8Pantai', 'rina.admin') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 350000, lokasi: 'toko' }], motor: [] }, sa));
  const kamar = ok(api('hsAtur', {}, sa)).kamar[0].id, hari = m.ctx.hariIni_();
  const g = ok(api('hsSimpan', { kamar, tamu: 'Masruroh', asal: 'Jerman', checkin: hari, checkout: m.ctx.geserHari_(hari, 1), langsungMasuk: true, bayar: { jumlah: 350000, metode: 'tf' } }, sa)).grup;

  const br = await chromium.launch(), galat = [];
  let n = 0;
  const c = await br.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage();
  p.on('pageerror', (e) => galat.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); });
  p.setDefaultTimeout(15000);
  // window.print -> antre; tes mencetak ke PDF dengan ukuran kertas dari CSS (@page), seperti dialog cetak Chrome
  await p.exposeFunction('__dicetak', () => {}); await p.addInitScript(() => { window.__cetak = 0; window.print = () => { window.__cetak++; }; });
  await p.goto(URL_);
  await p.fill('[name=username]', 'rina.admin'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.locator('.beranda').waitFor();
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await br.close(); tutup(); process.exit(1); } };
  const halamanPdf = async (nama) => {
    await p.emulateMedia({ media: 'print' });
    const f = path.join(OUT, nama + '.pdf'); await p.pdf({ path: f, preferCSSPageSize: true, printBackground: true }); await p.emulateMedia({ media: 'screen' });
    const info = execFileSync('pdfinfo', [f]).toString(), hal = Number(/Pages:\s+(\d+)/.exec(info)[1]), ukuran = /Page size:\s+([^\n]+)/.exec(info)[1];
    const teks = execFileSync('pdftotext', ['-layout', f, '-']).toString().split('\f').map((x) => x.trim());
    return { hal, ukuran, teks };
  };
  const tutupSemua = () => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const bukaDetail = async () => { await tutupSemua(); await p.evaluate((x) => A.detailTamu(x), g); await p.locator('dialog[open] .hasil-kas').first().waitFor(); };
  const UKURAN = { F4: '215mm 330mm', A4: '210mm 297mm', A5: '148mm 210mm' };
  // Saat mencetak: satu aturan @page tanpa nama dengan ukuran kertas yang dipilih, dan tidak ada elemen dengan halaman bernama
  const keadaanCetak = () => p.evaluate(() => {
    const atur = [].concat(...[...document.styleSheets].map((s) => { try { return [...s.cssRules]; } catch (e) { return []; } }))
      .filter((r) => r.type === CSSRule.PAGE_RULE).map((r) => ({ pilih: r.selectorText, size: r.style.getPropertyValue('size') }));
    const bernama = [...document.querySelectorAll('*')].filter((e) => { const v = getComputedStyle(e).getPropertyValue('page'); return v && v !== 'auto'; }).length;
    return { atur, bernama };
  });
  const cetak = async (tombol, kertas) => {
    await bukaDetail();
    await p.locator('dialog').last().locator('button:text-is("' + tombol + '")').click();
    const d = p.locator('dialog').last(); await d.locator('.segmen label:has-text("' + kertas + '")').click(); await d.locator('button:text-is("Cetak")').click();
    await p.waitForFunction(() => window.__cetak > 0 && document.body.classList.contains('mencetak')); await p.evaluate(() => { window.__cetak = 0; });
  };
  const selesai = () => p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  for (const [tombol, nama] of [['Cetak kwitansi', 'kwitansi'], ['Cetak formulir tamu', 'formulir']]) {
    for (const kertas of ['F4', 'A4', 'A5']) {
      await cek(nama + ' ' + kertas + ': 1 halaman berisi, tanpa halaman kosong di depan', async () => {
        await cetak(tombol, kertas);
        const k = await keadaanCetak();
        assert.strictEqual(k.bernama, 0, 'masih ada halaman bernama');
        assert.deepStrictEqual(k.atur, [{ pilih: '', size: UKURAN[kertas] }], JSON.stringify(k.atur));
        const x = await halamanPdf('cetak-' + nama + '-' + kertas.toLowerCase()); await selesai();
        assert.deepStrictEqual((await keadaanCetak()).atur, [], 'aturan ukuran kertas dilepas setelah mencetak');
        assert.ok(x.teks[0].length > 0, 'halaman pertama KOSONG (' + x.hal + ' halaman)');
        assert.strictEqual(x.hal, 1, x.hal + ' halaman; ukuran ' + x.ukuran);
        assert.match(x.teks[0], nama === 'kwitansi' ? /RECEIPT[\s\S]*Masruroh/ : /Masruroh/);
      });
    }
  }
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian cetak lulus');
})().catch((e) => { console.error(e); process.exit(1); });
