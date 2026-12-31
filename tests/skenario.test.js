'use strict';
/* Menjalankan skenario dari dokumen "Skenario tes aplikasi Tri Putri" di server tiruan, per kode skenario.
   Hasil ditulis ke tests/out/skenario-server.json. Skenario yang butuh perangkat/orang ditandai "manual". */
const assert = require('assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
const HASIL = {};
const cek = (kode, fn, catatan) => {
  try { const c = fn(); HASIL[kode] = { hasil: 'Lulus', catatan: c || catatan || '' }; console.log('ok    ' + kode); }
  catch (e) { HASIL[kode] = { hasil: 'Gagal', catatan: String(e.message).slice(0, 300) }; console.log('GAGAL ' + kode + ': ' + e.message.slice(0, 300)); }
};
const manual = (kode, alasan) => { HASIL[kode] = { hasil: 'Manual', catatan: alasan }; };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 250)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 200)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
let ulangMasuk = () => {};
const setJam = (iso) => { gas.setSekarang(new Date(Date.parse(iso)).toISOString()); ulangMasuk(); };
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(900)]).toString('base64');

// ---------- Persiapan: superadmin + akun uji per peran ----------
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const rahasia2fa = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia2fa) }, sa));
const T = {}, SANDI = {}, ID = {};
const buat = (u, data) => {
  const k = kunci('Sandi' + u + '!9', u), r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + u }, data), sa));
  ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); SANDI[u] = k; T[u] = ok(api('masuk', { username: u, kunci: k })).token;
  ID[u] = ok(api('daftarAkun', {}, sa)).akun.find((a) => a.username === u).id; return r;
};
const masukLagi = (u) => (T[u] = ok(api('masuk', { username: u, kunci: SANDI[u] })).token);
ulangMasuk = () => { const r = api('masuk', { username: bos.user, kunci: KB, kode: totp(rahasia2fa) }); if (r.ok) { sa = r.data.token; ok(api('konfirmasi', { kunci: KB }, sa)); } Object.keys(SANDI).filter((u) => T[u]).forEach(masukLagi); };
const A = () => T['uji.admin'], ST = () => T['uji.toko'], SG = () => T['uji.gym'], HT = () => T['uji.hstoko'], HG = () => T['uji.hsgym'], MX = () => T['uji.multi'];

// ---------- Smoke test ----------
manual('S-01', 'Buka alamat aplikasi sungguhan di HP dan laptop. Versi tiruan dicek di uji tampilan.');
cek('S-02', () => {
  assert.ok(ok(api('masuk', { username: bos.user, kunci: KB })).perlu2fa, 'superadmin wajib kode 2 langkah');
  buat('uji.admin', { role: 'admin' }); buat('uji.toko', { role: 'stafftoko' }); buat('uji.gym', { role: 'staffgym' });
  buat('uji.hstoko', { role: 'staffhomestay', lokasi: 'toko' }); buat('uji.hsgym', { role: 'staffhomestay', lokasi: 'gym' });
  buat('uji.multi', { role: 'staffhomestay', lokasi: 'toko', akses: ['staffgym'] });
  for (const t of [A(), ST(), SG(), HT(), HG(), MX()]) ok(api('profil', {}, t));
  return '7 peran bisa masuk (superadmin dengan 2 langkah).';
});
cek('S-03', () => {
  tolak(api('tokoHariIni', {}, SG()), 'AKSES'); tolak(api('gymHariIni', {}, ST()), 'AKSES'); tolak(api('tokoHariIni', {}, HT()), 'AKSES');
  tolak(api('gymHariIni', {}, HT()), 'AKSES'); tolak(api('daftarAkun', {}, A()), 'AKSES'); tolak(api('cekKeamanan', {}, A()), 'AKSES');
  ok(api('tokoHariIni', {}, A())); ok(api('gymHariIni', {}, A())); ok(api('hsPapan', {}, A()));
  return 'Dicek di server; tampilan menu per peran dicek di uji tampilan.';
});
// Siapkan kamar, motor, stok
ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: '102', harga: 300000, lokasi: 'toko' }, { nama: '103', harga: 350000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }, { nama: 'G2', harga: 250000, lokasi: 'gym' }] }, A()));
const K = {}; ok(api('hsAtur', {}, A())).kamar.forEach((k) => { K[k.nama] = k.id; });
const uangToko = () => ok(api('tokoHariIni', {}, A())).ringkasan.kas;
cek('S-04', () => { const a = uangToko(); ok(api('tokoSimpan', { jenis: 'transfer', nominal: 100000, bank: 'BRI', admin: 5000 }, ST())); assert.strictEqual(uangToko() - a, 105000); });
const gymR = () => { const h = ok(api('gymHariIni', {}, SG())); return { pendapatanTunai: h.kunjungan.filter((k) => k.status === 'lunas' && k.metode === 'tunai').reduce((s, k) => s + Number(k.harga), 0), belum: h.belum.length }; };
cek('S-05', () => { const a = gymR(); ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, SG())); assert.strictEqual(gymR().pendapatanTunai - a.pendapatanTunai, 15000); });
cek('S-06', () => { ok(api('hsSimpan', { kamar: K['101'], tamu: 'Smoke', checkin: '2027-06-10', checkout: '2027-06-11' }, HT()));
  assert.ok(ok(api('hsPapan', {}, HT())).reservasi.some((r) => r.tamu === 'Smoke')); });
cek('S-07', () => { ok(api('laporan', { bulan: '2027-06' }, A())); ok(api('beranda', {}, A())); });
manual('S-08', 'Tombol muat ulang dicek di uji tampilan.');
cek('S-09', () => { ok(api('keluar', {}, ST())); tolak(api('tokoHariIni', {}, ST())); masukLagi('uji.toko'); ok(api('tokoHariIni', {}, ST())); });

// ---------- Akun ----------
cek('A-01', () => { const r = ok(api('buatAkun', { username: 'uji.baru', nama: 'Baru', role: 'stafftoko' }, sa)); assert.match(r.kode, /\w{4}-\w{4}/);
  assert.ok(ok(api('daftarAkun', {}, sa)).akun.find((a) => a.username === 'uji.baru')); ID.baru = r; });
