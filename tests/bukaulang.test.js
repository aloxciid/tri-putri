'use strict';
// Buka ulang tutup kasir: angka tutup kasir sebelumnya (penjualan & laba iPos, uang fisik, setor, catatan) disimpan per tanggal dan
// dikirim ke formulir tutup kasir tanggal itu; hilang begitu tanggal itu ditutup lagi. Toko dan gym, termasuk buka ulang berurutan.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-26T10:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());
const json = (x) => JSON.parse(JSON.stringify(x));

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const K = {}, T = {};
[['admin', 'admin'], ['toko', 'stafftoko'], ['gym', 'staffgym']].forEach(([k, role]) => { const u = 'uji.' + k, r = ok(api('buatAkun', { username: u, nama: 'Uji ' + k, role }, sa)); K[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k] })); });
const masuk = () => ['admin', 'toko', 'gym'].forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: K[k] })).token; });
const konfirmasi = () => ok(api('konfirmasi', { kunci: K.admin }, T.admin));
const tutupToko = (tgl, P, fisikPlus, catatan) => {
  const h = ok(api('tokoHariIni', {}, T.admin)), s = h.uangKemarin + P + h.ringkasan.kas;
  return ok(api('tokoTutup', { tanggal: tgl, penjualan: P, laba: P / 10, fisik: s + (fisikPlus || 0), setor: 100000, seharusnya: s, catatan }, T.admin));
};

cek('toko: tutup 26 dan 27 Juni, buka ulang 27 -> angka 27 tersimpan dan dikirim ke formulir (hanya admin)', () => {
  masuk();
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 200000, bank: 'BRI', admin: 5000 }, T.toko));
  setJam('2027-06-26T20:40:00+08:00'); masuk(); tutupToko('2027-06-26', 900000);
  setJam('2027-06-27T10:00:00+08:00'); masuk();
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 300000, bank: 'BNI', admin: 5000 }, T.toko));
  setJam('2027-06-27T20:40:00+08:00'); masuk();
  tutupToko('2027-06-27', 886000, 155000, 'uang lebih, ada TF yang lupa dicatat?');
  const k27 = ctx.bacaTabel_('Toko_Tutup').find((x) => x.tanggal === '2027-06-27');
  konfirmasi(); ok(api('tokoBukaUlang', { id: k27.id, alasan: 'TF lupa dicatat' }, T.admin));
  const d = ok(api('tokoHariIni', {}, T.admin)).dibukaUlang;
  assert.deepStrictEqual(Object.keys(d), ['2027-06-27']);
  const x = d['2027-06-27'];
  assert.deepStrictEqual([x.penjualan, x.laba, x.fisik, x.setor, x.catatan], [886000, 88600, Number(k27.fisik), 100000, 'uang lebih, ada TF yang lupa dicatat?']);
  assert.strictEqual(x.ditutup, 'Uji admin'); assert.strictEqual(x.dibuka, 'Uji admin');
  assert.strictEqual(ok(api('tokoHariIni', {}, T.toko)).dibukaUlang, null, 'staff tidak menerima angka tutup kasir');
});

