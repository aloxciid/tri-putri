'use strict';
/* Buka ulang tutup kasir di HP: formulir tutup kasir toko dan gym langsung terisi angka sebelumnya. Foto: tests/out/bukaulang-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8111), URL_ = 'http://localhost:8111/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const akun = (u, role) => { const r = ok(api('buatAkun', { username: u, nama: u === 'rina.admin' ? 'Rina' : 'Dewi', role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Kerang8Pantai', u) })); return ok(api('masuk', { username: u, kunci: kunci('Kerang8Pantai', u) })).token; };
  const adm = akun('rina.admin', 'admin'), stf = akun('dewi.staff', 'stafftoko');
  const hari = m.ctx.hariIni_();
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 300000, bank: 'BRI', admin: 5000 }, stf));
  const h = ok(api('tokoHariIni', {}, adm)), s = h.uangKemarin + 886000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: hari, penjualan: 886000, laba: 88600, fisik: s + 155000, setor: 500000, seharusnya: s, catatan: 'lebih 155rb, cek TF' }, adm));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, sa));
  const kx = ok(api('gymKasir', {}, adm)), sg = kx.uangKemarin + kx.masuk - kx.keluar;
  ok(api('gymTutup', { tanggal: hari, fisik: sg, setor: 0, seharusnya: sg }, adm));

  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(10000); await p.goto(URL_);
  await p.fill('[name=username]', 'rina.admin'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.locator('.beranda').waitFor();
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 8).join(' ')); await p.screenshot({ path: path.join(OUT, 'bukaulang-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const sandi = async () => { const k = p.locator('dialog').last().getByLabel(/Password/); if (await k.count()) { await k.fill('Kerang8Pantai'); await p.locator('dialog').last().locator('button[type=submit]').click(); } };

  await cek('toko: buka ulang dari Riwayat (dengan alasan dan password)', async () => {
    await bukaHalaman(p, 'Riwayat Toko'); await p.locator('#isi li.klik').first().click();
    const d = p.locator('dialog').last(); await d.getByLabel('Alasan').fill('TF lupa dicatat'); await d.locator('button:text-is("Buka ulang tutup kasir")').click();
    await p.waitForTimeout(300); await sandi();
    await p.waitForSelector('text=Tutup kasir dibuka ulang.');
  });
  await cek('toko: formulir tutup kasir langsung terisi penjualan, laba, uang fisik, setor, dan catatan sebelumnya', async () => {
    await bukaHalaman(p, 'Tutup Kasir Toko'); await p.locator('.isi-lama').waitFor();
    assert.match(await p.locator('.isi-lama').innerText(), /ditutup Rina, dibuka ulang Rina/);
    assert.strictEqual(await p.getByLabel('Total penjualan di iPos').inputValue(), '886.000');
    assert.strictEqual(await p.getByLabel('Laba di iPos').inputValue(), '88.600');
    assert.strictEqual(await p.getByLabel('Uang fisik di kasir (hasil hitung)').inputValue(), (s + 155000).toLocaleString('id-ID'));
    assert.strictEqual(await p.getByLabel('Disetor ke bos').inputValue(), '500.000');
    assert.match(await p.locator('textarea').inputValue(), /lebih 155rb/);
    assert.match(await p.locator('.kotak-hasil').innerText(), /Lebih|155\.000/);
    await p.screenshot({ path: path.join(OUT, 'bukaulang-toko.png'), fullPage: true });
  });
  await cek('toko: TF yang lupa dicatat ditambahkan -> hasil langsung pas, tutup kasir lagi tanpa mengetik ulang', async () => {
    ok(api('tokoSimpan', { jenis: 'transfer', nominal: 150000, bank: 'BRI', admin: 5000 }, stf));
    await bukaHalaman(p, 'Tutup Kasir Toko'); await p.locator('.isi-lama').waitFor();
    assert.match(await p.locator('.kotak-hasil').innerText(), /PAS|Pas|pas/);
    await p.locator('button:text-is("Tutup kasir")').click();
    // Konfirmasi sebelum menutup (kalau ada), lalu tunggu jendela hasil
    await p.waitForTimeout(400);
    const konf = p.locator('dialog[open]').last().locator('button:has-text("Tutup kasir")');
    if (await konf.count()) await konf.click();
    await p.locator('dialog:has-text("Kasir sudah ditutup")').waitFor();
    assert.match(await p.locator('dialog:has-text("Kasir sudah ditutup")').innerText(), /PAS/);
    assert.strictEqual(ok(api('tokoHariIni', {}, adm)).dibukaUlang, null); // angka lama dibersihkan setelah ditutup lagi
    await p.locator('dialog .dialog-kepala button').last().click();
    assert.strictEqual(m.ctx.bacaTabel_('Toko_Tutup').filter((x) => x.tanggal === hari).length, 1);
  });
  await cek('gym: buka ulang dari Riwayat -> formulir tutup kasir gym terisi uang fisik sebelumnya', async () => {
    await p.keyboard.press('Escape').catch(() => {});
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    await bukaHalaman(p, 'Riwayat Gym'); await p.click('.segmen label:has-text("Tutup kasir")');
    await p.locator('#isi button:text-is("Buka ulang")').first().click();
    const d = p.locator('dialog').last(); await d.getByLabel('Alasan').fill('cek lagi'); await d.locator('button:text-is("Buka ulang")').click();
    await p.waitForTimeout(300); await sandi();
    await p.waitForSelector('text=Tutup kasir gym dibuka ulang.');
    await bukaHalaman(p, 'Tutup Kasir Gym'); await p.locator('.isi-lama').waitFor();
    assert.strictEqual(await p.getByLabel('Uang fisik di laci (hasil hitung)').inputValue(), sg.toLocaleString('id-ID'));
    await p.screenshot({ path: path.join(OUT, 'bukaulang-gym.png'), fullPage: true });
  });
  await cek('Pengaturan Gym: uang laci gym awal bisa diisi sebelum tutup kasir gym pertama', async () => {
    await bukaHalaman(p, 'Pengaturan Gym'); await p.locator('.tab-bar button').filter({ hasText: 'Jam closing' }).first().click();
    await p.locator('h3:text-is("Uang laci gym awal")').waitFor();
    await p.getByLabel('Uang di laci gym saat mulai memakai aplikasi').fill('150000'); await p.click('button:text-is("Simpan uang laci awal")');
    await p.waitForTimeout(300); await sandi();
    await p.waitForFunction(() => /Tersimpan|disimpan/i.test(document.body.innerText));
    assert.strictEqual(ok(api('gymAtur', {}, adm)).terakhir.sisa, 150000);
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan buka ulang tutup kasir lulus');
})().catch((e) => { console.error(e); process.exit(1); });
