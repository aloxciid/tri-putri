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
  if (!A[nama]) { const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username, nama: 'Uji ' + nama, role }, sa)); ok(api('aktivasi', { username, kode: r.kode, kunci: k })); }
  A[nama] = { k, t: ok(api('masuk', { username, kunci: k })).token };
});
buatAkun();
const hs = () => A.staffhomestay.t, hs2 = () => A.staffhomestay2.t, adm = () => A.admin.t;
const K = {};

cek('akses: staff homestay tidak bisa pengaturan; staff gym tidak memegang homestay', () => {
  tolak(api('hsPapan', {}, A.staffgym.t), 'AKSES'); // Staff Gym tidak memegang homestay (kecuali diberi akses tambahan)
  ['hsRiwayat', 'hsAtur', 'hsSimpanAtur', 'hsFoto'].forEach((a) => tolak(api(a, {}, hs()), 'AKSES'));
});
cek('admin membuat kamar; nama dobel ditolak', () => {
  tolak(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 250000 }, { nama: '101', harga: 1 }] }, adm()), '', /dobel/);
  ok(api('hsSimpanAtur', { kamar: [1, 2, 3].map((i) => ({ nama: '10' + i, tipe: i === 3 ? 'Family' : 'Standar', harga: i === 3 ? 400000 : 250000 })),
    layanan: [{ nama: 'Motor 110cc', satuan: 'hari', harga: 80000 }, { nama: 'Motor 150cc', satuan: 'hari', harga: 150000 }, { nama: 'Mobil', satuan: 'hari', harga: 0 }, { nama: 'Laundry', satuan: 'kg', harga: 15000 }] }, adm()));
  tolak(api('hsSimpanAtur', { layanan: [{ nama: 'X', satuan: 'tahun', harga: 1 }] }, adm()), '', /Satuan/);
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
cek('harga: ikut harga kamar; harga khusus boleh untuk semua, alasan wajib dan tercatat', () => {
  tolak(api('hsSimpan', { kamar: K['103'], tamu: 'C', checkin: '2027-08-10', checkout: '2027-08-11', harga: 100000 }, hs()), '', /Alasan harga khusus/);
  tolak(api('hsSimpan', { kamar: K['103'], tamu: 'Chen', sumber: 'Booking.com', checkin: '2027-08-10', checkout: '2027-08-12', harga: 350000, alasanHarga: 'x' }, hs()), 'AKSES');
  R.ota = ok(api('hsSimpan', { kamar: K['103'], tamu: 'Chen', sumber: 'Booking.com', checkin: '2027-08-10', checkout: '2027-08-12', harga: 350000, alasanHarga: 'harga Booking.com' }, adm()));
  const x = tabel('Hs_Reservasi').find((r) => r.id === R.ota.id); assert.strictEqual(x.harga, '350000'); assert.strictEqual(x.alasanHarga, 'harga Booking.com');
  assert.ok(tabel('Log').some((l) => /harga khusus, patokan Rp400\.000: harga Booking\.com/.test(l.rincian)));
  ok(api('hsSimpan', { id: R.ota.id, kamar: K['103'], tamu: 'Chen Wei', sumber: 'Booking.com', checkin: '2027-08-10', checkout: '2027-08-12', harga: 350000 }, hs())); // ubah nama: alasan lama tetap
  assert.strictEqual(tabel('Hs_Reservasi').find((r) => r.id === R.ota.id).alasanHarga, 'harga Booking.com');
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
cek('layanan tambahan fleksibel dan pembayaran; tagihan satu untuk semua kamar tamu', () => {
  const lay = ok(api('hsPapan', {}, hs())).layanan, id = (n) => lay.find((l) => l.nama === n).id;
  ok(api('hsTambahan', { grup: R.a.grup, layanan: id('Motor 150cc'), jumlah: 1, harga: 75000, keterangan: 'DK 1234 AB' }, hs()));
  ok(api('hsTambahan', { grup: R.a.grup, layanan: id('Laundry'), jumlah: 5, harga: 15000 }, hs()));
  tolak(api('hsTambahan', { grup: R.a.grup, layanan: 'lain', jumlah: 1, harga: 1000 }, hs()), '', /Nama biaya/);
  tolak(api('hsTambahan', { grup: R.a.grup, layanan: 'kuda', jumlah: 1, harga: 1000 }, hs()), '', /Pilih layanan/);
  const dt = ok(api('hsDetail', { grup: R.a.grup }, hs())).tambahan;
  assert.strictEqual(dt[0].nama, 'Motor 150cc'); assert.strictEqual(dt[0].keterangan, 'DK 1234 AB'); assert.strictEqual(dt[1].satuan, 'kg');
  ok(api('hsBayar', { grup: R.a.grup, jumlah: 1000000, metode: 'tf' }, hs()));
  const d = ok(api('hsDetail', { grup: R.a.grup }, hs()));
  assert.strictEqual(d.tagihan, 1500000 + 75000 + 75000); assert.strictEqual(d.sisa, 1650000 - 1000000);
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
  // Reservasi lanjutan dibatalkan: uang tamu jadi lebih, wajib dipilih dikembalikan atau tidak
  const t = api('hsBatal', { id: seg[1].id, alasan: 'Pulang lebih awal' }, hs()); assert.strictEqual(t.kode, 'LEBIH'); assert.strictEqual(t.data.lebih, 1000000 - 500000 - 150000);
  ok(api('hsBatal', { id: seg[1].id, alasan: 'Pulang lebih awal', kembali: { jumlah: 350000, metode: 'tf' } }, hs())); // ditransfer balik
  const d = ok(api('hsDetail', { grup: R.a.grup }, hs())); assert.strictEqual(d.kamar, 2 * 250000); assert.strictEqual(d.sisa, 0);
  assert.ok(d.bayar.some((b) => b.jumlah === -350000 && b.kembali));
  assert.ok(d.selesai); seg = tabel('Hs_Reservasi').filter((r) => r.grup === R.a.grup); assert.ok(seg.every((r) => r.arsip === '2027-08-12')); // selesai dan pas: diarsip
});
cek('foto kamar: admin saja, maksimal 5, hapus memindahkan file ke sampah', () => {
  const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(800)]).toString('base64');
  tolak(api('hsFoto', { kamar: K['101'], foto: jpg() }, hs()), 'AKSES');
  let f; for (let i = 0; i < 5; i++) f = ok(api('hsFoto', { kamar: K['101'], foto: jpg() }, adm())).foto;
  tolak(api('hsFoto', { kamar: K['101'], foto: jpg() }, adm()), '', /5 foto/);
  ok(api('lihatFoto', { id: f[0] }, hs()));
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
  assert.strictEqual(r.rekap.uangTf, 1000000 - 350000); assert.strictEqual(r.rekap.dikembalikan, 350000); // Anna ditransfer balik Rp350.000 assert.strictEqual(r.rekap['layanan_Motor 150cc'], 75000); assert.strictEqual(r.rekap.layanan, 150000);
  assert.strictEqual(r.rekap.malam, 2 + 2 + 2); // Anna 2, Budi 2, Dewi 2
  assert.strictEqual(r.rekap.okupansi, Math.round(6 / (3 * 31) * 1000) / 10);
  assert.ok(r.tamu.find((t) => t.tamu === 'Chen Wei').batal);
});
cek('staff gym (tanpa akses tambahan) tidak bisa membuka tamu homestay', () => {
  const r = tabel('Hs_Reservasi').find((x) => x.tamu === 'Budi');
  tolak(api('hsCheckin', { id: r.id }, A.staffgym.t), 'AKSES'); tolak(api('hsDetail', { grup: r.grup }, A.staffgym.t), 'AKSES');
  tolak(api('hsSimpan', { kamar: K['103'], tamu: 'X', checkin: '2027-08-20', checkout: '2027-08-21' }, A.staffgym.t), 'AKSES');
});
cek('No. KTP / paspor: dicatat saat pesan atau check-in, hanya tampil di detail, ikut saat pindah kamar; kop formulir diatur admin', () => {
  const g = ok(api('hsSimpan', { kamar: K['102'], tamu: 'Marco', asal: 'Italy', identitas: ' ya1234567 ', checkin: '2027-08-20', checkout: '2027-08-23' }, hs())).grup;
  tolak(api('hsSimpan', { kamar: K['103'], tamu: 'X', identitas: '<script>', checkin: '2027-08-20', checkout: '2027-08-21' }, hs()), '', /huruf, angka/);
  const d = ok(api('hsDetail', { grup: g }, hs())); assert.strictEqual(d.identitas, 'YA1234567');
  assert.ok(!JSON.stringify(ok(api('hsPapan', {}, hs()))).includes('YA1234567')); // papan kamar tidak memuat nomor identitas
  // Belum diisi saat pesan, diisi saat check-in
  setJam('2027-08-20T14:00:00+08:00'); buatAkun();
  const g2 = ok(api('hsSimpan', { kamar: K['103'], tamu: 'Lea', checkin: '2027-08-20', checkout: '2027-08-23' }, hs())).grup;
  const r2 = tabel('Hs_Reservasi').find((x) => x.grup === g2); assert.strictEqual(r2.identitas, '');
  ok(api('hsCheckin', { id: r2.id, identitas: 'C01X00T47' }, hs()));
  assert.strictEqual(ok(api('hsDetail', { grup: g2 }, hs())).identitas, 'C01X00T47');
  // Pindah di tengah menginap: segmen baru membawa nomornya
  setJam('2027-08-21T10:00:00+08:00'); buatAkun();
  const kosong = ok(api('hsPindah', { id: r2.id, cek: true }, hs())).kosong;
  ok(api('hsPindah', { id: r2.id, kamar: kosong[0].id, alasan: 'AC rusak' }, hs()));
  assert.ok(tabel('Hs_Reservasi').filter((x) => x.grup === g2).every((x) => x.identitas === 'C01X00T47'));
  tolak(api('hsSimpanAtur', { kop: { alamat: 'x', kontak: 'y' } }, hs()), 'AKSES');
  ok(api('hsSimpanAtur', { kop: { alamat: 'Jln. Contoh 1, Lombok', kontak: 'WA 0812 0000 0000' } }, adm()));
  assert.strictEqual(ok(api('hsDetail', { grup: g2 }, hs())).kop.alamat, 'Jln. Contoh 1, Lombok');
  // Rapikan supaya tes arsip berikutnya tetap sama: Marco batal, Lea check-out dan lunas
  ok(api('hsBatal', { id: tabel('Hs_Reservasi').find((x) => x.grup === g).id, alasan: 'tes' }, adm()));
  ok(api('hsCheckout', { id: tabel('Hs_Reservasi').find((x) => x.grup === g2 && x.status === 'menginap').id }, hs()));
  const sisa = ok(api('hsDetail', { grup: g2 }, hs())).sisa; if (sisa > 0) ok(api('hsBayar', { grup: g2, jumlah: sisa, metode: 'tf' }, hs()));
});
cek('arsip: grup selesai pindah, tamu yang masih aktif tetap', () => {
  setJam('2027-09-05T02:00:00+08:00'); ctx.arsipOtomatis();
  const sisa = tabel('Hs_Reservasi').map((r) => r.tamu).sort();
  assert.strictEqual(JSON.stringify(sisa), '["Budi","Dewi"]'); // belum check-out
  assert.strictEqual(tabel('Hs_Bayar').length, 0); assert.strictEqual(tabel('Hs_Tambahan').length, 0);
  // Termasuk pelunasan transfer Lea dari tes No. KTP, dikurangi uang Anna yang ditransfer balik (pulang lebih awal)
  assert.strictEqual(ctx.bacaRekap_('2027-08', 'homestay').uangTf, 1000000 + 800000 - 350000);
  assert.strictEqual(ctx.bacaRekap_('2027-08', 'homestay').dikembalikan, 350000);
  buatAkun(); const r = ok(api('hsRiwayat', { bulan: '2027-08' }, adm())); assert.ok(r.arsip); assert.ok(r.tamu.some((t) => t.tamu === 'Anna'));
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian homestay lulus');
