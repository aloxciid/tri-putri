'use strict';
// Mitra gym: pola 1 (tamu mitra, dibayar mitra per kunjungan) dan pola 2 (paket bersama, bagian mitra dibayarkan kita).
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-04-05T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const T = {}, K = {};
[['adm.gym', { role: 'admin', unit: ['gym'] }], ['adm.toko', { role: 'admin', unit: ['toko'] }], ['staf.gym', { role: 'staffgym', lokasi: 'gym' }]].forEach(([u, o]) => {
  const r = ok(api('buatAkun', Object.assign({ username: u, nama: u }, o), sa)); K[u] = kunci('Sandi' + u + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[u] }));
});
const masuk = () => Object.keys(K).forEach((u) => { T[u] = ok(api('masuk', { username: u, kunci: K[u] })).token; });
masuk();
const adm = () => T['adm.gym'], staf = () => T['staf.gym'];
const atur = ok(api('gymAtur', {}, adm())), P1 = atur.paket.find((p) => p.jenis === 'hari' && p.n === 1), PB = atur.paket.find((p) => p.jenis === 'bulan' && p.n === 1);
let HOSTEL, SASANA, BUNDEL;

cek('pengaturan mitra: tambah mitra (tamu mitra + paket bersama); validasi; hanya admin gym', () => {
  const daftar = [
    { nama: 'Hostel Contoh', kontak: '0812 0000 1111', perjanjian: 'Tamu hostel latihan gym, hostel bayar 40rb per orang per hari, tagih per bulan.', tarifTamu: 40000, paket: [] },
    { nama: 'Sasana Tinju', kontak: '', perjanjian: 'Paket gym + tinju', tarifTamu: 0, paket: [{ nama: 'Gym + Tinju 1 bulan', paket: PB.id, harga: 500000, bagian: 200000 }] }
  ];
  tolak(api('gymSimpanAtur', { mitra: daftar }, staf()), 'AKSES');
  tolak(api('gymSimpanAtur', { mitra: daftar }, T['adm.toko']), 'AKSES');
  tolak(api('gymSimpanAtur', { mitra: [daftar[0], Object.assign({}, daftar[0])] }, adm()), '', /dobel/);
  tolak(api('gymSimpanAtur', { mitra: [{ nama: 'X', paket: [{ nama: 'B', paket: PB.id, harga: 100, bagian: 200 }] }] }, adm()), '', /lebih dari harganya/);
  tolak(api('gymSimpanAtur', { mitra: [{ nama: 'X', paket: [{ nama: 'B', paket: P1.id, harga: 100, bagian: 0 }] }] }, adm()), '', /paket member/);
  ok(api('gymSimpanAtur', { mitra: daftar }, adm()));
  const d = ok(api('gymAtur', {}, adm())).mitra; HOSTEL = d[0]; SASANA = d[1]; BUNDEL = SASANA.paket[0];
  assert.strictEqual(HOSTEL.tarifTamu, 40000); assert.strictEqual(BUNDEL.bagian, 200000);
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_PENGATURAN' && /mitra baru Hostel Contoh/.test(l.rincian)));
  // Kasir gym (staff) menerima daftar mitra aktif
  const h = ok(api('gymHariIni', {}, staf())); assert.deepStrictEqual(h.mitra.map((x) => x.nama), ['Hostel Contoh', 'Sasana Tinju']);
});

