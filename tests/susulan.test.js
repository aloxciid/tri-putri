'use strict';
// Catat susulan (catatan untuk hari sebelumnya yang kasirnya belum ditutup) dan pengingat jam closing 30 menit sebelumnya.
const assert = require('assert');
const crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa0 = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa0));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa0)).rahasia) }, sa0));
const AKUN = { admin: { role: 'admin' }, adminGym: { role: 'admin', unit: ['gym'] }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' },
  hstoko: { role: 'staffhomestay', lokasi: 'toko' }, hsgym: { role: 'staffhomestay', lokasi: 'gym' },
  adminHsGym: { role: 'admin', unit: ['gym', 'homestay'], lokasi: 'gym' } }; // admin Gym + Homestay lokasi gym saja
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k.toLowerCase(), r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa0)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k.toLowerCase(); T[k] = ok(api('masuk', { username: u, kunci: kunci('Sandi' + k + '!9', u) })).token; });
masuk();
ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000, lokasi: 'toko' }, { nama: '102', harga: 250000, lokasi: 'toko' }, { nama: 'G1', harga: 300000, lokasi: 'gym' }],
  motor: [{ nama: 'Vario', plat: 'DR 1 A', harga: 100000 }] }, T.admin));
const K = {}; ok(api('hsAtur', {}, T.admin)).kamar.forEach((k) => { K[k.nama] = k.id; });
const atur = ok(api('gymAtur', {}, T.admin)); ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, { tambah: b.pakaiStok === false ? 0 : 20 })) }, T.admin));
const tf = (nominal, tanggal, tk) => ok(api('tokoSimpan', { jenis: 'transfer', nominal, bank: 'BRI', admin: 0, gratis: 'bos', tanggal }, tk || T.toko));
const tutupToko = (tgl) => { const h = ok(api('tokoHariIni', { sampai: tgl }, T.admin)), s = h.uangKemarin + h.ringkasan.kas; return ok(api('tokoTutup', { tanggal: tgl, penjualan: 0, laba: 0, fisik: s, setor: 0, seharusnya: s }, T.admin)); };
const tutupGym = (tgl) => { const k = ok(api('gymKasir', { sampai: tgl }, T.admin)), s = k.uangKemarin + k.masuk - k.keluar; return ok(api('gymTutup', { tanggal: tgl, fisik: s, setor: 0, seharusnya: s }, T.admin)); };
const terbuka = () => ok(api('tokoHariIni', {}, T.admin)).transaksi;

cek('tanpa pilih tanggal: tercatat hari ini (seperti sebelumnya), bukan susulan; formulir mendapat info tutup kasir terakhir', () => {
  const id = tf(100000).id, t = tabel('Toko_Transaksi').find((x) => x.id === id);
  assert.strictEqual(t.tanggal, '2027-06-10'); assert.strictEqual(ctx.susulan_(t), false);
  const h = ok(api('tokoHariIni', {}, T.toko));
  assert.deepStrictEqual(h.susulan, { hariIni: '2027-06-10', toko: '', gym: '' });
  assert.strictEqual(h.transaksi[0].susulan, false);
  assert.deepStrictEqual(ok(api('profil', {}, T.toko)).user.susulan, { hariIni: '2027-06-10', toko: '', gym: '' });
});

cek('toko: transfer kemarin dicatat hari ini -> tanggal kemarin, tanda susulan, ikut tutup kasir kemarin (bukan hari ini)', () => {
  setJam('2027-06-11T09:00:00+08:00'); masuk();
  tf(200000);                                 // hari ini (11)
  const id = tf(50000, '2027-06-10').id;      // lupa dicatat kemarin (10)
  const t = tabel('Toko_Transaksi').find((x) => x.id === id);
  assert.strictEqual(t.tanggal, '2027-06-10'); assert.ok(ctx.susulan_(t));
  const baris = terbuka().find((x) => x.id === id); assert.ok(baris.susulan); assert.strictEqual(baris.tanggal, '2027-06-10');
  // Tutup kasir 10: 100.000 (tgl 10) + 50.000 (susulan 10); 200.000 tgl 11 tetap terbuka
  const p = ok(api('tokoHariIni', { sampai: '2027-06-10' }, T.admin));
  assert.deepStrictEqual(p.transaksi.map((x) => x.nominal).sort((a, b) => a - b), [50000, 100000]);
  tutupToko('2027-06-10');
  assert.deepStrictEqual(terbuka().map((x) => x.nominal), [200000]);
  assert.ok(tabel('Log').some((x) => x.aksi === 'TOKO_TUTUP' || x.aksi === 'TOKO_CATAT'));
});

