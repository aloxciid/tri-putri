'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8093), URL_ = 'http://localhost:8093/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const setJam = (iso) => m.gas.setSekarang(new Date(Date.parse(iso)).toISOString());
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  const T = {}, akun = [['budi.admin', 'Budi', 'admin', 'Pohon9Kelapa'], ['ani.toko', 'Ani', 'stafftoko', 'Kerang8Pantai'], ['dewi.gym', 'Dewi', 'staffgym', 'Kerang8Pantai'], ['sari.hs', 'Sari', 'staffhomestay', 'Kerang8Pantai']];
  for (const [u, nama, role, sandi] of akun) { const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(sandi, u) })); }
  setJam('2027-01-03T09:00:00+08:00');
  const masuk = () => akun.forEach(([u, , , s]) => { T[u] = ok(api('masuk', { username: u, kunci: kunci(s, u) })).token; });
  masuk();
  ok(api('hsSimpanAtur', { kamar: [101, 102, 103, 104, 105, 106].map((i) => ({ nama: String(i), harga: 300000 })) }, T['budi.admin']));
  // Tiga bulan data dengan angka berbeda, lalu diarsip
  const bulan = [['2027-01', 3, 9000000, 1100000, 4, 2], ['2027-02', 5, 12000000, 1500000, 7, 3], ['2027-03', 4, 10500000, 1250000, 5, 4]];
  for (const [bl, hari, jual, laba, tamu, malam] of bulan) {
    for (let d = 1; d <= hari; d++) {
      const tgl = bl + '-' + String(d * 3).padStart(2, '0'); setJam(tgl + 'T09:00:00+08:00'); masuk();
      ok(api('tokoSimpan', { jenis: 'transfer', nominal: 500000, bank: 'BRI', admin: 10000 }, T['ani.toko']));
      ok(api('tokoSimpan', { jenis: 'breakfast', nama: 'Telur', nominal: 45000 }, T['ani.toko']));
      if (d === 1) ok(api('tokoSimpan', { jenis: 'rumah', nama: 'Beras', nominal: 120000 }, T['ani.toko']));
      const h = ok(api('tokoHariIni', {}, T['ani.toko'])), s = h.uangKemarin + jual + h.ringkasan.kas;
      ok(api('tokoTutup', { tanggal: tgl, penjualan: jual, laba, fisik: s - (d === 2 ? 5000 : 0), setor: s - 1000000, seharusnya: s, catatan: 'kembalian' }, T['budi.admin']));
      for (let i = 0; i < tamu; i++) ok(api('gymSimpan', { kategori: i % 3 ? 'local' : 'foreigner', paket: '1x', metode: i % 2 ? 'tf' : 'tunai' }, T['dewi.gym']));
      if (d === 1) ok(api('gymSimpan', { kategori: 'local', paket: '1m', metode: 'tunai', mulai: tgl, nama: 'Member ' + bl }, T['dewi.gym']));
      const kamar = ok(api('hsPapan', {}, T['sari.hs'])).kamar[d % 6].id;
      const r = ok(api('hsSimpan', { kamar, tamu: 'Tamu ' + tgl, checkin: tgl, checkout: new Date(Date.parse(tgl) + malam * 864e5).toISOString().slice(0, 10), langsungMasuk: true }, T['sari.hs']));
      ok(api('hsBayar', { grup: r.grup, jumlah: malam * 300000, metode: 'tf' }, T['sari.hs']));
    }
    setJam(bl + '-28T12:00:00+08:00'); masuk();
    ok(api('hsPapan', {}, T['sari.hs'])).reservasi.filter((x) => x.status === 'menginap').forEach((x) => ok(api('hsCheckout', { id: x.id }, T['sari.hs'])));
  }
  setJam('2027-04-05T02:00:00+08:00'); m.ctx.arsipOtomatis();
  setJam('2027-04-06T10:00:00+08:00'); masuk();
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T['dewi.gym']));

  const br = await chromium.launch(), galat = [];
  const buat = async (o) => {
    const c = await br.newContext(Object.assign({ acceptDownloads: true }, o)), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error') galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(15000); await p.goto(URL_); return p;
  };
  const siap = (p) => p.waitForFunction(() => !/Memuat…/.test(document.getElementById('isi').textContent));
  const foto = async (p, n, penuh) => {
    await p.waitForTimeout(300);
    const lebar = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(lebar <= 0, n + ' melebar ' + lebar);
    await p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!penuh });
  };
  const bukaMenu = (p, nama) => bukaHalaman(p, nama);
  const masukLayar = async (p) => { await p.fill('[name=username]', 'budi.admin'); await p.locator('.sandi input').fill('Pohon9Kelapa'); await p.click('button:text-is("Masuk")'); await p.waitForSelector('text=Halo, Budi'); };

  const pc = await buat({ viewport: { width: 1366, height: 900 } });
  await masukLayar(pc);
  await pc.waitForSelector('.beranda-lalu'); await foto(pc, 'l6-beranda-admin');
  await pc.locator('section.pengunjung').scrollIntoViewIfNeeded(); assert.strictEqual(await pc.locator('section.pengunjung figure.grafik').count(), 3); await foto(pc, 'l11-pengunjung-pc');
  assert.ok(await pc.locator('h2.subjudul:text-is("Rekap Maret 2027")').isVisible());
  // Kartu statistik membuka halamannya
  // Hari ini: 7 angka di tiga kartu usaha; rekap: 4 ubin
  assert.strictEqual(await pc.locator('section.unit-beranda button.metrik').count(), 7); assert.strictEqual(await pc.locator('.rekap-beranda .ubin-laporan').count(), 4);
  await pc.locator('.rekap-beranda .ubin-laporan:has-text("Biaya")').click(); await pc.waitForSelector('h1:text-is("Biaya Operasional")'); await siap(pc);
  await pc.goBack(); await pc.waitForSelector('.beranda-lalu'); await pc.click('.beranda-lalu'); await pc.waitForSelector('h1:text-is("Laporan Gabungan")'); await siap(pc);
  // Catat biaya lewat layar
  await bukaMenu(pc, 'Biaya Operasional'); await siap(pc);
  await pc.click('button:text-is("Catat biaya")'); const bd = pc.locator('dialog');
  await bd.locator('.segmen label:has-text("Toko Tri Putri")').click(); await bd.locator('label.kolom:has(> span:text-is("Kategori")) select').selectOption('Gaji');
  await bd.getByLabel('Keterangan').fill('Gaji April 3 staff'); await bd.getByLabel('Jumlah').fill('4500000'); await bd.locator('button:text-is("Simpan")').click();
  await pc.waitForSelector('text=Biaya disimpan.'); await siap(pc); await foto(pc, 'l7-biaya');
  { // Biaya: kartu per unit/kategori, saring unit, ketuk baris membuka detail; kategori berupa chip
    assert.match(await pc.locator('.riwayat-grid').innerText(), /Per unit[\s\S]*Toko Tri Putri\s*Rp4\.500\.000[\s\S]*Per kategori[\s\S]*Gaji/);
    await pc.locator('.daftar-biaya li.klik', { hasText: 'Gaji April 3 staff' }).click(); const dd = pc.locator('dialog').last();
    assert.match(await dd.innerText(), /Rp4\.500\.000[\s\S]*Toko Tri Putri[\s\S]*Gaji April 3 staff/); assert.ok(await dd.locator('button:text-is("Ubah")').isVisible());
    await dd.locator('.dialog-kepala button').click();
    await pc.locator('details.atur-kategori summary').click(); const tk = pc.getByLabel('Tambah kategori biaya'); await tk.fill('Asuransi'); await tk.press('Enter');
    await pc.click('button:text-is("Simpan kategori")'); await pc.waitForSelector('text=Kategori disimpan.'); await siap(pc); await foto(pc, 'l7b-biaya-detail');
  }
  await bukaMenu(pc, 'Laporan Gabungan'); await siap(pc); await pc.waitForSelector('.pahlawan');
  assert.match(await pc.locator('.pahlawan').innerText(), /biaya operasional Rp4\.500\.000/);
  assert.match(await pc.locator('.hari-ini .kartu.gym').innerText(), /Rp15\.000/);
  await foto(pc, 'l1-laporan-pc', true);
  await pc.click('.tab-bar button:text-is("Per unit")'); await foto(pc, 'l1b-laporan-unit', true);
  await pc.click('.tab-bar button:has-text("Tahun")');
  await pc.locator('.batang-wadah').first().scrollIntoViewIfNeeded();
  await pc.locator('.grafik.toko .kolom-batang').nth(1).hover(); await pc.locator('.grafik.toko .kolom-batang').nth(1).locator('.tip').waitFor();
  await foto(pc, 'l2-grafik-hover');
  await pc.locator('.grafik.toko .kolom-batang').nth(1).click(); await pc.waitForFunction(() => /Februari 2027/.test(document.querySelector('.pahlawan') ? document.querySelector('.pahlawan').textContent : ''));
  const feb = await pc.locator('.unit.tiga .kartu.toko').innerText(); assert.match(feb, /Rp60\.000\.000/); // 5 hari x 12 jt
  assert.match(await pc.locator('.pahlawan').innerText(), /dibuka dari arsip/);
  const [unduh] = await Promise.all([pc.waitForEvent('download'), pc.click('button:text-is("Unduh CSV (Excel)")')]);
  const csv = fs.readFileSync(await unduh.path(), 'utf8'); assert.match(csv, /Penjualan iPos;60000000/); assert.match(csv, /Februari 2027;/);
  console.log('CSV: ' + unduh.suggestedFilename() + ', ' + csv.split('\n').length + ' baris');
  await pc.emulateMedia({ media: 'print' }); await foto(pc, 'l3-cetak', true); await pc.emulateMedia({ media: 'screen' });

  const hp = await buat({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await masukLayar(hp); await hp.waitForSelector('.beranda-lalu'); await foto(hp, 'l9-beranda-hp');
  await hp.locator('section.pengunjung figure.grafik').first().scrollIntoViewIfNeeded(); await foto(hp, 'l12-pengunjung-hp');
  await hp.locator('.beranda-lalu').scrollIntoViewIfNeeded(); await foto(hp, 'l10-beranda-hp-bawah');
  await bukaMenu(hp, 'Laporan Gabungan'); await siap(hp); await hp.waitForSelector('.pahlawan');
  await foto(hp, 'l4-laporan-hp');
  await hp.click('.tab-bar button:has-text("Tahun")'); await hp.locator('.grafik-grid').scrollIntoViewIfNeeded(); await foto(hp, 'l5-grafik-hp');

  for (const r of ['ani.toko', 'dewi.gym', 'sari.hs']) assert.strictEqual(ok(api('profil', {}, T[r])).user.role !== 'admin', true);
  console.log('Kesalahan di konsol: ' + JSON.stringify(galat)); assert.strictEqual(galat.length, 0);
  await br.close(); tutup(); console.log('e2e laporan lulus');
})().catch((e) => { console.error(e.message.split('\n').slice(0, 4).join('\n')); process.exit(1); });