let tamu1, tamu2, tamu3;
cek('pola 1, tamu mitra: tarif sesuai perjanjian, nama wajib, tidak masuk laci, tidak bisa dilunasi di kasir', () => {
  tolak(api('gymSimpan', { mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: '' }, staf()), '', /Nama tamu/);
  tolak(api('gymSimpan', { mitra: SASANA.id, paket: P1.id, kategori: 'local', nama: 'Budi' }, staf()), '', /tidak punya kerja sama tamu/);
  tolak(api('gymSimpan', { mitra: HOSTEL.id, paket: PB.id, kategori: 'local', nama: 'Budi', mulai: '2027-04-05' }, staf()), '', /hanya untuk kunjungan harian/);
  // Harga yang dikirim diabaikan: tarif mitra
  tamu1 = ok(api('gymSimpan', { mitra: HOSTEL.id, paket: P1.id, kategori: 'foreigner', nama: 'John', catatan: 'kamar 12', harga: 1, alasanHarga: 'x', status: 'lunas', metode: 'tunai' }, staf())).id;
  const k = tabel('Gym_Kunjungan').find((x) => x.id === tamu1);
  assert.deepStrictEqual([k.status, k.harga, k.metode, k.tutup, k.mitraNama, k.alasanHarga], ['mitra', '40000', '', '-', 'Hostel Contoh', '']);
  tamu2 = ok(api('gymSimpan', { mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: 'Ani' }, staf())).id;
  tolak(api('gymLunas', { id: tamu1, metode: 'tunai' }, staf()), '', /halaman Mitra Gym/);
  const kx = ok(api('gymKasir', {}, adm()));
  assert.strictEqual(kx.masuk, 0, 'tamu mitra tidak menambah laci');
  const h = ok(api('gymHariIni', {}, staf()));
  assert.strictEqual(h.belum.length, 0, 'bukan daftar belum bayar');
  const kj = h.kunjungan.find((x) => x.id === tamu1); assert.deepStrictEqual([kj.status, kj.mitraNama], ['mitra', 'Hostel Contoh']);
  // Staff boleh mengubah catatannya hari ini (tetap tamu mitra)
  ok(api('gymSimpan', { id: tamu2, mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: 'Ani S' }, staf()));
  assert.strictEqual(tabel('Gym_Kunjungan').find((x) => x.id === tamu2).status, 'mitra');
});

cek('rekap bulan dan beranda: tagihan mitra terpisah (bukan pendapatan, bukan belum bayar)', () => {
  const r = ok(api('gymRiwayat', { bulan: '2027-04' }, adm())).rekap;
  assert.deepStrictEqual([r.tagihanMitra, r.tagihanMitraJumlah, r.total, r.belum, r.tamu], [80000, 2, 0, 0, 2]);
  const b = ok(api('beranda', {}, adm())); assert.strictEqual(b.hariIni.gym.tagihanMitra, 80000);
});

cek('halaman Mitra Gym: tagihan per mitra; terima pembayaran sampai tanggal; jumlah harus cocok; tunai masuk tutup kasir hari bayar', () => {
  tolak(api('gymMitra', {}, staf()), 'AKSES');
  tolak(api('gymMitra', {}, T['adm.toko']), 'AKSES');
  setJam('2027-04-06T10:00:00+08:00'); masuk();
  tamu3 = ok(api('gymSimpan', { mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: 'Cici' }, staf())).id;
  let d = ok(api('gymMitra', {}, adm())), h = d.mitra.find((x) => x.id === HOSTEL.id);
  assert.deepStrictEqual([h.totalTagihan, h.tagihan.length, h.tagihan[0].nama], [120000, 3, 'John']);
  tolak(api('gymMitraTerima', { mitra: HOSTEL.id, sampai: '2027-04-05', jumlah: 120000, metode: 'tf' }, adm()), 'BERUBAH');
  tolak(api('gymMitraTerima', { mitra: SASANA.id, sampai: '2027-04-06', jumlah: 0, metode: 'tf' }, adm()), '', /Tidak ada tagihan/);
  ok(api('gymMitraTerima', { mitra: HOSTEL.id, sampai: '2027-04-05', jumlah: 80000, metode: 'tunai', catatan: 'bayar minggu 1' }, adm()));
  d = ok(api('gymMitra', {}, adm())); h = d.mitra.find((x) => x.id === HOSTEL.id);
  assert.deepStrictEqual([h.totalTagihan, h.tagihan.length, h.diterima], [40000, 1, 80000]);
  assert.strictEqual(h.riwayat[0].jenis, 'bayar_masuk');
  const kx = ok(api('gymKasir', {}, adm())); assert.strictEqual(kx.masuk, 80000, 'uang tunai dari mitra masuk laci gym hari ini');
  const r = ok(api('gymRiwayat', { bulan: '2027-04' }, adm())).rekap;
  assert.deepStrictEqual([r.pendapatanTunai, r.dariMitra, r.tagihanMitra], [80000, 80000, 40000]);
  // Yang sudah dibayar mitra terkunci
  tolak(api('gymSimpan', { id: tamu1, mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: 'Johnny' }, adm()), '', /sudah dibayar/);
  tolak(api('gymHapus', { id: tamu1, alasan: 'uji' }, adm()), '', /sudah dibayar/);
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_MITRA_TERIMA' && /2 kunjungan/.test(l.rincian)));
  // Transfer: tidak masuk laci
  ok(api('gymMitraTerima', { mitra: HOSTEL.id, sampai: '2027-04-06', jumlah: 40000, metode: 'tf' }, adm()));
  assert.strictEqual(ok(api('gymKasir', {}, adm())).masuk, 80000);
});