cek('batas tanggal: hari yang sudah tutup kasir, tanggal besok, bulan arsip, dan isian rusak ditolak; staff boleh mundur bebas sebelum tutup', () => {
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '2027-06-10' }, T.toko), '', /Kasir toko tanggal 10 Jun 2027 sudah ditutup\. Pilih tanggal sesudah 10 Jun 2027/);
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '2027-06-12' }, T.toko), '', /tidak boleh setelah hari ini/);
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '11-06-2027' }, T.toko), '', /Tanggal catatan/);
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '2027-02-30' }, T.toko), '', /Tanggal catatan/);
  // Gym belum pernah ditutup: boleh mundur jauh (bebas), selama bulannya belum diarsip
  const k = ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', tanggal: '2027-06-01' }, T.gym));
  assert.strictEqual(tabel('Gym_Kunjungan').find((x) => x.id === k.id).tanggal, '2027-06-01');
});

cek('urutan campur (bug yang dicegah): catatan hari ini, lalu susulan kemarin, lalu kasir kemarin ditutup -> catatan hari ini tetap terlihat dan ikut tutup berikutnya', () => {
  setJam('2027-06-12T09:00:00+08:00'); masuk();
  const a = tf(300000).id;                    // hari ini (12)
  tf(70000, '2027-06-11');                    // susulan untuk 11 (sesudah catatan hari ini)
  tutupToko('2027-06-11');                    // menutup 200.000 + 70.000
  const buka = terbuka(); assert.deepStrictEqual(buka.map((x) => x.id), [a], 'catatan hari ini hilang dari daftar terbuka');
  const t12 = tutupToko('2027-06-12'); assert.ok(t12);
  assert.strictEqual(tabel('Toko_Transaksi').find((x) => x.id === a).tutupId, tabel('Toko_Tutup').slice(-1)[0].id);
  // Buka ulang tutup terakhir menemukan catatannya walaupun bukan di ekor tabel
  ok(api('konfirmasi', { kunci: kunci('Sandiadmin!9', 'uji.admin') }, T.admin)); // buka ulang perlu password
  ok(api('tokoBukaUlang', { id: tabel('Toko_Tutup').slice(-1)[0].id, alasan: 'cek ulang' }, T.admin));
  assert.deepStrictEqual(terbuka().map((x) => x.id), [a]);
  tutupToko('2027-06-12');
  assert.deepStrictEqual(terbuka(), []);
  // Rekap toko bulan ini sama dengan hitungan dari catatan asli
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.bedaRekap_(ctx.bacaRekap_('2027-06', 'toko'), ctx.rekapTokoDariData_('2027-06')))), []);
  assert.strictEqual(ctx.bacaRekap_('2027-06', 'toko').transfer, 100000 + 50000 + 200000 + 70000 + 300000);
});

cek('catatan dini hari sesudah tutup kasir (masih hari usaha kemarin) tetap terbaca terbuka dan ikut tutup berikutnya', () => {
  setJam('2027-06-13T02:30:00+08:00'); masuk();   // hari usaha 12 (sudah ditutup jam 9 pagi tadi)
  const id = tf(40000).id;
  assert.deepStrictEqual(terbuka().map((x) => x.id), [id]);
  setJam('2027-06-13T21:00:00+08:00'); masuk();
  tutupToko('2027-06-13');
  assert.ok(tabel('Toko_Transaksi').find((x) => x.id === id).tutupId);
});

