'use strict';
/* Kejadian dari video pengguna: Rosi (menginap di 101) pindah ke 104, padahal tamu 104 (Rio) check-out hari ini dan belum
   di-check-out. Sebelumnya Rosi hilang dari papan kamar. Sekarang: daftar pindah memberi tanda dan meminta konfirmasi,
   kartu 104 menampilkan keduanya, pencarian "Rosi" menemukan 104, dan setelah Rio check-out kamar 104 milik Rosi.
   Foto: tests/out/papan-pindah-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8119), URL_ = 'http://localhost:8119/', { api, kunci, totp, ctx } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r0 = ok(api('buatAkun', { username: 'sari.hs', nama: 'Sari', role: 'staffhomestay', lokasi: 'toko' }, sa)); ok(api('aktivasi', { username: 'sari.hs', kode: r0.kode, kunci: kunci('Kerang8Pantai', 'sari.hs') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000, lokasi: 'toko' }, { nama: '104', harga: 250000, lokasi: 'toko' }], motor: [] }, sa));
  const KM = {}; ok(api('hsAtur', {}, sa)).kamar.forEach((k) => { KM[k.nama] = k.id; });
  const hari = ctx.hariIni_(), kemarin = ctx.geserHari_(hari, -1), lusa = ctx.geserHari_(hari, 2);
  // Rio menginap di 104 sejak kemarin, check-out hari ini (belum di-check-out). Rosi menginap di 101 sampai lusa.
  const gRio = ok(api('hsSimpan', { kamar: KM['104'], tamu: 'Rio Aries Santana', checkin: kemarin, checkout: hari, langsungMasuk: true, tanggal: kemarin }, sa)).grup;
  ok(api('hsSimpan', { kamar: KM['101'], tamu: 'Rosi', checkin: kemarin, checkout: lusa, langsungMasuk: true, tanggal: kemarin }, sa));
  const tabel = (t) => ctx.bacaTabel_(t);
  assert.ok(tabel('Hs_Reservasi').filter((x) => x.status === 'menginap').length === 2, 'keduanya menginap');

  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(20000); await p.goto(URL_);
  await p.fill('[name=username]', 'sari.hs'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.locator('#isi .memuat').waitFor({ state: 'detached' }).catch(() => {}); await p.waitForTimeout(400);
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: path.join(OUT, 'papan-pindah-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const dlg = () => p.locator('dialog[open]').last();
  const kartu = (no) => p.locator('.papan-kamar button.kamar').filter({ has: p.locator('.kamar-no', { hasText: new RegExp('^' + no + '$') }) });

  await cek('pindah Rosi: kamar 104 bertanda "Rio Aries Santana check-out dulu" dan meminta konfirmasi', async () => {
    await bukaHalaman(p, 'Papan Kamar'); await kartu('101').waitFor();
    await kartu('101').click(); await dlg().locator('button:text-is("Buka tamu")').click();
    await dlg().locator('button:text-is("Pindah kamar")').click();
    const tombol = dlg().locator('.pilih-kamar button:has-text("Pindah ke 104")'); await tombol.waitFor();
    assert.match(await tombol.innerText(), /Rio Aries Santana check-out dulu/);
    await dlg().getByPlaceholder(/AC rusak/).fill('Rusak');
    await p.screenshot({ path: path.join(OUT, 'papan-pindah-daftar.png') });
    await tombol.click();
    await p.locator('dialog[open] h2:has-text("Kamar 104 masih ditempati?")').waitFor();
    assert.match(await dlg().innerText(), /Rio Aries Santana check-out hari ini tapi belum di-check-out/);
    await p.screenshot({ path: path.join(OUT, 'papan-pindah-yakin.png') });
    await dlg().locator('button:text-is("Ya, pindahkan")').click();
    await p.waitForSelector('text=Pindah ke kamar 104');
  });
  await cek('papan kamar: Rosi tidak hilang. Kartu 104 menampilkan Rio (check-out) dan "Masuk hari ini: Rosi"; cari "Rosi" menemukan 104', async () => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    await bukaHalaman(p, 'Papan Kamar'); await kartu('104').waitFor();
    const t = await kartu('104').innerText();
    assert.match(t, /Rio Aries Santana/); assert.match(t, /Masuk hari ini:\s*Rosi/);
    await p.screenshot({ path: path.join(OUT, 'papan-pindah-papan.png') });
    await p.getByPlaceholder(/Cari nomor kamar/).fill('rosi');
    await kartu('104').waitFor(); assert.strictEqual(await p.locator('.papan-kamar button.kamar').count(), 1);
    await kartu('104').click();
    const isi = await dlg().innerText();
    assert.match(isi, /Masuk hari ini \(pindah kamar\), setelah Rio Aries Santana check-out/); assert.match(isi, /Rosi/);
    await p.screenshot({ path: path.join(OUT, 'papan-pindah-kamar.png') });
    await dlg().locator('.kotak-lalu button:text-is("Buka tamu")').click();
    await p.locator('dialog[open] .dialog-kepala h2:text-is("Rosi")').waitFor();
  });
  await cek('setelah Rio di-check-out, kamar 104 menampilkan Rosi menginap', async () => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    const rio = tabel('Hs_Reservasi').find((x) => x.grup === gRio && x.status === 'menginap');
    ok(api('hsBayar', { grup: gRio, jumlah: 250000, metode: 'tf' }, sa));
    const co = api('hsCheckout', { id: rio.id }, sa); assert.ok(co.ok, JSON.stringify(co));
    await bukaHalaman(p, 'Papan Kamar'); await kartu('104').waitFor();
    const t = await kartu('104').innerText();
    assert.match(t, /Rosi/); assert.ok(!/Rio Aries Santana/.test(t)); assert.ok(!/Masuk hari ini/.test(t));
    assert.match(await kartu('101').innerText(), /Kosong/);
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian papan kamar setelah pindah lulus');
})().catch((e) => { console.error(e); process.exit(1); });
