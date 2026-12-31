'use strict';
/* Member lama (habis lebih dari setahun) tidak dikirim ke HP, tapi tetap bisa dicari: Daftar Member, formulir daftar member
   (tidak terdaftar dua kali), Scan kartu (nomor diketik), dan tautan kartu lama. Foto: tests/out/member-lama-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8106), URL_ = 'http://localhost:8106/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'dewi.gym', nama: 'Dewi', role: 'staffgym' }, sa)); ok(api('aktivasi', { username: 'dewi.gym', kode: r.kode, kunci: kunci('Kerang8Pantai', 'dewi.gym') }));
  const hari = m.ctx.hariIni_(), duaTahunLalu = m.ctx.geserHari_(hari, -730), bulanDepan = m.ctx.geserHari_(hari, 30);
  const rows = [];
  for (let i = 0; i < 40; i++) rows.push({ id: 'M' + i.toString(36).padStart(9, '0'), nama: i === 2 ? 'Siti Rahmawati' : 'Lama ' + i, kategori: 'local', hp: i === 2 ? '081277774242' : '0813000' + String(1000 + i),
    sampai: i < 30 ? duaTahunLalu : bulanDepan, catatan: '', dibuat: '2024-01-01T10:00:00', diubah: '', nomor: String(i + 41).padStart(4, '0') });
  m.ctx.tambahBaris_('Gym_Member', rows); // Siti = No. 0043, habis 2 tahun lalu

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), galat = [];
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(25000); await p.goto(URL_);
  await p.fill('[name=username]', 'dewi.gym'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('h1:text-is("Kasir Gym")');
  let n = 0;
  const cek = async (nama, fn) => { try { await fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama + ': ' + e.message.split('\n')[0]); await p.screenshot({ path: path.join(OUT, 'member-lama-gagal.png') }); await br.close(); tutup(); process.exit(1); } };

  await cek('Daftar Member: hanya member aktif/baru habis; kotak "Member lama" menyebut 30 member dan bisa mencari Siti', async () => {
    await bukaHalaman(p, 'Member Gym'); await p.locator('.halaman-member').waitFor();
    assert.ok(!(await p.locator('.member-baris:has-text("Siti Rahmawati")').count()));
    assert.match(await p.locator('.member-lama').innerText(), /30 member yang masa aktifnya habis lebih dari setahun/);
    await p.getByLabel('Cari member lama').fill('siti'); await p.locator('.member-lama button:text-is("Cari")').click();
    await p.locator('.member-lama .member-baris:has-text("Siti Rahmawati")').waitFor();
    await p.screenshot({ path: path.join(OUT, 'member-lama-cari.png'), fullPage: true });
    await p.locator('.member-lama .member-baris:has-text("Siti Rahmawati")').click(); await p.locator('dialog .baris-hasil:has-text("Nomor member")').waitFor();
    assert.match(await p.locator('dialog').last().innerText(), /0043/);
    await p.locator('dialog .dialog-kepala button').last().click();
  });

  await cek('Daftar member baru dengan nama member lama: ditolak sekali dengan penjelasan, lalu memakai data lama (tidak dobel)', async () => {
    await p.click('button:text-is("+ Daftar member baru")'); const d = p.locator('dialog').last();
    await d.getByLabel('Nama member').fill('Siti Rahmawati');
    await d.locator('button:text-is("Simpan")').click();
    // Dua jalur yang sama-sama benar: pencarian latar belum selesai -> ditolak sekali dengan penjelasan lalu Simpan lagi;
    // atau sudah selesai sebelum Simpan diproses (HP lambat) -> formulir sudah mengenali member lama dan langsung memperpanjang
    const jalur = await Promise.race([d.locator('text=sudah terdaftar sebagai member No. 0043').waitFor().then(() => 'tolak'), p.waitForSelector('text=Tersimpan. Berlaku sampai').then(() => 'simpan')]);
    if (jalur === 'tolak') { await d.locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Tersimpan. Berlaku sampai'); }
    assert.strictEqual(m.ctx.bacaTabel_('Gym_Member').filter((x) => x.nama === 'Siti Rahmawati').length, 1);
    const k = m.ctx.bacaTabel_('Gym_Kunjungan').find((x) => x.nama === 'Siti Rahmawati'); assert.strictEqual(k.memberId, rows[2].id);
  });

  await cek('saran nama saat mengetik juga memuat member lama dari server', async () => {
    await bukaHalaman(p, 'Kasir Gym'); await p.click('button:text-is("Daftar / perpanjang member")'); const d = p.locator('dialog').last();
    await d.getByLabel('Nama member').pressSequentially('Lama 1', { delay: 30 });
    await p.waitForFunction(() => document.querySelectorAll('#daftar-member option').length > 15);
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('#daftar-member option')].some((o) => /^Lama 1\b/.test(o.value))));
    await d.locator('.dialog-kepala button').click();
  });

  await cek('Scan kartu: nomor member lama diketik (46) tetap ditemukan sebagai SUDAH HABIS', async () => {
    // Siti sudah diperpanjang di atas; yang diuji: Lama 5 (No. 0046), habis 2 tahun lalu
    const s = m.ctx.bacaTabel_('Gym_Member').find((x) => x.nama === 'Lama 5'); assert.ok(s.sampai < hari);
    await bukaHalaman(p, 'Member Gym'); await p.click('button.scan-kartu'); await p.waitForSelector('h1:text-is("Scan Kartu Member")');
    await p.click('summary:has-text("Ketik nomor member")'); await p.getByLabel('Nomor member').fill('46'); await p.click('button:text-is("Cari member")');
    await p.locator('.kartu-scan:has-text("Lama 5")').waitFor({ timeout: 15000 });
    assert.match(await p.locator('.kartu-scan').innerText(), /SUDAH HABIS/);
  });

  await cek('tautan kartu lama (#member-0047) membuka detail member lama', async () => {
    const dasar = p.url().split('#')[0];
    await p.goto(dasar + '#member-0047'); await p.locator('dialog .baris-hasil:has-text("Nomor member")').waitFor({ timeout: 15000 });
    assert.match(await p.locator('dialog').last().innerText(), /Lama 6/);
  });

  await cek('sinyal lambat: Simpan ditekan saat pencarian member lama masih berjalan -> tetap menunggu, member lama tidak dobel', async () => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((x) => x.close()));
    await p.route('**/api', async (route) => {
      const isi = route.request().postDataJSON() || {};
      if (isi.aksi === 'gymCariMember') await new Promise((ok) => setTimeout(ok, 3000));
      route.continue();
    });
    await bukaHalaman(p, 'Kasir Gym'); await p.click('button:text-is("Daftar / perpanjang member")'); const d = p.locator('dialog').last();
    await d.getByLabel('Nama member').fill('Lama 27');
    await p.waitForTimeout(500); // pencarian latar sudah berangkat (jeda ketik 350 ms), jawabannya belum datang
    assert.strictEqual(await p.locator('.muat-buka:not([hidden])').count(), 0, 'pencarian latar tidak menahan ketukan');
    await d.locator('button:text-is("Simpan")').click({ timeout: 1500 }); // langsung bisa diketuk
    await d.locator('text=sudah terdaftar sebagai member').waitFor({ timeout: 20000 });
    assert.strictEqual(m.ctx.bacaTabel_('Gym_Member').filter((x) => x.nama === 'Lama 27').length, 1, 'tidak terdaftar dua kali');
    await p.unroute('**/api');
    await d.locator('.dialog-kepala button').click();
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan member lama lulus');
})().catch((e) => { console.error(e); process.exit(1); });
