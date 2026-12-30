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
const RAHASIA = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RAHASIA) }, sa));
const T = {};
['admin', 'stafftoko', 'staffgym'].forEach((role) => {
  // Staff gym di tes ini juga memegang homestay gym (akses tambahan), seperti hasil migrasi akun lama
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  // Staff toko di tes ini juga memegang homestay toko (akses tambahan Staff Homestay lokasi toko)
  const r = ok(api('buatAkun', Object.assign({ lokasi: role === 'admin' ? '' : 'toko', username: u, nama: 'Uji ' + role, role }, role === 'staffgym' ? { lokasi: 'gym', akses: ['staffhomestay'] } : role === 'stafftoko' ? { lokasi: 'toko', akses: ['staffhomestay'] } : {}), sa));
  ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
const toko = () => T.stafftoko, gym = () => T.staffgym, adm = () => T.admin;
const K = {};

cek('kamar per lokasi: staff toko hanya melihat homestay lokasi toko, staff gym lokasi gym', () => {
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: '102', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }] }, adm()));
  ok(api('hsPapan', {}, adm())).kamar.forEach((k) => { K[k.nama] = k.id; });
  assert.strictEqual(JSON.stringify(ok(api('hsPapan', {}, toko())).kamar.map((k) => k.nama)), '["101","102"]');
  assert.strictEqual(JSON.stringify(ok(api('hsPapan', {}, gym())).kamar.map((k) => k.nama)), '["G1"]');
  tolak(api('hsSimpan', { kamar: K.G1, tamu: 'X', checkin: '2027-06-10', checkout: '2027-06-11' }, toko()), '', /Pilih kamar/);
  tolak(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 1, lokasi: 'bulan' }] }, adm()), '', /Lokasi/);
  // Staff toko TANPA centang Staff Homestay: tidak memegang homestay sama sekali (sejak v2.18), laci toko tetap
  const u = 'uji.tokosaja', k = kunci('sandiUjiTokoSaja9', u), rb = ok(api('buatAkun', { username: u, nama: 'Toko Saja', role: 'stafftoko' }, sa));
  ok(api('aktivasi', { username: u, kode: rb.kode, kunci: k })); const ts = ok(api('masuk', { username: u, kunci: k })).token;
  const p = ok(api('profil', {}, ts)).user;
  assert.deepStrictEqual(p.unit, ['toko']); assert.deepStrictEqual(p.lokasi, []); assert.deepStrictEqual(p.laci, ['toko']);
  ['hsPapan', 'hsDetail', 'hsSimpan', 'hsBayar', 'hsCheckout', 'rentalPapan', 'rentalSimpan'].forEach((a) => tolak(api(a, {}, ts), 'AKSES'));
  ok(api('tokoHariIni', {}, ts));
  tolak(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 10000 }, ts), 'AKSES', /tidak memegang laci/);
});
let grupAnna, grupJohn;
cek('tutup kasir toko ikut menghitung uang tunai tamu homestay lokasi toko dan pengeluaran kas', () => {
  grupAnna = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Anna', checkin: '2027-06-10', checkout: '2027-06-13', langsungMasuk: true }, toko())).grup; // 3 malam = Rp900.000
  ok(api('hsBayar', { grup: grupAnna, jumlah: 600000, metode: 'tunai' }, toko()));
  ok(api('hsBayar', { grup: grupAnna, jumlah: 100000, metode: 'tf' }, toko())); // transfer tidak masuk laci
  ok(api('kasSimpan', { kategori: 'Kebersihan', keterangan: 'sabun kamar', jumlah: 25000 }, toko()));
  tolak(api('kasSimpan', { kategori: 'Lainnya', jumlah: 1000 }, toko()), '', /Keterangan/);
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 500000, bank: 'BRI', admin: 10000 }, toko()));
  const h = ok(api('tokoHariIni', {}, toko()));
  assert.strictEqual(h.ringkasan.masuk['Bayar tunai tamu homestay'], 600000); assert.strictEqual(h.ringkasan.keluar['Pengeluaran kas'], 25000);
  assert.strictEqual(h.ringkasan.kas, 510000 + 600000 - 25000); assert.strictEqual(h.kas.length, 1); assert.strictEqual(h.tamuHomestay[0].tamu, 'Anna');
  const s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 1000000, laba: 100000, fisik: s, setor: s - 200000, seharusnya: s }, adm()));
  const b = tabel('Hs_Bayar'); assert.ok(b.find((x) => x.metode === 'tunai').tutup.startsWith('K')); assert.strictEqual(b.find((x) => x.metode === 'tf').tutup, '-');
  assert.ok(tabel('Kas')[0].tutup.startsWith('K'));
  tolak(api('hsHapusItem', { jenis: 'bayar', id: b.find((x) => x.metode === 'tunai').id }, adm()), '', /tutup kasir/);
  tolak(api('kasHapus', { id: tabel('Kas')[0].id }, toko()), '', /tutup kasir/);
  assert.strictEqual(ok(api('tokoHariIni', {}, toko())).ringkasan.kas, 0); // sudah ditutup: tidak terhitung lagi
});
cek('buka ulang tutup kasir toko melepas uang homestay dan kas', () => {
  ok(api('konfirmasi', { kunci: kunci('sandiUjiadmin9', 'uji.admin') }, adm()));
  ok(api('tokoBukaUlang', { id: tabel('Toko_Tutup')[0].id, alasan: 'cek ulang' }, adm()));
  assert.strictEqual(tabel('Kas')[0].tutup, ''); assert.strictEqual(tabel('Hs_Bayar').find((x) => x.metode === 'tunai').tutup, '');
  const h = ok(api('tokoHariIni', {}, toko())), s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 1000000, laba: 100000, fisik: s, setor: s - 200000, seharusnya: s }, adm()));
});
cek('bon toko ditagihkan ke kamar, lalu dilunasi bersama tagihan homestay', () => {
  ok(api('tokoSimpan', { jenis: 'bon', grup: grupAnna, nominal: 85000 }, toko()));
  ok(api('tokoSimpan', { jenis: 'bon', grup: grupAnna, nominal: 15000 }, toko()));
  assert.strictEqual(tabel('Toko_Pelanggan').length, 1); assert.strictEqual(tabel('Toko_Pelanggan')[0].grup, grupAnna);
  const d = ok(api('hsDetail', { grup: grupAnna }, toko())); assert.strictEqual(d.bonToko.saldo, 100000); assert.strictEqual(d.bonToko.riwayat.length, 2);
  ok(api('hsBayar', { grup: grupAnna, jumlah: 0, metode: 'tunai', lunasiBon: true }, toko())); // hanya bon
  assert.strictEqual(ok(api('hsDetail', { grup: grupAnna }, toko())).bonToko.saldo, 0);
  const t = ok(api('tokoHariIni', {}, toko())); assert.strictEqual(t.ringkasan.masuk['Bayar bon (tunai)'], 100000); // masuk laci toko
  tolak(api('hsBayar', { grup: grupAnna, jumlah: 0, metode: 'tunai', lunasiBon: true }, toko()), '', /tidak punya bon/);
});
cek('tutup kasir gym: tamu, minuman, homestay lokasi gym, dan pengeluaran kas', () => {
  const atur = ok(api('gymAtur', {}, adm())); ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, { tambah: b.pakaiStok === false ? 0 : 10 })) }, adm()));
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, gym()));
  ok(api('gymSimpan', { kategori: 'foreigner', paket: '1x', metode: 'tf' }, gym()));
  const idBelum = ok(api('gymSimpan', { kategori: 'kitas', paket: '1x', status: 'belum' }, gym())).id;
  ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 2 }], metode: 'tunai' }, gym()));
  grupJohn = ok(api('hsSimpan', { kamar: K.G1, tamu: 'John', checkin: '2027-06-10', checkout: '2027-06-11', langsungMasuk: true }, gym())).grup;
  ok(api('hsBayar', { grup: grupJohn, jumlah: 250000, metode: 'tunai' }, gym()));
  ok(api('kasSimpan', { kategori: 'Es batu / galon', unit: 'gym', jumlah: 20000 }, gym()));
  ok(api('kasSimpan', { kategori: 'Kebersihan', unit: 'homestay', jumlah: 10000 }, gym()));
  tolak(api('hsBayar', { grup: grupJohn, jumlah: 0, metode: 'tunai', lunasiBon: true }, gym()), '', /tidak punya bon/);
  tolak(api('gymKasir', {}, gym()), 'AKSES'); tolak(api('gymTutup', { tanggal: '2027-06-10', fisik: 0, setor: 0, seharusnya: 0 }, gym()), 'AKSES');
  const kx = ok(api('gymKasir', {}, adm()));
  assert.strictEqual(kx.masuk, 15000 + 10000 + 250000); assert.strictEqual(kx.keluar, 30000); assert.strictEqual(kx.kas.length, 2);
  assert.strictEqual(ok(api('tokoHariIni', {}, toko())).ringkasan.masuk['Bayar tunai tamu homestay'], undefined); // tidak bocor ke laci toko
  const s = kx.uangKemarin + kx.masuk - kx.keluar;
  tolak(api('gymTutup', { tanggal: '2027-06-10', fisik: s - 5000, setor: 0, seharusnya: s }, adm()), '', /Catatan harus diisi/);
  const r = ok(api('gymTutup', { tanggal: '2027-06-10', fisik: s - 5000, setor: 200000, seharusnya: s, catatan: 'kembalian' }, adm()));
  assert.strictEqual(r.selisih, -5000); assert.strictEqual(ok(api('gymKasir', {}, adm())).uangKemarin, s - 5000 - 200000);
  const lokal = tabel('Gym_Kunjungan').find((k) => k.kategori === 'local');
  tolak(api('gymSimpan', { id: lokal.id, kategori: 'local', paket: '1x', metode: 'tf' }, adm()), '', /tutup kasir gym/);
  // belum bayar dilunasi besok tunai: masuk tutup kasir berikutnya
  ok(api('gymLunas', { id: idBelum, metode: 'tunai' }, gym())); assert.strictEqual(ok(api('gymKasir', {}, adm())).masuk, 40000);
  tolak(api('gymTutup', { tanggal: '2027-06-10', fisik: 0, setor: 0, seharusnya: 0 }, adm()), '', /sudah ditutup/);
  tolak(api('gymRiwayatTutup', {}, gym()), 'AKSES'); assert.strictEqual(ok(api('gymRiwayatTutup', { bulan: '2027-06' }, adm())).tutup.length, 1);
});
cek('buka ulang tutup kasir gym (admin, password, alasan)', () => {
  const id = tabel('Gym_Tutup')[0].id;
  tolak(api('gymBukaUlang', { id, alasan: 'x' }, gym()), 'AKSES');
  ok(api('konfirmasi', { kunci: kunci('sandiUjiadmin9', 'uji.admin') }, adm()));
  tolak(api('gymBukaUlang', { id }, adm()), '', /Alasan/);
  ok(api('gymBukaUlang', { id, alasan: 'salah hitung' }, adm()));
  assert.strictEqual(tabel('Gym_Tutup').length, 0); assert.strictEqual(ok(api('gymKasir', {}, adm())).masuk, 15000 + 10000 + 250000 + 40000);
});
cek('laporan: barang toko untuk gym dan pengeluaran kas mengurangi laba unitnya', () => {
  gas.setSekarang(new Date(Date.parse('2027-06-11T20:00:00+08:00')).toISOString());
  ['stafftoko', 'admin'].forEach((role) => { const u = 'uji.' + role; T[role] = ok(api('masuk', { username: u, kunci: kunci('sandiUji' + role + '9', u) })).token; });
  ok(api('tokoSimpan', { jenis: 'untukgym', nama: 'Tisu', nominal: 30000 }, toko()));
  const h = ok(api('tokoHariIni', {}, toko())), s = h.uangKemarin + 500000 + h.ringkasan.kas;
  ok(api('tokoTutup', { tanggal: '2027-06-11', penjualan: 500000, laba: 50000, fisik: s, setor: s, seharusnya: s }, adm()));
  const r = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan.ringkas;
  assert.strictEqual(r.untukGym, 30000); assert.strictEqual(r.kasGym, 20000); assert.strictEqual(r.kasHomestay, 25000 + 10000);
  assert.strictEqual(r.gymBersih, r.gym - 30000 - 20000); assert.strictEqual(r.homestayBersih, r.homestay - 35000);
  assert.strictEqual(r.homestayToko, 700000); assert.strictEqual(r.homestayGym, 250000);
  assert.strictEqual(r.laba, r.labaToko + r.gymBersih + r.homestayBersih);
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('staff homestay memegang satu lokasi; yang belum diatur tidak melihat tamu', () => {
  const sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RAHASIA) })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  tolak(api('buatAkun', { username: 'hs.baru', nama: 'HS', role: 'staffhomestay' }, sa), '', /Lokasi homestay/);
  const buat = (u, lokasi) => { const k = kunci('sandiUjiHs99', u), r = ok(api('buatAkun', { username: u, nama: 'HS ' + lokasi, role: 'staffhomestay', lokasi }, sa));
    ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); return ok(api('masuk', { username: u, kunci: k })).token; };
  const hsGym = buat('hs.gym', 'gym');
  assert.strictEqual(JSON.stringify(ok(api('hsPapan', {}, hsGym)).kamar.map((k) => k.nama)), '["G1"]');
  assert.strictEqual(JSON.stringify(ok(api('profil', {}, hsGym)).user.lokasi), '["gym"]');
  tolak(api('hsDetail', { grup: grupAnna }, hsGym), 'AKSES');
  // Akun lama tanpa lokasi: tidak melihat apa pun
  const u = ctx.bacaTabel_('Users').find((x) => x.username === 'hs.gym'); u.lokasi = ''; ctx.ubahBaris_('Users', u);
  assert.strictEqual(ok(api('hsPapan', {}, hsGym)).kamar.length, 0);
  tolak(api('kasSimpan', { kategori: 'Kebersihan', jumlah: 1000 }, hsGym), '', /belum diatur/);
});
let grupSimon;
cek('reservasi: staff hanya langsung; admin memasukkan booking aplikasi yang sudah lunas, staff lokasi diberi tahu', () => {
  ['staffgym', 'stafftoko', 'admin'].forEach((role) => { const u = 'uji.' + role; T[role] = ok(api('masuk', { username: u, kunci: kunci('sandiUji' + role + '9', u) })).token; });
  ok(api('hsSimpanAtur', { kamar: ok(api('hsAtur', {}, adm())).kamar.concat([{ nama: '103', harga: 250000, lokasi: 'toko' }, { nama: 'G2', harga: 250000, lokasi: 'gym' }]) }, adm()));
  ok(api('hsPapan', {}, adm())).kamar.forEach((k) => { K[k.nama] = k.id; });
  tolak(api('hsSimpan', { kamar: K.G2, tamu: 'X', checkin: '2027-06-12', checkout: '2027-06-13', sumber: 'Traveloka' }, gym()), 'AKSES', /reservasi langsung/);
  tolak(api('hsSimpan', { kamar: K.G2, tamu: 'Simon', checkin: '2027-06-11', checkout: '2027-06-14', sumber: 'Traveloka', bayar: { jumlah: 800000, metode: 'ota' } }, adm()), '', /lebih besar/);
  grupSimon = ok(api('hsSimpan', { kamar: K.G2, tamu: 'Simon', checkin: '2027-06-11', checkout: '2027-06-14', sumber: 'Traveloka', bayar: { jumlah: 750000, metode: 'ota' } }, adm())).grup;
  const b = tabel('Hs_Bayar').find((x) => x.grup === grupSimon); assert.strictEqual(b.metode, 'ota'); assert.strictEqual(b.tutup, '-'); assert.strictEqual(b.lokasi, 'gym');
  assert.strictEqual(ok(api('hsDetail', { grup: grupSimon }, gym())).sisa, 0);
  const ng = ok(api('notif', {}, gym())).notif; assert.strictEqual(ng.length, 1); assert.match(ng[0].isi, /Sudah lunas lewat Traveloka/);
  assert.strictEqual(ok(api('notif', {}, toko())).notif.length, 0); assert.strictEqual(ok(api('notif', {}, adm())).notif.length, 0); // pembuatnya sendiri tidak diberi tahu
  // Staff: reservasi langsung dengan DP tunai; sisanya ditagih, DP masuk laci
  const g2 = ok(api('hsSimpan', { kamar: K['103'], tamu: 'Rina', checkin: '2027-06-11', checkout: '2027-06-13', bayar: { jumlah: 200000, metode: 'tunai' } }, toko())).grup;
  assert.strictEqual(ok(api('hsDetail', { grup: g2 }, toko())).sisa, 300000);
  assert.strictEqual(tabel('Hs_Bayar').find((x) => x.grup === g2).tutup, '');
  assert.strictEqual(ok(api('hsRiwayat', { bulan: '2027-06' }, adm())).rekap.uangOta, 750000);
});
cek('pindah kamar lintas homestay: staff gym memindahkan tamu ke homestay toko, staff toko diberi tahu', () => {
  ok(api('hsCheckin', { id: tabel('Hs_Reservasi').find((x) => x.grup === grupSimon).id }, gym()));
  const id = tabel('Hs_Reservasi').find((x) => x.grup === grupSimon).id;
  const c = ok(api('hsPindah', { id, cek: true }, gym()));
  assert.ok(c.kosong.some((k) => k.lokasi === 'toko')); assert.strictEqual(c.kosong[0].lokasi, 'gym'); // lokasi sendiri dulu
  const r = ok(api('hsPindah', { id, kamar: K['102'], alasan: 'AC rusak, kamar gym penuh' }, gym()));
  assert.ok(r.lintas); assert.strictEqual(r.masihBoleh, false);
  tolak(api('hsDetail', { grup: grupSimon }, gym()), 'AKSES');
  assert.strictEqual(ok(api('hsDetail', { grup: grupSimon }, toko())).reservasi.length, 1);
  const nt = ok(api('notif', {}, toko())).notif; assert.strictEqual(nt.length, 1); assert.match(nt[0].judul, /lokasi toko/); assert.match(nt[0].isi, /Simon pindah dari kamar G2/);
  assert.match(ok(api('notif', {}, adm())).notif[0].isi, /Simon pindah/);
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('akses tambahan: staff homestay yang juga staff gym membuka gym dan homestay lokasinya, tapi bukan toko', () => {
  gas.setSekarang(new Date(Date.parse('2027-06-11T20:05:00+08:00')).toISOString());
  const sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RAHASIA) })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  tolak(api('buatAkun', { username: 'multi.x', nama: 'Xavi', role: 'staffhomestay', lokasi: 'toko', akses: ['admin'] }, sa), '', /hanya boleh peran staff/);
  tolak(api('buatAkun', { username: 'multi.y', nama: 'Yuli', role: 'admin', akses: ['staffgym'] }, sa), '', /tidak perlu akses tambahan/);
  tolak(api('buatAkun', { username: 'multi.z', nama: 'Zaki', role: 'stafftoko', akses: ['staffhomestay'] }, sa), '', /Lokasi homestay/); // homestay lewat akses tambahan juga wajib lokasi
  const k = kunci('sandiMulti99', 'multi.dewi'), r = ok(api('buatAkun', { username: 'multi.dewi', nama: 'Dewi', role: 'staffhomestay', lokasi: 'toko', akses: ['staffgym', 'staffhomestay'] }, sa));
  ok(api('aktivasi', { username: 'multi.dewi', kode: r.kode, kunci: k }));
  let t = ok(api('masuk', { username: 'multi.dewi', kunci: k })).token;
  const akun = ok(api('daftarAkun', {}, sa)).akun.find((a) => a.username === 'multi.dewi');
  assert.strictEqual(JSON.stringify(akun.akses), '["staffgym"]'); assert.strictEqual(akun.peranNama, 'Staff Homestay + Staff Gym');
  const pr = ok(api('profil', {}, t)).user;
  assert.strictEqual(JSON.stringify(pr.peran), '["staffhomestay","staffgym"]'); assert.strictEqual(JSON.stringify(pr.unit), '["homestay","gym"]');
  // Homestay hanya lokasi akunnya (Staff Gym tidak memegang homestay); laci: toko (homestay) dan gym (gym)
  assert.strictEqual(JSON.stringify(pr.lokasi), '["toko"]'); assert.strictEqual(JSON.stringify(pr.laci), '["toko","gym"]'); assert.strictEqual(pr.roleNama, 'Staff Homestay + Staff Gym');
  ok(api('gymHariIni', {}, t)); tolak(api('tokoHariIni', {}, t), 'AKSES'); tolak(api('gymTutup', {}, t), 'AKSES');
  assert.ok(ok(api('hsPapan', {}, t)).kamar.every((x) => x.lokasi === 'toko'));
  // Dua lokasi: pengeluaran kas wajib memilih lokasi; untuk gym boleh karena memegang gym
  tolak(api('kasSimpan', { kategori: 'Kebersihan', jumlah: 1000 }, t), '', /Lokasi/);
  const idk = ok(api('kasSimpan', { lokasi: 'gym', unit: 'homestay', kategori: 'Kebersihan', jumlah: 1000 }, t)).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === idk).unit, 'gym'); // di laci gym ia hanya memegang gym, bukan homestay gym
  // Akses dicabut: sesi lama mati, setelah masuk lagi gym tertutup dan hanya homestay lokasi toko
  ok(api('ubahAkun', { id: akun.id, nama: 'Dewi', role: 'staffhomestay', lokasi: 'toko', aktif: true, akses: [] }, sa));
  tolak(api('profil', {}, t), 'SESI');
  t = ok(api('masuk', { username: 'multi.dewi', kunci: k })).token;
  tolak(api('gymHariIni', {}, t), 'AKSES'); assert.ok(ok(api('hsPapan', {}, t)).kamar.every((x) => x.lokasi === 'toko'));
  assert.ok(tabel('Log').some((l) => /akses tambahan staffgym > -/.test(l.rincian)));
});
cek('akses tambahan: staff toko yang juga staff homestay lokasi gym tidak bisa mencatat pengeluaran untuk gym; staff gym murni tidak memegang homestay', () => {
  gas.setSekarang(new Date(Date.parse('2027-06-11T20:10:00+08:00')).toISOString());
  const sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RAHASIA) })).token; ok(api('konfirmasi', { kunci: KB }, sa));
  const k = kunci('sandiMulti99', 'multi.ani'), r = ok(api('buatAkun', { username: 'multi.ani', nama: 'Ani', role: 'stafftoko', lokasi: 'gym', akses: ['staffhomestay'] }, sa));
  ok(api('aktivasi', { username: 'multi.ani', kode: r.kode, kunci: k })); const t = ok(api('masuk', { username: 'multi.ani', kunci: k })).token;
  ok(api('tokoHariIni', {}, t)); tolak(api('gymHariIni', {}, t), 'AKSES');
  const idk = ok(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Kebersihan', jumlah: 2000 }, t)).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === idk).unit, 'homestay');
  // Staff gym tanpa akses tambahan: gym saja
  const k2 = kunci('sandiMulti99', 'gym.murni'), r2 = ok(api('buatAkun', { username: 'gym.murni', nama: 'Rudi', role: 'staffgym' }, sa));
  ok(api('aktivasi', { username: 'gym.murni', kode: r2.kode, kunci: k2 })); const tg = ok(api('masuk', { username: 'gym.murni', kunci: k2 })).token;
  ok(api('gymHariIni', {}, tg)); tolak(api('hsPapan', {}, tg), 'AKSES'); tolak(api('rentalPapan', {}, tg), 'AKSES');
  assert.strictEqual(JSON.stringify(ok(api('profil', {}, tg)).user.lokasi), '[]'); assert.strictEqual(ok(api('notif', {}, tg)).notif.length, 0);
  const idg = ok(api('kasSimpan', { unit: 'homestay', kategori: 'Kebersihan', jumlah: 3000 }, tg)).id; assert.strictEqual(tabel('Kas').find((x) => x.id === idg).unit, 'gym');
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian lokasi lulus');
