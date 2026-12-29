'use strict';
// Arsip dari tahun ke tahun: arsip yang dibuat versi lama tetap terbaca dan tetap dianggap utuh oleh versi
// yang tabelnya sudah bertambah kolom (di akhir maupun di tengah). Juga pergantian tahun (Desember diarsip Januari).
const assert = require('assert');
const crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-01-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tabel = (t, ss) => ctx.bacaTabel_(t, ss);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(900)]).toString('base64');
const sama = (a, b, pesan) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), pesan);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RAHASIA = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RAHASIA) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' }, hs: { role: 'staffhomestay', lokasi: 'toko' } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masuk();
ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000, lokasi: 'toko' }], motor: [] }, T.admin));
const kamar = ok(api('hsAtur', {}, T.admin)).kamar[0].id;

// Satu bulan kerja di Januari 2027: toko, gym, homestay, biaya dengan foto
let fotoBiaya, grupHs;
const isiBulan = (tgl, tamu) => {
  setJam(tgl + 'T09:00:00+08:00'); masuk();
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 300000, bank: 'BRI', admin: 5000 }, T.toko));
  const h = ok(api('tokoHariIni', {}, T.admin)), s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tf' }, T.gym));
  const g = ok(api('hsSimpan', { kamar, tamu, checkin: tgl, checkout: ctx.geserHari_(tgl, 2), langsungMasuk: true, bayar: { jumlah: 500000, metode: 'tf' } }, T.hs)).grup;
  const fb = ok(api('biayaSimpan', { tanggal: tgl, unit: 'homestay', kategori: 'Listrik', jumlah: 250000, foto: jpg() }, T.admin)).id;
  ok(api('tokoTutup', { tanggal: tgl, penjualan: 1000000, laba: 150000, fisik: s, setor: 0, seharusnya: s }, T.admin));
  setJam(ctx.geserHari_(tgl, 2) + 'T10:00:00+08:00'); masuk();
  ok(api('hsCheckout', { id: tabel('Hs_Reservasi').find((r) => r.grup === g).id }, T.hs));
  return { grup: g, foto: tabel('Biaya').find((b) => b.id === fb).foto };
};

let sebelum = {};
cek('Januari 2027 diarsip tanggal 5 Februari; isi arsip dicatat untuk pembanding', () => {
  const x = isiBulan('2027-01-12', 'Anna'); fotoBiaya = x.foto; grupHs = x.grup;
  setJam('2027-02-05T02:00:00+08:00'); ctx.arsipOtomatis();
  assert.ok(tabel('Arsip_Index').some((r) => r.bulan === '2027-01'));
  assert.ok(!tabel('Hs_Reservasi').some((r) => r.grup === grupHs), 'tamu Januari pindah ke arsip');
  setJam('2027-02-06T09:00:00+08:00'); masuk();
  sebelum = {
    hs: ok(api('hsRiwayat', { bulan: '2027-01' }, T.admin)), toko: ok(api('tokoRiwayat', { bulan: '2027-01' }, T.admin)),
    gym: ok(api('gymRiwayat', { bulan: '2027-01' }, T.admin)), biaya: ok(api('biaya', { bulan: '2027-01' }, T.admin)),
    laporan: ok(api('laporan', { bulan: '2027-01' }, T.admin)).bulan, foto: ok(api('lihatFoto', { id: fotoBiaya }, T.admin))
  };
  assert.ok(sebelum.hs.tamu.some((t) => t.tamu === 'Anna'));
  assert.ok(sebelum.biaya.biaya.length === 1 && sebelum.biaya.biaya[0].foto === fotoBiaya);
  assert.ok(ctx.aksiCekKeamanan_().hasil.find((h) => h.judul === 'Isi arsip tidak diubah').ok);
});

cek('versi aplikasi berikutnya menambah kolom (di akhir dan di tengah tabel): arsip lama tetap terbaca sama persis', () => {
  // Meniru pembaruan aplikasi beberapa tahun lagi: tabel yang ikut diarsip mendapat kolom baru
  ctx.SKEMA.Hs_Reservasi.push('kolomBaru');
  ctx.SKEMA.Hs_Bayar.splice(3, 0, 'kolomTengah');
  ctx.SKEMA.Biaya.splice(1, 0, 'jenisBaru');
  ctx.SKEMA.Foto.push('label');
  ctx.SKEMA.Toko_Transaksi.push('kasir'); ctx.SKEMA.Toko_Tutup.splice(2, 0, 'shift');
  ctx.SKEMA.Gym_Kunjungan.push('pelatih'); ctx.SKEMA.Log.push('perangkat');
  ctx.setup(); // seperti menjalankan setup setelah memasang Code.gs baru (database utama ikut kolom baru)
  masuk();
  sama(ok(api('hsRiwayat', { bulan: '2027-01' }, T.admin)), sebelum.hs, 'riwayat homestay');
  sama(ok(api('tokoRiwayat', { bulan: '2027-01' }, T.admin)), sebelum.toko, 'riwayat toko');
  sama(ok(api('gymRiwayat', { bulan: '2027-01' }, T.admin)), sebelum.gym, 'riwayat gym');
  sama(ok(api('biaya', { bulan: '2027-01' }, T.admin)), sebelum.biaya, 'biaya');
  sama(ok(api('laporan', { bulan: '2027-01' }, T.admin)).bulan, sebelum.laporan, 'laporan gabungan bulan arsip');
  sama(ok(api('lihatFoto', { id: fotoBiaya }, T.admin)), sebelum.foto, 'foto bukti dari arsip');
});

