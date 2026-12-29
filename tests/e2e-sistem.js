'use strict';
/* Pengaturan Sistem (email teknis, status otomatis, ruang Drive, batas angka), Hitung ulang rekap, dan Cek Keamanan di HP.
   Foto: tests/out/sistem-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8104), URL_ = 'http://localhost:8104/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), SB = 'Melati7Gunung', KB = kunci(SB, b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
  m.ctx.PEMICU.forEach((p) => m.ctx.catatJalan_(p[0], true));
  m.gas.ruangDrive.pakai = 6e9; m.gas.ruangDrive.batas = 15e9;

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), galat = [];
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(10000); await p.goto(URL_);
  await p.fill('[name=username]', b.user); await p.locator('.sandi input').fill(SB); await p.click('button:text-is("Masuk")');
  const k = p.getByLabel(/Kode 6 angka/); await k.waitFor(); await k.fill(totp(rahasia, 1)); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  let n = 0;
  const cek = async (nama, fn) => { try { await fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama + ': ' + e.message.split('\n')[0]); await p.screenshot({ path: path.join(OUT, 'sistem-gagal.png') }); await br.close(); tutup(); process.exit(1); } };
  const siap = () => p.waitForFunction(() => document.querySelector('h1') && !document.querySelector('#isi .memuat'));
  const ke = async (kunci) => { await p.evaluate((x) => A.buka(x), kunci); await siap(); await p.waitForTimeout(150); };
  const konfirmasi = async () => { const pw = p.getByLabel('Password Anda'); try { await pw.waitFor({ timeout: 2500 }); } catch (e) { return; } await pw.fill(SB); await p.click('dialog button:text-is("Lanjutkan")'); };

  await cek('menu Sistem punya Pengaturan Sistem (khusus superadmin)', async () => {
    assert.strictEqual(await p.locator('nav.samping button[data-ke="sistem"]').count(), 1);
  });

  await cek('Pengaturan Sistem: status 6 pemicu, ruang Drive, isian email dengan petunjuk email pemilik', async () => {
    await ke('sistem'); await p.locator('.sistem-email').waitFor();
    assert.strictEqual(await p.locator('.sistem-status li.cek-baris').count(), 6);
    assert.strictEqual(await p.locator('.sistem-status li.cek-baris.gagal').count(), 0);
    assert.match(await p.locator('.ruang-drive').innerText(), /40% terpakai[\s\S]*6 dari 15 GB/);
    assert.strictEqual(await p.getByLabel('Alamat email').getAttribute('placeholder'), 'pemilik@contoh.test');
    await p.screenshot({ path: path.join(OUT, 'sistem-hp.png'), fullPage: true });
    const lebar = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(lebar <= 390, 'melebar: ' + lebar);
  });

  await cek('simpan email teknis (minta password), lalu kirim email uji ke alamat itu', async () => {
    await p.getByLabel('Alamat email').fill('bukan email'); await p.click('button:text-is("Simpan email")'); await konfirmasi(); // password diminta dulu
    await p.waitForSelector('text=Alamat email tidak valid.');
    await p.getByLabel('Alamat email').fill('teknis@contoh.test'); await p.click('button:text-is("Simpan email")'); await konfirmasi();
    await p.waitForSelector('text=Email teknis disimpan.'); await siap();
    assert.strictEqual(await p.getByLabel('Alamat email').inputValue(), 'teknis@contoh.test');
    const a = m.gas.surat.length; await p.click('button:text-is("Kirim email uji")');
    await p.locator('dialog:has-text("Email uji terkirim")').waitFor(); assert.match(await p.locator('dialog').last().innerText(), /teknis@contoh\.test[\s\S]*Spam/);
    assert.strictEqual(m.gas.surat.length, a + 1); assert.strictEqual(m.gas.surat[a].to, 'teknis@contoh.test');
    await p.locator('dialog .dialog-kepala button').last().click(); await siap();
    await p.locator('.status-email:has-text("Email terakhir terkirim")').waitFor();
  });

  await cek('email uji ditolak Google (izin belum diberikan): jendela menjelaskan pesan dan cara memperbaikinya; status merah di halaman', async () => {
    const asli = m.ctx.MailApp.sendEmail;
    m.ctx.MailApp.sendEmail = () => { throw new Error('You do not have permission to call MailApp.sendEmail'); };
    try {
      await p.click('button:text-is("Kirim email uji")');
      await p.locator('dialog:has-text("Email uji gagal")').waitFor();
      assert.match(await p.locator('dialog').last().innerText(), /Google menolak[\s\S]*fungsi setup/);
      await p.screenshot({ path: path.join(OUT, 'sistem-email-gagal.png') });
      await p.locator('dialog .dialog-kepala button').last().click(); await siap();
      await p.locator('.status-email.galat:has-text("GAGAL")').waitFor();
    } finally { m.ctx.MailApp.sendEmail = asli; }
    await p.click('button:text-is("Kirim email uji")'); await p.locator('dialog:has-text("Email uji terkirim")').waitFor();
    await p.locator('dialog .dialog-kepala button').last().click();
  });

  await cek('batas angka: ubah pengeluaran kas maksimal jadi Rp10.000.000; nilai tidak masuk akal ditolak', async () => {
    const kas = p.getByLabel('Pengeluaran kas paling banyak (Rp)');
    assert.strictEqual(await kas.inputValue(), '5.000.000');
    await p.getByLabel('Bonus member oleh staff (hari)').fill('40'); await p.click('button:text-is("Simpan batas")'); await konfirmasi();
    await p.waitForSelector('text=tidak boleh lebih besar');
    await p.getByLabel('Bonus member oleh staff (hari)').fill('2'); await kas.fill('10000000');
    await p.click('button:text-is("Simpan batas")'); await konfirmasi(); await p.waitForSelector('text=Batas disimpan.');
    assert.strictEqual(m.ctx.batas_('kasMaks'), 10000000);
    await siap(); assert.match(await p.locator('.sistem-batas').innerText(), /Bawaan: Rp5\.000\.000/);
  });

  await cek('Arsip & Backup: Hitung ulang rekap semua bulan, hasil "Cocok"; rekap yang melenceng diperbaiki dan ditampilkan', async () => {
    await ke('arsip'); await p.locator('.rekap-ulang').waitFor();
    await p.locator('.rekap-ulang button:text-is("Hitung ulang")').click(); await konfirmasi();
    await p.locator('.rekap-ulang .hasil-rekap:has-text("Cocok")').waitFor({ timeout: 15000 });
    // Rekap toko bulan ini dirusak, lalu dihitung ulang
    const bulan = m.ctx.bulanIni_(); m.ctx.simpanRekap_(bulan, 'toko', { laba: 999, hari: 1 });
    await p.locator('.rekap-ulang button:text-is("Hitung ulang")').click(); await konfirmasi();
    await p.locator('.rekap-ulang .hasil-rekap:has-text("diperbaiki")').waitFor({ timeout: 15000 });
    assert.match(await p.locator('.rekap-ulang .hasil-rekap').innerText(), /toko laba Rp999 → Rp0/);
    await p.screenshot({ path: path.join(OUT, 'sistem-rekap.png'), fullPage: true });
  });

  await cek('Cek Keamanan: pemicu berjalan, arsip tepat waktu, dan ruang Drive tampil aman; Drive 90% tampil "Periksa"', async () => {
    m.ctx.PEMICU.forEach((x) => m.ctx.catatJalan_(x[0], true));
    await ke('keamanan'); await p.locator('.halaman-keamanan').waitFor();
    const teks = await p.locator('.halaman-keamanan').innerText();
    ['Pemicu otomatis terpasang dan berjalan', 'Arsip bulanan tepat waktu', 'Ruang Google Drive cukup'].forEach((j) => assert.ok(teks.includes(j), j));
    assert.match(teks, /Semua pemeriksaan aman/);
    m.gas.ruangDrive.pakai = 13.5e9;
    await p.click('button:text-is("Periksa lagi")'); await p.locator('.cek-baris.gagal:has-text("Ruang Google Drive")').waitFor();
    assert.match(await p.locator('.cek-baris.gagal').innerText(), /90% \(13,5 GB dari 15 GB\)[\s\S]*Google One/);
    m.gas.ruangDrive.pakai = 6e9;
  });

  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan pengaturan sistem lulus');
})().catch((e) => { console.error(e); process.exit(1); });
