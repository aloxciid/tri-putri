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
    // Tombol yang diketuk ikut menunggu (redup + putaran), dan garisnya benar-benar di atas popup (bukan tertutup)
    assert.match(await tombol.getAttribute('class') || '', /menunggu/, 'tombol yang diketuk menampilkan tanda menunggu');
    await p.waitForTimeout(250);
    assert.ok(await p.evaluate(() => { const e = document.elementFromPoint(30, 1); return !!e && !!e.closest('.muat-buka'); }), 'garis memuat tampil di atas popup');
    await p.screenshot({ path: path.join(OUT, 'sibuk-garis.png') });
    await tombol.click({ force: true, noWaitAfter: true, timeout: 1000 }).catch(() => {}); // ketukan kedua (tertahan lapisan)
    await p.mouse.click(195, 500).catch(() => {});
    await p.waitForSelector('text=Pindah ke kamar', { timeout: 15000 });
    await lapis.waitFor({ state: 'hidden' });
    assert.strictEqual(await p.locator('button.menunggu').count(), 0, 'tanda menunggu hilang setelah jawaban datang');
    const pindah = kirim.filter((x) => x.aksi === 'hsPindah' && !x.data.cek);
    assert.strictEqual(pindah.length, 1, pindah.length + ' permintaan pindah');
    // Pindah di hari check-in: kamarnya saja yang diganti (tidak dipecah). Tepat satu baris, sudah di kamar lain.
    const seg = m.ctx.bacaTabel_('Hs_Reservasi').filter((x) => x.grup === g && x.status !== 'batal');
    assert.strictEqual(seg.length, 1); assert.notStrictEqual(seg[0].kamar, kamar[0].id, 'sudah pindah kamar');
    assert.strictEqual(m.ctx.bacaTabel_('Log').filter((l) => l.aksi === 'HS_PINDAH').length, 1, 'tercatat satu kali pindah');
  });
  await cek('buka halaman dari menu: hanya kerangka memuat halaman (tanpa garis tipis kedua)', async () => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    await p.click('nav.bawah button[aria-label="Buka semua menu"]').catch(() => {});
    await p.waitForTimeout(300);
    await p.locator('nav.samping button[data-ke="hsTamu"]').click();
    await p.locator('#isi .memuat').waitFor({ state: 'visible' });
    assert.ok(!(await lapis.isVisible()), 'garis tipis tidak tampil saat halaman memuat (kerangka halaman sudah ada)');
    await p.screenshot({ path: path.join(OUT, 'sibuk-halaman.png') });
    await p.locator('#isi .memuat').waitFor({ state: 'detached', timeout: 15000 });
  });
  await cek('simpan formulir: tombol "Memproses…" saja (tanpa garis tipis), dan tidak terkirim dua kali', async () => {
    await p.evaluate(() => A.formKas({ lokasi: 'toko', unit: 'homestay' }));
    const d = p.locator('dialog').last();
    await d.locator('select').first().selectOption('Kebersihan');
    await d.locator('input.angka').first().fill('15000');
    const sebelum = kirim.length;
    await d.locator('button[type=submit]').click({ noWaitAfter: true });
    await d.locator('button[type=submit]:has-text("Memproses")').waitFor();
    assert.ok(!(await lapis.isVisible()), 'garis tipis tidak tampil saat tombol formulir sudah menunjukkan Memproses');
    await d.locator('button[type=submit]').click({ force: true, noWaitAfter: true, timeout: 1000 }).catch(() => {});
    await d.waitFor({ state: 'hidden', timeout: 15000 });
    assert.strictEqual(kirim.slice(sebelum).filter((x) => x.aksi === 'kasSimpan').length, 1, 'satu kali simpan');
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
