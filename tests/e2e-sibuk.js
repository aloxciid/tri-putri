'use strict';
/* Garis memuat tipis + penahan ketukan: server diperlambat, tombol diketuk dua kali cepat -> hanya satu permintaan.
   Pemeriksaan lonceng di latar tidak menahan ketukan. Foto: tests/out/sibuk-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8116), URL_ = 'http://localhost:8116/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'dewi.hs', nama: 'Dewi', role: 'staffhomestay', lokasi: 'toko' }, sa)); ok(api('aktivasi', { username: 'dewi.hs', kode: r.kode, kunci: kunci('Kerang8Pantai', 'dewi.hs') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: '102', harga: 300000, lokasi: 'toko' }, { nama: '103', harga: 300000, lokasi: 'toko' }], motor: [] }, sa));
  const kamar = ok(api('hsAtur', {}, sa)).kamar, hari = m.ctx.hariIni_();
  const g = ok(api('hsSimpan', { kamar: kamar[0].id, tamu: 'Anna', checkin: hari, checkout: m.ctx.geserHari_(hari, 3), langsungMasuk: true }, sa)).grup;

  const br = await chromium.launch(), galat = [], kirim = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(15000); await p.goto(URL_);
  await p.fill('[name=username]', 'dewi.hs'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  // Server diperlambat 900 ms supaya ketukan kedua terjadi saat permintaan pertama masih berjalan
  await p.route('**/api', async (route) => { const isi = route.request().postDataJSON() || {}; kirim.push({ aksi: isi.aksi, data: isi.data }); await new Promise((s) => setTimeout(s, 900)); route.continue(); });
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: path.join(OUT, 'sibuk-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const lapis = p.locator('.muat-buka');

  await cek('pindah kamar: tombol kamar diketuk dua kali cepat -> garis memuat tampil dan hanya SATU permintaan pindah', async () => {
    await p.evaluate((x) => A.detailTamu(x), g); await p.locator('dialog[open] .hasil-kas').first().waitFor();
    await p.locator('dialog').last().locator('button:text-is("Pindah kamar")').click();
    const d = p.locator('dialog').last();
    await d.locator('.pilih-kamar button').first().waitFor();
    await d.getByPlaceholder(/AC rusak/).fill('AC rusak');
    kirim.length = 0;
    const tombol = d.locator('.pilih-kamar button').first();
    await tombol.click({ noWaitAfter: true });
    await lapis.waitFor({ state: 'visible' });
    await p.screenshot({ path: path.join(OUT, 'sibuk-garis.png') });
    await tombol.click({ force: true, noWaitAfter: true, timeout: 1000 }).catch(() => {}); // ketukan kedua (tertahan lapisan)
    await p.mouse.click(195, 500).catch(() => {});
    await p.waitForSelector('text=Pindah ke kamar', { timeout: 15000 });
    await lapis.waitFor({ state: 'hidden' });
    const pindah = kirim.filter((x) => x.aksi === 'hsPindah' && !x.data.cek);
    assert.strictEqual(pindah.length, 1, pindah.length + ' permintaan pindah');
    // Pindah di hari check-in: kamarnya saja yang diganti (tidak dipecah). Tepat satu baris, sudah di kamar lain.
    const seg = m.ctx.bacaTabel_('Hs_Reservasi').filter((x) => x.grup === g && x.status !== 'batal');
    assert.strictEqual(seg.length, 1); assert.notStrictEqual(seg[0].kamar, kamar[0].id, 'sudah pindah kamar');
    assert.strictEqual(m.ctx.bacaTabel_('Log').filter((l) => l.aksi === 'HS_PINDAH').length, 1, 'tercatat satu kali pindah');
  });
  await cek('pemeriksaan lonceng di latar (bukan ketukan) tidak menampilkan garis dan tidak menahan ketukan', async () => {
    await p.waitForTimeout(1700); // lewat jendela ketukan terakhir
    const sebelum = kirim.length;
    const janji = p.evaluate(() => A.cekNotif());
    await p.waitForTimeout(300);
    assert.ok(kirim.slice(sebelum).some((x) => x.aksi === 'notif'));
    assert.ok(!(await lapis.isVisible()), 'garis memuat tidak tampil untuk pemeriksaan latar');
    await janji;
  });
  await cek('internet gagal: garis dan penahan ketukan tidak tertinggal', async () => {
    // (Alur yang meminta password diuji di e2e-bukaulang.js: password diketik saat buka ulang tutup kasir.)
    await p.unroute('**/api'); await p.route('**/api', (route) => route.abort());
    await bukaHalaman(p, 'Daftar Tamu').catch(() => {});
    await p.waitForTimeout(500);
    assert.ok(!(await lapis.isVisible()), 'setelah galat jaringan, lapisan tidak tertinggal');
    await p.unroute('**/api');
  });
  assert.deepStrictEqual(galat.filter((x) => !/Tidak bisa terhubung|Failed to fetch|ERR_FAILED/.test(x)), []);
  await br.close(); tutup();
  console.log(n + ' pengujian garis memuat dan penahan ketukan lulus');
})().catch((e) => { console.error(e); process.exit(1); });