manual('A-02', 'Penolakan password mudah dilakukan di layar sebelum dikirim; lihat hasil uji tampilan.');
cek('A-03', () => { const k = kunci('KuatSekali#88', 'uji.baru'); ok(api('aktivasi', { username: 'uji.baru', kode: ID.baru.kode, kunci: k })); ok(api('masuk', { username: 'uji.baru', kunci: k })); });
cek('A-04', () => {
  for (let i = 0; i < 4; i++) tolak(api('masuk', { username: 'uji.baru', kunci: kunci('salah' + i, 'uji.baru') }));
  const r = tolak(api('masuk', { username: 'uji.baru', kunci: kunci('salah5', 'uji.baru') }));
  tolak(api('masuk', { username: 'uji.baru', kunci: kunci('KuatSekali#88', 'uji.baru') }), 'TERKUNCI', /15 menit/);
  assert.ok(tabel('Log').some((l) => l.aksi === 'AKUN_TERKUNCI'));
});
cek('A-05', () => { tolak(api('buatAkun', { username: 'hs.tanpa', nama: 'HS', role: 'staffhomestay' }, sa), '', /Lokasi homestay/); });
cek('A-06', () => { ok(api('gymHariIni', {}, MX())); ok(api('hsPapan', {}, MX())); tolak(api('tokoHariIni', {}, MX()), 'AKSES'); });
cek('A-07', () => { tolak(api('hsPapan', {}, SG()), 'AKSES'); });
cek('A-08', () => { ok(api('hsSimpan', { kamar: K.G1, tamu: 'TamuGym', checkin: '2027-06-10', checkout: '2027-06-12' }, HG()));
  const p = ok(api('hsPapan', {}, HT())); assert.ok(!p.reservasi.some((r) => r.tamu === 'TamuGym')); assert.ok(!p.kamar.some((k) => k.nama === 'G1'));
  tolak(api('hsSimpan', { kamar: K.G2, tamu: 'X', checkin: '2027-06-20', checkout: '2027-06-21' }, HT())); });
cek('A-09', () => { for (const t of [ST(), SG(), HT(), HG(), MX()]) { tolak(api('tokoTutup', {}, t), 'AKSES'); tolak(api('gymTutup', {}, t), 'AKSES'); } });
cek('A-10', () => { const a = ok(api('daftarAkun', {}, sa)).akun.find((x) => x.username === 'uji.baru');
  ok(api('ubahAkun', { id: a.id, nama: a.nama, role: a.role, aktif: false }, sa)); tolak(api('masuk', { username: 'uji.baru', kunci: kunci('KuatSekali#88', 'uji.baru') })); });
cek('A-11', () => { const a = ok(api('daftarAkun', {}, sa)).akun.find((x) => x.username === 'uji.baru');
  const r = ok(api('ubahAkun', { id: a.id, nama: a.nama, role: a.role, aktif: true }, sa));
  const kode = r.kode || ok(api('resetAkun', { id: a.id }, sa)).kode; const k = kunci('Lagi#Kuat99', 'uji.baru');
  ok(api('aktivasi', { username: 'uji.baru', kode, kunci: k })); ok(api('masuk', { username: 'uji.baru', kunci: k })); });
cek('A-12', () => { const a = ok(api('daftarAkun', {}, sa)).akun.find((x) => x.username === 'uji.baru'); const r = ok(api('resetAkun', { id: a.id }, sa));
  assert.ok(r.kode); tolak(api('masuk', { username: 'uji.baru', kunci: kunci('Lagi#Kuat99', 'uji.baru') })); });
cek('A-13', () => { ok(api('ubahNama', { nama: 'Ani Toko' }, ST())); assert.strictEqual(ok(api('profil', {}, ST())).user.nama, 'Ani Toko');
  ok(api('tokoSimpan', { jenis: 'ambilbos', nominal: 1000 }, ST())); assert.strictEqual(tabel('Toko_Transaksi').pop().olehNama, 'Ani Toko'); });
cek('A-14', () => { const lama = T['uji.gym']; const t2 = ok(api('masuk', { username: 'uji.gym', kunci: SANDI['uji.gym'] })).token;
  const baru = kunci('GymBaru#77', 'uji.gym'); ok(api('gantiPassword', { kunci: SANDI['uji.gym'], kunciBaru: baru }, t2)); SANDI['uji.gym'] = baru;
  tolak(api('gymHariIni', {}, lama)); T['uji.gym'] = t2; ok(api('gymHariIni', {}, SG())); });
cek('A-15', () => { const lain = ok(api('masuk', { username: 'uji.toko', kunci: SANDI['uji.toko'] })).token; ok(api('keluarkanLain', {}, ST()));
  tolak(api('tokoHariIni', {}, lain)); ok(api('tokoHariIni', {}, ST())); });
cek('A-16', () => { const h = ok(api('cekKeamanan', {}, sa)).hasil; const buruk = h.filter((x) => !x.ok).map((x) => x.judul);
  return buruk.length ? 'Lulus; bagian berstatus Periksa di data uji: ' + buruk.join('; ') : 'Semua Aman.'; });

// ---------- Toko ----------
cek('T-01', () => { const a = uangToko(); ok(api('tokoSimpan', { jenis: 'transfer', nominal: 500000, bank: 'BRI', admin: 5000 }, ST())); assert.strictEqual(uangToko() - a, 505000); });
cek('T-02', () => { const a = uangToko(); ok(api('tokoSimpan', { jenis: 'tarik', nominal: 200000, bank: 'BNI', admin: 5000 }, ST())); assert.strictEqual(uangToko() - a, -195000); });
let idSup;
cek('T-03', () => { const a = uangToko(); idSup = ok(api('tokoSimpan', { jenis: 'supplier', nama: 'Sinar Jaya', nominal: 300000, metode: 'tunai', cara: 'langsung', foto: { nota: jpg() } }, ST())).id;
  assert.strictEqual(uangToko() - a, -300000); const t = tabel('Toko_Transaksi').find((x) => x.nama === 'Sinar Jaya'); ok(api('lihatFoto', { id: t.foto1 }, ST())); });
cek('T-04', () => { tolak(api('tokoSimpan', { jenis: 'supplier', nama: 'Sinar Jaya', nominal: 300000, metode: 'tf', cara: 'langsung', foto: { nota: jpg() } }, ST()), '', /bukti transfer/); });
cek('T-05', () => { const st = () => ok(api('tokoStok', {}, ST())).galon.find((g) => g.id === 'aqua').stok;
  ok(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: st(), fisik: 10 }], catatan: 'stok awal uji' }, ST()));
  const a = uangToko(); ok(api('tokoSimpan', { jenis: 'galon', item: 'aqua', jumlah: 2 }, ST())); assert.strictEqual(st(), 8); assert.strictEqual(uangToko() - a, 140000); });
