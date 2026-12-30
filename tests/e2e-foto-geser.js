'use strict';
/* Foto kamar: diketuk -> satu foto besar, geser kiri/kanan (jari, tombol, panah keyboard), penunjuk "2 / 4".
   Foto: tests/out/foto-geser-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8102), URL_ = 'http://localhost:8102/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'budi.admin', nama: 'Budi', role: 'admin' }, sa)); ok(api('aktivasi', { username: 'budi.admin', kode: r.kode, kunci: kunci('Pohon9Kelapa', 'budi.admin') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000, lokasi: 'toko', tipe: 'Single Bed' }, { nama: '102', harga: 250000, lokasi: 'toko' }], motor: [] }, sa));
  const kamar = ok(api('hsAtur', {}, sa)).kamar.find((k) => k.nama === '101');

  const br = await chromium.launch();
  let n = 0;
  const cek = async (nama, fn) => { try { await fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama + ': ' + e.message.split('\n')[0]); await br.close(); tutup(); process.exit(1); } };

  // 4 foto kamar berbeda (angka besar 1-4 dan warna berbeda), lebar dan tegak
  const c0 = await br.newContext(), p0 = await c0.newPage(); await p0.goto(URL_);
  const foto = await p0.evaluate(async () => {
    const warna = ['#8a5a2b', '#2b6a8a', '#3d7a3a', '#7a3a6a'], hasil = [];
    for (let i = 0; i < 4; i++) {
      const tegak = i === 2, c = document.createElement('canvas'); c.width = tegak ? 600 : 1000; c.height = tegak ? 900 : 650;
      const x = c.getContext('2d'); x.fillStyle = warna[i]; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#fff'; x.font = 'bold 300px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), c.width / 2, c.height / 2);
      const bl = await new Promise((k) => c.toBlob(k, 'image/jpeg', .8)); const a = new Uint8Array(await bl.arrayBuffer());
      let s = ''; for (let j = 0; j < a.length; j++) s += String.fromCharCode(a[j]); hasil.push(btoa(s));
    }
    return hasil;
  });
  await c0.close();
  let ids = [];
  for (const f of foto) ids = ok(api('hsFoto', { kamar: kamar.id, foto: f }, sa)).foto;
  assert.strictEqual(ids.length, 4);

  const buka = async (o) => {
    const c = await br.newContext(o), p = await c.newPage(), galat = [];
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(25000); await p.goto(URL_);
    await p.fill('[name=username]', 'budi.admin'); await p.locator('.sandi input').fill('Pohon9Kelapa'); await p.click('button:text-is("Masuk")');
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
    await p.evaluate(() => A.buka('homestay')); await p.waitForSelector('button.kamar:has-text("101")');
    return { p, c, galat };
  };
  const galeri = (p) => p.locator('dialog.dialog-galeri');
  const hitung = (p) => galeri(p).locator('.geser-hitung').innerText();
  // Foto yang sedang tampil: slide yang paling dekat dengan posisi geser
  const tampil = (p) => p.evaluate(() => { const j = document.querySelector('dialog.dialog-galeri .geser-jalur'); return Math.round(j.scrollLeft / j.clientWidth); });
  const tunggu = async (p, teks) => { if (process.env.LACAK) console.log('  tunggu ' + teks, await p.evaluate(() => { const j = document.querySelector('dialog.dialog-galeri .geser-jalur'), e = document.querySelector('dialog.dialog-galeri .geser-hitung'); return j ? [j.scrollLeft, j.clientWidth, e && e.textContent] : null; })); await p.waitForFunction((t) => { const e = document.querySelector('dialog.dialog-galeri .geser-hitung'); return e && e.textContent === t; }, teks); await p.waitForTimeout(450); };

  await cek('HP: ketuk foto ke-2 -> satu foto besar "2 / 4"; geser ke kanan dan kiri', async () => {
    const { p, c, galat } = await buka({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.click('button.kamar:has-text("101")');
    const kecil = p.locator('dialog .galeri .foto-kecil');
    await kecil.nth(3).locator('img').waitFor(); assert.strictEqual(await kecil.count(), 4);
    await kecil.nth(1).click();
    await galeri(p).waitFor(); await tunggu(p, '2 / 4');
    assert.strictEqual(await tampil(p), 1);
    const img = galeri(p).locator('.geser-slide').nth(1).locator('img'); await img.waitFor();
    assert.ok(await img.evaluate((e) => e.complete && e.naturalWidth > 0), 'foto ke-2 tampil');
    // Hanya satu foto terlihat penuh
    const lebar = await p.evaluate(() => { const j = document.querySelector('dialog.dialog-galeri .geser-jalur'), s = j.querySelector('.geser-slide'); return [j.clientWidth, s.getBoundingClientRect().width]; });
    assert.ok(Math.abs(lebar[0] - lebar[1]) < 1, 'satu slide selebar penampil: ' + lebar);
    await p.screenshot({ path: path.join(OUT, 'foto-geser-hp.png') });
    // Layar sentuh: tombol panah tidak menutupi tepi foto
    assert.strictEqual(await galeri(p).locator('.geser-tombol:visible').count(), 0, 'tombol panah di HP');
    // Geser jari ke kiri (foto berikutnya): sentuhan sungguhan lewat protokol DevTools
    const kotak = await galeri(p).locator('.geser-jalur').boundingBox(), y = kotak.y + kotak.height / 2;
    const cdp = await c.newCDPSession(p);
    // Sapuan geser sungguhan dari browser (bukan mengubah posisi lewat kode). Chromium tanpa layar tidak menjalankan
    // sapuan sentuh pada kotak geser mana pun, jadi dipakai sapuan touchpad; di HP, geser jari adalah perilaku bawaan kotak geser.
    const sapu = async (dari, ke) => {
      await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(dari), y: Math.round(y), xDistance: Math.round(ke - dari), yDistance: 0, gestureSourceType: 'default', speed: 1200 });
    };
    await sapu(kotak.x + kotak.width * 0.85, kotak.x + kotak.width * 0.15);
    await tunggu(p, '3 / 4');
    assert.strictEqual(await tampil(p), 2);
    await galeri(p).locator('.geser-slide').nth(2).locator('img').waitFor(); // foto tegak ikut muat
    await p.screenshot({ path: path.join(OUT, 'foto-geser-hp-3.png') });
    await sapu(kotak.x + kotak.width * 0.15, kotak.x + kotak.width * 0.85); await tunggu(p, '2 / 4');
    assert.strictEqual(await tampil(p), 1);
    // Tutup: kembali ke jendela kamar
    await galeri(p).locator('.dialog-kepala button').click(); await p.waitForTimeout(200);
    assert.strictEqual(await galeri(p).count(), 0); assert.strictEqual(await p.locator('dialog[open]').count(), 1);
    assert.deepStrictEqual(galat, []); await c.close();
  });

  await cek('laptop: tombol ‹ › dan panah keyboard; di ujung tombolnya hilang', async () => {
    const { p, c, galat } = await buka({ viewport: { width: 1280, height: 800 } });
    await p.click('button.kamar:has-text("101")');
    await p.locator('dialog .galeri .foto-kecil').nth(0).click(); await galeri(p).waitFor(); await tunggu(p, '1 / 4');
    assert.ok(await galeri(p).locator('.geser-tombol.kiri').isHidden() || await galeri(p).locator('.geser-tombol.kiri').isDisabled(), 'tidak ada foto sebelum yang pertama');
    await galeri(p).locator('.geser-tombol.kanan').click(); await tunggu(p, '2 / 4');
    await p.keyboard.press('ArrowRight'); await tunggu(p, '3 / 4');
    await p.keyboard.press('ArrowRight'); await tunggu(p, '4 / 4');
    assert.strictEqual(await tampil(p), 3);
    assert.ok(await galeri(p).locator('.geser-tombol.kanan').isDisabled(), 'foto terakhir: tombol kanan mati');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); assert.strictEqual(await hitung(p), '4 / 4');
    await p.keyboard.press('ArrowLeft'); await tunggu(p, '3 / 4');
    await galeri(p).locator('.geser-tombol.kiri').click(); await tunggu(p, '2 / 4');
    await p.screenshot({ path: path.join(OUT, 'foto-geser-laptop.png') });
    // Ditekan dua kali cepat (foto masih bergeser): tetap maju dua foto, tidak ada tekanan yang hilang
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await tunggu(p, '4 / 4');
    await p.waitForTimeout(900); assert.strictEqual(await hitung(p), '4 / 4', 'tetap di foto ke-4 setelah geser selesai');
    await galeri(p).locator('.geser-tombol.kiri').click(); await galeri(p).locator('.geser-tombol.kiri').click(); await tunggu(p, '2 / 4');
    await p.waitForTimeout(900); assert.strictEqual(await hitung(p), '2 / 4');
    // Foto dimuat sekali: membuka lagi tidak meminta ke server
    const minta = []; p.on('request', (q) => { if (/\/api$/.test(q.url()) && /lihatFoto/.test(q.postData() || '')) minta.push(1); });
    await galeri(p).locator('.dialog-kepala button').click();
    await p.locator('dialog .galeri .foto-kecil').nth(3).click(); await tunggu(p, '4 / 4');
    assert.strictEqual(minta.length, 0, 'foto diambil ulang dari server');
    assert.deepStrictEqual(galat, []); await c.close();
  });

  await cek('Pengaturan Homestay: foto yang diketuk membuka penampil dengan semua foto kamar itu', async () => {
    const { p, c, galat } = await buka({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => A.buka('hsAtur')); await p.waitForSelector('.kamar-baris');
    await p.locator('.kamar-baris').first().locator('button:has-text("Foto")').click();
    await p.waitForSelector('text=4 dari 5 foto');
    await p.locator('dialog .foto-atur .foto-kecil').nth(2).click(); await tunggu(p, '3 / 4');
    assert.strictEqual(await tampil(p), 2);
    assert.deepStrictEqual(galat, []); await c.close();
  });

  await cek('satu foto saja: tanpa tombol geser dan tanpa penunjuk', async () => {
    const k2 = ok(api('hsAtur', {}, sa)).kamar.find((k) => k.nama === '102');
    ok(api('hsFoto', { kamar: k2.id, foto: foto[0] }, sa));
    const { p, c, galat } = await buka({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await p.click('button.kamar:has-text("102")'); await p.locator('dialog .galeri .foto-kecil').first().click();
    await galeri(p).locator('.geser-slide img').waitFor();
    assert.strictEqual(await galeri(p).locator('.geser-tombol, .geser-hitung').count(), 0);
    assert.deepStrictEqual(galat, []); await c.close();
  });

  await br.close(); tutup();
  console.log(n + ' pengujian foto geser lulus');
})().catch((e) => { console.error(e); process.exit(1); });
