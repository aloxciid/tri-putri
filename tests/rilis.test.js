'use strict';
/* UJI RILIS (sanity + regression): simulasi pemakaian 13 bulan melewati pergantian tahun (Jan 2027 - Feb 2028).
   Setiap hari: catatan toko, tamu gym, member, tamu homestay, pengeluaran kas, pengingat closing, tutup kasir toko dan gym.
   Tanggal 5: arsip otomatis. Setiap Minggu: backup. Tanggal 1: biaya listrik.
   Lalu dipastikan: setiap angka laporan per bulan sama dengan yang dimasukkan (sebelum dan sesudah diarsip), hitung ulang rekap
   tidak menemukan selisih, log utuh, database utama tetap kecil, data bulan yang sudah diarsip tidak bisa diubah/dihapus/ditambah
   lewat jalur mana pun (dan tidak ada baris lain yang ikut berubah), dan file arsip yang diubah langsung di Drive ketahuan. */
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-01-01T08:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r).slice(0, 400)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (tgl, jam) => gas.setSekarang(new Date(Date.parse(tgl + 'T' + jam + ':00+08:00')).toISOString());
const geser = (t, h) => ctx.geserHari_(t, h);

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RS = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RS) }, sa));
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' }, hs: { role: 'staffhomestay', lokasi: 'toko' } };
const KUNCI = {};
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); KUNCI[k] = kunci('Sandi' + k + '!9', u); ok(api('aktivasi', { username: u, kode: r.kode, kunci: KUNCI[k] })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: KUNCI[k] })).token; });
ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }], motor: [] }, sa));
const KAMAR = ok(api('hsAtur', {}, sa)).kamar[0].id;

const harap = {}, tambah = (bln, k, v) => { harap[bln] = harap[bln] || { toko: 0, gym: 0, homestay: 0, biaya: 0 }; harap[bln][k] += v; };
const contoh = {}; // id catatan bulan Maret 2027 (nanti diarsip) untuk uji kunci arsip
const AWAL = '2027-01-01', AKHIR = '2028-02-10';
let tamuKemarin = null, hariKe = 0, panggilan = 0;
const mulaiMs = Date.now();