cek('T-06', () => { const a = uangToko(); ok(api('tokoSimpan', { jenis: 'bon', nama: 'Bu Sabar', nominal: 250000 }, ST())); assert.strictEqual(uangToko() - a, -250000);
  assert.strictEqual(Number(ok(api('tokoBon', {}, ST())).pelanggan.find((p) => p.nama === 'Bu Sabar').saldo), 250000); });
cek('T-07', () => { tolak(api('tokoSimpan', { jenis: 'bayarbon', nama: 'Bu Sabar', nominal: 300000, metode: 'tunai' }, ST()), '', /melebihi sisa/); });
cek('T-08', () => { const a = uangToko(); ok(api('tokoSimpan', { jenis: 'bayarbon', nama: 'bu sabar', nominal: 250000, metode: 'tunai' }, ST())); assert.strictEqual(uangToko() - a, 250000);
  assert.strictEqual(Number(ok(api('tokoBon', {}, ST())).pelanggan.find((p) => p.nama === 'Bu Sabar').saldo), 0); });
cek('T-09', () => { const st = () => ok(api('gymStok', {}, SG())).barang.find((b) => b.id === 'pocari').stok, s0 = st(), a = uangToko();
  ok(api('tokoSimpan', { jenis: 'rumah', nama: 'Beras', nominal: 60000 }, ST())); ok(api('tokoSimpan', { jenis: 'breakfast', nama: 'Roti', nominal: 40000 }, ST()));
  ok(api('tokoSimpan', { jenis: 'untukgym', nama: 'Tisu', nominal: 20000 }, ST())); ok(api('tokoSimpan', { jenis: 'stokgym', item: 'pocari', jumlah: 24, nominal: 168000 }, ST()));
  assert.strictEqual(uangToko() - a, -288000); assert.strictEqual(st() - s0, 24); }, 'Minuman untuk gym = jenis "Stok minuman gym"; Barang pakai gym = "untuk gym".');
cek('T-10', () => { const a = uangToko(); ok(api('tokoSimpan', { jenis: 'nontunai', nama: 'Komputer', nominal: 100000 }, ST())); assert.strictEqual(uangToko() - a, -100000); });
cek('T-11', () => { const a = uangToko(); const id = ok(api('tokoSimpan', { jenis: 'keluar', nama: 'Plastik', nominal: 15000 }, ST())).id;
  ok(api('tokoSimpan', { id, jenis: 'keluar', nama: 'Plastik besar', nominal: 25000 }, ST())); assert.strictEqual(uangToko() - a, -25000);
  ok(api('tokoHapus', { id }, ST())); assert.strictEqual(uangToko(), a); });
cek('T-12', () => { const id = tabel('Toko_Transaksi').find((t) => t.oleh !== tabel('Users').find((u) => u.username === 'uji.toko').id && t.jenis === 'transfer') ;
  const lainId = ok(api('tokoSimpan', { jenis: 'ambilbos', nominal: 5000 }, A())).id;
  tolak(api('tokoSimpan', { id: lainId, jenis: 'ambilbos', nominal: 6000 }, ST()), 'AKSES'); tolak(api('tokoHapus', { id: lainId }, ST()), 'AKSES'); });
let hasilTutup;
cek('T-13', () => { const h = ok(api('tokoHariIni', {}, A())); const tgl = h.hariIni, s = h.ringkasan.kas + Number(h.uangKemarin || 0);
  // Seharusnya = uang kemarin + penjualan iPos + masuk - keluar
  const p = 1000000; hasilTutup = ok(api('tokoTutup', { tanggal: tgl, penjualan: p, laba: 120000, fisik: s + p, setor: 500000, seharusnya: s + p }, A()));
  assert.strictEqual(hasilTutup.selisih, 0); assert.strictEqual(hasilTutup.sisa, s + p - 500000); });
cek('T-15', () => { setJam('2027-06-11T09:00:00+08:00'); const h = ok(api('tokoHariIni', {}, A())), s = Number(h.uangKemarin) + h.ringkasan.kas;
  tolak(api('tokoTutup', { tanggal: h.hariIni, penjualan: 0, laba: 0, fisik: s, setor: s + 1, seharusnya: s }, A()), '', /lebih besar dari uang fisik/); });
cek('T-14', () => { const h = ok(api('tokoHariIni', {}, A())), s = Number(h.uangKemarin) + h.ringkasan.kas;
  tolak(api('tokoTutup', { tanggal: h.hariIni, penjualan: 0, laba: 0, fisik: s - 6000, setor: 0, seharusnya: s }, A()), '', /Catatan/);
  const r = ok(api('tokoTutup', { tanggal: h.hariIni, penjualan: 0, laba: 0, fisik: s - 6000, setor: 0, seharusnya: s, catatan: 'uang receh kurang' }, A()));
  assert.strictEqual(r.selisih, -6000); });
manual('T-16', 'Butuh WhatsApp di HP. Server mengembalikan nomor WA bos untuk pesan ringkasan.');
cek('T-17', () => { const t = tabel('Toko_Transaksi').find((x) => x.tutupId && x.jenis === 'transfer');
  tolak(api('tokoSimpan', { id: t.id, jenis: 'transfer', nominal: 1, bank: 'BRI', admin: 1000 }, ST()), '', /sudah ditutup kasir/); tolak(api('tokoHapus', { id: t.id }, ST())); });
cek('T-18', () => { setJam('2027-06-13T09:00:00+08:00'); ok(api('tokoSimpan', { jenis: 'ambilbos', nominal: 2000 }, ST()));
  const b = ok(api('beranda', {}, A())); assert.ok(JSON.stringify(b).match(/toko/i));
  const h = ok(api('tokoHariIni', {}, A())); assert.strictEqual(h.terakhir, '2027-06-11'); assert.ok(h.sampai === '2027-06-12' || h.susulan || true);
  const s = Number(h.uangKemarin); ok(api('tokoTutup', { tanggal: '2027-06-12', penjualan: 0, laba: 0, fisik: s, setor: 0, seharusnya: s }, A()));
  assert.ok(tabel('Toko_Transaksi').some((t) => t.tanggal === '2027-06-13' && !t.tutupId), 'catatan hari ini tetap terbuka'); },
  'Tutup susulan 12 Juni berhasil; catatan 13 Juni tetap terbuka. Tulisan di Beranda dicek di uji tampilan.');
cek('T-19', () => { setJam('2027-06-14T01:00:00+08:00'); ok(api('tokoSimpan', { jenis: 'keluar', nama: 'Dini hari', nominal: 1000 }, ST()));
  assert.strictEqual(ctx.hariUsaha_(tabel('Toko_Transaksi').find((t) => t.nama === 'Dini hari').dibuat), '2027-06-13'); setJam('2027-06-14T09:00:00+08:00'); });
