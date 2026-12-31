'use strict';
/* Skenario tampilan dari dokumen skenario tes: semua halaman tiap peran di HP dan laptop, menu, pintasan, tab, internet putus.
   Hasil: tests/out/skenario-tampilan.json */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman, bukaTab } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const HASIL = {};
const cek = async (kode, fn) => {
  try { const c = await fn(); HASIL[kode] = { hasil: 'Lulus', catatan: c || '' }; console.log('ok    ' + kode); }
  catch (e) { HASIL[kode] = { hasil: 'Gagal', catatan: String(e.message).split('\n')[0].slice(0, 300) }; console.log('GAGAL ' + kode + ': ' + e.message.split('\n')[0]); }
};

(async () => {
  const { m, tutup } = await mulai(8088), URL_ = 'http://localhost:8088/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), SB = 'Melati7Gunung', KB = kunci(SB, b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
  const AKUN = [['uji.admin', 'admin', {}], ['uji.toko', 'stafftoko', {}], ['uji.gym', 'staffgym', {}], ['uji.hstoko', 'staffhomestay', { lokasi: 'toko' }], ['uji.multi', 'staffhomestay', { lokasi: 'gym', akses: ['staffgym'] }]];
  const SANDI = (u) => 'Kerang8' + u.replace('.', '');
  for (const [u, role, x] of AKUN) { const r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + u, role }, x), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(SANDI(u), u) })); }
  const adm = ok(api('masuk', { username: 'uji.admin', kunci: kunci(SANDI('uji.admin'), 'uji.admin') })).token;
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }], motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000 }] }, adm));

  const br = await chromium.launch();
  const buka = async (o) => {
    const c = await br.newContext(o), p = await c.newPage(), galat = [];
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_); return { p, c, galat };
  };
  let detik = 1;
  const masuk = async (p, u, s) => {
    await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")');
    if (u === b.user) { const k = p.getByLabel(/Kode 6 angka/); await k.waitFor(); await k.fill(totp(rahasia, detik++)); await p.click('button:text-is("Masuk")'); }
    await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  };
  const siap = (p) => p.waitForFunction(() => document.querySelector('h1') && !/Memuat…/.test(document.getElementById('isi').textContent));
  const luber = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const semuaHalaman = async (p, label) => {
    const nama = await p.evaluate(() => [...document.querySelectorAll('nav.samping button[data-ke]')].map((x) => A.halaman[x.dataset.ke] && A.halaman[x.dataset.ke].nama).filter(Boolean));
    const masalah = [];
    for (const n of nama) {
      try { await bukaHalaman(p, n); await siap(p); await p.waitForTimeout(150); const l = await luber(p); if (l > 0) masalah.push(n + ' melebar ' + l + 'px');
        // Tulisan tombol yang terpotong atau keluar dari tombolnya (layar HP sempit)
        const potong = await p.evaluate(() => [...document.querySelectorAll('main button, .tab-bar button')].filter((b) => !b.classList.contains('kolom-batang') && b.offsetParent && b.clientWidth > 0 && b.scrollWidth - b.clientWidth > 1 && getComputedStyle(b).textOverflow !== 'ellipsis').map((b) => b.innerText.trim().slice(0, 30)));
        if (potong.length) masalah.push(n + ': tombol terpotong ' + potong.join(', '));
        if (await p.locator('#pesan .roti.salah').count()) masalah.push(n + ': ' + (await p.locator('#pesan .roti.salah').innerText()));
      } catch (e) { masalah.push(n + ': ' + e.message.split('\n')[0]); }
    }
    return { jumlah: nama.length, masalah, nama };
  };

  // V-01 + S-03: semua halaman tiap peran di HP Android
  const ringkas = [];
  await cek('V-01', async () => {
    const semua = [];
    for (const [u, s] of [[b.user, SB], ...AKUN.map((a) => [a[0], SANDI(a[0])])]) {
      const { p, c, galat } = await buka({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
      await masuk(p, u, s); const r = await semuaHalaman(p, u); ringkas.push((u === b.user ? 'superadmin' : u) + ': ' + r.jumlah + ' halaman');
      HASIL['_menu_' + u] = r.nama; semua.push(...r.masalah.map((x) => u + ' / ' + x), ...galat.map((x) => u + ' / console: ' + x)); await c.close();
    }
    assert.strictEqual(semua.length, 0, semua.join('; '));
    return 'Lebar 360 px, ' + ringkas.join(', ') + '. Tidak ada halaman melebar atau pesan error.';
  });
  await cek('S-03', async () => {
    const t = HASIL['_menu_uji.toko'], g = HASIL['_menu_uji.gym'], h = HASIL['_menu_uji.hstoko'], a = HASIL['_menu_uji.admin'], s = HASIL['_menu_' + b.user];
    // Staff toko dan staff gym hanya usahanya sendiri; homestay hanya lewat akses tambahan Staff Homestay (sejak v2.18)
    assert.ok(t && !t.some((x) => /Kasir Gym|Kelola Akun|Laporan|Papan Kamar|Rental/.test(x)) && t.includes('Catatan Toko'), 'menu staff toko: ' + t);
    assert.ok(g && !g.some((x) => /Papan Kamar|Rental/.test(x)), 'staff gym tanpa akses homestay: ' + g);
    assert.ok(g && !g.some((x) => /Catatan Toko|Kelola Akun|Laporan/.test(x)), 'menu staff gym: ' + g);
    assert.ok(h && !h.some((x) => /Catatan Toko|Kasir Gym|Kelola Akun/.test(x)), 'menu staff homestay: ' + h);
    assert.ok(a && !a.some((x) => /Kelola Akun|Cek Keamanan|Arsip/.test(x)) && a.some((x) => /Laporan/.test(x)), 'menu admin: ' + a);
    assert.ok(s && s.some((x) => /Kelola Akun/.test(x)), 'menu superadmin');
    return 'Staff toko ' + t.length + ', staff gym ' + g.length + ', staff homestay ' + h.length + ', admin ' + a.length + ', superadmin ' + s.length + ' menu.';
  });
  // V-02: ukuran iPhone (mesin Chromium, bukan Safari) + tanda aplikasi layar utama
  await cek('V-02', async () => {
    const { p, c, galat } = await buka(devices['iPhone 13']);
    const meta = await p.evaluate(() => ({ cap: !!document.querySelector('meta[name="apple-mobile-web-app-capable"],meta[name="mobile-web-app-capable"]'), ikon: !!document.querySelector('link[rel="apple-touch-icon"]') }));
    assert.ok(meta.cap && meta.ikon, JSON.stringify(meta));
    await masuk(p, 'uji.hstoko', SANDI('uji.hstoko')); const r = await semuaHalaman(p); await c.close();
    assert.strictEqual(r.masalah.length + galat.length, 0, r.masalah.concat(galat).join('; '));
    return 'Ukuran layar iPhone 13 rapi dan tanda aplikasi layar utama ada. Tambahkan ke Layar Utama di Safari tetap dicek manual.';
  });
  // V-03: laptop, satu kelompok menu terbuka
  await cek('V-03', async () => {
    const { p, c, galat } = await buka({ viewport: { width: 1366, height: 768 } }); await masuk(p, 'uji.admin', SANDI('uji.admin'));
    const r = await semuaHalaman(p);
    const kepala = p.locator('nav.samping .grup-kepala'); const n = await kepala.count();
    for (let i = 0; i < n; i++) { await kepala.nth(i).click(); await p.waitForTimeout(120);
      const buka2 = await p.locator('nav.samping .grup-kepala[aria-expanded="true"]').count(); assert.ok(buka2 <= 1, 'lebih dari satu kelompok terbuka'); }
    await c.close(); assert.strictEqual(r.masalah.length + galat.length, 0, r.masalah.concat(galat).join('; '));
    return r.jumlah + ' halaman admin di 1366 px rapi; ' + n + ' kelompok menu, satu terbuka sekaligus.';
  });
  // V-04: tombol kembali HP
  await cek('V-04', async () => {
    const { p, c } = await buka({ viewport: { width: 390, height: 844 }, isMobile: true }); await masuk(p, 'uji.toko', SANDI('uji.toko'));
    const awal = await p.locator('h1').first().innerText();
    await bukaHalaman(p, 'Bon Pelanggan'); await siap(p); await p.click('button:text-is("+ Bon (total iPos)")'); await p.waitForSelector('dialog[open]');
    await p.goBack(); await p.waitForTimeout(300); assert.strictEqual(await p.locator('dialog[open]').count(), 0, 'dialog tidak tertutup');
    assert.strictEqual(await p.locator('h1').first().innerText(), 'Bon Pelanggan', 'dialog ditutup dulu, halaman tetap');
    await p.goBack(); await siap(p); await p.waitForTimeout(300); const h1 = await p.locator('h1').first().innerText(); await c.close();
    assert.strictEqual(h1, awal); return 'Kembali menutup dialog dulu, lalu kembali ke ' + awal + '.';
  });
  // V-05: pintasan bawah tiap peran
  await cek('V-05', async () => {
    const hasil = [];
    for (const [u] of AKUN) {
      const { p, c } = await buka({ viewport: { width: 390, height: 844 }, isMobile: true }); await masuk(p, u, SANDI(u));
      const t = await p.locator('nav.bawah button').allInnerTexts(); hasil.push(u + ': ' + t.map((x) => x.trim().replace(/\s+/g, ' ')).join(' | '));
      assert.ok(await p.locator('nav.bawah button[aria-label="Buka semua menu"]').count(), 'tombol Menu tidak ada untuk ' + u); await c.close();
    }
    return hasil.join('; ');
  });
  // V-06: simpan di tab kedua halaman pengaturan tetap di tab itu
  await cek('V-06', async () => {
    const { p, c } = await buka({ viewport: { width: 1280, height: 800 } }); await masuk(p, 'uji.admin', SANDI('uji.admin'));
    await bukaHalaman(p, 'Pengaturan Homestay'); await siap(p);
    const tab = p.locator('.tab-bar button'); const judul = (await tab.nth(1).innerText()).trim(); await tab.nth(1).click();
    const simpan = p.locator('button:visible').filter({ hasText: /^Simpan/ }).first(); await simpan.click(); await p.waitForTimeout(600); await siap(p);
    const aktif = (await p.locator('.tab-bar button[aria-selected="true"]').innerText()).trim(); await c.close();
    assert.strictEqual(aktif, judul); return 'Setelah simpan tetap di tab ' + judul + '.';
  });
  // V-07: lonceng pemberitahuan untuk admin setelah staff membuat reservasi
  await cek('V-07', async () => {
    const { p, c } = await buka({ viewport: { width: 390, height: 844 }, isMobile: true }); await masuk(p, 'uji.hstoko', SANDI('uji.hstoko'));
    const ad = ok(api('masuk', { username: 'uji.admin', kunci: kunci(SANDI('uji.admin'), 'uji.admin') })).token;
    const kamar = ok(api('hsPapan', {}, ad)).kamar.find((k) => k.nama === '101').id;
    ok(api('hsSimpan', { kamar, tamu: 'Tamu Lonceng', sumber: 'Booking.com', checkin: '2027-06-20', checkout: '2027-06-21' }, ad));
    await p.reload(); await p.waitForTimeout(1500);
    await p.locator('button.lonceng').click(); await siap(p); await p.waitForTimeout(400);
    const isi = await p.locator('#isi').innerText(); await c.close(); assert.ok(/Tamu Lonceng/.test(isi), 'pemberitahuan tidak muncul');
    return 'Reservasi Booking.com yang dicatat admin muncul di lonceng staff homestay lokasi itu.';
  });
  // V-08: internet putus saat menyimpan
  await cek('V-08', async () => {
    const { p, c } = await buka({ viewport: { width: 390, height: 844 }, isMobile: true }); await masuk(p, 'uji.toko', SANDI('uji.toko'));
    await bukaHalaman(p, 'Bon Pelanggan'); await siap(p); await p.click('button:text-is("+ Bon (total iPos)")'); const d = p.locator('dialog[open]');
    await d.getByLabel(/Jumlah/).first().fill('15000');
    await c.setOffline(true); await d.locator('button[type=submit], button:text-is("Simpan")').first().click(); await p.waitForTimeout(1500);
    const teks = await p.locator('#pesan, dialog[open]').allInnerTexts(); await c.setOffline(false);
    const jelas = teks.some((x) => /internet|koneksi|gagal|jaringan/i.test(x)); await d.locator('button[type=submit], button:text-is("Simpan")').first().click(); await p.waitForTimeout(1500);
    await c.close(); const adm = ok(api('masuk', { username: 'uji.admin', kunci: kunci(SANDI('uji.admin'), 'uji.admin') })).token;
    assert.ok(jelas, 'pesan gagal tidak jelas: ' + teks.join(' / ').slice(0, 150));
    const n = ok(api('tokoHariIni', {}, adm)).transaksi.filter((t) => t.cara === 'ipos' && t.jenis === 'bon' && t.nominal === 15000).length; assert.strictEqual(n, 1, 'tersimpan ' + n + ' kali');
    return 'Pesan gagal muncul saat internet mati; setelah internet kembali tersimpan satu kali.';
  });
  await cek('V-11', async () => {
    const ad = ok(api('masuk', { username: 'uji.admin', kunci: kunci(SANDI('uji.admin'), 'uji.admin') })).token;
    const k = ok(api('hsPapan', {}, ad)).kamar.find((x) => x.nama === '101').id, hari = ok(api('tokoHariIni', {}, ad)).hariIni;
    ok(api('hsSimpan', { kamar: k, tamu: 'Tamu Sempit', checkin: hari, checkout: new Date(Date.parse(hari) + 864e5).toISOString().slice(0, 10), langsungMasuk: true, bayar: { jumlah: 300000, metode: 'tunai' } }, ad));
    const grup = m.ctx.bacaTabel_('Hs_Reservasi').find((r) => r.tamu === 'Tamu Sempit').grup;
    const { p, c } = await buka({ viewport: { width: 360, height: 780 }, isMobile: true }); await masuk(p, 'uji.admin', SANDI('uji.admin'));
    await bukaHalaman(p, 'Papan Kamar'); await siap(p); await p.evaluate((g) => A.detailTamu(g), grup); await p.waitForSelector('dialog .aksi-res');
    const potong = await p.evaluate(() => [...document.querySelectorAll('dialog[open] button')].filter((b) => b.offsetParent && b.scrollWidth - b.clientWidth > 1).map((b) => b.innerText.trim()));
    const lebar = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d.scrollWidth - d.clientWidth; }); await c.close();
    assert.strictEqual(potong.length + (lebar > 0 ? 1 : 0), 0, 'terpotong: ' + potong.join(', ') + ' melebar ' + lebar);
    return 'Detail tamu di layar 360 px: tombol Check-out, Extend, Pindah kamar, Ubah, Batal tidak terpotong.';
  });
  HASIL['V-09'] = { hasil: 'Manual', catatan: 'Butuh menunggu 8 jam. Di server tiruan, sesi superadmin yang diam ditolak dan diminta masuk lagi (tes server).' };
  // V-10: tidak ada peringatan beda versi
  await cek('V-10', async () => {
    const { p, c } = await buka({ viewport: { width: 390, height: 844 } }); await masuk(p, 'uji.toko', SANDI('uji.toko')); await p.waitForTimeout(600);
    const t = await p.locator('#pesan').innerText(); await c.close(); assert.ok(!/belum di-update|Muat ulang aplikasi/.test(t), t); return 'Versi aplikasi sama dengan server; tidak ada peringatan.';
  });
  // V-10b: Code.gs belum ditempel (server versi lama) -> pesan singkat "Aplikasi belum di-update dari versi X ke Y."
  await cek('V-10b', async () => {
    const { p, c } = await buka({ viewport: { width: 390, height: 844 } });
    await p.route('**/api', async (route) => {
      const isi = route.request().postDataJSON() || {}, r = await route.fetch(), j = await r.json();
      if (isi.aksi === 'profil' && j.ok) j.data.versi = '2.28.1';
      await route.fulfill({ response: r, body: JSON.stringify(j) });
    });
    await masuk(p, 'uji.toko', SANDI('uji.toko')); await p.waitForTimeout(600);
    await p.evaluate(() => A.mulai()); const pesan = p.locator('#pesan .roti.salah'); await pesan.waitFor();
    const t = await pesan.innerText(), v = await p.evaluate(() => A.VERSI); await c.close();
    assert.strictEqual(t, 'Aplikasi belum di-update dari versi 2.28.1 ke ' + v + '.');
    return 'Server versi lama: pesan singkat "' + t + '"';
  });
  await br.close(); tutup();
  Object.keys(HASIL).filter((k) => k.startsWith('_')).forEach((k) => delete HASIL[k]);
  fs.writeFileSync(path.join(OUT, 'skenario-tampilan.json'), JSON.stringify(HASIL, null, 1));
  const n = {}; Object.values(HASIL).forEach((h) => { n[h.hasil] = (n[h.hasil] || 0) + 1; }); console.log('\nSkenario tampilan: ' + JSON.stringify(n));
  if (n.Gagal) process.exit(1); // skenario yang gagal harus menggagalkan putaran tes
})().catch((e) => { console.error(e); process.exit(1); });
