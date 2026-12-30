'use strict';
// Integritas data: mengubah/menghapus tidak pernah mengenai baris lain, termasuk untuk data bulan lalu yang sudah diarsip.
// (Kasus nyata di aplikasi lain: mengubah barang "cabai" di arsip bulan lalu malah memindahkan barang lain.)
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-04-01T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const potret = (t) => JSON.stringify(tabel(t).map((r) => { const x = Object.assign({}, r); delete x._row; return x; }));
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RS = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RS) }, sa));
const T = {};
const masuk = () => ['admin', 'stafftoko', 'staffgym'].forEach((role) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  if (!T[role]) { const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama: 'Uji ' + role, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); }
  T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
masuk();

cek('pengaman baris: _row yang bergeser tetap menulis ke baris yang benar', () => {
  ctx.tambahBaris_('Biaya', ['A', 'B', 'C', 'D'].map((x, i) => ({ id: 'X' + x + 'aaaa', tanggal: '2027-05-0' + (i + 1), unit: 'toko', kategori: 'Gaji', keterangan: 'baris ' + x, jumlah: '1000' })));
  const [a, b, c, d] = tabel('Biaya');
  ctx.hapusBaris_('Biaya', [a]); // baris di bawahnya naik satu
  c.keterangan = 'cabai diubah'; ctx.ubahBaris_('Biaya', c); // c._row sekarang menunjuk ke baris d
  const x = tabel('Biaya');
  assert.strictEqual(JSON.stringify(x.map((r) => r.keterangan)), JSON.stringify(['baris B', 'cabai diubah', 'baris D']));
  // hapus dengan _row usang: yang terhapus tetap baris yang dimaksud
  ctx.hapusBaris_('Biaya', [b]); assert.strictEqual(JSON.stringify(tabel('Biaya').map((r) => r.keterangan)), JSON.stringify(['cabai diubah', 'baris D']));
  // ubah banyak dengan _row usang
  const [c2, d2] = tabel('Biaya'); ctx.hapusBaris_('Biaya', [c2]); d2.keterangan = 'D baru'; ctx.ubahBanyak_('Biaya', [d2]);
  assert.strictEqual(JSON.stringify(tabel('Biaya').map((r) => r.keterangan)), JSON.stringify(['D baru']));
});
cek('pengaman baris: data yang sudah tidak ada (diarsip/dihapus) DITOLAK, tidak menimpa baris lain', () => {
  const sebelum = potret('Biaya');
  const hantu = { _row: 2, id: 'Xhantu99', tanggal: '2027-04-01', unit: 'toko', kategori: 'Gaji', keterangan: 'dari arsip', jumlah: '5' };
  assert.throws(() => ctx.ubahBaris_('Biaya', hantu), /sudah tidak ada/);
  assert.throws(() => ctx.hapusBaris_('Biaya', [hantu]), /sudah tidak ada/);
  assert.throws(() => ctx.hapusBaris_('Biaya', [2]), /objek data/);
  assert.strictEqual(potret('Biaya'), sebelum);
});
cek('pengaman baris: kunci gabungan Rekap_Bulanan (bulan + unit)', () => {
  ctx.simpanRekap_('2027-03', 'toko', { a: 1 }); ctx.simpanRekap_('2027-03', 'gym', { a: 2 }); ctx.simpanRekap_('2027-03', 'toko', { a: 3 });
  assert.strictEqual(ctx.bacaRekap_('2027-03', 'toko').a, 3); assert.strictEqual(ctx.bacaRekap_('2027-03', 'gym').a, 2);
});