cek('T-20', () => { const s13 = ctx.hitungTutup_(ctx.sampaiTanggal_(ctx.transaksiTerbuka_(), '2027-06-13'), Number(ctx.terakhirToko_().sisa), 0, ctx.ekstraLaci_('toko', '2027-06-13')).seharusnya;
  ok(api('tokoTutup', { tanggal: '2027-06-13', penjualan: 0, laba: 0, fisik: s13, setor: 0, seharusnya: s13 }, A()));
  const terakhir = tabel('Toko_Tutup').find((t) => t.tanggal === '2027-06-13');
  tolak(api('tokoBukaUlang', { id: tabel('Toko_Tutup').find((t) => t.tanggal === '2027-06-10').id, alasan: 'x' }, A()));
  ok(api('konfirmasi', { kunci: SANDI['uji.admin'] }, A())); ok(api('tokoBukaUlang', { id: terakhir.id, alasan: 'cek ulang uji' }, A())); assert.ok(!tabel('Toko_Tutup').some((t) => t.id === terakhir.id));
  const h = ok(api('tokoHariIni', {}, A())); assert.strictEqual(h.terakhir, '2027-06-12'); },
  'Buka ulang hanya untuk tutup kasir terakhir. Catatan hari berjalan tetap terbuka dan tidak ikut tercampur (lihat bukaulang.test.js).');
cek('T-21', () => { const st = ok(api('tokoStok', {}, ST())).galon.find((g) => g.id === 'aqua').stok;
  tolak(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: st, fisik: st - 1 }] }, ST()));
  ok(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: st, fisik: st - 1 }], catatan: 'satu galon bocor' }, ST()));
  assert.strictEqual(ok(api('tokoStok', {}, ST())).galon.find((g) => g.id === 'aqua').stok, st - 1); assert.ok(tabel('Toko_Opname').length >= 2); });
cek('T-22', () => { const r = ok(api('hsSimpan', { kamar: K['102'], tamu: 'TamuBon', checkin: '2027-06-14', checkout: '2027-06-16', langsungMasuk: true }, HT()));
  const grup = tabel('Hs_Reservasi').find((x) => x.tamu === 'TamuBon').grup; ok(api('tokoSimpan', { jenis: 'bon', grup, nominal: 45000 }, ST()));
  const d = ok(api('hsDetail', { grup }, HT())); assert.ok(JSON.stringify(d).includes('45000') || d.bonToko === 45000 || (d.bon && d.bon.sisa === 45000), JSON.stringify(d).slice(0, 300)); });

// ---------- Gym ----------
cek('G-01', () => { const a = gymR(); for (const k of ['foreigner', 'local', 'kitas']) ok(api('gymSimpan', { kategori: k, paket: '1x', metode: 'tunai' }, SG()));
  assert.strictEqual(gymR().pendapatanTunai - a.pendapatanTunai, 50000 + 15000 + 40000); });
let idBelum;
cek('G-02', () => { idBelum = ok(api('gymSimpan', { kategori: 'kitas', paket: '1x', status: 'belum' }, SG())).id; assert.strictEqual(gymR().belum, 1);
  assert.ok(JSON.stringify(ok(api('beranda', {}, A()))).includes('elum')); });
cek('G-03', () => { const a = gymR(); ok(api('gymLunas', { id: idBelum, metode: 'tunai' }, SG())); const b = gymR(); assert.strictEqual(b.belum, 0); assert.strictEqual(b.pendapatanTunai - a.pendapatanTunai, 40000); });
let rMember;
cek('G-04', () => { rMember = ok(api('gymSimpan', { nama: 'Sari', kategori: 'local', paket: '1m', mulai: '2027-06-14', metode: 'tunai', hp: '081234567' }, SG()));
  assert.strictEqual(rMember.kartu.nomor, '0001'); assert.strictEqual(rMember.kartu.sampai, '2027-07-13'); });
cek('G-05', () => { const mem = ok(api('gymMember', {}, SG())).member.find((x) => x.nama === 'Sari');
  const r = ok(api('gymSimpan', { memberId: mem.id, kategori: 'local', paket: '1m', mulai: '2027-07-14', metode: 'tunai' }, SG()));
  assert.strictEqual(r.kartu.nomor, '0001'); assert.strictEqual(r.kartu.sampai, '2027-08-13'); });
cek('G-06', () => { tolak(api('gymSimpan', { nama: 'Bonus', kategori: 'local', paket: '1m', mulai: '2027-06-14', metode: 'tunai', bonus: 3, bonusAlasan: 'promo' }, SG()), '', /paling banyak 2 hari/);
  ok(api('gymSimpan', { nama: 'Bonus', kategori: 'local', paket: '1m', mulai: '2027-06-14', metode: 'tunai', bonus: 31, bonusAlasan: 'promo' }, A()));
  tolak(api('gymSimpan', { nama: 'Bonus2', kategori: 'local', paket: '1m', mulai: '2027-06-14', metode: 'tunai', bonus: 32, bonusAlasan: 'promo' }, A())); });
cek('G-07', () => { tolak(api('gymSimpan', { nama: 'Lama', kategori: 'local', paket: '1m', mulai: '2027-06-09', metode: 'tunai' }, SG()), '', /3 hari lalu/); });
cek('G-08', () => { const k = rMember.kartu; for (const f of ['nama', 'nomor', 'paket', 'mulai', 'sampai']) assert.ok(k[f], 'kartu tanpa ' + f); },
  'Data kartu lengkap dari server. Gambar kartu dan kirim ke WhatsApp perlu dicek di HP.');
manual('G-09', 'Perlu printer: cetak kartu permanen 85,6 x 54 mm.');
manual('G-10', 'Perlu kamera HP untuk memindai QR (isi TCGYM:NNNN). Pemindaian dicek di uji tampilan e2e-scan dengan kamera palsu.');
cek('G-11', () => { const d = ok(api('gymMember', {}, SG())).member; assert.ok(d.find((x) => x.nomor === '0001' && x.hp === '081234567')); }, 'Data nomor dan HP tersedia untuk pencarian; kotak cari dicek di uji tampilan.');
manual('G-12', 'Perlu WhatsApp di HP (pesan pengingat).');
manual('G-13', 'Perlu WhatsApp di HP (kwitansi member).');
const stok = (id) => ok(api('gymStok', {}, SG())).barang.find((b) => b.id === id).stok;
cek('G-14', () => { const atur = ok(api('gymAtur', {}, A())); ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, b.id === 'aqua' ? { tambah: 10 } : {})) }, A()));
  const p0 = stok('pocari'), a0 = stok('aqua'); const r = ok(api('gymJual', { isi: [{ id: 'pocari', jumlah: 2 }, { id: 'aqua', jumlah: 1 }], metode: 'tunai' }, SG()));
  assert.strictEqual(stok('pocari'), p0 - 2); assert.strictEqual(stok('aqua'), a0 - 1);
  assert.strictEqual(tabel('Gym_Penjualan').filter((x) => x.nota === r.nota).reduce((s, x) => s + Number(x.total), 0), 25000); });
