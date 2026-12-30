'use strict';
const assert = require('assert'), crypto = require('crypto');
const { muat } = require('./muat');
const T0 = Date.parse('2027-01-05T10:00:00+08:00');
const m = muat(new Date(T0).toISOString()), { ctx, gas, api, kunci, totp } = m;
let jam = T0, n = 0;
const maju = (menit) => { jam += menit * 60000; gas.setSekarang(new Date(jam).toISOString()); };
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak'); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); };
const tabel = (t) => ctx.bacaTabel_(t);

// ---------- Persiapan akun ----------
ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token;
ok(api('konfirmasi', { kunci: KB }, sa));
const rahasia = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasia) }, sa));
const A = {};
['admin', 'stafftoko', 'stafftoko2', 'staffgym'].forEach((nama) => {
  const role = nama.replace(/2$/, ''), username = 'uji.' + nama, r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username, nama: 'Uji ' + nama, role }, sa));
  const k = kunci('sandiUji' + nama + '9', username);
  ok(api('aktivasi', { username, kode: r.kode, kunci: k }));
  A[nama] = { k, t: ok(api('masuk', { username, kunci: k })).token };
});
const staf = A.stafftoko.t, staf2 = A.stafftoko2.t, adm = A.admin.t, gym = A.staffgym.t;
const JPG = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n)]).toString('base64');
const simpan = (d, t) => api('tokoSimpan', d, t || staf);
const hariIni = (t) => ok(api('tokoHariIni', {}, t || staf));

cek('staff gym tidak bisa membuka toko', () => {
  ['tokoHariIni', 'tokoSimpan', 'tokoTutup', 'tokoBon'].forEach((a) => tolak(api(a, {}, gym), 'AKSES'));
  ['tokoRiwayat', 'tokoAtur', 'tokoBukaUlang', 'tokoSimpanAtur'].forEach((a) => tolak(api(a, {}, staf), 'AKSES'));
});

