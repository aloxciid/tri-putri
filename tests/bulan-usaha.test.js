'use strict';
// Tengah malam pergantian bulan: jam 00.00-06.00 tanggal 1 masih hari usaha tanggal terakhir bulan lalu. Riwayat dan laporan
// membuka bulan hari usaha itu, jadi tutup kasir yang baru dibuat tetap terlihat (ketahuan dari tes yang berjalan 00.15 1 Jan 2027).
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2026-12-31T20:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const r0 = ok(api('buatAkun', { username: 'adm.uji', nama: 'Adm', role: 'admin' }, sa)), KA = kunci('abc123', 'adm.uji');
ok(api('aktivasi', { username: 'adm.uji', kode: r0.kode, kunci: KA, kuat: false }));
let t = ok(api('masuk', { username: 'adm.uji', kunci: KA })).token;

cek('00.30 tanggal 1 Januari: tutup kasir 31 Desember tetap terlihat di Riwayat Toko dan tab Tutup kasir gym', () => {
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 100000, bank: 'BRI', admin: 5000 }, t));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, t));
  setJam('2027-01-01T00:30:00+08:00'); t = ok(api('masuk', { username: 'adm.uji', kunci: KA })).token;
  const h = ok(api('tokoHariIni', {}, t)), s = h.uangKemarin + 500000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2026-12-31', penjualan: 500000, laba: 50000, fisik: s, setor: s, seharusnya: s }, t));
  const kx = ok(api('gymKasir', {}, t)), sg = kx.uangKemarin + kx.masuk - kx.keluar;
  ok(api('gymTutup', { tanggal: '2026-12-31', fisik: sg, setor: sg, seharusnya: sg }, t));
  const rt = ok(api('tokoRiwayat', {}, t)); assert.strictEqual(rt.bulan, '2026-12'); assert.strictEqual(rt.tutup.length, 1);
  const rg = ok(api('gymRiwayatTutup', {}, t)); assert.strictEqual(rg.tutup.length, 1);
  // Catatan gym/homestay dan laporan mengikuti bulan kalender (catatan jam 00.30 bertanggal 1 Januari)
  assert.strictEqual(ok(api('gymRiwayat', {}, t)).bulan, '2027-01');
  assert.strictEqual(ok(api('laporan', {}, t)).bulan.bulan, '2027-01');
  // Admin yang menutup kasir bertanggal 1 Januari (bukan 31 Desember): riwayat ikut membuka Januari
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 50000, bank: 'BRI', admin: 5000 }, t));
  const h2 = ok(api('tokoHariIni', {}, t)), s2 = h2.uangKemarin + 100000 + h2.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-01-01', penjualan: 100000, laba: 10000, fisik: s2, setor: s2, seharusnya: s2 }, t));
  assert.strictEqual(ok(api('tokoRiwayat', {}, t)).bulan, '2027-01');
});
cek('06.00 tanggal 1: bulan baru', () => {
  setJam('2027-01-01T06:05:00+08:00'); t = ok(api('masuk', { username: 'adm.uji', kunci: KA })).token;
  assert.strictEqual(ok(api('tokoRiwayat', {}, t)).bulan, '2027-01');
  assert.strictEqual(ok(api('laporan', {}, t)).bulan.bulan, '2027-01');
});
console.log(n + ' pengujian bulan hari usaha lulus');
