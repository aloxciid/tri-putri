'use strict';
/* Tampilan admin per usaha: 7 kombinasi (Toko, Gym, Homestay, berpasangan, ketiganya) dan admin lama.
   Menu, pintasan, beranda, laporan, biaya, dan halaman terlarang lewat alamat langsung. Juga formulir Kelola Akun.
   Foto: tests/out/admin-unit-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const SEMUA = ['toko', 'gym', 'homestay'];
const unitHal = (k) => (/^toko/.test(k) ? 'toko' : /^gym/.test(k) ? 'gym' : /^(hs|homestay|rental)/.test(k) ? 'homestay' : '');

(async () => {
  const { m, tutup } = await mulai(8101), URL_ = 'http://localhost:8101/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), SB = 'Melati7Gunung', KB = kunci(SB, b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
  const SANDI = (u) => 'Kerang8' + u.replace(/\./g, '');
  const KOMBI = []; for (let i = 1; i < 8; i++) KOMBI.push(SEMUA.filter((u, j) => i & (1 << j)));
  const nama = (u) => 'adm.' + u.map((x) => x[0]).join('');
  const akun = KOMBI.map((u) => [nama(u), u]).concat([['adm.lama', null]]);
  for (const [u, unit] of akun) {
    const r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Admin ' + u.slice(4).toUpperCase(), role: 'admin' }, unit ? { unit } : {}), sa));
    ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(SANDI(u), u) }));
  }
  // Isi data supaya beranda dan laporan punya angka di ketiga usaha
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }], motor: [] }, sa));
  const kamar = ok(api('hsAtur', {}, sa)).kamar[0].id;
  ok(api('hsSimpan', { kamar, tamu: 'Tamu Uji', checkin: m.ctx.hariIni_(), checkout: m.ctx.geserHari_(m.ctx.hariIni_(), 1), langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tf' } }, sa));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, sa));
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 200000, bank: 'BRI', admin: 5000 }, sa));
  ['toko', 'gym', 'homestay', 'umum'].forEach((u, i) => ok(api('biayaSimpan', { tanggal: m.ctx.hariIni_(), unit: u, kategori: 'Listrik', jumlah: (i + 1) * 10000 }, sa)));

  const br = await chromium.launch();
  let n = 0, detik = 1;
  let halAkhir = null;
  const cek = async (nama, fn) => {
    try { await fn(); n++; console.log('ok   ' + nama); } catch (e) {
      console.log('GAGAL ' + nama + ': ' + e.message.split('\n')[0]);
      if (halAkhir) await halAkhir.screenshot({ path: path.join(OUT, 'admin-unit-gagal.png') }).catch(() => {});
      await br.close(); tutup(); process.exit(1);
    }
  };
  const buka = async (o) => {
    const c = await br.newContext(o || { viewport: { width: 1280, height: 800 } }), p = await c.newPage(), galat = [];
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_); halAkhir = p; return { p, c, galat };
  };
  const masuk = async (p, u, s) => {
    await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")');
    if (u === b.user) { const k = p.getByLabel(/Kode 6 angka/); await k.waitFor(); await k.fill(totp(rahasia, detik++)); await p.click('button:text-is("Masuk")'); }
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  };
  const siap = (p) => p.waitForFunction(() => document.querySelector('h1') && !/Memuat…/.test(document.getElementById('isi').textContent) && !document.querySelector('#isi .memuat'));
  const ke = async (p, k) => { await p.evaluate((x) => A.buka(x), k); await siap(p); await p.waitForTimeout(150); };
  const menu = (p) => p.$$eval('nav.samping button[data-ke]', (x) => x.map((e) => e.getAttribute('data-ke')));
  const kelas = (p, sel, daftar) => p.evaluate(([s, d]) => d.filter((k) => document.querySelector(s + '.' + k)), [sel, daftar]);

  // Admin lama (ketiga usaha) = pembanding menu lengkap admin
  let MENU_PENUH;
  await cek('admin lama tanpa pilihan usaha: menu sama seperti sebelumnya (ketiga usaha lengkap)', async () => {
    const { p, c, galat } = await buka(); await masuk(p, 'adm.lama', SANDI('adm.lama')); await siap(p);
    MENU_PENUH = await menu(p);
    SEMUA.forEach((u) => assert.ok(MENU_PENUH.some((k) => unitHal(k) === u), 'menu ' + u));
    assert.ok(MENU_PENUH.indexOf('laporan') !== -1 && MENU_PENUH.indexOf('biaya') !== -1);
    assert.deepStrictEqual(await kelas(p, 'section.unit-beranda', SEMUA), SEMUA);
    assert.match(await p.locator('.beranda-lalu').innerText(), /Laba bersih gabungan/);
    assert.strictEqual((await p.locator('.siapa span').first().innerText()).trim(), 'Admin');
    assert.deepStrictEqual(galat, []); await c.close();
  });

  for (const [u, unit] of (process.env.CEPAT ? [] : akun.slice(0, 7))) {
    await cek('admin ' + unit.join(' + ') + ': menu, beranda, laporan, biaya, dan halaman terlarang', async () => {
      const { p, c, galat } = await buka(); await masuk(p, u, SANDI(u)); await siap(p);
      const semua = unit.length === 3;
      // Menu: persis menu admin lengkap tanpa halaman usaha yang tidak dipegang
      const harap = MENU_PENUH.filter((k) => !unitHal(k) || unit.indexOf(unitHal(k)) !== -1);
      assert.deepStrictEqual(await menu(p), harap, 'menu');
      // Nama peran di samping menu
      const peran = (await p.locator('.siapa span').first().innerText()).trim();
      assert.strictEqual(peran, semua ? 'Admin' : 'Admin ' + unit.map((x) => ({ toko: 'Toko', gym: 'Gym', homestay: 'Homestay' })[x]).join(' + '));
      // Beranda: kartu hari ini dan ubin rekap hanya usaha yang dipegang; grafik pengunjung hanya kalau ada gym/homestay
      assert.deepStrictEqual(await kelas(p, 'section.unit-beranda', SEMUA), unit, 'kartu beranda');
      assert.deepStrictEqual(await kelas(p, '.rekap-beranda .ubin-laporan', SEMUA), unit, 'ubin beranda');
      assert.ok(await p.locator('.rekap-beranda .ubin-laporan.biaya').count() === 1);
      const pahlawan = await p.locator('.beranda-lalu').innerText();
      if (semua) assert.match(pahlawan, /Laba bersih gabungan/); else assert.match(pahlawan, new RegExp('Laba bersih ' + unit.join(' \\+ ')));
      const grafik = await p.locator('.beranda .grafik-batang, .beranda .grafik').count();
      if (unit.indexOf('gym') === -1 && unit.indexOf('homestay') === -1) assert.strictEqual(grafik, 0, 'grafik pengunjung untuk toko saja');
      if (u === 'adm.g') await p.screenshot({ path: path.join(OUT, 'admin-unit-beranda-gym.png') });
      // Laporan gabungan
      await ke(p, 'laporan'); await p.waitForSelector('.laporan-ringkas');
      assert.deepStrictEqual(await kelas(p, '.laporan-ringkas .ubin-laporan', SEMUA), unit, 'ubin laporan');
      const judul = await p.locator('.laporan-ringkas .pahlawan p').first().innerText();
      if (semua) assert.match(judul, /gabungan/); else assert.ok(!/gabungan/.test(judul), judul);
      const ketBiaya = await p.locator('.ubin-laporan.biaya small').innerText();
      assert.strictEqual(/umum/.test(ketBiaya), semua, 'biaya umum di ubin: ' + ketBiaya);
      await p.click('.tab-bar button:has-text("Per unit")');
      assert.deepStrictEqual(await kelas(p, '.tab-panel:not([hidden]) .unit.tiga section.kartu', SEMUA), unit, 'kartu per unit');
      assert.strictEqual(await p.locator('.tab-panel:not([hidden]) section.kartu.antar').count(), semua ? 1 : 0, 'antar unit');
      await p.click('.tab-bar button:has-text("Tahun")');
      const th = await p.$$eval('.tab-panel:not([hidden]) .tabel-tahun th', (x) => x.map((e) => e.textContent));
      const kolom = ['Bulan'].concat(unit.indexOf('toko') !== -1 ? ['Laba toko'] : [], unit.indexOf('gym') !== -1 ? ['Gym bersih'] : [], unit.indexOf('homestay') !== -1 ? ['Homestay bersih'] : [], ['Laba kotor', 'Biaya', 'Laba bersih']);
      assert.deepStrictEqual(th, kolom, 'kolom tahunan');
      if (u === 'adm.th') await p.screenshot({ path: path.join(OUT, 'admin-unit-laporan-toko-homestay.png'), fullPage: true });
      // Biaya: hanya usaha yang dipegang; Umum dan kategori bersama hanya untuk ketiganya
      await ke(p, 'biaya');
      assert.strictEqual(await p.locator('details.atur-kategori').count(), semua ? 1 : 0, 'atur kategori');
      await p.click('button:has-text("Catat biaya")');
      const pilihan = await p.$$eval('dialog input[name=unit-biaya]', (x) => x.map((e) => e.value));
      assert.deepStrictEqual(pilihan.sort(), (semua ? SEMUA.concat(['umum']) : unit).slice().sort(), 'pilihan unit biaya');
      await p.click('dialog button[aria-label="Tutup"]');
      // Halaman usaha lain lewat alamat langsung: kembali ke Beranda
      for (const k of ['toko', 'tokoAtur', 'gym', 'gymScan', 'homestay', 'hsAtur', 'rental']) {
        await ke(p, k);
        const kini = await p.evaluate(() => A.kini);
        if (unit.indexOf(unitHal(k)) === -1) assert.strictEqual(kini, 'beranda', k + ' seharusnya tertutup');
        else assert.strictEqual(kini, k, k + ' seharusnya terbuka');
        const salah = (await p.locator('#isi .galat').allInnerTexts()).filter((x) => x.trim() && !/[Kk]amera/.test(x)); // kosong = tempat pesan formulir; tes ini tanpa kamera
        assert.deepStrictEqual(salah, [], k);
      }
      assert.deepStrictEqual(galat, []); await c.close();
    });
  }

  await cek('HP 360 px, admin Gym saja: menu bawah dan beranda rapi', async () => {
    const { p, c, galat } = await buka({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await masuk(p, 'adm.g', SANDI('adm.g')); await siap(p);
    await p.screenshot({ path: path.join(OUT, 'admin-unit-hp-gym.png') });
    const lebar = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(lebar <= 360, 'halaman melebar: ' + lebar);
    await p.click('nav.bawah button[aria-label="Buka semua menu"]');
    const isi = await p.locator('nav.samping').innerText();
    assert.ok(!/Catatan Toko|Papan Kamar|Rental/.test(isi), 'menu toko/homestay muncul di HP');
    assert.deepStrictEqual(galat, []); await c.close();
  });

  await cek('Kelola Akun: pilih usaha admin, minimal satu, lencana usaha, ubah usaha', async () => {
    const { p, c, galat } = await buka({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await masuk(p, b.user, SB); await siap(p); await ke(p, 'akun');
    // Kelola akun meminta password superadmin (berlaku 10 menit)
    const konfirmasi = async () => {
      const pw = p.getByLabel('Password Anda');
      try { await pw.waitFor({ timeout: 2500 }); } catch (e) { return; }
      await pw.fill(SB); await p.click('dialog button:text-is("Lanjutkan")');
    };
    await p.click('text=Tambah akun'); const d = p.locator('dialog').first();
    const kolomUnit = d.locator('.unit-admin');
    assert.ok(await kolomUnit.isHidden(), 'staff tidak melihat pilihan usaha');
    await d.getByLabel('Peran utama').selectOption('admin');
    assert.ok(await kolomUnit.isVisible(), 'admin melihat pilihan usaha');
    assert.ok(await d.locator('.akses-tambahan:not(.unit-admin)').first().isHidden(), 'admin tidak memakai akses tambahan staff');
    assert.deepStrictEqual(await kolomUnit.locator('input:checked').evaluateAll((x) => x.map((e) => e.value)), ['toko', 'gym', 'hs-toko', 'hs-gym'], 'bawaan semuanya (homestay kedua lokasi)');
    await d.getByLabel('Nama', { exact: true }).fill('Rina'); await d.getByLabel(/^Username/).fill('rina.gym');
    for (const x of ['toko', 'gym', 'hs-toko', 'hs-gym']) await kolomUnit.locator('label[data-unit="' + x + '"]').click();
    await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=minimal satu usaha');
    await kolomUnit.locator('label:has-text("The Central Gym")').click();
    await p.screenshot({ path: path.join(OUT, 'admin-unit-form.png') });
    await d.locator('button:text-is("Simpan")').click(); await konfirmasi(); await p.locator('code.kunci').waitFor(); await p.click('dialog button[aria-label="Tutup"]');
    assert.strictEqual(m.ctx.bacaTabel_('Users').find((x) => x.username === 'rina.gym').unit, 'gym');
    const baris = p.locator('main li.akun-baris:has-text("rina.gym")'); await baris.waitFor();
    assert.deepStrictEqual(await baris.locator('.peran').allInnerTexts(), ['Admin', 'Usaha: Gym']);
    // Admin ketiga usaha tidak diberi lencana usaha
    assert.deepStrictEqual(await p.locator('main li.akun-baris:has-text("adm.tgh") .peran').allInnerTexts(), ['Admin']);
    assert.deepStrictEqual(await p.locator('main li.akun-baris:has-text("adm.th") .peran').allInnerTexts(), ['Admin', 'Usaha: Toko + Homestay']);
    await p.screenshot({ path: path.join(OUT, 'admin-unit-daftar.png') });
    // Ubah: centang tersimpan dibaca kembali, lalu tambah Homestay lokasi gym saja (seperti Staff Homestay)
    await baris.locator('button:text-is("Ubah")').click();
    assert.deepStrictEqual(await d.locator('.unit-admin input:checked').evaluateAll((x) => x.map((e) => e.value)), ['gym']);
    await d.locator('.unit-admin label[data-unit="hs-gym"]').click();
    await d.locator('button:text-is("Simpan")').click(); await konfirmasi();
    await p.waitForSelector('text=Tersimpan.');
    const rina = () => m.ctx.bacaTabel_('Users').find((x) => x.username === 'rina.gym');
    assert.deepStrictEqual([rina().unit, rina().lokasi], ['gym,homestay', 'gym']);
    await p.locator('main li.akun-baris:has-text("rina.gym") .peran.lokasi:has-text("Homestay lokasi gym")').waitFor();
    // Dibuka lagi: centangnya Gym + Homestay lokasi gym; tambah lokasi toko -> kedua homestay (lokasi kosong)
    await p.locator('main li.akun-baris:has-text("rina.gym") button:text-is("Ubah")').click();
    assert.deepStrictEqual(await d.locator('.unit-admin input:checked').evaluateAll((x) => x.map((e) => e.value)), ['gym', 'hs-gym']);
    await d.locator('.unit-admin label[data-unit="hs-toko"]').click();
    await d.locator('button:text-is("Simpan")').click(); await konfirmasi(); await p.waitForSelector('text=Tersimpan.');
    assert.deepStrictEqual([rina().unit, rina().lokasi], ['gym,homestay', '']);
    // Ganti ke staff: pilihan usaha hilang dan kolomnya dikosongkan
    await p.locator('main li.akun-baris:has-text("rina.gym") button:text-is("Ubah")').click();
    await d.getByLabel('Peran utama').selectOption('staffgym');
    assert.ok(await d.locator('.unit-admin').isHidden());
    await d.locator('button:text-is("Simpan")').click(); await konfirmasi(); await p.waitForSelector('text=Tersimpan.');
    assert.strictEqual(m.ctx.bacaTabel_('Users').find((x) => x.username === 'rina.gym').unit, '');
    assert.deepStrictEqual(galat, []); await c.close();
  });

  await br.close(); tutup();
  console.log(n + ' pengujian tampilan admin per usaha lulus');
})().catch((e) => { console.error(e); process.exit(1); });
