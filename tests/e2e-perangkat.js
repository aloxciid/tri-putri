'use strict';
/* Akun Saya: tombol Keluarkan di samping tiap perangkat. HP mengeluarkan komputer; komputer kembali ke layar masuk. Foto: tests/out/perangkat-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8114), URL_ = 'http://localhost:8114/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'dewi.toko', nama: 'Dewi', role: 'stafftoko' }, sa)); ok(api('aktivasi', { username: 'dewi.toko', kode: r.kode, kunci: kunci('Kerang8Pantai', 'dewi.toko') }));

  const br = await chromium.launch(), galat = [];
  const buka = async (o) => {
    const c = await br.newContext(o), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_);
    await p.fill('[name=username]', 'dewi.toko'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' }); return p;
  };
  const pc = await buka({ viewport: { width: 1280, height: 800 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' });
  const hp = await buka({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' });
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await hp.screenshot({ path: path.join(OUT, 'perangkat-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };

  await cek('Akun Saya di HP: dua perangkat; HP bertanda "Perangkat ini", komputer punya tombol Keluarkan', async () => {
    await hp.evaluate(() => A.buka('saya')); await hp.locator('.perangkat-daftar').waitFor();
    const baris = hp.locator('.perangkat-daftar li');
    assert.strictEqual(await baris.count(), 2);
    const teks = await hp.locator('.perangkat-daftar').innerText();
    assert.match(teks, /Android[\s\S]*Perangkat ini/); assert.match(teks, /Windows[\s\S]*Keluarkan/);
    assert.strictEqual(await hp.locator('.perangkat-daftar li:has-text("Perangkat ini") button.keluarkan-satu').count(), 0);
    await hp.screenshot({ path: path.join(OUT, 'perangkat-daftar.png'), fullPage: true });
  });
  await cek('keluarkan komputer dari HP (dengan konfirmasi): daftar tinggal HP, komputer kembali ke layar masuk', async () => {
    await hp.locator('.perangkat-daftar li:has-text("Windows") button.keluarkan-satu').click();
    const d = hp.locator('dialog').last(); assert.match(await d.innerText(), /Windows[\s\S]*harus masuk lagi/);
    await d.locator('button:text-is("Keluarkan")').click();
    await hp.waitForSelector('text=sudah dikeluarkan');
    await hp.waitForFunction(() => document.querySelectorAll('.perangkat-daftar li').length === 1);
    await pc.evaluate(() => A.buka('toko'));
    await pc.waitForSelector('[name=username]', { timeout: 15000 });
  });
  assert.deepStrictEqual(galat.filter((g) => !/Sesi berakhir/.test(g)), []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan keluarkan perangkat lulus');
})().catch((e) => { console.error(e); process.exit(1); });