cek('simulasi 13 bulan pemakaian harian (melewati pergantian tahun) berjalan tanpa galat', () => {
  for (let d = AWAL; d <= AKHIR; d = geser(d, 1), hariKe++) {
    const bln = d.slice(0, 7), i = hariKe;
    if (d.slice(8) === '05') { setJam(d, '02:00'); ctx.arsipOtomatis(); }
    if (new Date(d + 'T00:00:00Z').getUTCDay() === 0) { setJam(d, '03:00'); ctx.backupMingguan(); }
    setJam(d, '09:00'); masuk(); panggilan += 4;
    if (d.slice(8) === '01') {
      const id = ok(api('biayaSimpan', { tanggal: d, unit: 'umum', kategori: 'Listrik', jumlah: 100000 + i, metode: 'tf' }, T.admin)).id;
      tambah(bln, 'biaya', 100000 + i); if (bln === '2027-03') contoh.biaya = id;
    }
    // Toko
    const tf = ok(api('tokoSimpan', { jenis: 'transfer', nominal: 100000 + (i % 7) * 10000, bank: 'BRI', admin: 5000 }, T.toko)).id;
    if (bln === '2027-03' && !contoh.toko) contoh.toko = tf;
    if (i % 4 === 0) ok(api('tokoSimpan', { jenis: 'keluar', nama: 'es batu', nominal: 15000 }, T.toko));
    // Gym: tamu harian tunai, member tiap 10 hari (transfer)
    const k = ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.gym)).id;
    tambah(bln, 'gym', Number(ctx.cariId_('Gym_Kunjungan', k).harga));
    if (bln === '2027-03' && !contoh.gym) contoh.gym = k;
    if (i % 10 === 0) { const mm = ok(api('gymSimpan', { nama: 'Member ' + i, kategori: 'local', paket: '1m', mulai: d, metode: 'tf' }, T.gym)).id; tambah(bln, 'gym', Number(ctx.cariId_('Gym_Kunjungan', mm).harga)); }
    if (i % 7 === 3) { const kas = ok(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Perlengkapan', jumlah: 20000 }, T.gym)).id; if (bln === '2027-03') contoh.kas = kas; }
    // Homestay: tamu menginap 1 malam setiap 3 hari, dibayar transfer saat masuk, check-out besoknya
    if (tamuKemarin) { ok(api('hsCheckout', { id: tamuKemarin }, T.hs)); tamuKemarin = null; }
    if (i % 3 === 0) {
      const r = ok(api('hsSimpan', { kamar: KAMAR, tamu: 'Tamu ' + i, checkin: d, checkout: geser(d, 1), langsungMasuk: true, bayar: { jumlah: 300000, metode: 'tf' } }, T.hs));
      tamuKemarin = r.id; tambah(bln, 'homestay', 300000);
      if (bln === '2027-03' && !contoh.res) { contoh.res = r.id; contoh.grup = r.grup; }
    }
    // Pengingat closing 20.35 (toko tutup 21.00), lalu tutup kasir toko dan gym
    setJam(d, '20:35'); ctx.pengingatClosing(); masuk(); // admin masuk lagi untuk tutup kasir (sesi admin habis setelah 8 jam diam)
    const h = ok(api('tokoHariIni', {}, T.admin)), P = 500000 + (i % 5) * 100000, s = h.uangKemarin + P + h.ringkasan.kas;
    if (!(s >= 0)) throw new Error(d + ': uang fisik ' + s + ' ' + JSON.stringify({ kemarin: h.uangKemarin, kas: h.ringkasan.kas }));
    { const r = api('tokoTutup', { tanggal: d, penjualan: P, laba: P / 10, fisik: s, setor: s, seharusnya: s }, T.admin); if (!r.ok) throw new Error(d + ' ' + r.error + ' s=' + s + ' ' + JSON.stringify(h.ringkasan) + ' kemarin=' + h.uangKemarin); } tambah(bln, 'toko', P);
    setJam(d, '21:35');
    const kx = ok(api('gymKasir', {}, T.admin)), sg = kx.uangKemarin + kx.masuk - kx.keluar;
    ok(api('gymTutup', { tanggal: d, fisik: sg, setor: Math.max(0, sg - 200000), seharusnya: sg }, T.admin)); // laci gym menyisakan modal Rp200.000
    panggilan += 12;
  }
  console.log('     ' + hariKe + ' hari, ±' + panggilan + ' permintaan, ' + Math.round((Date.now() - mulaiMs) / 1000) + ' detik');
});

const BULAN = []; for (let b = '2027-01'; b <= '2028-02'; b = ctx.geserBulan_(b, 1)) BULAN.push(b);

cek('13 bulan diarsip tepat tanggal 5 (termasuk Desember 2027 di Januari 2028); database utama tetap kecil', () => {
  assert.deepStrictEqual([...tabel('Arsip_Index').map((x) => x.bulan)].sort(), BULAN.slice(0, 13));
  const besar = { Toko_Transaksi: tabel('Toko_Transaksi').length, Gym_Kunjungan: tabel('Gym_Kunjungan').length, Log: tabel('Log').length, Notif: tabel('Notif').length };
  console.log('     baris di database utama: ' + JSON.stringify(besar));
  assert.ok(besar.Toko_Transaksi < 60 && besar.Gym_Kunjungan < 60, 'data bulan lama tertinggal di database utama');
});

cek('laporan setiap bulan sama persis dengan yang dimasukkan: omzet toko, pendapatan gym, uang homestay, biaya', () => {
  setJam(AKHIR, '10:00'); masuk();
  BULAN.forEach((b) => {
    const r = ok(api('laporan', { bulan: b }, T.admin)).bulan.ringkas, e = harap[b];
    assert.strictEqual(r.omzetToko, e.toko, b + ' omzet toko'); assert.strictEqual(r.gym, e.gym, b + ' gym'); assert.strictEqual(r.homestay, e.homestay, b + ' homestay'); assert.strictEqual(r.biaya, e.biaya, b + ' biaya');
  });
  const total = BULAN.reduce((a, b) => a + harap[b].toko + harap[b].gym + harap[b].homestay, 0);
  console.log('     total uang usaha 13+ bulan dicocokkan: Rp' + total.toLocaleString('id-ID'));
});