cek('ubah tanggal catatan yang belum ditutup (salah pilih hari) dan kembalikan', () => {
  setJam('2027-06-15T09:00:00+08:00'); masuk();
  const id = tf(15000).id;
  ok(api('tokoSimpan', { id, jenis: 'transfer', nominal: 15000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '2027-06-14' }, T.toko));
  assert.strictEqual(tabel('Toko_Transaksi').find((x) => x.id === id).tanggal, '2027-06-14');
  ok(api('tokoSimpan', { id, jenis: 'transfer', nominal: 15000, bank: 'BRI', admin: 0, gratis: 'bos' }, T.toko)); // tanpa tanggal: tetap 14
  assert.strictEqual(tabel('Toko_Transaksi').find((x) => x.id === id).tanggal, '2027-06-14');
  ok(api('tokoSimpan', { id, jenis: 'transfer', nominal: 15000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '2027-06-15' }, T.toko));
  assert.strictEqual(tabel('Toko_Transaksi').find((x) => x.id === id).tanggal, '2027-06-15');
  tolak(api('tokoSimpan', { id, jenis: 'transfer', nominal: 15000, bank: 'BRI', admin: 0, gratis: 'bos', tanggal: '2027-06-13' }, T.toko), '', /sudah ditutup/);
});

cek('gym: tamu harian, member, dan minuman susulan masuk tutup kasir gym tanggal itu; daftar "dicatat susulan hari ini"', () => {
  setJam('2027-06-16T10:00:00+08:00'); masuk();
  tutupGym('2027-06-15'); // tutup gym s.d. 15 (termasuk tamu susulan 1 Juni)
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym));                    // hari ini
  setJam('2027-06-17T10:00:00+08:00'); masuk();
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', tanggal: '2027-06-16' }, T.gym)); // susulan 16
  const stokAwal = Number(ok(api('gymAtur', {}, T.admin)).barang.find((b) => b.id === 'aqua').stok);
  ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 2 }], metode: 'tunai', tanggal: '2027-06-16' }, T.gym));
  assert.strictEqual(Number(ok(api('gymAtur', {}, T.admin)).barang.find((b) => b.id === 'aqua').stok), stokAwal - 2);
  const hariIni = ctx.hariIni_(), mulai = hariIni;
  const mem = ok(api('gymSimpan', { nama: 'Rina', kategori: 'local', paket: '1m', mulai, metode: 'tf', tanggal: '2027-06-16' }, T.gym));
  const km = tabel('Gym_Kunjungan').find((x) => x.memberId && x.nama === 'Rina');
  assert.strictEqual(km.tanggal, '2027-06-16'); assert.strictEqual(km.dibayar, '2027-06-16'); assert.strictEqual(km.mulai, mulai); assert.ok(mem.sampai > mulai);
  const g = ok(api('gymHariIni', {}, T.gym));
  assert.strictEqual(g.kunjungan.length, 0, 'susulan tidak masuk catatan hari ini');
  assert.strictEqual(g.susulan.length, 3); assert.ok(g.susulan.every((x) => x.tanggal === '2027-06-16'));
  // Kasir gym tanggal 16: 2 tamu tunai (15.000) + minuman tunai; member TF tidak ke laci
  const k16 = ok(api('gymKasir', { sampai: '2027-06-16' }, T.admin));
  assert.strictEqual(k16.rincian.masuk['Tamu dan member (tunai)'], 30000); assert.ok(k16.rincian.masuk['Minuman (tunai)'] > 0);
  tutupGym('2027-06-16');
  tolak(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', tanggal: '2027-06-16' }, T.gym), '', /Kasir gym tanggal 16 Jun 2027 sudah ditutup/);
  tolak(api('gymJual', { isi: [{ id: 'aqua', jumlah: 1 }], metode: 'tunai', tanggal: '2027-06-15' }, T.gym), '', /sudah ditutup/);
  // Laci terpisah: toko tanggal 16 belum ditutup, jadi toko masih boleh susulan 16
  tf(1000, '2027-06-16');
});