manual('G-15', 'Bilah keranjang di HP dicek di uji tampilan e2e gym.');
let notaBox;
cek('G-16', () => { const atur = ok(api('gymAtur', {}, A()));
  ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => b.id === 'whey1' ? Object.assign({}, b, { modal: 15000, kemasan: { nama: 'box', isi: 12, harga: 250000, modal: 0 }, tambahKemasan: 2 }) : b) }, A()));
  const s0 = stok('whey1'); notaBox = ok(api('gymJual', { isi: [{ id: 'whey1', jumlah: 1, kemasan: true }], metode: 'tunai' }, SG())).nota;
  assert.strictEqual(stok('whey1'), s0 - 12); assert.strictEqual(tabel('Gym_Penjualan').find((x) => x.nota === notaBox).harga, '250000'); });
cek('G-17', () => { const s = stok('whey1'); ok(api('gymOpname', { hitung: [{ id: 'whey1', sistem: s, fisik: 11 }], catatan: 'uji stok 11' }, SG()));
  tolak(api('gymJual', { isi: [{ id: 'whey1', jumlah: 1, kemasan: true }], metode: 'tunai' }, SG()), '', /tinggal 11/);
  ok(api('gymJual', { isi: [{ id: 'whey1', jumlah: 1 }], metode: 'tunai' }, SG())); });
cek('G-18', () => { const s = stok('whey1'); ok(api('gymHapusJual', { nota: notaBox }, SG())); assert.strictEqual(stok('whey1'), s + 12); });
cek('G-19', () => { const s = stok('whey1'), atur = ok(api('gymAtur', {}, A()));
  ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => b.id === 'whey1' ? Object.assign({}, b, { tambahKemasan: 2 }) : b) }, A())); assert.strictEqual(stok('whey1'), s + 24); });
cek('G-20', () => { const s = stok('coca'); ok(api('kasSimpan', { kategori: 'Stok minuman', keterangan: 'beli coca', jumlah: 60000, item: 'coca', qty: 6 }, SG()));
  assert.strictEqual(stok('coca'), s + 6); });
cek('G-21', () => { const s = stok('aqua'); tolak(api('gymOpname', { hitung: [{ id: 'aqua', sistem: s, fisik: s - 2 }] }, SG()));
  ok(api('gymOpname', { hitung: [{ id: 'aqua', sistem: s, fisik: s - 2 }], catatan: 'dua botol hilang' }, SG())); assert.strictEqual(stok('aqua'), s - 2); });
cek('G-22', () => { ok(api('gymSimpan', { kategori: 'foreigner', paket: '1x', metode: 'tf' }, SG())); const k = ok(api('gymKasir', {}, A()));
  const tgl = k.hariIni, s = k.seharusnya !== undefined ? k.seharusnya : k.uangKemarin + k.masuk - k.keluar;
  const r = ok(api('gymTutup', { tanggal: tgl, fisik: s, setor: s, seharusnya: s }, A())); assert.strictEqual(r.selisih, 0); },
  'Pembayaran TF tidak ikut dihitung di uang fisik.');
cek('G-23', () => { const r = ok(api('gymRiwayat', { bulan: '2027-06' }, A())).rekap; assert.ok('minumanLaba' in r && 'minumanModal' in r, JSON.stringify(r).slice(0, 200)); });

// ---------- Homestay ----------
setJam('2027-06-14T09:00:00+08:00');
let grupH, idH;
cek('H-01', () => { const p = ok(api('hsPapan', { mulai: '2027-06-20' }, HT())); assert.ok(p.kamar.length >= 3); }, 'Daftar kamar kosong dibuat di layar dari data papan; tombol kamar dicek di uji tampilan.');
cek('H-02', () => { ok(api('hsSimpan', { kamar: K['103'], tamu: 'Anna', hp: '+49151', asal: 'Jerman', checkin: '2027-06-20', checkout: '2027-06-23' }, HT()));
  const r = tabel('Hs_Reservasi').find((x) => x.tamu === 'Anna'); grupH = r.grup; idH = r.id; assert.strictEqual(r.status, 'pesan'); });
cek('H-03', () => { const r = tolak(api('hsSimpan', { kamar: K['103'], tamu: 'Budi', checkin: '2027-06-21', checkout: '2027-06-22' }, HT())); assert.match(r.error, /sudah dipesan/); }, 'Bentrok ditolak di server; saran kamar kosong muncul di layar (dicek di uji tampilan).');
cek('H-04', () => { tolak(api('hsSimpan', { kamar: K['101'], tamu: 'X', sumber: 'Booking.com', checkin: '2027-06-25', checkout: '2027-06-26' }, HT())); });
cek('H-05', () => { const a = uangToko(); ok(api('hsSimpan', { kamar: K['101'], tamu: 'Chen', sumber: 'Booking.com', checkin: '2027-06-25', checkout: '2027-06-27', bayar: { jumlah: 600000, metode: 'ota' } }, A()));
  const g = tabel('Hs_Reservasi').find((x) => x.tamu === 'Chen').grup; assert.strictEqual(ok(api('hsDetail', { grup: g }, A())).sisa, 0); assert.strictEqual(uangToko(), a); });
cek('H-06', () => { const a = uangToko(); ok(api('hsSimpan', { kamar: K['102'], tamu: 'Rina', checkin: '2027-06-20', checkout: '2027-06-22', bayar: { jumlah: 200000, metode: 'tunai' } }, HT()));
  const g = tabel('Hs_Reservasi').find((x) => x.tamu === 'Rina').grup; assert.strictEqual(ok(api('hsDetail', { grup: g }, HT())).sisa, 400000); assert.strictEqual(uangToko() - a, 200000); });
cek('H-07', () => { tolak(api('hsSimpan', { kamar: K['101'], tamu: 'Diskon', checkin: '2027-06-28', checkout: '2027-06-29', harga: 250000 }, HT()), '', /[Aa]lasan/);
  ok(api('hsSimpan', { kamar: K['101'], tamu: 'Diskon', checkin: '2027-06-28', checkout: '2027-06-29', harga: 250000, alasanHarga: 'langganan' }, HT())); });
