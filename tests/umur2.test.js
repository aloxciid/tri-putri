'use strict';
// Audit umur panjang putaran 2: data yang terus bertambah (member gym, pelanggan bon), batas sel Sheets untuk daftar kamar,
// dan penjaga setup setelah pembaruan yang menambah kolom.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2036-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const ukuran = (o) => Buffer.byteLength(JSON.stringify(o));

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masuk();

// 10 tahun gym: 6.000 member, 5.200 di antaranya habis lebih dari setahun
const tgl = (i) => { const d = new Date(Date.UTC(2026, 0, 1) + i * 86400000 * 0.6); return d.toISOString().slice(0, 10); };
const member = [];
for (let i = 0; i < 6000; i++) member.push({ id: 'M' + i.toString(36).padStart(9, '0'), nama: (i === 42 ? 'Siti Rahmawati' : 'Member Lama ' + i), kategori: 'local', hp: i === 42 ? '0812 7777 4242' : '0813' + String(1000000 + i),
  sampai: i < 5200 ? tgl(i) : '2036-' + String(1 + (i % 12)).padStart(2, '0') + '-15', catatan: '', dibuat: '2026-01-01T10:00:00', diubah: '', nomor: String(i + 1).padStart(4, '0') });
ctx.tambahBaris_('Gym_Member', member);
const batasLama = ctx.geserHari_('2036-06-10', -365);
const jumlahAktual = member.filter((x) => x.sampai >= batasLama).length;

cek('Kasir Gym dan Daftar Member hanya mengirim member aktif dan yang habis < 1 tahun (tetap ringan setelah 10 tahun)', () => {
  const g = ok(api('gymHariIni', {}, T.gym));
  assert.strictEqual(g.member.length, jumlahAktual);
  const semua = member.map((x) => ctx.publikMember_(Object.assign({}, x), '2036-06-10'));
  console.log('     ukuran daftar member: ' + Math.round(ukuran(g.member) / 1024) + ' KB (dulu ' + Math.round(ukuran(semua) / 1024) + ' KB)');
  assert.ok(ukuran(g.member) < ukuran(semua) / 4);
  const d = ok(api('gymMember', {}, T.gym));
  assert.strictEqual(d.member.length, jumlahAktual); assert.strictEqual(d.memberLama, 6000 - jumlahAktual);
});

cek('member lama dicari di server lewat nama, nomor (dengan/tanpa nol), atau HP; paling banyak 20 hasil; staff toko tidak bisa', () => {
  const nama = ok(api('gymCariMember', { q: 'siti rahma' }, T.gym)).member; assert.deepStrictEqual(nama.map((x) => x.nomor), ['0043']);
  assert.ok(!nama[0].aktif); assert.ok(Array.isArray(nama[0].riwayat));
  assert.strictEqual(ok(api('gymCariMember', { q: '0043' }, T.gym)).member[0].nama, 'Siti Rahmawati');
  assert.strictEqual(ok(api('gymCariMember', { q: '43' }, T.gym)).member[0].nama, 'Siti Rahmawati');
  assert.strictEqual(ok(api('gymCariMember', { q: '7777 4242' }, T.gym)).member[0].nama, 'Siti Rahmawati');
  assert.strictEqual(ok(api('gymCariMember', { q: 'Member Lama' }, T.gym)).member.length, 20);
  tolak(api('gymCariMember', { q: 'a' }, T.gym), '', /minimal 2/);
  tolak(api('gymCariMember', { q: 'siti' }, T.toko), 'AKSES');
  assert.deepStrictEqual(ok(api('gymCariMember', { q: 'tidak ada siapa pun' }, T.gym)).member, []);
});

cek('member lama datang lagi: perpanjang memakai nomor dan data lamanya (tidak terdaftar dua kali), lalu masuk daftar ringkas', () => {
  const lama = ok(api('gymCariMember', { q: '0043' }, T.gym)).member[0];
  const r = ok(api('gymSimpan', { memberId: lama.id, kategori: 'local', paket: '1m', mulai: '2036-06-10', metode: 'tunai' }, T.gym));
  assert.strictEqual(r.kartu.nomor, '0043');
  assert.strictEqual(tabel('Gym_Member').filter((x) => x.nama === 'Siti Rahmawati').length, 1);
  assert.ok(ok(api('gymHariIni', {}, T.gym)).member.some((x) => x.nomor === '0043' && x.aktif));
});

