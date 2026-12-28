'use strict';
/* Scan kartu member lewat kamera: kamera palsu Chromium menayangkan video berisi QR kartu member. */
const assert = require('assert'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8095), URL_ = 'http://localhost:8095/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'dewi.gym', nama: 'Dewi', role: 'staffgym' }, sa)); ok(api('aktivasi', { username: 'dewi.gym', kode: r.kode, kunci: kunci('Kerang8Pantai', 'dewi.gym') }));
  const tg = ok(api('masuk', { username: 'dewi.gym', kunci: kunci('Kerang8Pantai', 'dewi.gym') })).token, hari = ok(api('gymHariIni', {}, tg)).hariIni;
  const anne = ok(api('gymSimpan', { nama: 'Anne Marie', kategori: 'foreigner', paket: '1m', mulai: hari, metode: 'tunai', hp: '+44 7700 900123' }, tg)).kartu;
  const budi = ok(api('gymSimpan', { nama: 'Budi', kategori: 'local', paket: '1m', mulai: hari, metode: 'tunai' }, tg)).kartu;

  // 1) Gambar QR -> video Y4M untuk kamera palsu. Kartu baru berisi "TCGYM:0001" (bukan alamat aplikasi).
  const br0 = await chromium.launch(), p0 = await br0.newPage(); await p0.goto(URL_);
  assert.strictEqual(await p0.evaluate((n) => A.isiQrKartu(n), anne.nomor), 'TCGYM:' + anne.nomor, 'isi QR kartu');
  const video = async (isi, nama) => {
    const png = await p0.evaluate((isi) => {
      const mat = QR.matriks(isi), n = mat.length, s = 10, tepi = 40, W = 640, H = 480, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.fillStyle = '#6b6b6b'; g.fillRect(0, 0, W, H); const ukuran = n * s + tepi * 2, x0 = (W - ukuran) / 2, y0 = (H - ukuran) / 2;
      g.fillStyle = '#fff'; g.fillRect(x0, y0, ukuran, ukuran); g.fillStyle = '#000';
      mat.forEach((row, y) => row.forEach((v, x) => { if (v) g.fillRect(x0 + tepi + x * s, y0 + tepi + y * s, s, s); }));
      return c.toDataURL('image/png').split(',')[1];
    }, isi);
    const pngFile = path.join(OUT, nama + '.png'), y4m = path.join(OUT, nama + '.y4m'); fs.writeFileSync(pngFile, Buffer.from(png, 'base64'));
    execFileSync('python3', ['-c', `
from PIL import Image
im = Image.open(${JSON.stringify(pngFile)}).convert('YCbCr'); W, H = im.size
y, cb, cr = im.split(); cb = cb.resize((W//2, H//2)); cr = cr.resize((W//2, H//2))
with open(${JSON.stringify(y4m)}, 'wb') as f:
    f.write(b'YUV4MPEG2 W%d H%d F10:1 Ip A1:1 C420jpeg\\n' % (W, H))
    for _ in range(20): f.write(b'FRAME\\n' + y.tobytes() + cb.tobytes() + cr.tobytes())
`]);
    return y4m;
  };
  const y4m = await video('TCGYM:' + anne.nomor, 'qr-kamera'), y4mLama = await video(URL_ + '#member-' + anne.nomor, 'qr-kamera-lama');
  await br0.close();

  // 2) Staff gym membuka Scan kartu member: kamera membaca QR, status member tampil
  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y4m] });
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] }), p = await c.newPage(), galat = [];
  p.on('console', (x) => { if (x.type() === 'error') galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message)); p.setDefaultTimeout(15000);
  await p.goto(URL_); await p.fill('[name=username]', 'dewi.gym'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('h1:text-is("Kasir Gym")');
  // Tidak ada di menu: dibuka dari tombol "Scan kartu" di Daftar member
  await bukaHalaman(p, 'Member Gym'); await p.click('button.scan-kartu'); await p.waitForSelector('h1:text-is("Scan Kartu Member")');
  assert.strictEqual(await p.locator('nav.samping button[data-ke="gymScan"]').count(), 0, 'Scan kartu member tidak ada di menu');
  assert.strictEqual(await p.locator('nav.samping button[data-ke="gymMember"]').getAttribute('aria-current'), 'page', 'Daftar member tetap ditandai');
  await p.waitForSelector('.kartu-scan', { timeout: 20000 });
  const teks = await p.locator('.kartu-scan').innerText();
  assert.match(teks, /AKTIF · sisa \d+ hari/); assert.match(teks, /Anne Marie/); assert.match(teks, /No\. 0001 · Foreigner/);
  assert.ok(await p.evaluate(() => typeof window.jsQR === 'function' || 'BarcodeDetector' in window), 'pembaca QR dimuat');
  assert.strictEqual(await p.evaluate(() => { const v = document.querySelector('.kamera-video'); return !!(v && v.srcObject); }), false, 'kamera dimatikan setelah terbaca');
  await p.screenshot({ path: path.join(OUT, 's1-scan-hasil.png') });
  // Buka detail dari hasil scan
  await p.click('button:text-is("Buka detail member")'); await p.waitForSelector('h1:text-is("Member Gym")'); await p.locator('dialog[open] .baris-hasil:has-text("Nomor member")').waitFor();
  await p.locator('dialog[open] .dialog-kepala button').click();
  // Ketik nomor (cadangan) dan nomor yang tidak ada
  await p.click('button.scan-kartu'); await p.waitForSelector('h1:text-is("Scan Kartu Member")'); await p.waitForSelector('.kartu-scan', { timeout: 20000 }); // kamera membaca lagi
  await p.click('summary:has-text("Ketik nomor member")'); await p.getByLabel('Nomor member').fill('2'); await p.click('button:text-is("Cari member")');
  await p.waitForSelector('.kartu-scan:has-text("Budi")'); assert.match(await p.locator('.kartu-scan').innerText(), /No\. 0002 · Local/);
  await p.getByLabel('Nomor member').fill('0099'); await p.click('button:text-is("Cari member")'); await p.waitForSelector('.kartu-scan:has-text("TIDAK DITEMUKAN")');
  // Meninggalkan halaman mematikan kamera
  await p.click('button:has-text("Scan lagi")'); await p.waitForFunction(() => { const v = document.querySelector('.kamera-video'); return v && v.srcObject; });
  await bukaHalaman(p, 'Kasir Gym'); await p.waitForTimeout(600);
  assert.strictEqual(await p.evaluate(() => document.querySelectorAll('video').length), 0);
  // Pesan kartu: Foreigner berbahasa Inggris, Local berbahasa Indonesia
  const pesan = await p.evaluate(async (k) => {
    const out = []; const asli = A.bagikanBerkas; A.bagikanBerkas = (b, n, t) => out.push(t);
    for (const x of k) { A.kartuMember(x); await new Promise((r) => setTimeout(r, 300)); document.querySelector('dialog[open] button.utama.lebar').click(); await new Promise((r) => setTimeout(r, 500)); document.querySelector('dialog[open] .dialog-kepala button').click(); }
    A.bagikanBerkas = asli; return out;
  }, [Object.assign({ kategori: 'foreigner' }, anne), Object.assign({ kategori: 'local' }, budi)]);
  assert.match(pesan[0], /^Hi Anne Marie, here is your The Central Gym membership card\. No\. 0001, valid until \d+ [A-Z][a-z]{2} \d{4}\. Please show this card when you visit\. Thank you!$/);
  assert.match(pesan[1], /^Halo Budi, ini kartu member The Central Gym Anda\. No\. 0002, berlaku sampai/);
  console.log(pesan.join('\n'));
  console.log('Kesalahan di konsol: ' + JSON.stringify(galat)); assert.strictEqual(galat.length, 0);
  await br.close();
  // 3) Kartu lama (berisi alamat aplikasi + #member-0001) tetap terbaca di halaman Scan kartu
  const br2 = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y4mLama] });
  const c2 = await br2.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] }), p2 = await c2.newPage(); p2.setDefaultTimeout(15000);
  await p2.goto(URL_); await p2.fill('[name=username]', 'dewi.gym'); await p2.locator('.sandi input').fill('Kerang8Pantai'); await p2.click('button:text-is("Masuk")');
  await p2.waitForSelector('h1:text-is("Kasir Gym")'); await bukaHalaman(p2, 'Member Gym'); await p2.click('button.scan-kartu');
  await p2.waitForSelector('.kartu-scan', { timeout: 20000 }); assert.match(await p2.locator('.kartu-scan').innerText(), /Anne Marie/);
  await br2.close(); tutup(); console.log('e2e scan lulus');
})().catch((e) => { console.error(e); process.exit(1); });
