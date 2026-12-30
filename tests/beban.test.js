'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-05-20T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const r = ok(api('buatAkun', { lokasi: 'toko', username: 'uji.toko', nama: 'Ani', role: 'stafftoko' }, sa)); ok(api('aktivasi', { username: 'uji.toko', kode: r.kode, kunci: kunci('sandiUjiToko9', 'uji.toko') }));
const g = ok(api('buatAkun', { lokasi: 'toko', username: 'uji.gym', nama: 'Dewi', role: 'staffgym' }, sa)); ok(api('aktivasi', { username: 'uji.gym', kode: g.kode, kunci: kunci('sandiUjiGym9', 'uji.gym') }));
const staf = ok(api('masuk', { username: 'uji.toko', kunci: kunci('sandiUjiToko9', 'uji.toko') })).token;
const gym = ok(api('masuk', { username: 'uji.gym', kunci: kunci('sandiUjiGym9', 'uji.gym') })).token;

cek('ujiBeban 45.000 baris berjalan tanpa gagal dan tidak menyentuh database asli', () => {
  const logSebelum = ctx.bacaTabel_('Log').length, akhir = gas.props.LOG_AKHIR, propsSebelum = Object.keys(gas.props).length;
  const hasil = ctx.ujiBebanJumlah_(45000);
  hasil.forEach((h) => assert.ok(!/GAGAL/.test(h.ket), h.aksi + ': ' + h.ket));
  assert.ok(hasil.length >= 15);
  assert.strictEqual(ctx.bacaTabel_('Log').length, logSebelum); assert.strictEqual(gas.props.LOG_AKHIR, akhir);
  assert.strictEqual(Object.keys(gas.props).length, propsSebelum);
  assert.strictEqual(ctx.bacaTabel_('Toko_Transaksi').length, 0); assert.strictEqual(ctx.periksaLog_(), '');
  const uji = Object.values(gas.files).find((f) => /UJI BEBAN/.test(f.name)); assert.ok(uji && uji.trashed);
  assert.match(gas.logs[gas.logs.length - 1], /HASIL UJI BEBAN \(45000 baris\)/);
  console.log(gas.logs[gas.logs.length - 1].split('\n').slice(0, 6).join('\n'));
});

cek('dengan 45.000 baris, layar harian hanya membaca bagian bawah tabel', () => {
  // Isi database (tiruan) seperti sebulan sibuk: 30.000 catatan toko sudah ditutup + 40 terbuka, 13.000 kunjungan gym
  const hari = '2027-05-20', blok = [];
  for (let i = 0; i < 30000; i++) blok.push({ id: 'T' + i.toString(36) + 'x', tanggal: '2027-05-' + String(1 + Math.floor(i / 1600)).padStart(2, '0'), jenis: 'transfer', nominal: '10000', admin: '0', gratis: 'x', bank: 'BRI', metode: 'tunai', tutupId: 'Klama', oleh: 'x', olehNama: 'x', dibuat: '2027-05-01T10:00:00' });
  ctx.tambahBaris_('Toko_Transaksi', blok);
  // Catatan yang sudah ditutup berarti ada tutup kasir terakhirnya (seperti pemakaian nyata)
  ctx.setAtur_('toko.terakhir', { tanggal: '2027-05-19', sisa: 0, id: 'Tutup-uji', waktu: '2027-05-19T22:00:00' });
  for (let i = 0; i < 40; i++) ok(api('tokoSimpan', { jenis: 'transfer', nominal: 10000, bank: 'BRI', admin: 1000 }, staf));
  const kb = [];
  for (let i = 0; i < 13000; i++) kb.push({ id: 'K' + i.toString(36) + 'x', tanggal: '2027-05-' + String(1 + Math.floor(i / 700)).padStart(2, '0'), nama: 'Tamu', kategori: 'local', paket: '1x', harga: '15000', status: i === 5 ? 'belum' : 'lunas', metode: 'tunai', oleh: 'x', olehNama: 'x' });
  ctx.tambahBaris_('Gym_Kunjungan', kb);
  for (let i = 0; i < 20; i++) ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, gym));
  const sel = (fn) => { gas.opsi.dibaca = 0; fn(); return gas.opsi.dibaca; };
  const penuh = 30040 * 20;
  const toko = sel(() => assert.strictEqual(ok(api('tokoHariIni', {}, staf)).transaksi.length, 40));
  const id = ok(api('tokoHariIni', {}, staf)).transaksi[0].id;
  const ubah = sel(() => ok(api('tokoSimpan', { id, jenis: 'transfer', nominal: 20000, bank: 'BRI', admin: 1000 }, staf)));
  const gymSel = sel(() => { const h = ok(api('gymHariIni', {}, gym)); assert.strictEqual(h.kunjungan.length, 20); assert.strictEqual(h.belum.length, 1); });
  console.log('     sel dibaca: catatan toko ' + toko + ', ubah catatan ' + ubah + ', kasir gym ' + gymSel + ' (seluruh tabel toko = ' + penuh + ')');
  assert.ok(toko < penuh / 20, 'catatan toko membaca terlalu banyak: ' + toko);
  assert.ok(ubah < penuh / 10, 'ubah catatan membaca terlalu banyak: ' + ubah);
  assert.ok(gymSel < 13020 * 21 / 5, 'kasir gym membaca terlalu banyak: ' + gymSel);
  const h = ok(api('tokoHariIni', {}, staf)), s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  const tutup = sel(() => ok(api('tokoTutup', { tanggal: hari, penjualan: 1000000, laba: 100000, fisik: s, setor: 0, seharusnya: s }, sa)));
  console.log('     sel dibaca: tutup kasir ' + tutup);
  const lap = sel(() => ok(api('laporan', { bulan: '2027-05' }, sa))), mem = sel(() => ok(api('gymMember', {}, gym)));
  console.log('     sel dibaca: laporan bulan ini ' + lap + ', member ' + mem + ' (seluruh tabel gym = ' + 13020 * ctx.SKEMA.Gym_Kunjungan.length + ')');
  assert.ok(lap < 13020 * ctx.SKEMA.Gym_Kunjungan.length * 1.3, 'laporan membaca tabel gym lebih dari sekali: ' + lap); // grafik setahun tidak boleh membaca ulang per bulan
  assert.strictEqual(mem, 0);
  assert.ok(tutup < penuh / 10, 'tutup kasir membaca terlalu banyak: ' + tutup);
});
console.log('\n' + n + ' pengujian beban lulus');
