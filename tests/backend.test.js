'use strict';
const assert = require('assert');
const { muat } = require('./muat');
const T0 = Date.parse('2026-12-26T09:00:00+08:00');
const m = muat(new Date(T0).toISOString()), { ctx, gas, api, kunci, totp, kirim } = m;
let jam = T0, n = 0;
const maju = (menit) => { jam += menit * 60000; gas.setSekarang(new Date(jam).toISOString()); };
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak'); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); };
const tabel = (t) => ctx.bacaTabel_(t);

ctx.setup();
const bos = m.aktivasiLog(), K = kunci('rahasiaBesar77', bos.user), SALAH = 'ab'.repeat(32);
let tokBos, rahasia;
const konfirm = (t, k) => ok(api('konfirmasi', { kunci: k }, t));

cek('TOTP cocok dengan contoh resmi RFC 6238', () => {
  const hex = Buffer.from('12345678901234567890').toString('hex');
  [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']].forEach(([t, k]) => assert.strictEqual(ctx.kodeTotp_(hex, Math.floor(t / 30)), k));
});
cek('setup aman diulang; tidak ada password bawaan', () => {
  ctx.setup();
  assert.strictEqual(tabel('Users').length, 1); assert.strictEqual(gas.triggers.length, 6); // arsip, backup, email laporan, pengingat tutup kasir, pengingat check-out, pengingat closing
  assert.strictEqual(tabel('Users')[0].hash, '');
  tolak(api('masuk', { username: bos.user, kunci: K }));
});
cek('aktivasi: kode salah ditolak, benar sekali pakai', () => {
  tolak(api('aktivasi', { username: bos.user, kode: 'AAAA-BBBB-CCCC', kunci: K }));
  ok(api('aktivasi', { username: bos.user, kode: bos.kode.toLowerCase(), kunci: K }));
  tolak(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: SALAH }));
});
cek('superadmin tanpa 2 langkah hanya bisa memasangnya', () => {
  const r = ok(api('masuk', { username: bos.user, kunci: K, perangkat: 'Chrome, <b>Android</b>' }));
  tokBos = r.token; assert.ok(r.user.wajib2fa);
  tolak(api('daftarAkun', {}, tokBos), 'WAJIB_2FA');
  tolak(api('mulai2fa', {}, tokBos), 'KONFIRMASI');
  konfirm(tokBos, K);
  rahasia = ok(api('mulai2fa', {}, tokBos)).rahasia;
  assert.ok(!JSON.stringify(gas.files, (k, v) => (k === 'ss' && v ? v.sheets.map((s) => s.data) : k === 'parent' ? null : v)).includes(rahasia));
  tolak(api('aktifkan2fa', { kode: '000000' }, tokBos));
  assert.strictEqual(ok(api('aktifkan2fa', { kode: totp(rahasia) }, tokBos)).user.wajib2fa, false);
  ok(api('daftarAkun', {}, tokBos));
});
cek('masuk dengan 2 langkah; kode tidak bisa dipakai ulang', () => {
  assert.deepStrictEqual(ok(api('masuk', { username: bos.user, kunci: K })), { perlu2fa: true });
  tolak(api('masuk', { username: bos.user, kunci: K, kode: totp(rahasia) }), 'KODE');
  maju(1);
  const k = totp(rahasia); tokBos = ok(api('masuk', { username: bos.user, kunci: K, kode: k })).token;
  tolak(api('masuk', { username: bos.user, kunci: K, kode: k }), 'KODE');
});