// Toko: 1.500 pelanggan bon (1.000 lunas dan tidak aktif lebih dari 2 tahun), 4.000 catatan terbaru
cek('halaman Bon: riwayat tetap benar, pelanggan lama yang lunas tidak dikirim; daftar pelanggan di formulir ikut ringan', () => {
  const p = [];
  for (let i = 0; i < 1500; i++) p.push({ id: 'P' + i.toString(36).padStart(8, '0'), nama: 'Pelanggan ' + i, saldo: i < 1000 ? '0' : String(10000 * (i % 7)), diubah: i < 1000 ? '2031-01-01T10:00:00' : '2036-05-01T10:00:00', grup: '' });
  ctx.tambahBaris_('Toko_Pelanggan', p);
  const tx = [];
  for (let i = 0; i < 4000; i++) tx.push({ id: 'T' + i.toString(36).padStart(8, '0'), tanggal: '2036-06-0' + (1 + (i % 9)), jenis: i % 2 ? 'bon' : 'bayarbon', nama: 'Pelanggan ' + (1000 + (i % 500)), bank: '', nominal: '1000', admin: '0',
    gratis: '', metode: 'tunai', cara: '', item: '', jumlah: '', foto1: '', foto2: '', catatan: '', tutupId: 'X', oleh: 'U', olehNama: 'Uji', dibuat: '2036-06-01T10:00:00', diubah: '' });
  ctx.tambahBaris_('Toko_Transaksi', tx);
  const mulaiMs = Date.now();
  const b = ok(api('tokoBon', {}, T.toko));
  const lama = Date.now() - mulaiMs;
  console.log('     halaman Bon dengan 1.500 pelanggan + 4.000 catatan: ' + lama + ' ms');
  assert.strictEqual(b.pelanggan.length, 500); assert.strictEqual(b.pelangganLama, 1000);
  // Riwayat pelanggan 1001 sama dengan cara menghitung lama (disaring satu per satu)
  const p1 = b.pelanggan.find((x) => x.nama === 'Pelanggan 1001');
  const harap = tx.filter((t) => t.nama.toLowerCase() === 'pelanggan 1001').slice(-20).reverse().map((t) => t.jenis);
  assert.deepStrictEqual(p1.riwayat.map((x) => x.jenis), harap); assert.strictEqual(p1.riwayat.length, 8);
  assert.strictEqual(ok(api('tokoHariIni', {}, T.toko)).pelanggan.length, 500);
  // Pelanggan lama yang lunas bon lagi: dikenali lewat namanya (tidak dobel), lalu tampil lagi
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Pelanggan 7', nominal: 25000 }, T.toko));
  assert.strictEqual(tabel('Toko_Pelanggan').filter((x) => x.nama === 'Pelanggan 7').length, 1);
  assert.ok(ok(api('tokoBon', {}, T.toko)).pelanggan.some((x) => x.nama === 'Pelanggan 7' && x.saldo === 25000));
});

cek('toko ramai lupa tutup kasir 3 hari (1.500 catatan terbuka): semua catatan terbaca dan ikut tutup kasir (dulu sebagian terlewat)', () => {
  const m3 = muat(new Date(Date.parse('2036-07-01T09:00:00+08:00')).toISOString());
  m3.ctx.setup();
  const rows = [];
  for (let i = 0; i < 1500; i++) {
    const hari = '2036-07-0' + (1 + Math.floor(i / 500));
    rows.push({ id: 'T' + i.toString(36).padStart(8, '0'), tanggal: hari, jenis: 'transfer', nama: '', bank: 'BRI', nominal: '1000', admin: '0', gratis: 'bos', metode: 'tunai', cara: '',
      item: '', jumlah: '', foto1: '', foto2: '', catatan: '', tutupId: '', oleh: 'U', olehNama: 'Uji', dibuat: hari + 'T' + String(8 + Math.floor((i % 500) / 50)).padStart(2, '0') + ':00:00', diubah: '' });
  }
  m3.ctx.tambahBaris_('Toko_Transaksi', rows);
  assert.strictEqual(m3.ctx.transaksiTerbuka_().length, 1500);
  assert.strictEqual(m3.ctx.bacaEkor_('Toko_Transaksi', () => false, null, 4000).length, 1500);
  // Tutup susulan tanggal 1 dan 2 mengambil tepat 500 catatan masing-masing
  const sampai = (t) => m3.ctx.sampaiTanggal_(m3.ctx.transaksiTerbuka_(), t).length;
  assert.strictEqual(sampai('2036-07-01'), 500); assert.strictEqual(sampai('2036-07-02'), 1000); assert.strictEqual(sampai('2036-07-03'), 1500);
});

