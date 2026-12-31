'use strict';
/* Aturan password di HP: staff boleh password bebas minimal 6 karakter (aktivasi dan ganti password); superadmin tetap ketat.
   Foto: tests/out/sandi-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8122), URL_ = 'http://localhost:8122/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), SB = 'Melati7Gunung', KB = kunci(SB, b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
  const kode = ok(api('buatAkun', { username: 'ani.toko', nama: 'Ani', role: 'stafftoko', lokasi: 'toko' }, sa)).kode;
  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(20000); await p.goto(URL_);
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 3).join(' ')); await p.screenshot({ path: path.join(OUT, 'sandi-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const isiSandi = async (a, b2) => { await p.locator('.sandi input').nth(0).fill(a); await p.locator('.sandi input').nth(1).fill(b2 === undefined ? a : b2); };

  await cek('aktivasi staff: 5 karakter ditolak, 6 karakter bebas (abc123) diterima dan bisa masuk', async () => {
    await p.click('text=Aktivasi akun baru'); await p.fill('[name=username]', 'ani.toko'); await p.getByLabel('Kode aktivasi').fill(kode);
    assert.match(await p.locator('form').innerText(), /Minimal 6 karakter/);
    await isiSandi('abc12'); await p.click('button:text-is("Aktifkan")'); await p.waitForSelector('text=Password minimal 6 karakter.');
    await isiSandi('abc123'); await p.screenshot({ path: path.join(OUT, 'sandi-aktivasi.png') });
    await p.click('button:text-is("Aktifkan")'); await p.waitForSelector('text=Akun aktif. Silakan masuk.');
    await p.fill('[name=username]', 'ani.toko'); await p.locator('.sandi input').fill('abc123'); await p.click('button:text-is("Masuk")');
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  });
  await cek('Akun Saya (staff): ganti password ke "qwerty" (6 karakter) berhasil', async () => {
    await p.evaluate(() => A.buka('saya')); await p.locator('summary:has-text("Ganti password")').click();
    const f = p.locator('details.ganti-sandi form');
    assert.match(await f.innerText(), /Minimal 6 karakter\./);
    await f.locator('.sandi input').nth(0).fill('abc123'); await f.locator('.sandi input').nth(1).fill('qwerty'); await f.locator('.sandi input').nth(2).fill('qwerty');
    await f.locator('button:text-is("Ganti password")').click(); await p.waitForSelector('text=Password diganti.');
    assert.ok(ok(api('masuk', { username: 'ani.toko', kunci: kunci('qwerty', 'ani.toko') })).token);
  });
  await cek('Akun Saya (superadmin): password lemah ditolak dengan aturan ketat', async () => {
    await p.evaluate(() => { A.simpanToken(''); A.user = null; A.mulai(); });
    await p.fill('[name=username]', b.user); await p.locator('.sandi input').fill(SB); await p.click('button:text-is("Masuk")');
    const k = p.getByLabel(/Kode 6 angka/); await k.waitFor(); await k.fill(totp(rahasia, 1)); await p.click('button:text-is("Masuk")');
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
    await p.evaluate(() => A.buka('saya')); await p.locator('summary:has-text("Ganti password")').click();
    const f = p.locator('details.ganti-sandi form');
    assert.match(await f.innerText(), /Minimal 10 karakter, gabungan huruf dan angka/);
    await f.locator('.sandi input').nth(0).fill(SB); await f.locator('.sandi input').nth(1).fill('qwerty'); await f.locator('.sandi input').nth(2).fill('qwerty');
    await f.locator('button:text-is("Ganti password")').click(); await p.waitForSelector('text=Password superadmin minimal 10 karakter.');
    await p.screenshot({ path: path.join(OUT, 'sandi-superadmin.png') });
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan aturan password lulus');
})().catch((e) => { console.error(e); process.exit(1); });