// ---- Skenario lewat aplikasi: data April diarsip, lalu ada yang mencoba mengubah/menghapus data April ----
const ids = {};
cek('isi data April (toko, gym, biaya), tutup kasir, lalu diarsip tanggal 5 Mei', () => {
  setJam('2027-04-10T09:00:00+08:00'); masuk();
  ids.cabai = ok(api('tokoSimpan', { jenis: 'keluar', nama: 'cabai', nominal: 50000 }, T.stafftoko)).id;
  ids.bawang = ok(api('tokoSimpan', { jenis: 'keluar', nama: 'bawang', nominal: 30000 }, T.stafftoko)).id;
  const h = ok(api('tokoHariIni', {}, T.stafftoko)), s = h.uangKemarin + 100000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-04-10', penjualan: 100000, laba: 10000, fisik: s, setor: s, seharusnya: s }, T.admin));
  ids.gym = ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tf' }, T.staffgym)).id;
  ids.biaya = ok(api('biayaSimpan', { tanggal: '2027-04-10', unit: 'toko', kategori: 'Gaji', keterangan: 'gaji April', jumlah: 1000000, metode: 'tf' }, T.admin)).id;
  setJam('2027-05-04T09:00:00+08:00'); masuk();
  ids.mei = ok(api('tokoSimpan', { jenis: 'keluar', nama: 'tomat Mei', nominal: 20000 }, T.stafftoko)).id;
  ids.biayaMei = ok(api('biayaSimpan', { tanggal: '2027-05-04', unit: 'toko', kategori: 'Gaji', keterangan: 'gaji Mei', jumlah: 900000, metode: 'tf' }, T.admin)).id;
  setJam('2027-05-05T02:00:00+08:00'); ctx.arsipOtomatis();
  assert.ok(tabel('Arsip_Index').some((x) => x.bulan === '2027-04'));
  assert.ok(!tabel('Toko_Transaksi').some((t) => t.id === ids.cabai)); assert.ok(tabel('Toko_Transaksi').some((t) => t.id === ids.mei));
  setJam('2027-05-20T09:00:00+08:00'); masuk();
});
cek('mengubah/menghapus data April yang sudah diarsip ditolak, dan data Mei tidak berubah sedikit pun', () => {
  const sebelum = ['Toko_Transaksi', 'Gym_Kunjungan', 'Biaya', 'Toko_Pelanggan'].map(potret);
  tolak(api('tokoSimpan', { id: ids.cabai, jenis: 'keluar', nama: 'cabai pindah ke UD lain', nominal: 1 }, T.admin));
  tolak(api('tokoHapus', { id: ids.bawang, alasan: 'x' }, T.admin));
  tolak(api('gymSimpan', { id: ids.gym, kategori: 'foreigner', paket: '1x', metode: 'tf', alasan: 'x' }, T.admin));
  tolak(api('gymHapus', { id: ids.gym, alasan: 'x' }, T.admin));
  tolak(api('biayaSimpan', { id: ids.biaya, tanggal: '2027-04-10', unit: 'gym', kategori: 'Gaji', keterangan: 'pindah', jumlah: 1, metode: 'tf' }, T.admin));
  tolak(api('biayaHapus', { id: ids.biaya, alasan: 'x' }, T.admin));
  assert.deepStrictEqual(['Toko_Transaksi', 'Gym_Kunjungan', 'Biaya', 'Toko_Pelanggan'].map(potret), sebelum);
  // Data Mei tetap bisa diubah dengan benar
  ok(api('biayaSimpan', { id: ids.biayaMei, tanggal: '2027-05-04', unit: 'toko', kategori: 'Gaji', keterangan: 'gaji Mei (revisi)', jumlah: 950000, metode: 'tf' }, T.admin));
  const b = tabel('Biaya'); assert.strictEqual(JSON.stringify(b.map((x) => x.keterangan)), JSON.stringify(['D baru', 'gaji Mei (revisi)'])); // hanya baris Mei yang berubah
  // Isi arsip April tetap utuh
  const idx = tabel('Arsip_Index').find((x) => x.bulan === '2027-04'), ss = ctx.bukaSS_(idx.fileId);
  const arsipToko = ctx.bacaTabel_('Toko_Transaksi', ss).map((t) => t.nama + ':' + t.nominal).sort();
  assert.strictEqual(JSON.stringify(arsipToko), JSON.stringify(['bawang:30000', 'cabai:50000']));
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian integritas lulus');
