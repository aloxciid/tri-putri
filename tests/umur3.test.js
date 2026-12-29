'use strict';
// Beranda member gym, hapus otomatis data tidak aktif 1.000 hari (member gym dan pelanggan bon lunas), nomor kartu tidak dipakai ulang,
// dan batas 50.000 karakter per sel.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2030-03-04T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));
const AKUN = { admin: { role: 'admin' }, admintoko: { role: 'admin', unit: ['toko'] }, admingym: { role: 'admin', unit: ['gym'] }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masuk();

const hari = ctx.hariIni_(), geser = (h) => ctx.geserHari_(hari, h);
const M = (i, sampai, dibuat, nama) => ({ id: 'M' + String(i).padStart(9, '0'), nama: nama || 'Member ' + i, kategori: 'local', hp: '0813' + String(100000 + i), sampai, catatan: '',
  dibuat: (dibuat || '2026-01-01') + 'T10:00:00', diubah: '', nomor: String(i).padStart(4, '0') });

cek('Beranda: jumlah member aktif dan 5 yang paling cepat berakhir (urut tanggal), hanya untuk admin yang memegang gym', () => {
  ctx.tambahBaris_('Gym_Member', [M(1, geser(20)), M(2, geser(2), null, 'Andi'), M(3, geser(0), null, 'Budi'), M(4, geser(6)), M(5, geser(40)), M(6, geser(9)), M(7, geser(-1)), M(8, geser(4))]);
  const b = ok(api('beranda', {}, T.admin)), g = b.hariIni.gym.member;
  assert.strictEqual(g.aktif, 7); assert.strictEqual(g.segera, 4); // sisa <= 7 hari: Budi (1), Andi (3), Member 8 (5), Member 4 (7)
  assert.deepStrictEqual([...g.terdekat.map((x) => x.nama)], ['Budi', 'Andi', 'Member 8', 'Member 4', 'Member 6']);
  assert.deepStrictEqual(g.terdekat.map((x) => x.sisa), [1, 3, 5, 7, 10]);
  assert.strictEqual(g.terdekat[0].nomor, '0003'); assert.ok(g.terdekat[0].sampai && g.terdekat[0].kategoriNama);
  assert.ok(ok(api('beranda', {}, T.admingym)).hariIni.gym.member);
  assert.ok(!ok(api('beranda', {}, T.admintoko)).hariIni.gym, 'admin toko tidak melihat member gym');
  tolak(api('beranda', {}, T.gym), 'AKSES');
});

cek('hapus otomatis: hanya yang tidak aktif > 1.000 hari, tanpa catatan di database utama; salinan di file arsip; dicatat di log', () => {
  const lama = geser(-1001), pas = ctx.geserHari_('2030-04-05', -1000); // arsip berjalan 5 April
  ctx.tambahBaris_('Gym_Member', [
    M(20, lama, '2026-01-01', 'Lama Hapus A'), M(21, lama, '2026-01-01', 'Lama Hapus B'),
    M(22, pas, '2026-01-01', 'Pas 1000 Hari'),                // tepat 1.000 hari: belum
    M(23, '', '2026-02-01', 'Tanpa Paket Lama'),              // tidak pernah punya paket, didaftarkan > 1.000 hari lalu
    M(24, lama, '2026-01-01', 'Masih Ada Tagihan'),           // paket belum dibayar masih di database utama
    M(99, lama, '2026-01-01', 'Nomor Terbesar')]);
  ctx.tambahBaris_('Gym_Kunjungan', [{ id: 'K1', tanggal: lama, nama: 'Masih Ada Tagihan', kategori: 'local', paket: '1m', paketNama: '1 bulan', harga: '150000', metode: 'tunai', status: 'belum',
    dibayar: '', mulai: lama, sampai: lama, bonus: '0', bonusAlasan: '', memberId: 'M000000024', sebelum: '', catatan: '', oleh: 'U', olehNama: 'Uji', dibuat: lama + 'T10:00:00', diubah: '', tutup: '' }]);
  // Belum ada file arsip: tidak dihapus (salinannya belum punya tempat)
  assert.strictEqual(JSON.stringify(ctx.hapusDataLama_(ctx.SISTEM)), '{"member":0,"pelanggan":0}');
  assert.ok(tabel('Gym_Member').some((x) => x.nama === 'Lama Hapus A'));
  // Ada catatan bulan lalu -> arsip otomatis tanggal 5 sekaligus menghapus
  ctx.tambahBaris_('Toko_Transaksi', [{ id: 'TX1', tanggal: hari, jenis: 'transfer', nama: '', bank: 'BRI', nominal: '1000', admin: '0', gratis: 'bos', metode: 'tunai', cara: '', item: '', jumlah: '',
    foto1: '', foto2: '', catatan: '', tutupId: 'TUTUP1', oleh: 'U', olehNama: 'Uji', dibuat: hari + 'T10:00:00', diubah: '' }]);
  gas.setSekarang('2030-04-05T08:00:00+08:00');
  ctx.arsipOtomatis();
  const sisa = tabel('Gym_Member').map((x) => x.nama);
  ['Lama Hapus A', 'Lama Hapus B', 'Tanpa Paket Lama', 'Nomor Terbesar'].forEach((x) => assert.ok(!sisa.includes(x), x + ' seharusnya terhapus'));
  ['Pas 1000 Hari', 'Masih Ada Tagihan', 'Budi', 'Member 7'].forEach((x) => assert.ok(sisa.includes(x), x + ' seharusnya tetap'));
  const idx = tabel('Arsip_Index').find((x) => x.bulan === '2030-03'), ss = ctx.bukaSS_(idx.fileId);
  assert.deepStrictEqual([...ctx.bacaTabel_('Gym_Member', ss).map((x) => x.nama)].sort(), ['Lama Hapus A', 'Lama Hapus B', 'Nomor Terbesar', 'Tanpa Paket Lama']);
  assert.strictEqual(ctx.bacaTabel_('Gym_Member', ss).find((x) => x.nama === 'Nomor Terbesar').hp, '0813100099');
  assert.ok(tabel('Log').some((x) => x.aksi === 'HAPUS_DATA_LAMA' && /4 member gym/.test(x.rincian) && /Arsip_2030-03/.test(x.rincian)));
  // Sidik arsip tidak berubah karena sheet tambahan ini; Cek Keamanan tetap aman
  assert.strictEqual(idx.sidik, ctx.sidikArsip_(ss));
});

cek('nomor kartu member yang dihapus (0099) tidak dipakai lagi oleh member baru', () => {
  masuk();
  const r = ok(api('gymSimpan', { nama: 'Member Baru Sesudah Hapus', kategori: 'local', paket: '1m', mulai: ctx.hariIni_(), metode: 'tunai' }, T.gym));
  assert.strictEqual(r.kartu.nomor, '0100');
  const r2 = ok(api('gymSimpan', { nama: 'Member Baru Kedua', kategori: 'local', paket: '1m', mulai: ctx.hariIni_(), metode: 'tunai' }, T.gym));
  assert.strictEqual(r2.kartu.nomor, '0101');
});

cek('pelanggan bon: yang lunas dan tidak aktif > 1.000 hari dihapus (salinan di arsip); yang masih punya bon atau ada catatan tetap', () => {
  const lama = ctx.geserHari_(ctx.hariIni_(), -1100) + 'T10:00:00';
  ctx.tambahBaris_('Toko_Pelanggan', [
    { id: 'P1', nama: 'Lunas Lama', saldo: '0', diubah: lama, grup: '' },
    { id: 'P2', nama: 'Tamu X (kamar 3)', saldo: '0', diubah: lama, grup: 'G123' },
    { id: 'P3', nama: 'Masih Utang', saldo: '50000', diubah: lama, grup: '' },
    { id: 'P4', nama: 'Lunas Baru', saldo: '0', diubah: ctx.sekarangIso_(), grup: '' },
    { id: 'P5', nama: 'Ada Catatan Terbuka', saldo: '0', diubah: lama, grup: '' }]);
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Ada Catatan Terbuka', nominal: 1000 }, T.toko)); ok(api('tokoSimpan', { jenis: 'bayarbon', nama: 'Ada Catatan Terbuka', nominal: 1000, metode: 'tunai' }, T.toko));
  const h = ctx.hapusDataLama_(ctx.SISTEM);
  assert.strictEqual(h.pelanggan, 2);
  const sisa = tabel('Toko_Pelanggan').map((x) => x.nama);
  assert.ok(!sisa.includes('Lunas Lama') && !sisa.includes('Tamu X (kamar 3)'));
  assert.ok(sisa.includes('Masih Utang') && sisa.includes('Lunas Baru') && sisa.includes('Ada Catatan Terbuka'));
  const idx = tabel('Arsip_Index').sort((a, b) => (a.bulan < b.bulan ? 1 : -1))[0];
  assert.deepStrictEqual([...ctx.bacaTabel_('Toko_Pelanggan', ctx.bukaSS_(idx.fileId)).map((x) => x.nama)].sort(), ['Lunas Lama', 'Tamu X (kamar 3)']);
  // Orang itu berbelanja bon lagi: dibuat pelanggan baru dengan namanya
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Lunas Lama', nominal: 20000 }, T.toko));
  assert.strictEqual(tabel('Toko_Pelanggan').filter((x) => x.nama === 'Lunas Lama').length, 1);
  // Dijalankan lagi: tidak ada yang dobel di arsip, tidak ada yang terhapus lagi
  assert.strictEqual(JSON.stringify(ctx.hapusDataLama_(ctx.SISTEM)), '{"member":0,"pelanggan":0}');
});

cek('salinan arsip tidak sama -> tidak ada yang dihapus', () => {
  ctx.tambahBaris_('Gym_Member', [M(150, ctx.geserHari_(ctx.hariIni_(), -1200), '2026-01-01', 'Uji Salinan')]);
  const asli = ctx.tambahBaris_;
  ctx.tambahBaris_ = function (t, rows, ss) { if (ss && t === 'Gym_Member') rows = rows.map((r) => Object.assign({}, r, { hp: 'RUSAK' })); return asli(t, rows, ss); };
  try { assert.throws(() => ctx.hapusDataLama_(ctx.SISTEM), /tidak sama/); } finally { ctx.tambahBaris_ = asli; }
  assert.ok(tabel('Gym_Member').some((x) => x.nama === 'Uji Salinan'));
});

cek('Kosongkan data latihan mengulang nomor kartu dari 0001', () => {
  const m2 = muat(new Date(Date.parse('2026-12-20T09:00:00+08:00')).toISOString());
  m2.ctx.setup();
  m2.ctx.props_().setProperty('GYM_NOMOR', '57');
  assert.strictEqual(m2.ctx.nomorMemberBaru_([]), '0058');
  m2.ctx.aksiKosongkanLatihan_({ konfirmasi: 'KOSONGKAN' }, m2.ctx.SISTEM);
  assert.strictEqual(m2.ctx.nomorMemberBaru_([]), '0001');
});

cek('isian lebih dari 50.000 karakter ditolak dengan pesan jelas (bukan galat server)', () => {
  assert.throws(() => ctx.setAtur_('uji.panjang', 'x'.repeat(50001)), /Isian terlalu panjang untuk disimpan \(Pengaturan, nilai: 50003 karakter/);
  ctx.setAtur_('uji.panjang', 'x'.repeat(49000));
  assert.strictEqual(ctx.ambilAtur_('uji.panjang', '').length, 49000);
});

console.log(n + ' pengujian member Beranda dan hapus data lama lulus');
