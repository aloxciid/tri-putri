'use strict';
/* Harga khusus gym di HP: tamu harian, member, dan keranjang minuman. Foto: tests/out/harga-gym-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8115), URL_ = 'http://localhost:8115/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'dodi.gym', nama: 'Dodi', role: 'staffgym' }, sa)); ok(api('aktivasi', { username: 'dodi.gym', kode: r.kode, kunci: kunci('Kerang8Pantai', 'dodi.gym') }));
  m.ctx.setAtur_('gym.barang', m.ctx.aturGym_('barang').map((x) => Object.assign({}, x, { stok: 50 })));

  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(10000); await p.goto(URL_);
  await p.fill('[name=username]', 'dodi.gym'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: path.join(OUT, 'harga-gym-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const terakhir = () => { const k = m.ctx.bacaTabel_('Gym_Kunjungan'); return k[k.length - 1]; };

  await cek('tamu harian: harga terisi harga normal; diubah -> alasan muncul dan wajib; tersimpan dengan harga khusus', async () => {
    await bukaHalaman(p, 'Kasir Gym'); await p.click('button:has-text("Local")');
    const d = p.locator('dialog').last(); const harga = d.locator('.isian-harga input.angka');
    assert.strictEqual(await harga.inputValue(), '15.000');
    assert.ok(!(await d.getByLabel('Alasan harga khusus').isVisible()));
    await d.locator('.segmen label:has-text("Foreigner")').click(); assert.strictEqual(await harga.inputValue(), '50.000', 'harga ikut kategori selama belum diubah');
    await d.locator('.segmen label:has-text("Local")').click();
    await harga.fill('10000');
    assert.ok(await d.getByLabel('Alasan harga khusus').isVisible());
    await d.locator('.segmen label:has-text("KITAS")').click(); assert.strictEqual(await harga.inputValue(), '10.000', 'harga yang diubah tangan tidak ditimpa');
    await d.locator('.segmen label:has-text("Local")').click();
    await d.locator('button:text-is("Simpan")').click();
    assert.strictEqual(await d.isVisible(), true, 'alasan wajib: belum tersimpan');
    await d.getByLabel('Alasan harga khusus').fill('pelajar');
    await p.screenshot({ path: path.join(OUT, 'harga-gym-tamu.png'), fullPage: true });
    await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan.');
    const k = terakhir(); assert.deepStrictEqual([k.harga, k.hargaNormal, k.alasanHarga], ['10000', '15000', 'pelajar']);
    await p.locator('li.catatan:has-text("Harga khusus (normal Rp15.000): pelajar")').waitFor();
  });
  await cek('member: harga khusus di formulir daftar member', async () => {
    await p.click('button:text-is("Daftar / perpanjang member")'); const d = p.locator('dialog').last();
    await d.getByLabel('Nama member').fill('Rina Baru');
    const harga = d.locator('.isian-harga input.angka');
    const normal = await harga.inputValue();
    await harga.fill('150000'); await d.getByLabel('Alasan harga khusus').fill('keluarga pemilik');
    assert.match(await d.locator('.kotak-hasil').innerText(), /Rp150\.000 \(harga khusus\)/);
    await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan. Berlaku sampai');
    const k = terakhir(); assert.strictEqual(k.nama, 'Rina Baru'); assert.strictEqual(k.harga, '150000'); assert.strictEqual(k.hargaNormal, normal.replace(/\./g, ''));
  });
  await cek('kasir minuman: ketuk harga barang di keranjang, ubah, alasan wajib sekali per penjualan', async () => {
    await bukaHalaman(p, 'Kasir Minuman');
    await p.click('.tombol-barang button:has-text("Aqua")'); await p.click('.tombol-barang button:has-text("Aqua")'); await p.click('.tombol-barang button:has-text("Cleo")');
    await p.locator('.keranjang-baris:has-text("Aqua") .harga-satuan').click();
    const d = p.locator('dialog').last(); await d.locator('.isian-harga input.angka').fill('4000');
    assert.ok(!(await d.locator('.isian-harga').getByLabel('Alasan harga khusus').isVisible()), 'alasan tidak diminta di sini (sekali di keranjang)');
    await d.locator('button:text-is("Pakai harga ini")').click(); await d.waitFor({ state: 'hidden' });
    assert.match(await p.locator('.keranjang-baris:has-text("Aqua")').innerText(), /@ Rp4\.000 \(khusus\)[\s\S]*Rp8\.000/);
    assert.match(await p.locator('.keranjang-total').innerText(), /Rp13\.000/);
    const alasan = p.locator('.kasir-kartu').getByLabel('Alasan harga khusus'); assert.ok(await alasan.isVisible());
    await alasan.fill('langganan');
    await p.locator('.kasir-kartu').screenshot({ path: path.join(OUT, 'harga-gym-keranjang.png') });
    await p.locator('.kasir-kartu button:text-is("Bayar")').click(); await p.waitForSelector('text=Terjual Rp13.000');
    const rows = m.ctx.bacaTabel_('Gym_Penjualan'); const aqua = rows.find((x) => x.item === 'aqua');
    assert.deepStrictEqual([aqua.harga, aqua.hargaNormal, aqua.alasanHarga, aqua.jumlah], ['4000', '5000', 'langganan', '2']);
    await p.locator('li.catatan:has-text("Harga khusus: langganan")').waitFor();
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan harga khusus gym lulus');
})().catch((e) => { console.error(e); process.exit(1); });
