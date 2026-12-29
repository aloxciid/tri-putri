'use strict';
/* Catat susulan dan jam closing di HP: isian Tanggal catatan, tanda Susulan, batas tanggal setelah tutup kasir,
   kasir minuman, bayar tamu, pengaturan jam closing, dan lonceng pengingat yang membuka Tutup Kasir. Foto: tests/out/susulan-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8105), URL_ = 'http://localhost:8105/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  for (const [u, role, x] of [['ani.toko', 'stafftoko', { akses: ['staffhomestay'], lokasi: 'toko' }], ['dewi.gym', 'staffgym', {}], ['budi.admin', 'admin', {}]]) {
    const r = ok(api('buatAkun', Object.assign({ username: u, nama: u.split('.')[0], role }, x), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Kerang8Pantai', u) }));
  }
  m.gas.setSekarang(new Date(Date.parse('2027-06-11T09:00:00+08:00')).toISOString()); // "hari ini" = 11 Juni
  const adm = ok(api('masuk', { username: 'budi.admin', kunci: kunci('Kerang8Pantai', 'budi.admin') })).token;
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000, lokasi: 'toko' }], motor: [] }, adm));
  const atur = ok(api('gymAtur', {}, adm)); ok(api('gymSimpanAtur', { barang: atur.barang.map((x) => Object.assign({}, x, { tambah: x.pakaiStok === false ? 0 : 10 })) }, adm));
  // Kasir toko tanggal 9 sudah ditutup: susulan paling awal tanggal 10
  const h0 = ok(api('tokoHariIni', { sampai: '2027-06-09' }, adm)), s0 = h0.uangKemarin + h0.ringkasan.kas;
  m.ctx.setAtur_('toko.terakhir', { tanggal: '2027-06-09', sisa: 0, id: 'Tutup-awal', waktu: '2027-06-09T21:00:00' }); void s0;

  const br = await chromium.launch();
  let n = 0, galat = [];
  const buka = async (u) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_);
    await p.fill('[name=username]', u); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' }); return { p, c };
  };
  const cek = async (nama, fn) => { try { await fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama + ': ' + e.message.split('\n')[0]); await br.close(); tutup(); process.exit(1); } };

  const { p } = await buka('ani.toko');
  await cek('Catatan Toko: formulir Transfer punya "Tanggal catatan" (hari ini), paling awal sehari setelah tutup kasir terakhir', async () => {
    await p.waitForSelector('h1:text-is("Catatan Toko")');
    await p.locator('.tombol-catat button:has-text("Transfer")').click(); const d = p.locator('dialog').last();
    const t = d.getByLabel('Tanggal catatan');
    assert.strictEqual(await t.inputValue(), '2027-06-11'); assert.strictEqual(await t.getAttribute('max'), '2027-06-11'); assert.strictEqual(await t.getAttribute('min'), '2027-06-10');
    assert.match(await d.locator('.tanggal-catat small').innerText(), /Hari ini\. Ganti kalau mencatat yang lupa dicatat.*paling awal Kamis, 10 Juni 2027/);
  });
  await cek('pilih kemarin -> tampil "Catat susulan", tersimpan bertanggal 10, tanda "Susulan 10 Jun" di daftar', async () => {
    const d = p.locator('dialog').last();
    await d.getByLabel('Tanggal catatan').fill('2027-06-10');
    assert.match(await d.locator('.tanggal-catat small').innerText(), /Catat susulan untuk Kamis, 10 Juni 2027\. Masuk tutup kasir tanggal itu\./);
    assert.ok(await d.locator('.tanggal-catat.susulan').count());
    await d.getByLabel('Nominal transfer').fill('150000'); await d.getByLabel('Bank').selectOption({ index: 1 }); await d.getByLabel('Biaya admin', { exact: true }).fill('5000');
    await p.screenshot({ path: path.join(OUT, 'susulan-form.png') });
    await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan sebagai catatan susulan Kamis, 10 Juni 2027.');
    const t = m.ctx.bacaTabel_('Toko_Transaksi').find((x) => Number(x.nominal) === 150000); assert.strictEqual(t.tanggal, '2027-06-10');
    await p.locator('li.catatan .tanda.susulan:has-text("Susulan 10 Jun")').waitFor();
    await p.screenshot({ path: path.join(OUT, 'susulan-daftar.png') });
  });
  await cek('tanggal sebelum batas tidak bisa disimpan (ditolak dengan penjelasan)', async () => {
    await p.locator('.tombol-catat button:has-text("Transfer")').click(); const d = p.locator('dialog').last();
    await d.getByLabel('Tanggal catatan').evaluate((e) => { e.removeAttribute('min'); e.value = '2027-06-09'; e.dispatchEvent(new Event('change')); });
    await d.getByLabel('Nominal transfer').fill('1000'); await d.getByLabel('Bank').selectOption({ index: 1 }); await d.getByLabel('Biaya admin', { exact: true }).fill('0');
    await d.locator('button:text-is("Simpan")').click();
    await d.locator('text=Kasir toko tanggal 9 Jun 2027 sudah ditutup').waitFor();
    await d.locator('.dialog-kepala button').click();
  });
  await cek('bayar tamu homestay: isian tanggal ada; susulan tersimpan dan bertanda', async () => {
    const g = ok(api('hsSimpan', { kamar: m.ctx.bacaTabel_('Pengaturan') && ok(api('hsAtur', {}, adm)).kamar[0].id, tamu: 'Anna', checkin: '2027-06-10', checkout: '2027-06-12', langsungMasuk: true }, adm)).grup;
    await bukaHalaman(p, 'Tamu'); await p.click('li.klik:has-text("Anna")'); await p.locator('dialog .hasil-kas').waitFor();
    await p.click('dialog button:text-is("Terima pembayaran")'); const d = p.locator('dialog').last();
    await d.getByLabel('Tanggal catatan').fill('2027-06-10'); await d.getByLabel('Untuk tagihan homestay').fill('100000');
    await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Pembayaran dicatat susulan untuk Kamis, 10 Juni 2027.');
    assert.strictEqual(m.ctx.bacaTabel_('Hs_Bayar').find((x) => x.grup === g).tanggal, '2027-06-10');
    await p.locator('dialog .tanda.susulan:has-text("Susulan 10 Jun")').waitFor();
  });

  const pg = (await buka('dewi.gym')).p;
  await cek('Kasir Gym: tamu harian susulan muncul di "Dicatat susulan hari ini", bukan di catatan hari ini', async () => {
    await pg.waitForSelector('h1:text-is("Kasir Gym")');
    await pg.locator('.tombol-tamu button').first().click(); const d = pg.locator('dialog').last();
    assert.strictEqual(await d.getByLabel('Tanggal catatan').inputValue(), '2027-06-11');
    await d.getByLabel('Tanggal catatan').fill('2027-06-10'); await d.locator('button:text-is("Simpan")').click();
    await pg.waitForSelector('text=Tersimpan sebagai catatan susulan Kamis, 10 Juni 2027.');
    await pg.locator('.daftar-susulan li.catatan').first().waitFor();
    assert.match(await pg.locator('.daftar-susulan').innerText(), /Dicatat susulan hari ini \(1\)[\s\S]*Susulan 10 Jun/);
    assert.match(await pg.locator('h2.subjudul:has-text("Catatan hari ini")').innerText(), /\(0\)/);
    await pg.screenshot({ path: path.join(OUT, 'susulan-gym.png'), fullPage: true });
  });
  await cek('Kasir Minuman: tanggal tersembunyi di "Penjualan hari sebelumnya?"; penjualan susulan tersimpan bertanggal 10', async () => {
    await bukaHalaman(pg, 'Kasir Minuman'); await pg.locator('.kasir-kartu').waitFor();
    await pg.locator('button:has-text("Aqua")').first().click();
    assert.ok(await pg.locator('.lipat-susulan .tanggal-catat').isHidden(), 'terlipat');
    await pg.click('summary:has-text("Penjualan hari sebelumnya?")');
    await pg.locator('.lipat-susulan').getByLabel('Tanggal catatan').fill('2027-06-10');
    await pg.locator('.kasir-kartu button:text-is("Bayar")').click(); await pg.waitForSelector('text=catatan susulan Kamis, 10 Juni 2027');
    assert.ok(m.ctx.bacaTabel_('Gym_Penjualan').some((x) => x.tanggal === '2027-06-10'));
  });

  const pa = (await buka('budi.admin')).p;
  await cek('Pengaturan Toko/Gym/Homestay: jam closing 21.00 / 22.00 / 00.00 bisa diubah', async () => {
    await pa.evaluate(() => A.buka('tokoAtur')); await pa.locator('.tab-bar').waitFor();
    await pa.locator('.tab-bar button').filter({ hasText: 'Kasir' }).first().click();
    const jt = pa.getByLabel('Toko tutup jam'); assert.strictEqual(await jt.inputValue(), '21:00');
    await jt.fill('20:30'); await pa.click('button:text-is("Simpan jam closing")'); await pa.waitForSelector('text=Pengaturan disimpan.');
    assert.strictEqual(m.ctx.jamTutup_('toko'), '20:30');
    await pa.evaluate(() => A.buka('gymAtur')); await pa.locator('.tab-bar').waitFor();
    await pa.locator('.tab-bar button').filter({ hasText: 'Jam closing' }).first().click();
    assert.strictEqual(await pa.getByLabel('Gym tutup jam').inputValue(), '22:00');
    await pa.evaluate(() => A.buka('hsAtur')); await pa.locator('.tab-bar').waitFor();
    await pa.locator('.tab-bar button').filter({ hasText: /Reservasi/ }).first().click();
    assert.strictEqual(await pa.getByLabel('Homestay tutup hari jam').inputValue(), '00:00');
  });
  await cek('lonceng "Toko tutup jam 20.30" (30 menit sebelumnya) membuka halaman Tutup Kasir', async () => {
    m.gas.setSekarang(new Date(Date.parse('2027-06-11T20:05:00+08:00')).toISOString()); m.ctx.pengingatClosing();
    m.gas.setSekarang(new Date(Date.parse('2027-06-11T20:10:00+08:00')).toISOString());
    const pa = (await buka('budi.admin')).p; // sesi pagi sudah lewat batas diam admin (8 jam): masuk lagi
    await pa.evaluate(() => A.buka('notif')); await pa.locator('.daftar-notif').waitFor();
    const item = pa.locator('.daftar-notif li:has-text("Toko tutup jam 20.30")'); await item.waitFor();
    await pa.screenshot({ path: path.join(OUT, 'susulan-lonceng.png') });
    await item.click();
    await pa.waitForSelector('h1:text-is("Tutup Kasir Toko")');
  });

  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan catat susulan lulus');
})().catch((e) => { console.error(e); process.exit(1); });
