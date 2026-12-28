'use strict';
// Check-out lebih awal / batal setelah bayar: uang lebih dikembalikan (semua/sebagian) atau tidak dikembalikan.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const AKUN = { admin: { role: 'admin' }, hstoko: { role: 'staffhomestay', lokasi: 'toko' }, hsgym: { role: 'staffhomestay', lokasi: 'gym' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masuk();
ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000, lokasi: 'toko' }, { nama: '102', harga: 250000, lokasi: 'toko' }, { nama: '103', harga: 250000, lokasi: 'toko' },
  { nama: 'G1', harga: 300000, lokasi: 'gym' }], motor: [] }, T.admin));
const K = {}; ok(api('hsAtur', {}, T.admin)).kamar.forEach((k) => { K[k.nama] = k.id; });
const pesan = (kamar, tamu, mulai, akhir, bayar, tk) => ok(api('hsSimpan', { kamar, tamu, checkin: mulai, checkout: akhir, langsungMasuk: true, bayar }, tk || T.hstoko)).grup;
const resGrup = (g) => tabel('Hs_Reservasi').find((x) => x.grup === g);
const detail = (g, tk) => ok(api('hsDetail', { grup: g }, tk || T.hstoko));
const kasToko = () => ok(api('tokoHariIni', {}, T.toko)).ringkasan;

// Tujuh malam dibayar lunas di depan, 10-17 Juni
let gA, gB, gC, gD;
cek('persiapan: tiga tamu bayar 7 malam di depan, satu tamu DP', () => {
  gA = pesan(K['101'], 'Anna', '2027-06-10', '2027-06-17', { jumlah: 7 * 250000, metode: 'tunai' });
  gB = pesan(K['102'], 'Budi', '2027-06-10', '2027-06-17', { jumlah: 7 * 250000, metode: 'tf' });
  gC = pesan(K['103'], 'Chen', '2027-06-10', '2027-06-17', { jumlah: 7 * 250000, metode: 'tunai' });
  gD = ok(api('hsSimpan', { kamar: K['G1'], tamu: 'Dewi', checkin: '2027-06-20', checkout: '2027-06-23', bayar: { jumlah: 300000, metode: 'tunai' } }, T.hsgym)).grup;
  [gA, gB, gC].forEach((g) => assert.strictEqual(detail(g).sisa, 0));
});

cek('pratinjau di detail tamu: uang lebih kalau check-out hari ini (setelah 3 malam) dan kalau dibatalkan', () => {
  setJam('2027-06-13T10:00:00+08:00'); masuk();
  const r = detail(gA).reservasi[0];
  assert.strictEqual(r.lebihKeluar, 4 * 250000);
  assert.strictEqual(r.lebihBatal, 7 * 250000);
  assert.strictEqual(ok(api('hsDetail', { grup: gD }, T.hsgym)).reservasi[0].lebihBatal, 300000);
});

cek('check-out lebih awal tanpa pilihan: ditolak dengan jumlah uang lebih; tidak ada yang tersimpan', () => {
  const t = tolak(api('hsCheckout', { id: resGrup(gA).id }, T.hstoko), 'LEBIH', /Uang tamu lebih Rp1\.000\.000/);
  assert.strictEqual(t.data.lebih, 1000000);
  assert.strictEqual(resGrup(gA).status, 'menginap'); assert.strictEqual(resGrup(gA).checkout, '2027-06-17');
});

cek('validasi: lebih dari uang lebih, cara bayar kosong, dan alasan kosong untuk yang tidak dikembalikan ditolak', () => {
  const id = resGrup(gA).id;
  tolak(api('hsCheckout', { id, kembali: { jumlah: 1000001, metode: 'tunai' } }, T.hstoko), '', /paling banyak Rp1\.000\.000/);
  tolak(api('hsCheckout', { id, kembali: { jumlah: 1000000 } }, T.hstoko), '', /Cara pengembalian/);
  tolak(api('hsCheckout', { id, kembali: { jumlah: 0 } }, T.hstoko), '', /Alasan tidak dikembalikan/);
  tolak(api('hsCheckout', { id, kembali: { jumlah: -5, metode: 'tunai' } }, T.hstoko));
  assert.strictEqual(resGrup(gA).status, 'menginap');
});

