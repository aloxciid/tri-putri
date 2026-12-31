'use strict';
/* Member yang paketnya mulai nanti, di HP: daftar 1 Jan dengan mulai 28 Jan (1 minggu). Daftar member, detail, dan scan kartu
   menampilkan "belum mulai" dengan 7 hari, bukan "sisa 34 hari". Foto: tests/out/member-mulai-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8123), URL_ = 'http://localhost:8123/', { api, kunci, totp, ctx } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const r0 = ok(api('buatAkun', { username: 'dewi.gym', nama: 'Dewi', role: 'staffgym', lokasi: 'gym' }, sa)); ok(api('aktivasi', { username: 'dewi.gym', kode: r0.kode, kunci: kunci('abc123', 'dewi.gym'), kuat: false }));
  const hari = ctx.hariIni_(), nanti = ctx.geserHari_(hari, 27), akhir = ctx.geserHari_(hari, 33);
  const br = await chromium.launch(), galat = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
  p.setDefaultTimeout(20000); await p.goto(URL_);
  await p.fill('[name=username]', 'dewi.gym'); await p.locator('.sandi input').fill('abc123'); await p.click('button:text-is("Masuk")');
  await p.waitForSelector('nav.samping button[data-ke]', { state: 'attached' }); await p.locator('#isi .memuat').waitFor({ state: 'detached' }).catch(() => {}); await p.waitForTimeout(400);
  let n = 0;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 3).join(' ')); await p.screenshot({ path: path.join(OUT, 'member-mulai-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const dlg = () => p.locator('dialog[open]').last();
  let nomor;

  await cek('daftar member dengan tanggal mulai 27 hari lagi (paket 1 minggu)', async () => {
    await bukaHalaman(p, 'Kasir Gym'); await p.click('button:text-is("Daftar / perpanjang member")');
    await dlg().getByLabel('Nama member').fill('Ana Nanti');
    const pk = dlg().locator('label.kolom:has(> span:text-is("Paket")) select');
    await pk.selectOption((await pk.locator('option').evaluateAll((o) => o.find((x) => /1 Week/.test(x.textContent)).value)));
    await dlg().getByLabel('Tanggal mulai').fill(nanti); await dlg().getByLabel('Tanggal mulai').dispatchEvent('change');
    await dlg().locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Berlaku sampai');
    const mb = ctx.bacaTabel_('Gym_Member').find((x) => x.nama === 'Ana Nanti'); nomor = mb.nomor;
    // Tanggal mulai yang diketik tidak tertimpa pencarian member lama di latar
    assert.strictEqual(ctx.bacaTabel_('Gym_Kunjungan').find((x) => x.memberId === mb.id).mulai, nanti);
    assert.deepStrictEqual([mb.mulai, mb.sampai], [nanti, akhir]);
  });
  await cek('Daftar member: bertanda "mulai ...", tidak "sisa 34 hari"; ringkasan "1 belum mulai"; detail "Belum mulai ... 7 hari"', async () => {
    await bukaHalaman(p, 'Member Gym');
    const baris = p.locator('li.member-baris:has-text("Ana Nanti")'); await baris.waitFor();
    const t = await baris.innerText(); assert.match(t, /mulai /); assert.ok(!/sisa \d+ hari/.test(t), t);
    assert.match(await p.locator('.member-ringkas').innerText(), /0\s*member aktif[\s\S]*1 belum mulai/);
    await p.screenshot({ path: path.join(OUT, 'member-mulai-daftar.png') });
    await baris.click();
    assert.match(await dlg().locator('.status-member').innerText(), /Belum mulai · mulai .*, 7 hari/);
    await p.screenshot({ path: path.join(OUT, 'member-mulai-detail.png') });
    await dlg().locator('.dialog-kepala button').click();
  });
  await cek('salah tanggal mulai: Daftar member > detail > riwayat paket > Ubah > ganti tanggal mulai > Simpan', async () => {
    const baru = ctx.geserHari_(hari, 10), baruAkhir = ctx.geserHari_(hari, 16);
    await p.locator('li.member-baris:has-text("Ana Nanti")').click();
    const ubah = dlg().locator('ul.catatan-daftar li.catatan button:text-is("Ubah")'); await ubah.waitFor();
    assert.strictEqual(await dlg().locator('ul.catatan-daftar li.catatan button:text-is("Hapus")').count(), 1);
    await p.screenshot({ path: path.join(OUT, 'member-mulai-ubah.png') });
    await ubah.click();
    await p.locator('dialog[open] h2:text-is("Ubah paket member")').waitFor();
    await dlg().getByLabel('Tanggal mulai').fill(baru); await dlg().getByLabel('Tanggal mulai').dispatchEvent('change');
    await dlg().locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Berlaku sampai');
    const mb = ctx.bacaTabel_('Gym_Member').find((x) => x.nama === 'Ana Nanti');
    assert.deepStrictEqual([mb.mulai, mb.sampai], [baru, baruAkhir], 'tanggal mulai dan berakhir ikut berubah');
    assert.strictEqual(ctx.bacaTabel_('Gym_Kunjungan').filter((x) => x.memberId === mb.id).length, 1, 'tidak membuat paket baru');
    await bukaHalaman(p, 'Member Gym'); await p.locator('li.member-baris:has-text("Ana Nanti")').click();
    assert.match(await dlg().locator('.status-member').innerText(), /Belum mulai · mulai .*, 7 hari/);
    await dlg().locator('.dialog-kepala button').click();
  });
  await cek('Scan kartu (ketik nomor): BELUM MULAI, belum boleh masuk', async () => {
    await p.click('button.scan-kartu'); await p.waitForSelector('h1:text-is("Scan Kartu Member")');
    await p.click('summary:has-text("Ketik nomor member")'); await p.getByLabel('Nomor member').fill(nomor); await p.click('button:text-is("Cari member")');
    const k = p.locator('.kartu-scan'); await k.waitFor();
    const t = await k.innerText(); assert.match(t, /BELUM MULAI · mulai/); assert.match(t, /\(7 hari\)\. Belum boleh masuk sebelum tanggal mulai/);
    await p.screenshot({ path: path.join(OUT, 'member-mulai-scan.png') });
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan member mulai nanti lulus'); void akhir;
})().catch((e) => { console.error(e); process.exit(1); });
