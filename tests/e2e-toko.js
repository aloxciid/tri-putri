'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman, bukaTab } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8097), URL_ = 'http://localhost:8097/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  // Akun disiapkan langsung lewat API supaya cepat
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  { // Staff toko yang juga memegang homestay toko (akses tambahan), dipakai di akhir tes
    const r = ok(api('buatAkun', { username: 'rina.toko', nama: 'Rina', role: 'stafftoko', akses: ['staffhomestay'], lokasi: 'toko' }, sa));
    ok(api('aktivasi', { username: 'rina.toko', kode: r.kode, kunci: kunci('Kerang8Pantai', 'rina.toko') }));
  }
  for (const [u, nama, role, sandi] of [['ani.toko', 'Ani', 'stafftoko', 'Kerang8Pantai'], ['budi.admin', 'Budi', 'admin', 'Pohon9Kelapa']]) {
    const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(sandi, u) }));
  }
  const adm = ok(api('masuk', { username: 'budi.admin', kunci: kunci('Pohon9Kelapa', 'budi.admin') })).token;
  const ga = ok(api('gymAtur', {}, adm));
  ok(api('gymSimpanAtur', { barang: ga.barang.map((x) => Object.assign({}, x, { modal: x.id === 'aqua' ? 4000 : 0 })) }, adm));
  const stokAqua = () => ok(api('gymAtur', {}, adm)).barang.find((x) => x.id === 'aqua').stok;
  const atur = ok(api('tokoAtur', {}, adm));
  ok(api('tokoSimpanAtur', { galon: atur.galon.map((g) => Object.assign({}, g, { tambah: 10 })), uangAwal: 1500000 }, adm));

  const br = await chromium.launch(), galat = [];
  const buat = async (o) => {
    const c = await br.newContext(o), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error') galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_); return p;
  };
  // Klik menu di sidebar; buka dulu kelompoknya kalau tertutup
  const nav = (p, nama) => bukaHalaman(p, nama);
  const foto = async (p, n) => {
    await p.waitForTimeout(250);
    const lebar = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(lebar <= 0, n + ' melebar ' + lebar);
    await p.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const masuk = async (p, u, s) => { await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")'); };
  const siap = (p) => p.waitForFunction(() => !/Memuat…/.test(document.getElementById('isi').textContent));
  const catat = async (p, tombol, isi) => {
    await p.click(`.tombol-catat button:has-text("${tombol}")`);
    const d = p.locator('dialog'); await d.waitFor();
    await isi(d);
    await d.locator('button:text-is("Simpan")').click(); await d.waitFor({ state: 'detached' }); await siap(p);
  };

  // ---------- Staff toko di HP ----------
  let hp = await buat({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await masuk(hp, 'ani.toko', 'Kerang8Pantai'); await hp.waitForSelector('h1:text-is("Catatan Toko")'); await siap(hp);
  assert.match(await hp.locator('.ringkas-kas .besar').innerText(), /Rp1\.500\.000/);
  await foto(hp, 't1-catatan-kosong');

  await catat(hp, 'Transfer', async (d) => { await d.getByLabel('Nominal transfer').fill('5000000'); assert.strictEqual(await d.getByLabel('Nominal transfer').inputValue(), '5.000.000');
    await d.getByLabel('Bank').selectOption('BNI'); await d.getByLabel('Biaya admin', { exact: true }).fill('30000'); await foto(hp, 't2-form-transfer'); });
  await catat(hp, 'Tarik tunai', async (d) => { await d.getByLabel('Nominal tarik tunai').fill('1000000'); await d.getByLabel('Bank').selectOption('BRI');
    await d.getByText('Gratis biaya admin').click(); await d.getByLabel('Digratiskan oleh').fill('Hana'); });
  await catat(hp, 'Galon / gas', async (d) => { await d.getByLabel('Galon / tabung').selectOption('narmada'); await d.getByLabel('Jumlah', { exact: true }).fill('2');
    assert.match(await d.locator('.total').innerText(), /Rp140\.000/); });
  await catat(hp, 'Bon pelanggan', async (d) => { await d.locator('input[value="biasa"]').check({ force: true }); await d.getByLabel('Nama pelanggan').fill('Bu Sabar'); await d.getByLabel('Jumlah bon').fill('250000'); });
  await catat(hp, 'Breakfast', async (d) => { await d.getByLabel('Nama barang').fill('Telur 1 tray'); await d.getByLabel('Harga total').fill('53000'); });
  // Minuman untuk stok gym: total terisi dari harga modal, stok gym bertambah; lalu dihapus lagi supaya hitungan berikutnya tetap
  await catat(hp, 'Minuman untuk gym', async (d) => {
    await d.getByLabel('Minuman').selectOption('aqua'); await d.getByLabel('Jumlah (dalam satuan)').fill('24');
    assert.strictEqual(await d.getByLabel('Total harga scan iPos').inputValue(), '96.000'); await foto(hp, 't22-minuman-gym');
  });
  assert.strictEqual(stokAqua(), 24);
  await hp.locator('.catatan-daftar li.catatan:has-text("Minuman untuk gym") button:text-is("Hapus")').click(); await hp.click('dialog button:text-is("Hapus")');
  await hp.waitForSelector('text=Dihapus.'); await siap(hp); assert.strictEqual(stokAqua(), 0);

  // Bayar supplier: foto besar dari kamera langsung dikecilkan
  const nota = Buffer.from(await hp.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const x = c.getContext('2d'); x.fillStyle = '#f3efe4'; x.fillRect(0, 0, 3000, 4000);
    const n = x.getImageData(0, 0, 3000, 4000); for (let i = 0; i < n.data.length; i += 4) { const r = (Math.random() - .5) * 26; n.data[i] += r; n.data[i + 1] += r; n.data[i + 2] += r; } x.putImageData(n, 0, 0);
    x.fillStyle = '#1d2b5a'; x.font = 'bold 90px sans-serif'; x.fillText('CV SUMBER REJEKI', 200, 260); x.font = '64px sans-serif';
    for (let i = 0; i < 25; i++) x.fillText(`${i + 1}. Barang ${i * 3}  x${i % 5 + 1}   ${(i * 21500 + 4000).toLocaleString('id-ID')}`, 200, 420 + i * 120);
    x.font = 'bold 90px sans-serif'; x.fillText('TOTAL 2.561.000', 200, 3600);
    const b = await new Promise((k) => c.toBlob(k, 'image/jpeg', .92)); return Array.from(new Uint8Array(await b.arrayBuffer()));
  }));
  await hp.click('.tombol-catat button:has-text("Bayar supplier")');
  const d = hp.locator('dialog');
  await d.getByLabel(/Nama supplier/).fill('CV Sumber Rejeki'); await d.getByLabel('Jumlah dibayar').fill('2561000');
  await d.locator('button:text-is("Simpan")').click(); await hp.waitForSelector('dialog >> text=Foto nota wajib');
  await d.locator('input[type=file]').first().setInputFiles({ name: 'IMG_2031.jpg', mimeType: 'image/jpeg', buffer: nota });
  await d.locator('.pratinjau img').first().waitFor({ timeout: 60000 });
  const ket = await d.locator('.pratinjau p').first().innerText(); console.log('Nota: ' + ket);
  assert.ok(Number(/menjadi (\d+) KB/.exec(ket)[1]) <= 80);
  await d.locator('.pratinjau img').first().scrollIntoViewIfNeeded(); await foto(hp, 't3-form-supplier');
  await d.locator('button:text-is("Simpan")').click(); await d.waitFor({ state: 'detached' }); await siap(hp);
  const fotoDisimpan = Object.values(m.gas.files).find((f) => f.kind === 'file' && /_nota_/.test(f.name));
  assert.ok(fotoDisimpan && fotoDisimpan.bytes.length <= 80 * 1024);

  // seharusnya = 1.500.000 + 5.030.000 − 1.000.000 + 140.000 − 250.000 − 53.000 − 2.561.000 = 2.806.000
  assert.match(await hp.locator('.ringkas-kas .besar').innerText(), /Rp2\.806\.000/);
  await hp.evaluate(() => scrollTo(0, 0)); await foto(hp, 't4-catatan-isi');
  await hp.locator('.catatan-daftar li').first().scrollIntoViewIfNeeded(); await foto(hp, 't5-daftar');
  await hp.click('text=Lihat nota'); await hp.locator('.foto-besar img').waitFor(); await foto(hp, 't6-lihat-nota'); await hp.click('dialog .dialog-kepala button');

  // Tutup kasir: hanya admin. Staff melihat keterangan, admin menutup dari HP-nya sendiri
  assert.strictEqual(await hp.locator('main button:text-is("Tutup kasir")').count(), 0); await hp.waitForSelector('text=Tutup kasir dilakukan oleh admin.');
  assert.strictEqual(await hp.locator('nav.samping button[data-ke="tokoTutup"]').count(), 0);
  const staffHp = hp;
  hp = await buat({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await masuk(hp, 'budi.admin', 'Pohon9Kelapa'); await hp.waitForSelector('text=Halo, Budi'); await nav(hp, 'Catatan Toko'); await siap(hp);
  await hp.click('main button:text-is("Tutup kasir")'); await hp.waitForSelector('h1:text-is("Tutup Kasir Toko")'); await siap(hp);
  await hp.getByLabel('Total penjualan di iPos').fill('12500000'); await hp.getByLabel('Laba di iPos').fill('1250000');
  await hp.getByLabel('Uang fisik di kasir (hasil hitung)').fill('15300000');
  assert.match(await hp.locator('.hasil-kas').innerText(), /KURANG Rp6\.000/);
  await hp.getByLabel('Disetor ke bos').fill('13000000');
  await hp.locator('.kotak-hasil').scrollIntoViewIfNeeded(); await foto(hp, 't7-tutup-kurang');
  await hp.click('main button:text-is("Tutup kasir")'); await hp.waitForSelector('text=Penjelasan selisih (wajib)');
  await hp.getByLabel('Uang fisik di kasir (hasil hitung)').fill('15306000'); assert.strictEqual(await hp.locator('.hasil-kas').innerText(), 'PAS');
  await hp.click('form button:text-is("Tutup kasir")'); await hp.click('button:text-is("Ya, tutup kasir")');
  await hp.waitForSelector('dialog >> text=Kasir sudah ditutup'); await foto(hp, 't8-hasil-tutup');
  assert.match(await hp.locator('dialog').innerText(), /Rp2\.306\.000/);
  await hp.click('dialog .dialog-kepala button'); await siap(hp);
  assert.match(await hp.locator('.ringkas-kas .besar').innerText(), /Rp2\.306\.000/);
  await hp.close(); hp = staffHp; await hp.reload(); await hp.waitForSelector('h1:text-is("Catatan Toko")'); await siap(hp);
  assert.match(await hp.locator('.ringkas-kas .besar').innerText(), /Rp2\.306\.000/);
  // Opname stok galon
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await nav(hp, 'Stok Galon'); await siap(hp); await bukaTab(hp, 'Opname');
  await hp.getByLabel('Hasil hitung Galon Narmada').fill('7'); assert.strictEqual(await hp.locator('.beda.minus').innerText(), 'Kurang 1');
  await hp.getByLabel('Hasil hitung Galon Aqua').fill('10');
  await hp.click('button:text-is("Simpan hasil opname")'); await hp.waitForSelector('text=Penjelasan selisih (wajib)');
  await hp.getByLabel('Penjelasan selisih (wajib)').fill('1 galon pecah'); await hp.locator('.opname').scrollIntoViewIfNeeded(); await foto(hp, 't16-opname');
  await hp.click('button:text-is("Simpan hasil opname")'); await hp.waitForSelector('text=Riwayat opname'); await hp.waitForSelector('.stok-daftar li'); await foto(hp, 't17-stok');
  assert.match(await hp.locator('.stok-daftar li').first().innerText(), /Stok 7/);
  // Tampilan memuat terlihat sesaat
  await hp.evaluate(() => { A.halaman.uji = { nama: 'Uji', isi: () => new Promise(() => {}) }; A.buka('uji'); });
  await hp.waitForSelector('.memuat .cincin'); await foto(hp, 't18-memuat');
  await hp.evaluate(() => { delete A.halaman.uji; A.buka('toko'); }); await siap(hp);
  await foto(hp, 't20-kepala-hp');
  // Di HP, menu dibuka dari pintasan bawah; kepala layar hanya logo dan judul
  assert.strictEqual(await hp.locator('header button').count(), 2); assert.ok(await hp.locator('header button.lonceng').isVisible()); // muat ulang dan lonceng
  // Muat ulang data tanpa memuat ulang browser: catatan baru dari HP lain langsung terlihat
  await hp.evaluate(() => { window._tanda = 'masih'; });
  const sebelumMuat = await hp.locator('.catatan-daftar li.catatan').count();
  const tokUji = ok(api('masuk', { username: 'ani.toko', kunci: kunci('Kerang8Pantai', 'ani.toko') })).token;
  const idUji = ok(api('tokoSimpan', { jenis: 'masuk', nominal: 1000, nama: 'uji muat ulang', metode: 'tunai' }, tokUji)).id;
  await hp.click('header button.muat-ulang'); await siap(hp);
  await hp.waitForFunction((n) => document.querySelectorAll('.catatan-daftar li.catatan').length === n + 1, sebelumMuat);
  assert.strictEqual(await hp.evaluate(() => window._tanda), 'masih', 'halaman browser tidak dimuat ulang');
  ok(api('tokoHapus', { id: idUji }, tokUji)); await hp.click('header button.muat-ulang'); await siap(hp);
  const kotak = await hp.locator('nav.bawah button[aria-label="Buka semua menu"]').boundingBox(), logo = await hp.locator('header img').boundingBox();
  assert.ok(kotak.x > 250 && kotak.y > 750 && logo.x < 30, 'tombol menu di kanan bawah, logo di kiri atas');
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await foto(hp, 't9-menu-staff');
  assert.ok((await hp.locator('nav.samping').boundingBox()).x <= 0, 'sidebar keluar dari kiri'); await nav(hp, 'Bon Pelanggan'); await siap(hp); await foto(hp, 't10-bon');
  await hp.click('.halaman-bon li.klik:has-text("Bu Sabar")'); const bd = hp.locator('dialog').last(); assert.match(await bd.innerText(), /Sisa bon Rp250\.000[\s\S]*Bon/);
  await foto(hp, 't10b-detail-bon'); await bd.locator('button:text-is("Bayar bon")').click(); const fb = hp.locator('dialog').last();
  assert.strictEqual(await fb.getByLabel('Pelanggan').inputValue(), 'Bu Sabar'); await fb.locator('.dialog-kepala button').click();

  // Tombol kembali HP: dialog tertutup dulu, lalu halaman sebelumnya, lalu peringatan sebelum keluar
  const judul = () => hp.locator('h1#judul').innerText();
  await hp.reload(); await hp.waitForSelector('h1:text-is("Catatan Toko")'); await siap(hp); await nav(hp, 'Bon Pelanggan'); await siap(hp);
  // Staff toko tanpa akses homestay: pintasan bawah Catatan, Bon, Galon (tanpa Kamar)
  assert.deepStrictEqual(await hp.locator('nav.bawah button').allInnerTexts(), ['Catatan', 'Bon', 'Galon', 'Menu']);
  await hp.locator('nav.bawah button:has-text("Galon")').click(); await siap(hp); assert.strictEqual(await judul(), 'Stok Galon');
  await hp.locator('nav.bawah button:has-text("Menu")').click(); await hp.waitForTimeout(250);
  await hp.goBack(); await hp.waitForTimeout(300);
  assert.ok(!(await hp.evaluate(() => document.body.classList.contains('menu'))), 'kembali menutup menu samping'); assert.strictEqual(await judul(), 'Stok Galon');
  assert.strictEqual(await hp.locator('nav.samping button[data-ke="homestay"]').count(), 0, 'menu homestay tidak ada untuk staff toko');
  await hp.goBack(); await siap(hp); assert.strictEqual(await judul(), 'Bon Pelanggan', 'kembali ke halaman sebelumnya');
  await hp.locator('nav.bawah button:has-text("Catatan")').click(); await siap(hp);
  await hp.locator('.tombol-catat button:has-text("Transfer")').click(); await hp.locator('dialog').waitFor();
  await hp.goBack(); await hp.locator('dialog').waitFor({ state: 'detached' }); assert.strictEqual(await judul(), 'Catatan Toko', 'kembali hanya menutup dialog');
  // Dialog yang ditutup lewat tombolnya tidak membuat tekan kembali sia-sia
  await hp.locator('.tombol-catat button:has-text("Transfer")').click(); await hp.locator('dialog .dialog-kepala button').click(); await hp.waitForTimeout(300);
  await hp.locator('.tombol-catat button:has-text("Rumah")').click(); await hp.locator('dialog .dialog-kepala button').click(); await hp.waitForTimeout(300);
  await hp.goBack(); await siap(hp); assert.strictEqual(await judul(), 'Bon Pelanggan');
  await hp.goBack(); await siap(hp); assert.strictEqual(await judul(), 'Catatan Toko');
  await hp.goBack(); await hp.waitForSelector('text=Tekan kembali sekali lagi untuk keluar dari aplikasi.'); assert.strictEqual(await judul(), 'Catatan Toko');
  await foto(hp, 't21-kembali');

  // Daftar dengan cari dan halaman
  const dc = await hp.evaluate(() => {
    const w = A.daftarCari({ data: Array.from({ length: 40 }, (_, i) => ({ n: 'Pelanggan ' + (i + 1) })), per: 15, cari: (x) => x.n, baris: (x) => A.h('li', x.n) });
    document.getElementById('isi').append(w);
    const awal = [w.querySelector('.halaman-nav span').textContent, w.querySelectorAll('li').length];
    w.querySelectorAll('.halaman-nav button')[1].click();
    const kedua = [w.querySelector('.halaman-nav span').textContent, w.querySelector('li').textContent];
    w.kotakCari.value = 'pelanggan 3'; w.kotakCari.dispatchEvent(new Event('input'));
    return new Promise((ok) => setTimeout(() => { ok({ awal, kedua, cari: [...w.querySelectorAll('li')].map((x) => x.textContent), nav: w.querySelector('.halaman-nav').children.length, info: w.querySelector('.jumlah-cari').textContent }); w.remove(); }, 300));
  });
  assert.deepStrictEqual(dc.awal, ['1 / 3', 15]); assert.deepStrictEqual(dc.kedua, ['2 / 3', 'Pelanggan 16']);
  assert.strictEqual(dc.cari.length, 13); assert.ok(dc.cari.every((x) => /3/.test(x)));
  assert.strictEqual(dc.nav, 0); assert.strictEqual(dc.info, '13 hasil');

  // ---------- Admin di laptop ----------
  const pc = await buat({ viewport: { width: 1366, height: 860 } });
  await masuk(pc, 'budi.admin', 'Pohon9Kelapa'); await pc.waitForSelector('text=Halo, Budi'); await foto(pc, 't11-admin-beranda');
  // Kelompok menu bisa ditutup dan dibuka, dan diingat
  // Kelompok per usaha: riwayat dan pengaturan toko ada di kelompok Toko, di bawah "Kelola"
  const riwayatMenu = pc.locator('nav.samping button[data-ke="tokoRiwayat"]'), biayaMenu = pc.locator('nav.samping button[data-ke="biaya"]');
  assert.ok(await riwayatMenu.isHidden()); assert.ok(await biayaMenu.isHidden()); await foto(pc, 't19-menu-tertutup');
  assert.deepStrictEqual(await pc.locator('nav.samping .grup-nama').allInnerTexts(), ['Toko', 'Gym', 'Homestay', 'Laporan']);
  await pc.click('nav .grup-kepala:has-text("Toko")'); assert.ok(await riwayatMenu.isVisible());
  assert.deepStrictEqual((await pc.locator('nav.samping .grup[data-grup="Toko"] .grup-isi').innerText()).split('\n').map((x) => x.trim()).filter(Boolean),
    ['Catatan harian', 'Bon pelanggan', 'Stok galon', 'KELOLA', 'Tutup kasir', 'Riwayat', 'Pengaturan']);
  await foto(pc, 't19b-menu-toko');
  await pc.click('nav .grup-kepala:has-text("Laporan")'); assert.ok(await biayaMenu.isVisible()); assert.ok(await riwayatMenu.isHidden(), 'satu kelompok terbuka: Toko tertutup saat Laporan dibuka');
  await pc.reload(); await pc.waitForSelector('nav .grup-kepala'); assert.ok(await biayaMenu.isVisible()); // diingat
  await nav(pc, 'Riwayat Toko'); await siap(pc); await pc.waitForSelector('.riwayat-hero').catch(async (e) => { await pc.screenshot({ path: require('path').join(__dirname, 'out', 'toko-riwayat-gagal.png'), fullPage: true }); throw e; }); await foto(pc, 't12-riwayat');
  await pc.click('li.klik'); await pc.waitForSelector('dialog .hasil-kas'); await foto(pc, 't13-detail');
  await pc.locator('dialog [name=alasan]').fill('Harga breakfast salah'); await pc.click('dialog >> button:text-is("Buka ulang tutup kasir")');
  await pc.locator('dialog .sandi input').fill('Pohon9Kelapa'); await pc.click('button:text-is("Lanjutkan")');
  await pc.waitForSelector('text=Tutup kasir dibuka ulang');
  await nav(pc, 'Catatan Toko'); await siap(pc); assert.strictEqual(await pc.locator('.catatan-daftar li.catatan').count(), 6);
  // Admin mengubah catatan staff: wajib alasan
  await pc.locator('.catatan-daftar li.catatan:has-text("Breakfast") button:text-is("Ubah")').click();
  await pc.locator('dialog').getByLabel('Harga total').fill('55000'); await pc.locator('dialog button:text-is("Simpan")').click();
  await pc.waitForSelector('dialog >> text=Tulis alasan'); await foto(pc, 't21-alasan');
  await pc.locator('dialog').last().getByLabel('Alasan (tercatat di log)').fill('Harga telur naik'); await pc.locator('dialog').last().locator('button:text-is("Lanjutkan")').click();
  await pc.waitForSelector('text=Tersimpan.'); assert.ok(m.ctx.bacaTabel_('Log').some((l) => /alasan: Harga telur naik/.test(l.rincian)));
  await nav(pc, 'Pengaturan Toko'); await siap(pc); await foto(pc, 't14-pengaturan');
  { // Pengaturan toko: daftar bank berupa chip, barang datang menampilkan stok akhir, baris baru bisa dibatalkan
    await bukaTab(pc, 'Pilihan di catatan'); const tb = pc.getByLabel('Tambah bank');
    await tb.fill('bri'); await tb.press('Enter'); await pc.waitForSelector('.editor-daftar .galat:text("sudah ada")');
    await tb.fill('Jago'); await tb.press('Enter'); await pc.click('button[aria-label="Hapus DANA"]');
    const chip = await pc.locator('.editor-daftar').first().locator('li span').allInnerTexts();
    assert.ok(chip.indexOf('Jago') === chip.length - 2 && chip[chip.length - 1] === 'Lainnya' && chip.indexOf('DANA') === -1, chip.join(','));
    await pc.click('button:text-is("Simpan daftar bank")'); await pc.waitForSelector('text=Pengaturan disimpan.'); await siap(pc);
    const bk = ok(api('tokoAtur', {}, adm)).bank; assert.ok(bk.includes('Jago') && !bk.includes('DANA') && bk[bk.length - 1] === 'Lainnya', bk.join(','));
    await bukaTab(pc, 'Galon dan gas'); const s0 = ok(api('tokoAtur', {}, adm)).galon.find((g) => g.id === 'cleo').stok;
    await pc.getByLabel('Barang datang Galon Cleo').fill('3');
    assert.strictEqual((await pc.locator('.galon-toko').filter({ has: pc.getByLabel('Barang datang Galon Cleo') }).locator('.stok-jadi').innerText()).trim(), '→ ' + (s0 + 3));
    const nBaris = await pc.locator('.galon-toko').count(); await pc.click('text=+ Tambah jenis galon / gas');
    assert.strictEqual(await pc.locator('.galon-toko').count(), nBaris + 1); await pc.click('button[aria-label="Batalkan jenis baru"]');
    assert.strictEqual(await pc.locator('.galon-toko').count(), nBaris); await foto(pc, 't14c-pengaturan-galon');
    await pc.click('button:text-is("Simpan galon dan gas")'); await pc.waitForSelector('text=Pengaturan disimpan.');
    assert.strictEqual(ok(api('tokoAtur', {}, adm)).galon.find((g) => g.id === 'cleo').stok, s0 + 3);
    await siap(pc); await bukaTab(pc, 'Kasir & WhatsApp'); await pc.locator('button:text-is("Coba kirim pesan tes")').waitFor(); await foto(pc, 't14d-pengaturan-kasir');
  }
  { // Pengaturan bertab di HP admin
    const hpA = await buat({ viewport: { width: 390, height: 844 } }); await masuk(hpA, 'budi.admin', 'Pohon9Kelapa'); await hpA.waitForSelector('text=Halo, Budi');
    await nav(hpA, 'Pengaturan Toko'); await siap(hpA); await hpA.locator('.tab-bar').waitFor();
    assert.strictEqual(await hpA.locator('.tab-panel:not([hidden])').count(), 1); await foto(hpA, 't14b-pengaturan-hp'); await hpA.close();
  }
  await nav(pc, 'Tutup Kasir'); await siap(pc); await pc.getByLabel('Total penjualan di iPos').fill('12500000'); await foto(pc, 't15-tutup-pc');

  // ---------- Lupa tutup kasir: jam dimajukan 2 hari ----------
  m.gas.setSekarang(new Date(Date.now() + 2 * 86400000).toISOString());
  const stafT = ok(api('masuk', { username: 'ani.toko', kunci: kunci('Kerang8Pantai', 'ani.toko') })).token;
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 100000, bank: 'BRI', admin: 0, gratis: 'bos' }, stafT));
  await pc.reload(); await masuk(pc, 'budi.admin', 'Pohon9Kelapa'); await pc.waitForSelector('section.pengingat-tutup');
  assert.match(await pc.locator('section.pengingat-tutup').innerText(), /Kasir toko belum ditutup\s*belum pernah[^\n]*\s*\d+ hari/); await foto(pc, 't23-pengingat-tutup');
  await pc.locator('section.pengingat-tutup button.perhatian-baris').first().click(); await pc.waitForSelector('h1:text-is("Tutup Kasir Toko")');
  await pc.waitForSelector('.catatan-susulan:not(.isi-lama)'); assert.match(await pc.locator('.catatan-susulan:not(.isi-lama)').innerText(), /Tutup susulan/); await foto(pc, 't24-tutup-susulan');
  { // Ganti tanggal: selama data tanggal itu dimuat, isian dan tombol dikunci dan angka lama dikosongkan
    await pc.getByLabel('Total penjualan di iPos').fill('700000');
    let lepas; const tahan = new Promise((k) => { lepas = k; });
    await pc.route('**/api', async (rt) => { if (/"aksi":"tokoHariIni"/.test(rt.request().postData() || '')) await tahan; await rt.continue(); });
    const tg = pc.getByLabel('Tanggal'); await tg.fill(await tg.getAttribute('max'));
    await pc.waitForSelector('.tanda-muat:has-text("Memuat catatan")'); await foto(pc, 't25-ganti-tanggal-memuat');
    assert.ok(await pc.locator('form button[type=submit]').isDisabled(), 'tombol tutup kasir terkunci saat memuat');
    assert.strictEqual(await pc.getByLabel('Total penjualan di iPos').inputValue(), '', 'angka tanggal lama dikosongkan');
    assert.ok(await pc.locator('.langkah').first().evaluate((e) => e.inert), 'isian terkunci saat memuat');
    lepas(); await pc.waitForSelector('.tanda-muat', { state: 'detached' });
    assert.ok(await pc.locator('form button[type=submit]').isEnabled()); assert.ok(!(await pc.locator('.langkah').first().evaluate((e) => e.inert)));
    await pc.unroute('**/api');
  }
  // Staff toko yang dicentang Staff Homestay (lokasi toko): menu Homestay dan pintasan Kamar ada
  {
    const rp = await buat({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await masuk(rp, 'rina.toko', 'Kerang8Pantai'); await rp.waitForSelector('nav.bawah button');
    assert.deepStrictEqual(await rp.locator('nav.bawah button').allInnerTexts(), ['Catatan', 'Bon', 'Kamar', 'Menu']);
    assert.ok(await rp.locator('nav.samping button[data-ke="homestay"]').count() === 1, 'menu homestay ada');
  }
  console.log('Kesalahan di konsol: ' + JSON.stringify(galat)); assert.strictEqual(galat.length, 0);
  await br.close(); tutup(); console.log('e2e toko lulus');
})().catch((e) => { console.error(e); process.exit(1); });
