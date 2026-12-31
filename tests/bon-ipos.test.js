'use strict';
// Bon lewat iPos (pilihan B): bon baru dan pelunasan dicatat sebagai total dari iPos tanpa nama; aplikasi menyimpan saldo bon iPos
// berjalan; Opname bon mencocokkannya dengan total sisa piutang di laporan iPos.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-03-10T10:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 300)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RS = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RS) }, sa));
const K = {}, T = {};
[['adm.toko', { role: 'admin', unit: ['toko'] }], ['staf.toko', { role: 'stafftoko', lokasi: 'toko' }], ['staf.gym', { role: 'staffgym', lokasi: 'gym' }]].forEach(([u, o]) => {
  const r = ok(api('buatAkun', Object.assign({ username: u, nama: u }, o), sa)); K[u] = kunci('Sandi' + u + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[u] }));
});
const masuk = () => Object.keys(K).forEach((u) => { T[u] = ok(api('masuk', { username: u, kunci: K[u] })).token; });
masuk();
const staf = () => T['staf.toko'], adm = () => T['adm.toko'];
const saldo = () => ok(api('tokoBon', {}, staf())).bonIpos.saldo;
let idBon, idBayar;

cek('bon baru total iPos: tanpa nama, tidak membuat pelanggan, saldo bon iPos bertambah, uang yang seharusnya di laci berkurang', () => {
  assert.strictEqual(saldo(), 0);
  idBon = ok(api('tokoSimpan', { jenis: 'bon', ipos: true, nominal: 150000 }, staf())).id;
  const t = tabel('Toko_Transaksi').find((x) => x.id === idBon);
  assert.deepStrictEqual([t.cara, t.nama, t.nominal], ['ipos', 'Bon baru (total iPos)', '150000']);
  assert.strictEqual(tabel('Toko_Pelanggan').length, 0, 'tidak ada pelanggan bernama');
  assert.strictEqual(saldo(), 150000);
  assert.strictEqual(ok(api('tokoHariIni', {}, adm())).ringkasan.kas, -150000);
  assert.ok(tabel('Log').some((l) => l.aksi === 'TOKO_CATAT' && /Bon baru \(total iPos\)/.test(l.rincian)));
});
cek('pelunasan total iPos: tunai masuk laci, transfer tidak; saldo berkurang', () => {
  idBayar = ok(api('tokoSimpan', { jenis: 'bayarbon', ipos: true, nominal: 50000, metode: 'tunai' }, staf())).id;
  ok(api('tokoSimpan', { jenis: 'bayarbon', ipos: true, nominal: 20000, metode: 'tf' }, staf()));
  assert.strictEqual(saldo(), 80000);
  assert.strictEqual(ok(api('tokoHariIni', {}, adm())).ringkasan.kas, -150000 + 50000);
  const b = ok(api('tokoBon', {}, staf())).bonIpos; assert.deepStrictEqual(b.bulanIni, { bon: 150000, bayar: 70000 });
});
cek('ubah dan hapus mengikuti saldo; jenis bon (iPos / atas nama) tidak bisa ditukar', () => {
  ok(api('tokoSimpan', { id: idBon, jenis: 'bon', ipos: true, nominal: 120000 }, staf())); assert.strictEqual(saldo(), 50000);
  tolak(api('tokoSimpan', { id: idBon, jenis: 'bon', nama: 'Pak Budi', nominal: 120000 }, staf()), '', /tidak bisa diubah/);
  ok(api('tokoHapus', { id: idBayar }, staf())); assert.strictEqual(saldo(), 100000);
  // Bon atas nama (bon lama) tetap bisa dan tidak menyentuh saldo iPos
  ok(api('tokoSimpan', { jenis: 'bon', nama: 'Bu Lama', nominal: 30000 }, staf()));
  assert.strictEqual(saldo(), 100000);
  const d = ok(api('tokoBon', {}, staf())); assert.deepStrictEqual(d.pelanggan.map((p) => p.nama), ['Bu Lama']);
});
cek('opname bon pertama = saldo awal (tanpa penjelasan); berikutnya selisih wajib dijelaskan; layar basi ditolak', () => {
  const r = ok(api('tokoOpnameBon', { ipos: 2500000, sistem: 100000 }, staf())); assert.ok(r.pertama);
  assert.strictEqual(saldo(), 2500000);
  const o = tabel('Toko_Opname').find((x) => x.item === 'bonipos');
  assert.deepStrictEqual([o.sistem, o.fisik, o.selisih, o.catatan], ['100000', '2500000', '2400000', 'Saldo awal']);
  ok(api('tokoSimpan', { jenis: 'bon', ipos: true, nominal: 40000 }, staf())); // 2.540.000
  tolak(api('tokoOpnameBon', { ipos: 2500000, sistem: 2500000, catatan: 'x' }, staf()), 'BERUBAH');
  tolak(api('tokoOpnameBon', { ipos: 2500000, sistem: 2540000 }, staf()), '', /Penjelasan selisih/);
  const r2 = ok(api('tokoOpnameBon', { ipos: 2500000, sistem: 2540000, catatan: 'Pelunasan Pak Budi 40rb lupa dicatat' }, staf()));
  assert.strictEqual(r2.selisih, -40000); assert.strictEqual(saldo(), 2500000);
  const cocok = ok(api('tokoOpnameBon', { ipos: 2500000, sistem: 2500000 }, staf())); assert.strictEqual(cocok.selisih, 0);
  const b = ok(api('tokoBon', {}, staf())).bonIpos;
  assert.strictEqual(b.opname.length, 3); assert.strictEqual(b.opname[1].catatan, 'Pelunasan Pak Budi 40rb lupa dicatat'); assert.strictEqual(b.tanggal, '2027-03-10');
  assert.ok(tabel('Log').some((l) => l.aksi === 'TOKO_OPNAME_BON' && /selisih -Rp40\.000/.test(l.rincian)));
  // Riwayat opname galon tidak tercampur
  assert.ok(ok(api('tokoStok', {}, staf())).opname.every((x) => x.nama !== 'Bon pelanggan (iPos)'));
  // Staff gym tidak boleh
  tolak(api('tokoOpnameBon', { ipos: 1, sistem: 2500000 }, T['staf.gym']), 'AKSES');
});
cek('tutup kasir dengan bon dan pelunasan iPos: PAS kalau uang fisik = penjualan iPos (termasuk kredit) - bon + pelunasan tunai', () => {
  const h = ok(api('tokoHariIni', {}, adm()));
  // Penjualan iPos 1.000.000 (termasuk kredit 160.000), pelunasan tunai 50.000 sudah dihapus; tersisa: bon 120.000 + 40.000, bon lama Bu Lama 30.000
  const s = h.uangKemarin + 1000000 + h.ringkasan.kas;
  assert.strictEqual(h.ringkasan.kas, -120000 - 40000 - 30000);
  const r = ok(api('tokoTutup', { tanggal: '2027-03-10', penjualan: 1000000, laba: 100000, fisik: s, setor: 0, seharusnya: s }, adm()));
  assert.strictEqual(r.selisih, 0);
});
cek('beranda menampilkan saldo bon iPos dan tanggal opname; Kosongkan data latihan mengosongkan saldonya', () => {
  const B = ok(api('beranda', {}, adm())); assert.deepStrictEqual(B.hariIni.toko.bonIpos, { saldo: 2500000, tanggal: '2027-03-10' });
  ok(api('konfirmasi', { kunci: KB }, sa));
  ok(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, sa));
  masuk(); assert.strictEqual(saldo(), 0);
  assert.strictEqual(ok(api('tokoBon', {}, staf())).bonIpos.tanggal, '');
});
console.log(n + ' pengujian bon iPos lulus');