cek('hitung ulang rekap dari catatan asli di arsip: tidak ada satu angka pun yang berbeda', () => {
  BULAN.slice(0, 13).forEach((b) => { const h = ctx.hitungUlangRekap_(b); assert.strictEqual(h.berubah.length, 0, b + ': ' + JSON.stringify(h.berubah).slice(0, 300)); });
});

cek('log aktivitas utuh dari awal sampai akhir; Cek Keamanan: arsip, log, dan setup aman', () => {
  assert.strictEqual(ctx.periksaLog_(), '');
  const c = ctx.aksiCekKeamanan_().hasil, g = (j) => c.find((x) => x.judul === j);
  ['Log aktivitas utuh', 'Isi arsip tidak diubah', 'Arsip bulanan tepat waktu', 'Setup sesuai versi kode', 'Database tidak dibagikan', 'Folder Drive tidak dibagikan'].forEach((j) => assert.ok(g(j).ok, j + ': ' + g(j).pesan));
});

const SEMUA_TABEL = Object.keys(ctx.SKEMA).filter((t) => !['Log', 'Notif', 'Users', 'Pengaturan'].includes(t));
const potret = () => JSON.stringify(SEMUA_TABEL.map((t) => tabel(t).map((r) => { const x = Object.assign({}, r); delete x._row; return x; })));
const sidikSemua = () => JSON.stringify(tabel('Arsip_Index').map((x) => [x.bulan, x.sidik, ctx.sidikArsip_(ctx.bukaSS_(x.fileId))]));

cek('data Maret 2027 (sudah diarsip): ubah, hapus, bayar, kembalikan, dan catat susulan DITOLAK lewat semua jalur; tidak ada baris lain yang berubah', () => {
  ['toko', 'gym', 'kas', 'biaya', 'res', 'grup'].forEach((k) => assert.ok(contoh[k], 'contoh ' + k));
  const sebelum = potret(), sidik0 = sidikSemua();
  tolak(api('tokoSimpan', { id: contoh.toko, jenis: 'transfer', nominal: 1, bank: 'BRI', admin: 0 }, T.admin));
  tolak(api('tokoHapus', { id: contoh.toko, alasan: 'uji' }, T.admin));
  tolak(api('gymSimpan', { id: contoh.gym, kategori: 'foreigner', paket: '1x', metode: 'tf', alasan: 'uji' }, T.admin));
  tolak(api('gymHapus', { id: contoh.gym, alasan: 'uji' }, T.admin));
  tolak(api('gymLunas', { id: contoh.gym, metode: 'tunai' }, T.admin));
  tolak(api('kasHapus', { id: contoh.kas, alasan: 'uji' }, T.admin));
  tolak(api('biayaSimpan', { id: contoh.biaya, tanggal: '2027-03-01', unit: 'toko', kategori: 'Listrik', jumlah: 1, metode: 'tf' }, T.admin));
  tolak(api('biayaHapus', { id: contoh.biaya, alasan: 'uji' }, T.admin));
  tolak(api('hsSimpan', { id: contoh.res, kamar: KAMAR, tamu: 'Ganti Nama', checkin: '2027-03-01', checkout: '2027-03-02' }, T.admin));
  tolak(api('hsBayar', { grup: contoh.grup, jumlah: 1000, metode: 'tunai' }, T.admin));
  tolak(api('hsKembali', { grup: contoh.grup, lebih: 1000, kembali: { jumlah: 1000, metode: 'tunai' } }, T.admin));
  tolak(api('hsBatal', { id: contoh.res, alasan: 'uji' }, T.admin));
  tolak(api('hsCheckout', { id: contoh.res }, T.admin));
  // Catatan baru bertanggal bulan yang sudah diarsip
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0, tanggal: '2027-03-15' }, T.admin));
  tolak(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai', tanggal: '2027-03-15' }, T.admin));
  tolak(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Kebersihan', jumlah: 1000, tanggal: '2027-03-15' }, T.admin));
  tolak(api('biayaSimpan', { tanggal: '2027-03-15', unit: 'umum', kategori: 'Listrik', jumlah: 1000, metode: 'tf' }, T.admin));
  tolak(api('hsSimpan', { kamar: KAMAR, tamu: 'Tamu Lampau', checkin: '2027-03-10', checkout: '2027-03-11' }, T.admin), /bulan yang sudah diarsip \(2027-03\)/);
  tolak(api('hsSimpan', { kamar: KAMAR, tamu: 'Tamu Lampau', checkin: '2027-12-30', checkout: '2028-01-02' }, T.admin), /2027-12/);
  ok(api('hsSimpanAtur', { kamar: [{ id: KAMAR, nama: '101', harga: 300000, lokasi: 'toko' }], motor: [{ nama: 'Vario', plat: 'DK 1 A', harga: 75000, lokasi: 'toko' }] }, T.admin));
  const motor = ok(api('hsAtur', {}, T.admin)).motor[0].id;
  tolak(api('rentalSimpan', { motor, penyewa: 'Marco', mulai: '2027-03-10', sampai: '2027-03-12' }, T.admin), /2027-03/);
  assert.strictEqual(potret(), sebelum, 'ada data yang berubah');
  assert.strictEqual(sidikSemua(), sidik0, 'isi file arsip berubah');
  JSON.parse(sidik0).forEach(([b, simpan, hitung]) => assert.strictEqual(simpan, hitung, 'sidik arsip ' + b));
});

