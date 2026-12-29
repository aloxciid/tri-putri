'use strict';
/* Dari uji coba ke pemakaian sungguhan: uji coba Desember dengan semua fitur, Kosongkan data latihan 31 Desember malam, hari pertama
   sungguhan 1 Januari, lalu arsip pertama 5 Januari. Memastikan tidak ada sisa data latihan yang ikut terhitung. */
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2026-12-28T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (tgl, jam) => gas.setSekarang(new Date(Date.parse(tgl + 'T' + jam + ':00+08:00')).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RS = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RS) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko', akses: ['staffhomestay'], lokasi: 'toko' }, gym: { role: 'staffgym' } }, K = {}, T = {};
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); K[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k] })); });
const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: K[k] })).token; });
masuk();
const konfAdm = () => ok(api('konfirmasi', { kunci: K.admin }, T.admin));
let kamar, motor;

cek('uji coba Desember dengan semua fitur: toko, bon, susulan, buka ulang, gym, member, minuman, homestay, rental, kas, biaya, pengingat', () => {
  ok(api('sistemSimpan', { emailTeknis: 'teknis@contoh.test' }, sa));
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }], motor: [{ nama: 'Vario', plat: 'DK 1 A', harga: 75000, lokasi: 'toko' }] }, sa));
  const at = ok(api('hsAtur', {}, sa)); kamar = at.kamar[0].id; motor = at.motor[0].id;
  ok(api('tokoSimpanAtur', { uangAwal: 300000 }, T.admin));
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 200000, bank: 'BRI', admin: 5000 }, T.toko));
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Pak Latihan', nominal: 40000 }, T.toko));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym));
  ok(api('gymSimpan', { nama: 'Member Latihan', kategori: 'local', paket: '1m', mulai: '2026-12-28', metode: 'tunai' }, T.gym));
  ok(api('hsSimpan', { kamar, tamu: 'Tamu Latihan', checkin: '2026-12-28', checkout: '2026-12-30', langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tunai' } }, T.toko));
  ok(api('rentalSimpan', { motor, penyewa: 'Penyewa Latihan', mulai: '2026-12-28', sampai: '2026-12-29' }, T.toko));
  ok(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 15000 }, T.toko));
  ok(api('biayaSimpan', { tanggal: '2026-12-28', unit: 'umum', kategori: 'Listrik', jumlah: 500000, metode: 'tf' }, T.admin));
  setJam('2026-12-28', '20:35'); ctx.pengingatClosing(); masuk();
  const h = ok(api('tokoHariIni', {}, T.admin)), s = h.uangKemarin + 900000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2026-12-28', penjualan: 900000, laba: 90000, fisik: s, setor: 0, seharusnya: s }, T.admin));
  const kx = ok(api('gymKasir', {}, T.admin)), sg = kx.uangKemarin + kx.masuk - kx.keluar;
  ok(api('gymTutup', { tanggal: '2026-12-28', fisik: sg, setor: 0, seharusnya: sg }, T.admin));
  // Buka ulang tutup kasir (meninggalkan angka lama di pengaturan) lalu dibiarkan terbuka
  konfAdm(); ok(api('tokoBukaUlang', { id: tabel('Toko_Tutup')[0].id, alasan: 'latihan' }, T.admin));
  assert.ok(ok(api('tokoHariIni', {}, T.admin)).dibukaUlang);
  assert.ok(tabel('Notif').length > 0 && tabel('Gym_Member').length === 1);
});

let sebelumKosong;
cek('31 Desember 21.00: Kosongkan data latihan -> semua data latihan pindah, akun dan pengaturan tetap', () => {
  setJam('2026-12-31', '21:00'); masuk();
  sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RS) })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  sebelumKosong = { users: tabel('Users').length, email: ok(api('sistemAtur', {}, sa)).emailTeknis, kamar: ok(api('hsAtur', {}, sa)).kamar.length, motor: ok(api('hsAtur', {}, sa)).motor.length,
    jam: ok(api('tokoAtur', {}, T.admin)).jamTutup, paket: ok(api('gymAtur', {}, T.admin)).paket.length };
  const x = ok(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, sa));
  assert.ok(x.total > 10, String(x.total));
  ctx.TABEL_LATIHAN.forEach((t) => assert.strictEqual(tabel(t).length, 0, t));
  assert.strictEqual(tabel('Users').length, sebelumKosong.users);
  assert.strictEqual(ok(api('sistemAtur', {}, sa)).emailTeknis, 'teknis@contoh.test');
  const at = ok(api('hsAtur', {}, sa)); assert.strictEqual(at.kamar.length, 1); assert.strictEqual(at.motor.length, 1);
  assert.strictEqual(ok(api('tokoAtur', {}, T.admin)).jamTutup, sebelumKosong.jam);
  // Tidak ada sisa: uang kasir 0, tidak ada angka buka ulang, tidak ada lonceng, member dan pelanggan kosong
  const h = ok(api('tokoHariIni', {}, T.admin));
  assert.strictEqual(h.uangKemarin, 0); assert.strictEqual(h.terakhir, ''); assert.strictEqual(h.dibukaUlang, null); assert.strictEqual(h.pelanggan.length, 0); assert.strictEqual(h.transaksi.length, 0);
  const g = ok(api('gymKasir', {}, T.admin)); assert.strictEqual(g.uangKemarin, 0); assert.strictEqual(g.terakhir, ''); assert.strictEqual(g.dibukaUlang, null);
  assert.strictEqual(ok(api('gymMember', {}, T.gym)).member.length, 0);
  assert.strictEqual(ok(api('notif', {}, T.admin)).notif ? ok(api('notif', {}, T.admin)).notif.length : 0, 0);
  const B = ok(api('beranda', {}, T.admin)); assert.strictEqual(B.hariIni.gym.member.aktif, 0); assert.strictEqual(B.hariIni.homestay.terisi, 0);
  assert.strictEqual(ctx.periksaLog_(), '');
});

