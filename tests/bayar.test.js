'use strict';
// Pembayaran tamu homestay dan rental: tidak boleh melebihi sisa tagihan (tidak ada lebih bayar).
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' }, hstoko: { role: 'staffhomestay', lokasi: 'toko' },
  hsgym: { role: 'staffhomestay', lokasi: 'gym' }, multi: { role: 'staffhomestay', lokasi: 'gym', akses: ['staffgym'] } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masukSemua = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masukSemua();
const lonceng = (k) => ok(api('notif', {}, T[k])).notif;
const ada = (k, pola) => lonceng(k).some((x) => pola.test(x.judul + ' ' + x.isi));

ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 350000, lokasi: 'toko' }, { nama: '102', harga: 350000, lokasi: 'toko' }],
  motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 100000 }, { nama: 'Beat', plat: 'DR 1111 AA', harga: 75000 }] }, T.admin));
const K = {}; ok(api('hsAtur', {}, T.admin)).kamar.forEach((k) => { K[k.nama] = k.id; });
let grup;
cek('reservasi lunas saat dipesan: pembayaran berikutnya ditolak, tidak ada lebih bayar', () => {
  grup = ok(api('hsSimpan', { kamar: K['102'], tamu: 'Tes Lunas', checkin: '2027-06-10', checkout: '2027-06-11', langsungMasuk: true, bayar: { jumlah: 350000, metode: 'tunai' } }, T.admin)).grup;
  assert.strictEqual(ok(api('hsDetail', { grup }, T.admin)).sisa, 0);
  const t = api('hsBayar', { grup, jumlah: 100000, metode: 'tunai' }, T.admin); assert.strictEqual(t.ok, false); assert.match(t.error, /sudah lunas/);
  assert.strictEqual(tabel('Hs_Bayar').filter((b) => b.grup === grup).length, 1);
  assert.strictEqual(ok(api('hsDetail', { grup }, T.admin)).sisa, 0);
});
cek('pembayaran melebihi sisa ditolak; pas sisa diterima; setelah extend boleh bayar lagi sebesar tambahan', () => {
  const g2 = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Tes Sisa', checkin: '2027-06-10', checkout: '2027-06-12', langsungMasuk: true }, T.hstoko)).grup; // Rp700.000
  ok(api('hsBayar', { grup: g2, jumlah: 200000, metode: 'tunai' }, T.hstoko));
  const t = api('hsBayar', { grup: g2, jumlah: 600000, metode: 'tf' }, T.hstoko); assert.strictEqual(t.ok, false); assert.match(t.error, /melebihi sisa tagihan Rp500\.000/);
  ok(api('hsBayar', { grup: g2, jumlah: 500000, metode: 'tf' }, T.hstoko)); assert.strictEqual(ok(api('hsDetail', { grup: g2 }, T.hstoko)).sisa, 0);
  ok(api('hsExtend', { id: tabel('Hs_Reservasi').find((r) => r.grup === g2).id, malam: 1 }, T.hstoko));
  assert.strictEqual(ok(api('hsDetail', { grup: g2 }, T.hstoko)).sisa, 350000);
  const t2 = api('hsBayar', { grup: g2, jumlah: 350001, metode: 'tunai' }, T.hstoko); assert.strictEqual(t2.ok, false);
  ok(api('hsBayar', { grup: g2, jumlah: 350000, metode: 'tunai' }, T.hstoko)); assert.strictEqual(ok(api('hsDetail', { grup: g2 }, T.hstoko)).sisa, 0);
});
cek('tagihan lunas tetapi bon toko masih ada: bon tetap bisa dilunasi tanpa pembayaran kamar', () => {
  ok(api('tokoSimpan', { jenis: 'bon', grup, nominal: 40000 }, T.toko));
  ok(api('hsBayar', { grup, jumlah: 0, metode: 'tunai', lunasiBon: true }, T.admin));
  assert.strictEqual(ok(api('hsDetail', { grup }, T.admin)).bonToko.saldo, 0);
});
cek('rental penyewa luar: bayar melebihi sisa sewa ditolak; setelah lunas tidak bisa bayar lagi', () => {
  const M = ok(api('rentalPapan', {}, T.admin)).motor;
  const id = ok(api('rentalSimpan', { motor: M[0].id, penyewa: 'Marco', mulai: '2027-06-10', sampai: '2027-06-12', bayar: { jumlah: 50000, metode: 'tunai' } }, T.hstoko)).id; // Rp200.000
  const t = api('rentalBayar', { id, jumlah: 200000, metode: 'tunai' }, T.hstoko); assert.strictEqual(t.ok, false); assert.match(t.error, /melebihi sisa sewa Rp150\.000/);
  ok(api('rentalBayar', { id, jumlah: 150000, metode: 'tf' }, T.hstoko));
  const t2 = api('rentalBayar', { id, jumlah: 1000, metode: 'tunai' }, T.hstoko); assert.strictEqual(t2.ok, false); assert.match(t2.error, /sudah lunas/);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian pembayaran lulus');