const ids = {};
cek('rumus kas sama dengan buku harian 5 Januari: Rp53.778.200', () => {
  [[5000000, 'BNI', 30000], [500000, 'Mandiri', 10000], [6000000, 'Mandiri', 30000], [1500000, 'BSI', 15000], [15000000, 'CIMB Niaga', 50000],
   [1720000, 'BRI', 15000], [200000, 'Mandiri', 10000], [1300000, 'Mandiri', 15000], [100000, 'Mandiri', 10000], [65000, 'DANA', 5000],
   [1000000, 'BCA', 15000], [500000, 'BRI', 15000], [485000, 'BCA', 15000], [1000000, 'BCA', 15000], [2650000, 'CIMB Niaga', 20000]]
    .forEach(([nominal, bank, admin]) => ok(simpan({ jenis: 'transfer', nominal, bank, admin })));
  ok(simpan({ jenis: 'tarik', nominal: 3460000, bank: 'Mandiri', admin: 15000 }));
  ok(simpan({ jenis: 'tarik', nominal: 5400000, bank: 'Mandiri', admin: 15000 }));
  ok(simpan({ jenis: 'rumah', nama: 'soda kolam', nominal: 110000 })); ok(simpan({ jenis: 'rumah', nama: 'pasar', nominal: 100000 }));
  [['puntik', 37000], ['edamame', 78000], ['telur', 53000], ['saos sambal', 7000], ['roti tawar', 10000], ['buah naga', 27000]]
    .forEach(([nama, nominal]) => ok(simpan({ jenis: 'breakfast', nama, nominal })));
  ids.bon = ok(simpan({ jenis: 'bon', nama: 'Bu Sabar', nominal: 7460000 })).id;
  ok(simpan({ jenis: 'supplier', nama: 'Korek gas', nominal: 561000, metode: 'tunai', cara: 'langsung', foto: { nota: JPG(3000) } }));
  ids.aqua = ok(simpan({ jenis: 'supplier', nama: 'Aqua', nominal: 7712500, metode: 'tunai', cara: 'langsung', foto: { nota: JPG(3000) } })).id;
  ok(simpan({ jenis: 'supplier', nama: 'Energen', nominal: 564000, metode: 'tunai', cara: 'tagihan', foto: { nota: JPG(3000) } }));
  ok(simpan({ jenis: 'nontunai', nama: 'Komputer', nominal: 6507000 }));
  const h = hariIni(), seharusnya = ctx.hitungTutup_(tabel('Toko_Transaksi'), h.uangKemarin, 48544700);
  assert.strictEqual(seharusnya.masuk, 85864700); assert.strictEqual(seharusnya.keluar, 32086500); assert.strictEqual(seharusnya.seharusnya, 53778200);
  assert.strictEqual(h.ringkasan.masuk['Biaya admin'], 300000); assert.strictEqual(h.ringkasan.keluar['Bayar supplier (tunai)'], 8837500);
});
cek('yang tidak memakai uang kasir tidak mengubah hitungan', () => {
  const sblm = ctx.hitungTutup_(ctx.transaksiTerbuka_(), 0, 0).seharusnya;
  ids.tf = ok(simpan({ jenis: 'supplier', nama: 'Wings', nominal: 2000000, metode: 'tf', cara: 'tagihan', foto: { nota: JPG(2000), bukti: JPG(2000) } })).id;
  ok(simpan({ jenis: 'agen', metode: 'tf', nominal: 5000000 }));
  ok(simpan({ jenis: 'bayarbon', nama: 'bu sabar', nominal: 1000000, metode: 'tf' }));
  assert.strictEqual(ctx.hitungTutup_(ctx.transaksiTerbuka_(), 0, 0).seharusnya, sblm);
  const h = hariIni(); assert.strictEqual(h.ringkasan.info['Bayar supplier (TF)'], 2000000); assert.strictEqual(h.ringkasan.info['Isi saldo agen (TF)'], 5000000);
  assert.strictEqual(h.pelanggan.find((p) => p.nama === 'Bu Sabar').saldo, 6460000);
});
cek('foto: wajib, diperiksa isinya, dan hanya unitnya yang bisa melihat', () => {
  tolak(simpan({ jenis: 'supplier', nama: 'X', nominal: 1000, metode: 'tunai', cara: 'langsung' }), '', /Foto nota wajib/);
  tolak(simpan({ jenis: 'supplier', nama: 'X', nominal: 1000, metode: 'tf', cara: 'langsung', foto: { nota: JPG(100) } }), '', /bukti transfer wajib/);
  tolak(simpan({ jenis: 'supplier', nama: 'X', nominal: 1000, metode: 'tunai', cara: 'langsung', foto: { nota: Buffer.from('<script>alert(1)</script>xxxxx').toString('base64') } }), '', /bukan foto/);
  tolak(simpan({ jenis: 'supplier', nama: 'X', nominal: 1000, metode: 'tunai', cara: 'langsung', foto: { nota: JPG(170000) } }), '', /terlalu besar/);
  tolak(simpan({ jenis: 'supplier', nama: 'X', nominal: 1000, metode: 'tunai', cara: 'langsung', foto: { nota: '%%%%' } }), '', /rusak/);
  const webp = Buffer.concat([Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 '), crypto.randomBytes(500)]).toString('base64');
  ok(simpan({ jenis: 'supplier', nama: 'Y', nominal: 1000, metode: 'tunai', cara: 'langsung', foto: { nota: webp } }));
  const t = tabel('Toko_Transaksi').find((x) => x.id === ids.tf);
  const f = ok(api('lihatFoto', { id: t.foto2 }, staf)); assert.strictEqual(f.tipe, 'image/jpeg'); assert.ok(f.isi.length > 2000);
  tolak(api('lihatFoto', { id: t.foto2 }, gym), 'AKSES'); tolak(api('lihatFoto', { id: '../x' }, staf));
  const folderFoto = Object.values(gas.folders).find((x) => x.name === 'Foto'); assert.ok(folderFoto && folderFoto.getFoldersByName('2027-01').hasNext());
  assert.ok(Object.values(gas.files).filter((x) => x.kind === 'file' && /_nota_/.test(x.name)).every((x) => !x.akses));
});
cek('edit supplier tanpa foto baru: foto lama tetap', () => {
  const lama = tabel('Toko_Transaksi').find((x) => x.id === ids.aqua);
  ok(simpan({ id: ids.aqua, jenis: 'supplier', nama: 'Aqua', nominal: 7712500, metode: 'tunai', cara: 'langsung', catatan: 'nota putih' }));
  assert.strictEqual(tabel('Toko_Transaksi').find((x) => x.id === ids.aqua).foto1, lama.foto1);
});
cek('staff hanya mengubah catatannya sendiri; admin boleh semua', () => {
  tolak(simpan({ id: ids.bon, jenis: 'bon', nama: 'Bu Sabar', nominal: 1 }, staf2), 'AKSES');
  tolak(api('tokoHapus', { id: ids.bon }, staf2), 'AKSES');
  assert.strictEqual(hariIni(staf2).transaksi.find((t) => t.id === ids.bon).bolehUbah, false);
  tolak(simpan({ id: ids.bon, jenis: 'bon', nama: 'Bu Sabar', nominal: 7460000 }, adm), 'ALASAN');
  ok(simpan({ id: ids.bon, jenis: 'bon', nama: 'Bu Sabar', nominal: 7460000, catatan: 'dicek admin', alasan: 'cek ulang nota' }, adm));
  assert.ok(tabel('Log').some((l) => l.aksi === 'TOKO_UBAH' && /alasan: cek ulang nota/.test(l.rincian)));
  tolak(simpan({ id: ids.bon, jenis: 'bayarbon', nama: 'Bu Sabar', nominal: 1, metode: 'tunai' }), '', /tidak bisa diubah/);
});
cek('bon: bayar melebihi sisa ditolak, dan saldo tidak rusak bila edit gagal', () => {
  tolak(simpan({ jenis: 'bayarbon', nama: 'Bu Sabar', nominal: 7000000, metode: 'tunai' }), '', /tinggal Rp6\.460\.000/);
  tolak(simpan({ jenis: 'bayarbon', nama: 'Orang Baru', nominal: 1000, metode: 'tunai' }), '', /tidak punya bon/);
  const b = ok(simpan({ jenis: 'bayarbon', nama: 'BU SABAR', nominal: 460000, metode: 'tunai' })).id;
  tolak(simpan({ id: b, jenis: 'bayarbon', nama: 'Bu Sabar', nominal: 9000000, metode: 'tunai' }));
  assert.strictEqual(hariIni().pelanggan.find((p) => p.nama === 'Bu Sabar').saldo, 6000000);
  ok(api('tokoHapus', { id: b }, staf)); assert.strictEqual(hariIni().pelanggan.find((p) => p.nama === 'Bu Sabar').saldo, 6460000);
});
cek('galon: harga dikunci, stok berkurang, tidak bisa melebihi stok, hapus mengembalikan', () => {
  const atur = ok(api('tokoAtur', {}, adm));
  ok(api('tokoSimpanAtur', { galon: atur.galon.map((g) => Object.assign({}, g, g.id === 'narmada' ? { stokBaru: 3 } : {})) }, adm));
  const g = ok(simpan({ jenis: 'galon', item: 'narmada', jumlah: 2, nominal: 5 })).id;
  const t = hariIni(); assert.strictEqual(t.transaksi.find((x) => x.id === g).nominal, 140000); assert.strictEqual(t.galon.find((x) => x.id === 'narmada').stok, 1);
  tolak(simpan({ jenis: 'galon', item: 'narmada', jumlah: 2 }), '', /tinggal 1/);
  tolak(simpan({ id: g, jenis: 'galon', item: 'narmada', jumlah: 4 }), '', /Stok/);
  assert.strictEqual(hariIni().galon.find((x) => x.id === 'narmada').stok, 1);
  ok(api('tokoHapus', { id: g }, staf)); assert.strictEqual(hariIni().galon.find((x) => x.id === 'narmada').stok, 3);
  ok(simpan({ jenis: 'galon', item: 'narmada', jumlah: 1 }));
});
cek('opname galon: stok disamakan dengan hitungan, selisih wajib dijelaskan dan tercatat', () => {
  tolak(api('tokoStok', {}, gym), 'AKSES'); tolak(api('tokoOpname', {}, gym), 'AKSES');
  const s = ok(api('tokoStok', {}, staf)), aqua = s.galon.find((g) => g.id === 'aqua'), nar = s.galon.find((g) => g.id === 'narmada');
  tolak(api('tokoOpname', { hitung: [] }, staf));
  tolak(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: aqua.stok + 1, fisik: 5 }] }, staf), 'BERUBAH');
  tolak(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: aqua.stok, fisik: 5 }] }, staf), '', /Penjelasan selisih/);
  tolak(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: aqua.stok, fisik: -1 }], catatan: 'x' }, staf));
  ok(api('tokoOpname', { hitung: [{ id: 'aqua', sistem: aqua.stok, fisik: 5 }, { id: 'narmada', sistem: nar.stok, fisik: nar.stok }], catatan: 'Ada 5 galon di gudang belakang' }, staf));
  const b = ok(api('tokoStok', {}, adm)); assert.strictEqual(b.galon.find((g) => g.id === 'aqua').stok, 5);
  assert.strictEqual(b.opname.length, 2); assert.strictEqual(b.opname.find((o) => o.nama === 'Galon Aqua').selisih, 5);
  ok(api('tokoOpname', { hitung: [{ id: 'narmada', sistem: nar.stok, fisik: nar.stok }] }, staf)); // cocok: catatan tidak wajib
  assert.ok(tabel('Log').some((l) => l.aksi === 'TOKO_OPNAME' && /Galon Aqua 0>5/.test(l.rincian)));
});
cek('isian aneh ditolak; rumus tidak pernah masuk ke Sheets', () => {
  tolak(simpan({ jenis: 'transfer', nominal: -5, bank: 'BRI', admin: 1 })); tolak(simpan({ jenis: 'transfer', nominal: 1.5, bank: 'BRI', admin: 1 }));
  tolak(simpan({ jenis: 'transfer', nominal: 1000, bank: 'Bank Hantu', admin: 1 })); tolak(simpan({ jenis: 'transfer', nominal: 1000, bank: 'BRI' }), '', /Gratis/);
  tolak(simpan({ jenis: 'curi', nominal: 1 })); tolak(simpan({ jenis: 'nontunai', nama: 'Lainnya', nominal: 1 }));
  ok(simpan({ jenis: 'transfer', nominal: 50000, bank: 'BRI', gratis: 'Hana' }));
  ok(simpan({ jenis: 'keluar', nama: '=HYPERLINK("http://jahat")', nominal: 1000 }));
  assert.strictEqual(gas.opsi.rumus, undefined);
  assert.ok(tabel('Toko_Transaksi').some((t) => t.nama === '=HYPERLINK("http://jahat")'));
});