cek('data bulan berjalan (Februari 2028) tetap bisa diubah, dan hanya baris itu yang berubah', () => {
  const id = ok(api('tokoSimpan', { jenis: 'keluar', nama: 'plastik', nominal: 12000 }, T.toko)).id;
  const lain = JSON.stringify(tabel('Toko_Transaksi').filter((t) => t.id !== id).map((t) => [t.id, t.nama, t.nominal]));
  ok(api('tokoSimpan', { id, jenis: 'keluar', nama: 'plastik besar', nominal: 15000 }, T.toko));
  assert.strictEqual(ctx.cariId_('Toko_Transaksi', id).nama, 'plastik besar');
  assert.strictEqual(JSON.stringify(tabel('Toko_Transaksi').filter((t) => t.id !== id).map((t) => [t.id, t.nama, t.nominal])), lain);
  ok(api('tokoHapus', { id, alasan: 'salah catat' }, T.toko));
  assert.strictEqual(JSON.stringify(tabel('Toko_Transaksi').map((t) => [t.id, t.nama, t.nominal])), lain);
});

cek('file arsip yang diubah langsung di Google Drive ketahuan (Cek Keamanan + email teknis); dikembalikan -> aman lagi', () => {
  const idx = tabel('Arsip_Index').find((x) => x.bulan === '2027-03'), sh = ctx.bukaSS_(idx.fileId).getSheetByName('Toko_Tutup');
  const sel = sh.getRange(2, 4), asli = sel.getValues()[0][0];
  sel.setValues([['9999999']]);
  const c = ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Isi arsip tidak diubah');
  assert.ok(!c.ok); assert.match(c.pesan, /2027-03/);
  sel.setValues([[asli]]);
  assert.ok(ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Isi arsip tidak diubah').ok);
});

cek('backup mingguan: 8 terbaru + backup pertama tiap bulan tersimpan, sisanya dibuang', () => {
  const nama = [];
  Object.values(gas.files).forEach((f) => { if (/^Backup_\d{4}-/.test(f.name) && !f.trashed) nama.push(f.name); });
  const bulan = new Set(nama.map((x) => x.slice(7, 14)));
  console.log('     ' + nama.length + ' backup tersimpan, ' + bulan.size + ' bulan');
  assert.ok(nama.length >= 8 + 10 && nama.length <= 8 + 14, String(nama.length));
});

cek('tamu dan sewa motor yang mulai akhir Juni dan masih berjalan saat Juni diarsip: tetap bisa diperpanjang dan diselesaikan', () => {
  const m2 = muat(new Date(Date.parse('2027-06-28T10:00:00+08:00')).toISOString()), c = m2.ctx, a2 = m2.api, ok2 = ok;
  c.setup();
  const b2 = m2.aktivasiLog(), k2 = m2.kunci('rahasiaBesar77', b2.user);
  ok2(a2('aktivasi', { username: b2.user, kode: b2.kode, kunci: k2 }));
  const s2 = ok2(a2('masuk', { username: b2.user, kunci: k2 })).token; ok2(a2('konfirmasi', { kunci: k2 }, s2)); ok2(a2('aktifkan2fa', { kode: m2.totp(ok2(a2('mulai2fa', {}, s2)).rahasia) }, s2));
  const r = ok2(a2('buatAkun', { username: 'adm.x', nama: 'Adm', role: 'admin' }, s2)), kk = m2.kunci('SandiAdm!9', 'adm.x'); ok2(a2('aktivasi', { username: 'adm.x', kode: r.kode, kunci: kk }));
  const masuk2 = () => ok2(a2('masuk', { username: 'adm.x', kunci: kk })).token;
  let t = masuk2();
  ok2(a2('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }], motor: [{ nama: 'Vario', plat: 'DK 1 A', harga: 75000, lokasi: 'toko' }] }, t));
  const at = ok2(a2('hsAtur', {}, t)), kamar = at.kamar[0].id, motor = at.motor[0].id;
  const res = ok2(a2('hsSimpan', { kamar, tamu: 'Tamu Panjang', checkin: '2027-06-28', checkout: '2027-07-08', langsungMasuk: true, bayar: { jumlah: 300000, metode: 'tf' } }, t));
  const sewa = ok2(a2('rentalSimpan', { motor, penyewa: 'Tamu Panjang', mulai: '2027-06-28', sampai: '2027-07-08', bayar: { jumlah: 75000, metode: 'tf' } }, t)).id;
  m2.gas.setSekarang(new Date(Date.parse('2027-07-05T02:00:00+08:00')).toISOString()); c.arsipOtomatis();
  assert.ok(c.bacaTabel_('Arsip_Index').some((x) => x.bulan === '2027-06'));
  m2.gas.setSekarang(new Date(Date.parse('2027-07-06T10:00:00+08:00')).toISOString()); t = masuk2();
  ok2(a2('hsSimpan', { id: res.id, kamar, tamu: 'Tamu Panjang', checkin: '2027-06-28', checkout: '2027-07-10' }, t));                 // perpanjang: check-in tidak diubah
  tolak(a2('hsSimpan', { id: res.id, kamar, tamu: 'Tamu Panjang', checkin: '2027-06-27', checkout: '2027-07-10' }, t), /2027-06/);  // check-in dipindah ke bulan arsip
  ok2(a2('rentalSimpan', { id: sewa, motor, penyewa: 'Tamu Panjang', mulai: '2027-06-28', sampai: '2027-07-10' }, t));
  m2.gas.setSekarang(new Date(Date.parse('2027-07-10T10:00:00+08:00')).toISOString()); t = masuk2();
  const sisa = ok2(a2('hsDetail', { grup: res.grup }, t)).sisa;
  if (sisa > 0) ok2(a2('hsBayar', { grup: res.grup, jumlah: sisa, metode: 'tf' }, t));
  ok2(a2('rentalKembali', { id: sewa }, t));
  ok2(a2('hsCheckout', { id: res.id }, t));
  const det = ok2(a2('hsDetail', { grup: res.grup }, t)); assert.ok(det.sisa <= 0, 'sisa ' + det.sisa);
});

console.log(n + ' pengujian rilis lulus');
