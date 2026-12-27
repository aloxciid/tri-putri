'use strict';
// Lupa tutup kasir: pengingat di beranda, pemberitahuan pagi untuk admin, dan tutup susulan per hari.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-09T21:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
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
const masuk = () => ['admin', 'stafftoko', 'staffgym'].forEach((role) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  if (!T[role]) { const r = ok(api('buatAkun', { username: u, nama: 'Uji ' + role, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); }
  T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
masuk();
const adm = () => T.admin, toko = () => T.stafftoko, gym = () => T.staffgym;
const transfer = (nominal) => ok(api('tokoSimpan', { jenis: 'transfer', nominal, bank: 'BRI', admin: 0, gratis: 'bos' }, toko()));

cek('tanggal 9 ditutup normal', () => {
  transfer(100000);
  const h = ok(api('tokoHariIni', {}, adm())), s = h.uangKemarin + 500000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-09', penjualan: 500000, laba: 50000, fisik: s, setor: s, seharusnya: s }, adm()));
});
cek('lupa menutup tanggal 10 dan 11: pengingat dan pemberitahuan pagi untuk admin saja', () => {
  setJam('2027-06-10T10:00:00+08:00'); masuk(); transfer(200000);           // hari 10
  setJam('2027-06-11T02:00:00+08:00'); masuk(); transfer(30000);            // dini hari 11: masih hari usaha 10
  setJam('2027-06-11T09:00:00+08:00'); masuk(); transfer(400000);           // hari 11
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, gym()));
  setJam('2027-06-12T07:00:00+08:00'); ctx.pengingatTutupKasir(); ctx.pengingatTutupKasir(); // dijalankan dua kali: tidak dobel
  masuk();
  const nA = ok(api('notif', {}, adm())).notif;
  assert.strictEqual(nA.length, 2); assert.match(nA.find((x) => /toko/.test(x.judul)).isi, /terakhir 9 Jun 2027\. 2 hari belum ditutup, termasuk kemarin \(11 Jun 2027\)/);
  assert.match(nA.find((x) => /gym/.test(x.judul)).isi, /Belum pernah tutup kasir\. 1 hari/);
  assert.strictEqual(ok(api('notif', {}, toko())).notif.length, 0); // staff tidak bisa tutup kasir, jadi tidak diberi tahu
  const t = ok(api('beranda', {}, adm())).hariIni.tutup;
  assert.strictEqual(t.toko.telat, 2); assert.strictEqual(t.toko.terakhir, '2027-06-09'); assert.strictEqual(t.gym.telat, 1);
});
cek('tutup susulan tanggal 10: hanya catatan hari usaha 10 (termasuk dini hari 11); catatan 11 tetap terbuka', () => {
  const p = ok(api('tokoHariIni', { sampai: '2027-06-10' }, adm()));
  assert.strictEqual(p.transaksi.length, 2); assert.strictEqual(p.ringkasan.kas, 230000); assert.strictEqual(p.sesudahnya, 1);
  const s = p.uangKemarin + 600000 + p.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 600000, laba: 60000, fisik: s, setor: s - 100000, seharusnya: s }, adm()));
  const buka = ok(api('tokoHariIni', {}, adm())); assert.strictEqual(buka.transaksi.length, 1); assert.strictEqual(buka.transaksi[0].nominal, 400000);
  assert.strictEqual(buka.uangKemarin, 100000);
  // Tanggal 11 ditutup terpisah
  const s2 = buka.uangKemarin + 700000 + buka.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-11', penjualan: 700000, laba: 70000, fisik: s2, setor: s2, seharusnya: s2 }, adm()));
  const tt = tabel('Toko_Tutup').map((k) => k.tanggal); assert.strictEqual(JSON.stringify(tt), JSON.stringify(['2027-06-09', '2027-06-10', '2027-06-11']));
  const t10 = tabel('Toko_Transaksi').filter((t) => t.tanggal === '2027-06-10').map((t) => Number(t.nominal)).sort((a, b) => a - b);
  assert.strictEqual(JSON.stringify(t10), JSON.stringify([30000, 200000]));
  assert.strictEqual(ok(api('beranda', {}, adm())).hariIni.tutup.toko.telat, 0);
});
cek('tutup susulan gym: pelunasan belakangan masuk hari pelunasannya', () => {
  setJam('2027-06-12T10:00:00+08:00'); masuk();
  const idB = ok(api('gymSimpan', { kategori: 'kitas', paket: '1x', status: 'belum' }, gym())).id;
  setJam('2027-06-13T10:00:00+08:00'); masuk();
  ok(api('gymLunas', { id: idB, metode: 'tunai' }, gym())); ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, gym()));
  const p11 = ok(api('gymKasir', { sampai: '2027-06-11' }, adm())); assert.strictEqual(p11.masuk, 15000); assert.strictEqual(p11.sesudahnya, 2);
  const s = p11.uangKemarin + p11.masuk - p11.keluar;
  ok(api('gymTutup', { tanggal: '2027-06-11', fisik: s, setor: s, seharusnya: s }, adm()));
  const p12 = ok(api('gymKasir', { sampai: '2027-06-12' }, adm())); assert.strictEqual(p12.masuk, 0); // KITAS belum bayar di hari 12
  const p13 = ok(api('gymKasir', { sampai: '2027-06-13' }, adm())); assert.strictEqual(p13.masuk, 40000 + 15000);
  tolak(api('gymKasir', { sampai: 'kemarin' }, adm()), '', /Tanggal/);
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('uang galon/tabung gas tidak dihitung sebagai laba (hanya masuk laci); barang pakai gym jadi biaya gym', () => {
  setJam('2027-06-14T10:00:00+08:00'); masuk();
  const at = ok(api('tokoAtur', {}, adm())); ok(api('tokoSimpanAtur', { galon: at.galon.map((g) => Object.assign({}, g, { tambah: 5 })) }, adm()));
  const lapSebelum = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan.ringkas;
  ok(api('tokoSimpan', { jenis: 'galon', item: at.galon[0].id, jumlah: 2 }, toko()));
  ok(api('tokoSimpan', { jenis: 'untukgym', nama: 'Tisu', nominal: 25000 }, toko()));
  let h = ok(api('tokoHariIni', {}, adm()));
  // Tutup tanggal 12 dan 13 (tidak ada catatan toko), lalu 14
  ['2027-06-12', '2027-06-13'].forEach((tg) => { const p = ok(api('tokoHariIni', { sampai: tg }, adm())), s = p.uangKemarin + p.ringkasan.kas; ok(api('tokoTutup', { tanggal: tg, penjualan: 0, laba: 0, fisik: s, setor: 0, seharusnya: s }, adm())); });
  h = ok(api('tokoHariIni', {}, adm()));
  assert.strictEqual(h.ringkasan.kas, 2 * at.galon[0].harga - 25000); // galon menambah uang laci, barang pakai gym mengurangi
  const s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-14', penjualan: 1000000, laba: 100000, fisik: s, setor: 0, seharusnya: s }, adm()));
  const lap = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan;
  assert.strictEqual(lap.ringkas.labaToko - lapSebelum.labaToko, 100000); // hanya laba iPos, tanpa uang galon
  assert.strictEqual(lap.toko.galon, 2 * at.galon[0].harga); // tetap tercatat terpisah
  assert.strictEqual(lap.ringkas.untukGym, 25000); assert.strictEqual(lap.ringkas.gymBersih, lap.ringkas.gym - lap.ringkas.modalMinuman - 25000 - lap.ringkas.kasGym);
});
console.log('\n' + n + ' pengujian tutup kasir lulus');
