'use strict';
// Paket member lama (1/2/3 Week Pass) dihapus dari Pengaturan Gym: member aktif tidak berubah, catatan lama tidak berganti paket diam-diam.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-03-10T10:00:00+08:00')).toISOString()), { ctx, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 300)); if (pola) assert.match(r.error, pola); };
const tabel = (t) => ctx.bacaTabel_(t);
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const r = ok(api('buatAkun', { username: 'adm.gym', nama: 'Adm', role: 'admin', unit: ['gym'] }, sa)), K = kunci('SandiGym!9', 'adm.gym');
ok(api('aktivasi', { username: 'adm.gym', kode: r.kode, kunci: K }));
const t = ok(api('masuk', { username: 'adm.gym', kunci: K })).token;
const paket = ok(api('gymAtur', {}, t)).paket, minggu = paket.find((p) => p.jenis === 'hari' && p.n === 7);
const sisa = (hapus) => paket.filter((p) => !hapus.includes(p.id));
let kunj;

cek('member dengan 1 Week Pass; lalu paket minggu dihapus: member tetap aktif sampai tanggalnya', () => {
  kunj = ok(api('gymSimpan', { paket: minggu.id, kategori: 'local', nama: 'Budi Minggu', mulai: '2027-03-10', status: 'lunas', metode: 'tunai' }, t)).id;
  const mingguan = paket.filter((p) => p.jenis === 'hari' && p.n > 1).map((p) => p.id);
  assert.ok(mingguan.length >= 1);
  ok(api('gymSimpanAtur', { paket: sisa(mingguan) }, t));
  const baru = ok(api('gymAtur', {}, t)).paket;
  assert.ok(!baru.some((p) => mingguan.includes(p.id)), 'paket minggu hilang dari pilihan');
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_PENGATURAN' && /hapus paket 1 Week Pass/.test(l.rincian)));
  const mb = ok(api('gymMember', {}, t)).member.find((x) => x.nama === 'Budi Minggu');
  assert.ok(mb.aktif); assert.strictEqual(mb.sampai, '2027-03-16');
  assert.strictEqual(ok(api('gymRiwayat', { bulan: '2027-03' }, t)).hari[0].kunjungan[0].paketNama, '1 Week Pass');
});
cek('catatan lama dengan paket yang dihapus: tidak bisa diubah (pesan jelas), tetap bisa dihapus', () => {
  tolak(api('gymSimpan', { id: kunj, paket: minggu.id, kategori: 'local', memberId: tabel('Gym_Member')[0].id, mulai: '2027-03-10', status: 'lunas', metode: 'tunai' }, t), /sudah dihapus dari Pengaturan Gym/);
  ok(api('gymHapus', { id: kunj }, t));
});
cek('paket 1 hari dan paket member terakhir tidak bisa dihapus; paket yang dipakai paket bersama mitra juga tidak', () => {
  const kini = ok(api('gymAtur', {}, t)).paket, satu = kini.find((p) => p.jenis === 'hari' && p.n === 1), bulan = kini.filter((p) => p.jenis === 'bulan');
  tolak(api('gymSimpanAtur', { paket: kini.filter((p) => p !== satu) }, t), /paket 1 hari/);
  tolak(api('gymSimpanAtur', { paket: [satu] }, t), /minimal satu paket member/);
  ok(api('gymSimpanAtur', { paket: kini.concat([{ nama: '3 Month', jenis: 'bulan', n: 3, harga: { foreigner: 1, local: 1, kitas: 1 } }]) }, t));
  const kini2 = ok(api('gymAtur', {}, t)).paket;
  ok(api('gymSimpanAtur', { mitra: [{ nama: 'Sasana', paket: [{ nama: 'Gym + Tinju', paket: bulan[0].id, harga: 500000, bagian: 100000 }] }] }, t));
  tolak(api('gymSimpanAtur', { paket: kini2.filter((p) => p.id !== bulan[0].id) }, t), /dipakai paket bersama Sasana/);
  ok(api('gymSimpanAtur', { paket: kini2.filter((p) => p.nama !== '3 Month') }, t)); // paket yang tidak dipakai boleh dihapus
});
console.log(n + ' pengujian hapus paket gym lulus');