cek('homestay: bayaran tamu susulan masuk tutup kasir laci lokasinya pada tanggal itu; laci yang sudah ditutup menolak', () => {
  setJam('2027-06-18T10:00:00+08:00'); masuk();
  const gT = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Anna', checkin: '2027-06-17', checkout: '2027-06-19', langsungMasuk: true }, T.hstoko)).grup;
  ok(api('hsBayar', { grup: gT, jumlah: 200000, metode: 'tunai', tanggal: '2027-06-17' }, T.hstoko));
  const b = tabel('Hs_Bayar').find((x) => x.grup === gT);
  assert.strictEqual(b.tanggal, '2027-06-17'); assert.strictEqual(b.lokasi, 'toko');
  assert.ok(ok(api('hsDetail', { grup: gT }, T.hstoko)).bayar[0].susulan);
  const p17 = ok(api('tokoHariIni', { sampai: '2027-06-17' }, T.admin)), p18 = ok(api('tokoHariIni', {}, T.admin));
  assert.ok(p17.tamuBayar.some((x) => x.jumlah === 200000), 'ikut laci toko tanggal 17');
  tutupToko('2027-06-17');
  tolak(api('hsBayar', { grup: gT, jumlah: 100000, metode: 'tunai', tanggal: '2027-06-17' }, T.hstoko), '', /Kasir toko tanggal 17 Jun 2027 sudah ditutup/);
  // Lokasi gym: mengikuti laci gym (sudah ditutup s.d. 16)
  const gG = ok(api('hsSimpan', { kamar: K['G1'], tamu: 'Budi', checkin: '2027-06-17', checkout: '2027-06-19', langsungMasuk: true }, T.hsgym)).grup;
  tolak(api('hsBayar', { grup: gG, jumlah: 100000, metode: 'tunai', tanggal: '2027-06-16' }, T.hsgym), '', /Kasir gym tanggal 16 Jun 2027 sudah ditutup/);
  ok(api('hsBayar', { grup: gG, jumlah: 100000, metode: 'tunai', tanggal: '2027-06-17' }, T.hsgym));
  assert.ok(ok(api('gymKasir', { sampai: '2027-06-17' }, T.admin)).rincian.masuk['Bayar tunai tamu homestay'] >= 100000);
  // Rental penyewa luar: bayaran susulan
  const v = ok(api('rentalSimpan', { motor: ok(api('rentalPapan', {}, T.hstoko)).motor[0].id, penyewa: 'Chen', hp: '081234567', mulai: '2027-06-18', sampai: '2027-06-19', jaminan: 'KTP' }, T.hstoko)).id;
  ok(api('rentalBayar', { id: v, jumlah: 50000, metode: 'tunai', tanggal: '2027-06-18' }, T.hstoko));
  setJam('2027-06-19T10:00:00+08:00'); masuk();
  ok(api('rentalBayar', { id: v, jumlah: 50000, metode: 'tf', tanggal: '2027-06-18' }, T.hstoko));
  assert.deepStrictEqual(Array.from(tabel('Hs_Bayar').filter((x) => /^M/.test(x.grup)), (x) => x.tanggal), ['2027-06-18', '2027-06-18']);
});

cek('pengeluaran kas susulan per laci; laci yang sudah ditutup menolak', () => {
  const id = ok(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 25000, tanggal: '2027-06-18' }, T.hstoko)).id;
  const k = tabel('Kas').find((x) => x.id === id); assert.strictEqual(k.tanggal, '2027-06-18'); assert.ok(ctx.susulan_(k));
  assert.ok(ok(api('tokoHariIni', { sampai: '2027-06-18' }, T.admin)).kas.some((x) => x.id === id && x.susulan));
  tolak(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 25000, tanggal: '2027-06-17' }, T.hstoko), '', /sudah ditutup/);
  tolak(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Kebersihan', jumlah: 5000, tanggal: '2027-06-16' }, T.gym), '', /Kasir gym tanggal 16 Jun 2027 sudah ditutup/);
});

