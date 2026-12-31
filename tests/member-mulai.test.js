'use strict';
// Member yang paketnya mulai nanti (laporan pengguna: daftar 1 Jan 2027, paket 28 Jan - 3 Feb, tampil "34 hari lagi").
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-01-01T10:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const r0 = ok(api('buatAkun', { username: 'staf.gym', nama: 'Dewi', role: 'staffgym', lokasi: 'gym' }, sa)), KG = kunci('abc123', 'staf.gym');
ok(api('aktivasi', { username: 'staf.gym', kode: r0.kode, kunci: KG, kuat: false }));
let g = ok(api('masuk', { username: 'staf.gym', kunci: KG })).token;
const masuk = () => { g = ok(api('masuk', { username: 'staf.gym', kunci: KG })).token; };
const lihat = (nama) => ok(api('gymMember', {}, g)).member.find((x) => x.nama === nama);
let idAna, idKunj;

cek('daftar 1 Jan, paket 1 minggu mulai 28 Jan: BELUM MULAI, sisa 7 hari (bukan 34), tidak dihitung aktif', () => {
  const r = ok(api('gymSimpan', { nama: 'Ana Januari', kategori: 'local', paket: '1w', mulai: '2027-01-28', metode: 'tunai' }, g));
  idKunj = r.id; assert.strictEqual(r.sampai, '2027-02-03');
  const x = lihat('Ana Januari'); idAna = x.id;
  assert.deepStrictEqual([x.belumMulai, x.aktif, x.sisa, x.mulai, x.sampai], [true, false, 7, '2027-01-28', '2027-02-03']);
  // Scan kartu (cari nomor) sama
  const c = ok(api('gymCariMember', { q: x.nomor }, g)).member.find((y) => y.id === idAna); assert.ok(c.belumMulai && c.sisa === 7);
  // Beranda: tidak dihitung member aktif
  const B = ok(api('beranda', {}, sa)); assert.strictEqual(B.hariIni.gym.member.aktif, 0);
});
cek('perpanjang saat belum mulai: menyambung setelah 3 Feb, tanggal mulai tetap 28 Jan', () => {
  ok(api('gymSimpan', { memberId: idAna, kategori: 'local', paket: '1w', mulai: '2027-02-04', metode: 'tunai' }, g));
  const x = lihat('Ana Januari'); assert.deepStrictEqual([x.belumMulai, x.mulai, x.sampai, x.sisa], [true, '2027-01-28', '2027-02-10', 14]);
});
cek('28 Jan: aktif, sisa dihitung dari hari ini; 11 Feb: habis', () => {
  setJam('2027-01-28T09:00:00+08:00'); masuk();
  let x = lihat('Ana Januari'); assert.deepStrictEqual([x.belumMulai, x.aktif, x.sisa], [false, true, 14]);
  setJam('2027-02-11T09:00:00+08:00'); masuk();
  x = lihat('Ana Januari'); assert.deepStrictEqual([x.belumMulai, x.aktif, x.sisa], [false, false, 0]);
});
cek('member habis lalu memperpanjang dengan mulai nanti: belum mulai lagi; member aktif yang menyambung tetap aktif', () => {
  ok(api('gymSimpan', { memberId: idAna, kategori: 'local', paket: '1w', mulai: '2027-02-20', metode: 'tunai' }, g));
  let x = lihat('Ana Januari'); assert.deepStrictEqual([x.belumMulai, x.mulai, x.sisa], [true, '2027-02-20', 7]);
  const r = ok(api('gymSimpan', { nama: 'Budi Aktif', kategori: 'local', paket: '1w', mulai: '2027-02-11', metode: 'tunai' }, g));
  ok(api('gymSimpan', { memberId: lihat('Budi Aktif').id, kategori: 'local', paket: '1w', mulai: '2027-02-18', metode: 'tunai' }, g));
  x = lihat('Budi Aktif'); assert.deepStrictEqual([x.aktif, x.belumMulai, x.sisa], [true, false, 14]); assert.ok(r.id);
});
cek('hapus paket yang belum mulai: masa aktif kembali seperti sebelumnya', () => {
  const k = tabel('Gym_Kunjungan').find((y) => y.memberId === idAna && y.mulai === '2027-02-20');
  ok(api('gymHapus', { id: k.id }, g));
  const x = lihat('Ana Januari'); assert.deepStrictEqual([x.belumMulai, x.aktif, x.sampai], [false, false, '2027-02-10']);
});
cek('setup mengisi tanggal mulai member yang terdaftar sebelum versi ini (paket mulai nanti)', () => {
  const r = ok(api('gymSimpan', { nama: 'Citra Lama', kategori: 'local', paket: '1w', mulai: '2027-03-01', metode: 'tunai' }, g));
  const mb = tabel('Gym_Member').find((y) => y.nama === 'Citra Lama'); mb.mulai = ''; ctx.ubahBaris_('Gym_Member', mb); // seperti data dari versi lama
  assert.strictEqual(lihat('Citra Lama').belumMulai, false);
  ctx.setup();
  masuk(); const x = lihat('Citra Lama'); assert.deepStrictEqual([x.belumMulai, x.mulai, x.sisa], [true, '2027-03-01', 7]); assert.ok(r.id);
  assert.ok(tabel('Log').some((l) => l.aksi === 'MIGRASI' && /tanggal mulai masa aktif/.test(l.rincian)));
});
console.log(n + ' pengujian member mulai nanti lulus');