cek('toko: buka ulang lagi 26 -> kedua tanggal tersimpan; tutup 26 -> tinggal 27; tutup 27 (TF susulan sudah dicatat) -> kosong; catatan hari ini tidak tercampur', () => {
  // Hari ini (28 Juni) staff sudah mencatat: buka ulang tetap bisa, catatan hari ini tetap terbuka untuk tutup kasir 28
  setJam('2027-06-28T09:00:00+08:00'); masuk();
  const hariIni = ok(api('tokoSimpan', { jenis: 'transfer', nominal: 50000, bank: 'BRI', admin: 5000 }, T.toko)).id;
  konfirmasi();
  const k26 = ctx.bacaTabel_('Toko_Tutup').find((x) => x.tanggal === '2027-06-26');
  ok(api('tokoBukaUlang', { id: k26.id, alasan: 'cek juga 26' }, T.admin));
  assert.deepStrictEqual(Object.keys(ok(api('tokoHariIni', {}, T.admin)).dibukaUlang).sort(), ['2027-06-26', '2027-06-27']);
  const lama26 = ok(api('tokoHariIni', { sampai: '2027-06-26' }, T.admin)).dibukaUlang['2027-06-26'];
  const h26 = ok(api('tokoHariIni', { sampai: '2027-06-26' }, T.admin)), s26 = h26.uangKemarin + lama26.penjualan + h26.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-26', penjualan: lama26.penjualan, laba: lama26.laba, fisik: lama26.fisik, setor: lama26.setor, seharusnya: s26, catatan: lama26.catatan }, T.admin));
  assert.deepStrictEqual(Object.keys(ok(api('tokoHariIni', {}, T.admin)).dibukaUlang), ['2027-06-27']);
  // TF yang lupa dicatat ditambahkan sebagai catatan tanggal 27, lalu ditutup dengan angka lama: sekarang pas
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 150000, bank: 'BRI', admin: 5000, tanggal: '2027-06-27' }, T.admin));
  const h = ok(api('tokoHariIni', { sampai: '2027-06-27' }, T.admin)), lama = h.dibukaUlang['2027-06-27'], s = h.uangKemarin + lama.penjualan + h.ringkasan.kas; // seperti halaman Tutup Kasir untuk tanggal lewat
  const r = ok(api('tokoTutup', { tanggal: '2027-06-27', penjualan: lama.penjualan, laba: lama.laba, fisik: lama.fisik, setor: lama.setor, seharusnya: s, catatan: lama.catatan }, T.admin));
  assert.strictEqual(r.selisih, 0, 'setelah TF susulan dicatat, uang fisik lama jadi pas');
  assert.strictEqual(ok(api('tokoHariIni', {}, T.admin)).dibukaUlang, null);
  // Catatan 28 Juni tidak ikut tutup kasir 26/27, dan rekap Juni = jumlah penjualan iPos ketiga tutup kasir
  assert.strictEqual(ctx.cariId_('Toko_Transaksi', hariIni).tutupId, '');
  const tutup = ctx.bacaTabel_('Toko_Tutup').filter((x) => x.tanggal >= '2027-06-26');
  assert.deepStrictEqual([...tutup.map((x) => x.tanggal)].sort(), ['2027-06-26', '2027-06-27']);
  assert.strictEqual(Number(ctx.bacaRekap_('2027-06', 'toko').penjualan), 900000 + 886000);
  assert.strictEqual(ctx.bedaRekap_(ctx.bacaRekap_('2027-06', 'toko'), ctx.rekapTokoDariData_('2027-06', null)).length, 0, 'rekap toko sama dengan hitungan dari catatan asli');
  const s28 = ok(api('tokoHariIni', {}, T.admin)), j28 = s28.uangKemarin + 0 + s28.ringkasan.kas;
  assert.ok(s28.transaksi.some((t) => t.id === hariIni));
  ok(api('tokoTutup', { tanggal: '2027-06-28', penjualan: 0, laba: 0, fisik: j28, setor: 0, seharusnya: j28 }, T.admin));
  assert.ok(ctx.cariId_('Toko_Transaksi', hariIni).tutupId);
});

cek('gym: buka ulang tutup kasir -> uang fisik, setor, catatan dikirim ke formulir; tutup lagi -> kosong', () => {
  setJam('2027-06-28T10:00:00+08:00'); masuk();
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym));
  setJam('2027-06-28T21:40:00+08:00'); masuk();
  const kx = ok(api('gymKasir', {}, T.admin)), s = kx.uangKemarin + kx.masuk - kx.keluar;
  ok(api('gymTutup', { tanggal: '2027-06-28', fisik: s + 15000, setor: 10000, seharusnya: s, catatan: 'lebih 15rb' }, T.admin));
  const g = ctx.bacaTabel_('Gym_Tutup').find((x) => x.tanggal === '2027-06-28');
  konfirmasi(); ok(api('gymBukaUlang', { id: g.id, alasan: 'tamu lupa dicatat' }, T.admin));
  const x = ok(api('gymKasir', {}, T.admin)).dibukaUlang['2027-06-28'];
  assert.deepStrictEqual([x.fisik, x.setor, x.catatan], [s + 15000, 10000, 'lebih 15rb']);
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym));
  const k2 = ok(api('gymKasir', {}, T.admin)), s2 = k2.uangKemarin + k2.masuk - k2.keluar;
  assert.strictEqual(s2, x.fisik, 'tamu yang lupa dicatat membuat hitungan pas dengan uang fisik lama');
  ok(api('gymTutup', { tanggal: '2027-06-28', fisik: x.fisik, setor: x.setor, seharusnya: s2 }, T.admin));
  assert.strictEqual(ok(api('gymKasir', {}, T.admin)).dibukaUlang, null);
});

console.log(n + ' pengujian buka ulang tutup kasir lulus');
