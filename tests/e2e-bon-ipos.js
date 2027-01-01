'use strict';
/* Bon lewat iPos di HP: staff mencatat bon baru dan pelunasan sebagai total dari iPos, kartu "Bon di iPos" di halaman Bon Pelanggan,
   Opname bon (saldo awal, lalu selisih wajib dijelaskan), dan petunjuk bon di Tutup Kasir. Foto: tests/out/bon-ipos-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8121), URL_ = 'http://localhost:8121/', { api, kunci, totp, ctx } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  for (const [u, o, s] of [['ani.toko', { role: 'stafftoko', lokasi: 'toko' }, 'Bunga9Sawah'], ['rina.adm', { role: 'admin', unit: ['toko'] }, 'Kerang8Pantai']]) {
    const r = ok(api('buatAkun', Object.assign({ username: u, nama: u.split('.')[0] }, o), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(s, u) }));
  }
  const saldo = () => (ctx.ambilAtur_('toko.bonIpos', null) || { saldo: 0 }).saldo;
  const br = await chromium.launch(), galat = [];
  const buka = async (u, s) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(20000); await p.goto(URL_);
    await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")');
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' }); await p.locator('#isi .memuat').waitFor({ state: 'detached' }).catch(() => {}); await p.waitForTimeout(400);
    return p;
  };
  let n = 0, p;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 3).join(' ')); if (p) await p.screenshot({ path: path.join(OUT, 'bon-ipos-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const dlg = () => p.locator('dialog[open]').last();

  p = await buka('ani.toko', 'Bunga9Sawah');
  await cek('Catatan Toko > Bon pelanggan: bawaan "Total dari iPos" (tanpa nama), lalu pelunasan total iPos', async () => {
    await bukaHalaman(p, 'Catatan Toko');
    await p.click('.tombol-catat button:has-text("Bon pelanggan")');
    assert.ok(await dlg().locator('input[value="ipos"]').isChecked(), 'bawaan total dari iPos');
    assert.ok(await dlg().getByLabel('Nama pelanggan').isHidden(), 'nama tidak diminta');
    assert.match(await dlg().innerText(), /Nama pelanggannya cukup di iPos/);
    await dlg().getByLabel('Jumlah bon').fill('150000');
    await p.screenshot({ path: path.join(OUT, 'bon-ipos-catat.png') });
    await dlg().locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan.');
    assert.strictEqual(saldo(), 150000);
    await p.click('.tombol-catat button:has-text("Bayar bon")');
    // Belum ada pelanggan atas nama: pilihan tidak ditampilkan, langsung total dari iPos
    assert.match(await dlg().innerText(), /total pelunasan bon \(piutang\)/);
    assert.ok(await dlg().getByLabel('Pelanggan').isHidden());
    await dlg().getByLabel('Jumlah dibayar').fill('50000');
    await dlg().locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan.');
    assert.strictEqual(saldo(), 100000);
    await p.locator('li.catatan:has-text("Bon baru (total iPos)")').first().waitFor();
  });
  await cek('Bon Pelanggan: kartu Bon di iPos (saldo, bulan ini, belum pernah opname) lalu opname pertama = saldo awal', async () => {
    await bukaHalaman(p, 'Bon Pelanggan');
    const k = p.locator('section.bon-ipos'); await k.waitFor();
    // Sebelum opname pertama: "Saldo awal belum diisi", bukan angka (yang bisa minus setelah pelunasan)
    assert.match(await k.innerText(), /Sisa bon menurut aplikasi\s*Saldo awal belum diisi[\s\S]*bon baru Rp150\.000 · pelunasan Rp50\.000[\s\S]*Belum pernah opname bon/);
    assert.ok(!/Saldo minus/.test(await k.innerText()));
    await p.screenshot({ path: path.join(OUT, 'bon-ipos-kartu.png'), fullPage: true });
    await k.locator('button:text-is("Opname bon")').click();
    await dlg().getByLabel('Total sisa bon (piutang) di iPos').fill('2.300.000');
    assert.match(await dlg().locator('.kotak-hasil').innerText(), /Opname pertama: angka ini menjadi saldo awal/);
    assert.ok(!/Menurut aplikasi|Selisih/.test(await dlg().locator('.kotak-hasil').innerText()), 'opname pertama tanpa angka minus/selisih');
    assert.ok(await dlg().getByLabel('Penjelasan selisih').isHidden(), 'opname pertama tanpa penjelasan');
    await dlg().locator('button:text-is("Simpan opname")').click(); await p.waitForSelector('text=Saldo awal bon disimpan.');
    assert.strictEqual(saldo(), 2300000);
  });
  await cek('opname berikutnya: selisih tampil dengan kemungkinan penyebab, penjelasan wajib, saldo disamakan dengan iPos', async () => {
    const k = p.locator('section.bon-ipos'); await k.locator('b:text-is("Rp2.300.000")').waitFor();
    await k.locator('button:text-is("Opname bon")').click();
    await dlg().getByLabel('Total sisa bon (piutang) di iPos').fill('2250000');
    assert.match(await dlg().locator('.kotak-hasil').innerText(), /Selisih\s*−Rp50\.000[\s\S]*pelunasan yang belum dicatat/);
    await dlg().locator('button:text-is("Simpan opname")').click();
    assert.ok(await dlg().isVisible(), 'penjelasan wajib');
    await dlg().getByLabel('Penjelasan selisih').fill('Pelunasan Pak Budi lupa dicatat');
    await p.screenshot({ path: path.join(OUT, 'bon-ipos-opname.png') });
    await dlg().locator('button:text-is("Simpan opname")').click(); await p.waitForSelector('text=Opname bon disimpan, selisih tercatat.');
    assert.strictEqual(saldo(), 2250000);
    await p.locator('section.bon-ipos summary:has-text("Riwayat opname bon (2")').click();
    assert.match(await p.locator('section.bon-ipos').innerText(), /Pelunasan Pak Budi lupa dicatat/);
  });

  p = await buka('rina.adm', 'Kerang8Pantai');
  await cek('Tutup Kasir: petunjuk penjualan iPos termasuk kredit, dan ringkasan bon iPos yang sudah dicatat hari ini', async () => {
    await bukaHalaman(p, 'Tutup Kasir Toko');
    const info = p.locator('.info-bon-ipos'); await info.waitFor();
    assert.match(await info.innerText(), /bon baru Rp150\.000, pelunasan Rp50\.000/);
    assert.match(await p.locator('form').first().innerText(), /Termasuk penjualan kredit \(bon\)/);
    await p.screenshot({ path: path.join(OUT, 'bon-ipos-tutup.png'), fullPage: true });
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan bon iPos lulus');
})().catch((e) => { console.error(e); process.exit(1); });