cek('1 Januari, hari pertama sungguhan: staff masuk dengan password lama; uang awal toko dan gym diisi; tutup kasir pertama PAS', () => {
  setJam('2027-01-01', '08:00'); masuk();
  ok(api('tokoSimpanAtur', { uangAwal: 250000 }, T.admin));
  ok(api('gymSimpanAtur', { uangAwal: 100000 }, T.admin));
  assert.strictEqual(ok(api('gymAtur', {}, T.admin)).terakhir.sisa, 100000);
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 150000, bank: 'BRI', admin: 5000 }, T.toko));
  const r = ok(api('gymSimpan', { nama: 'Member Sungguhan', kategori: 'local', paket: '1m', mulai: '2027-01-01', metode: 'tunai' }, T.gym));
  assert.strictEqual(r.kartu.nomor, '0001', 'nomor kartu sungguhan mulai dari 0001');
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym));
  setJam('2027-01-01', '20:40'); masuk();
  const h = ok(api('tokoHariIni', {}, T.admin)); assert.strictEqual(h.uangKemarin, 250000);
  const s = h.uangKemarin + 1200000 + h.ringkasan.kas;
  assert.strictEqual(s, 250000 + 1200000 + 155000);
  assert.strictEqual(ok(api('tokoTutup', { tanggal: '2027-01-01', penjualan: 1200000, laba: 120000, fisik: s, setor: 1000000, seharusnya: s }, T.admin)).selisih, 0);
  const kx = ok(api('gymKasir', {}, T.admin)); assert.strictEqual(kx.uangKemarin, 100000);
  const sg = kx.uangKemarin + kx.masuk - kx.keluar; assert.strictEqual(sg, 100000 + 200000 + 15000);
  assert.strictEqual(ok(api('gymTutup', { tanggal: '2027-01-01', fisik: sg, setor: 200000, seharusnya: sg }, T.admin)).selisih, 0, 'tutup kasir gym pertama PAS (modal laci tidak jadi "lebih")');
  tolak(api('gymSimpanAtur', { uangAwal: 5000 }, T.admin), /hanya bisa diisi sebelum tutup kasir gym pertama/);
  tolak(api('tokoSimpanAtur', { uangAwal: 5000 }, T.admin), /hanya bisa diisi sebelum tutup kasir pertama/);
});

cek('5 Januari: arsip pertama (Desember) tidak membawa data latihan; laporan Desember kosong, Januari hanya data sungguhan', () => {
  setJam('2027-01-05', '02:00'); ctx.arsipOtomatis();
  const idx = tabel('Arsip_Index'); assert.deepStrictEqual([...idx.map((x) => x.bulan)], ['2026-12']); // hanya log aktivitas Desember
  const ss = ctx.bukaSS_(idx[0].fileId);
  ['Toko_Transaksi', 'Gym_Kunjungan', 'Hs_Reservasi', 'Biaya', 'Kas'].forEach((t) => assert.strictEqual(ss.getSheetByName(t) ? ctx.bacaTabel_(t, ss).length : 0, 0, t));
  setJam('2027-01-05', '10:00'); masuk();
  const des = ok(api('laporan', { bulan: '2026-12' }, T.admin)).bulan.ringkas;
  ['omzetToko', 'gym', 'homestay', 'biaya'].forEach((k) => assert.strictEqual(des[k], 0, 'Desember ' + k));
  const jan = ok(api('laporan', { bulan: '2027-01' }, T.admin)).bulan.ringkas;
  assert.strictEqual(jan.omzetToko, 1200000); assert.strictEqual(jan.gym, 215000); assert.strictEqual(jan.homestay, 0);
  tolak(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, sa), /sudah pernah berjalan|Sesi|password/i);
  assert.strictEqual(ctx.periksaLog_(), '');
  const c = ctx.aksiCekKeamanan_().hasil; ['Log aktivitas utuh', 'Isi arsip tidak diubah', 'Setup sesuai versi kode', 'Email teknis bisa terkirim'].forEach((j) => assert.ok(c.find((x) => x.judul === j).ok, j));
});

console.log(n + ' pengujian hari pertama sungguhan lulus');