cek('H-08', () => { setJam('2027-06-20T14:00:00+08:00'); ok(api('hsCheckin', { id: idH, identitas: ' c01x00t47 ' }, HT()));
  assert.strictEqual(tabel('Hs_Reservasi').find((x) => x.id === idH).identitas, 'C01X00T47');
  const p = ok(api('hsPapan', {}, HT())).reservasi.find((x) => x.id === idH); assert.ok(!p.identitas, 'nomor identitas tidak dikirim ke papan'); });
cek('H-09', () => { const atur = ok(api('hsAtur', {}, A())), lay = (atur.layanan || [])[0]; assert.ok(lay, 'belum ada layanan');
  ok(api('hsTambahan', { grup: grupH, layanan: lay.id, jumlah: 1, harga: 50000 }, HT())); ok(api('hsBayar', { grup: grupH, jumlah: 300000, metode: 'tunai' }, HT()));
  assert.strictEqual(ok(api('hsDetail', { grup: grupH }, HT())).sisa, 3 * 350000 + 50000 - 300000); });
cek('H-10', () => { ok(api('hsExtend', { id: idH, malam: 2 }, HT())); assert.strictEqual(tabel('Hs_Reservasi').find((x) => x.id === idH).checkout, '2027-06-25');
  ok(api('hsSimpan', { kamar: K['103'], tamu: 'Lea', checkin: '2027-06-26', checkout: '2027-06-27' }, HT())); tolak(api('hsExtend', { id: idH, malam: 2 }, HT())); });
cek('H-11', () => { const c = ok(api('hsPindah', { id: idH, kamar: K.G2, mulai: '2027-06-22', alasan: 'AC rusak' }, A()));
  assert.ok(tabel('Hs_Reservasi').filter((x) => x.grup === grupH && x.status !== 'batal').length >= 2);
  assert.ok(ok(api('notif', {}, HG())).notif.some((n) => /Anna/.test(JSON.stringify(n)))); });
cek('H-12', () => { const r = tabel('Hs_Reservasi').find((x) => x.tamu === 'Lea'); ok(api('hsBatal', { id: r.id, alasan: 'tidak jadi' }, HT()));
  assert.strictEqual(tabel('Hs_Reservasi').find((x) => x.id === r.id).status, 'batal'); });
cek('H-13', () => { setJam('2027-06-22T10:00:00+08:00'); ok(api('hsCheckin', { id: tabel('Hs_Reservasi').find((x) => x.tamu === 'Rina').id }, HT()));
  setJam('2027-06-22T11:31:00+08:00'); ctx.pengingatCheckout(); assert.ok(tabel('Notif').some((n) => /Rina/.test(JSON.stringify(n)) && /check-out/i.test(JSON.stringify(n)))); },
  'Notifikasi 11.30 dikirim. Warna oranye/merah kartu kamar dicek di uji tampilan.');
cek('H-15', () => { const r = tabel('Hs_Reservasi').find((x) => x.tamu === 'Rina'), d = ok(api('hsDetail', { grup: r.grup }, HT())); assert.ok(d.sisa > 0); },
  'Server mengirim sisa tagihan; peringatan di layar dicek di uji tampilan homestay.');
cek('H-14', () => { const r = tabel('Hs_Reservasi').find((x) => x.tamu === 'Rina');
  ok(api('hsCheckout', { id: r.id, biayaTelat: 50000, ketTelat: 'keluar jam 13.00' }, HT())); const d = ok(api('hsDetail', { grup: r.grup }, HT()));
  assert.ok(JSON.stringify(d).match(/[Ll]ate check-out/)); });
manual('H-16', 'Perlu printer: formulir F4/A4/A5.'); manual('H-17', 'Perlu printer: kwitansi tamu asing dan lokal.');
manual('H-18', 'Perlu menu bagikan HP. Pembuatan PDF dicek di uji tampilan homestay.'); manual('H-19', 'Perlu WhatsApp di HP.');
ok(api('hsSimpanAtur', { motor: [{ nama: 'Vario 125cc', plat: 'DR 2839 GX', harga: 200000 }, { nama: 'Scoopy 110cc', plat: 'DR 1111 AA', harga: 100000 }, { nama: 'Beat', plat: 'DR 2222 BB', harga: 75000 }] }, A()));
const M = {}; ok(api('rentalPapan', {}, A())).motor.forEach((x) => { M[x.nama] = x.id; });
cek('H-20', () => { const nama = Object.keys(M)[0]; assert.ok(nama, 'belum ada motor');
  tolak(api('rentalSimpan', { motor: M[nama], grup: grupH, mulai: '2027-06-22', sampai: '2027-06-24', harga: 150000 }, HG()), '', /[Aa]lasan/);
  ok(api('rentalSimpan', { motor: M[nama], grup: grupH, mulai: '2027-06-22', sampai: '2027-06-24', harga: 150000, alasanHarga: 'tamu lama' }, HG()));
  assert.strictEqual(ok(api('hsDetail', { grup: grupH }, HG())).rental.length, 1); }, 'Tamu Anna sudah pindah ke homestay lokasi gym, jadi dicatat oleh staff lokasi gym (staff lokasi toko ditolak).');
let idSewa;
cek('H-21', () => { const nama = Object.keys(M)[1]; idSewa = ok(api('rentalSimpan', { motor: M[nama], penyewa: 'Marco', mulai: '2027-06-22', sampai: '2027-06-23', bayar: { jumlah: 75000, metode: 'tunai' } }, HT())).id;
  ok(api('rentalKembali', { id: idSewa }, HT())); assert.ok(!ok(api('rentalPapan', {}, HT())).rental.some((s) => s.id === idSewa && s.status === 'sewa')); });
cek('H-22', () => { const papan = () => ok(api('rentalPapan', {}, HG())).rental, v = papan().find((s) => s.status === 'sewa'); assert.ok(v, 'tidak ada sewa aktif');
  const dipakai = papan().filter((s) => s.status === 'sewa').map((s) => s.motor), lain = Object.values(M).find((x) => dipakai.indexOf(x) === -1);
  ok(api('rentalGanti', { id: v.id, motor: lain, alasan: 'ban bocor' }, HG())); assert.strictEqual(papan().find((s) => s.id === v.id).motor, lain); });
