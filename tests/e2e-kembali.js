'use strict';
/* Uang tamu lebih di browser: check-out lebih awal (kembalikan semua / tidak / sebagian), batal setelah DP,
   dan tombol "Selesaikan uang lebih". Foto: tests/out/kembali-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8103), URL_ = 'http://localhost:8103/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const setJam = (iso) => m.gas.setSekarang(new Date(Date.parse(iso)).toISOString());
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  for (const [u, role, x] of [['sari.hs', 'staffhomestay', { lokasi: 'toko' }], ['budi.admin', 'admin', {}]]) {
    const r = ok(api('buatAkun', Object.assign({ username: u, nama: u === 'sari.hs' ? 'Sari' : 'Budi', role }, x), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Kerang8Pantai', u) }));
  }
  // Akun sudah diaktifkan; jam tes baru dimajukan, lalu masuk dengan sesi baru
  setJam('2027-06-10T09:00:00+08:00');
  const tk = ok(api('masuk', { username: 'sari.hs', kunci: kunci('Kerang8Pantai', 'sari.hs') })).token;
  const adm0 = ok(api('masuk', { username: 'budi.admin', kunci: kunci('Kerang8Pantai', 'budi.admin') })).token;
  ok(api('hsSimpanAtur', { kamar: ['101', '102', '103', '104'].map((nama) => ({ nama, harga: 250000, lokasi: 'toko' })), motor: [] }, adm0));
  const K = {}; ok(api('hsAtur', {}, adm0)).kamar.forEach((k) => { K[k.nama] = k.id; });
  // Empat tamu bayar 7 malam di depan (10-17 Juni), satu tamu baru datang 20 Juni dengan DP
  const tamu = { Anna: '101', Budi: '102', Chen: '103' }, G = {};
  for (const [nama, kamar] of Object.entries(tamu)) G[nama] = ok(api('hsSimpan', { kamar: K[kamar], tamu: nama, checkin: '2027-06-10', checkout: '2027-06-17', langsungMasuk: true, bayar: { jumlah: 1750000, metode: 'tunai' } }, tk)).grup;
  G.Dewi = ok(api('hsSimpan', { kamar: K['104'], tamu: 'Dewi', checkin: '2027-06-20', checkout: '2027-06-22', bayar: { jumlah: 200000, metode: 'tf' } }, tk)).grup;
  setJam('2027-06-13T10:00:00+08:00'); // setelah 3 malam
  const admT = ok(api('masuk', { username: 'budi.admin', kunci: kunci('Kerang8Pantai', 'budi.admin') })).token; // satu sesi admin untuk pemeriksaan

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), galat = [];
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(10000); await p.goto(URL_);
  await p.fill('[name=username]', 'sari.hs'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('h1:text-is("Papan Kamar")');
  let n = 0;
  const cek = async (nama, fn) => { try { await fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama + ': ' + e.message.split('\n')[0]); await p.screenshot({ path: path.join(OUT, 'kembali-gagal.png') }); await br.close(); tutup(); process.exit(1); } };
  const bukaTamu = async (nama, tab) => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    await bukaHalaman(p, 'Tamu'); await p.locator('.segmen label').first().waitFor();
    if (tab) await p.click('.segmen label:has-text("' + tab + '")');
    await p.click('li.klik:has-text("' + nama + '")'); await p.locator('dialog .hasil-kas').waitFor();
  };
  const jendela = () => p.locator('dialog').last();
  const detail = (g) => ok(api('hsDetail', { grup: g }, admT));

  await cek('check-out lebih awal Anna: muncul "Uang tamu lebih Rp1.000.000", kembalikan semua tunai', async () => {
    await bukaTamu('Anna', 'Menginap');
    await p.click('dialog button.utama:text-is("Check-out")');
    const d = jendela(); await d.locator('.kotak-lebih').waitFor();
    assert.match(await d.locator('.lebih-judul').innerText(), /Uang tamu lebih Rp1\.000\.000 \(malam yang tidak dipakai\)/);
    assert.ok(await d.getByText('Jumlah dikembalikan', { exact: true }).isHidden(), 'jumlah hanya untuk sebagian');
    await p.screenshot({ path: path.join(OUT, 'kembali-checkout.png') });
    await d.locator('button:text-is("Check-out")').click(); await p.waitForSelector('text=Check-out tercatat.');
    const x = detail(G.Anna); assert.strictEqual(x.sisa, 0); assert.ok(x.bayar.some((b) => b.jumlah === -1000000 && b.metode === 'tunai'));
    // Detail tamu menampilkan pengembalian
    await p.locator('dialog .hasil-kas:has-text("LUNAS")').waitFor();
    assert.match(await p.locator('dialog').first().innerText(), /Dikembalikan ke tamu · Tunai[\s\S]*−Rp1\.000\.000/);
    assert.match(await p.locator('dialog').first().innerText(), /Sudah dibayar \(bersih\)\s*Rp750\.000/);
    await p.screenshot({ path: path.join(OUT, 'kembali-detail.png'), fullPage: true });
  });

  await cek('check-out lebih awal Budi: tidak dikembalikan, alasan wajib', async () => {
    await bukaTamu('Budi', 'Menginap');
    await p.click('dialog button.utama:text-is("Check-out")');
    const d = jendela(); await d.locator('.kotak-lebih').waitFor();
    await d.locator('.kotak-lebih .segmen label:has-text("Tidak dikembalikan")').click();
    assert.ok(await d.getByText('Cara pengembalian').isHidden());
    await d.locator('button:text-is("Check-out")').click(); await d.locator('text=Isi alasan tidak dikembalikan.').waitFor();
    await d.getByLabel('Alasan tidak dikembalikan').fill('Aturan homestay');
    await d.locator('button:text-is("Check-out")').click(); await p.waitForSelector('text=Check-out tercatat.');
    const x = detail(G.Budi); assert.strictEqual(x.sisa, 0); assert.strictEqual(x.tambahan[0].nama, 'Sisa malam tidak dikembalikan'); assert.strictEqual(x.tambahan[0].total, 1000000);
  });

  await cek('check-out lebih awal Chen: sebagian (kembali Rp500.000 transfer, sisanya ditahan)', async () => {
    await bukaTamu('Chen', 'Menginap');
    await p.click('dialog button.utama:text-is("Check-out")');
    const d = jendela(); await d.locator('.kotak-lebih').waitFor();
    await d.locator('.kotak-lebih .segmen label:has-text("Sebagian")').click();
    await d.getByLabel('Jumlah dikembalikan').fill('1000000');
    await d.locator('.kotak-lebih .segmen label:has-text("Transfer")').click();
    await d.getByLabel('Alasan tidak dikembalikan').fill('Potongan 2 malam');
    await d.locator('button:text-is("Check-out")').click(); await d.locator('text=kurang dari Rp1.000.000').waitFor(); // sebagian tidak boleh semua
    await d.getByLabel('Jumlah dikembalikan').fill('500000');
    await p.screenshot({ path: path.join(OUT, 'kembali-sebagian.png') });
    await d.locator('button:text-is("Check-out")').click(); await p.waitForSelector('text=Check-out tercatat.');
    const x = detail(G.Chen); assert.strictEqual(x.sisa, 0); assert.ok(x.bayar.some((b) => b.jumlah === -500000 && b.metode === 'tf'));
    assert.strictEqual(x.tambahan[0].total, 500000);
  });

  await cek('batal Dewi setelah DP: pilihan uang muka, DP dikembalikan transfer', async () => {
    await bukaTamu('Dewi', 'Akan datang');
    await p.click('dialog button:text-is("Batal")');
    const d = jendela(); await d.locator('.kotak-lebih').waitFor();
    assert.match(await d.locator('.lebih-judul').innerText(), /Uang tamu lebih Rp200\.000 \(sudah dibayar\)/);
    await d.getByLabel('Alasan batal').fill('Tamu batal datang');
    await d.locator('.kotak-lebih .segmen label:has-text("Transfer")').click();
    await d.locator('button:text-is("Batalkan")').click(); await p.waitForSelector('text=Reservasi dibatalkan.');
    const x = detail(G.Dewi); assert.strictEqual(x.sisa, 0); assert.ok(x.bayar.some((b) => b.jumlah === -200000));
  });

  await cek('uang lebih yang tersisa: tombol "Selesaikan uang lebih" di detail tamu', async () => {
    // Admin menghapus layanan yang sudah dibayar: uang tamu jadi lebih Rp50.000
    const adm = admT;
    const g = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Eka', checkin: '2027-06-13', checkout: '2027-06-14', langsungMasuk: true, bayar: { jumlah: 250000, metode: 'tunai' } }, adm)).grup;
    ok(api('hsTambahan', { grup: g, layanan: 'lain', keterangan: 'Laundry', jumlah: 1, harga: 50000 }, adm));
    ok(api('hsBayar', { grup: g, jumlah: 50000, metode: 'tunai' }, adm));
    ok(api('hsHapusItem', { jenis: 'tambahan', id: detail(g).tambahan[0].id, alasan: 'salah catat' }, adm));
    await bukaTamu('Eka', 'Menginap');
    await p.click('dialog button:has-text("Selesaikan uang lebih Rp50.000")');
    const d = jendela(); await d.locator('.kotak-lebih').waitFor();
    await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan.');
    assert.strictEqual(detail(g).sisa, 0);
  });

  await cek('tutup kasir toko: pengembalian tunai keluar dari laci; kwitansi WhatsApp menyebut pengembalian', async () => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    const ringkas = ok(api('tokoHariIni', {}, admT)).ringkasan;
    assert.strictEqual(ringkas.keluar['Pengembalian uang tamu homestay'], 1000000 + 50000);
    // Kwitansi teks Anna (tombol WhatsApp di detail tamu)
    await bukaTamu('Anna', 'Sudah pulang');
    await p.evaluate(() => { window._wa = ''; A.bukaWa = (n, t) => { window._wa = t; }; });
    await p.click('dialog button.wa:has-text("kwitansi")');
    const teks = await p.evaluate(() => window._wa);
    assert.match(teks, /Diterima: Rp1\.750\.000/); assert.match(teks, /Dikembalikan: Rp1\.000\.000/); assert.match(teks, /Dibayar: Rp750\.000/); assert.match(teks, /LUNAS/);
    assert.deepStrictEqual(galat, []);
  });

  await br.close(); tutup();
  console.log(n + ' pengujian tampilan pengembalian uang lulus');
})().catch((e) => { console.error(e); process.exit(1); });