cek('bulan yang sudah diarsip tidak bisa dicatat susulan, walaupun laci belum pernah ditutup', () => {
  const m2 = muat(new Date(Date.parse('2027-05-20T09:00:00+08:00')).toISOString());
  m2.ctx.setup(); const b2 = m2.aktivasiLog(), k2 = m2.kunci('rahasiaBesar77', b2.user);
  const ok2 = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  ok2(m2.api('aktivasi', { username: b2.user, kode: b2.kode, kunci: k2 })); const s2 = ok2(m2.api('masuk', { username: b2.user, kunci: k2 })).token;
  ok2(m2.api('konfirmasi', { kunci: k2 }, s2)); ok2(m2.api('aktifkan2fa', { kode: m2.totp(ok2(m2.api('mulai2fa', {}, s2)).rahasia) }, s2));
  m2.gas.setSekarang(new Date(Date.parse('2027-06-05T03:00:00+08:00')).toISOString()); m2.ctx.arsipOtomatis(); // Mei diarsip (log)
  assert.ok(m2.ctx.bacaTabel_('Arsip_Index').some((x) => x.bulan === '2027-05'));
  m2.gas.setSekarang(new Date(Date.parse('2027-06-05T10:00:00+08:00')).toISOString());
  assert.throws(() => m2.ctx.tanggalCatat_({ tanggal: '2027-05-31' }, 'toko'), /Bulan 2027-05 sudah diarsip/);
  assert.strictEqual(m2.ctx.tanggalCatat_({ tanggal: '2027-06-01' }, 'toko'), '2027-06-01');
});

// ---------------- Pengingat jam closing ----------------
const lonceng = (tk) => ok(api('notif', {}, tk)).notif.map((x) => x.judul);
const jalankan = (iso) => { setJam(iso); return Array.from(ctx.pengingatClosing()); };

cek('jam closing bawaan toko 21.00, gym 22.00, homestay 00.00; bisa diubah di pengaturan; jam rusak ditolak', () => {
  setJam('2027-06-20T09:00:00+08:00'); masuk();
  assert.strictEqual(ok(api('tokoAtur', {}, T.admin)).jamTutup, '21:00');
  assert.strictEqual(ok(api('gymAtur', {}, T.admin)).jamTutup, '22:00');
  assert.strictEqual(ok(api('hsAtur', {}, T.admin)).jamTutup, '00:00');
  tolak(api('tokoSimpanAtur', { jamTutup: '25:00' }, T.admin), '', /Jam closing tidak valid/);
  tolak(api('tokoSimpanAtur', { jamTutup: '21:00' }, T.toko), 'AKSES');
  ok(api('tokoSimpanAtur', { jamTutup: '21:00' }, T.admin));
  assert.ok(tabel('Log').every((x) => !/jam closing 21:00/.test(x.rincian)), 'tidak berubah: tidak dicatat');
  assert.ok(ctx.PEMICU.some((p) => p[0] === 'pengingatClosing'));
  assert.ok(gas.triggers.some((t) => t.getHandlerFunction() === 'pengingatClosing'));
});

cek('toko: lonceng admin tepat 30 menit sebelum jam 21.00, sekali per hari; staff dan admin khusus gym tidak menerima', () => {
  assert.deepStrictEqual(jalankan('2027-06-20T20:29:00+08:00'), []);
  assert.deepStrictEqual(jalankan('2027-06-20T20:31:00+08:00'), ['toko']);
  assert.deepStrictEqual(jalankan('2027-06-20T20:46:00+08:00'), [], 'tidak dobel');
  assert.deepStrictEqual(jalankan('2027-06-20T21:05:00+08:00'), [], 'lewat jam closing');
  masuk();
  const j = lonceng(T.admin).find((x) => /^Toko tutup jam 21\.00/.test(x)); assert.ok(j);
  assert.ok(!lonceng(T.toko).some((x) => /tutup jam/.test(x)));
  assert.ok(!lonceng(T.adminGym).some((x) => /^Toko tutup jam/.test(x)));
  assert.ok(ok(api('notif', {}, T.admin)).notif.find((x) => /^Toko tutup jam/.test(x.judul)).isi.match(/catat susulan|memilih tanggalnya/));
});