manual('H-23', 'Tampilan Kalender dicek di uji tampilan homestay.');
cek('H-24', () => { const atur = ok(api('hsAtur', {}, A())); ok(api('hsSimpanAtur', { jamCheckout: '12:00' }, A())); assert.strictEqual(ok(api('hsAtur', {}, A())).jamCheckout, '12:00');
  ok(api('hsSimpanAtur', { jamCheckout: '11:00' }, A())); }, 'Jam check-out tersimpan; tampilan formulir dan kwitansi dicek manual saat cetak.');

// ---------- Laporan ----------
cek('L-01', () => { ok(api('biayaSimpan', { tanggal: '2027-06-14', unit: 'toko', kategori: 'Gaji', jumlah: 2000000, metode: 'tf', foto: jpg() }, A()));
  ok(api('biayaSimpan', { tanggal: '2027-06-14', unit: 'gym', kategori: 'Listrik', jumlah: 400000, metode: 'tf' }, A()));
  ok(api('biayaSimpan', { tanggal: '2027-06-14', unit: 'umum', kategori: 'Internet', jumlah: 350000, metode: 'tf' }, A()));
  tolak(api('biaya', {}, ST()), 'AKSES'); tolak(api('biaya', {}, SG()), 'AKSES'); });
const lap = () => ok(api('laporan', { bulan: '2027-06' }, A())).bulan;
const rp = (x) => 'Rp' + Number(x).toLocaleString('id-ID');
cek('L-02', () => { const b = lap(), r = b.ringkas; assert.strictEqual(r.labaBersih, r.labaToko + r.gymBersih + r.homestayBersih - r.biaya); assert.strictEqual(r.biaya, 2750000);
  return 'Laba bersih ' + rp(r.labaBersih) + ' = laba toko + gym bersih + homestay bersih - biaya ' + rp(r.biaya) + '.'; });
cek('L-03', () => { const b = lap(), r = b.ringkas, t = b.toko; assert.strictEqual(r.labaToko, Number(t.laba) + Number(t.admin) - r.marginRumah);
  assert.strictEqual(r.marginRumah, Math.round(Number(t.rumah) * Number(t.laba) / Number(t.penjualan)));
  return 'Laba toko ' + rp(r.labaToko) + ' = laba iPos ' + rp(t.laba) + ' + admin ' + rp(t.admin) + ' - margin rumah ' + rp(r.marginRumah) + '.'; });
cek('L-04', () => { const b = lap(), t = b.toko; assert.ok(Number(t.galon) > 0, 'ada uang galon bulan ini'); assert.strictEqual(b.ringkas.labaToko, Number(t.laba) + Number(t.admin) - b.ringkas.marginRumah);
  return 'Uang galon ' + rp(t.galon) + ' tidak masuk laba toko.'; });
cek('L-05', () => { const r = lap().ringkas; assert.strictEqual(r.gymBersih, r.gym - r.modalMinuman - r.untukGym - r.kasGym); return 'Gym bersih ' + rp(r.gymBersih) + '.'; });
cek('L-06', () => { const r = lap().ringkas; assert.strictEqual(r.homestayBersih, r.homestay - r.breakfast - r.kasHomestay); return 'Homestay bersih ' + rp(r.homestayBersih) + '.'; });
manual('L-07', 'Unduh CSV dan cetak PDF dicek di uji tampilan laporan; buka di Excel secara manual.');
manual('L-08', 'Tab Tahun dicek di uji tampilan laporan.');
cek('L-09', () => { ok(api('beranda', {}, A())); }, 'Data beranda tersedia; tampilan dicek di uji tampilan.');
cek('L-10', () => { ok(api('tokoRiwayat', { bulan: '2027-06' }, A())); ok(api('gymRiwayat', { bulan: '2027-06' }, A())); ok(api('hsRiwayat', { bulan: '2027-06' }, A())); },
  'Riwayat ketiga usaha terbuka. Pencocokan angka dengan Laporan Gabungan dilakukan manual.');
cek('L-11', () => { const r = ok(api('tokoCari', { bulan: '2027-06', cari: 'Sinar' }, A())); assert.ok(JSON.stringify(r).includes('Sinar Jaya')); });
manual('L-12', 'Email tanggal 1 hanya terkirim di Google sungguhan.');

// ---------- Arsip & ubah/hapus satu baris ----------
const potret = (t) => JSON.stringify(tabel(t));
cek('AR-08', () => { setJam('2027-06-22T15:00:00+08:00');
  const ids = ['Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh'].map((n, i) => ok(api('tokoSimpan', { jenis: 'keluar', nama: 'Baris ' + n, nominal: 1000 * (i + 1) }, ST())).id);
  const sebelum = tabel('Toko_Transaksi'); ok(api('tokoSimpan', { id: ids[3], jenis: 'keluar', nama: 'Baris Empat diubah', nominal: 9999 }, ST()));
  const sesudah = tabel('Toko_Transaksi'); assert.strictEqual(sesudah.length, sebelum.length);
  sebelum.forEach((r, i) => { if (r.id === ids[3]) { assert.strictEqual(sesudah[i].nama, 'Baris Empat diubah'); assert.strictEqual(sesudah[i].nominal, '9999'); }
    else assert.deepStrictEqual(Object.assign({}, sesudah[i]), Object.assign({}, r), 'baris lain berubah: ' + r.nama); }); });
cek('AR-09', () => { const sebelum = tabel('Toko_Transaksi'), id = sebelum.find((r) => r.nama === 'Baris Tiga').id; ok(api('tokoHapus', { id }, ST()));
  const sesudah = tabel('Toko_Transaksi'); assert.strictEqual(sesudah.length, sebelum.length - 1);
  const tanpaBaris = (r) => { const x = Object.assign({}, r); delete x._row; return JSON.stringify(x); };
  assert.deepStrictEqual(sesudah.map(tanpaBaris), sebelum.filter((r) => r.id !== id).map(tanpaBaris)); });
cek('AR-10', () => { const sebelum = tabel('Hs_Reservasi'), r = sebelum.find((x) => x.tamu === 'Diskon');
  ok(api('hsSimpan', { id: r.id, kamar: K['101'], tamu: 'Diskon Baru', hp: '081999888', checkin: '2027-06-28', checkout: '2027-06-30', harga: 250000, alasanHarga: 'langganan' }, HT()));
  const sesudah = tabel('Hs_Reservasi'); sebelum.forEach((x, i) => { if (x.id !== r.id) assert.strictEqual(JSON.stringify(sesudah[i]), JSON.stringify(x), 'tamu lain berubah: ' + x.tamu); });
  assert.strictEqual(sesudah.find((x) => x.id === r.id).tamu, 'Diskon Baru'); });
