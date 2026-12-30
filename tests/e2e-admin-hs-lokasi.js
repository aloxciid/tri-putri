'use strict';
/* Admin Gym + Homestay lokasi gym di HP: menu tanpa Pengaturan Homestay, papan hanya kamar gym, Beranda homestay lokasinya,
   laporan tanpa homestay. Foto: tests/out/admin-hs-lokasi-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8117), URL_ = 'http://localhost:8117/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'ayya.gym', nama: 'Ayya', role: 'admin', unit: ['gym', 'homestay'], lokasi: 'gym' }, sa)); ok(api('aktivasi', { username: 'ayya.gym', kode: r.kode, kunci: kunci('Kerang8Pantai', 'ayya.gym') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: 'T1', harga: 300000, lokasi: 'toko' }, { nama: 'T2', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }], motor: [] }, sa));
  const KM = {}; ok(api('hsAtur', {}, sa)).kamar.forEach((k) => { KM[k.nama] = k.id; });
  const hari = m.ctx.hariIni_(), besok = m.ctx.geserHari_(hari, 1);
  ok(api('hsSimpan', { kamar: KM.T1, tamu: 'Tamu Toko', checkin: hari, checkout: besok, langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tf' } }, sa));
  ok(api('hsSimpan', { kamar: KM.G1, tamu: 'Tamu Gym', checkin: hari, checkout: besok, langsungMasuk: true, bayar: { jumlah: 50000, metode: 'tf' } }, sa));

  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(10000); await p.goto(URL_);
  await p.fill('[name=username]', 'ayya.gym'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.locator('.beranda').waitFor();
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: path.join(OUT, 'admin-hs-lokasi-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const menu = () => p.$$eval('nav.samping button[data-ke]', (x) => x.map((e) => e.getAttribute('data-ke')));

  await cek('menu: Gym dan Homestay ada, Pengaturan Homestay tidak ada; Laporan gabungan dan biaya tetap (untuk gym)', async () => {
    const k = await menu();
    ['gym', 'homestay', 'hsTamu', 'hsKalender', 'rental', 'hsRiwayat', 'laporan', 'biaya'].forEach((x) => assert.ok(k.includes(x), x));
    ['hsAtur', 'toko', 'tokoTutup'].forEach((x) => assert.ok(!k.includes(x), x + ' seharusnya tidak ada'));
    await p.evaluate(() => A.buka('hsAtur')); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => A.kini), 'beranda', 'alamat langsung Pengaturan Homestay dialihkan');
  });
  await cek('Beranda: kartu Homestay hanya lokasi gym (1 kamar, uang Rp50.000); rekap bulan tanpa ubin homestay', async () => {
    const kartu = p.locator('.unit-beranda.homestay'); await kartu.waitFor();
    assert.match(await kartu.innerText(), /1 \/ 1[\s\S]*Rp50\.000/);
    assert.strictEqual(await p.locator('.ubin-laporan.homestay').count(), 0);
    await p.screenshot({ path: path.join(OUT, 'admin-hs-lokasi-beranda.png'), fullPage: true });
  });
  await cek('Papan kamar dan Daftar tamu hanya homestay lokasi gym', async () => {
    await bukaHalaman(p, 'Papan Kamar'); await p.locator('.papan-kamar .kamar').first().waitFor();
    assert.strictEqual(await p.locator('.papan-kamar .kamar').count(), 1, 'hanya satu kamar (G1)');
    const isi = await p.locator('.papan-kamar').innerText(); assert.match(isi, /G1/); assert.ok(!/T1|T2/.test(isi));
    await p.screenshot({ path: path.join(OUT, 'admin-hs-lokasi-papan.png') });
    await bukaHalaman(p, 'Daftar Tamu'); await p.locator('li.tamu-baris').first().waitFor();
    const t = await p.locator('#isi').innerText(); assert.match(t, /Tamu Gym/); assert.ok(!/Tamu Toko/.test(t));
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan admin homestay per lokasi lulus');
})().catch((e) => { console.error(e); process.exit(1); });
