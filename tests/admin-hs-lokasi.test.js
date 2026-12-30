'use strict';
// Admin homestay per lokasi (seperti Staff Homestay): admin yang memegang satu homestay hanya mengurus kamar dan tamu lokasi itu.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-03-10T10:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const K = {}, T = {};
const AKUN = {
  gymhs: { role: 'admin', unit: ['gym', 'homestay'], lokasi: 'gym' },     // Admin Gym + Homestay lokasi gym
  tokohs: { role: 'admin', unit: ['toko', 'homestay'], lokasi: 'toko' },  // Admin Toko + Homestay lokasi toko
  semua: { role: 'admin' },                                               // admin lama: ketiga usaha, kedua homestay
  hsdua: { role: 'admin', unit: ['homestay'] }                            // admin homestay kedua lokasi
};
Object.keys(AKUN).forEach((k) => { const u = 'adm.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Admin ' + k }, AKUN[k]), sa)); K[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k] })); });
const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'adm.' + k, kunci: K[k] })).token; });
masuk();
const hari = '2027-03-10', besok = '2027-03-11';
ok(api('hsSimpanAtur', { kamar: [{ nama: 'T1', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }], motor: [{ nama: 'Vario', plat: 'DK 1 A', harga: 75000 }] }, sa));
const KM = {}; ok(api('hsAtur', {}, sa)).kamar.forEach((k) => { KM[k.nama] = k.id; });
const gToko = ok(api('hsSimpan', { kamar: KM.T1, tamu: 'Tamu Toko', checkin: hari, checkout: besok, langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tunai' } }, sa)).grup;
const gGym = ok(api('hsSimpan', { kamar: KM.G1, tamu: 'Tamu Gym', checkin: hari, checkout: besok, langsungMasuk: true, bayar: { jumlah: 50000, metode: 'tunai' } }, sa)).grup;

cek('akun tersimpan dengan lokasi homestay; profil: lokasi satu, usaha laporan tanpa homestay', () => {
  const u = (x) => tabel('Users').find((y) => y.username === 'adm.' + x);
  assert.deepStrictEqual([u('gymhs').unit, u('gymhs').lokasi], ['gym,homestay', 'gym']);
  assert.strictEqual(u('semua').lokasi, ''); assert.strictEqual(u('hsdua').lokasi, '');
  const p = ok(api('akunSaya', {}, T.gymhs)).user;
  assert.deepStrictEqual([...p.lokasi], ['gym']); assert.deepStrictEqual([...p.unitLaporan], ['gym']); assert.deepStrictEqual([...p.unit], ['gym', 'homestay']);
  assert.deepStrictEqual([...ok(api('akunSaya', {}, T.semua)).user.lokasi], ['toko', 'gym']);
  assert.deepStrictEqual([...ok(api('akunSaya', {}, T.semua)).user.unitLaporan], ['toko', 'gym', 'homestay']);
  // Validasi: lokasi tidak dikenal ditolak; admin tanpa homestay tidak menyimpan lokasi
  tolak(api('buatAkun', { username: 'adm.salah', nama: 'Salah', role: 'admin', unit: ['homestay'], lokasi: 'bulan' }, sa), '', /Lokasi homestay/);
  ok(api('buatAkun', { username: 'adm.gymsaja', nama: 'Gym Saja', role: 'admin', unit: ['gym'], lokasi: 'gym' }, sa));
  assert.strictEqual(tabel('Users').find((y) => y.username === 'adm.gymsaja').lokasi, '');
});

cek('admin homestay lokasi gym: papan, tamu, detail, reservasi, pembayaran hanya lokasi gym; lokasi toko ditolak', () => {
  const papan = ok(api('hsPapan', {}, T.gymhs));
  assert.deepStrictEqual([...papan.kamar.map((k) => k.nama)], ['G1']);
  assert.ok(papan.reservasi.every((r) => r.grup !== gToko));
  ok(api('hsDetail', { grup: gGym }, T.gymhs));
  tolak(api('hsDetail', { grup: gToko }, T.gymhs), 'AKSES');
  tolak(api('hsBayar', { grup: gToko, jumlah: 1000, metode: 'tunai' }, T.gymhs));
  tolak(api('hsSimpan', { kamar: KM.T1, tamu: 'Coba', checkin: '2027-03-12', checkout: '2027-03-13' }, T.gymhs));
  ok(api('hsSimpan', { kamar: KM.G1, tamu: 'Tamu Gym 2', checkin: '2027-03-12', checkout: '2027-03-13' }, T.gymhs));
  // Admin toko + homestay toko: kebalikannya
  assert.deepStrictEqual([...ok(api('hsPapan', {}, T.tokohs)).kamar.map((k) => k.nama)], ['T1']);
  tolak(api('hsDetail', { grup: gGym }, T.tokohs), 'AKSES');
  // Admin kedua homestay: semua kamar
  assert.deepStrictEqual([...ok(api('hsPapan', {}, T.hsdua)).kamar.map((k) => k.nama)].sort(), ['G1', 'T1']);
});

cek('pengeluaran kas homestay hanya di laci lokasinya; tidak bisa menghapus kas homestay lokasi lain', () => {
  // Admin ini hanya memegang laci gym: walaupun meminta laci toko, pengeluarannya tercatat di laci gym
  const kGym = ok(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 10000 }, T.gymhs)).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === kGym).lokasi, 'gym');
  assert.deepStrictEqual([...ok(api('akunSaya', {}, T.gymhs)).user.laci], ['gym']);
  const kToko = ok(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 12000 }, T.tokohs)).id;
  tolak(api('kasHapus', { id: kToko, alasan: 'uji' }, T.gymhs));
  assert.ok(tabel('Kas').some((x) => x.id === kToko));
});

