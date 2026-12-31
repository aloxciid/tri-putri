'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8099), URLNYA = 'http://localhost:8099/';
  const br = await chromium.launch(), galat = [];
  const buat = async (o) => {
    const c = await br.newContext(o), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error') galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(8000); await p.goto(URLNYA); return p;
  };
  const luber = async (p, n) => { const x = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(x <= 0, n + ' melebar ' + x + 'px'); };
  // Klik menu di sidebar; buka dulu kelompoknya kalau tertutup
  const nav = (p, nama) => bukaHalaman(p, nama);
  const foto = async (p, n) => { await p.waitForTimeout(250); await luber(p, n); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
  const aktivasi = async (p, user, kode, sandi) => {
    await p.click('text=Aktivasi akun baru'); await p.fill('[name=username]', user); await p.getByLabel('Kode aktivasi').fill(kode);
    const s = p.locator('.sandi input'); await s.nth(0).fill(sandi); await s.nth(1).fill(sandi); await p.click('button:text-is("Aktifkan")');
    await p.waitForSelector('h2:text-is("Masuk ke akun Anda")');
  };
  const masuk = async (p, user, sandi) => { await p.fill('[name=username]', user); await p.locator('.sandi input').fill(sandi); await p.click('button:text-is("Masuk")'); };
  const ke = async (p, nama) => { await nav(p, nama); await p.waitForSelector(`h1:text-is("${nama}")`); await p.waitForFunction(() => !/Memuat…/.test(document.getElementById('isi').textContent)); };

  // Superadmin di HP
  const hp = await buat({ viewport: { width: 390, height: 844 } }), a = m.aktivasiLog();
  await foto(hp, '1-masuk-hp');
  await hp.click('text=Aktivasi akun baru'); await hp.fill('[name=username]', a.user); await hp.getByLabel('Kode aktivasi').fill(a.kode);
  for (const i of [0, 1]) await hp.locator('.sandi input').nth(i).fill('admin12345');
  await hp.click('button:text-is("Aktifkan")'); await hp.waitForSelector('text=Password superadmin minimal 10 karakter'); // superadmin tetap ketat (ditolak server) await foto(hp, '2-aktivasi-hp');
  await hp.click('text=Kembali ke halaman masuk');
  const SB = 'Melati7Gunung'; await aktivasi(hp, a.user, a.kode, SB); await masuk(hp, a.user, SB);
  await hp.waitForSelector('text=Superadmin wajib'); await hp.click('button:text-is("Mulai")');
  await hp.locator('dialog .sandi input').fill(SB); await hp.click('button:text-is("Lanjutkan")');
  await hp.locator('canvas.qr').screenshot({ path: path.join(OUT, 'qr.png') }); await hp.click('summary');
  const rahasia = (await hp.locator('code.kunci').innerText()).replace(/\s/g, ''); await foto(hp, '3-2langkah-hp');
  await hp.getByLabel('Kode 6 angka').fill(m.totp(rahasia)); await hp.click('button:text-is("Aktifkan")');
  await hp.waitForSelector('text=Halo, Superadmin'); await foto(hp, '4-beranda-hp');
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await foto(hp, '5-menu-hp'); await nav(hp, 'Beranda');

  // Buat akun staff
  await ke(hp, 'Kelola Akun'); await hp.click('text=Tambah akun');
  await hp.getByLabel('Nama', { exact: true }).fill('Ani <img src=x onerror=alert(1)>'); await hp.getByLabel(/^Username/).fill('ani.toko');
  await hp.click('button:text-is("Simpan")'); await hp.waitForSelector('text=tanpa simbol khusus');
  await hp.getByLabel('Nama', { exact: true }).fill('Ani'); await hp.click('button:text-is("Simpan")');
  const kode = await hp.locator('code.kunci').innerText(); await foto(hp, '6-kode-hp'); await hp.click('dialog button[aria-label="Tutup"]'); await foto(hp, '7-akun-hp');
  // Akun dengan akses tambahan: Staff Homestay yang juga Staff Gym
  await hp.click('text=Tambah akun'); const fa = hp.locator('dialog');
  await fa.getByLabel('Nama', { exact: true }).fill('Dewi'); await fa.getByLabel(/^Username/).fill('dewi.multi');
  await fa.getByLabel('Peran utama').selectOption('staffhomestay');
  assert.ok(await fa.locator('.akses-tambahan [data-peran="staffhomestay"]').isHidden(), 'peran utama tidak muncul lagi di akses tambahan');
  await fa.locator('.akses-tambahan label:has-text("Staff Gym")').click(); await fa.getByLabel('Lokasi homestay').selectOption('toko');
  await foto(hp, '17-akses-tambahan');
  await fa.locator('button:text-is("Simpan")').click(); const kodeDewi = await hp.locator('code.kunci').innerText(); await hp.click('dialog button[aria-label="Tutup"]');
  const barisDewi = hp.locator('main li.akun-baris:has-text("dewi.multi")'); await barisDewi.waitFor();
  assert.deepStrictEqual(await barisDewi.locator('.peran').allInnerTexts(), ['Staff Homestay', 'Staff Gym', 'Homestay lokasi toko']);
  for (const [n, f] of [['Log Aktivitas', '8-log-hp'], ['Arsip & Backup', '9-arsip-hp'], ['Cek Keamanan', '10-keamanan-hp'], ['Akun Saya', '11-saya-hp']]) { await ke(hp, n); await hp.waitForTimeout(400); await foto(hp, f); }
  await ke(hp, 'Akun Saya'); await hp.getByLabel('Nama tampilan').fill('Pak Bos'); await hp.click('button:text-is("Simpan nama")'); await hp.waitForSelector('text=Nama disimpan.');
  assert.strictEqual(await hp.locator('#nama-saya').textContent(), 'Pak Bos'); // menu samping di HP tersembunyi (visibility), jadi bukan innerText
  await ke(hp, 'Arsip & Backup'); await hp.locator('.kartu.latihan').scrollIntoViewIfNeeded(); await foto(hp, '16-latihan-hp');
  await hp.evaluate(() => scrollTo(0, 0)); await hp.click('text=Backup sekarang'); await hp.waitForSelector('text=dibuat.');
  await hp.reload(); await hp.waitForSelector('text=Halo, Pak Bos');

  // Staff toko di laptop: hanya unitnya sendiri
  const pc = await buat({ viewport: { width: 1280, height: 800 } }); await foto(pc, '12-masuk-pc');
  await aktivasi(pc, 'ani.toko', kode, 'Kerang8Pantai'); await masuk(pc, 'ani.toko', 'salahsekali1'); await pc.waitForSelector('text=Username atau password salah');
  await masuk(pc, 'ani.toko', 'Kerang8Pantai'); await pc.waitForSelector('h1:text-is("Catatan Toko")'); await foto(pc, '13-staff-pc');
  // Dewi: menu Gym dan Homestay terbuka, Toko tidak
  const pd = await buat({ viewport: { width: 1280, height: 800 } });
  await aktivasi(pd, 'dewi.multi', kodeDewi, 'Kerang8Pantai'); await masuk(pd, 'dewi.multi', 'Kerang8Pantai'); await pd.waitForSelector('nav.samping .grup-judul');
  const grupDewi = await pd.locator('nav.samping .grup-judul').allInnerTexts();
  assert.strictEqual(JSON.stringify(grupDewi.map((x) => x.trim().toUpperCase())), JSON.stringify(['GYM', 'HOMESTAY']));
  assert.match(await pd.locator('.siapa').innerText(), /Staff Homestay \+ Staff Gym/); await foto(pd, '18-menu-dua-peran');
  await pd.click('nav.samping button[data-ke="beranda"]'); await pd.waitForSelector('.unit-beranda');
  assert.deepStrictEqual(await pd.locator('.unit-beranda h2').allInnerTexts(), ['Gym', 'Homestay']); await foto(pd, '18b-beranda-staff');
  await pd.close();
  // Dewi resign: dinonaktifkan, hilang dari daftar utama; lalu kembali bekerja: diaktifkan lagi dengan kode baru
  await ke(hp, 'Kelola Akun'); await hp.locator('main li:has-text("dewi.multi") button:text-is("Ubah")').click();
  await hp.locator('dialog label.centang:has-text("Akun aktif") input').uncheck(); await hp.locator('dialog button:text-is("Simpan")').click();
  await hp.waitForSelector('text=Tersimpan.'); await hp.waitForSelector('main .segmen label:has-text("Nonaktif (1)")');
  assert.strictEqual(await hp.locator('main li:has-text("dewi.multi")').count(), 0, 'akun nonaktif disembunyikan');
  await hp.locator('main .segmen label:has-text("Nonaktif (1)")').click(); await hp.locator('main li:has-text("dewi.multi")').waitFor(); await foto(hp, '19-akun-nonaktif');
  await hp.locator('main li:has-text("dewi.multi") button:text-is("Aktifkan lagi")').click();
  assert.match(await hp.locator('dialog').innerText(), /Staff Homestay \+ Staff Gym · homestay lokasi toko/);
  await hp.locator('dialog button:text-is("Aktifkan lagi")').click(); await hp.locator('code.kunci').waitFor(); await hp.click('dialog button[aria-label="Tutup"]');
  await hp.locator('main li:has-text("dewi.multi")').waitFor(); assert.strictEqual(await hp.locator('main .segmen').count(), 0, 'tidak ada akun nonaktif lagi, tab disembunyikan'); assert.match(await hp.locator('main li:has-text("dewi.multi")').innerText(), /Menunggu aktivasi/);
  assert.strictEqual(await pc.locator('nav >> text=Kelola Akun').count(), 0); assert.strictEqual(await pc.locator('nav >> text=Riwayat Toko').count(), 0);
  assert.strictEqual(await pc.locator('nav >> text=Uji Kompres Foto').count(), 0);

  // Kompres foto: gambar berisik beresolusi tinggi berisi angka nota
  const besar = Buffer.from(await pc.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const x = c.getContext('2d'); x.fillStyle = '#d9d2c4'; x.fillRect(0, 0, 3000, 4000);
    const n = x.getImageData(0, 0, 3000, 4000); for (let i = 0; i < n.data.length; i += 4) { const r = (Math.random() - .5) * 24; n.data[i] += r; n.data[i + 1] += r; n.data[i + 2] += r; } x.putImageData(n, 0, 0);
    x.fillStyle = '#23304f'; x.font = '70px sans-serif'; for (let i = 0; i < 30; i++) x.fillText(`${i + 1}. Barang contoh ${i * 7}   ${(i * 13750 + 2500).toLocaleString('id-ID')}`, 200, 300 + i * 115);
    const b = await new Promise((k) => c.toBlob(k, 'image/jpeg', .9)); return Array.from(new Uint8Array(await b.arrayBuffer()));
  }));
  const hasil = await pc.evaluate(async (a) => { const r = await Foto.kompres(new File([new Uint8Array(a)], 'x.jpg', { type: 'image/jpeg' }), Foto.JENIS.nota); return { kb: Math.round(r.blob.size / 1024), asal: r.asal }; }, Array.from(besar));
  console.log('Foto: ' + JSON.stringify(hasil)); assert.ok(hasil.kb <= 80 && hasil.asal > 2e6);

  // Safari iPhone: tidak bisa membuat WebP, dan foto kamera membawa tanda putar (EXIF)
  const exif = Buffer.from('ffe1002245786966000049492a00080000000100120103000100000006000000000000000000', 'hex').subarray(0, 36);
  const putar = Buffer.concat([besar.subarray(0, 2), exif, besar.subarray(2)]);
  await pc.evaluate(() => { const t = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (f, tipe, m) { return t.call(this, f, tipe === 'image/webp' ? 'image/png' : tipe, m); }; });
  const ip = await pc.evaluate(async (a) => { const r = await Foto.kompres(new File([new Uint8Array(a)], 'x.jpg', { type: 'image/jpeg' }), { target: 80 * 1024, sisi: 1600 }); return { tipe: r.blob.type, kb: Math.round(r.blob.size / 1024), l: r.lebar, t: r.tinggi }; }, Array.from(putar));
  console.log('Tanpa WebP: ' + JSON.stringify(ip)); assert.ok(ip.tipe === 'image/jpeg' && ip.kb <= 80 && ip.l > ip.t);

  // Ganti role: staff langsung keluar
  const id = m.ctx.bacaTabel_('Users').find((u) => u.username === 'ani.toko').id; m.ctx.matikanSesi_(id);
  await nav(pc, 'Akun Saya'); await pc.waitForSelector('h2:text-is("Masuk ke akun Anda")');
  assert.strictEqual(await pc.evaluate(() => localStorage.length), 0);
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await hp.click('nav >> text=Keluar'); await hp.waitForSelector('text=Keluar dari aplikasi?'); await foto(hp, '15-keluar-hp');
  await hp.click('dialog button:text-is("Batal")'); assert.strictEqual(await hp.locator('#isi').count(), 1); // batal: tetap masuk
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await hp.click('nav >> text=Keluar'); await hp.click('dialog button:text-is("Keluar")'); await hp.waitForSelector('h2:text-is("Masuk ke akun Anda")');
  console.log('Kesalahan di konsol: ' + JSON.stringify(galat)); assert.strictEqual(galat.length, 0);
  await br.close(); tutup(); console.log('e2e lulus');
})().catch((e) => { console.error(e); process.exit(1); });
