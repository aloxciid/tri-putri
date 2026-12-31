'use strict';
/* Reboot di HP (superadmin, halaman Arsip & Backup): pilihan "Data transaksi saja" / "Reboot: semua kecuali akun", ketik REBOOT,
   password, lalu hanya akun yang tersisa. Foto: tests/out/reboot-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8120), URL_ = 'http://localhost:8120/', { api, kunci, totp, ctx } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), SB = 'Melati7Gunung', KB = kunci(SB, b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
  const r0 = ok(api('buatAkun', { username: 'dewi.gym', nama: 'Dewi', role: 'staffgym', lokasi: 'gym' }, sa)); ok(api('aktivasi', { username: 'dewi.gym', kode: r0.kode, kunci: kunci('Bunga9Sawah', 'dewi.gym') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }], motor: [] }, sa));
  ok(api('gymSimpanAtur', { mitra: [{ nama: 'Hostel Latihan', tarifTamu: 40000 }] }, sa));
  ok(api('gymSimpan', { nama: 'Member Latihan', kategori: 'local', paket: '1m', mulai: ctx.hariIni_(), metode: 'tunai' }, sa));
  const users = JSON.stringify(ctx.bacaTabel_('Users').map((u) => [u.username, u.role]));

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), galat = [];
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(15000); await p.goto(URL_);
  await p.fill('[name=username]', b.user); await p.locator('.sandi input').fill(SB); await p.click('button:text-is("Masuk")');
  const k = p.getByLabel(/Kode 6 angka/); await k.waitFor(); await k.fill(totp(rahasia, 1)); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  let n = 0;
  const cek = async (nama, fn) => { try { await fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama + ': ' + e.message.split('\n').slice(0, 3).join(' ')); await p.screenshot({ path: path.join(OUT, 'reboot-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const kartu = () => p.locator('section.kartu.latihan');

  await cek('Arsip & Backup: dua pilihan; Reboot menjelaskan yang dipindah dan yang tetap; kata konfirmasi REBOOT', async () => {
    await p.evaluate(() => A.buka('arsip')); await kartu().waitFor();
    assert.match(await kartu().innerText(), /Data transaksi saja[\s\S]*Reboot: semua kecuali akun/);
    assert.strictEqual(await kartu().locator('input[placeholder="KOSONGKAN"]').count(), 1);
    await kartu().locator('input[value="semua"]').check({ force: true });
    assert.match(await kartu().innerText(), /SEMUA pengaturan usaha[\s\S]*Tetap: daftar akun/);
    assert.strictEqual(await kartu().getByPlaceholder('REBOOT').count(), 1);
    await kartu().screenshot({ path: path.join(OUT, 'reboot-pilihan.png') });
  });
  await cek('ketik REBOOT + password -> selesai; hanya akun yang tersisa', async () => {
    await kartu().getByPlaceholder('REBOOT').fill('REBOOT');
    await kartu().locator('button[type=submit]').click();
    const pw = p.getByLabel('Password Anda'); await pw.waitFor(); await pw.fill(SB); await p.click('dialog button:text-is("Lanjutkan")');
    await p.locator('dialog[open] h2:has-text("Aplikasi sudah di-reboot")').waitFor({ timeout: 30000 });
    assert.match(await p.locator('dialog[open]').innerText(), /Pengaturan Homestay: kamar/);
    await p.screenshot({ path: path.join(OUT, 'reboot-selesai.png') });
    assert.strictEqual(JSON.stringify(ctx.bacaTabel_('Users').map((u) => [u.username, u.role])), users);
    ['Gym_Member', 'Gym_Kunjungan', 'Foto', 'Arsip_Index'].forEach((t) => assert.strictEqual(ctx.bacaTabel_(t).length, 0, t));
    assert.strictEqual(ctx.aturGym_('mitra').length, 0); assert.strictEqual(ctx.ambilAtur_('homestay.kamar', []).length, 0);
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan reboot lulus');
})().catch((e) => { console.error(e); process.exit(1); });