cek('Pengaturan Homestay (kamar, motor, foto) hanya untuk admin yang memegang kedua homestay', () => {
  tolak(api('hsAtur', {}, T.gymhs), 'AKSES', /kedua homestay/);
  tolak(api('hsSimpanAtur', { jamCheckout: '12:00' }, T.gymhs), 'AKSES');
  tolak(api('hsFoto', { kamar: KM.G1, foto: 'x' }, T.gymhs), 'AKSES');
  ok(api('hsAtur', {}, T.hsdua)); ok(api('hsAtur', {}, T.semua));
});

cek('Riwayat Homestay dan kartu Beranda hanya lokasinya; laporan dan biaya tanpa homestay; bukan "semua usaha"', () => {
  const rw = ok(api('hsRiwayat', { bulan: '2027-03' }, T.gymhs));
  assert.deepStrictEqual([...rw.tamu.map((t) => t.tamu)].sort(), ['Tamu Gym', 'Tamu Gym 2']);
  assert.strictEqual(rw.rekap.kamarAktif, 1); assert.strictEqual(rw.rekap.uang, 50000);
  const rwSemua = ok(api('hsRiwayat', { bulan: '2027-03' }, T.hsdua));
  assert.strictEqual(rwSemua.tamu.length, 3); assert.strictEqual(rwSemua.rekap.uang, 150000);
  const b = ok(api('beranda', {}, T.gymhs));
  assert.deepStrictEqual([b.hariIni.homestay.kamar, b.hariIni.homestay.terisi, b.hariIni.homestay.uang], [1, 1, 50000]);
  assert.deepStrictEqual([...b.unitLaporan], ['gym']); assert.strictEqual(b.semua, false);
  assert.strictEqual(b.lalu.ringkas.homestay, 0);
  const bSemua = ok(api('beranda', {}, T.semua)); assert.deepStrictEqual([bSemua.hariIni.homestay.kamar, bSemua.hariIni.homestay.uang], [2, 150000]);
  const L = ok(api('laporan', { bulan: '2027-03' }, T.gymhs));
  assert.strictEqual(L.bulan.ringkas.homestay, 0); assert.deepStrictEqual(L.bulan.homestay, {}); assert.strictEqual(L.semua, false);
  assert.deepStrictEqual(Object.keys(ok(api('biaya', {}, T.gymhs)).unit), ['gym']);
  tolak(api('biayaSimpan', { tanggal: hari, unit: 'homestay', kategori: 'Listrik', jumlah: 1000, metode: 'tf' }, T.gymhs), 'AKSES');
  assert.ok(Object.keys(ok(api('biaya', {}, T.hsdua)).unit).includes('homestay'));
});

cek('pemberitahuan homestay lokasi lain tidak sampai; mengubah lokasi admin mengeluarkannya dari semua perangkat', () => {
  ctx.kirimNotif_('toko', 'Tamu baru di homestay toko', 'uji', '', ctx.SISTEM);
  ctx.kirimNotif_('gym', 'Tamu baru di homestay gym', 'uji', '', ctx.SISTEM);
  const judul = ok(api('notif', {}, T.gymhs)).notif.map((x) => x.judul);
  assert.ok(judul.includes('Tamu baru di homestay gym')); assert.ok(!judul.includes('Tamu baru di homestay toko'));
  const id = tabel('Users').find((y) => y.username === 'adm.gymhs').id;
  ok(api('ubahAkun', { id, nama: 'Admin gymhs', role: 'admin', aktif: true, unit: ['gym', 'homestay'], lokasi: '' }, sa));
  tolak(api('hsPapan', {}, T.gymhs), 'SESI');
  T.gymhs = ok(api('masuk', { username: 'adm.gymhs', kunci: K.gymhs })).token;
  assert.deepStrictEqual([...ok(api('hsPapan', {}, T.gymhs)).kamar.map((k) => k.nama)].sort(), ['G1', 'T1'], 'sekarang kedua homestay');
  assert.ok(tabel('Log').some((l) => l.aksi === 'UBAH_AKUN' && /lokasi gym > -/.test(l.rincian)));
});

console.log(n + ' pengujian admin homestay per lokasi lulus');