cek('batas kamar paling banyak 150: 150 kamar dengan 5 foto masih muat di satu sel Sheets (50.000 karakter)', () => {
  tolak(api('sistemSimpan', { batas: { kamarMaks: 151 } }, sa), '', /Jumlah kamar paling banyak harus 1 sampai 150/);
  ok(api('sistemSimpan', { batas: { kamarMaks: 150 } }, sa));
  const kamar = Array.from({ length: 150 }, (_, i) => ({ nama: 'Kamar Deluxe ' + (i + 1), harga: 350000, lokasi: i % 2 ? 'gym' : 'toko', tipe: 'Double Bed Deluxe View' }));
  ok(api('hsSimpanAtur', { kamar, motor: [] }, T.admin));
  const isi = ctx.aturHs_('kamar').map((k) => Object.assign({}, k, { foto: Array.from({ length: 5 }, () => 'F203606-' + 'abcdef123456') }));
  assert.ok(JSON.stringify(isi).length < 50000, 'daftar kamar ' + JSON.stringify(isi).length + ' karakter');
});

cek('penjaga setup: kode baru menambah kolom tapi setup belum dijalankan -> simpan ditolak, baca tetap bisa, email teknis sekali; setelah setup normal', () => {
  ok(api('sistemSimpan', { emailTeknis: 'teknis@contoh.test' }, sa));
  assert.ok(ctx.skemaSiap_());
  ctx.SKEMA.Toko_Transaksi.push('kasir'); // meniru kode versi berikutnya
  assert.ok(!ctx.skemaSiap_());
  const a = gas.surat.length;
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, gratis: 'bos' }, T.toko), 'SETUP', /setup belum dijalankan/);
  tolak(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym), 'SETUP');
  const s = gas.surat.slice(a); assert.strictEqual(s.length, 1, 'email teknis sekali saja'); assert.match(s[0].subject, /Setup belum dijalankan setelah pembaruan/); assert.strictEqual(s[0].to, 'teknis@contoh.test');
  ok(api('tokoHariIni', {}, T.toko)); ok(api('gymHariIni', {}, T.gym));               // membaca tetap bisa
  ok(api('masuk', { username: 'uji.toko', kunci: kunci('Sanditoko!9', 'uji.toko') })); // masuk tetap bisa
  assert.ok(ctx.masalahTeknis_(false).some((x) => x.kode === 'setup'));
  assert.ok(!ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Setup sesuai versi kode').ok);
  ctx.setup(); masuk();
  assert.ok(ctx.skemaSiap_());
  const id = ok(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, gratis: 'bos' }, T.toko)).id;
  assert.strictEqual(tabel('Toko_Transaksi').find((x) => x.id === id).nominal, '1000'); // tersimpan di kolom yang benar
  assert.ok(ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Setup sesuai versi kode').ok);
});

cek('kolom baru disisipkan di TENGAH tabel sebelum setup: data tetap terbaca benar (menurut judul kolom); pemicu otomatis menunggu setup', () => {
  masuk();
  ok(api('gymSimpan', { kategori: 'foreigner', paket: '1x', metode: 'tunai' }, T.gym));
  const sebelum = ok(api('gymHariIni', {}, T.gym)).kunjungan[0];
  ctx.SKEMA.Gym_Kunjungan.splice(3, 0, 'ruang'); ctx.SKEMA.Toko_Transaksi.splice(2, 0, 'shift');
  const g = ok(api('gymHariIni', {}, T.gym)).kunjungan[0];
  assert.strictEqual(g.harga, sebelum.harga); assert.strictEqual(g.kategori, 'foreigner'); assert.strictEqual(g.paket, sebelum.paket);
  assert.ok(ok(api('tokoHariIni', {}, T.toko)).transaksi.length >= 0);
  assert.ok(ctx.cariId_('Gym_Kunjungan', g.id).harga === String(sebelum.harga));
  // Pemicu (yang juga menulis data) tidak berjalan sebelum setup: tercatat gagal dan diemail
  assert.throws(() => ctx.pengingatTutupKasir(), /setup belum dijalankan/);
  assert.match(ctx.bacaJalan_('pengingatTutupKasir').e, /setup belum dijalankan/);
  ctx.setup(); masuk();
  ctx.pengingatTutupKasir();
  const lagi = ok(api('gymHariIni', {}, T.gym)).kunjungan[0]; assert.strictEqual(lagi.harga, sebelum.harga);
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym));
});

console.log(n + ' pengujian umur panjang putaran 2 lulus');