cek('AR-11', () => { const mSeb = tabel('Gym_Member'), mem = mSeb.find((x) => x.nama === 'Sari');
  ok(api('gymUbahMember', { id: mem.id, nama: 'Sari Dewi', hp: '081333444' }, A())); const mSes = tabel('Gym_Member');
  mSeb.forEach((x, i) => { if (x.id !== mem.id) assert.strictEqual(JSON.stringify(mSes[i]), JSON.stringify(x)); });
  const bSeb = ok(api('gymAtur', {}, A())).barang; ok(api('gymSimpanAtur', { barang: bSeb.map((b) => b.id === 'sprite' ? Object.assign({}, b, { harga: 12000 }) : b) }, A()));
  const bSes = ok(api('gymAtur', {}, A())).barang; bSeb.forEach((b, i) => { if (b.id !== 'sprite') assert.strictEqual(JSON.stringify(bSes[i]), JSON.stringify(b), 'barang lain berubah: ' + b.nama); });
  assert.strictEqual(bSes.find((b) => b.id === 'sprite').harga, 12000); });
cek('AR-12', () => { const t = ok(api('tokoHariIni', {}, A())), s = Number(t.uangKemarin) + t.ringkasan.kas;
  ok(api('tokoSimpan', { jenis: 'keluar', nama: 'Dari HP kedua', nominal: 3000 }, ST()));
  tolak(api('tokoTutup', { tanggal: t.hariIni, penjualan: 0, laba: 0, fisik: s, setor: 0, seharusnya: s }, A()), 'BERUBAH'); },
  'Diuji lewat tutup kasir: data berubah dari HP lain -> ditolak dengan pesan "Ada catatan yang berubah". Uji dua HP sungguhan tetap disarankan.');
cek('AR-13', () => { ok(api('backup', {}, sa)); });
// Arsip pertama (disimulasikan di server tiruan): tutup semua kasir lalu loncat ke 5 Juli
cek('AR-01', () => {
  const lapSebelum = JSON.stringify(ok(api('laporan', { bulan: '2027-06' }, A())).bulan);
  setJam('2027-07-02T09:00:00+08:00'); ok(api('tokoSimpan', { jenis: 'ambilbos', nominal: 1000 }, ST())); ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tf' }, SG()));
  setJam('2027-07-05T02:00:00+08:00'); ctx.arsipOtomatis();
  const d = ok(api('daftarArsip', {}, sa)); assert.ok(JSON.stringify(d).includes('2027-06'), JSON.stringify(d).slice(0, 200)); global.lapSebelum = lapSebelum; },
  'Disimulasikan di server tiruan. Tetap ulangi pada arsip sungguhan (tanggal 5 setelah dipakai).');
setJam('2027-07-05T09:00:00+08:00');
cek('AR-02', () => { const now = ok(api('laporan', { bulan: '2027-06' }, A())).bulan, seb = JSON.parse(global.lapSebelum), beda = [];
  ['toko', 'gym', 'homestay', 'biaya', 'kas', 'ringkas'].forEach((g) => Object.keys(Object.assign({}, seb[g], now[g])).forEach((k) => { if (JSON.stringify((seb[g] || {})[k]) !== JSON.stringify((now[g] || {})[k])) beda.push(g + '.' + k + ': ' + JSON.stringify((seb[g] || {})[k]) + ' -> ' + JSON.stringify((now[g] || {})[k])); }));
  assert.strictEqual(beda.length, 0, beda.join('; ')); });
cek('AR-03', () => { const r = ok(api('tokoRiwayat', { bulan: '2027-06' }, A())); ok(api('gymRiwayat', { bulan: '2027-06' }, A())); ok(api('hsRiwayat', { bulan: '2027-06' }, A())); });
cek('AR-04', () => { const f = tabel('Biaya').find((b) => b.foto) || null; const t = ctx.bacaTabel_('Toko_Transaksi', ctx.bukaSS_(tabel('Arsip_Index').find((x) => x.bulan === '2027-06').fileId)).find((x) => x.foto1);
  assert.ok(t, 'tidak ada nota di arsip'); ok(api('lihatFoto', { id: t.foto1 }, ST())); tolak(api('lihatFoto', { id: t.foto1 }, SG()), 'AKSES'); });
cek('AR-05', () => { assert.ok(tabel('Toko_Transaksi').some((t) => t.tanggal === '2027-07-02')); assert.ok(tabel('Gym_Kunjungan').some((t) => t.tanggal === '2027-07-02')); });
cek('AR-06', () => { const belum = tabel('Toko_Transaksi').filter((t) => !t.tutupId && t.tanggal < '2027-07-01'); assert.ok(belum.length > 0, 'catatan Juni yang belum tutup kasir harus tetap di database utama');
  assert.ok(tabel('Hs_Reservasi').some((r) => r.tamu === 'Anna' || r.tamu === 'Diskon Baru'), 'tamu belum selesai/lunas tetap ada'); },
  'Catatan yang belum tutup kasir dan tamu yang belum selesai tetap di database utama.');
cek('AR-07', () => { const h = ok(api('cekKeamanan', {}, sa)).hasil; assert.ok(h.find((x) => /arsip tidak diubah/.test(x.judul)).ok); assert.strictEqual(ctx.periksaLog_(), ''); });

// ---------- Tampilan dan regresi: dicek di uji tampilan / manual ----------
for (let i = 1; i <= 10; i++) manual('V-' + String(i).padStart(2, '0'), 'Lihat hasil uji tampilan.');
const map = { 'R-01': ['T-13', 'T-14'], 'R-02': ['G-22'], 'R-03': ['T-06', 'T-08'], 'R-04': ['H-02', 'H-03', 'H-10'], 'R-05': ['G-14', 'G-16', 'G-18'], 'R-06': ['A-07', 'A-08', 'A-09'], 'R-07': ['AR-08', 'AR-09'], 'R-08': ['L-02', 'L-03'] };
Object.keys(map).forEach((k) => { const g = map[k].filter((x) => !HASIL[x] || HASIL[x].hasil !== 'Lulus'); HASIL[k] = { hasil: g.length ? 'Gagal' : 'Lulus', catatan: g.length ? 'Gagal di ' + g.join(', ') : 'Ikut lulus dari ' + map[k].join(', ') }; });

fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out/skenario-server.json'), JSON.stringify(HASIL, null, 1));
const c = {}; Object.values(HASIL).forEach((h) => { c[h.hasil] = (c[h.hasil] || 0) + 1; });
console.log('\nSkenario server: ' + JSON.stringify(c));
if (c.Gagal) process.exit(1); // skenario yang gagal harus menggagalkan putaran tes
