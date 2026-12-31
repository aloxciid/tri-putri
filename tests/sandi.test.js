'use strict';
// Aturan password: staff dan admin minimal 6 karakter (diperiksa aplikasi); superadmin tetap ketat. Server menolak password superadmin
// yang oleh aplikasi ditandai tidak kuat (kuat: false) saat aktivasi maupun ganti password.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-03-10T10:00:00+08:00')).toISOString()), { ctx, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 300)); if (pola) assert.match(r.error, pola); return r; };
ctx.setup();
const bos = m.aktivasiLog();

cek('aktivasi superadmin dengan password yang ditandai tidak kuat: ditolak, kode aktivasi tetap bisa dipakai', () => {
  tolak(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: kunci('admin123', bos.user), kuat: false }), /Password superadmin minimal 10 karakter/);
  ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: kunci('Melati7Gunung', bos.user), kuat: true }));
});
const KB = kunci('Melati7Gunung', bos.user);
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));

cek('staff dan admin: password 6 karakter yang "tidak kuat" diterima saat aktivasi dan ganti password', () => {
  [['ani.toko', { role: 'stafftoko', lokasi: 'toko' }], ['rina.adm', { role: 'admin' }]].forEach(([u, o]) => {
    const r = ok(api('buatAkun', Object.assign({ username: u, nama: u }, o), sa));
    ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('abc123', u), kuat: false }));
    const t = ok(api('masuk', { username: u, kunci: kunci('abc123', u) })).token;
    ok(api('gantiPassword', { kunci: kunci('abc123', u), kunciBaru: kunci('qwerty', u), kuat: false }, t));
    ok(api('masuk', { username: u, kunci: kunci('qwerty', u) }));
  });
});
cek('superadmin ganti password: yang tidak kuat ditolak, yang kuat diterima', () => {
  tolak(api('gantiPassword', { kunci: KB, kunciBaru: kunci('aaaaaa1', bos.user), kuat: false }, sa), /Password superadmin/);
  ok(api('gantiPassword', { kunci: KB, kunciBaru: kunci('Kerang8Pantai!', bos.user), kuat: true }, sa));
});
console.log(n + ' pengujian aturan password lulus');