cek('dikembalikan semua (tunai): tagihan 3 malam, pas; uang keluar dari laci toko di tutup kasir', () => {
  const sebelum = kasToko().kas;
  ok(api('hsCheckout', { id: resGrup(gA).id, kembali: { jumlah: 1000000, metode: 'tunai', catatan: 'diterima Anna' } }, T.hstoko));
  const d = detail(gA), r = resGrup(gA);
  assert.strictEqual(r.status, 'selesai'); assert.strictEqual(r.checkout, '2027-06-13');
  assert.strictEqual(d.kamar, 3 * 250000); assert.strictEqual(d.dibayar, 3 * 250000); assert.strictEqual(d.sisa, 0);
  const b = d.bayar.find((x) => x.kembali); assert.strictEqual(b.jumlah, -1000000); assert.strictEqual(b.metode, 'tunai'); assert.match(b.catatan, /Pengembalian uang: diterima Anna/);
  // Tutup kasir toko: uang seharusnya berkurang Rp1.000.000, tercatat sebagai uang keluar
  const k = kasToko(); assert.strictEqual(k.kas, sebelum - 1000000);
  assert.strictEqual(k.keluar['Pengembalian uang tamu homestay'], 1000000);
  assert.strictEqual(k.masuk['Bayar tunai tamu homestay'], 7 * 250000 * 2); // bayar Anna dan Chen tetap terlihat utuh
  assert.match(JSON.parse(r.riwayat).pop().a, /Check-out lebih awal.*dikembalikan Rp1\.000\.000 tunai/);
  assert.ok(tabel('Log').some((x) => x.aksi === 'HS_CHECKOUT' && /dikembalikan Rp1\.000\.000/.test(x.rincian)));
  // Kamar langsung kosong untuk malam berikutnya
  ok(api('hsSimpan', { kamar: K['101'], tamu: 'Tamu baru', checkin: '2027-06-13', checkout: '2027-06-15' }, T.hstoko));
});

cek('tidak dikembalikan (transfer): tagihan tetap 7 malam lewat baris "Sisa malam tidak dikembalikan"; kas tidak berubah', () => {
  const sebelum = kasToko().kas;
  ok(api('hsCheckout', { id: resGrup(gB).id, kembali: { jumlah: 0, alasan: 'Aturan homestay: tidak ada pengembalian' } }, T.hstoko));
  const d = detail(gB);
  assert.strictEqual(d.kamar, 3 * 250000); assert.strictEqual(d.tagihan, 7 * 250000); assert.strictEqual(d.sisa, 0);
  const t = d.tambahan.find((x) => x.nama === 'Sisa malam tidak dikembalikan');
  assert.strictEqual(t.total, 1000000); assert.strictEqual(t.keterangan, 'Aturan homestay: tidak ada pengembalian');
  assert.ok(!d.bayar.some((x) => x.kembali));
  assert.strictEqual(kasToko().kas, sebelum);
  assert.strictEqual(resGrup(gB).checkout, '2027-06-13'); // kamar tetap kosong untuk orang lain
});