const akun = {};
cek('buat akun semua role; perlu password lagi; kode tidak tersimpan di cache', () => {
  tolak(api('buatAkun', { lokasi: 'toko', username: 'staf.toko', nama: 'Ani', role: 'stafftoko' }, tokBos), 'KONFIRMASI');
  konfirm(tokBos, K);
  ['admin', 'staffgym', 'stafftoko', 'staffhomestay'].forEach((role) => {
    const username = 'uji.' + role, r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username, nama: 'Uji ' + role, role }, tokBos));
    assert.ok(!JSON.stringify(gas.cacheData).includes(r.kode));
    const k = kunci('sandiUji' + role + '9', username);
    ok(api('aktivasi', { username, kode: r.kode, kunci: k }));
    akun[role] = { username, k, token: ok(api('masuk', { username, kunci: k })).token, id: tabel('Users').find((u) => u.username === username).id };
  });
  tolak(api('buatAkun', { lokasi: 'toko', username: 'uji.admin', nama: 'Dobel', role: 'admin' }, tokBos));
  ['x', 'Aa bb', '1abcd', "a'or'1"].forEach((u) => tolak(api('buatAkun', { lokasi: 'toko', username: u, nama: 'Tes', role: 'admin' }, tokBos)));
  ['bos', '__proto__', 'constructor', ''].forEach((r) => tolak(api('buatAkun', { lokasi: 'toko', username: 'baru.tes', nama: 'Tes', role: r }, tokBos)));
});
cek('setiap aksi ditolak untuk role yang tidak terdaftar dan tanpa login', () => {
  const rute = ctx.rute_();
  const khusus = Object.keys(rute).filter((a) => Array.isArray(rute[a].role));
  assert.ok(khusus.length >= 20);
  let n = 0;
  khusus.forEach((a) => {
    Object.entries(akun).forEach(([role, x]) => { if (!rute[a].role.includes(role)) { n++; tolak(api(a, { id: akun.admin.id }, x.token), 'AKSES'); } });
    tolak(api(a, {}), 'SESI');
  });
  assert.ok(n >= 50);
  ['daftarAkun', 'buatAkun', 'resetAkun', 'cekKeamanan', 'arsipkan'].forEach((a) => assert.strictEqual(JSON.stringify(rute[a].role), '["superadmin"]'));
  Object.keys(rute).filter((a) => rute[a].role).forEach((a) => tolak(api(a, {}, 'f'.repeat(64)), 'SESI'));
  assert.deepStrictEqual(Object.keys(rute).filter((a) => !rute[a].role), ['masuk', 'aktivasi']);
});
cek('ganti nama sendiri: semua role, username tetap, tercatat', () => {
  const r = ok(api('ubahNama', { nama: 'Pak Gym' }, akun.staffgym.token)); assert.strictEqual(r.user.nama, 'Pak Gym');
  assert.strictEqual(ok(api('profil', {}, akun.staffgym.token)).user.nama, 'Pak Gym');
  assert.strictEqual(tabel('Users').find((u) => u.id === akun.staffgym.id).username, 'uji.staffgym');
  tolak(api('ubahNama', { nama: '<b>x</b>' }, akun.staffgym.token)); tolak(api('ubahNama', { nama: 'x' }, akun.staffgym.token));
  ok(api('ubahNama', { nama: 'Pemilik Tri Putri' }, tokBos));
  assert.ok(tabel('Log').some((l) => l.aksi === 'GANTI_NAMA' && l.rincian === 'Superadmin > Pemilik Tri Putri'));
});
cek('unit sesuai role', () => {
  assert.strictEqual(JSON.stringify(ok(api('profil', {}, akun.staffgym.token)).user.unit), '["gym"]'); // homestay gym lewat akses tambahan Staff Homestay
  assert.strictEqual(ok(api('profil', {}, akun.admin.token)).user.unit.length, 3);
});
cek('permintaan rusak ditolak tanpa membocorkan rincian', () => {
  ['', '[]', 'null', '{', '{"aksi":{}}'].forEach((x) => tolak(kirim(x)));
  ['constructor', '__proto__', 'toString', 'setup', 'hasOwnProperty'].forEach((a) => tolak(api(a, {}, tokBos), '', /tidak dikenal/));
  tolak(kirim('x'.repeat(500000)), undefined, /besar/);
  tolak(kirim({ aksi: 'profil', token: tokBos, data: { isi: 'x'.repeat(30000) } }), undefined, /besar/);
  tolak(kirim({ aksi: 'keluar', token: tokBos, data: {} }));
  const asli = gas.props.DB_ID; gas.props.DB_ID = 'rusak'; 
  vmKosongkan(); const r = api('daftarAkun', {}, tokBos); gas.props.DB_ID = asli;
  tolak(r, 'SERVER'); assert.ok(!/rusak|Spreadsheet/.test(r.error));
});
cek('tidak ada dua fungsi bernama sama di kode gabungan (fungsi yang belakangan diam-diam menimpa yang pertama)', () => {
  const kode = require('fs').readFileSync(require('path').join(__dirname, '..', 'apps-script-gabungan', 'Code.gs'), 'utf8');
  const nama = (kode.match(/^function [A-Za-z0-9_$]+/gm) || []).map((x) => x.slice(9)), ganda = nama.filter((x, i) => nama.indexOf(x) !== i);
  assert.strictEqual(ganda.join(', '), '');
});
function vmKosongkan() { require('vm').runInContext('_ssCache = {}', ctx); }
cek('formula tidak pernah masuk ke Sheets', () => {
  ctx.tambahBaris_('Pengaturan', [{ kunci: '=IMPORTXML("http://x")', nilai: "+62812" }]);
  assert.strictEqual(gas.opsi.rumus, undefined);
  const r = tabel('Pengaturan').find((x) => x.nilai === '+62812'); assert.strictEqual(r.kunci, '=IMPORTXML("http://x")');
  tolak(api('ubahAkun', { id: akun.admin.id, nama: '=1+1', role: 'admin', aktif: true }, tokBos));
});
cek('password dan token asli tidak tersimpan', () => {
  const semua = JSON.stringify([gas.props, tabel('Users'), tabel('Log')]);
  [K, tokBos, akun.admin.k, akun.admin.token, bos.kode].forEach((x) => assert.ok(!semua.includes(x)));
});
cek('5 kali salah: terkunci 15 menit, password benar pun ditolak', () => {
  const a = akun.staffgym;
  for (let i = 0; i < 5; i++) tolak(api('masuk', { username: a.username, kunci: SALAH }));
  tolak(api('masuk', { username: a.username, kunci: a.k }), 'TERKUNCI');
  tolak(api('konfirmasi', { kunci: a.k }, a.token), 'TERKUNCI');
  maju(16);
  ok(api('masuk', { username: a.username, kunci: a.k }));
  assert.strictEqual(gas.props['gagal_' + a.username], undefined);
});
cek('percobaan username acak tidak memenuhi database', () => {
  const sblm = tabel('Log').length, p = Object.keys(gas.props).length;
  for (let i = 0; i < 20; i++) tolak(api('masuk', { username: 'acak' + i, kunci: SALAH }), '', /Username atau password salah/);
  assert.strictEqual(tabel('Log').length, sblm); assert.strictEqual(Object.keys(gas.props).length, p);
});
cek('permintaan dobel hanya diproses sekali', () => {
  konfirm(tokBos, K);
  const id = 'samasamasama1', d = { id: akun.stafftoko.id, nama: 'Ani Toko', role: 'stafftoko', aktif: true };
  const sblm = tabel('Log').length;
  ok(api('ubahAkun', d, tokBos, id)); ok(api('ubahAkun', d, tokBos, id));
  assert.strictEqual(tabel('Log').length, sblm + 1);
});
cek('ubah role atau nonaktif: sesi langsung mati', () => {
  tolak(api('profil', {}, akun.stafftoko.token), 'SESI');
  ok(api('ubahAkun', { id: akun.admin.id, nama: 'Uji', role: 'admin', aktif: false }, tokBos));
  tolak(api('profil', {}, akun.admin.token), 'SESI');
  tolak(api('masuk', { username: akun.admin.username, kunci: akun.admin.k }), '', /salah/);
  const saya = tabel('Users').find((u) => u.username === bos.user).id;
  tolak(api('ubahAkun', { id: saya, nama: 'X Y', role: 'stafftoko', aktif: false }, tokBos)); tolak(api('resetAkun', { id: saya }, tokBos));
});
cek('reset akun: password lama mati', () => {
  const a = akun.staffhomestay, r = ok(api('resetAkun', { id: a.id }, tokBos));
  tolak(api('profil', {}, a.token), 'SESI'); tolak(api('masuk', { username: a.username, kunci: a.k }));
  maju(49 * 60); tolak(api('aktivasi', { username: a.username, kode: r.kode, kunci: a.k }), '', /kedaluwarsa/);
});
cek('sesi habis karena diam', () => { tolak(api('profil', {}, tokBos), 'SESI'); });
const masukBos = () => { maju(1); tokBos = ok(api('masuk', { username: bos.user, kunci: K, kode: totp(rahasia) })).token; konfirm(tokBos, K); };
cek('sesi superadmin: tetap masuk setelah 7 jam tidak dipakai, keluar setelah lebih dari 8 jam', () => {
  masukBos(); maju(7 * 60); ok(api('profil', {}, tokBos));
  maju(8 * 60 + 5); tolak(api('profil', {}, tokBos), 'SESI');
  masukBos();
});
cek('maksimal 3 perangkat; ganti password mengeluarkan yang lain', () => {
  const a = akun.staffgym, t = [];
  for (let i = 0; i < 4; i++) { maju(1); t.push(ok(api('masuk', { username: a.username, kunci: a.k })).token); }
  tolak(api('profil', {}, t[0]), 'SESI'); ok(api('profil', {}, t[1]));
  const baru = kunci('sandiBaru2027', a.username);
  tolak(api('gantiPassword', { kunci: SALAH, kunciBaru: baru }, t[3]));
  ok(api('gantiPassword', { kunci: a.k, kunciBaru: baru }, t[3]));
  ok(api('profil', {}, t[3])); tolak(api('profil', {}, t[2]), 'SESI');
  tolak(api('masuk', { username: a.username, kunci: a.k }));
});
cek('batas permintaan per menit', () => {
  masukBos(); let kena = false;
  for (let i = 0; i < 130; i++) kena = kena || api('profil', {}, tokBos).kode === 'LAJU';
  assert.ok(kena); maju(1); ok(api('profil', {}, tokBos));
});
cek('arsip bulanan, dibuka lagi, dan aman bila terputus di tengah', () => {
  const sblm = tabel('Log'); jam = Date.parse('2027-01-05T02:00:00+08:00'); gas.setSekarang(new Date(jam).toISOString());
  const asli = ctx.hapusBaris_; ctx.hapusBaris_ = () => { throw new Error('putus'); };
  assert.throws(() => ctx.arsipOtomatis(), /putus/); ctx.hapusBaris_ = asli;
  assert.strictEqual(tabel('Log').length, sblm.length);
  assert.strictEqual(ctx.arsipOtomatis()[0].jumlah, sblm.length);
  assert.strictEqual(tabel('Log').length, 1); assert.strictEqual(ctx.periksaLog_(), '');
  assert.strictEqual(ctx.arsipOtomatis().length, 0);
  masukBos();
  const r = ok(api('lihatLog', { bulan: '2026-12' }, tokBos)); assert.ok(r.arsip); assert.strictEqual(r.total, sblm.length);
  tolak(api('arsipkan', {}, tokBos), '', /Belum ada/);
});
cek('arsip yang berbeda isi: data utama tidak dihapus', () => {
  const m2 = muat('2026-12-26T01:00:00Z'); m2.ctx.setup();
  const a = m2.ctx.tambahBaris_; m2.gas.setSekarang('2027-01-05T01:00:00Z');
  m2.ctx.tambahBaris_ = (t, o, ss) => a(t, ss && t === 'Log' ? o.map((x) => Object.assign({}, x, { rincian: 'beda' })) : o, ss);
  assert.throws(() => m2.ctx.arsipOtomatis(), /tidak dihapus/); assert.strictEqual(m2.ctx.bacaTabel_('Log').length, 1);
});
cek('backup menyimpan 8 terakhir + backup pertama tiap bulan', () => {
  for (let i = 0; i < 10; i++) { maju(2); ctx.backupMingguan(); }
  const semua = Object.values(gas.files).filter((f) => /^Backup_/.test(f.name)).map((f) => f.name).sort().reverse();
  const harap = new Set(semua.slice(0, 8)); const bulan = {};
  semua.slice().reverse().forEach((n) => { if (!bulan[n.slice(7, 14)]) { bulan[n.slice(7, 14)] = true; harap.add(n); } });
  const tersisa = Object.values(gas.files).filter((f) => /^Backup_/.test(f.name) && !f.trashed).map((f) => f.name).sort().reverse();
  assert.deepStrictEqual(tersisa, [...harap].sort().reverse());
  assert.ok(tersisa.length >= 8 && tersisa.length < semua.length);
});
cek('cek keamanan menemukan log diubah, baris dihapus, arsip diubah, dan Drive dibagikan', () => {
  masukBos();
  // Pemicu otomatis dianggap berjalan normal (di tes tidak ada pemicu jam-an sungguhan)
  const lihat = () => { maju(1); ctx.PEMICU.forEach((p) => ctx.catatJalan_(p[0], true)); return Object.fromEntries(ok(api('cekKeamanan', {}, tokBos)).hasil.map((x) => [x.judul, x])); };
  let h = lihat(); assert.deepStrictEqual(Object.values(h).filter((x) => !x.ok), []);
  const db = gas.files[gas.props.DB_ID], sh = db.ss.getSheetByName('Log'), simpan = JSON.stringify(sh.data);
  sh.data[2][5] = 'dipalsukan'; assert.ok(!lihat()['Log aktivitas utuh'].ok); sh.data = JSON.parse(simpan);
  sh.data.splice(3, 1); assert.ok(!lihat()['Log aktivitas utuh'].ok); sh.data = JSON.parse(simpan);
  sh.data.pop(); assert.ok(!lihat()['Log aktivitas utuh'].ok); sh.data = JSON.parse(simpan);
  db.akses = 'ANYONE_WITH_LINK'; assert.ok(!lihat()['Database tidak dibagikan'].ok); db.akses = null;
  gas.files[tabel('Arsip_Index')[0].fileId].ss.getSheetByName('Log').data[1][5] = 'x'; assert.ok(!lihat()['Isi arsip tidak diubah'].ok);
});
cek('pulihkan superadmin: 2 langkah dilepas, sesi mati, kode baru berlaku', () => {
  ctx.pulihkanSuperadmin(); tolak(api('profil', {}, tokBos), 'SESI');
  const b = m.aktivasiLog(); ok(api('aktivasi', { username: b.user, kode: b.kode, kunci: SALAH }));
  assert.ok(ok(api('masuk', { username: b.user, kunci: SALAH })).user.wajib2fa);
});
console.log('\n' + n + ' pengujian lulus');