let jual;
cek('pola 2, paket bersama: harga paket bersama, uang masuk seperti biasa, bagian mitra dicatat sebagai utang kita', () => {
  tolak(api('gymSimpan', { mitra: SASANA.id, paketMitra: BUNDEL.id, paket: P1.id, kategori: 'local', nama: 'Dodi' }, staf()), '', /Paket bersama tidak ditemukan/);
  jual = ok(api('gymSimpan', { mitra: SASANA.id, paketMitra: BUNDEL.id, paket: PB.id, kategori: 'local', nama: 'Dodi', mulai: '2027-04-06', status: 'lunas', metode: 'tf' }, staf())).id;
  const k = tabel('Gym_Kunjungan').find((x) => x.id === jual);
  assert.deepStrictEqual([k.status, k.harga, k.paketNama, k.bagianMitra, k.mitraNama, k.paketMitra], ['lunas', '500000', 'Gym + Tinju 1 bulan', '200000', 'Sasana Tinju', BUNDEL.id]);
  const s = ok(api('gymMitra', {}, adm())).mitra.find((x) => x.id === SASANA.id);
  assert.deepStrictEqual([s.bagian, s.dibayarKeMitra, s.utang], [200000, 0, 200000]);
  // Member aktif sampai sebulan
  const mb = tabel('Gym_Member').find((x) => x.nama === 'Dodi'); assert.strictEqual(mb.sampai, '2027-05-05');
  // Rekap dan laporan: pendapatan 500rb, bagian mitra mengurangi laba gym
  const r = ok(api('gymRiwayat', { bulan: '2027-04' }, adm())).rekap; assert.strictEqual(r.bagianMitra, 200000);
  const L = ok(api('laporan', { bulan: '2027-04' }, adm())).bulan;
  assert.strictEqual(L.ringkas.bagianMitra, 200000); assert.strictEqual(L.ringkas.tagihanMitra, 40000 * 0);
  // Laba gym = pendapatan (80rb tunai + 40rb tf dari hostel + 500rb paket bersama) - bagian mitra 200rb
  assert.strictEqual(L.ringkas.gymBersih, 80000 + 40000 + 500000 - 200000);
});

