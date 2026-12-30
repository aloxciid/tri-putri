'use strict';
// Keluarkan satu perangkat (seperti "keluar dari perangkat" di WhatsApp): perangkat itu langsung keluar, perangkat lain tetap masuk.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-01-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const K = {};
['toko', 'gym'].forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', { username: u, nama: 'Uji ' + k, role: 'staff' + k }, sa)); K[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k] })); });
const masuk = (k, perangkat) => ok(api('masuk', { username: 'uji.' + k, kunci: K[k], perangkat })).token;

cek('daftar perangkat memberi penanda tiap perangkat (bukan token); perangkat ini ditandai', () => {
  const hp = masuk('toko', 'Chrome, Android'), pc = masuk('toko', 'Chrome, Windows'), tab = masuk('toko', 'Safari, iPad');
  const s = ok(api('akunSaya', {}, hp)).sesi;
  assert.strictEqual(s.length, 3);
  assert.deepStrictEqual([...s.map((x) => x.perangkat)].sort(), ['Chrome, Android', 'Chrome, Windows', 'Safari, iPad']);
  assert.ok(s.every((x) => /^[0-9a-f]{24}$/.test(x.id)), 'penanda');
  assert.ok(s.every((x) => x.id !== hp && x.id !== pc && x.id !== tab && !hp.includes(x.id)), 'penanda bukan token');
  assert.strictEqual(s.find((x) => x.ini).perangkat, 'Chrome, Android');
  // Keluarkan PC dari HP: PC langsung keluar, HP dan iPad tetap
  const idPc = s.find((x) => x.perangkat === 'Chrome, Windows').id;
  ok(api('keluarkanPerangkat', { id: idPc }, hp));
  tolak(api('tokoHariIni', {}, pc), 'SESI');
  ok(api('tokoHariIni', {}, hp)); ok(api('tokoHariIni', {}, tab));
  assert.deepStrictEqual([...ok(api('akunSaya', {}, hp)).sesi.map((x) => x.perangkat)].sort(), ['Chrome, Android', 'Safari, iPad']);
  // Sudah keluar / perangkat sendiri / penanda asal-asalan
  tolak(api('keluarkanPerangkat', { id: idPc }, hp), '', /sudah keluar/);
  tolak(api('keluarkanPerangkat', { id: ok(api('akunSaya', {}, hp)).sesi.find((x) => x.ini).id }, hp), '', /sedang Anda pakai/);
  tolak(api('keluarkanPerangkat', { id: 'abc' }, hp), '', /sudah keluar/);
  assert.ok(ctx.bacaTabel_('Log').some((l) => l.aksi === 'KELUARKAN_PERANGKAT' && /Chrome, Windows/.test(l.rincian)));
});

cek('akun lain tidak bisa mengeluarkan perangkat akun ini (penanda dari akun lain dianggap tidak ada)', () => {
  const tokoHp = masuk('toko', 'Chrome, Android'), gymHp = masuk('gym', 'Chrome, Android');
  const idToko = ok(api('akunSaya', {}, tokoHp)).sesi.find((x) => x.ini).id;
  tolak(api('keluarkanPerangkat', { id: idToko }, gymHp), '', /sudah keluar/);
  ok(api('tokoHariIni', {}, tokoHp));
  tolak(api('keluarkanPerangkat', { id: idToko }), 'SESI'); // tanpa masuk
});

console.log(n + ' pengujian keluarkan perangkat lulus');
