'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman, bukaTab } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8094), URL_ = 'http://localhost:8094/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  for (const [u, nama, role, sandi] of [['sari.hs', 'Sari', 'staffhomestay', 'Kerang8Pantai'], ['budi.admin', 'Budi', 'admin', 'Pohon9Kelapa']]) {
    const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(sandi, u) }));
  }

  const br = await chromium.launch(), galat = [];
  const buat = async (o) => {
    const c = await br.newContext(o), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error') galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_); return p;
  };
  const siap = (p) => p.waitForFunction(() => !/Memuat…/.test(document.getElementById('isi').textContent));
  const nav = async (p, nama) => { await bukaHalaman(p, nama); await siap(p); };
  const foto = async (p, n) => {
    await p.waitForTimeout(250);
    const lebar = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(lebar <= 0, n + ' melebar ' + lebar);
    await p.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const masuk = async (p, u, s) => { await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")'); };

  // ---------- Admin di laptop: buat kamar dan foto ----------
  const pc = await buat({ viewport: { width: 1366, height: 860 } });
  await masuk(pc, 'budi.admin', 'Pohon9Kelapa'); await pc.waitForSelector('text=Halo, Budi');
  await nav(pc, 'Papan Kamar'); await pc.waitForSelector('text=Belum ada kamar');
  await nav(pc, 'Pengaturan Homestay');
  await pc.getByLabel('Nomor awal').fill('101'); await pc.getByLabel('Nomor akhir').fill('112'); await pc.click('button:text-is("Tambahkan")');
  assert.strictEqual(await pc.locator('.kamar-baris').count(), 12);
  await pc.locator('.kamar-baris').nth(11).getByLabel('Tipe kamar').fill('Family'); await pc.locator('.kamar-baris').nth(11).getByLabel('Harga per malam').fill('450000');
  await pc.click('button:text-is("Simpan kamar")'); await pc.waitForSelector('text=Pengaturan disimpan.'); await siap(pc);
  // Layanan: tambah sewa motor 125cc
  await bukaTab(pc, 'Layanan'); await pc.click('button:has-text("Tambah layanan")'); await pc.locator('.layanan-baris').last().getByLabel('Nama layanan').fill('Sewa motor 125cc');
  await pc.locator('.layanan-baris').last().getByLabel('Harga layanan').fill('100000'); await pc.click('button:text-is("Simpan layanan")');
  await pc.waitForSelector('text=Pengaturan disimpan.'); await siap(pc);
  await pc.waitForFunction(() => document.querySelectorAll('.layanan-baris').length === 2, null, { timeout: 5000 });
  { // Reservasi & cetak: sumber pemesanan berupa chip, "Langsung" terkunci; contoh kop ikut berubah
    await bukaTab(pc, 'Reservasi'); assert.strictEqual(await pc.locator('.editor-daftar li.terkunci').innerText(), 'Langsung');
    assert.strictEqual(await pc.locator('button[aria-label="Hapus Langsung"]').count(), 0);
    const ts = pc.getByLabel('Tambah sumber pemesanan'); await ts.fill('Tiket.com'); await ts.press('Enter'); await pc.click('button[aria-label="Hapus Airbnb"]');
    await pc.click('button:text-is("Simpan sumber")'); await pc.waitForSelector('text=Pengaturan disimpan.'); await siap(pc);
    const sb = ok(api('hsAtur', {}, sa)).sumber; assert.ok(sb[0] === 'Langsung' && sb.includes('Tiket.com') && !sb.includes('Airbnb') && sb[sb.length - 1] === 'Lainnya', sb.join(','));
    await bukaTab(pc, 'Reservasi'); await pc.getByLabel('Alamat').fill('Jln. Raya Kuta, Lombok'); assert.match(await pc.locator('.contoh-kop').innerText(), /Jln\. Raya Kuta, Lombok/);
    await foto(pc, 'h2b-reservasi-cetak'); await bukaTab(pc, 'Kamar');
    assert.match(await pc.locator('.ringkas-kamar').innerText(), /12\s*kamar/);
  }
  // foto kamar 101
  const gambar = Buffer.from(await pc.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 2400, 1800); g.addColorStop(0, '#d9c7a3'); g.addColorStop(1, '#6b5a3e'); x.fillStyle = g; x.fillRect(0, 0, 2400, 1800);
    x.fillStyle = '#fff'; x.fillRect(300, 800, 1200, 500); x.fillStyle = '#8a6a3a'; x.fillRect(300, 1300, 1200, 80); x.fillStyle = '#e8eef5'; x.fillRect(1700, 300, 500, 700);
    const b = await new Promise((k) => c.toBlob(k, 'image/jpeg', .92)); return Array.from(new Uint8Array(await b.arrayBuffer()));
  }));
  await bukaTab(pc, 'Kamar'); await pc.locator('.kamar-baris').first().locator('button:has-text("Foto")').click();
  // Foto langsung tersimpan begitu dipilih, bisa beberapa sekaligus
  await pc.locator('dialog input[type=file]').setInputFiles([{ name: 'kamar.jpg', mimeType: 'image/jpeg', buffer: gambar }, { name: 'kamar2.jpg', mimeType: 'image/jpeg', buffer: gambar }]);
  await pc.waitForSelector('text=2 dari 5 foto', { timeout: 60000 });
  const ket = await pc.locator('dialog .status-foto').innerText(); console.log('Foto kamar: ' + ket); assert.ok(Number(/menjadi (\d+) KB/.exec(ket)[1]) <= 40);
  assert.strictEqual(await pc.locator('dialog .galat').count(), 0); await foto(pc, 'h1-foto-kamar');
  await pc.locator('dialog .foto-atur button:text-is("Hapus")').last().click(); await pc.locator('dialog').last().locator('button:text-is("Hapus")').click(); await pc.waitForSelector('text=1 dari 5 foto');
  await pc.click('dialog .dialog-kepala button'); await siap(pc); await foto(pc, 'h2-pengaturan');

  // ---------- Staff homestay di HP ----------
  const hp = await buat({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await masuk(hp, 'sari.hs', 'Kerang8Pantai'); await hp.waitForSelector('h1:text-is("Papan Kamar")'); await siap(hp);
  const hari = await hp.evaluate(() => A.api('hsPapan').then((d) => d.hariIni));
  const geser = (t, n) => new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  // Reservasi 1: Anna langsung check-in 3 malam di 101
  await hp.click('button:text-is("Reservasi baru")'); const d = hp.locator('dialog');
  await d.locator('label.kolom:has(> span:text-is("Kamar")) select').selectOption({ label: '101 · Rp250.000' }); await d.getByLabel('Check-out').fill(geser(hari, 3)); await d.getByLabel('Check-out').dispatchEvent('change');
  await d.getByLabel('Nama tamu').fill('Anna Schmidt'); await d.getByLabel('Nomor HP / WA').fill('+49 151 2345'); await d.getByLabel('Asal / negara (boleh kosong)').fill('Jerman');
  await d.getByText('Tamu sudah datang (langsung check-in)').click();
  assert.match(await d.locator('.kotak-hasil').innerText(), /3 malam × Rp250\.000/); await foto(hp, 'h3-reservasi');
  // Staff: sumber terkunci Langsung; ada bagian pembayaran
  assert.ok(await d.getByText('Sumber: Langsung.').isVisible()); assert.ok(await d.locator('.bayar-pesan').isVisible());
  await d.locator('.bayar-pesan .segmen label:has-text("Bayar sebagian")').click(); assert.ok(await d.getByLabel('Jumlah yang sudah dibayar').isVisible());
  await d.getByLabel('Jumlah yang sudah dibayar').fill('100000'); assert.match(await d.locator('.kotak-hasil').innerText(), /Sisa yang harus ditagih\s*Rp650\.000/);
  await d.locator('.bayar-pesan').scrollIntoViewIfNeeded(); await foto(hp, 'h17-bayar-pesan');
  await d.locator('.bayar-pesan .segmen label:has-text("Belum bayar")').click();
  await d.locator('button:text-is("Simpan reservasi")').click(); await d.waitFor({ state: 'detached' }); await siap(hp);
  // Reservasi 2: Budi di 101 mulai hari ke-3 (setelah Anna)
  ok(api('hsSimpan', { kamar: (await hp.evaluate(() => A.api('hsPapan').then((x) => x.kamar[0].id))), tamu: 'Budi Santoso', checkin: geser(hari, 3), checkout: geser(hari, 5) }, ok(api('masuk', { username: 'sari.hs', kunci: kunci('Kerang8Pantai', 'sari.hs') })).token));
  // Reservasi bentrok lewat layar: tawarkan kamar kosong
  await hp.click('button:text-is("Reservasi baru")');
  await d.locator('label.kolom:has(> span:text-is("Kamar")) select').selectOption({ label: '101 · Rp250.000' }); await d.getByLabel('Nama tamu').fill('Chen');
  assert.ok(await d.getByLabel('Alasan harga khusus').isHidden());
  await d.getByLabel('Harga per malam').fill('200000'); assert.ok(await d.getByLabel('Alasan harga khusus').isVisible());
  await d.getByLabel('Alasan harga khusus').fill('Tamu langganan'); await d.getByLabel('Alasan harga khusus').scrollIntoViewIfNeeded(); await foto(hp, 'h15-harga-khusus');
  assert.ok(await d.locator('.kamar-kosong .pilih-kamar button').count() > 0); await d.locator('.langkah').first().scrollIntoViewIfNeeded(); await foto(hp, 'h3b-kamar-kosong');
  await d.locator('button:text-is("Simpan reservasi")').click(); await d.locator('.saran').waitFor();
  await d.locator('.saran .pilih-kamar button:has-text("102")').click(); await d.locator('button:text-is("Simpan reservasi")').click(); await d.waitFor({ state: 'detached' }); await siap(hp);
  await hp.reload(); await siap(hp); await foto(hp, 'h4-papan');

  // Buka kamar 101 -> tamu -> extend (bentrok dengan Budi) -> pindah kamar
  await hp.click('.kamar:has-text("101")'); await hp.locator('dialog .galeri img').waitFor(); await foto(hp, 'h5-kamar');
  await hp.click('dialog button:text-is("Buka tamu")'); await hp.locator('dialog .hasil-kas').waitFor();
  await hp.click('dialog button:text-is("Extend")'); const ex = hp.locator('dialog').last();
  await ex.getByLabel('Tambah berapa malam?').fill('2'); await ex.locator('button:text-is("Extend")').click();
  await ex.locator('.saran').waitFor(); await foto(hp, 'h6-extend-bentrok');
  await ex.locator('.pilih-kamar button').first().click(); await hp.waitForSelector('text=pindah ke kamar');
  // Tambah biaya motor dan bayar sebagian
  const det = hp.locator('dialog').first();
  await det.locator('button:text-is("Tambah biaya")').click(); const tb = hp.locator('dialog').last();
  await tb.getByLabel('Layanan', { exact: true }).selectOption({ label: 'Sewa motor 125cc · Rp100.000/hari' });
  assert.strictEqual(await tb.getByLabel('Harga per hari').inputValue(), '100.000'); await tb.getByLabel('Berapa hari').fill('2');
  await tb.getByLabel('Keterangan (boleh kosong)').fill('DK 4321 XY'); await foto(hp, 'h14-layanan');
  await tb.locator('button:text-is("Simpan")').click(); await hp.waitForSelector('text=Biaya ditambahkan.');
  await det.locator('.hasil-kas').waitFor();
  assert.match(await det.locator('.hasil-kas').innerText(), /SISA Rp1\.450\.000/); // 3+2 malam x 250.000 + 2 hari motor 125cc
  await det.locator('button:text-is("Terima pembayaran")').click(); const by = hp.locator('dialog').last();
  await by.getByLabel('Untuk tagihan homestay').fill('1000000'); await by.locator('.segmen label:has-text("Transfer")').click();
  await by.locator('button:text-is("Simpan")').click(); await hp.waitForSelector('text=Pembayaran dicatat.');
  await hp.waitForFunction(() => /SISA Rp450\.000/.test(document.querySelector('dialog .hasil-kas') ? document.querySelector('dialog .hasil-kas').textContent : ''));
  await det.locator('.hasil-kas').scrollIntoViewIfNeeded(); await foto(hp, 'h7-tagihan');
  await hp.evaluate(() => { A.bukaWa = (n, t) => { window._wa = { n, t }; }; });
  await det.locator('button:text-is("Kirim kwitansi lewat WhatsApp")').click();
  const wa = await hp.evaluate(() => window._wa); console.log('Kwitansi WA ke ' + wa.n + ':\n' + wa.t.split('\n').slice(0, 6).join('\n'));
  assert.strictEqual(wa.n, '+49 151 2345'); assert.match(wa.t, /RECEIPT/); assert.match(wa.t, /Balance due: Rp450\.000/); assert.match(wa.t, /Sewa motor 125cc \(DK 4321 XY\)/);
  // No. paspor lewat Ubah, lalu cetak formulir tamu (seperti formulir kertas)
  assert.match(await det.innerText(), /No\. KTP \/ paspor belum diisi/);
  await det.locator('li.catatan:has-text("Kamar 101") button:text-is("Ubah")').first().click(); const ub = hp.locator('dialog').last();
  await ub.getByLabel('No. KTP / paspor').fill('c01x00t47'); await ub.locator('button:text-is("Simpan reservasi")').click(); await hp.waitForSelector('text=Reservasi disimpan.');
  await det.locator('text=No. KTP / paspor: C01X00T47').waitFor(); // detail tamu terbuka lagi setelah diubah
  await hp.evaluate(() => { window.print = () => { window._cetak = true; }; });
  await det.locator('button:text-is("Cetak formulir tamu")').click(); const pk = hp.locator('dialog').last();
  assert.ok(await pk.locator('.segmen label:has-text("F4") input').isChecked()); // awal dari pengaturan
  await pk.locator('button:text-is("Cetak")').click(); await hp.waitForFunction(() => window._cetak);
  assert.ok(await hp.locator('#cetak-formulir.kertas-f4').count());
  await hp.emulateMedia({ media: 'print' });
  const form = await hp.locator('#cetak-formulir').innerText();
  assert.match(form, /Guest Name\s*:\s*Anna Schmidt/); assert.match(form, /Nationality\s*:\s*Jerman/); assert.match(form, /No\. ID\/Passport\s*:\s*C01X00T47/);
  assert.match(form, /Guest Signature/); await hp.screenshot({ path: path.join(OUT, 'h24-formulir-tamu.png'), fullPage: true });
  await hp.emulateMedia({ media: 'screen' }); await hp.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.strictEqual(await hp.locator('#cetak-formulir').count(), 0);
  // Kwitansi tertulis (F4): tamu asing -> bahasa Inggris, dengan terbilang dan tanda tangan
  await hp.evaluate(() => { window._cetak = false; }); await det.locator('button:text-is("Cetak kwitansi")').click(); const pk2 = hp.locator('dialog').last();
  await pk2.locator('.segmen label:has-text("A5")').click(); await pk2.locator('button:text-is("Cetak")').click(); await hp.waitForFunction(() => window._cetak);
  assert.ok(await hp.locator('#cetak-formulir.kertas-a5').count());
  await hp.emulateMedia({ media: 'print' });
  const kw = await hp.locator('#cetak-formulir').innerText();
  assert.match(kw, /RECEIPT/); assert.match(kw, /Received from:\s*Anna Schmidt/); assert.match(kw, /Balance due: Rp450\.000/); assert.match(kw, /Amount in words:/i); assert.match(kw, /Received by/);
  await hp.screenshot({ path: path.join(OUT, 'h25-kwitansi.png'), fullPage: true }); // tampilan cetak memakai lebar kertas F4
  await hp.emulateMedia({ media: 'screen' }); await hp.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  // Bagikan PDF (di browser uji tidak ada menu bagikan, jadi PDF diunduh)
  await det.locator('button:text-is("Cetak kwitansi")').click(); const pk3 = hp.locator('dialog').last();
  await pk3.locator('.segmen label:has-text("A5")').click();
  const [unduhan] = await Promise.all([hp.waitForEvent('download', { timeout: 30000 }), pk3.locator('button.tombol-pdf').click()]);
  assert.strictEqual(unduhan.suggestedFilename(), 'Receipt-Anna-Schmidt.pdf');
  const berkasPdf = path.join(OUT, 'h26-kwitansi.pdf'); await unduhan.saveAs(berkasPdf);
  assert.strictEqual(fs.readFileSync(berkasPdf).slice(0, 5).toString(), '%PDF-');
  assert.strictEqual(await hp.locator('.pdf-render').count(), 0);
  const teksPdf = require('child_process').execFileSync('pdftotext', ['-layout', berkasPdf, '-']).toString();
  await det.locator('button:text-is("Cetak formulir tamu")').click(); const pk4 = hp.locator('dialog').last();
  const [unduhan2] = await Promise.all([hp.waitForEvent('download', { timeout: 30000 }), pk4.locator('button.tombol-pdf').click()]);
  assert.strictEqual(unduhan2.suggestedFilename(), 'Formulir-tamu-Anna-Schmidt.pdf'); await unduhan2.saveAs(path.join(OUT, 'h27-formulir.pdf'));
  const teksForm = require('child_process').execFileSync('pdftotext', ['-layout', path.join(OUT, 'h27-formulir.pdf'), '-']).toString();
  assert.match(teksForm, /Guest Name\s*:\s*Anna Schmidt/); assert.match(teksForm, /C01X00T47/); assert.match(teksForm, /101 -> 102/);
  assert.match(teksPdf, /RECEIPT/); assert.match(teksPdf, /Anna\s+Schmidt/); assert.match(teksPdf, /Balance due:\s+Rp450\.000/); assert.match(teksPdf, /One Million Rupiah/);
  await det.locator('.dialog-kepala button').click(); await siap(hp);

  // Menu Reservasi langsung sudah dihapus: reservasi dibuat dari tombol Reservasi baru di Papan kamar
  assert.strictEqual(await hp.evaluate(() => !!A.halaman.hsLangsung), false);
  await nav(hp, 'Papan Kamar'); await hp.click('.papan-alat button:text-is("Reservasi baru")'); await hp.locator('dialog .langkah').first().waitFor(); await foto(hp, 'h3c-reservasi-langsung'); await hp.locator('dialog .dialog-kepala button').last().click();
  await nav(hp, 'Kalender Kamar'); await hp.locator('table.kalender').waitFor(); await foto(hp, 'h8-kalender');
  await nav(hp, 'Tamu'); await foto(hp, 'h9-tamu');
  await hp.click('.segmen label:has-text("Akan datang")'); assert.match(await hp.locator('.tamu-baris').first().innerText(), /Datang/); await foto(hp, 'h9b-tamu-datang');
  await hp.click('.segmen label:has-text("Menginap")');
  // Pindah kamar sebelum check-in (Chen, ada di tab Akan datang)
  await hp.locator('.segmen label:has-text("Akan datang")').click();
  await hp.click('li.klik:has-text("Chen")'); await hp.locator('dialog .hasil-kas').waitFor();
  await hp.click('dialog button:text-is("Pindah kamar")'); const pd = hp.locator('dialog').last(); await pd.locator('.pilih-kamar button').first().waitFor();
  await pd.getByLabel('Alasan pindah').fill('Tamu minta kamar lantai bawah'); await foto(hp, 'h16-pindah');
  await pd.locator('.pilih-kamar button').first().click(); await hp.waitForSelector('text=/Pindah ke kamar 10\\d/');
  await hp.locator('dialog .dialog-kepala button').first().click(); await siap(hp);
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await foto(hp, 'h10-menu'); await hp.goBack(); await hp.waitForTimeout(300);

  // ---------- Rental motor ----------
  const admT = ok(api('masuk', { username: 'budi.admin', kunci: kunci('Pohon9Kelapa', 'budi.admin') })).token;
  ok(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000, lokasi: 'toko' }, { nama: 'Scoopy 110cc', plat: 'DR 1111 AA', harga: 100000, lokasi: 'toko' }] }, admT));
  await hp.locator('nav.bawah button:has-text("Motor")').click(); await siap(hp); await hp.waitForSelector('h1:text-is("Rental Motor")');
  assert.strictEqual(await hp.locator('.papan-motor .kamar.kosong').count(), 2); await foto(hp, 'h20-rental-papan');
  await hp.click('.papan-motor .kamar:has-text("Vario 125cc")'); const sw = hp.locator('dialog');
  await sw.locator('.segmen label:has-text("Orang luar")').click();
  await sw.getByLabel('Nama penyewa').fill('Marco Rossi'); await sw.getByLabel('Nomor HP / WA').fill('+39 333 1234'); await sw.getByLabel('Asal / negara').fill('Italy');
  const rk = sw.getByLabel('Rencana kembali'); await rk.fill(geser(hari, 3)); await rk.dispatchEvent('change');
  await sw.getByLabel('Harga per hari').fill('180000'); assert.ok(await sw.getByLabel('Alasan diskon / harga khusus').isVisible());
  await sw.getByLabel('Alasan diskon / harga khusus').fill('sewa 3 hari'); await sw.getByLabel('Jaminan (boleh kosong)').fill('Paspor');
  assert.match(await sw.locator('.kotak-hasil').innerText(), /3 hari × Rp180\.000\s*Rp540\.000/);
  await sw.locator('.bayar-pesan .segmen label:has-text("Bayar sebagian")').click(); await sw.getByLabel('Jumlah yang sudah dibayar').fill('200000');
  assert.match(await sw.locator('.kotak-hasil').innerText(), /Sisa yang harus ditagih\s*Rp340\.000/); await foto(hp, 'h21-rental-sewa');
  await sw.locator('button:text-is("Simpan sewa")').click(); await sw.waitFor({ state: 'detached' }); await siap(hp);
  const kartu = hp.locator('.papan-motor .kamar:has-text("Vario 125cc")'); assert.match(await kartu.innerText(), /Marco Rossi[\s\S]*Sisa Rp340\.000/); await foto(hp, 'h22b-rental-disewa');
  await kartu.click(); const dt = hp.locator('dialog'); await dt.locator('.hasil-kas').first().waitFor(); await foto(hp, 'h22-rental-detail');
  assert.match(await dt.innerText(), /DR 2839 GX/); assert.match(await dt.innerText(), /normal Rp200\.000/);
  await dt.locator('button:text-is("Motor kembali")').click(); const kb = hp.locator('dialog').last();
  await kb.getByLabel('Biaya lain (boleh kosong)').fill('50000'); await kb.getByLabel('Keterangan biaya lain').fill('spion pecah');
  assert.match(await kb.innerText(), /Jangan lupa kembalikan jaminan: Paspor/);
  await kb.locator('button:text-is("Simpan")').click(); await hp.waitForSelector('text=/Motor sudah kembali/');
  // dikembalikan di hari yang sama: 1 hari × 180.000 + 50.000 − DP 200.000 = 30.000
  const dt2 = hp.locator('dialog'); await dt2.locator('text=Sudah kembali').first().waitFor(); assert.match(await dt2.innerText(), /SISA Rp30\.000/);
  await hp.locator('dialog .dialog-kepala button').first().click(); await siap(hp);
  assert.strictEqual(await hp.locator('.papan-motor .kamar.kosong').count(), 2);
  // Ganti motor: penyewa tidak nyaman dengan Scoopy, diganti Vario di hari pertama
  await hp.click('.papan-motor .kamar:has-text("Scoopy 110cc")'); const s2 = hp.locator('dialog');
  await s2.locator('.segmen label:has-text("Orang luar")').click(); await s2.getByLabel('Nama penyewa').fill('Sophie');
  await s2.locator('button:text-is("Simpan sewa")').click(); await s2.waitFor({ state: 'detached' }); await siap(hp);
  await hp.click('.papan-motor .kamar:has-text("Scoopy 110cc")'); await hp.locator('dialog button:text-is("Ganti motor")').click();
  const gm = hp.locator('dialog').last(); await gm.getByLabel('Alasan ganti').fill('tidak nyaman'); assert.match(await gm.innerText(), /motornya saja yang diganti/);
  await foto(hp, 'h23-ganti-motor');
  await gm.locator('.pilih-kamar button:has-text("Vario 125cc")').click(); await hp.waitForSelector('text=/Diganti ke Vario 125cc DR 2839 GX/');
  await hp.locator('dialog .dialog-kepala button').first().click(); await siap(hp);
  assert.match(await hp.locator('.papan-motor .kamar:has-text("Vario 125cc")').innerText(), /Sophie/);
  assert.match(await hp.locator('.papan-motor .kamar:has-text("Scoopy 110cc")').innerText(), /Tersedia/);


  // ---------- Admin: kalender dan riwayat di laptop ----------
  await nav(pc, 'Kalender Kamar'); await pc.locator('table.kalender').waitFor();
  // Layar lebar: bawaan 1 bulan kalender, ada baris jumlah kamar terisi
  assert.ok(await pc.locator('table.kalender.rentang-bulan').count()); assert.ok((await pc.locator('table.kalender thead th').count()) >= 29);
  assert.match(await pc.locator('.judul-kalender').innerText(), /^[A-Z][a-z]+ \d{4}$/); await foto(pc, 'h11-kalender-pc');
  await pc.click('.alat-kalender button[aria-label="Bulan berikutnya"]'); await pc.locator('table.kalender').waitFor();
  await pc.click('.segmen label:has-text("2 minggu")'); await pc.waitForSelector('table.kalender.rentang-minggu'); assert.strictEqual(await pc.locator('table.kalender thead th').count(), 15);
  await foto(pc, 'h11b-kalender-2minggu'); await pc.click('.segmen label:has-text("1 bulan")'); await pc.waitForSelector('table.kalender.rentang-bulan');
  await nav(pc, 'Riwayat Homestay'); await pc.waitForSelector('.riwayat-hero'); await foto(pc, 'h12-riwayat');
  assert.match(await pc.locator('.riwayat-hero').innerText(), /Rp1\.200\.000/); // termasuk DP rental motor Rp200.000
  assert.match(await pc.locator('.kartu-ringkas:has-text("Hunian")').innerText(), /Okupansi/); // Jumlah tamu "Langsung" bulan ini dari server: tamu uji bisa check-in bulan depan kalau tes jalan di akhir bulan
  const langsung = await pc.evaluate(() => A.api('hsRiwayat', {}).then((r) => r.rekap.sumber_Langsung || 0));
  assert.ok(langsung >= 2, 'tamu langsung bulan ini: ' + langsung);
  assert.match(await pc.locator('.kartu-ringkas:has-text("Sumber pemesanan")').innerText(), new RegExp('Langsung\\s*' + langsung + ' tamu'));
  await nav(pc, 'Papan Kamar'); await foto(pc, 'h13-papan-pc');

  // ---------- Admin memasukkan booking Traveloka yang sudah lunas: staff mendapat pemberitahuan ----------
  await pc.click('button:text-is("Reservasi baru")'); const rd = pc.locator('dialog');
  await rd.locator('label.kolom:has(> span:text-is("Kamar")) select').selectOption({ index: 6 });
  const ci = rd.getByLabel('Check-in', { exact: true }); await ci.fill(geser(hari, 10)); await ci.dispatchEvent('change');
  await rd.getByLabel('Nama tamu').fill('Simon Rossi'); await rd.getByLabel('Sumber pemesanan').selectOption('Traveloka');
  await rd.locator('.bayar-pesan .segmen label:has-text("Sudah lunas")').click();
  assert.ok(await rd.locator('.bayar-pesan .segmen label:has-text("Lewat aplikasi") input').isChecked());
  assert.match(await rd.locator('.kotak-hasil').innerText(), /Sisa yang harus ditagih\s*Lunas/); await rd.locator('.bayar-pesan').scrollIntoViewIfNeeded(); await foto(pc, 'h18-booking-ota');
  await rd.locator('button:text-is("Simpan reservasi")').click(); await rd.waitFor({ state: 'detached' }); await siap(pc);
  await hp.reload(); await siap(hp); await hp.waitForSelector('#lencana:not([hidden])'); assert.strictEqual(await hp.locator('#lencana').innerText(), '1');
  await hp.click('header button.lonceng'); await hp.waitForSelector('h1:text-is("Pemberitahuan")'); await siap(hp);
  assert.match(await hp.locator('main li').first().innerText(), /Simon Rossi.*Sudah lunas lewat Traveloka/s); assert.ok(await hp.locator('#lencana').isHidden());
  await foto(hp, 'h19-pemberitahuan');
  await hp.locator('main li.klik').first().click(); await hp.locator('dialog .hasil-kas').waitFor(); assert.strictEqual(await hp.locator('dialog .hasil-kas').innerText(), 'LUNAS');
  await hp.locator('dialog .dialog-kepala button').first().click();

  { // Reservasi tanpa centang "tamu sudah datang": check-in langsung dari jendela kamar di Papan Kamar
    const ts = ok(api('masuk', { username: 'sari.hs', kunci: kunci('Kerang8Pantai', 'sari.hs') })).token, pp = ok(api('hsPapan', {}, ts));
    const kosong = pp.kamar.find((k) => !pp.reservasi.some((r) => r.kamar === k.id && r.status !== 'batal' && r.checkin <= pp.hariIni && r.checkout > pp.hariIni));
    ok(api('hsSimpan', { kamar: kosong.id, tamu: 'Tamu Lupa Centang', checkin: pp.hariIni, checkout: new Date(Date.parse(pp.hariIni) + 864e5).toISOString().slice(0, 10) }, ts));
    const g = await buat({ viewport: { width: 360, height: 780 } }); await masuk(g, 'sari.hs', 'Kerang8Pantai'); await g.waitForSelector('h1:text-is("Papan Kamar")'); await siap(g);
    await g.locator('button.kamar.datang', { hasText: kosong.nama }).first().click();
    await g.locator('dialog button:text-is("Check-in sekarang")').click(); await g.locator('dialog').last().getByLabel('No. KTP / paspor (boleh kosong)').fill('b1234567');
    await foto(g, 'h20-checkin-dari-kamar'); await g.locator('dialog').last().locator('button:text-is("Check-in")').click(); await g.waitForSelector('text=Check-in tercatat');
    const r = m.ctx.bacaTabel_('Hs_Reservasi').find((x) => x.tamu === 'Tamu Lupa Centang'); assert.strictEqual(r.status, 'menginap'); assert.strictEqual(r.identitas, 'B1234567');
    await g.close();
  }
  console.log('Kesalahan di konsol: ' + JSON.stringify(galat)); assert.strictEqual(galat.length, 0);
  await br.close(); tutup(); console.log('e2e homestay lulus');
})().catch((e) => { console.error(e.message.split('\n').slice(0, 3).join('\n')); process.exit(1); });
