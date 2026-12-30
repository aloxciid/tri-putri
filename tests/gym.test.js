'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const T0 = Date.parse('2027-06-05T09:00:00+08:00');
const m = muat(new Date(T0).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak'); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token;
ok(api('konfirmasi', { kunci: KB }, sa));
const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
const A = {};
const buatAkun = () => ['admin', 'staffgym', 'staffgym2', 'stafftoko'].forEach((nama) => {
  const role = nama.replace(/2$/, ''), username = 'uji.' + nama, k = kunci('sandiUji' + nama + '9', username);
  if (!A[nama]) { const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username, nama: 'Uji ' + nama, role }, sa)); ok(api('aktivasi', { username, kode: r.kode, kunci: k })); }
  A[nama] = { k, t: ok(api('masuk', { username, kunci: k })).token };
});
buatAkun();
const g = () => A.staffgym.t, g2 = () => A.staffgym2.t, adm = () => A.admin.t;
const simpan = (d, t) => api('gymSimpan', d, t || g());

cek('tanggal paket: sebulan kalender minus satu hari, minggu 7/14/21 hari', () => {
  const p = (jenis, n) => ({ jenis, n });
  assert.strictEqual(ctx.akhirPaket_('2027-06-05', p('bulan', 1)), '2027-07-04');
  assert.strictEqual(ctx.akhirPaket_('2027-12-15', p('bulan', 1)), '2028-01-14');
  assert.strictEqual(ctx.akhirPaket_('2027-01-31', p('bulan', 1)), '2027-02-28');
  assert.strictEqual(ctx.akhirPaket_('2028-01-30', p('bulan', 1)), '2028-02-29');
  assert.strictEqual(ctx.akhirPaket_('2027-03-01', p('bulan', 1)), '2027-03-31');
  assert.strictEqual(ctx.akhirPaket_('2027-11-10', p('bulan', 3)), '2028-02-09');
  assert.strictEqual(ctx.akhirPaket_('2027-06-05', p('hari', 7)), '2027-06-11');
  assert.strictEqual(ctx.akhirPaket_('2027-06-25', p('hari', 14)), '2027-07-08');
  assert.strictEqual(ctx.akhirPaket_('2027-06-05', p('hari', 1)), '2027-06-05');
});
cek('akses: staff toko tidak bisa membuka gym, staff gym tidak bisa membuka riwayat/pengaturan', () => {
  ['gymHariIni', 'gymSimpan', 'gymJual', 'gymMember', 'gymStok'].forEach((a) => tolak(api(a, {}, A.stafftoko.t), 'AKSES'));
  ['gymRiwayat', 'gymAtur', 'gymSimpanAtur'].forEach((a) => tolak(api(a, {}, g()), 'AKSES'));
  ['tokoHariIni', 'tokoSimpan'].forEach((a) => tolak(api(a, {}, g()), 'AKSES'));
});
const id = {};
cek('tamu harian: harga normal per kategori (harga lain hanya dengan alasan), nama boleh kosong', () => {
  tolak(simpan({ kategori: 'local', paket: '1x', metode: 'tunai', harga: 1 })); // harga diubah tanpa alasan: ditolak (lihat harga-gym.test.js)
  ok(simpan({ kategori: 'local', paket: '1x', metode: 'tunai' }));
  ok(simpan({ kategori: 'foreigner', paket: '1x', metode: 'tf', nama: 'John' }));
  id.kitas = ok(simpan({ kategori: 'kitas', paket: '1x', metode: 'tunai' })).id;
  const h = ok(api('gymHariIni', {}, g()));
  assert.deepStrictEqual(h.kunjungan.map((k) => k.harga).sort(), [15000, 40000, 50000]);
  assert.strictEqual(h.kunjungan.find((k) => k.kategori === 'local').nama, 'Tamu');
  assert.strictEqual(tabel('Gym_Member').length, 0);
  tolak(simpan({ kategori: 'alien', paket: '1x', metode: 'tunai' })); tolak(simpan({ kategori: 'local', paket: 'x', metode: 'tunai' }));
  tolak(simpan({ kategori: 'local', paket: '1x', metode: 'gratis' }));
});
cek('member baru 1 bulan + bonus 2 hari oleh staff; lebih dari 2 ditolak', () => {
  tolak(simpan({ kategori: 'local', paket: '1m', metode: 'tunai', mulai: '2027-06-05' }), '', /Nama member/);
  tolak(simpan({ kategori: 'local', paket: '1m', metode: 'tunai', mulai: '2027-06-05', nama: 'Lilik', bonus: 3, bonusAlasan: 'teman' }), '', /paling banyak 2/);
  tolak(simpan({ kategori: 'local', paket: '1m', metode: 'tunai', mulai: '2027-06-05', nama: 'Lilik', bonus: 2 }), '', /Alasan bonus/);
  const r = ok(simpan({ kategori: 'local', paket: '1m', metode: 'tunai', mulai: '2027-06-05', nama: 'Lilik', hp: '0812 3456 789', bonus: 2, bonusAlasan: 'promo lebaran' }));
  assert.strictEqual(r.sampai, '2027-07-06');
  id.lilik = tabel('Gym_Member')[0].id; id.lilikBeli1 = r.id;
  assert.strictEqual(tabel('Gym_Member')[0].sampai, '2027-07-06');
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_CATAT' && /bonus 2 hari: promo lebaran/.test(l.rincian)));
  tolak(simpan({ kategori: 'local', paket: '1m', metode: 'tunai', mulai: '2026-01-01', nama: 'Lama' }), '', /3 hari lalu/);
});
cek('admin boleh bonus lebih; perpanjangan menyambung dari tanggal berakhir', () => {
  const r = ok(simpan({ kategori: 'local', paket: '1w', metode: 'tf', memberId: id.lilik, mulai: '2027-07-07', bonus: 5, bonusAlasan: 'kompensasi AC rusak' }, adm()));
  assert.strictEqual(r.sampai, '2027-07-18'); id.lilikBeli2 = r.id;
  assert.strictEqual(tabel('Gym_Member')[0].sampai, '2027-07-18');
  tolak(simpan({ kategori: 'local', paket: '1w', metode: 'tf', memberId: id.lilik, mulai: '2027-07-07', bonus: 40, bonusAlasan: 'x' }, adm()), '', /31/);
});
cek('perpanjangan lama tidak bisa diubah sebelum yang terbaru; hapus mengembalikan tanggal', () => {
  tolak(api('gymHapus', { id: id.lilikBeli1 }, adm()), '', /diperpanjang lagi/);
  ok(api('gymHapus', { id: id.lilikBeli2 }, adm())); assert.strictEqual(tabel('Gym_Member')[0].sampai, '2027-07-06');
  ok(simpan({ id: id.lilikBeli1, memberId: id.lilik, kategori: 'foreigner', paket: '2w', metode: 'tunai', mulai: '2027-06-05' }));
  assert.strictEqual(tabel('Gym_Member')[0].sampai, '2027-06-18'); assert.strictEqual(tabel('Gym_Member')[0].kategori, 'foreigner');
  assert.strictEqual(tabel('Gym_Kunjungan').find((k) => k.id === id.lilikBeli1).harga, '300000');
});
cek('staff hanya mengubah catatannya sendiri di hari yang sama', () => {
  tolak(api('gymHapus', { id: id.kitas }, g2()), 'AKSES');
  tolak(simpan({ id: id.kitas, kategori: 'local', paket: '1x', metode: 'tunai' }, g2()), 'AKSES');
  setJam('2027-06-06T09:00:00+08:00'); buatAkun();
  tolak(api('gymHapus', { id: id.kitas }, g()), 'AKSES', /admin/);
  const h = ok(api('gymHariIni', {}, g())); assert.strictEqual(h.kunjungan.length, 0);
});
cek('belum bayar: tetap tercatat, lalu ditandai lunas', () => {
  id.belum = ok(simpan({ kategori: 'foreigner', paket: '1x', status: 'belum', nama: 'Mike' })).id;
  let h = ok(api('gymHariIni', {}, g2())); assert.strictEqual(h.belum.length, 1); assert.strictEqual(h.belum[0].metode, '');
  tolak(api('gymLunas', { id: id.belum, metode: 'x' }, g2()));
  ok(api('gymLunas', { id: id.belum, metode: 'tf' }, g2()));
  tolak(api('gymLunas', { id: id.belum, metode: 'tf' }, g2()), '', /sudah lunas/);
  h = ok(api('gymHariIni', {}, g2())); assert.strictEqual(h.belum.length, 0);
  id.belum2 = ok(simpan({ kategori: 'local', paket: '1x', status: 'belum', nama: 'Rudi' })).id;
});
cek('kasir minuman: harga normal (harga lain hanya dengan alasan), stok berkurang, protein tanpa stok, hapus mengembalikan', () => {
  const atur = ok(api('gymAtur', {}, adm()));
  ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, { tambah: b.id === 'pocari' ? 3 : b.pakaiStok === false ? 0 : 10 })) }, adm()));
  tolak(api('gymJual', { isi: [{ id: 'pocari', jumlah: 4 }], metode: 'tunai' }, g()), '', /tinggal 3/);
  tolak(api('gymJual', { isi: [{ id: 'pocari', jumlah: 3, harga: 1 }], metode: 'tunai' }, g()), '', /alasan harga khusus/); // harga diubah tanpa alasan
  const r = ok(api('gymJual', { isi: [{ id: 'pocari', jumlah: 3 }, { id: 'scoop', jumlah: 2 }, { id: 'aqua', jumlah: 1 }], metode: 'tunai' }, g()));
  assert.strictEqual(r.total, 3 * 10000 + 2 * 25000 + 5000);
  const s = ok(api('gymStok', {}, g())); assert.strictEqual(s.barang.find((b) => b.id === 'pocari').stok, 0); assert.strictEqual(s.barang.find((b) => b.id === 'scoop').stok, 0);
  tolak(api('gymHapusJual', { nota: r.nota }, g2()), 'AKSES');
  ok(api('gymHapusJual', { nota: r.nota }, g())); assert.strictEqual(ok(api('gymStok', {}, g())).barang.find((b) => b.id === 'pocari').stok, 3);
  ok(api('gymJual', { isi: [{ id: 'pocari', jumlah: 2 }], metode: 'tf' }, g()));
  tolak(api('gymJual', { isi: [], metode: 'tunai' }, g())); tolak(api('gymJual', { isi: [{ id: 'aqua', jumlah: -1 }], metode: 'tunai' }, g()));
});
cek('opname minuman memakai mesin yang sama dengan toko', () => {
  const s = ok(api('gymStok', {}, g())), aqua = s.barang.find((b) => b.id === 'aqua');
  tolak(api('gymOpname', { hitung: [{ id: 'scoop', sistem: 0, fisik: 3 }], catatan: 'x' }, g()), '', /tidak ada/);
  tolak(api('gymOpname', { hitung: [{ id: 'aqua', sistem: aqua.stok, fisik: 8 }] }, g()), '', /Penjelasan/);
  ok(api('gymOpname', { hitung: [{ id: 'aqua', sistem: aqua.stok, fisik: 8 }], catatan: '2 diminum staff' }, g()));
  assert.strictEqual(ok(api('gymStok', {}, g())).opname[0].selisih, -2);
});
cek('pengaturan paket: harga dan lama bisa diubah admin, paket 1 hari wajib ada', () => {
  const atur = ok(api('gymAtur', {}, adm()));
  tolak(api('gymSimpanAtur', { paket: atur.paket.filter((p) => p.id !== '1x') }, adm()), '', /1 hari/);
  tolak(api('gymSimpanAtur', { paket: atur.paket.map((p) => Object.assign({}, p, { harga: { local: 1 } })) }, adm()));
  ok(api('gymSimpanAtur', { paket: atur.paket.map((p) => p.id === '1x' ? Object.assign({}, p, { harga: Object.assign({}, p.harga, { local: 20000 }) }) : p) }, adm()));
  ok(simpan({ kategori: 'local', paket: '1x', metode: 'tunai' }));
  assert.ok(tabel('Gym_Kunjungan').some((k) => k.harga === '20000'));
});
cek('riwayat bulanan dan rekap (admin)', () => {
  const r = ok(api('gymRiwayat', { bulan: '2027-06' }, adm()));
  assert.strictEqual(r.rekap.tamu, 6); assert.strictEqual(r.rekap.paket, 1); assert.strictEqual(r.rekap.belum, 15000); assert.strictEqual(r.rekap.belumJumlah, 1);
  assert.strictEqual(r.rekap.pendapatanTunai, 15000 + 40000 + 300000 + 20000); assert.strictEqual(r.rekap.pendapatanTf, 50000 + 50000);
  assert.strictEqual(r.rekap.minumanTf, 20000); assert.strictEqual(r.hari.length, 2);
});
cek('arsip: yang lunas pindah, yang belum bayar dan member tetap, rekap tersimpan', () => {
  // Uang tunai baru ikut diarsip setelah tutup kasir gym
  const tutupGym = (tgl) => { const kx = ok(api('gymKasir', {}, adm())), s = kx.uangKemarin + kx.masuk - kx.keluar; ok(api('gymTutup', { tanggal: tgl, fisik: s, setor: s, seharusnya: s }, adm())); };
  tutupGym('2027-06-06');
  setJam('2027-07-05T02:00:00+08:00');
  ctx.arsipOtomatis();
  assert.strictEqual(JSON.stringify(tabel('Gym_Kunjungan').map((k) => k.nama)), '["Rudi"]'); assert.strictEqual(tabel('Gym_Penjualan').length, 0);
  assert.strictEqual(tabel('Gym_Member').length, 1);
  const rk = ctx.bacaRekap_('2027-06', 'gym'); assert.strictEqual(rk.tamu, 6); assert.strictEqual(rk.belum, 15000);
  buatAkun();
  ok(api('gymLunas', { id: id.belum2, metode: 'tunai' }, g()));
  const r = ok(api('gymRiwayat', { bulan: '2027-06' }, adm())); assert.ok(r.arsip); assert.strictEqual(r.rekap.belum, 0); assert.strictEqual(r.rekap.tamu, 6);
  tutupGym('2027-07-05');
  setJam('2027-08-05T02:00:00+08:00'); ctx.arsipOtomatis();
  assert.strictEqual(tabel('Gym_Kunjungan').length, 0); assert.strictEqual(ctx.bacaRekap_('2027-06', 'gym').pendapatanTunai, 15000 + 40000 + 300000 + 20000 + 15000);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian gym lulus');
