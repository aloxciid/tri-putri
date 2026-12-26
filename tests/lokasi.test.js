'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const T = {};
['admin', 'stafftoko', 'staffgym'].forEach((role) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u), r = ok(api('buatAkun', { username: u, nama: 'Uji ' + role, role }, sa));
  ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
const toko = () => T.stafftoko, gym = () => T.staffgym, adm = () => T.admin;
const K = {};

cek('kamar per lokasi: staff toko hanya melihat homestay lokasi toko, staff gym lokasi gym', () => {
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: '102', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }] }, adm()));
  ok(api('hsPapan', {}, adm())).kamar.forEach((k) => { K[k.nama] = k.id; });
  assert.strictEqual(JSON.stringify(ok(api('hsPapan', {}, toko())).kamar.map((k) => k.nama)), '["101","102"]');
  assert.strictEqual(JSON.stringify(ok(api('hsPapan', {}, gym())).kamar.map((k) => k.nama)), '["G1"]');
  tolak(api('hsSimpan', { kamar: K.G1, tamu: 'X', checkin: '2027-06-10', checkout: '2027-06-11' }, toko()), '', /Pilih kamar/);
  tolak(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 1, lokasi: 'bulan' }] }, adm()), '', /Lokasi/);
});
let grupAnna, grupJohn;
cek('tutup kasir toko ikut menghitung uang tunai tamu homestay lokasi toko dan pengeluaran kas', () => {
  grupAnna = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Anna', checkin: '2027-06-10', checkout: '2027-06-12', langsungMasuk: true }, toko())).grup;
  ok(api('hsBayar', { grup: grupAnna, jumlah: 600000, metode: 'tunai' }, toko()));
  ok(api('hsBayar', { grup: grupAnna, jumlah: 100000, metode: 'tf' }, toko())); // transfer tidak masuk laci
  ok(api('kasSimpan', { kategori: 'Kebersihan', keterangan: 'sabun kamar', jumlah: 25000 }, toko()));
  tolak(api('kasSimpan', { kategori: 'Lainnya', jumlah: 1000 }, toko()), '', /Keterangan/);
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 500000, bank: 'BRI', admin: 10000 }, toko()));
  const h = ok(api('tokoHariIni', {}, toko()));
  assert.strictEqual(h.ringkasan.masuk['Bayar tunai tamu homestay'], 600000); assert.strictEqual(h.ringkasan.keluar['Pengeluaran kas'], 25000);
  assert.strictEqual(h.ringkasan.kas, 510000 + 600000 - 25000); assert.strictEqual(h.kas.length, 1); assert.strictEqual(h.tamuHomestay[0].tamu, 'Anna');
  const s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 1000000, laba: 100000, fisik: s, setor: s - 200000, seharusnya: s }, adm()));
  const b = tabel('Hs_Bayar'); assert.ok(b.find((x) => x.metode === 'tunai').tutup.startsWith('K')); assert.strictEqual(b.find((x) => x.metode === 'tf').tutup, '-');
  assert.ok(tabel('Kas')[0].tutup.startsWith('K'));
  tolak(api('hsHapusItem', { jenis: 'bayar', id: b.find((x) => x.metode === 'tunai').id }, adm()), '', /tutup kasir/);
  tolak(api('kasHapus', { id: tabel('Kas')[0].id }, toko()), '', /tutup kasir/);
  assert.strictEqual(ok(api('tokoHariIni', {}, toko())).ringkasan.kas, 0); // sudah ditutup: tidak terhitung lagi
});
cek('buka ulang tutup kasir toko melepas uang homestay dan kas', () => {
  ok(api('konfirmasi', { kunci: kunci('sandiUjiadmin9', 'uji.admin') }, adm()));
  ok(api('tokoBukaUlang', { id: tabel('Toko_Tutup')[0].id, alasan: 'cek ulang' }, adm()));
  assert.strictEqual(tabel('Kas')[0].tutup, ''); assert.strictEqual(tabel('Hs_Bayar').find((x) => x.metode === 'tunai').tutup, '');
  const h = ok(api('tokoHariIni', {}, toko())), s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 1000000, laba: 100000, fisik: s, setor: s - 200000, seharusnya: s }, adm()));
});
cek('bon toko ditagihkan ke kamar, lalu dilunasi bersama tagihan homestay', () => {
  ok(api('tokoSimpan', { jenis: 'bon', grup: grupAnna, nominal: 85000 }, toko()));
  ok(api('tokoSimpan', { jenis: 'bon', grup: grupAnna, nominal: 15000 }, toko()));
  assert.strictEqual(tabel('Toko_Pelanggan').length, 1); assert.strictEqual(tabel('Toko_Pelanggan')[0].grup, grupAnna);
  const d = ok(api('hsDetail', { grup: grupAnna }, toko())); assert.strictEqual(d.bonToko.saldo, 100000); assert.strictEqual(d.bonToko.riwayat.length, 2);
  ok(api('hsBayar', { grup: grupAnna, jumlah: 0, metode: 'tunai', lunasiBon: true }, toko())); // hanya bon
  assert.strictEqual(ok(api('hsDetail', { grup: grupAnna }, toko())).bonToko.saldo, 0);
  const t = ok(api('tokoHariIni', {}, toko())); assert.strictEqual(t.ringkasan.masuk['Bayar bon (tunai)'], 100000); // masuk laci toko
  tolak(api('hsBayar', { grup: grupAnna, jumlah: 0, metode: 'tunai', lunasiBon: true }, toko()), '', /tidak punya bon/);
});
cek('tutup kasir gym: tamu, minuman, homestay lokasi gym, dan pengeluaran kas', () => {
  const atur = ok(api('gymAtur', {}, adm())); ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, { tambah: b.pakaiStok === false ? 0 : 10 })) }, adm()));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, gym()));
  ok(api('gymSimpan', { kategori: 'foreigner', paket: '1x', metode: 'tf' }, gym()));
  const idBelum = ok(api('gymSimpan', { kategori: 'kitas', paket: '1x', status: 'belum' }, gym())).id;
  ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 2 }], metode: 'tunai' }, gym()));
  grupJohn = ok(api('hsSimpan', { kamar: K.G1, tamu: 'John', checkin: '2027-06-10', checkout: '2027-06-11', langsungMasuk: true }, gym())).grup;
  ok(api('hsBayar', { grup: grupJohn, jumlah: 250000, metode: 'tunai' }, gym()));
  ok(api('kasSimpan', { kategori: 'Es batu / galon', unit: 'gym', jumlah: 20000 }, gym()));
  ok(api('kasSimpan', { kategori: 'Kebersihan', unit: 'homestay', jumlah: 10000 }, gym()));
  tolak(api('hsBayar', { grup: grupJohn, jumlah: 0, metode: 'tunai', lunasiBon: true }, gym()), '', /tidak punya bon/);
  tolak(api('gymKasir', {}, gym()), 'AKSES'); tolak(api('gymTutup', { tanggal: '2027-06-10', fisik: 0, setor: 0, seharusnya: 0 }, gym()), 'AKSES');
  const kx = ok(api('gymKasir', {}, adm()));
  assert.strictEqual(kx.masuk, 15000 + 10000 + 250000); assert.strictEqual(kx.keluar, 30000); assert.strictEqual(kx.kas.length, 2);
  assert.strictEqual(ok(api('tokoHariIni', {}, toko())).ringkasan.masuk['Bayar tunai tamu homestay'], undefined); // tidak bocor ke laci toko
  const s = kx.uangKemarin + kx.masuk - kx.keluar;
  tolak(api('gymTutup', { tanggal: '2027-06-10', fisik: s - 5000, setor: 0, seharusnya: s }, adm()), '', /Catatan harus diisi/);
  const r = ok(api('gymTutup', { tanggal: '2027-06-10', fisik: s - 5000, setor: 200000, seharusnya: s, catatan: 'kembalian' }, adm()));
  assert.strictEqual(r.selisih, -5000); assert.strictEqual(ok(api('gymKasir', {}, adm())).uangKemarin, s - 5000 - 200000);
  const lokal = tabel('Gym_Kunjungan').find((k) => k.kategori === 'local');
  tolak(api('gymSimpan', { id: lokal.id, kategori: 'local', paket: '1x', metode: 'tf' }, adm()), '', /tutup kasir gym/);
  // belum bayar dilunasi besok tunai: masuk tutup kasir berikutnya
  ok(api('gymLunas', { id: idBelum, metode: 'tunai' }, gym())); assert.strictEqual(ok(api('gymKasir', {}, adm())).masuk, 40000);
  tolak(api('gymTutup', { tanggal: '2027-06-10', fisik: 0, setor: 0, seharusnya: 0 }, adm()), '', /sudah ditutup/);
  tolak(api('gymRiwayatTutup', {}, gym()), 'AKSES'); assert.strictEqual(ok(api('gymRiwayatTutup', { bulan: '2027-06' }, adm())).tutup.length, 1);
});
cek('buka ulang tutup kasir gym (admin, password, alasan)', () => {
  const id = tabel('Gym_Tutup')[0].id;
  tolak(api('gymBukaUlang', { id, alasan: 'x' }, gym()), 'AKSES');
  ok(api('konfirmasi', { kunci: kunci('sandiUjiadmin9', 'uji.admin') }, adm()));
  tolak(api('gymBukaUlang', { id }, adm()), '', /Alasan/);
  ok(api('gymBukaUlang', { id, alasan: 'salah hitung' }, adm()));
  assert.strictEqual(tabel('Gym_Tutup').length, 0); assert.strictEqual(ok(api('gymKasir', {}, adm())).masuk, 15000 + 10000 + 250000 + 40000);
});
cek('laporan: barang toko untuk gym dan pengeluaran kas mengurangi laba unitnya', () => {
  gas.setSekarang(new Date(Date.parse('2027-06-11T20:00:00+08:00')).toISOString());
  ['stafftoko', 'admin'].forEach((role) => { const u = 'uji.' + role; T[role] = ok(api('masuk', { username: u, kunci: kunci('sandiUji' + role + '9', u) })).token; });
  ok(api('tokoSimpan', { jenis: 'untukgym', nama: 'Tisu', nominal: 30000 }, toko()));
  const h = ok(api('tokoHariIni', {}, toko())), s = h.uangKemarin + 500000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-11', penjualan: 500000, laba: 50000, fisik: s, setor: s, seharusnya: s }, adm()));
  const r = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan.ringkas;
  assert.strictEqual(r.untukGym, 30000); assert.strictEqual(r.kasGym, 20000); assert.strictEqual(r.kasHomestay, 25000 + 10000);
  assert.strictEqual(r.gymBersih, r.gym - 30000 - 20000); assert.strictEqual(r.homestayBersih, r.homestay - 35000);
  assert.strictEqual(r.homestayToko, 700000); assert.strictEqual(r.homestayGym, 250000);
  assert.strictEqual(r.laba, r.labaToko + r.gymBersih + r.homestayBersih);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian lokasi lulus');
