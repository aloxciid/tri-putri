'use strict';
/* SMOKE TEST sebelum rilis: setiap halaman (dan setiap tab halaman pengaturan) dibuka oleh setiap jenis akun, di HP dan komputer.
   Diperiksa: halaman selesai dimuat tanpa pesan galat, tidak ada error di konsol, judul sesuai, tidak melebar keluar layar HP,
   dan halaman yang tidak boleh dibuka akun itu tidak ada di menu. Ringkasan: tests/out/smoke.txt */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8110), URL_ = 'http://localhost:8110/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), SB = 'Melati7Gunung', KB = kunci(SB, b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
  const SANDI = 'Kerang8Pantai';
  const AKUN = [
    ['adm.semua', { role: 'admin' }],
    ['adm.toko', { role: 'admin', unit: ['toko'] }],
    ['adm.gym', { role: 'admin', unit: ['gym'] }],
    ['adm.hs', { role: 'admin', unit: ['homestay'] }],
    ['adm.gymhs', { role: 'admin', unit: ['gym', 'homestay'], lokasi: 'gym' }],
    ['stf.toko', { role: 'stafftoko' }],
    ['stf.gym', { role: 'staffgym' }],
    ['stf.hs', { role: 'staffhomestay', lokasi: 'toko' }],
    ['stf.tokohs', { role: 'stafftoko', akses: ['staffhomestay'], lokasi: 'toko' }],
    ['stf.gymtoko', { role: 'staffgym', akses: ['stafftoko'] }]];
  for (const [u, o] of AKUN) { const r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + u }, o), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(SANDI, u) })); }

  // Data supaya halaman berisi: kamar, tamu, motor, member, catatan toko, penjualan, kas, biaya
  const hari = m.ctx.hariIni_(), besok = m.ctx.geserHari_(hari, 1);
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: '201', harga: 250000, lokasi: 'gym' }], motor: [{ nama: 'Vario', plat: 'DK 1234 AB', harga: 75000, lokasi: 'toko' }] }, sa));
  const kamar = ok(api('hsAtur', {}, sa)).kamar;
  ok(api('hsSimpan', { kamar: kamar[0].id, tamu: 'Tamu Satu', checkin: hari, checkout: besok, langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tf' } }, sa));
  ok(api('hsSimpan', { kamar: kamar[1].id, tamu: 'Tamu Dua', checkin: besok, checkout: m.ctx.geserHari_(hari, 3) }, sa));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, sa));
  ok(api('gymSimpan', { nama: 'Member Uji', kategori: 'local', paket: '1m', mulai: hari, metode: 'tunai' }, sa));
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 200000, bank: 'BRI', admin: 5000 }, sa));
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Pak Made', nominal: 35000 }, sa));
  ok(api('biayaSimpan', { tanggal: hari, unit: 'umum', kategori: 'Listrik', jumlah: 150000 }, sa));

  const br = await chromium.launch(), laporan = [];
  let jumlahHal = 0, jumlahTab = 0, detik = 1, akhir = null, sesiBos = null;
  const gagal = async (pesan) => {
    console.log('GAGAL ' + pesan);
    if (akhir) await akhir.screenshot({ path: path.join(OUT, 'smoke-gagal.png'), fullPage: true }).catch(() => {});
    await br.close(); tutup(); process.exit(1);
  };
  const siap = (p) => p.waitForFunction(() => document.querySelector('h1') && !document.querySelector('#isi .memuat') && !/Memuat…/.test(document.getElementById('isi').textContent), null, { timeout: 15000 });

  const PERANGKAT = { hp: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, komputer: { viewport: { width: 1280, height: 800 } } };
  const semua = [[b.user, null]].concat(AKUN);
  for (const [user, o] of semua) {
    for (const nm of Object.keys(PERANGKAT)) {
      // Kode 2 langkah superadmin hanya sekali pakai: perangkat kedua memakai sesi yang sudah masuk
      const pakaiSesi = user === b.user && sesiBos;
      const c = await br.newContext(Object.assign({}, PERANGKAT[nm], pakaiSesi ? { storageState: sesiBos } : {})), p = await c.newPage(), galat = [];
      akhir = p;
      p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); });
      p.on('pageerror', (e) => galat.push(e.message));
      p.setDefaultTimeout(10000);
      await p.goto(URL_);
      if (!pakaiSesi) {
      await p.fill('[name=username]', user); await p.locator('.sandi input').fill(user === b.user ? SB : SANDI); await p.click('button:text-is("Masuk")');
      if (user === b.user) { const k = p.getByLabel(/Kode 6 angka/); await k.waitFor(); await k.fill(totp(rahasia, detik++)); await p.click('button:text-is("Masuk")'); }
      }
      await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
      await siap(p);
      if (user === b.user && !sesiBos) sesiBos = await c.storageState();
      // Halaman di menu + halaman tersembunyi yang dibuka dari halaman lain
      const daftar = await p.evaluate(() => {
        const di = [...document.querySelectorAll('nav.samping button[data-ke]')].map((e) => e.getAttribute('data-ke'));
        const extra = Object.keys(A.halaman).filter((k) => A.halaman[k].sembunyi && (!A.halaman[k].induk || di.includes(A.halaman[k].induk)) && (!A.halaman[k].role || A.punya(A.halaman[k].role)));
        return [...new Set(di.concat(extra))];
      });
      const dilihat = [];
      for (const k of daftar) {
        try {
          await p.evaluate((x) => A.buka(x), k); await siap(p); await p.waitForTimeout(120);
          const info = await p.evaluate((x) => ({
            judul: document.getElementById('judul').textContent, nama: A.halaman[x].nama, kini: A.kini,
            galat: [...document.querySelectorAll('#isi .galat')].filter((e) => e.offsetParent).map((e) => e.textContent),
            lebar: document.documentElement.scrollWidth - window.innerWidth,
            tab: [...document.querySelectorAll('#isi .tab-bar button')].map((e) => e.textContent.trim())
          }), k);
          if (info.kini !== k) throw new Error('dialihkan ke ' + info.kini);
          if (info.judul !== info.nama) throw new Error('judul "' + info.judul + '"');
          info.galat = info.galat.filter((t) => !(k === 'gymScan' && /Kamera tidak ditemukan/.test(t))); // browser uji tidak punya kamera: pesan ini memang benar
          if (info.galat.length) throw new Error('pesan galat: ' + info.galat.join(' | '));
          if (nm === 'hp' && info.lebar > 1) throw new Error('melebar ' + info.lebar + ' px keluar layar HP');
          // Setiap tab halaman pengaturan
          for (let t = 0; t < info.tab.length; t++) {
            await p.locator('#isi .tab-bar button').nth(t).click(); await p.waitForTimeout(80);
            const g = await p.evaluate(() => ({ galat: [...document.querySelectorAll('#isi .galat')].filter((e) => e.offsetParent).map((e) => e.textContent), lebar: document.documentElement.scrollWidth - window.innerWidth }));
            if (g.galat.length) throw new Error('tab ' + info.tab[t] + ': ' + g.galat.join(' | '));
            if (nm === 'hp' && g.lebar > 1) throw new Error('tab ' + info.tab[t] + ' melebar ' + g.lebar + ' px');
            jumlahTab++;
          }
          if (galat.length) throw new Error('error konsol: ' + galat.join(' | '));
          dilihat.push(k); jumlahHal++;
        } catch (e) { await gagal(user + ' (' + nm + ') halaman ' + k + ': ' + e.message.split('\n')[0]); }
      }
      // Halaman yang tidak ada di menu tidak bisa dibuka lewat alamat langsung (dialihkan ke Beranda)
      const terlarang = await p.evaluate((d) => Object.keys(A.halaman).filter((k) => !d.includes(k) && k !== 'beranda' && !A.halaman[k].sembunyi), daftar);
      for (const k of terlarang) {
        await p.evaluate((x) => A.buka(x), k); await siap(p);
        if ((await p.evaluate(() => A.kini)) !== 'beranda') await gagal(user + ' (' + nm + ') bisa membuka halaman terlarang ' + k);
      }
      laporan.push(user + ' (' + (o ? o.role + (o.unit ? ' ' + o.unit : '') + (o.akses ? ' + ' + o.akses : '') : 'superadmin') + ', ' + nm + '): ' + dilihat.length + ' halaman, ' + terlarang.length + ' halaman terlarang ditolak');
      console.log('ok   ' + laporan[laporan.length - 1]);
      await c.close();
    }
  }
  fs.writeFileSync(path.join(OUT, 'smoke.txt'), laporan.join('\n') + '\n');
  await br.close(); tutup();
  console.log('smoke lulus: ' + jumlahHal + ' halaman dan ' + jumlahTab + ' tab dibuka tanpa galat (' + semua.length + ' akun x 2 perangkat)');
})().catch((e) => { console.error(e); process.exit(1); });
