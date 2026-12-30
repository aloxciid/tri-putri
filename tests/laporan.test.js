'use strict';
const assert = require('assert'), crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-03-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode) => { assert.strictEqual(r.ok, false); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); };
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const A = {};
const masukSemua = () => ['admin', 'stafftoko', 'staffgym', 'staffhomestay'].forEach((role) => {
  const username = 'uji.' + role, k = kunci('sandiUji' + role + '9', username);
  if (!A[role]) { const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username, nama: 'Uji ' + role, role }, sa)); ok(api('aktivasi', { username, kode: r.kode, kunci: k })); }
  A[role] = ok(api('masuk', { username, kunci: k })).token;
});
masukSemua();

function isiBulan(tgl) {
  // Toko: transfer 1jt admin 10rb, breakfast 50rb, rumah 30rb, tutup kasir penjualan 5jt laba 600rb
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 1000000, bank: 'BRI', admin: 10000 }, A.stafftoko));
  ok(api('tokoSimpan', { jenis: 'breakfast', nama: 'Telur', nominal: 50000 }, A.stafftoko));
  ok(api('tokoSimpan', { jenis: 'rumah', nama: 'Sabun', nominal: 30000 }, A.stafftoko));
  const h = ok(api('tokoHariIni', {}, A.stafftoko)), s = h.uangKemarin + 5000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: tgl, penjualan: 5000000, laba: 600000, fisik: s, setor: s, seharusnya: s }, A.admin));
  // Gym: 2 tamu local + 1 member bulan local
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, A.staffgym));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tf' }, A.staffgym));
  ok(api('gymSimpan', { kategori: 'local', paket: '1m', metode: 'tunai', mulai: tgl, nama: 'Member ' + tgl }, A.staffgym));
}

cek('laporan hanya untuk admin dan superadmin', () => {
  ['stafftoko', 'staffgym', 'staffhomestay'].forEach((r) => tolak(api('laporan', {}, A[r]), 'AKSES'));
  ok(api('laporan', {}, A.admin));
});
cek('angka gabungan satu bulan', () => {
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000 }] }, A.admin));
  const kamar = ok(api('hsPapan', {}, A.staffhomestay)).kamar[0].id;
  const g = ok(api('hsSimpan', { kamar, tamu: 'Anna', checkin: '2027-03-10', checkout: '2027-03-12', langsungMasuk: true }, A.staffhomestay)).grup;
  ok(api('hsBayar', { grup: g, jumlah: 600000, metode: 'tf' }, A.staffhomestay));
  isiBulan('2027-03-10');
  const L = ok(api('laporan', { bulan: '2027-03' }, A.admin)), r = L.bulan.ringkas;
  assert.strictEqual(r.omzetToko, 5000000); assert.strictEqual(r.marginRumah, 3600); assert.strictEqual(r.persenLaba, 12); assert.strictEqual(r.labaToko, 610000 - 3600); // rumah 30rb x laba rata-rata 12% assert.strictEqual(r.gym, 15000 + 15000 + 200000);
  assert.strictEqual(r.homestay, 600000); assert.strictEqual(r.breakfast, 50000); assert.strictEqual(r.homestayBersih, 550000); assert.strictEqual(r.rumah, 30000);
  assert.strictEqual(r.laba, 606400 + 230000 + 550000);
  assert.strictEqual(L.hariIni.homestay.terisi, 1); assert.strictEqual(L.hariIni.gym.pendapatan, 230000); assert.strictEqual(L.hariIni.toko.catatan, 0);
  assert.strictEqual(L.tahun.length, 3); assert.strictEqual(L.tahun[2].ringkas.laba, r.laba); assert.strictEqual(L.tahun[0].ringkas.laba, 0);
});
cek('setelah diarsip angka bulan lalu tetap sama, dan tahun berjalan berisi semua bulan', () => {
  const sebelum = ok(api('laporan', { bulan: '2027-03' }, A.admin)).bulan.ringkas;
  setJam('2027-04-05T02:00:00+08:00'); ctx.arsipOtomatis(); masukSemua();
  const L3 = ok(api('laporan', { bulan: '2027-03' }, A.admin));
  assert.ok(L3.bulan.arsip); assert.strictEqual(L3.hariIni, null);
  ['omzetToko', 'labaToko', 'gym', 'homestay', 'breakfast', 'laba'].forEach((k) => assert.strictEqual(L3.bulan.ringkas[k], sebelum[k], k));
  setJam('2027-04-05T09:00:00+08:00'); masukSemua(); isiBulan('2027-04-05');
  const L4 = ok(api('laporan', {}, A.admin));
  assert.strictEqual(L4.tahun.length, 4); assert.strictEqual(L4.tahun[2].ringkas.laba, sebelum.laba); // bulan diarsip pakai rekap tersimpan
  assert.strictEqual(L4.tahun[3].ringkas.labaToko, 606400);
});
cek('beranda: grafik pengunjung 12 bulan; jumlah orang dihitung, reservasi batal tidak', () => {
  setJam('2027-04-06T09:00:00+08:00'); masukSemua();
  const kamar = ok(api('hsPapan', {}, A.admin)).kamar[0].id;
  ok(api('hsSimpanAtur', { kamar: ok(api('hsAtur', {}, A.admin)).kamar.concat([{ nama: '102', harga: 300000 }]) }, A.admin));
  const k2 = ok(api('hsPapan', {}, A.admin)).kamar.find((k) => k.nama === '102').id;
  ok(api('hsSimpan', { kamar, tamu: 'Keluarga Budi', orang: 4, checkin: '2027-04-20', checkout: '2027-04-23' }, A.staffhomestay));
  const batal = ok(api('hsSimpan', { kamar: k2, tamu: 'Batal', orang: 3, checkin: '2027-04-20', checkout: '2027-04-25' }, A.staffhomestay)).id;
  ok(api('hsBatal', { id: batal, alasan: 'tidak jadi datang' }, A.admin));
  const rk = ok(api('hsRiwayat', { bulan: '2027-04' }, A.admin)).rekap;
  const b = ok(api('beranda', {}, A.admin)), p = b.pengunjung;
  assert.strictEqual(p.length, 12); assert.strictEqual(p[11].bulan, '2027-04'); assert.strictEqual(p[0].bulan, '2026-05');
  assert.strictEqual(p[11].hsOrang, rk.orang); assert.strictEqual(p[11].hsMalam, rk.malam);
  assert.ok(rk.orang >= 4); assert.ok(!/Batal/.test(JSON.stringify(ok(api('hsRiwayat', { bulan: '2027-04' }, A.admin)).tamu.filter((t) => !t.batal).map((t) => t.tamu))));
  // Yang batal (3 orang, 5 malam) tidak ikut: orang dan malam sama persis dengan menghitung tanpa reservasi itu
  const tanpaBatal = ok(api('hsRiwayat', { bulan: '2027-04' }, A.admin)).tamu.filter((t) => !t.batal && t.checkin.slice(0, 7) === '2027-04');
  assert.strictEqual(rk.tamu, tanpaBatal.length);
  assert.strictEqual(p[10].bulan, '2027-03'); assert.ok(p[10].hsOrang >= 1); assert.ok(p[10].gymTamu >= 2); // dari arsip Maret
  tolak(api('beranda', {}, A.staffhomestay), 'AKSES');
});
console.log('\n' + n + ' pengujian laporan lulus');
