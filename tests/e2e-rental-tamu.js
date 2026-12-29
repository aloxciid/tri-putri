'use strict';
/* Rental motor untuk tamu homestay di HP: pilihan Bayar langsung (bawaan) atau Tagihkan ke kamar. Foto: tests/out/rental-tamu-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8113), URL_ = 'http://localhost:8113/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r = ok(api('buatAkun', { username: 'dewi.hs', nama: 'Dewi', role: 'staffhomestay', lokasi: 'toko' }, sa)); ok(api('aktivasi', { username: 'dewi.hs', kode: r.kode, kunci: kunci('Kerang8Pantai', 'dewi.hs') }));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 350000, lokasi: 'toko' }], motor: [{ nama: 'Vario', plat: 'DK 1234 AB', harga: 75000, lokasi: 'toko' }, { nama: 'Scoopy', plat: 'DK 5678 CD', harga: 70000, lokasi: 'toko' }] }, sa));
  const kamar = ok(api('hsAtur', {}, sa)).kamar[0].id, hari = m.ctx.hariIni_();
  const g = ok(api('hsSimpan', { kamar, tamu: 'Masruroh', hp: '081234567', asal: 'Indonesia', checkin: hari, checkout: m.ctx.geserHari_(hari, 2), langsungMasuk: true, bayar: { jumlah: 700000, metode: 'tf' } }, sa)).grup;

  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(10000); await p.goto(URL_);
  await p.fill('[name=username]', 'dewi.hs'); await p.locator('.sandi input').fill('Kerang8Pantai'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' });
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: path.join(OUT, 'rental-tamu-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const sewaBaru = async () => { await bukaHalaman(p, 'Rental Motor'); await p.click('button:text-is("+ Sewa motor")'); return p.locator('dialog').last(); };

  await cek('tamu homestay: pilihan bawaan "Bayar langsung", bagian Pembayaran tampil; "Tagihkan ke kamar" menyembunyikannya', async () => {
    const d = await sewaBaru();
    await d.locator('select').first().selectOption({ index: 1 }); // Motor
    assert.ok(await d.locator('input[name="tagihan-rental"][value="langsung"]').isChecked());
    await d.locator('select').nth(1).selectOption({ index: 1 }); // Tamu
    assert.ok(await d.locator('section.bayar-pesan').isVisible());
    assert.match(await d.locator('.kotak-hasil').innerText(), /Dibayar langsung, terpisah dari tagihan kamar/);
    await d.locator('.segmen label:has-text("Tagihkan ke kamar")').click();
    assert.ok(!(await d.locator('section.bayar-pesan').isVisible()));
    assert.match(await d.locator('.kotak-hasil').innerText(), /Ditagihkan ke kamar tamu/);
    await d.locator('.segmen label:has-text("Bayar langsung")').click();
    await d.locator('.segmen label:has-text("Sudah lunas")').click();
    await p.screenshot({ path: path.join(OUT, 'rental-tamu-form.png'), fullPage: true });
    await d.locator('button:text-is("Simpan sewa")').click(); await p.waitForSelector('text=Motor disewa.');
    const v = m.ctx.bacaTabel_('Hs_Rental')[0]; assert.match(v.grup, /^M/); assert.strictEqual(v.tamu, g); assert.strictEqual(v.penyewa, 'Masruroh');
    assert.strictEqual(m.ctx.bacaTabel_('Hs_Bayar').filter((x) => x.grup === v.grup).reduce((a, x) => a + Number(x.jumlah), 0), Number(v.total));
  });
  await cek('daftar rental: tertulis "Tamu homestay · bayar langsung", status lunas', async () => {
    await bukaHalaman(p, 'Rental Motor');
    const baris = p.locator('li.tamu-baris:has-text("Masruroh")'); await baris.waitFor();
    assert.match(await baris.innerText(), /Tamu homestay · bayar langsung/);
  });
  await cek('detail tamu: motor tampil di "Rental motor (bayar langsung, terpisah)", tagihan kamar tetap lunas', async () => {
    await p.evaluate((x) => A.detailTamu(x), g); await p.locator('dialog[open] .hasil-kas').first().waitFor();
    const det = p.locator('dialog').last();
    assert.match(await det.innerText(), /Rental motor \(bayar langsung, terpisah\)[\s\S]*Vario[\s\S]*lunas/);
    assert.match(await det.locator('.hasil-kas').first().innerText(), /LUNAS/);
    await det.locator('.rental-langsung').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, 'rental-tamu-detail.png') });
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan rental tamu lulus');
})().catch((e) => { console.error(e); process.exit(1); });
