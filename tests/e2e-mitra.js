'use strict';
/* Mitra gym di HP: admin mengatur mitra (tamu mitra + paket bersama), staff mencatat tamu mitra dan paket bersama,
   admin menerima pembayaran mitra dan membayar bagian mitra. Foto: tests/out/mitra-*.png */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman, bukaTab } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8118), URL_ = 'http://localhost:8118/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa)); ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  for (const [u, o, s] of [['rina.gym', { role: 'admin', unit: ['gym'] }, 'Kerang8Pantai'], ['dewi.gym', { role: 'staffgym', lokasi: 'gym' }, 'Bunga9Sawah']]) {
    const r = ok(api('buatAkun', Object.assign({ username: u, nama: u.split('.')[0] }, o), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(s, u) }));
  }
  const tabel = (t) => m.ctx.bacaTabel_(t);
  const br = await chromium.launch(), galat = [];
  const buka = async (u, s) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(20000); await p.goto(URL_);
    await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")'); await p.locator('.beranda, .gym').first().waitFor(); await p.locator('#isi .memuat').waitFor({ state: 'detached' }).catch(() => {}); await p.waitForTimeout(400);
    return { c, p };
  };
  let n = 0, p;
  const cek = async (judul, fn) => { try { await fn(); n++; console.log('ok   ' + judul); } catch (e) { console.log('GAGAL ' + judul + ': ' + e.message.split('\n').slice(0, 4).join(' ')); if (p) await p.screenshot({ path: path.join(OUT, 'mitra-gagal.png'), fullPage: true }); await br.close(); tutup(); process.exit(1); } };
  const dlg = () => p.locator('dialog[open]').last();

  const admin = await buka('rina.gym', 'Kerang8Pantai'); p = admin.p;
  await cek('Pengaturan Gym, tab Mitra: tambah hostel (tamu mitra) dan sasana (paket bersama), lalu simpan', async () => {
    await bukaHalaman(p, 'Pengaturan Gym'); await bukaTab(p, 'Mitra');
    const tab = p.locator('.tab-panel:not([hidden])');
    await tab.locator('button:text-is("+ Tambah mitra")').click();
    let k = tab.locator('fieldset.mitra-kartu').last();
    await k.getByLabel('Nama mitra').fill('Hostel Contoh'); await k.getByLabel('Kontak (boleh kosong)').fill('0812 3456 7890');
    await k.getByLabel('Isi perjanjian (boleh kosong)').fill('Tamu hostel latihan, hostel bayar 40rb per orang per hari.');
    await k.getByLabel(/^Tarif per orang per hari/).fill('40000');
    await tab.locator('button:text-is("+ Tambah mitra")').click();
    k = tab.locator('fieldset.mitra-kartu').last();
    await k.getByLabel('Nama mitra').fill('Sasana Tinju');
    await k.locator('button:text-is("+ Tambah paket bersama")').click();
    const bb = k.locator('.bundel-baris').last();
    await bb.getByLabel('Nama paket bersama').fill('Gym + Tinju 1 bulan');
    const vb = await bb.locator('select option').evaluateAll((o) => (o.find((x) => /month|bulan/i.test(x.textContent)) || {}).value);
    assert.ok(vb, 'ada paket bulanan'); await bb.locator('select').selectOption(vb);
    await bb.getByLabel('Harga jual ke pelanggan').fill('500000'); await bb.getByLabel('Bagian mitra (kita bayarkan)').fill('200000');
    await p.screenshot({ path: path.join(OUT, 'mitra-atur.png'), fullPage: true });
    await tab.locator('button:text-is("Simpan mitra")').click(); await p.waitForSelector('text=Pengaturan disimpan.');
    const mt = m.ctx.aturGym_('mitra');
    assert.strictEqual(JSON.stringify(mt.map((x) => [x.nama, x.tarifTamu, x.paket.length])), JSON.stringify([['Hostel Contoh', 40000, 0], ['Sasana Tinju', 0, 1]]));
    assert.strictEqual(JSON.stringify([mt[1].paket[0].harga, mt[1].paket[0].bagian]), '[500000,200000]');
  });

  await cek('Pengaturan Gym, Paket: 1 Time Pass tanpa tombol hapus; hapus 1/2/3 Week Pass lalu simpan', async () => {
    await bukaTab(p, 'Paket');
    const tab = p.locator('.tab-panel:not([hidden])');
    const baris = async (nama) => {
      const semua = tab.locator('.paket-gym'), n = await semua.count();
      for (let i = 0; i < n; i++) if (await semua.nth(i).locator('input[aria-label="Nama paket"]').inputValue() === nama) return semua.nth(i);
      return null;
    };
    assert.strictEqual(await (await baris('1 Time Pass')).locator('.hapus-baris').count(), 0, 'paket 1 hari tidak bisa dihapus');
    const minggu = m.ctx.aturGym_('paket').filter((x) => x.jenis === 'hari' && x.n > 1).map((x) => x.nama);
    assert.ok(minggu.length >= 1, 'ada paket mingguan bawaan');
    for (const nama of minggu) {
      await (await baris(nama)).locator('.hapus-baris').click();
      await dlg().locator('button:text-is("Hapus")').click();
      await dlg().waitFor({ state: 'detached' }).catch(() => {}); await p.waitForTimeout(200);
      assert.strictEqual(await baris(nama), null, nama + ' hilang dari daftar');
    }
    await p.screenshot({ path: path.join(OUT, 'mitra-paket-hapus.png'), fullPage: true });
    await tab.locator('button:text-is("Simpan paket")').click(); await p.waitForSelector('text=Pengaturan disimpan.');
    const sisa = m.ctx.aturGym_('paket').map((x) => x.nama);
    minggu.forEach((nama) => assert.ok(!sisa.includes(nama), nama + ' terhapus'));
  });

  const staf = await buka('dewi.gym', 'Bunga9Sawah'); p = staf.p;
  await cek('Kasir Gym (staff): tombol tamu mitra; catat tamu hostel; tampil "Ditagihkan ke", tanpa Kwitansi, tidak menambah pendapatan', async () => {
    await bukaHalaman(p, 'Kasir Gym');
    const t = p.locator('.tamu-mitra button:has-text("Hostel Contoh")'); await t.waitFor();
    assert.match(await t.innerText(), /Rp40\.000/);
    await t.click();
    await dlg().locator('button:text-is("Simpan")').click();
    assert.ok(await dlg().isVisible(), 'nama tamu wajib');
    await dlg().getByLabel(/^Nama tamu/).fill('John Smith'); await dlg().getByLabel('Bukti / catatan (boleh kosong)').fill('kamar 12');
    await p.screenshot({ path: path.join(OUT, 'mitra-tamu-form.png') });
    await dlg().locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=ditagihkan ke Hostel Contoh');
    const baris = p.locator('li.catatan:has-text("John Smith")').first(); await baris.waitFor();
    assert.match(await baris.innerText(), /Ditagihkan ke Hostel Contoh/);
    assert.strictEqual(await baris.locator('button.wa:has-text("Kwitansi")').count(), 0);
    assert.match(await p.locator('.ringkas-kas .besar').first().innerText(), /Rp0/);
    assert.match(await p.locator('.ringkas-kas').first().innerText(), /1 tamu mitra \(Rp40\.000 ditagihkan\)/);
    await p.screenshot({ path: path.join(OUT, 'mitra-kasir.png'), fullPage: true });
  });
  await cek('Daftar member dengan paket bersama: harga paket bersama dan bagian mitra tampil, tersimpan dengan bagian mitra', async () => {
    await p.locator('button:text-is("Daftar / perpanjang member")').click();
    await dlg().getByLabel('Nama member').fill('Dodi Petinju');
    const pilihPaket = dlg().locator('label.kolom:has(> span:text-is("Paket")) select');
    const v = await pilihPaket.locator('option').evaluateAll((o) => (o.find((x) => /Paket bersama: Gym \+ Tinju 1 bulan · Sasana Tinju/.test(x.textContent)) || {}).value);
    assert.ok(v, 'paket bersama ada di pilihan paket'); await pilihPaket.selectOption(v);
    const r = dlg().locator('.kotak-hasil'); await r.locator('text=Bagian Sasana Tinju').waitFor();
    assert.match(await r.innerText(), /Rp500\.000[\s\S]*Bagian Sasana Tinju\s*Rp200\.000/);
    await p.screenshot({ path: path.join(OUT, 'mitra-member-form.png') });
    await dlg().locator('button:text-is("Simpan")').click(); await p.waitForSelector('text=Berlaku sampai');
    const k = tabel('Gym_Kunjungan').find((x) => x.nama === 'Dodi Petinju');
    assert.strictEqual(JSON.stringify([k.harga, k.bagianMitra, k.mitraNama, k.status]), JSON.stringify(['500000', '200000', 'Sasana Tinju', 'lunas']));
    const pk = m.ctx.aturGym_('paket').find((x) => x.id === k.paket);
    assert.strictEqual(pk.jenis, 'bulan'); assert.strictEqual(k.sampai, m.ctx.akhirPaket_(k.mulai, pk), 'masa aktif mengikuti paket bulanan');
    await p.locator('li.catatan:has-text("Dodi Petinju") .tanda-mitra:has-text("bagian mitra Rp200.000")').waitFor();
  });
  await cek('staff tidak melihat menu Mitra Gym', async () => {
    assert.ok(!(await p.$$eval('nav.samping button[data-ke]', (x) => x.map((e) => e.getAttribute('data-ke')))).includes('gymMitra'));
  });

  p = admin.p;
  await cek('Mitra Gym (admin): tagihan hostel, terima pembayaran transfer; bayar bagian sasana', async () => {
    await bukaHalaman(p, 'Mitra Gym');
    const hs = p.locator('section.mitra-kartu:has(h2:has-text("Hostel Contoh"))'); await hs.waitFor();
    assert.match(await hs.innerText(), /Belum dibayar Hostel Contoh \(1 kunjungan\)\s*Rp40\.000/);
    assert.strictEqual(await hs.locator('button.wa:has-text("Kirim tagihan")').count(), 1);
    assert.match(await p.locator('.ringkas-kas').innerText(), /Rp40\.000[\s\S]*Rp200\.000/);
    await p.screenshot({ path: path.join(OUT, 'mitra-halaman.png'), fullPage: true });
    await hs.locator('button:text-is("Terima pembayaran")').click();
    assert.match(await dlg().locator('.kotak-hasil').innerText(), /1 kunjungan\s*Rp40\.000/);
    await dlg().locator('button[type=submit]').click(); await p.waitForSelector('text=Diterima Rp40.000 dari Hostel Contoh');
    await p.locator('section.mitra-kartu:has(h2:has-text("Hostel Contoh")) .baris-ringkas:has-text("Sudah diterima")').waitFor();
    assert.strictEqual(tabel('Gym_Kunjungan').find((x) => x.nama === 'John Smith').status, 'lunas');
    const ss = p.locator('section.mitra-kartu:has(h2:has-text("Sasana Tinju"))');
    await ss.locator('button:text-is("Bayar ke mitra")').click();
    await dlg().locator('input.angka').fill('150000');
    await dlg().locator('button[type=submit]').click(); await p.waitForSelector('text=Sisa bagian Sasana Tinju: Rp50.000');
    await p.locator('section.mitra-kartu:has(h2:has-text("Sasana Tinju")) .baris-ringkas:has-text("belum kita bayar") b:text-is("Rp50.000")').waitFor();
    await p.screenshot({ path: path.join(OUT, 'mitra-halaman-sesudah.png'), fullPage: true });
  });
  await cek('Kasir Gym (admin): tamu yang sudah dibayar mitra terkunci (tanpa Ubah/Hapus)', async () => {
    await bukaHalaman(p, 'Kasir Gym');
    const baris = p.locator('li.catatan:has-text("John Smith")').first(); await baris.waitFor();
    assert.match(await baris.innerText(), /sudah dibayar mitra/);
    assert.strictEqual(await baris.locator('button:text-is("Ubah"), button:text-is("Hapus")').count(), 0);
  });
  assert.deepStrictEqual(galat, []);
  await br.close(); tutup();
  console.log(n + ' pengujian tampilan mitra gym lulus');
})().catch((e) => { console.error(e); process.exit(1); });
