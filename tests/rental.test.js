'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const T = {};
const masuk = () => [['admin', ''], ['staffhomestay', 'toko'], ['staffgym', ''], ['stafftoko', '']].forEach(([role, lokasi]) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  if (!T[role]) { const r = ok(api('buatAkun', { username: u, nama: 'Uji ' + role, role, lokasi }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); }
  T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
masuk();
const hs = () => T.staffhomestay, adm = () => T.admin, gym = () => T.staffgym;
const M = {};

cek('daftar motor diatur admin di Pengaturan Homestay; terpisah dari layanan (laundry)', () => {
  assert.strictEqual(JSON.stringify(ok(api('hsAtur', {}, adm())).layanan.map((l) => l.nama)), '["Laundry"]');
  tolak(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000 }] }, hs()), 'AKSES');
  tolak(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000 }, { nama: 'Beat', plat: 'dr 2839 gx', harga: 1 }] }, adm()), '', /dobel/);
  ok(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'dr 2839 gx', harga: 200000, lokasi: 'toko' }, { nama: 'Scoopy 110cc', plat: 'DR 1111 AA', harga: 100000, lokasi: 'toko' },
    { nama: 'NMax 155cc', plat: 'DR 5555 GY', harga: 250000, lokasi: 'gym' }] }, adm()));
  ok(api('hsAtur', {}, adm())).motor.forEach((x) => { M[x.nama] = x.id; });
  assert.strictEqual(ok(api('hsAtur', {}, adm())).motor[0].plat, 'DR 2839 GX');
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }] }, adm()));
});
let vLuar;
cek('sewa ke penyewa luar dengan diskon (alasan wajib) dan DP tunai; motor jadi tidak tersedia', () => {
  const p = ok(api('rentalPapan', {}, hs())); assert.strictEqual(JSON.stringify(p.motor.map((x) => x.nama)), '["Vario 125cc","Scoopy 110cc"]'); // hanya lokasi toko
  tolak(api('rentalSimpan', { motor: M['Vario 125cc'], penyewa: 'Marco', mulai: '2027-06-10', sampai: '2027-06-13', harga: 180000 }, hs()), '', /Alasan diskon/);
  tolak(api('rentalSimpan', { motor: M['NMax 155cc'], penyewa: 'Marco', mulai: '2027-06-10', sampai: '2027-06-13' }, hs()), '', /Pilih motor/); // lokasi gym
  vLuar = ok(api('rentalSimpan', { motor: M['Vario 125cc'], penyewa: 'Marco', hp: '+39 333 1234', asal: 'Italy', jaminan: 'Paspor', mulai: '2027-06-10', sampai: '2027-06-13',
    harga: 180000, alasanHarga: 'sewa 3 hari', bayar: { jumlah: 200000, metode: 'tunai' } }, hs())).id;
  const d = ok(api('rentalDetail', { id: vLuar }, hs()));
  assert.strictEqual(d.hari, 3); assert.strictEqual(d.total, 540000); assert.strictEqual(d.dibayar, 200000); assert.strictEqual(d.sisa, 340000); assert.strictEqual(d.plat, 'DR 2839 GX');
  tolak(api('rentalSimpan', { motor: M['Vario 125cc'], penyewa: 'Lain', mulai: '2027-06-10', sampai: '2027-06-11' }, hs()), '', /sedang disewa/);
  // DP tunai masuk laci toko (ikut tutup kasir toko)
  assert.strictEqual(ok(api('tokoHariIni', {}, T.stafftoko)).ringkasan.masuk['Bayar tunai tamu homestay'], 200000);
  // Motor yang sedang disewa tidak bisa dihapus/dinonaktifkan
  const at = ok(api('hsAtur', {}, adm())).motor;
  tolak(api('hsSimpanAtur', { motor: at.filter((x) => x.nama !== 'Vario 125cc') }, adm()), '', /sedang disewa/);
  tolak(api('hsSimpanAtur', { motor: at.map((x) => Object.assign({}, x, { aktif: x.nama !== 'Vario 125cc' })) }, adm()), '', /sedang disewa/);
});
cek('perpanjang, kembali terlambat (hari otomatis bertambah) dengan denda, lalu lunas', () => {
  ok(api('rentalPerpanjang', { id: vLuar, sampai: '2027-06-14' }, hs()));
  setJam('2027-06-15T10:00:00+08:00'); masuk();
  const papan = ok(api('rentalPapan', {}, hs())).rental.find((x) => x.id === vLuar); assert.ok(papan.telat);
  tolak(api('rentalKembali', { id: vLuar, biayaLain: 50000 }, hs()), '', /Keterangan biaya lain/);
  const r = ok(api('rentalKembali', { id: vLuar, biayaLain: 50000, ketBiayaLain: 'spion pecah' }, hs()));
  assert.strictEqual(r.hari, 5); assert.strictEqual(r.total, 5 * 180000 + 50000); assert.strictEqual(r.sisa, 950000 - 200000);
  assert.strictEqual(tabel('Hs_Rental')[0].arsip, ''); // belum lunas: belum siap diarsip
  ok(api('rentalBayar', { id: vLuar, jumlah: 750000, metode: 'tf' }, hs()));
  assert.strictEqual(ok(api('rentalDetail', { id: vLuar }, hs())).sisa, 0);
  assert.strictEqual(tabel('Hs_Rental')[0].arsip, '2027-06-15'); assert.ok(tabel('Hs_Bayar').every((b) => b.arsip === '2027-06-15'));
  tolak(api('rentalKembali', { id: vLuar }, hs()), '', /sudah dikembalikan/);
  assert.strictEqual(ok(api('rentalPapan', {}, hs())).motor.length, 2);
});
let gTamu;
cek('tamu homestay: biaya rental masuk tagihan kamarnya dan dibayar bersama', () => {
  gTamu = ok(api('hsSimpan', { kamar: tabel('Hs_Reservasi').length ? '' : ok(api('hsPapan', {}, hs())).kamar[0].id, tamu: 'Anna', checkin: '2027-06-15', checkout: '2027-06-17', langsungMasuk: true }, hs())).grup;
  const id = ok(api('rentalSimpan', { motor: M['Scoopy 110cc'], grup: gTamu, mulai: '2027-06-15', sampai: '2027-06-17' }, hs())).id;
  const v = tabel('Hs_Rental').find((x) => x.id === id); assert.strictEqual(v.penyewa, 'Anna'); assert.strictEqual(v.grup, gTamu);
  tolak(api('rentalBayar', { id, jumlah: 1000, metode: 'tunai' }, hs()), '', /ditagihkan ke kamar/);
  const d = ok(api('hsDetail', { grup: gTamu }, hs()));
  assert.strictEqual(d.sewaMotor, 200000); assert.strictEqual(d.tagihan, 600000 + 200000); assert.strictEqual(d.rental.length, 1);
  // Checkout tamu: grup belum selesai selama motor belum kembali
  ok(api('hsBayar', { grup: gTamu, jumlah: 800000, metode: 'tunai' }, hs()));
  ok(api('hsCheckout', { id: tabel('Hs_Reservasi').find((x) => x.grup === gTamu).id }, hs()));
  assert.strictEqual(tabel('Hs_Reservasi').find((x) => x.grup === gTamu).arsip, '');
  ok(api('rentalKembali', { id }, hs()));
  assert.ok(tabel('Hs_Reservasi').find((x) => x.grup === gTamu).arsip);
});
cek('lokasi: staff gym tidak melihat rental lokasi toko; batal hanya sebelum ada pembayaran', () => {
  assert.ok(ok(api('rentalPapan', {}, gym())).rental.every((x) => x.lokasi === 'gym'));
  tolak(api('rentalDetail', { id: vLuar }, gym()), 'AKSES');
  const id = ok(api('rentalSimpan', { motor: M['NMax 155cc'], penyewa: 'Budi', mulai: '2027-06-15', sampai: '2027-06-16', bayar: { jumlah: 100000, metode: 'tunai' } }, gym())).id;
  tolak(api('rentalBatal', { id, alasan: 'x' }, gym()), '', /sudah ada pembayaran/);
  const b = tabel('Hs_Bayar').find((x) => x.grup === tabel('Hs_Rental').find((v) => v.id === id).grup);
  ok(api('hsHapusItem', { jenis: 'bayar', id: b.id }, gym()));
  tolak(api('rentalBatal', { id }, gym()), '', /Alasan/);
  ok(api('rentalBatal', { id, alasan: 'tidak jadi' }, gym()));
  assert.strictEqual(tabel('Hs_Rental').find((v) => v.id === id).status, 'batal');
});
cek('rekap bulan: pendapatan rental tercatat; arsip memindahkan rental yang selesai', () => {
  const r = ok(api('hsRiwayat', { bulan: '2027-06' }, adm())).rekap;
  assert.strictEqual(r.rental, 950000 + 100000); assert.strictEqual(r.rentalJumlah, 2); assert.strictEqual(r.rentalHari, 6); // motor Anna kembali di hari yang sama: 1 hari
  setJam('2027-07-05T02:00:00+08:00'); ctx.arsipOtomatis();
  assert.strictEqual(tabel('Hs_Rental').length, 0);
  const idx = tabel('Arsip_Index').find((x) => x.bulan === '2027-06'), ss = ctx.bukaSS_(idx.fileId);
  assert.strictEqual(ctx.bacaTabel_('Hs_Rental', ss).length, 3);
  setJam('2027-07-05T09:00:00+08:00'); masuk();
  assert.strictEqual(ok(api('hsRiwayat', { bulan: '2027-06' }, adm())).rekap.rental, 1050000);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian rental lulus');
