'use strict';
// Log aktivitas dengan 300.000 baris dalam sebulan (jauh di atas pemakaian normal): mencatat tetap cepat, rantai log tetap utuh,
// halaman Log hanya mengirim 300 baris terakhir, Cek Keamanan lulus, dan arsip bulanan memindahkan semuanya ke file arsip.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-03-01T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const N = 300000;
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));

cek(N.toLocaleString('id-ID') + ' baris log berantai dalam sebulan', () => {
  const rows = []; let seb = ctx.props_().getProperty('LOG_AKHIR') || '';
  for (let i = 0; i < N; i++) {
    const r = { id: 'L' + i.toString(36) + 'x', waktu: '2027-03-' + String(1 + (i % 28)).padStart(2, '0') + 'T10:00:00', userId: 'U1', username: 'staf', aksi: 'TOKO_CATAT', rincian: 'Transfer BRI Rp200.000 ke-' + i, sebelum: seb };
    r.hash = ctx.hashLog_(r); seb = r.hash; rows.push(r);
  }
  ctx.tambahBaris_('Log', rows); ctx.props_().setProperty('LOG_AKHIR', seb);
  assert.ok(ctx.bacaTabel_('Log').length >= N);
});
cek('mencatat transaksi tetap langsung (menulis log tidak membaca tabel log)', () => {
  const t = Date.now(); ok(api('tokoSimpan', { jenis: 'transfer', nominal: 50000, bank: 'BRI', admin: 2500 }, sa));
  assert.ok(Date.now() - t < 2000, (Date.now() - t) + ' ms');
});
cek('rantai log utuh; halaman Log hanya mengirim 300 baris terakhir; Cek Keamanan lulus', () => {
  assert.strictEqual(ctx.periksaLog_(), '');
  const L = ok(api('lihatLog', { bulan: '2027-03' }, sa)); assert.ok(L.total > N); assert.strictEqual(L.log.length, 300);
  const C = ok(api('cekKeamanan', {}, sa)); assert.deepStrictEqual(C.hasil.filter((x) => !x.ok).map((x) => x.judul), []);
});
cek('arsip 5 April: semua log Maret pindah ke file arsip Maret (lengkap), database utama kembali kecil, rantai tetap utuh', () => {
  gas.setSekarang(new Date(Date.parse('2027-04-05T02:00:00+08:00')).toISOString());
  ctx.arsipOtomatis();
  const idx = ctx.bacaTabel_('Arsip_Index').find((x) => x.bulan === '2027-03'); assert.ok(idx, 'arsip Maret ada');
  assert.ok(ctx.bacaTabel_('Log', ctx.bukaSS_(idx.fileId)).length > N);
  assert.ok(ctx.bacaTabel_('Log').length < 10, 'sisa di database utama: ' + ctx.bacaTabel_('Log').length);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log(n + ' pengujian log besar lulus');
