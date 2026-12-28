'use strict';
// Batas jam check-out: pengaturan, biaya late check-out (opsional), dan pengingat setengah jam sesudahnya.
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
const masuk = () => [['admin', ''], ['stafftoko', ''], ['staffhomestay', 'gym']].forEach(([role, lokasi]) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  // Staff toko juga memegang homestay toko lewat akses tambahan Staff Homestay (lokasi toko)
  const x = role === 'stafftoko' ? { lokasi: 'toko', akses: ['staffhomestay'] } : { lokasi };
  if (!T[role]) { const r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + role, role }, x), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); }
  T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
masuk();
const adm = () => T.admin, toko = () => T.stafftoko, hsGym = () => T.staffhomestay;
let gA, gB;

cek('jam check-out diatur admin (awal 11:00), tampil di papan dan detail', () => {
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }] }, adm()));
  assert.strictEqual(ok(api('hsAtur', {}, adm())).jamCheckout, '11:00');
  tolak(api('hsSimpanAtur', { jamCheckout: '25:00' }, adm()), '', /tidak valid/);
  tolak(api('hsSimpanAtur', { jamCheckout: '12:00' }, toko()), 'AKSES');
  const p = ok(api('hsPapan', {}, toko())); assert.strictEqual(p.jamCheckout, '11:00'); assert.strictEqual(p.jam, '09:00');
  const kamar = p.kamar[0].id, kg = ok(api('hsPapan', {}, hsGym())).kamar[0].id;
  gA = ok(api('hsSimpan', { kamar, tamu: 'Anna', checkin: '2027-06-08', checkout: '2027-06-10', harga: 300000 }, adm())).grup;
  gB = ok(api('hsSimpan', { kamar: kg, tamu: 'Lukas', checkin: '2027-06-09', checkout: '2027-06-10' }, hsGym())).grup;
  ok(api('hsCheckin', { id: tabel('Hs_Reservasi').find((r) => r.grup === gA).id }, adm()));
  ok(api('hsCheckin', { id: tabel('Hs_Reservasi').find((r) => r.grup === gB).id }, hsGym()));
  assert.strictEqual(ok(api('hsDetail', { grup: gA }, toko())).jamCheckout, '11:00');
});
cek('pengingat: belum ada sebelum 11:30; sesudahnya staff homestay lokasi tamu diberi tahu, sekali sehari', () => {
  setJam('2027-06-10T11:20:00+08:00'); ctx.pengingatCheckout(); assert.strictEqual(tabel('Notif').filter((x) => /Belum check-out/.test(x.judul)).length, 0);
  setJam('2027-06-10T11:40:00+08:00'); ctx.pengingatCheckout(); ctx.pengingatCheckout(); masuk();
  const co = (t) => ok(api('notif', {}, t)).notif.filter((x) => /Belum check-out/.test(x.judul)); const nt = co(toko()); assert.strictEqual(nt.length, 1); assert.match(nt[0].judul, /Belum check-out lewat jam 11:00/); assert.match(nt[0].isi, /Anna \(kamar 101\)/);
  const ng = co(hsGym()); assert.strictEqual(ng.length, 1); assert.match(ng[0].isi, /Lukas \(kamar G1\)/);
  assert.strictEqual(co(adm()).length, 2);
});
cek('check-out lewat jam: biaya late check-out opsional masuk tagihan', () => {
  ok(api('hsCheckout', { id: tabel('Hs_Reservasi').find((r) => r.grup === gA).id, biayaTelat: 100000, ketTelat: 'keluar jam 15.00' }, toko()));
  const d = ok(api('hsDetail', { grup: gA }, toko()));
  assert.strictEqual(d.tagihan, 2 * 300000 + 100000); assert.strictEqual(d.tambahan[0].nama, 'Late check-out'); assert.strictEqual(d.tambahan[0].keterangan, 'keluar jam 15.00');
  assert.ok(tabel('Log').some((l) => /late check-out Rp100\.000/.test(l.rincian)));
  ok(api('hsCheckout', { id: tabel('Hs_Reservasi').find((r) => r.grup === gB).id }, hsGym())); // tanpa biaya
  assert.strictEqual(ok(api('hsDetail', { grup: gB }, hsGym())).tambahan.length, 0);
  ok(api('hsSimpanAtur', { jamCheckout: '12:00' }, adm())); assert.strictEqual(ok(api('hsPapan', {}, toko())).jamCheckout, '12:00');
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian check-out lulus');
