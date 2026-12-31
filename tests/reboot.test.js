'use strict';
/* Reboot: uji coba lengkap (pengaturan usaha diubah, transaksi, foto kamar, arsip bulanan pertama sudah berjalan), lalu reboot:
   yang tersisa hanya akun, log keamanan, dan pengaturan sistem. Aplikasi lalu dipakai dari nol tanpa sisa. */
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2026-11-20T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (tgl, jam) => gas.setSekarang(new Date(Date.parse(tgl + 'T' + jam + ':00+08:00')).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RS = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RS) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko', akses: ['staffhomestay'], lokasi: 'toko' }, gym: { role: 'staffgym' } }, K = {}, T = {};
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); K[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k] })); });
const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: K[k] })).token; });
masuk();
const konfAdm = () => ok(api('konfirmasi', { kunci: K.admin }, T.admin));
let kamar, motor;


cek('uji coba November-Desember: pengaturan usaha diubah, transaksi di semua usaha, foto kamar, tutup kasir, arsip bulanan pertama', () => {
  ok(api('sistemSimpan', { emailTeknis: 'teknis@contoh.test' }, sa));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }], motor: [{ nama: 'Vario', plat: 'DK 1 A', harga: 75000, lokasi: 'toko' }], jamCheckout: '12:00' }, sa));
  const at = ok(api('hsAtur', {}, sa)); kamar = at.kamar[0].id; motor = at.motor[0].id;
  ok(api('hsFoto', { kamar, foto: Buffer.from([0xFF, 0xD8, 0xFF, 0xE0].concat(Array(200).fill(7), [0xFF, 0xD9])).toString('base64') }, sa));
  ok(api('tokoSimpanAtur', { uangAwal: 300000, jamTutup: '21:30' }, T.admin));
  ok(api('gymSimpanAtur', { paket: ok(api('gymAtur', {}, T.admin)).paket.filter((p) => !(p.jenis === 'hari' && p.n > 1)), mitra: [{ nama: 'Hostel Latihan', tarifTamu: 40000 }] }, T.admin));
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Pak Latihan', nominal: 40000 }, T.toko));
  ok(api('gymSimpan', { nama: 'Member Latihan', kategori: 'local', paket: '1m', mulai: '2026-11-20', metode: 'tunai' }, T.gym));
  ok(api('hsSimpan', { kamar, tamu: 'Tamu Latihan', checkin: '2026-11-20', checkout: '2026-11-22', langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tf' } }, T.toko));
  ok(api('biayaSimpan', { tanggal: '2026-11-20', unit: 'umum', kategori: 'Listrik', jumlah: 500000, metode: 'tf' }, T.admin));
  // Arsip bulanan November berjalan 5 Desember
  setJam('2026-12-05', '02:00'); ctx.arsipOtomatis(); masuk();
  assert.ok(tabel('Arsip_Index').length >= 1, 'arsip pertama sudah berjalan');
});

cek('dari aplikasi: kosongkan ditolak setelah arsip, dan reboot tidak bisa (hanya lewat editor Apps Script)', () => {
  setJam('2026-12-31', '21:00'); masuk();
  sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RS) })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  tolak(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, sa), /sudah pernah berjalan/);
  tolak(api('kosongkanLatihan', { konfirmasi: 'REBOOT', semua: true }, sa), /Ketik KOSONGKAN/);
  tolak(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN', semua: true }, sa), /sudah pernah berjalan/);
  assert.ok(tabel('Hs_Reservasi').length > 0 && tabel('Arsip_Index').length > 0, 'tidak ada yang dikosongkan');
});

