'use strict';
/* Beranda admin: kartu Member gym (jumlah aktif, 5 yang paling cepat berakhir, ketuk membuka detail). Foto: tests/out/beranda-member.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8107), URL_ = 'http://localhost:8107/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const akun = (u, o) => { const r = ok(api('buatAkun', Object.assign({ username: u, nama: u }, o), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Kerang8Pantai', u) })); };
  akun('rina.admin', { role: 'admin' }); akun('tono.toko', { role: 'admin', unit: ['toko'] });
  const hari = m.ctx.hariIni_(), g = (x) => m.ctx.geserHari_(hari, x);
  const nama = ['Siti Rahmawati', 'Budi Santoso', 'Made Wirawan', 'Ayu Lestari', 'Komang Arya', 'Putu Sari', 'Wayan Dodi'], sisa = [12, 1, 4, 30, 6, 9, -3];
  m.ctx.tambahBaris_('Gym_Member', nama.map((n, i) => ({ id: 'M' + i, nama: n, kategori: i === 3 ? 'foreigner' : 'local', hp: '08130000000' + i, sampai: g(sisa[i] - 1), catatan: '', dibuat: '2026-01-01T10:00:00', diubah: '', nomor: String(i + 1).padStart(4, '0') })));

  const br = await chromium.launch(), galat = [];
  let n = 0;
  const buka = async (user) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_);
    await p.fill('[name=username]', user); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
    await p.locator('.beranda').waitFor(); return p;
  };
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n')[0]); await br.close(); tutup(); process.exit(1); } };

  const p = await buka('rina.admin');
  await cek('kartu Member gym: 6 aktif, 3 berakhir dalam 7 hari, urutan paling cepat berakhir', async () => {
    const k = p.locator('.member-beranda'); await k.waitFor();
    assert.match(await k.locator('.member-angka').innerText(), /6\s*member aktif[\s\S]*3 berakhir dalam 7 hari/);
    const baris = await k.locator('.member-baris b').allInnerTexts();
    assert.deepStrictEqual(baris.map((x) => x.replace(/No\..*/s, '').trim()), ['Budi Santoso', 'Made Wirawan', 'Komang Arya', 'Putu Sari', 'Siti Rahmawati']);
    assert.match(await k.locator('.member-baris').first().innerText(), /hari terakhir/);
    assert.match(await k.locator('.member-baris').nth(1).innerText(), /sisa 4 hari/);
    assert.ok(!(await k.locator('text=Wayan Dodi').count()), 'member yang sudah habis tidak tampil');
    await k.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, 'beranda-member.png'), fullPage: true });
  });
  await cek('ketuk member membuka detailnya di Daftar Member; "Daftar member" membuka halamannya', async () => {
    await p.locator('.member-beranda .member-baris:has-text("Made Wirawan")').click();
    await p.locator('dialog .baris-hasil:has-text("Nomor member")').waitFor();
    assert.match(await p.locator('dialog').last().innerText(), /Made Wirawan[\s\S]*0003/);
    await p.locator('dialog .dialog-kepala button').last().click();
    await p.locator('.halaman-member').waitFor();
  });
  const pt = await buka('tono.toko');
  await cek('admin yang hanya memegang toko tidak melihat kartu Member gym', async () => {
    await pt.locator('.unit-beranda.toko').waitFor();
    assert.strictEqual(await pt.locator('.member-beranda').count(), 0);
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan member di Beranda lulus');
})().catch((e) => { console.error(e); process.exit(1); });