cek('arsip lama tidak dianggap "diubah" setelah kolom bertambah; perubahan sungguhan tetap ketahuan', () => {
  const periksa = () => ctx.aksiCekKeamanan_().hasil.find((h) => h.judul === 'Isi arsip tidak diubah');
  assert.ok(periksa().ok, 'alarm palsu: ' + periksa().pesan);
  // Seseorang mengubah angka di file arsip
  const idx = tabel('Arsip_Index').find((r) => r.bulan === '2027-01'), ss = ctx.bukaSS_(idx.fileId), sh = ss.getSheetByName('Hs_Bayar');
  const kepala = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], kol = kepala.indexOf('jumlah') + 1;
  const asli = sh.getRange(2, kol).getValues()[0][0];
  sh.getRange(2, kol).setValues([['999999']]);
  assert.ok(!periksa().ok); assert.match(periksa().pesan, /2027-01/);
  sh.getRange(2, kol).setValues([[asli]]);
  assert.ok(periksa().ok);
});

cek('data baru setelah pembaruan juga bisa diarsip, lalu terbaca bersama arsip lama', () => {
  setJam('2027-02-10T09:00:00+08:00'); masuk();
  const x = isiBulan('2027-02-10', 'Budi');
  setJam('2027-03-05T02:00:00+08:00'); ctx.arsipOtomatis(); masuk();
  const r = ok(api('hsRiwayat', { bulan: '2027-02' }, T.admin));
  assert.ok(r.arsip && r.tamu.some((t) => t.tamu === 'Budi'));
  assert.ok(ok(api('lihatFoto', { id: x.foto }, T.admin)).isi.length > 100);
  const lap = ok(api('laporan', { bulan: '2027-02' }, T.admin));
  // Tabel tahunan: Januari (arsip versi lama) dan Februari (arsip versi baru) sama-sama terisi; Maret = bulan berjalan
  assert.deepStrictEqual(lap.tahun.map((t) => t.bulan), ['2027-01', '2027-02', '2027-03']);
  assert.ok(lap.tahun[0].ringkas.homestay > 0 && lap.tahun[1].ringkas.homestay > 0);
  assert.ok(ctx.aksiCekKeamanan_().hasil.find((h) => h.judul === 'Isi arsip tidak diubah').ok);
});

cek('pergantian tahun: tamu Desember yang check-out Januari; Desember diarsip 5 Januari ke folder tahunnya', () => {
  const x = isiBulan('2027-12-30', 'Chen'); // check-out 1 Januari 2028
  setJam('2028-01-05T02:00:00+08:00'); ctx.arsipOtomatis();
  setJam('2028-01-06T09:00:00+08:00'); masuk();
  const idx = tabel('Arsip_Index').find((r) => r.bulan === '2027-12');
  assert.ok(idx, 'Desember 2027 diarsip');
  const berkas = gas.files[idx.fileId];
  assert.ok(berkas && berkas.parent, 'file arsip ada');
  assert.strictEqual(berkas.parent.name, '2027'); // folder Arsip/2027, bukan 2028
  assert.strictEqual(berkas.parent.parent.name, 'Arsip');
  const r = ok(api('hsRiwayat', { bulan: '2027-12' }, T.admin));
  assert.ok(r.tamu.some((t) => t.tamu === 'Chen'));
  const lap = ok(api('laporan', { bulan: '2027-12' }, T.admin));
  assert.strictEqual(lap.tahun.length, 12); assert.strictEqual(lap.tahun[11].bulan, '2027-12');
  assert.ok(ok(api('lihatFoto', { id: x.foto }, T.admin)).isi.length > 100);
  // Laporan tahun baru dimulai dari Januari 2028
  assert.strictEqual(ok(api('laporan', {}, T.admin)).tahun[0].bulan, '2028-01');
});

console.log(n + ' pengujian arsip lintas versi dan tahun lulus');
