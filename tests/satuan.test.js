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

// Satuan dan kemasan barang gym, serta nomor kartu member.
const barang = () => ok(api('gymAtur', {}, adm())).barang;
const whey = () => barang().find((b) => b.id === 'whey1');
const simpanBarang = (ubah) => ok(api('gymSimpanAtur', { barang: barang().map((b) => Object.assign({}, b, ubah(b) || {})) }, adm()));

cek('satuan dan kemasan diatur admin; barang datang per kemasan jadi satuan dasar', () => {
  assert.strictEqual(whey().satuan, 'sachet');
  tolak(api('gymSimpanAtur', { barang: barang().map((b) => b.id === 'whey1' ? Object.assign({}, b, { kemasan: { nama: 'box', isi: 1, harga: 250000 } }) : b) }, adm()), '', /Isi kemasan/);
  simpanBarang((b) => b.id === 'whey1' ? { modal: 15000, kemasan: { nama: 'box', isi: 12, harga: 250000, modal: 0 }, tambahKemasan: 2, tambah: 3 } : null);
  const w = whey(); assert.deepStrictEqual(JSON.parse(JSON.stringify(w.kemasan)), { nama: 'box', isi: 12, harga: 250000, modal: 0 }); assert.strictEqual(w.stok, 27); // 2 box + 3 sachet
  assert.ok(tabel('Log').some((l) => /kemasan Whey sachet box isi 12/.test(l.rincian)));
  // Simpan tanpa kolom satuan/kemasan (layar lama) tidak menghapusnya
  ok(api('gymSimpanAtur', { barang: barang().map((b) => { const x = Object.assign({}, b); delete x.satuan; delete x.kemasan; return x; }) }, adm()));
  assert.strictEqual(whey().kemasan.isi, 12); assert.strictEqual(whey().satuan, 'sachet');
  const st = ok(api('gymStok', {}, gym())).barang.find((b) => b.id === 'whey1'); assert.strictEqual(st.satuan, 'sachet'); assert.strictEqual(st.kemasan.isi, 12);
});
let nota;
cek('jual per kemasan: harga kemasan, stok berkurang sebanyak isinya, modal kemasan = modal satuan x isi', () => {
  nota = ok(api('gymJual', { isi: [{ id: 'whey1', jumlah: 1, kemasan: true }, { id: 'whey1', jumlah: 3 }], metode: 'tunai' }, gym())).nota;
  assert.strictEqual(whey().stok, 27 - 12 - 3);
  const j = tabel('Gym_Penjualan').filter((x) => x.nota === nota);
  const box = j.find((x) => x.isi === '12'); assert.strictEqual(box.nama, 'Whey sachet (box isi 12)'); assert.strictEqual(box.harga, '250000'); assert.strictEqual(box.modal, '180000');
  const sat = j.find((x) => x.isi === ''); assert.strictEqual(sat.total, '75000'); assert.strictEqual(sat.modal, '15000');
  tolak(api('gymJual', { isi: [{ id: 'whey1', jumlah: 2, kemasan: true }], metode: 'tunai' }, gym()), '', /Stok Whey sachet tinggal 12 sachet/); // butuh 24
  tolak(api('gymJual', { isi: [{ id: 'aqua', jumlah: 1, kemasan: true }], metode: 'tunai' }, gym()), '', /tidak dijual per kemasan/);
  const rekap = ok(api('gymRiwayat', {}, adm())).rekap; assert.strictEqual(rekap.minumanModal, 180000 + 45000); assert.strictEqual(rekap.minumanLaba, 250000 + 75000 - 225000);
});
cek('hapus penjualan mengembalikan stok sebanyak isi kemasan; kemasan bisa dihapus', () => {
  ok(api('gymHapusJual', { nota }, gym())); assert.strictEqual(whey().stok, 27);
  simpanBarang((b) => b.id === 'whey1' ? { kemasan: null } : null); assert.strictEqual(whey().kemasan, undefined);
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('nomor kartu member: urut untuk member baru, member lama diberi nomor oleh setup, kartu ikut dikembalikan', () => {
  const p = ok(api('gymAtur', {}, adm())).paket.find((x) => x.n === 7), hari = '2027-06-10';
  const r1 = ok(api('gymSimpan', { nama: 'Anna', kategori: 'foreigner', paket: p.id, mulai: hari, metode: 'tunai', hp: '081234567' }, gym()));
  assert.strictEqual(r1.kartu.nomor, '0001'); assert.strictEqual(r1.kartu.nama, 'Anna'); assert.strictEqual(r1.kartu.sampai, '2027-06-16'); assert.strictEqual(r1.kartu.paket, p.nama);
  const r2 = ok(api('gymSimpan', { nama: 'Budi', kategori: 'local', paket: p.id, mulai: hari, metode: 'tunai' }, gym()));
  assert.strictEqual(r2.kartu.nomor, '0002');
  // Perpanjang: nomor tetap
  const anna = ok(api('gymMember', {}, gym())).member.find((x) => x.nama === 'Anna');
  assert.strictEqual(anna.nomor, '0001');
  assert.strictEqual(ok(api('gymSimpan', { memberId: anna.id, kategori: 'foreigner', paket: p.id, mulai: '2027-06-17', metode: 'tf' }, gym())).kartu.nomor, '0001');
  // Member lama (sebelum v2.11) tanpa nomor: setup memberi nomor berikutnya menurut urutan daftar
  const lama = tabel('Gym_Member').find((x) => x.nama === 'Budi'); lama.nomor = ''; ctx.ubahBaris_('Gym_Member', lama);
  // Nomor yang sudah pernah dikeluarkan (0002) tidak dipakai lagi, jadi member tanpa nomor mendapat nomor berikutnya
  ctx.setup(); assert.strictEqual(tabel('Gym_Member').find((x) => x.nama === 'Budi').nomor, '0003');
  ctx.setup(); assert.strictEqual(tabel('Gym_Member').filter((x) => x.nomor).length, 2); // tidak berubah kalau dijalankan lagi
});
cek('ubah penjualan minuman: kurangi jumlah (stok kembali, juga per kemasan), ganti cara bayar, semua 0 = batal', () => {
  simpanBarang((b) => b.id === 'whey1' ? { kemasan: { nama: 'box', isi: 12, harga: 250000, modal: 0 }, tambahKemasan: 2 } : b.id === 'aqua' ? { tambah: 10 } : null);
  const s0 = { whey: whey().stok, aqua: barang().find((b) => b.id === 'aqua').stok };
  const nota = ok(api('gymJual', { isi: [{ id: 'whey1', jumlah: 2, kemasan: true }, { id: 'aqua', jumlah: 3 }], metode: 'tunai' }, gym())).nota;
  const baris = () => tabel('Gym_Penjualan').filter((x) => x.nota === nota), idOf = (pola) => baris().find((x) => pola.test(x.nama)).id;
  const hari = ok(api('gymHariIni', {}, gym())).penjualan.find((x) => x.nota === nota); assert.strictEqual(hari.baris.length, 2); assert.strictEqual(hari.total, 500000 + 15000);
  // Satu box tidak jadi dibeli dan 1 Aqua dikembalikan
  let r = ok(api('gymUbahJual', { nota, jumlah: { [idOf(/box/)]: 1, [idOf(/^Aqua/)]: 2 } }, gym()));
  assert.strictEqual(r.total, 250000 + 10000); assert.strictEqual(whey().stok, s0.whey - 12); assert.strictEqual(barang().find((b) => b.id === 'aqua').stok, s0.aqua - 2);
  assert.strictEqual(baris().find((x) => /box/.test(x.nama)).total, '250000');
  // Menambah jumlah ditolak; tanpa perubahan ditolak
  tolak(api('gymUbahJual', { nota, jumlah: { [idOf(/^Aqua/)]: 5 } }, gym()), '', /hanya bisa dikurangi/);
  tolak(api('gymUbahJual', { nota, jumlah: {} }, gym()), '', /Tidak ada yang diubah/);
  // Ganti cara bayar ke transfer: tidak lagi menunggu tutup kasir gym (laci)
  ok(api('gymUbahJual', { nota, metode: 'tf' }, gym())); assert.ok(baris().every((x) => x.metode === 'tf' && x.tutup === '-'));
  ok(api('gymUbahJual', { nota, metode: 'tunai' }, gym())); assert.ok(baris().every((x) => x.metode === 'tunai' && x.tutup === ''));
  // Staff lain tidak boleh; admin boleh (milik orang lain: wajib alasan)
  tolak(api('gymUbahJual', { nota, jumlah: { [idOf(/^Aqua/)]: 1 } }, toko()), 'AKSES');
  tolak(api('gymUbahJual', { nota, jumlah: { [idOf(/^Aqua/)]: 1 } }, adm()), 'ALASAN');
  ok(api('gymUbahJual', { nota, jumlah: { [idOf(/^Aqua/)]: 1 }, alasan: 'pembeli kembalikan 1 botol' }, adm()));
  assert.ok(tabel('Log').some((l) => l.aksi === 'GYM_UBAH_JUAL' && /alasan: pembeli kembalikan/.test(l.rincian)));
  // Semua jadi 0: penjualan batal, stok kembali penuh
  r = ok(api('gymUbahJual', { nota, jumlah: { [idOf(/box/)]: 0, [idOf(/^Aqua/)]: 0 } }, gym())); assert.strictEqual(r.batal, true);
  assert.strictEqual(baris().length, 0); assert.strictEqual(whey().stok, s0.whey); assert.strictEqual(barang().find((b) => b.id === 'aqua').stok, s0.aqua);
  // Sudah ikut tutup kasir gym: terkunci
  const nota2 = ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 1 }], metode: 'tunai' }, gym())).nota;
  const k = ok(api('gymKasir', {}, adm())), sh = k.uangKemarin + k.masuk - k.keluar; ok(api('gymTutup', { tanggal: k.hariIni, fisik: sh, setor: 0, seharusnya: sh }, adm()));
  const id2 = tabel('Gym_Penjualan').find((x) => x.nota === nota2).id;
  tolak(api('gymUbahJual', { nota: nota2, jumlah: { [id2]: 0 } }, gym()), '', /sudah ikut tutup kasir/);
  assert.strictEqual(ctx.periksaLog_(), '');
});
console.log('\n' + n + ' pengujian satuan & kartu lulus');