let tutup1;
cek('tutup kasir: angka basi ditolak, selisih wajib dijelaskan, lalu terkunci', () => {
  const h = hariIni(), s = ctx.hitungTutup_(ctx.transaksiTerbuka_(), 0, 48544700).seharusnya;
  const d = { tanggal: '2027-01-05', penjualan: 48544700, laba: 4721000, fisik: s - 2000, setor: 40000000, seharusnya: s };
  tolak(api('tokoTutup', Object.assign({}, d, { catatan: 'x' }), staf), 'AKSES'); // tutup kasir hanya admin dan superadmin
  tolak(api('tokoTutup', Object.assign({}, d, { seharusnya: s + 1 }), adm), 'BERUBAH');
  tolak(api('tokoTutup', d, adm), '', /Catatan harus diisi/);
  tolak(api('tokoTutup', Object.assign({}, d, { setor: s + 1, catatan: 'x' }), adm), '', /setor/);
  tolak(api('tokoTutup', Object.assign({}, d, { tanggal: '2027-01-06', catatan: 'x' }), adm), '', /setelah hari ini/);
  const r = ok(api('tokoTutup', Object.assign({}, d, { catatan: 'Kurang 2 ribu, kembalian' }), adm));
  assert.strictEqual(r.selisih, -2000); assert.strictEqual(r.sisa, s - 2000 - 40000000);
  assert.strictEqual(h.transaksi.length > 30, true);
  const b = hariIni(); assert.strictEqual(b.transaksi.length, 0); assert.strictEqual(b.uangKemarin, r.sisa); assert.strictEqual(b.terakhir, '2027-01-05');
  tolak(simpan({ id: ids.bon, jenis: 'bon', nama: 'Bu Sabar', nominal: 1 }, adm), '', /sudah ditutup/);
  tolak(api('tokoHapus', { id: ids.bon }, adm), '', /sudah ditutup/);
  tolak(api('tokoTutup', Object.assign({}, d, { catatan: 'x', seharusnya: r.sisa + 48544700 }), adm), '', /sudah ditutup/);
  tutup1 = tabel('Toko_Tutup')[0];
});
cek('riwayat dan rekap bulanan (admin)', () => {
  const r = ok(api('tokoRiwayat', { bulan: '2027-01' }, adm));
  assert.strictEqual(r.tutup.length, 1); assert.strictEqual(r.tutup[0].selisih, -2000); assert.ok(r.tutup[0].terakhir);
  assert.strictEqual(r.rekap.penjualan, 48544700); assert.strictEqual(r.rekap.admin, 300000); assert.strictEqual(r.rekap.kurang, 2000); assert.strictEqual(r.rekap.bon, 7460000);
  const dt = ok(api('tokoDetail', { id: tutup1.id, tanggal: '2027-01-05' }, adm)); assert.ok(dt.bisaBuka); assert.ok(dt.transaksi.length > 30);
});
cek('buka ulang: hanya admin, perlu password dan alasan, catatan bisa diubah lagi', () => {
  tolak(api('tokoBukaUlang', { id: tutup1.id, alasan: 'salah' }, staf), 'AKSES');
  tolak(api('tokoBukaUlang', { id: tutup1.id, alasan: 'salah' }, adm), 'KONFIRMASI');
  ok(api('konfirmasi', { kunci: A.admin.k }, adm));
  tolak(api('tokoBukaUlang', { id: tutup1.id }, adm), '', /Alasan/);
  ok(api('tokoBukaUlang', { id: tutup1.id, alasan: 'Breakfast salah ketik' }, adm));
  const h = hariIni(); assert.strictEqual(h.uangKemarin, 0); assert.strictEqual(h.terakhir, ''); assert.ok(h.transaksi.length > 30);
  assert.strictEqual(ok(api('tokoRiwayat', { bulan: '2027-01' }, adm)).rekap.hari, 0);
  assert.ok(tabel('Log').some((l) => l.aksi === 'TOKO_BUKA_ULANG' && /Breakfast salah ketik/.test(l.rincian)));
  const s = ctx.hitungTutup_(ctx.transaksiTerbuka_(), 0, 48544700).seharusnya;
  ok(api('tokoTutup', { tanggal: '2027-01-05', penjualan: 48544700, laba: 4721000, fisik: s, setor: s - 2000000, seharusnya: s }, adm));
});
cek('arsip: yang sudah ditutup pindah, catatan hari berjalan dan saldo bon tetap', () => {
  jam = Date.parse('2027-02-01T09:00:00+08:00'); gas.setSekarang(new Date(jam).toISOString());
  tolak(api('tokoHariIni', {}, staf), 'SESI'); // sesi lama sudah habis
  const st = ok(api('masuk', { username: 'uji.stafftoko', kunci: A.stafftoko.k })).token;
  ok(simpan({ jenis: 'ambilbos', nominal: 1000000 }, st));
  jam = Date.parse('2027-02-05T02:00:00+08:00'); gas.setSekarang(new Date(jam).toISOString());
  ctx.arsipOtomatis();
  assert.strictEqual(tabel('Toko_Tutup').length, 0); assert.strictEqual(tabel('Toko_Transaksi').length, 1);
  sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(rahasia) })).token;
  const h = hariIni(sa); assert.strictEqual(h.uangKemarin, 2000000); assert.strictEqual(h.pelanggan.find((p) => p.nama === 'Bu Sabar').saldo, 6460000);
  const r = ok(api('tokoRiwayat', { bulan: '2027-01' }, sa)); assert.ok(r.arsip); assert.strictEqual(r.tutup.length, 1); assert.strictEqual(r.rekap.penjualan, 48544700);
  const dt = ok(api('tokoDetail', { id: r.tutup[0].id, tanggal: r.tutup[0].tanggal }, sa)); assert.strictEqual(dt.bisaBuka, false);
  const foto = dt.transaksi.find((t) => t.foto1).foto1; ok(api('lihatFoto', { id: foto }, sa));
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian toko lulus');