cek('paket bersama: ubah harga butuh alasan; hapus ikut menghapus bagian mitra; bayar ke mitra tidak boleh lebih dari utang', () => {
  tolak(api('gymSimpan', { id: jual, mitra: SASANA.id, paketMitra: BUNDEL.id, paket: PB.id, kategori: 'local', memberId: tabel('Gym_Member').find((x) => x.nama === 'Dodi').id, mulai: '2027-04-06', harga: 450000, status: 'lunas', metode: 'tf', alasan: 'uji' }, adm()), '', /Alasan harga/);
  const dodi = tabel('Gym_Member').find((x) => x.nama === 'Dodi').id;
  const jual2 = ok(api('gymSimpan', { mitra: SASANA.id, paketMitra: BUNDEL.id, paket: PB.id, kategori: 'local', memberId: dodi, mulai: '2027-05-06', status: 'belum' }, staf())).id;
  let s = ok(api('gymMitra', {}, adm())).mitra.find((x) => x.id === SASANA.id); assert.strictEqual(s.utang, 400000);
  ok(api('gymHapus', { id: jual2, alasan: 'salah input' }, adm()));
  s = ok(api('gymMitra', {}, adm())).mitra.find((x) => x.id === SASANA.id); assert.strictEqual(s.utang, 200000);
  tolak(api('gymMitraBayar', { mitra: SASANA.id, jumlah: 250000, metode: 'tf' }, adm()), '', /Lebih besar/);
  ok(api('gymMitraBayar', { mitra: SASANA.id, jumlah: 150000, metode: 'tf', catatan: 'transfer April' }, adm()));
  s = ok(api('gymMitra', {}, adm())).mitra.find((x) => x.id === SASANA.id);
  assert.deepStrictEqual([s.dibayarKeMitra, s.utang, s.riwayat[0].jenis], [150000, 50000, 'bayar_keluar']);
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_MITRA_BAYAR' && /sisa Rp50\.000/.test(l.rincian)));
});

cek('mitra yang sudah punya catatan tidak bisa dihapus, hanya dinonaktifkan; nonaktif tidak muncul di kasir', () => {
  const d = ok(api('gymAtur', {}, adm())).mitra;
  tolak(api('gymSimpanAtur', { mitra: [d[1]] }, adm()), '', /tidak bisa dihapus/);
  ok(api('gymSimpanAtur', { mitra: [Object.assign({}, d[0], { aktif: false }), d[1]] }, adm()));
  assert.deepStrictEqual(ok(api('gymHariIni', {}, staf())).mitra.map((x) => x.nama), ['Sasana Tinju']);
  tolak(api('gymSimpan', { mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: 'Eko' }, staf()), '', /tidak aktif/);
  // Mitra baru tanpa catatan boleh dihapus lagi
  ok(api('gymSimpanAtur', { mitra: d.concat([{ nama: 'Coba', tarifTamu: 10000 }]) }, adm()));
  ok(api('gymSimpanAtur', { mitra: d }, adm()));
});

cek('arsip bulan: tagihan mitra yang belum dibayar tetap di database utama dan tetap bisa ditagih', () => {
  setJam('2027-05-01T08:00:00+08:00'); masuk();
  ok(api('gymSimpanAtur', { mitra: ok(api('gymAtur', {}, adm())).mitra.map((x) => Object.assign(x, { aktif: true })) }, adm()));
  // Satu tamu mitra April yang belum dibayar
  const id = ok(api('gymSimpan', { mitra: HOSTEL.id, paket: P1.id, kategori: 'local', nama: 'Susulan April', tanggal: '2027-04-30' }, adm())).id;
  setJam('2027-06-02T08:00:00+08:00'); masuk();
  ctx.arsipOtomatis(); masuk();
  assert.ok(tabel('Gym_Kunjungan').some((x) => x.id === id && x.status === 'mitra'), 'tagihan belum dibayar tidak ikut diarsip');
  assert.ok(!tabel('Gym_Kunjungan').some((x) => x.id === jual), 'paket bersama April (transfer, lunas) sudah pindah ke arsip');
  const h = ok(api('gymMitra', {}, adm())).mitra.find((x) => x.id === HOSTEL.id);
  assert.strictEqual(h.totalTagihan, 40000);
  assert.ok(tabel('Gym_Mitra').length >= 4, 'buku mitra tidak diarsip');
});

console.log(n + ' pengujian mitra gym lulus');
