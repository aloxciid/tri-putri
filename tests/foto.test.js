'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const T = {};
['admin', 'stafftoko', 'staffgym'].forEach((role) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u), r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama: 'Uji ' + role, role }, sa));
  ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
const toko = () => T.stafftoko, gym = () => T.staffgym, adm = () => T.admin;

// Daftar foto ikut diarsip tiap bulan (kecuali foto kamar); foto yang diarsip tetap bisa dibuka.
const crypto = require('crypto');
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(900)]).toString('base64');
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());
let idBiaya, fotoBiaya, fotoKamar, fotoLama;

cek('nomor foto baru memuat bulannya; foto kamar dan nota tersimpan', () => {
  idBiaya = ok(api('biayaSimpan', { tanggal: '2027-06-08', unit: 'umum', kategori: 'Internet', jumlah: 350000, metode: 'tf', foto: jpg() }, adm())).id;
  fotoBiaya = tabel('Biaya').find((x) => x.id === idBiaya).foto; assert.match(fotoBiaya, /^F202706-[0-9a-f]{12}$/);
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }] }, adm()));
  const k = ok(api('hsAtur', {}, adm())).kamar[0];
  fotoKamar = ok(api('hsFoto', { kamar: k.id, foto: jpg() }, adm())).foto[0];
  // Foto bernomor lama (sebelum v2.12) tetap dikenali
  fotoLama = 'F' + 'a'.repeat(16); ctx.tambahBaris_('Foto', [Object.assign({}, tabel('Foto').find((x) => x.id === fotoBiaya), { id: fotoLama })]);
  ok(api('lihatFoto', { id: fotoBiaya }, adm())); ok(api('lihatFoto', { id: fotoLama }, adm()));
  tolak(api('lihatFoto', { id: 'F202706-zzzzzzzzzzzz' }, adm()), '', /tidak ditemukan/);
});
cek('arsip tanggal 5: foto nota pindah ke arsip, foto kamar dan foto lama tetap; semua masih bisa dibuka', () => {
  setJam('2027-07-05T02:00:00+08:00'); ctx.arsipOtomatis();
  const utama = tabel('Foto').map((x) => x.id);
  assert.ok(!utama.includes(fotoBiaya), 'foto nota pindah ke arsip'); assert.ok(utama.includes(fotoKamar)); assert.ok(utama.includes(fotoLama));
  const idx = tabel('Arsip_Index').find((x) => x.bulan === '2027-06'); assert.ok(idx);
  assert.ok(ctx.bacaTabel_('Foto', ctx.bukaSS_(idx.fileId)).some((x) => x.id === fotoBiaya));
  setJam('2027-07-05T09:00:00+08:00');
  const masukLagi = ok(api('masuk', { username: 'uji.admin', kunci: kunci('sandiUjiadmin9', 'uji.admin') })).token;
  const f = ok(api('lihatFoto', { id: fotoBiaya }, masukLagi)); assert.strictEqual(f.tipe, 'image/jpeg'); assert.ok(f.isi.length > 1000);
  const gymLagi = ok(api('masuk', { username: 'uji.staffgym', kunci: kunci('sandiUjistaffgym9', 'uji.staffgym') })).token;
  tolak(api('lihatFoto', { id: fotoBiaya }, gymLagi), 'AKSES'); // hak akses tetap diperiksa untuk foto di arsip
  ok(api('lihatFoto', { id: fotoKamar }, masukLagi));
});
cek('sidik arsip tetap cocok dan log utuh setelah foto ikut diarsip', () => {
  const hasil = ctx.aksiCekKeamanan_().hasil;
  assert.ok(hasil.find((x) => /arsip tidak diubah/.test(x.judul)).ok, JSON.stringify(hasil));
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian foto lulus');
