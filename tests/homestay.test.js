'use strict';
const assert = require('assert'), crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-08-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak'); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token;
ok(api('konfirmasi', { kunci: KB }, sa));
const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
const A = {};
const buatAkun = () => ['admin', 'staffhomestay', 'staffhomestay2', 'staffgym'].forEach((nama) => {
  const role = nama.replace(/2$/, ''), username = 'uji.' + nama, k = kunci('sandiUji' + nama + '9', username);
  if (!A[nama]) { const r = ok(api('buatAkun', { username, nama: 'Uji ' + nama, role }, sa)); ok(api('aktivasi', { username, kode: r.kode, kunci: k })); }
  A[nama] = { k, t: ok(api('masuk', { username, kunci: k })).token };
});
buatAkun();
const hs = () => A.staffhomestay.t, hs2 = () => A.staffhomestay2.t, adm = () => A.admin.t;
const K = {};

cek('akses: staff gym tidak bisa membuka homestay; staff homestay tidak bisa pengaturan', () => {
  ['hsPapan', 'hsSimpan', 'hsDetail', 'hsBayar'].forEach((a) => tolak(api(a, {}, A.staffgym.t), 'AKSES'));
  ['hsRiwayat', 'hsAtur', 'hsSimpanAtur', 'hsFoto'].forEach((a) => tolak(api(a, {}, hs()), 'AKSES'));
});
cek('admin membuat kamar; nama dobel ditolak', () => {
  tolak(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000 }, { nama: '101', harga: 1 }] }, adm()), '', /dobel/);
  ok(api('hsSimpanAtur', { kamar: [1, 2, 3].map((i) => ({ nama: '10' + i, tipe: i === 3 ? 'Family' : 'Standar', harga: i === 3 ? 400000 : 250000 })),
    tarif: { motor: 75000, laundry: 15000 } }, adm()));
  ok(api('hsPapan', {}, hs())).kamar.forEach((k) => { K[k.nama] = k.id; });
  assert.strictEqual(Object.keys(K).length, 3);
});
const R = {};
cek('pesan kamar: tanggal bentrok ditolak dan kamar kosong ditawarkan', () => {
  R.a = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Anna', hp: '+49 151', asal: 'Jerman', orang: 2, checkin: '2027-08-10', checkout: '2027-08-13', langsungMasuk: true }, hs()));
  const r = tolak(api('hsSimpan', { kamar: K['101'], tamu: 'Budi', checkin: '2027-08-12', checkout: '2027-08-14' }, hs()), 'BENTROK', /Anna/);
  assert.deepStrictEqual(r.data.kosong.map((k) => k.nama).sort(), ['102', '103']);
  R.b = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Budi', checkin: '2027-08-13', checkout: '2027-08-15' }, hs())); // tanggal keluar = tanggal masuk berikutnya: boleh
  tolak(api('hsSimpan', { kamar: K['102'], tamu: 'X', checkin: '2027-08-14', checkout: '2027-08-14' }, hs()), '', /setelah check-in/);
  tolak(api('hsSimpan', { kamar: K['102'], tamu: 'X', checkin: '2027-08-01', checkout: '2027-08-03' }, hs()), '', /kemarin/);
  tolak(api('hsSimpan', { kamar: K['102'], tamu: 'X', checkin: '2027-08-20', checkout: '2027-08-22', langsungMasuk: true }, hs()), '', /belum tiba/);
  const p = ok(api('hsPapan', {}, hs())); assert.strictEqual(p.reservasi.find((x) => x.tamu === 'Anna').status, 'menginap');
});
cek('harga: tamu langsung ikut harga kamar; OTA boleh beda; admin bebas', () => {
  tolak(api('hsSimpan', { kamar: K['103'], tamu: 'C', checkin: '2027-08-10', checkout: '2027-08-11', harga: 100000 }, hs()), '', /minta admin/);
  R.ota = ok(api('hsSimpan', { kamar: K['103'], tamu: 'Chen', sumber: 'Booking.com', checkin: '2027-08-10', checkout: '2027-08-12', harga: 350000 }, hs()));
  assert.strictEqual(tabel('Hs_Reservasi').find((r) => r.id === R.ota.id).harga, '350000');
  tolak(api('hsSimpan', { kamar: K['103'], tamu: 'C', sumber: 'Lainnya', checkin: '2027-08-12', checkout: '2027-08-13', harga: 'abc' }, hs()));
});
cek('extend: kamar sama kalau kosong; kalau bentrok tawarkan kamar lain lalu pindah', () => {
  const e = tolak(api('hsExtend', { id: R.a.id, malam: 2 }, hs()), 'BENTROK', /Budi/);
  assert.ok(e.data.kosong.some((k) => k.nama === '102')); assert.strictEqual(e.data.dari, '2027-08-13');
  const x = ok(api('hsExtend', { id: R.a.id, malam: 2, pindahKe: K['102'] }, hs())); assert.strictEqual(x.pindah, '102');
  const seg = tabel('Hs_Reservasi').filter((r) => r.grup === R.a.grup); assert.strictEqual(seg.length, 2);
  assert.strictEqual(seg[1].checkin, '2027-08-13'); assert.strictEqual(seg[1].checkout, '2027-08-15'); assert.strictEqual(seg[1].harga, '250000');
  tolak(api('hsExtend', { id: R.a.id, malam: 1 }, hs()), '', /lanjutan/);
  ok(api('hsExtend', { id: seg[1].id, malam: 1 }, hs())); // dari reservasi terakhir, kamar 102 kosong
  const d = ok(api('hsDetail', { grup: R.a.grup }, hs())); assert.strictEqual(d.kamar, 3 * 250000 + 3 * 250000); assert.strictEqual(d.reservasi.length, 2);
});
cek('tambahan dan pembayaran; tagihan satu untuk semua kamar tamu', () => {
  ok(api('hsTambahan', { grup: R.a.grup, jenis: 'motor', jumlah: 2, harga: 75000 }, hs()));
  ok(api('hsTambahan', { grup: R.a.grup, jenis: 'laundry', jumlah: 3, harga: 15000, keterangan: 'kg' }, hs()));
  tolak(api('hsTambahan', { grup: R.a.grup, jenis: 'lain', jumlah: 1, harga: 1000 }, hs()), '', /Keterangan/);
  ok(api('hsBayar', { grup: R.a.grup, jumlah: 1000000, metode: 'tf' }, hs()));
  const d = ok(api('hsDetail', { grup: R.a.grup }, hs()));
  assert.strictEqual(d.tagihan, 1500000 + 150000 + 45000); assert.strictEqual(d.sisa, 1695000 - 1000000);
  tolak(api('hsHapusItem', { jenis: 'bayar', id: d.bayar[0].id }, hs2()), 'AKSES');
});
cek('check-in hanya kalau tanggalnya tiba; batal oleh staff hanya sebelum menginap', () => {
  tolak(api('hsCheckin', { id: R.b.id }, hs()), '', /belum tiba/);
  tolak(api('hsCheckin', { id: R.a.id }, hs()), '', /dipesan/);
  tolak(api('hsBatal', { id: R.a.id, alasan: 'x' }, hs()), 'AKSES');
  tolak(api('hsBatal', { id: R.ota.id }, hs()), '', /Alasan/);
  ok(api('hsBatal', { id: R.ota.id, alasan: 'Tamu tidak datang' }, hs()));
  ok(api('hsSimpan', { kamar: K['103'], tamu: 'Dewi', checkin: '2027-08-10', checkout: '2027-08-12' }, hs())); // kamar bebas lagi setelah batal
});
cek('check-out lebih awal mengurangi malam; grup belum lunas tidak diarsip', () => {
  setJam('2027-08-12T10:00:00+08:00'); buatAkun();
  ok(api('hsCheckout', { id: R.a.id }, hs()));
  let seg = tabel('Hs_Reservasi').filter((r) => r.grup === R.a.grup);
  assert.strictEqual(seg[0].checkout, '2027-08-12'); assert.strictEqual(seg[0].status, 'selesai'); assert.strictEqual(seg[0].arsip, '');
  ok(api('hsBatal', { id: seg[1].id, alasan: 'Pulang lebih awal' }, hs())); // reservasi lanjutan dibatalkan
  const d = ok(api('hsDetail', { grup: R.a.grup }, hs())); assert.strictEqual(d.kamar, 2 * 250000); assert.strictEqual(d.sisa, 500000 + 195000 - 1000000);
  assert.ok(d.selesai); seg = tabel('Hs_Reservasi').filter((r) => r.grup === R.a.grup); assert.ok(seg.every((r) => r.arsip === '2027-08-12')); // lebih bayar: boleh diarsip
});
cek('foto kamar: admin saja, maksimal 5, hapus memindahkan file ke sampah', () => {
  const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(800)]).toString('base64');
  tolak(api('hsFoto', { kamar: K['101'], foto: jpg() }, hs()), 'AKSES');
  let f; for (let i = 0; i < 5; i++) f = ok(api('hsFoto', { kamar: K['101'], foto: jpg() }, adm())).foto;
  tolak(api('hsFoto', { kamar: K['101'], foto: jpg() }, adm()), '', /5 foto/);
  ok(api('lihatFoto', { id: f[0] }, hs())); tolak(api('lihatFoto', { id: f[0] }, A.staffgym.t), 'AKSES');
  const sisa = ok(api('hsFoto', { kamar: K['101'], hapus: f[0] }, adm())).foto; assert.strictEqual(sisa.length, 4);
  assert.ok(Object.values(gas.files).some((x) => /_kamar_/.test(x.name) && x.trashed));
});
cek('kamar yang masih dipakai tidak bisa dihapus atau dinonaktifkan', () => {
  const atur = ok(api('hsAtur', {}, adm()));
  tolak(api('hsSimpanAtur', { kamar: atur.kamar.filter((k) => k.nama !== '101') }, adm()), '', /masih punya tamu/);
  tolak(api('hsSimpanAtur', { kamar: atur.kamar.map((k) => Object.assign({}, k, { aktif: k.nama !== '103' })) }, adm()), '', /103/);
});
cek('riwayat bulanan: malam terjual, okupansi, uang masuk', () => {
  const r = ok(api('hsRiwayat', { bulan: '2027-08' }, adm()));
  assert.strictEqual(r.rekap.uangTf, 1000000); assert.strictEqual(r.rekap.motor, 150000);
  assert.strictEqual(r.rekap.malam, 2 + 2 + 2); // Anna 2, Budi 2, Dewi 2
  assert.strictEqual(r.rekap.okupansi, Math.round(6 / (3 * 31) * 1000) / 10);
  assert.ok(r.tamu.find((t) => t.tamu === 'Chen').batal);
});
cek('arsip: grup selesai pindah, tamu yang masih aktif tetap', () => {
  setJam('2027-09-05T02:00:00+08:00'); ctx.arsipOtomatis();
  const sisa = tabel('Hs_Reservasi').map((r) => r.tamu).sort();
  assert.strictEqual(JSON.stringify(sisa), '["Budi","Dewi"]'); // belum check-out
  assert.strictEqual(tabel('Hs_Bayar').length, 0); assert.strictEqual(tabel('Hs_Tambahan').length, 0);
  assert.strictEqual(ctx.bacaRekap_('2027-08', 'homestay').uangTf, 1000000);
  buatAkun(); const r = ok(api('hsRiwayat', { bulan: '2027-08' }, adm())); assert.ok(r.arsip); assert.ok(r.tamu.some((t) => t.tamu === 'Anna'));
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian homestay lulus');