cek('REBOOT: semua data dan pengaturan usaha pindah ke file LATIHAN; tetap: akun, log, email teknis', () => {
  const users = JSON.stringify(tabel('Users').map((u) => [u.username, u.role, u.unit, u.lokasi, u.akses]));
  // Run pertama di editor: hanya pemeriksaan, tidak ada yang berubah
  const cekDulu = ctx.rebootAplikasi();
  assert.match(cekDulu, /REBOOT BELUM DIJALANKAN[\s\S]*Hs_Reservasi 1[\s\S]*SEKALI LAGI dalam 10 menit/);
  assert.ok(tabel('Hs_Reservasi').length === 1 && tabel('Pengaturan').some((r) => r.kunci === 'homestay.kamar'));
  // Lebih dari 10 menit kemudian: dianggap pemeriksaan baru lagi
  setJam('2026-12-31', '21:15'); assert.match(ctx.rebootAplikasi(), /REBOOT BELUM DIJALANKAN/); assert.strictEqual(tabel('Hs_Reservasi').length, 1);
  // Run kedua dalam 10 menit: reboot berjalan
  setJam('2026-12-31', '21:20'); const selesai = ctx.rebootAplikasi();
  assert.match(selesai, /^REBOOT SELESAI\. \d+ baris dipindah ke file LATIHAN Tri Putri/);
  const x = { file: selesai.match(/file (LATIHAN Tri Putri [^ ]+ \d+)/)[1] };
  ctx.TABEL_LATIHAN.concat(['Foto', 'Arsip_Index']).forEach((t) => assert.strictEqual(tabel(t).length, 0, t));
  assert.strictEqual(JSON.stringify(tabel('Users').map((u) => [u.username, u.role, u.unit, u.lokasi, u.akses])), users, 'akun tidak berubah');
  const sisaAtur = tabel('Pengaturan').map((r) => r.kunci);
  assert.ok(sisaAtur.every((k) => /^(sistem|migrasi)\./.test(k) || /\.(terakhir|dibukaUlang|bonIpos)$/.test(k)), sisaAtur.join(','));
  assert.strictEqual(ok(api('sistemAtur', {}, sa)).emailTeknis, 'teknis@contoh.test');
  assert.ok(tabel('Log').some((l) => l.aksi === 'REBOOT' && l.username === 'apps-script'));
  assert.strictEqual(ctx.rebootAplikasi().slice(0, 23), 'REBOOT BELUM DIJALANKAN', 'run berikutnya kembali ke pemeriksaan');
  // Salinan lengkap ada di file LATIHAN
  const id = Object.keys(gas.files).find((k) => gas.files[k].name === x.file && !gas.files[k].trashed); assert.ok(id, 'file LATIHAN ada');
  const ss = gas.files[id].ss;
  assert.ok(ctx.bacaTabel_('Pengaturan', ss).some((r) => r.kunci === 'homestay.kamar'), 'pengaturan lama tersalin');
  assert.ok(ctx.bacaTabel_('Hs_Reservasi', ss).length === 1 && ctx.bacaTabel_('Arsip_Index', ss).length >= 1);
});

cek('setelah reboot: pengaturan kembali ke bawaan, semua akun masuk dengan password lama, aplikasi dipakai dari nol', () => {
  masuk();
  const hs = ok(api('hsAtur', {}, sa)); assert.strictEqual(hs.kamar.length, 0); assert.strictEqual(hs.motor.length, 0);
  const g = ok(api('gymAtur', {}, T.admin)); assert.ok(g.paket.some((p) => p.jenis === 'hari' && p.n === 7), 'paket gym bawaan kembali'); assert.strictEqual(g.mitra.length, 0);
  const t = ok(api('tokoHariIni', {}, T.admin)); assert.strictEqual(t.uangKemarin, 0); assert.strictEqual(t.terakhir, ''); assert.strictEqual(t.pelanggan.length, 0);
  assert.strictEqual(ok(api('daftarArsip', {}, sa)).arsip.length, 0);
  assert.strictEqual(ctx.bonIpos_().saldo, 0, 'saldo bon iPos kosong');
  const B = ok(api('beranda', {}, T.admin)); assert.strictEqual(B.hariIni.homestay.kamar, 0); assert.strictEqual(B.hariIni.gym.member.aktif, 0);
  // Mulai lagi
  setJam('2027-01-01', '09:00'); masuk();
  sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RS) })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  ok(api('hsSimpanAtur', { kamar: [{ nama: 'A1', harga: 350000, lokasi: 'toko' }], motor: [] }, sa));
  const k = ok(api('hsAtur', {}, sa)).kamar[0].id;
  ok(api('hsSimpan', { kamar: k, tamu: 'Tamu Pertama', checkin: '2027-01-01', checkout: '2027-01-02', langsungMasuk: true }, T.toko));
  const m1 = ok(api('gymSimpan', { nama: 'Member Pertama', kategori: 'local', paket: '1m', mulai: '2027-01-01', metode: 'tunai' }, T.gym));
  assert.strictEqual(m1.kartu.nomor, '0001', 'nomor kartu member mulai dari 0001');
  const h = ok(api('tokoHariIni', {}, T.admin)), s = h.uangKemarin + 100000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-01-01', penjualan: 100000, laba: 10000, fisik: s, setor: 0, seharusnya: s }, T.admin));
  assert.strictEqual(ctx.periksaLog_(), '');
});

console.log(n + ' pengujian reboot lulus');
