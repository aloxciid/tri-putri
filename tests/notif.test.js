'use strict';
// Lonceng: stok habis (galon toko, minuman gym) dan member gym hampir habis.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' }, hstoko: { role: 'staffhomestay', lokasi: 'toko' },
  hsgym: { role: 'staffhomestay', lokasi: 'gym' }, multi: { role: 'staffhomestay', lokasi: 'gym', akses: ['staffgym'] } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masukSemua = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masukSemua();
const lonceng = (k) => ok(api('notif', {}, T[k])).notif;
const ada = (k, pola) => lonceng(k).some((x) => pola.test(x.judul + ' ' + x.isi));

cek('minuman gym terjual habis: staff gym dan admin diberi tahu, staff toko dan staff homestay tidak', () => {
  const atur = ok(api('gymAtur', {}, T.admin));
  ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, b.id === 'pocari' ? { tambah: 2 } : b.id === 'coca' ? { tambah: 5 } : {})) }, T.admin));
  assert.ok(!ada('gym', /Stok habis/), 'menambah stok bukan pemberitahuan');
  ok(api('gymJual', { isi: [{ id: 'pocari', jumlah: 1 }], metode: 'tunai' }, T.gym)); assert.ok(!ada('gym', /Stok habis/), 'sisa 1 belum habis');
  ok(api('gymJual', { isi: [{ id: 'pocari', jumlah: 1 }, { id: 'coca', jumlah: 1 }], metode: 'tunai' }, T.gym));
  const x = lonceng('gym').find((y) => /^Stok habis/.test(y.judul)); assert.ok(x, 'staff gym menerima'); assert.strictEqual(x.judul, 'Stok habis: Pocari Sweat'); assert.strictEqual(x.lokasi, 'unit:gym');
  assert.match(x.isi, /Pengaturan Gym/); assert.strictEqual(x.olehNama, 'Pengingat otomatis');
  assert.ok(ada('admin', /Stok habis: Pocari/)); assert.ok(ada('multi', /Stok habis: Pocari/), 'akses tambahan staff gym ikut menerima');
  assert.ok(!ada('toko', /Pocari/)); assert.ok(!ada('hsgym', /Pocari/)); assert.ok(!ada('hstoko', /Pocari/));
});
cek('stok yang sudah 0 tidak memberi tahu lagi; opname sampai 0 memberi tahu sekali; banyak barang jadi satu pemberitahuan', () => {
  const sebelum = tabel('Notif').length;
  ok(api('gymSimpanAtur', { barang: ok(api('gymAtur', {}, T.admin)).barang.map((b) => Object.assign({}, b, b.id === 'sprite' ? { harga: 12000 } : {})) }, T.admin));
  assert.strictEqual(tabel('Notif').length, sebelum, 'mengubah harga tidak memberi tahu ulang barang yang sudah habis');
  const st = ok(api('gymStok', {}, T.gym)).barang, coca = st.find((b) => b.id === 'coca').stok;
  ok(api('gymSimpanAtur', { barang: ok(api('gymAtur', {}, T.admin)).barang.map((b) => Object.assign({}, b, b.id === 'aqua' ? { tambah: 3 } : {})) }, T.admin));
  ok(api('gymOpname', { hitung: [{ id: 'coca', sistem: coca, fisik: 0 }, { id: 'aqua', sistem: 3, fisik: 0 }], catatan: 'rusak' }, T.gym));
  const baru = tabel('Notif').slice(sebelum); assert.strictEqual(baru.length, 1); assert.strictEqual(baru[0].judul, 'Stok habis: 2 barang'); assert.match(baru[0].isi, /Aqua, Coca Cola|Coca Cola, Aqua/);
});
cek('galon toko habis: staff toko dan admin diberi tahu, staff gym tidak; menghapus penjualan tidak memberi tahu', () => {
  const st = () => ok(api('tokoStok', {}, T.toko)).galon.find((g) => g.id === 'aqua').stok;
  ok(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: st(), fisik: 1 }], catatan: 'stok awal' }, T.toko));
  const id = ok(api('tokoSimpan', { jenis: 'galon', item: 'aqua', jumlah: 1 }, T.toko)).id;
  assert.ok(ada('toko', /Stok habis: Galon Aqua/)); assert.ok(ada('admin', /Stok habis: Galon Aqua/)); assert.match(lonceng('toko').find((x) => /Galon Aqua/.test(x.judul)).isi, /Pengaturan Toko/);
  assert.ok(!ada('gym', /Galon/)); assert.ok(!ada('hstoko', /Galon/), 'staff homestay lokasi toko tidak memegang toko');
  const sebelum = tabel('Notif').length; ok(api('tokoHapus', { id }, T.toko)); assert.strictEqual(st(), 1); assert.strictEqual(tabel('Notif').length, sebelum);
});
let anna;
cek('member hampir habis: diberitahukan sekali mulai jam 08.00, hanya untuk yang berakhir dalam 3 hari', () => {
  const p7 = ok(api('gymAtur', {}, T.admin)).paket.find((x) => x.n === 7);
  ok(api('gymSimpan', { nama: 'Anna', kategori: 'foreigner', paket: p7.id, mulai: '2027-06-06', metode: 'tunai' }, T.admin)); // s.d. 12 Jun
  ok(api('gymSimpan', { nama: 'Budi', kategori: 'local', paket: p7.id, mulai: '2027-06-04', metode: 'tunai' }, T.admin)); // s.d. 10 Jun (hari ini)
  ok(api('gymSimpan', { nama: 'Citra', kategori: 'local', paket: p7.id, mulai: '2027-06-10', metode: 'tunai' }, T.admin)); // s.d. 16 Jun
  ok(api('gymSimpan', { nama: 'Dodi', kategori: 'local', paket: p7.id, mulai: '2027-06-01', metode: 'tunai' }, T.admin)); // s.d. 7 Jun (sudah habis)
  anna = tabel('Gym_Member').find((x) => x.nama === 'Anna');
  setJam('2027-06-10T07:30:00+08:00'); ctx.pengingatCheckout(); assert.ok(!tabel('Notif').some((x) => /Member/.test(x.judul)), 'belum jam 08.00');
  setJam('2027-06-10T08:05:00+08:00'); ctx.pengingatCheckout(); masukSemua();
  const x = lonceng('gym').filter((y) => /^Member hampir habis/.test(y.judul)); assert.strictEqual(x.length, 1);
  assert.strictEqual(x[0].judul, 'Member hampir habis: 2 member'); assert.match(x[0].isi, /^Budi \(#0002\) hari ini terakhir, Anna \(#0001\) berakhir 12 Jun 2027\. Tekan Ingatkan/);
  assert.ok(!/Citra|Dodi/.test(x[0].isi)); assert.ok(ada('admin', /Member hampir habis/)); assert.ok(!ada('toko', /Member/)); assert.ok(!ada('hsgym', /Member/));
  setJam('2027-06-10T09:05:00+08:00'); ctx.pengingatCheckout(); setJam('2027-06-11T08:05:00+08:00'); ctx.pengingatCheckout();
  assert.strictEqual(tabel('Notif').filter((y) => /^Member hampir habis/.test(y.judul)).length, 1, 'tidak dobel di jam/hari berikutnya');
});
cek('member yang diperpanjang lalu hampir habis lagi diberitahukan lagi; member lain yang baru masuk jendela 3 hari juga', () => {
  setJam('2027-06-12T10:00:00+08:00'); masukSemua();
  ok(api('gymSimpan', { memberId: anna.id, kategori: 'foreigner', paket: ok(api('gymAtur', {}, T.admin)).paket.find((x) => x.n === 7).id, mulai: '2027-06-13', metode: 'tf' }, T.gym)); // s.d. 19 Jun
  setJam('2027-06-14T08:30:00+08:00'); ctx.pengingatCheckout(); // Citra s.d. 16 Jun masuk jendela
  let x = tabel('Notif').filter((y) => /^Member hampir habis/.test(y.judul)); assert.strictEqual(x.length, 2); assert.strictEqual(x[1].judul, 'Member hampir habis: Citra'); assert.match(x[1].isi, /berakhir 16 Jun 2027/);
  setJam('2027-06-17T08:30:00+08:00'); ctx.pengingatCheckout();
  x = tabel('Notif').filter((y) => /^Member hampir habis/.test(y.judul)); assert.strictEqual(x.length, 3); assert.match(x[2].isi, /^Anna \(#0001\) berakhir 19 Jun 2027/);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian lonceng lulus');