cek('gym: 21.30-22.00; dilewati kalau kasir gym hari itu sudah ditutup; admin khusus gym menerima', () => {
  assert.deepStrictEqual(jalankan('2027-06-20T21:40:00+08:00'), ['gym']);
  masuk(); assert.ok(lonceng(T.adminGym).some((x) => /^Gym tutup jam 22\.00/.test(x)));
  // Hari berikutnya kasir gym sudah ditutup sebelum jam 21.30: tidak diingatkan
  setJam('2027-06-21T20:00:00+08:00'); masuk(); tutupGym('2027-06-21');
  assert.deepStrictEqual(jalankan('2027-06-21T21:35:00+08:00'), []);
});

cek('homestay: 23.30-00.00, hanya kalau ada tamu yang belum check-in / belum check-out hari itu', () => {
  assert.deepStrictEqual(jalankan('2027-06-21T23:35:00+08:00').filter((x) => x === 'homestay'), ['homestay']); // Anna & Budi check-out 19, belum check-out
  masuk();
  // Per lokasi: admin kedua homestay menerima keduanya (masing-masing 1 tamu), admin satu homestay hanya lokasinya
  const nh = ok(api('notif', {}, T.admin)).notif.filter((x) => /^Homestay lokasi (toko|gym) tutup jam 00\.00/.test(x.judul));
  assert.strictEqual(nh.length, 2); nh.forEach((x) => assert.match(x.isi, /^1 tamu dijadwalkan pulang tapi belum check-out/));
  assert.deepStrictEqual(lonceng(T.adminHsGym).filter((x) => /^Homestay/.test(x)), ['Homestay lokasi gym tutup jam 00.00: cek tamu hari ini']);
  assert.ok(!lonceng(T.adminGym).some((x) => /^Homestay/.test(x)));
  // Semua tamu beres: tidak diingatkan
  setJam('2027-06-22T10:00:00+08:00'); masuk();
  tabel('Hs_Reservasi').filter((r) => r.status === 'menginap').forEach((r) => { const tk = r.kamarNama === 'G1' ? T.hsgym : T.hstoko; ok(api('hsCheckout', { id: r.id, kembali: { jumlah: 0, alasan: 'uji' } }, tk)); });
  assert.deepStrictEqual(jalankan('2027-06-22T23:40:00+08:00').filter((x) => x === 'homestay'), []);
});

cek('jam closing diubah: toko 20.00 -> pengingat 19.30; closing lewat tengah malam (01.00) tetap untuk hari itu, tidak dobel', () => {
  setJam('2027-06-23T09:00:00+08:00'); masuk();
  ok(api('tokoSimpanAtur', { jamTutup: '20:00' }, T.admin)); ok(api('gymSimpanAtur', { jamTutup: '01:00' }, T.admin));
  assert.deepStrictEqual(jalankan('2027-06-23T19:20:00+08:00'), []);
  assert.deepStrictEqual(jalankan('2027-06-23T19:35:00+08:00'), ['toko']);
  assert.deepStrictEqual(jalankan('2027-06-23T21:40:00+08:00').filter((x) => x === 'gym'), [], 'jam gym lama tidak berlaku');
  assert.deepStrictEqual(jalankan('2027-06-24T00:35:00+08:00').filter((x) => x === 'gym'), ['gym']);
  assert.strictEqual(JSON.parse(gas.props.PENGINGAT_CLOSING).gym, '2027-06-23', 'hari usaha 23');
  assert.deepStrictEqual(jalankan('2027-06-24T00:50:00+08:00').filter((x) => x === 'gym'), []);
  assert.ok(tabel('Log').some((x) => x.aksi === 'TOKO_PENGATURAN' && /jam closing 20:00/.test(x.rincian)));
});

cek('pengingat closing tercatat di pemantau teknis (berhasil berjalan)', () => {
  assert.ok(ctx.bacaJalan_('pengingatClosing').o > 0);
});

console.log(n + ' pengujian catat susulan dan jam closing lulus');
