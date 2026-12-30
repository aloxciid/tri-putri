'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { mulai } = require('./server');
const { bukaHalaman, bukaTab } = require('./menu');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { m, tutup } = await mulai(8096), URL_ = 'http://localhost:8096/', { api, kunci, totp } = m;
  const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  const b = m.aktivasiLog(), KB = kunci('Melati7Gunung', b.user);
  ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: KB }));
  const sa = ok(api('masuk', { username: b.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
  for (const [u, nama, role, sandi] of [['dewi.gym', 'Dewi', 'staffgym', 'Kerang8Pantai'], ['budi.admin', 'Budi', 'admin', 'Pohon9Kelapa']]) {
    const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci(sandi, u) }));
  }
  const adm = ok(api('masuk', { username: 'budi.admin', kunci: kunci('Pohon9Kelapa', 'budi.admin') })).token;
  const atur = ok(api('gymAtur', {}, adm));
  ok(api('gymSimpanAtur', { barang: atur.barang.map((x) => Object.assign({}, x, { tambah: x.pakaiStok === false ? 0 : 12 })) }, adm));
  // member lama yang masih aktif
  ok(api('gymSimpan', { kategori: 'foreigner', paket: '1m', metode: 'tf', mulai: ok(api('gymHariIni', {}, adm)).hariIni, nama: 'Anna Schmidt', hp: '+49 151 2345' }, adm));

  const br = await chromium.launch(), galat = [];
  const buat = async (o) => {
    const c = await br.newContext(o), p = await c.newPage();
    p.on('console', (x) => { if (x.type() === 'error') galat.push(x.text()); }); p.on('pageerror', (e) => galat.push(e.message));
    p.setDefaultTimeout(10000); await p.goto(URL_); return p;
  };
  const nav = async (p, nama) => {
    try { await bukaHalaman(p, nama); } catch (e) { await p.screenshot({ path: path.join(OUT, 'gagal.png') }); throw e; }
    await siap(p);
  };
  const foto = async (p, n) => {
    await p.waitForTimeout(250);
    const lebar = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(lebar <= 0, n + ' melebar ' + lebar);
    await p.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const masuk = async (p, u, s) => { await p.fill('[name=username]', u); await p.locator('.sandi input').fill(s); await p.click('button:text-is("Masuk")'); };
  const siap = (p) => p.waitForFunction(() => !/Memuat…/.test(document.getElementById('isi').textContent));
  const simpanDialog = async (p) => { const d = p.locator('dialog'); await d.locator('button:text-is("Simpan")').click(); await d.waitFor({ state: 'detached' }); await siap(p); };

  // ---------- Staff gym di HP ----------
  let hp = await buat({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await masuk(hp, 'dewi.gym', 'Kerang8Pantai'); await hp.waitForSelector('h1:text-is("Kasir Gym")'); await siap(hp);
  await foto(hp, 'g1-kasir');
  // Tamu harian: 2 local tunai, 1 foreigner transfer, 1 kitas belum bayar
  for (const [kat, bayar] of [['Local', 'Tunai'], ['Local', 'Tunai'], ['Foreigner', 'Transfer / QRIS'], ['KITAS/KITAB', 'Belum bayar']]) {
    await hp.click(`.tombol-tamu button:has-text("${kat}")`);
    const d = hp.locator('dialog'); await d.waitFor();
    if (bayar !== 'Tunai') await d.locator(`.segmen label:has-text("${bayar}")`).click();
    if (kat === 'Foreigner') { await d.getByLabel('Nama (boleh kosong)').fill('Tom'); await foto(hp, 'g2-tamu'); }
    await simpanDialog(hp);
  }
  assert.match(await hp.locator('.ringkas-kas .besar').innerText(), /Rp580\.000/); // Anna 500 + 15+15+50 (KITAS belum bayar)
  // Perpanjang member lama dengan bonus
  await hp.click('button:text-is("Daftar / perpanjang member")');
  const d = hp.locator('dialog'); await d.getByLabel('Nama member').fill('Anna Schmidt');
  await d.locator('text=masih aktif').first().waitFor();
  await d.getByLabel('Paket').selectOption({ label: '1 Week Pass (7 hari)' });
  await d.getByLabel('Bonus hari').fill('3'); await d.locator('button:text-is("Simpan")').click(); await d.locator('text=paling banyak 2').waitFor();
  await d.getByLabel('Bonus hari').fill('2'); await d.getByLabel('Alasan bonus').fill('Teman pemilik');
  await d.locator('.kotak-hasil').scrollIntoViewIfNeeded(); await foto(hp, 'g3-member');
  assert.match(await d.locator('.kotak-hasil').innerText(), /9 hari \(termasuk bonus 2\)/);
  await simpanDialog(hp);
  // Member baru
  await hp.click('button:text-is("Daftar / perpanjang member")');
  await d.getByLabel('Nama member').fill('Lilik Maulidia'); await d.locator('text=Member baru.').waitFor();
  await d.locator('.segmen label:has-text("Local")').first().click();
  assert.match(await d.locator('.kotak-hasil').innerText(), /Rp200\.000/);
  await simpanDialog(hp);
  // Belum bayar -> lunas
  await hp.locator('button:text-is("Lunas")').first().click(); await hp.locator('dialog button:text-is("Tandai lunas")').click();
  await hp.waitForSelector('text=Sudah lunas.'); await siap(hp);
  assert.strictEqual(await hp.locator('button:text-is("Lunas")').count(), 0);
  await hp.evaluate(() => scrollTo(0, 0)); await foto(hp, 'g4-kasir-isi');
  await hp.evaluate(() => { A.bukaWa = (n, t) => { window._wa = { n, t }; }; });
  await hp.locator('li.catatan:has-text("Anna Schmidt") button:text-is("Kwitansi")').first().click();
  const wa = await hp.evaluate(() => window._wa); assert.strictEqual(wa.n, '+49 151 2345'); assert.match(wa.t, /RECEIPT/); assert.match(wa.t, /incl\. 2 bonus day/);

  // Kasir minuman
  await nav(hp, 'Kasir Minuman');
  // Cari minuman: yang tidak cocok disembunyikan
  await hp.getByLabel('Cari minuman').fill('pocari');
  assert.strictEqual(await hp.locator('.tombol-barang button:visible').count(), 1); await foto(hp, 'g18-cari-minuman');
  await hp.getByLabel('Cari minuman').fill('xyz'); await hp.waitForSelector('text=Tidak ada minuman yang cocok');
  await hp.getByLabel('Cari minuman').fill('');
  for (const x of ['Pocari Sweat', 'Pocari Sweat', 'Aqua', 'Protein 1 takar']) await hp.click(`.tombol-barang button:has-text("${x}")`);
  assert.match(await hp.locator('.keranjang-total').innerText(), /Rp50\.000/);
  await hp.evaluate(() => window.scrollTo(0, 0)); await hp.waitForFunction(() => !document.querySelector('.bar-keranjang').classList.contains('tertutup'));
  assert.match(await hp.locator('.bar-keranjang').innerText(), /4 barang[\s\S]*Rp50\.000/); await foto(hp, 'g5b-bar-keranjang');
  await hp.click('.bar-keranjang button'); await hp.waitForFunction(() => document.querySelector('.bar-keranjang').classList.contains('tertutup')); // keranjang terlihat, bilah menyingkir
  await hp.locator('.kasir-kartu').scrollIntoViewIfNeeded(); await foto(hp, 'g5-minuman');
  await hp.click('button:text-is("Bayar")'); await hp.waitForSelector('text=Terjual Rp50.000.'); await siap(hp);
  assert.match(await hp.locator('.tombol-barang button:has-text("Pocari Sweat") .sisa').innerText(), /stok 10/);

  // Pengeluaran kas lalu tutup kasir gym
  await nav(hp, 'Kasir Gym'); await hp.click('button:text-is("Pengeluaran kas")'); const kd = hp.locator('dialog');
  // Staff gym hanya memegang gym: pilihan "Untuk" tidak tampil, otomatis untuk gym
  assert.ok(await kd.locator('label.kolom:has(> span:text-is("Untuk"))').isHidden()); await kd.locator('label.kolom:has(> span:text-is("Jenis")) select').selectOption('Es batu / galon');
  await kd.getByLabel('Jumlah uang').fill('20000'); await kd.locator('button:text-is("Simpan")').click(); await hp.waitForSelector('text=Pengeluaran dicatat.'); await siap(hp);
  // Gym membeli minuman sendiri: stok bertambah (uangnya tetap keluar dari laci)
  await hp.click('button:text-is("Pengeluaran kas")'); const kd2 = hp.locator('dialog');
  await kd2.locator('label.kolom:has(> span:text-is("Jenis")) select').selectOption('Stok minuman');
  await kd2.locator('label.kolom:has(> span:text-is("Minuman")) select').selectOption({ label: 'Pocari Sweat · stok 10 botol' });
  await kd2.getByLabel('Jumlah (dalam satuan)').fill('6'); await kd2.getByLabel('Jumlah uang').fill('42000'); await foto(hp, 'g16-kas-stok');
  await kd2.locator('button:text-is("Simpan")').click(); await hp.waitForSelector('text=Pengeluaran dicatat.'); await siap(hp);
  await nav(hp, 'Kasir Minuman'); assert.match(await hp.locator('.tombol-barang button:has-text("Pocari Sweat") .sisa').innerText(), /stok 16/);
  await nav(hp, 'Kasir Gym');
  // Tutup kasir gym hanya admin: staff tidak melihat tombol dan menunya
  assert.strictEqual(await hp.locator('main button:text-is("Tutup kasir gym")').count(), 0);
  assert.strictEqual(await hp.locator('nav.samping button[data-ke="gymTutup"]').count(), 0);
  const staffHp = hp;
  hp = await buat({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await masuk(hp, 'budi.admin', 'Pohon9Kelapa'); await hp.waitForSelector('text=Halo, Budi');
  await nav(hp, 'Tutup Kasir Gym'); await hp.waitForSelector('text=Hitung laci gym');
  const seh = Number((await hp.locator('.kotak-hasil .baris-hasil b').first().innerText()).replace(/\D/g, ''));
  assert.strictEqual(seh, 15000 + 15000 + 40000 + 200000 + 200000 + 50000 - 20000 - 42000, 'seharusnya ' + seh); // 2 tamu local + KITAS dilunasi + perpanjang Anna + Lilik + minuman - kas - stok minuman
  await hp.getByLabel('Uang fisik di laci (hasil hitung)').fill(String(seh)); await hp.getByLabel('Disetor ke bos').fill('250000');
  await hp.locator('.kotak-hasil').scrollIntoViewIfNeeded(); await foto(hp, 'g14-tutup-gym');
  await hp.click('form button:text-is("Tutup kasir gym")'); await hp.click('button:text-is("Ya, tutup kasir")');
  await hp.waitForSelector('dialog >> text=Kasir gym sudah ditutup'); await foto(hp, 'g15-tutup-gym-hasil'); await hp.click('dialog .dialog-kepala button'); await siap(hp);
  await hp.close(); hp = staffHp;

  // Member & stok
  await nav(hp, 'Member'); await foto(hp, 'g6-member');
  // Server lambat: "+ Daftar member baru" diketuk 3 kali -> garis memuat tipis tampil, popup hanya terbuka sekali
  await hp.route('**/api', async (rute) => { await new Promise((r) => setTimeout(r, 900)); await rute.continue(); });
  const baru = hp.locator('button:text-is("+ Daftar member baru")');
  await baru.click(); await baru.click({ force: true }).catch(() => {}); await baru.click({ force: true }).catch(() => {});
  await hp.locator('.muat-buka:not([hidden]) span').waitFor(); await hp.waitForTimeout(250); await foto(hp, 'g6a-memuat-popup');
  await hp.locator('dialog[open]').waitFor(); await hp.waitForTimeout(1200);
  assert.strictEqual(await hp.locator('dialog[open]').count(), 1, 'popup hanya terbuka sekali');
  assert.ok(await hp.locator('.muat-buka').isHidden(), 'garis memuat hilang setelah popup muncul');
  await hp.unroute('**/api'); await hp.locator('dialog[open] .dialog-kepala button').click();
  await hp.click('li.klik:has-text("Anna Schmidt")'); await hp.locator('dialog .hasil-kas').waitFor(); await foto(hp, 'g7-detail-member');
  // Kartu member: digital (gambar untuk WhatsApp) dan permanen (dicetak sekali)
  const nomorAnna = (await hp.locator('dialog .baris-hasil:has-text("Nomor member") b').innerText()).trim(); assert.match(nomorAnna, /^\d{4}$/);
  await hp.click('dialog button:has-text("Kartu member")'); const kmd = hp.locator('dialog').last(); await kmd.locator('.kartu-pratinjau canvas').waitFor(); await foto(hp, 'g7b-kartu-member');
  const [unduhKartu] = await Promise.all([hp.waitForEvent('download'), kmd.locator('button:has-text("Kirim kartu")').click()]);
  assert.strictEqual(unduhKartu.suggestedFilename(), 'Kartu-member-' + nomorAnna + '.png');
  const png = fs.readFileSync(await unduhKartu.path()); assert.strictEqual(png.slice(1, 4).toString(), 'PNG'); fs.writeFileSync(path.join(OUT, 'g7c-kartu.png'), png);
  // Isi QR di kartu: kode aplikasi, tanpa alamat aplikasi (Google Lens tidak menampilkan link)
  const isiQr = (() => {
    const raw = require('child_process').execFileSync('python3', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGBA");sys.stdout.buffer.write(im.size[0].to_bytes(4,"big")+im.size[1].to_bytes(4,"big")+im.tobytes())', path.join(OUT, 'g7c-kartu.png')], { maxBuffer: 1 << 26 });
    const W = raw.readUInt32BE(0), H = raw.readUInt32BE(4);
    const hasil = require('../docs/js/jsqr.js')(new Uint8ClampedArray(raw.buffer, raw.byteOffset + 8, W * H * 4), W, H);
    return hasil && hasil.data;
  })();
  assert.strictEqual(isiQr, 'TCGYM:' + nomorAnna, 'isi QR kartu'); assert.ok(!/http|github|\/\//i.test(isiQr));
  await hp.evaluate(() => { window._cetak = false; window.print = () => { window._cetak = true; }; });
  await kmd.locator('button:text-is("Cetak kartu permanen")').click(); await hp.waitForFunction(() => window._cetak);
  await hp.emulateMedia({ media: 'print' }); assert.ok(await hp.locator('#cetak-formulir.lembar-kartu img').isVisible()); await hp.screenshot({ path: path.join(OUT, 'g7d-kartu-cetak.png') });
  await hp.emulateMedia({ media: 'screen' }); await hp.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  // Kode QR di kartu membuka data member itu langsung
  // (a) aplikasi sudah terbuka
  const dasar = hp.url().split('#')[0];
  await hp.evaluate(() => document.querySelectorAll('dialog[open]').forEach((x) => x.close())); await nav(hp, 'Kasir Gym'); await siap(hp);
  await hp.goto(dasar + '#member-' + nomorAnna); await hp.waitForSelector('h1:text-is("Member Gym")'); await hp.locator('dialog[open] .baris-hasil:has-text("Nomor member")').waitFor();
  assert.match(await hp.locator('dialog[open]').innerText(), /Anna Schmidt/); assert.strictEqual(new URL(hp.url()).hash, '');
  await hp.locator('dialog[open] .dialog-kepala button').click();
  // (b) dibuka dari kamera HP: halaman baru
  const hpQr = await hp.context().newPage(); await hpQr.goto(dasar + '#member-' + nomorAnna);
  await hpQr.locator('dialog[open] .baris-hasil:has-text("Nomor member")').waitFor(); assert.match(await hpQr.locator('dialog[open]').innerText(), /Anna Schmidt/); await hpQr.close();
  await nav(hp, 'Stok Minuman'); await foto(hp, 'g8-stok');
  await hp.click('nav.bawah button[aria-label="Buka semua menu"]'); await foto(hp, 'g9-menu');

  // ---------- Admin di laptop ----------
  const pc = await buat({ viewport: { width: 1366, height: 860 } });
  await masuk(pc, 'budi.admin', 'Pohon9Kelapa'); await pc.waitForSelector('text=Halo, Budi');
  const kartuGym = pc.locator('section.unit-beranda.gym button.metrik:has-text("Pendapatan hari ini")');
  assert.match(await kartuGym.innerText(), /Rp/);
  await kartuGym.click(); await pc.waitForSelector('h1:text-is("Kasir Gym")'); await siap(pc);
  await nav(pc, 'Riwayat Gym'); await pc.waitForSelector('.riwayat-hero'); await foto(pc, 'g10-riwayat');
  assert.match(await pc.locator('.riwayat-hero').innerText(), /Rp1\.070\.000/); // paket 500+200+200, tamu 15+15+50+40, minuman 50
  await pc.click('li.klik'); await pc.locator('dialog h3').first().waitFor(); await foto(pc, 'g11-detail-hari'); await pc.click('dialog .dialog-kepala button');
  await nav(pc, 'Kasir Minuman'); await foto(pc, 'g12-minuman-pc');
  { const st = ok(api('gymAtur', {}, adm)).barang.find((x) => x.id === 'whey12').stok; ok(api('gymOpname', { hitung: [{ id: 'whey12', sistem: st, fisik: 0 }], catatan: 'diganti kemasan box di Whey sachet' }, adm)); }
  await nav(pc, 'Pengaturan Gym'); await bukaTab(pc, 'Minuman');
  { // Cari dan saring barang; barang stok 0 bisa dihapus dari daftar (baru tersimpan setelah Simpan barang)
    const n0 = await pc.locator('.barang-gym:not([hidden])').count();
    await pc.getByLabel('Cari barang').fill('coca'); assert.strictEqual(await pc.locator('.barang-gym:not([hidden])').count(), 2);
    await pc.getByLabel('Cari barang').fill(''); await pc.click('.saring-barang button:has-text("Belum ada modal")');
    const nModal = await pc.locator('.barang-gym:not([hidden])').count(); assert.ok(nModal > 0 && nModal <= n0, 'saring modal ' + nModal);
    assert.strictEqual(await pc.locator('.barang-gym:not([hidden]) input.kosong').count(), nModal);
    await pc.click('.saring-barang button:has-text("Semua")'); assert.strictEqual(await pc.locator('.barang-gym:not([hidden])').count(), n0);
    await pc.click('button[aria-label="Hapus Whey sachet isi 12"]'); await pc.locator('dialog button:text-is("Hapus")').click();
    await pc.waitForFunction((n) => document.querySelectorAll('.barang-gym').length === n, n0 - 1);
  }
  const modalPocari = pc.getByLabel('Modal Pocari Sweat');
  await modalPocari.fill('7000'); await modalPocari.scrollIntoViewIfNeeded(); await foto(pc, 'g13-pengaturan');
  // Kemasan: Whey sachet juga dijual per box isi 12; barang datang 2 box
  const bWhey = pc.locator('.barang-gym').filter({ has: pc.locator('input[aria-label="Satuan Whey sachet"]') });
  await bWhey.locator('summary').click(); await bWhey.getByLabel('Nama kemasan Whey sachet').fill('box'); await bWhey.getByLabel('Isi kemasan Whey sachet').fill('12');
  await bWhey.getByLabel('Harga kemasan Whey sachet').fill('250000'); await bWhey.getByLabel('Tambah stok per kemasan Whey sachet').fill('2');
  assert.match(await bWhey.locator('summary').innerText(), /Kemasan: box isi 12 · Rp250\.000/); await bWhey.scrollIntoViewIfNeeded(); await foto(pc, 'g13b-kemasan');
  await pc.click('button:text-is("Simpan barang")'); await pc.waitForSelector('text=Pengaturan disimpan.'); await siap(pc);
  assert.ok(!ok(api('gymAtur', {}, adm)).barang.some((x) => x.id === 'whey12'), 'Whey sachet isi 12 terhapus');
  await nav(pc, 'Kasir Minuman');
  const tileBox = pc.locator('.tombol-barang button.kemasan:has-text("Whey sachet")'); assert.match(await tileBox.innerText(), /box isi 12[\s\S]*Rp250\.000[\s\S]*stok 3 box/); // 12 + 24 = 36 sachet
  const tileSachet = pc.locator('.tombol-barang button:not(.kemasan)').filter({ has: pc.locator('b', { hasText: /^Whey sachet$/ }) });
  await tileBox.click(); await tileSachet.click();
  assert.match(await tileSachet.locator('.sisa').innerText(), /stok 23 sachet/); await foto(pc, 'g12b-kasir-kemasan');
  await nav(pc, 'Riwayat Gym'); await pc.waitForSelector('.riwayat-hero');
  assert.match(await pc.locator('.baris-ringkas:has-text("Modal minuman terjual")').innerText(), /Rp14\.000/); // 2 Pocari × 7.000
  assert.match(await pc.locator('.baris-ringkas:has-text("Laba minuman")').innerText(), /Rp36\.000/); // 50.000 − 14.000 (yang lain belum punya modal)
  assert.match(await pc.locator('p.galat').innerText(), /belum punya harga modal/); await foto(pc, 'g17-laba-minuman');

  { // Ubah penjualan minuman: 1 botol tidak jadi dibeli, stok kembali
    const tg = ok(api('masuk', { username: 'dewi.gym', kunci: kunci('Kerang8Pantai', 'dewi.gym') })).token;
    const st = () => ok(api('gymStok', {}, tg)).barang.find((x) => x.id === 'coca').stok, s0 = st();
    const nota = ok(api('gymJual', { isi: [{ id: 'coca', jumlah: 2 }], metode: 'tunai' }, tg)).nota;
    const g = await buat({ viewport: { width: 360, height: 780 } }); await masuk(g, 'dewi.gym', 'Kerang8Pantai'); await g.waitForSelector('h1:text-is("Kasir Gym")');
    await nav(g, 'Kasir Minuman'); await siap(g);
    await g.locator('li.catatan', { hasText: '2 Coca Cola' }).first().locator('button:text-is("Ubah")').click();
    const dl = g.locator('dialog[open]'); await dl.locator('button[aria-label="Kurangi Coca Cola"]').click();
    assert.match(await dl.locator('.total-ubah').innerText(), /Total baru\s*Rp10\.000[\s\S]*Sebelumnya Rp20\.000, berkurang Rp10\.000/); await foto(g, 'g19-ubah-penjualan');
    await dl.locator('button:text-is("Simpan perubahan")').click(); await g.waitForSelector('text=Penjualan diubah');
    assert.strictEqual(m.ctx.bacaTabel_('Gym_Penjualan').find((x) => x.nota === nota).jumlah, '1'); assert.strictEqual(st(), s0 - 1);
    await g.close();
  }
  { // Lonceng staff gym: stok habis muncul, diketuk membuka Stok Minuman
    const g = await buat({ viewport: { width: 390, height: 844 } }); await masuk(g, 'dewi.gym', 'Kerang8Pantai'); await g.waitForSelector('h1:text-is("Kasir Gym")');
    const tg = ok(api('masuk', { username: 'dewi.gym', kunci: kunci('Kerang8Pantai', 'dewi.gym') })).token, st = ok(api('gymStok', {}, tg)).barang.find((x) => x.id === 'sprite').stok;
    ok(api('gymOpname', { hitung: [{ id: 'sprite', sistem: st, fisik: 0 }], catatan: 'habis diminum tamu' }, tg));
    await g.evaluate(() => A.cekNotif()); await g.waitForSelector('#lencana:not([hidden])');
    await g.click('button.lonceng'); await g.waitForSelector('li.klik:has-text("Stok habis: Sprite")'); await foto(g, 'g18-lonceng-stok');
    await g.click('li.klik:has-text("Stok habis: Sprite")'); await g.waitForSelector('h1:text-is("Stok Minuman")'); await g.close();
  }
  console.log('Kesalahan di konsol: ' + JSON.stringify(galat)); assert.strictEqual(galat.length, 0);
  await br.close(); tutup(); console.log('e2e gym lulus');
})().catch(async (e) => { console.error(e.message.split('\n').slice(0, 6).join('\n')); console.error((e.stack || '').split('\n').find((x) => x.includes('e2e-gym.js')) || ''); process.exit(1); });