cek('sebagian: kembali 2 malam tunai, 2 malam ditahan dengan alasan', () => {
  ok(api('hsCheckout', { id: resGrup(gC).id, kembali: { jumlah: 500000, metode: 'tunai', alasan: 'Potongan 2 malam karena batal mendadak' } }, T.hstoko));
  const d = detail(gC);
  assert.strictEqual(d.sisa, 0); assert.strictEqual(d.dibayar, 7 * 250000 - 500000);
  assert.strictEqual(d.tambahan.find((x) => x.nama === 'Sisa malam tidak dikembalikan').total, 500000);
  assert.match(JSON.parse(resGrup(gC).riwayat).pop().a, /dikembalikan Rp500\.000 tunai, tidak dikembalikan Rp500\.000 \(Potongan 2 malam/);
});

cek('batal setelah DP (lokasi gym): wajib pilih; DP tidak dikembalikan -> "Uang muka tidak dikembalikan"', () => {
  const id = resGrup(gD).id;
  const t = tolak(api('hsBatal', { id, alasan: 'Tamu batal' }, T.hsgym), 'LEBIH'); assert.strictEqual(t.data.lebih, 300000);
  assert.strictEqual(resGrup(gD).status, 'pesan');
  ok(api('hsBatal', { id, alasan: 'Tamu batal', kembali: { jumlah: 0, alasan: 'DP hangus sesuai ketentuan' } }, T.hsgym));
  const d = ok(api('hsDetail', { grup: gD }, T.hsgym));
  assert.strictEqual(resGrup(gD).status, 'batal'); assert.strictEqual(d.sisa, 0);
  assert.strictEqual(d.tambahan[0].nama, 'Uang muka tidak dikembalikan'); assert.strictEqual(d.tambahan[0].total, 300000);
  assert.ok(d.selesai);
});

cek('batal setelah DP, DP dikembalikan tunai di lokasi gym: keluar dari laci gym', () => {
  const g = ok(api('hsSimpan', { kamar: K['G1'], tamu: 'Eka', checkin: '2027-06-25', checkout: '2027-06-27', bayar: { jumlah: 200000, metode: 'tunai' } }, T.hsgym)).grup;
  ok(api('hsBatal', { id: resGrup(g).id, alasan: 'Tamu batal', kembali: { jumlah: 200000, metode: 'tunai' } }, T.hsgym));
  const kasir = ok(api('gymKasir', {}, T.admin)); // tutup kasir gym: admin
  assert.strictEqual(kasir.rincian.keluar['Pengembalian uang tamu homestay'], 200000);
  assert.strictEqual(tabel('Hs_Bayar').find((b) => b.grup === g && Number(b.jumlah) < 0).lokasi, 'gym');
  // Tidak ikut ke laci toko
  assert.strictEqual(kasToko().keluar['Pengembalian uang tamu homestay'], 1000000 + 500000);
});

cek('check-out tanpa uang lebih tidak menanyakan apa pun (seperti biasa); late check-out mengurangi uang lebih', () => {
  const g = pesan(K['102'], 'Fajar', '2027-06-13', '2027-06-15', { jumlah: 500000, metode: 'tf' });
  setJam('2027-06-15T13:00:00+08:00'); masuk();
  ok(api('hsCheckout', { id: resGrup(g).id }, T.hstoko));
  assert.strictEqual(detail(g).sisa, 0);
  // Bayar 2 malam, keluar setelah 1 malam tapi kena late check-out Rp100.000: lebih tinggal Rp150.000
  const g2 = pesan(K['103'], 'Gita', '2027-06-15', '2027-06-17', { jumlah: 500000, metode: 'tunai' });
  setJam('2027-06-16T15:00:00+08:00'); masuk();
  const t = tolak(api('hsCheckout', { id: resGrup(g2).id, biayaTelat: 100000, ketTelat: 'keluar jam 15.00' }, T.hstoko), 'LEBIH');
  assert.strictEqual(t.data.lebih, 150000);
  ok(api('hsCheckout', { id: resGrup(g2).id, biayaTelat: 100000, ketTelat: 'keluar jam 15.00', kembali: { jumlah: 150000, metode: 'tunai' } }, T.hstoko));
  assert.strictEqual(detail(g2).sisa, 0); assert.strictEqual(detail(g2).tagihan, 250000 + 100000);
});

cek('uang lebih yang tersisa (misalnya tagihan dikurangi admin): diselesaikan dari detail tamu', () => {
  const g = pesan(K['102'], 'Hadi', '2027-06-16', '2027-06-18', { jumlah: 500000, metode: 'tf' });
  ok(api('hsTambahan', { grup: g, layanan: 'lain', keterangan: 'Laundry', jumlah: 1, harga: 50000 }, T.hstoko));
  ok(api('hsBayar', { grup: g, jumlah: 50000, metode: 'tunai' }, T.hstoko));
  const item = detail(g).tambahan[0];
  ok(api('hsHapusItem', { jenis: 'tambahan', id: item.id, alasan: 'salah catat' }, T.admin)); // tagihan turun, uang jadi lebih Rp50.000
  assert.strictEqual(detail(g).sisa, -50000);
  tolak(api('hsKembali', { grup: g, lebih: 40000, kembali: { jumlah: 40000, metode: 'tunai' } }, T.hstoko), '', /Tagihan berubah: kelebihan bayar sekarang Rp50\.000/);
  ok(api('hsKembali', { grup: g, lebih: 50000, kembali: { jumlah: 50000, metode: 'tunai' } }, T.hstoko));
  assert.strictEqual(detail(g).sisa, 0);
  tolak(api('hsKembali', { grup: g, lebih: 0, kembali: { jumlah: 0 } }, T.hstoko), '', /Tidak ada kelebihan bayar/);
  assert.ok(tabel('Log').some((x) => x.aksi === 'HS_KEMBALI' && /Hadi: uang lebih Rp50\.000, dikembalikan Rp50\.000 tunai/.test(x.rincian)));
});

cek('akses: staff homestay toko tidak bisa mengembalikan uang tamu lokasi gym; staff gym tanpa akses homestay ditolak', () => {
  const g = ok(api('hsSimpan', { kamar: K['G1'], tamu: 'Ika', checkin: '2027-06-16', checkout: '2027-06-18', langsungMasuk: true, bayar: { jumlah: 600000, metode: 'tf' } }, T.hsgym)).grup;
  tolak(api('hsCheckout', { id: resGrup(g).id, kembali: { jumlah: 300000, metode: 'tf' } }, T.hstoko), 'AKSES');
  tolak(api('hsKembali', { grup: g, lebih: 0, kembali: {} }, T.gym), 'AKSES');
});

cek('laporan bulan: uang diterima homestay bersih setelah pengembalian; jumlah pengembalian tercatat', () => {
  const r = ok(api('laporan', { bulan: '2027-06' }, T.admin)).bulan.homestay;
  assert.strictEqual(r.dikembalikan, 1000000 + 500000 + 200000 + 150000 + 50000);
  const masuk = tabel('Hs_Bayar').reduce((a, b) => a + Number(b.jumlah), 0);
  assert.strictEqual(r.uang, masuk);
});

cek('tutup kasir toko: pengembalian ikut terhitung dan terkunci setelah ditutup', () => {
  const h = ok(api('tokoHariIni', {}, T.admin)), s = h.uangKemarin + 0 + h.ringkasan.kas;
  const t = ok(api('tokoTutup', { tanggal: '2027-06-16', penjualan: 0, laba: 0, fisik: s, setor: 0, seharusnya: s }, T.admin));
  assert.strictEqual(t.selisih, 0);
  const kembaliTunai = tabel('Hs_Bayar').filter((b) => Number(b.jumlah) < 0 && b.metode === 'tunai' && (b.lokasi || 'toko') === 'toko');
  assert.ok(kembaliTunai.length >= 3 && kembaliTunai.every((b) => b.tutup && b.tutup !== '-'), 'pengembalian tunai ikut tutup kasir');
  const satu = kembaliTunai[0];
  tolak(api('hsHapusItem', { jenis: 'bayar', id: satu.id, alasan: 'coba' }, T.admin), '', /sudah ikut tutup kasir/);
});

console.log(n + ' pengujian pengembalian uang lulus');
