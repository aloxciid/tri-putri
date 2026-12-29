'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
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
const masuk = () => [['admin', ''], ['staffhomestay', 'toko'], ['staffgym', ''], ['stafftoko', '']].forEach(([role, lokasi]) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  // staff gym di sini juga memegang homestay gym (akses tambahan)
  if (!T[role]) { const r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + role, role, lokasi }, role === 'staffgym' ? { lokasi: 'gym', akses: ['staffhomestay'] } : {}), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); }
  T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
masuk();
const hs = () => T.staffhomestay, adm = () => T.admin, gym = () => T.staffgym;
const M = {};

cek('daftar motor diatur admin di Pengaturan Homestay; terpisah dari layanan (laundry)', () => {
  assert.strictEqual(JSON.stringify(ok(api('hsAtur', {}, adm())).layanan.map((l) => l.nama)), '["Laundry"]');
  tolak(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000 }] }, hs()), 'AKSES');
  tolak(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000 }, { nama: 'Beat', plat: 'dr 2839 gx', harga: 1 }] }, adm()), '', /dobel/);
  ok(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'dr 2839 gx', harga: 200000 }, { nama: 'Scoopy 110cc', plat: 'DR 1111 AA', harga: 100000 },
    { nama: 'NMax 155cc', plat: 'DR 5555 GY', harga: 250000 }] }, adm()));
  ok(api('hsAtur', {}, adm())).motor.forEach((x) => { M[x.nama] = x.id; });
  assert.strictEqual(ok(api('hsAtur', {}, adm())).motor[0].plat, 'DR 2839 GX');
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }] }, adm()));
});
let vLuar;
cek('sewa ke penyewa luar dengan diskon (alasan wajib) dan DP tunai; motor jadi tidak tersedia', () => {
  // Motor dipakai bersama: staff homestay toko dan gym melihat semua motor
  const p = ok(api('rentalPapan', {}, hs())); assert.strictEqual(JSON.stringify(p.motor.map((x) => x.nama)), '["Vario 125cc","Scoopy 110cc","NMax 155cc"]');
  assert.strictEqual(ok(api('rentalPapan', {}, gym())).motor.length, 3);
  tolak(api('rentalSimpan', { motor: M['Vario 125cc'], penyewa: 'Marco', mulai: '2027-06-10', sampai: '2027-06-13', harga: 180000 }, hs()), '', /Alasan diskon/);
  vLuar = ok(api('rentalSimpan', { motor: M['Vario 125cc'], penyewa: 'Marco', hp: '+39 333 1234', asal: 'Italy', jaminan: 'Paspor', mulai: '2027-06-10', sampai: '2027-06-13',
    harga: 180000, alasanHarga: 'sewa 3 hari', bayar: { jumlah: 200000, metode: 'tunai' } }, hs())).id;
  const d = ok(api('rentalDetail', { id: vLuar }, hs()));
  assert.strictEqual(d.hari, 3); assert.strictEqual(d.total, 540000); assert.strictEqual(d.dibayar, 200000); assert.strictEqual(d.sisa, 340000); assert.strictEqual(d.plat, 'DR 2839 GX');
  tolak(api('rentalSimpan', { motor: M['Vario 125cc'], penyewa: 'Lain', mulai: '2027-06-10', sampai: '2027-06-11' }, hs()), '', /sedang disewa/);
  // DP tunai masuk laci toko (ikut tutup kasir toko)
  assert.strictEqual(ok(api('tokoHariIni', {}, T.stafftoko)).ringkasan.masuk['Bayar tunai tamu homestay'], 200000);
  // Motor yang sedang disewa tidak bisa dihapus/dinonaktifkan
  const at = ok(api('hsAtur', {}, adm())).motor;
  tolak(api('hsSimpanAtur', { motor: at.filter((x) => x.nama !== 'Vario 125cc') }, adm()), '', /sedang disewa/);
  tolak(api('hsSimpanAtur', { motor: at.map((x) => Object.assign({}, x, { aktif: x.nama !== 'Vario 125cc' })) }, adm()), '', /sedang disewa/);
});
cek('perpanjang, kembali terlambat (hari otomatis bertambah) dengan denda, lalu lunas', () => {
  ok(api('rentalPerpanjang', { id: vLuar, sampai: '2027-06-14' }, hs()));
  setJam('2027-06-15T10:00:00+08:00'); masuk();
  const papan = ok(api('rentalPapan', {}, hs())).rental.find((x) => x.id === vLuar); assert.ok(papan.telat);
  tolak(api('rentalKembali', { id: vLuar, biayaLain: 50000 }, hs()), '', /Keterangan biaya lain/);
  const r = ok(api('rentalKembali', { id: vLuar, biayaLain: 50000, ketBiayaLain: 'spion pecah' }, hs()));
  assert.strictEqual(r.hari, 5); assert.strictEqual(r.total, 5 * 180000 + 50000); assert.strictEqual(r.sisa, 950000 - 200000);
  assert.strictEqual(tabel('Hs_Rental')[0].arsip, ''); // belum lunas: belum siap diarsip
  // Pembayaran diterima staff homestay gym: uangnya masuk laci gym, walaupun rentalnya dicatat di lokasi toko
  ok(api('rentalBayar', { id: vLuar, jumlah: 50000, metode: 'tunai' }, gym()));
  assert.strictEqual(tabel('Hs_Bayar').find((b) => b.jumlah === '50000').lokasi, 'gym');
  ok(api('rentalBayar', { id: vLuar, jumlah: 700000, metode: 'tf' }, hs()));
  assert.strictEqual(ok(api('rentalDetail', { id: vLuar }, hs())).sisa, 0);
  assert.strictEqual(tabel('Hs_Rental')[0].arsip, '2027-06-15'); assert.ok(tabel('Hs_Bayar').every((b) => b.arsip === '2027-06-15'));
  tolak(api('rentalKembali', { id: vLuar }, hs()), '', /sudah dikembalikan/);
  assert.strictEqual(ok(api('rentalPapan', {}, hs())).motor.length, 3);
});
let gTamu;
cek('tamu homestay: biaya rental masuk tagihan kamarnya dan dibayar bersama', () => {
  gTamu = ok(api('hsSimpan', { kamar: ok(api('hsPapan', {}, hs())).kamar[0].id, tamu: 'Anna', checkin: '2027-06-15', checkout: '2027-06-17', langsungMasuk: true }, hs())).grup;
  const id = ok(api('rentalSimpan', { motor: M['Scoopy 110cc'], grup: gTamu, mulai: '2027-06-15', sampai: '2027-06-17' }, hs())).id;
  const v = tabel('Hs_Rental').find((x) => x.id === id); assert.strictEqual(v.penyewa, 'Anna'); assert.strictEqual(v.grup, gTamu);
  tolak(api('rentalBayar', { id, jumlah: 1000, metode: 'tunai' }, hs()), '', /ditagihkan ke kamar/);
  const d = ok(api('hsDetail', { grup: gTamu }, hs()));
  assert.strictEqual(d.sewaMotor, 200000); assert.strictEqual(d.tagihan, 600000 + 200000); assert.strictEqual(d.rental.length, 1);
  // Checkout tamu: grup belum selesai selama motor belum kembali
  ok(api('hsBayar', { grup: gTamu, jumlah: 800000, metode: 'tunai' }, hs()));
  // Keluar lebih awal: sisa malam tidak dikembalikan (sesuai aturan homestay), tagihan tetap Rp800.000
  ok(api('hsCheckout', { id: tabel('Hs_Reservasi').find((x) => x.grup === gTamu).id, kembali: { jumlah: 0, alasan: 'Aturan homestay' } }, hs()));
  assert.strictEqual(ok(api('hsDetail', { grup: gTamu }, hs())).sisa, 0);
  assert.strictEqual(tabel('Hs_Reservasi').find((x) => x.grup === gTamu).arsip, '');
  ok(api('rentalKembali', { id }, hs()));
  assert.ok(tabel('Hs_Reservasi').find((x) => x.grup === gTamu).arsip);
});
cek('motor bersama: tamu homestay gym menyewa motor lewat staff toko (tercatat di lokasi gym); batal hanya sebelum ada pembayaran', () => {
  const gGym = ok(api('hsSimpan', { kamar: ok(api('hsPapan', {}, gym())).kamar[0].id, tamu: 'Lukas', checkin: '2027-06-15', checkout: '2027-06-16', langsungMasuk: true }, gym())).grup;
  assert.ok(ok(api('rentalPapan', {}, hs())).tamu.some((t) => t.grup === gGym && t.lokasi === 'gym'));
  const idL = ok(api('rentalSimpan', { motor: M['Vario 125cc'], grup: gGym, mulai: '2027-06-15', sampai: '2027-06-16' }, hs())).id;
  assert.strictEqual(tabel('Hs_Rental').find((v) => v.id === idL).lokasi, 'gym');
  assert.strictEqual(ok(api('hsDetail', { grup: gGym }, gym())).sewaMotor, 200000);
  ok(api('rentalDetail', { id: vLuar }, gym())); // rental dicatat di toko tetap bisa dibuka staff homestay gym
  ok(api('rentalKembali', { id: idL }, gym()));
  const id = ok(api('rentalSimpan', { motor: M['NMax 155cc'], penyewa: 'Budi', mulai: '2027-06-15', sampai: '2027-06-16', bayar: { jumlah: 100000, metode: 'tunai' } }, gym())).id;
  tolak(api('rentalBatal', { id, alasan: 'x' }, gym()), '', /sudah ada pembayaran/);
  const b = tabel('Hs_Bayar').find((x) => x.grup === tabel('Hs_Rental').find((v) => v.id === id).grup);
  ok(api('hsHapusItem', { jenis: 'bayar', id: b.id }, gym()));
  tolak(api('rentalBatal', { id }, gym()), '', /Alasan/);
  ok(api('rentalBatal', { id, alasan: 'tidak jadi' }, gym()));
  assert.strictEqual(tabel('Hs_Rental').find((v) => v.id === id).status, 'batal');
});
cek('rekap bulan: pendapatan rental tercatat; arsip memindahkan rental yang selesai', () => {
  const r = ok(api('hsRiwayat', { bulan: '2027-06' }, adm())).rekap;
  assert.strictEqual(r.rental, 950000 + 100000 + 200000); assert.strictEqual(r.rentalJumlah, 3); assert.strictEqual(r.rentalHari, 7); // motor Anna dan Lukas kembali di hari yang sama: 1 hari
  setJam('2027-07-05T02:00:00+08:00'); ctx.arsipOtomatis();
  // Tersisa hanya rental Lukas: tamunya belum check-out, jadi grupnya belum selesai
  assert.strictEqual(JSON.stringify(tabel('Hs_Rental').map((v) => v.penyewa)), '["Lukas"]');
  const idx = tabel('Arsip_Index').find((x) => x.bulan === '2027-06'), ss = ctx.bukaSS_(idx.fileId);
  assert.ok(ctx.bacaTabel_('Hs_Rental', ss).length >= 3);
  setJam('2027-07-05T09:00:00+08:00'); masuk();
  assert.strictEqual(ok(api('hsRiwayat', { bulan: '2027-06' }, adm())).rekap.rental, 1250000);
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('ganti motor: di hari pertama motornya saja yang diganti; di tengah sewa dipecah, tagihan tetap satu', () => {
  const id = ok(api('rentalSimpan', { motor: M['Scoopy 110cc'], penyewa: 'Sophie', mulai: '2027-07-05', sampai: '2027-07-09', bayar: { jumlah: 400000, metode: 'tunai' } }, hs())).id;
  tolak(api('rentalGanti', { id, motor: M['Vario 125cc'] }, hs()), '', /Alasan ganti/);
  ok(api('rentalGanti', { id, motor: M['Vario 125cc'], alasan: 'tidak nyaman' }, hs())); // hari pertama: ganti motornya saja, harga tetap
  let v = tabel('Hs_Rental').find((x) => x.id === id); assert.strictEqual(v.motorNama, 'Vario 125cc'); assert.strictEqual(v.harga, '100000'); assert.match(v.alasanHarga, /Ganti motor/);
  setJam('2027-07-07T09:00:00+08:00'); masuk();
  tolak(api('rentalGanti', { id, motor: M['Vario 125cc'], alasan: 'x' }, hs()), '', /pengganti/);
  const g = ok(api('rentalGanti', { id, motor: M['NMax 155cc'], alasan: 'rem kurang pakem', hargaBaru: true }, hs()));
  v = tabel('Hs_Rental').find((x) => x.id === id); assert.strictEqual(v.status, 'selesai'); assert.strictEqual(v.kembali, '2027-07-07');
  const b = tabel('Hs_Rental').find((x) => x.id === g.id); assert.strictEqual(b.grup, v.grup); assert.strictEqual(b.harga, '250000'); assert.strictEqual(b.mulai, '2027-07-07');
  const d = ok(api('rentalDetail', { id: g.id }, hs()));
  assert.strictEqual(d.totalGrup, 2 * 100000 + 2 * 250000); assert.strictEqual(d.sisa, 700000 - 400000); assert.strictEqual(d.grupMotor.length, 1);
  assert.strictEqual(ok(api('rentalPapan', {}, hs())).rental.filter((x) => x.status === 'sewa' && x.motor === M['Vario 125cc']).length, 0); // Vario kembali tersedia
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('tamu homestay bayar langsung (bawaan di aplikasi): grup rental sendiri, uang masuk laci, tagihan kamar tidak berubah, diingatkan di detail tamu', () => {
  setJam('2027-07-08T09:00:00+08:00'); masuk();
  const kamar = ok(api('hsAtur', {}, adm())).kamar.find((k) => k.nama === '101').id;
  const tamu = ok(api('hsSimpan', { kamar, tamu: 'Hana', hp: '+81 90 1234', asal: 'Japan', checkin: '2027-07-08', checkout: '2027-07-11', langsungMasuk: true, bayar: { jumlah: 900000, metode: 'tf' } }, hs()));
  const sebelum = ok(api('hsDetail', { grup: tamu.grup }, hs()));
  assert.strictEqual(sebelum.sisa, 0);
  const motor = ok(api('rentalPapan', {}, hs())).motor.find((x) => !ok(api('rentalPapan', {}, hs())).rental.some((v) => v.status === 'sewa' && v.motor === x.id)).id;
  tolak(api('rentalSimpan', { motor, grup: tamu.grup, tagihan: 'gratis', mulai: '2027-07-08', sampai: '2027-07-10' }, hs()), '', /Cara bayar rental/);
  const laciAwal = ok(api('tokoHariIni', {}, adm())).ringkasan.kas;
  const r = ok(api('rentalSimpan', { motor, grup: tamu.grup, tagihan: 'langsung', mulai: '2027-07-08', sampai: '2027-07-10', bayar: { jumlah: 50000, metode: 'tunai' } }, hs()));
  const v = tabel('Hs_Rental').find((x) => x.id === r.id);
  assert.match(v.grup, /^M/); assert.strictEqual(v.tamu, tamu.grup);
  assert.deepStrictEqual([v.penyewa, v.hp, v.asal, v.lokasi], ['Hana', '+81 90 1234', 'Japan', 'toko'], 'data penyewa diambil dari tamu');
  // Uang muka tunai masuk laci toko (lokasi kamar tamu), tagihan kamar tetap lunas
  assert.strictEqual(ok(api('tokoHariIni', {}, adm())).ringkasan.kas, laciAwal + 50000);
  const det = ok(api('hsDetail', { grup: tamu.grup }, hs()));
  assert.strictEqual(det.sisa, 0); assert.strictEqual(det.rental.length, 0);
  assert.strictEqual(det.rentalLangsung.length, 1); assert.strictEqual(det.rentalLangsung[0].sisa, v.total - 50000); assert.strictEqual(det.rentalLangsung[0].status, 'sewa');
  const pv = ok(api('rentalPapan', {}, hs())).rental.find((x) => x.id === r.id);
  assert.strictEqual(pv.ditagihkanKamar, false); assert.strictEqual(pv.tamuGrup, tamu.grup); assert.strictEqual(pv.sisa, Number(v.total) - 50000);
  // Pilihan "tagihkan ke kamar" tetap bisa: masuk tagihan menginap
  const motor2 = ok(api('rentalPapan', {}, hs())).motor.find((x) => !ok(api('rentalPapan', {}, hs())).rental.some((y) => y.status === 'sewa' && y.motor === x.id)).id;
  const r2 = ok(api('rentalSimpan', { motor: motor2, grup: tamu.grup, tagihan: 'kamar', mulai: '2027-07-08', sampai: '2027-07-09' }, hs()));
  const v2 = tabel('Hs_Rental').find((x) => x.id === r2.id); assert.strictEqual(v2.grup, tamu.grup); assert.strictEqual(v2.tamu, '');
  assert.strictEqual(ok(api('hsDetail', { grup: tamu.grup }, hs())).sisa, Number(v2.total));
  // Motor kembali, sisa dibayar langsung: lunas dan tagihan kamar tidak tersentuh
  setJam('2027-07-10T09:00:00+08:00'); masuk();
  ok(api('rentalKembali', { id: r.id }, hs())); ok(api('rentalKembali', { id: r2.id }, hs()));
  ok(api('rentalBayar', { id: r.id, jumlah: Number(v.total) - 50000, metode: 'tf' }, hs()));
  const akhir = ok(api('hsDetail', { grup: tamu.grup }, hs()));
  assert.strictEqual(akhir.rentalLangsung[0].sisa, 0); assert.strictEqual(akhir.sisa, Number(tabel('Hs_Rental').find((x) => x.id === r2.id).total), 'tagihan kamar = sewa motor kedua (kembali telat sehari: 2 hari)');
  // Rental bayar langsung yang selesai dan lunas ikut diarsip sendiri (tidak menunggu tamu check-out)
  assert.ok(tabel('Hs_Rental').find((x) => x.id === r.id).arsip);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian rental lulus');
