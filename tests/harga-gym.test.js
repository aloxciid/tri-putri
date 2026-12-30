'use strict';
// Harga khusus gym (seperti harga kamar homestay): tamu harian, member, dan minuman boleh diberi harga lain asal alasannya ditulis.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-02-10T10:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const K = {}, T = {};
[['admin', 'admin'], ['gym', 'staffgym']].forEach(([k, role]) => { const u = 'uji.' + k, r = ok(api('buatAkun', { username: u, nama: 'Uji ' + k, role }, sa)); K[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k] })); T[k] = ok(api('masuk', { username: u, kunci: K[k] })).token; });

cek('tamu harian: harga khusus wajib alasan; tersimpan bersama harga normalnya; harga sama = bukan harga khusus', () => {
  tolak(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', harga: 10000 }, T.gym), /Alasan harga khusus/);
  const id = ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', harga: 10000, alasanHarga: 'pelajar' }, T.gym)).id;
  const k = ctx.cariId_('Gym_Kunjungan', id);
  assert.deepStrictEqual([k.harga, k.hargaNormal, k.alasanHarga], ['10000', '15000', 'pelajar']);
  const biasa = ctx.cariId_('Gym_Kunjungan', ok(api('gymSimpan', { kategori: 'foreigner', paket: '1x', metode: 'tunai', harga: 50000, alasanHarga: 'diabaikan' }, T.gym)).id);
  assert.deepStrictEqual([biasa.harga, biasa.alasanHarga], ['50000', ''], 'harga sama dengan normal: alasan tidak disimpan');
  const tanpa = ctx.cariId_('Gym_Kunjungan', ok(api('gymSimpan', { kategori: 'kitas', paket: '1x', metode: 'tf' }, T.gym)).id);
  assert.deepStrictEqual([tanpa.harga, tanpa.hargaNormal], ['40000', '40000'], 'tanpa harga: harga normal (klien lama)');
  tolak(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', harga: 0, alasanHarga: 'gratis' }, T.gym), /Harga harus diisi/);
  const pub = ok(api('gymHariIni', {}, T.gym)).kunjungan.find((x) => x.id === id);
  assert.deepStrictEqual([pub.harga, pub.hargaNormal, pub.alasanHarga], [10000, 15000, 'pelajar']);
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_CATAT' && /Rp10\.000 \(harga normal Rp15\.000: pelajar\)/.test(l.rincian)));
});

cek('member: harga khusus 1 bulan (masa aktif tidak berubah); diubah lagi ke harga normal menghapus alasannya', () => {
  const r = ok(api('gymSimpan', { nama: 'Rina', kategori: 'local', paket: '1m', mulai: '2027-02-10', metode: 'tunai', harga: 150000, alasanHarga: 'keluarga pemilik' }, T.gym));
  assert.strictEqual(r.sampai, '2027-03-09');
  const k = ctx.cariId_('Gym_Kunjungan', r.id); assert.deepStrictEqual([k.harga, k.hargaNormal], ['150000', '200000']);
  const memberId = k.memberId;
  ok(api('gymSimpan', { id: r.id, memberId, kategori: 'local', paket: '1m', mulai: '2027-02-10', metode: 'tunai', harga: 200000 }, T.gym));
  const k2 = ctx.cariId_('Gym_Kunjungan', r.id); assert.deepStrictEqual([k2.harga, k2.alasanHarga], ['200000', '']);
  ok(api('gymSimpan', { id: r.id, memberId, kategori: 'local', paket: '1m', mulai: '2027-02-10', metode: 'tunai', harga: 175000, alasanHarga: 'promo Februari' }, T.gym));
  assert.strictEqual(ctx.cariId_('Gym_Kunjungan', r.id).harga, '175000');
});

cek('minuman: harga per barang boleh diubah, satu alasan untuk satu penjualan; stok tetap berkurang biasa; kemasan juga bisa', () => {
  const barang = ctx.aturGym_('barang').map((b) => Object.assign({}, b, { stok: 100, modal: b.id === 'aqua' ? 3000 : b.modal }));
  barang.forEach((b) => { if (b.id === 'aqua') b.kemasan = { nama: 'dus', isi: 24, harga: 100000, modal: 0 }; });
  ctx.setAtur_('gym.barang', barang);
  tolak(api('gymJual', { isi: [{ id: 'aqua', jumlah: 2, harga: 4000 }], metode: 'tunai' }, T.gym), /Tulis alasan harga khusus/);
  const r = ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 2, harga: 4000 }, { id: 'cleo', jumlah: 1 }, { id: 'aqua', jumlah: 1, kemasan: true, harga: 90000 }], metode: 'tunai', alasanHarga: 'beli banyak' }, T.gym));
  assert.strictEqual(r.total, 2 * 4000 + 5000 + 90000);
  const rows = tabel('Gym_Penjualan').filter((x) => x.nota === r.nota);
  const aqua = rows.find((x) => x.item === 'aqua' && !x.isi), cleo = rows.find((x) => x.item === 'cleo'), dus = rows.find((x) => x.isi === '24');
  assert.deepStrictEqual([aqua.harga, aqua.hargaNormal, aqua.alasanHarga, aqua.total], ['4000', '5000', 'beli banyak', '8000']);
  assert.deepStrictEqual([cleo.harga, cleo.alasanHarga], ['5000', ''], 'barang dengan harga normal tidak diberi alasan');
  assert.deepStrictEqual([dus.harga, dus.hargaNormal], ['90000', '100000']);
  assert.strictEqual(ctx.aturGym_('barang').find((b) => b.id === 'aqua').stok, 100 - 2 - 24);
  const nota = ok(api('gymHariIni', {}, T.gym)).penjualan.find((x) => x.nota === r.nota); assert.strictEqual(nota.alasanHarga, 'beli banyak');
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_JUAL' && /Harga khusus: beli banyak/.test(l.rincian)));
});

cek('uang laci dan laporan memakai harga yang benar-benar dibayar', () => {
  const kx = ok(api('gymKasir', {}, T.admin));
  // tunai: tamu 10.000 + 50.000, member 175.000, minuman 8.000 + 5.000 + 90.000
  assert.strictEqual(kx.masuk, 10000 + 50000 + 175000 + 8000 + 5000 + 90000);
  const L = ok(api('laporan', { bulan: '2027-02' }, T.admin)).bulan.ringkas;
  assert.strictEqual(L.gym, 10000 + 50000 + 40000 + 175000 + 8000 + 5000 + 90000);
});

console.log(n + ' pengujian harga khusus gym lulus');
