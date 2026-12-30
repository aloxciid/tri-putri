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
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u), r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama: 'Uji ' + role, role }, sa));
  ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
const toko = () => T.stafftoko, gym = () => T.staffgym, adm = () => T.admin;
const aqua = () => ok(api('gymAtur', {}, adm())).barang.find((b) => b.id === 'aqua');

cek('harga modal minuman diatur admin; galon toko tidak berubah', () => {
  const atur = ok(api('gymAtur', {}, adm()));
  ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, { modal: b.id === 'aqua' ? 4000 : 0 })) }, adm()));
  assert.strictEqual(aqua().modal, 4000); assert.strictEqual(aqua().stok, 0);
  assert.ok(ok(api('tokoAtur', {}, adm())).galon.every((g) => g.modal === undefined));
  // Simpan tanpa kolom modal (misalnya layar lama) tidak menghapus modal
  ok(api('gymSimpanAtur', { barang: ok(api('gymAtur', {}, adm())).barang.map((b) => { const x = Object.assign({}, b); delete x.modal; return x; }) }, adm()));
  assert.strictEqual(aqua().modal, 4000);
});
cek('minuman dari toko: stok gym bertambah, laci toko berkurang, ubah dan hapus ikut menyesuaikan stok', () => {
  const h = ok(api('tokoHariIni', {}, toko())); assert.ok(h.barangGym.find((b) => b.id === 'aqua' && b.modal === 4000));
  const id = ok(api('tokoSimpan', { jenis: 'stokgym', item: 'aqua', jumlah: 24, nominal: 96000 }, toko())).id;
  assert.strictEqual(aqua().stok, 24);
  assert.strictEqual(ok(api('tokoHariIni', {}, toko())).ringkasan.kas, -96000);
  ok(api('tokoSimpan', { id, jenis: 'stokgym', item: 'aqua', jumlah: 12, nominal: 48000 }, toko())); assert.strictEqual(aqua().stok, 12);
  ok(api('tokoHapus', { id }, toko())); assert.strictEqual(aqua().stok, 0);
  ok(api('tokoSimpan', { jenis: 'stokgym', item: 'aqua', jumlah: 24, nominal: 96000 }, toko()));
  tolak(api('tokoSimpan', { jenis: 'stokgym', item: 'scoop', jumlah: 1, nominal: 1 }, toko()), '', /Pilih minuman gym/);
});
cek('stok gym yang sudah terjual tidak bisa ditarik lagi lewat catatan toko', () => {
  ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 20 }], metode: 'tunai' }, gym()));
  const t = tabel('Toko_Transaksi').find((x) => x.jenis === 'stokgym');
  tolak(api('tokoHapus', { id: t.id }, toko()), '', /tinggal 4/);
  assert.strictEqual(tabel('Gym_Penjualan')[0].modal, '4000');
});
cek('gym membeli minuman sendiri lewat pengeluaran kas: stok bertambah, bukan biaya', () => {
  tolak(api('kasSimpan', { kategori: 'Stok minuman', lokasi: 'gym', unit: 'homestay', item: 'aqua', qty: 10, jumlah: 35000 }, adm()), '', /hanya untuk gym/);
  tolak(api('kasSimpan', { kategori: 'Stok minuman', item: 'aqua', qty: 10, jumlah: 35000 }, toko()), 'AKSES', /tidak memegang laci/); // staff toko tanpa homestay
  const id = ok(api('kasSimpan', { kategori: 'Stok minuman', unit: 'gym', item: 'aqua', qty: 10, jumlah: 35000 }, gym())).id;
  assert.strictEqual(aqua().stok, 14); assert.strictEqual(tabel('Kas').find((k) => k.id === id).keterangan, '10 ' + aqua().nama);
  assert.strictEqual(ok(api('gymKasir', {}, adm())).keluar, 35000); // uang laci gym tetap berkurang
  ok(api('kasHapus', { id }, gym())); assert.strictEqual(aqua().stok, 4);
  ok(api('kasSimpan', { kategori: 'Stok minuman', unit: 'gym', item: 'aqua', qty: 10, jumlah: 35000 }, gym()));
  ok(api('kasSimpan', { kategori: 'Es batu / galon', unit: 'gym', jumlah: 20000 }, gym()));
});
cek('laporan: modal minuman dipotong sekali, minuman dari toko dan kas stok tidak dipotong lagi', () => {
  // Minuman yang terjual sebelum modalnya diisi: modal kosong, dihitung pakai modal yang diisi belakangan
  ok(api('gymSimpanAtur', { barang: ok(api('gymAtur', {}, adm())).barang.map((b) => Object.assign({}, b, { tambah: b.id === 'coca' ? 5 : 0 })) }, adm()));
  const atur = ok(api('gymAtur', {}, adm()));
  ok(api('gymJual', { isi: [{ id: 'coca', jumlah: 2 }], metode: 'tunai' }, gym()));
  assert.strictEqual(tabel('Gym_Penjualan').find((j) => j.item === 'coca').modal, '');
  let r = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan;
  const cola = atur.barang.find((b) => b.id === 'coca'), omzet = 20 * aqua().harga + 2 * cola.harga;
  assert.strictEqual(r.gym.minumanTanpaModal, 2); assert.strictEqual(r.ringkas.modalMinuman, 80000);
  ok(api('gymSimpanAtur', { barang: ok(api('gymAtur', {}, adm())).barang.map((b) => Object.assign({}, b, { modal: b.id === 'coca' ? 5000 : b.modal })) }, adm()));
  ok(api('tokoSimpan', { jenis: 'untukgym', nama: 'Tisu', nominal: 15000 }, toko()));
  const h = ok(api('tokoHariIni', {}, toko())), s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 1000000, laba: 100000, fisik: s, setor: s, seharusnya: s }, adm()));
  r = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan;
  const g = r.ringkas;
  assert.strictEqual(g.modalMinuman, 80000 + 10000); assert.strictEqual(g.omzetMinuman, omzet); assert.strictEqual(g.labaMinuman, omzet - 90000);
  assert.strictEqual(r.gym.minumanTanpaModal, 0);
  assert.strictEqual(g.untukGym, 15000); assert.strictEqual(g.stokGymToko, 96000); assert.strictEqual(g.stokGymKas, 35000); assert.strictEqual(g.kasGym, 20000);
  assert.strictEqual(g.gymBersih, g.gym - 90000 - 15000 - 20000);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian minuman lulus');
