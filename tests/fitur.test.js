'use strict';
const assert = require('assert'), crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak'); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (iso) => gas.setSekarang(new Date(Date.parse(iso)).toISOString());

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const rahasiaSa = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(rahasiaSa) }, sa));
const T = {};
const masuk = () => ['admin', 'stafftoko', 'staffgym', 'staffhomestay'].forEach((role) => {
  const u = 'uji.' + role, k = kunci('sandiUji' + role + '9', u);
  if (!T[role]) { const r = ok(api('buatAkun', { lokasi: role === 'admin' ? '' : 'toko', username: u, nama: 'Uji ' + role, role }, sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: k })); }
  T[role] = ok(api('masuk', { username: u, kunci: k })).token;
});
masuk();
const adm = () => T.admin;

cek('admin wajib menulis alasan saat mengubah/menghapus catatan staff (gym, minuman, homestay)', () => {
  const idG = ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T.staffgym)).id;
  tolak(api('gymSimpan', { id: idG, kategori: 'foreigner', paket: '1x', metode: 'tunai' }, adm()), 'ALASAN');
  ok(api('gymSimpan', { id: idG, kategori: 'foreigner', paket: '1x', metode: 'tunai', alasan: 'salah kategori' }, adm()));
  tolak(api('gymHapus', { id: idG }, adm()), 'ALASAN');
  ok(api('gymHapus', { id: idG, alasan: 'tamu batal' }, adm()));
  const atur = ok(api('gymAtur', {}, adm())); ok(api('gymSimpanAtur', { barang: atur.barang.map((b) => Object.assign({}, b, { tambah: b.pakaiStok === false ? 0 : 5 })) }, adm()));
  const nota = ok(api('gymJual', { isi: [{ id: 'aqua', jumlah: 1 }], metode: 'tunai' }, T.staffgym)).nota;
  tolak(api('gymHapusJual', { nota }, adm()), 'ALASAN'); ok(api('gymHapusJual', { nota, alasan: 'salah input' }, adm()));
  const idSendiri = ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, adm())).id;
  ok(api('gymHapus', { id: idSendiri }, adm())); // milik sendiri hari ini: tanpa alasan
  ['salah kategori', 'tamu batal', 'salah input'].forEach((a) => assert.ok(tabel('Log').some((l) => l.rincian.indexOf('alasan: ' + a) !== -1), a));
});
let K = {};
cek('pindah kamar di tengah menginap: dipecah, tagihan tetap satu, kamar lama kosong', () => {
  ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000 }, { nama: '102', harga: 350000 }, { nama: '103', harga: 300000 }] }, adm()));
  ok(api('hsPapan', {}, T.staffhomestay)).kamar.forEach((k) => { K[k.nama] = k.id; });
  const g = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Anna', checkin: '2027-06-08', checkout: '2027-06-13', langsungMasuk: true }, adm()));
  ok(api('hsSimpan', { kamar: K['103'], tamu: 'Budi', checkin: '2027-06-11', checkout: '2027-06-12' }, T.staffhomestay));
  const r1 = tabel('Hs_Reservasi').find((r) => r.tamu === 'Anna');
  const c = ok(api('hsPindah', { id: r1.id, mulai: '2027-06-10', cek: true }, T.staffhomestay));
  assert.strictEqual(JSON.stringify(c.kosong.map((k) => k.nama)), '["102"]'); // 103 terisi Budi tanggal 11
  tolak(api('hsPindah', { id: r1.id, mulai: '2027-06-10', kamar: K['102'] }, T.staffhomestay), '', /Alasan/);
  tolak(api('hsPindah', { id: r1.id, mulai: '2027-06-13', kamar: K['102'], alasan: 'x' }, T.staffhomestay), '', /Tanggal pindah/);
  ok(api('hsPindah', { id: r1.id, mulai: '2027-06-10', kamar: K['102'], alasan: 'AC rusak' }, T.staffhomestay));
  const seg = tabel('Hs_Reservasi').filter((r) => r.grup === g.grup);
  assert.strictEqual(seg.length, 2); assert.strictEqual(seg[0].checkout, '2027-06-10'); assert.strictEqual(seg[0].status, 'selesai');
  assert.strictEqual(seg[1].checkin, '2027-06-10'); assert.strictEqual(seg[1].status, 'menginap'); assert.strictEqual(seg[1].harga, '300000'); // harga lama dipertahankan
  const d = ok(api('hsDetail', { grup: g.grup }, T.staffhomestay)); assert.strictEqual(d.kamar, 5 * 300000);
  assert.ok(!ok(api('hsPapan', {}, T.staffhomestay)).reservasi.some((r) => r.kamar === K['101'] && r.status !== 'selesai'));
  // pindah sebelum check-in: cukup ganti kamar, pakai harga kamar baru
  const p = tabel('Hs_Reservasi').find((r) => r.tamu === 'Budi');
  ok(api('hsPindah', { id: p.id, kamar: K['101'], alasan: 'permintaan tamu', hargaBaru: true }, T.staffhomestay));
  assert.strictEqual(tabel('Hs_Reservasi').filter((r) => r.tamu === 'Budi').length, 1);
  assert.strictEqual(tabel('Hs_Reservasi').find((r) => r.tamu === 'Budi').kamar, K['101']);
});
cek('biaya operasional: admin saja, masuk ke laba bersih laporan', () => {
  tolak(api('biaya', {}, T.stafftoko), 'AKSES'); tolak(api('biayaSimpan', {}, T.staffgym), 'AKSES');
  ok(api('biayaSimpan', { tanggal: '2027-06-01', unit: 'toko', kategori: 'Gaji', jumlah: 3000000, metode: 'tf' }, adm()));
  ok(api('biayaSimpan', { tanggal: '2027-06-05', unit: 'gym', kategori: 'Listrik', jumlah: 450000, metode: 'tf' }, adm()));
  const foto = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(900)]).toString('base64');
  const id = ok(api('biayaSimpan', { tanggal: '2027-06-06', unit: 'umum', kategori: 'Internet', jumlah: 350000, metode: 'tf', foto }, adm())).id;
  tolak(api('biayaSimpan', { tanggal: '2027-06-06', unit: 'umum', kategori: 'Lainnya', jumlah: 1 }, adm()), '', /Keterangan/);
  tolak(api('biayaSimpan', { tanggal: '2027-07-01', unit: 'toko', kategori: 'Gaji', jumlah: 1 }, adm()), '', /setelah hari ini/);
  const b = ok(api('biaya', { bulan: '2027-06' }, adm()));
  assert.strictEqual(b.rekap.total, 3800000); assert.strictEqual(b.rekap.umum, 350000); assert.strictEqual(b.rekap['kat_Gaji'], 3000000);
  ok(api('lihatFoto', { id: b.biaya.find((x) => x.id === id).foto }, adm())); tolak(api('lihatFoto', { id: b.biaya.find((x) => x.id === id).foto }, T.staffgym), 'AKSES');
  tolak(api('biayaHapus', { id }, adm()), '', /Alasan/); ok(api('biayaHapus', { id, alasan: 'dobel' }, adm()));
  const L = ok(api('laporan', { bulan: '2027-06' }, adm())).bulan.ringkas;
  assert.strictEqual(L.biaya, 3450000); assert.strictEqual(L.labaBersih, L.laba - 3450000); assert.strictEqual(L.biayaGym, 450000);
});
cek('beranda admin: rekap bulan lalu dan keadaan hari ini', () => {
  tolak(api('beranda', {}, T.stafftoko), 'AKSES');
  const r = ok(api('beranda', {}, adm())); assert.strictEqual(r.lalu.bulan, '2027-05'); assert.strictEqual(r.hariIni.homestay.kamar, 3);
});
cek('tutup kasir mengembalikan nomor WA bos; cari catatan toko sebulan', () => {
  tolak(api('tokoSimpanAtur', { waBos: 'abc' }, adm()), '', /WhatsApp/);
  ok(api('tokoSimpanAtur', { waBos: '0812 3456 7890' }, adm()));
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 750000, bank: 'BRI', admin: 10000, nama: 'Pak Haji Amin' }, T.stafftoko));
  ok(api('tokoSimpan', { jenis: 'rumah', nama: 'Gula', nominal: 20000 }, T.stafftoko));
  const h = ok(api('tokoHariIni', {}, T.stafftoko)), s = h.uangKemarin + 100000 + h.ringkasan.kas;
  const t = ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 100000, laba: 10000, fisik: s, setor: s, seharusnya: s }, adm()));
  assert.strictEqual(t.waBos, '0812 3456 7890'); assert.strictEqual(t.fisik, s);
  tolak(api('tokoCari', { bulan: '2027-06' }, T.stafftoko), 'AKSES');
  const c = ok(api('tokoCari', { bulan: '2027-06', q: 'haji amin' }, adm())); assert.strictEqual(c.jumlah, 1); assert.ok(c.transaksi[0].ditutup);
  assert.strictEqual(ok(api('tokoCari', { bulan: '2027-06', semua: true }, adm())).jumlah, 2);
});
cek('email laporan tanggal 1: rekap bulan lalu + cek keamanan ke pemilik akun', () => {
  setJam('2027-07-01T08:00:00+08:00');
  const r = ctx.laporanBulanan(); assert.strictEqual(r.bulan, '2027-06');
  const s = gas.surat[gas.surat.length - 1]; assert.strictEqual(s.to, 'pemilik@contoh.test');
  assert.match(s.subject, /Rekap Tri Putri 2027-06/); assert.match(s.htmlBody, /Laba bersih gabungan/); assert.match(s.htmlBody, /Cek Keamanan/);
  assert.ok(!/<script/i.test(s.htmlBody));
  assert.ok(gas.triggers.some((t) => t.getHandlerFunction() === 'laporanBulanan'));
  assert.strictEqual(ctx.periksaLog_(), '');
});
cek('kosongkan data latihan: superadmin, ketik KOSONGKAN, salinan lengkap, akun dan pengaturan tetap', () => {
  masuk(); const sa2 = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(rahasiaSa) })).token;
  tolak(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, adm()), 'AKSES');
  tolak(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, sa2), 'KONFIRMASI');
  ok(api('konfirmasi', { kunci: KB }, sa2));
  tolak(api('kosongkanLatihan', { konfirmasi: 'kosong' }, sa2), '', /Ketik KOSONGKAN/);
  ok(api('gymSimpan', { kategori: 'local', paket: '1m', metode: 'tunai', mulai: '2027-07-01', nama: 'Latihan' }, T.staffgym));
  const sebelum = {}; ctx.TABEL_LATIHAN.forEach((t) => { sebelum[t] = tabel(t).length; });
  const users = tabel('Users').length, kamar = ok(api('hsAtur', {}, adm())).kamar.length, logSebelum = tabel('Log').length;
  assert.ok(sebelum.Toko_Transaksi > 0 && sebelum.Gym_Kunjungan > 0 && sebelum.Hs_Reservasi > 0 && sebelum.Biaya > 0);
  const x = ok(api('kosongkanLatihan', { konfirmasi: ' KOSONGKAN ' }, sa2));
  ctx.TABEL_LATIHAN.forEach((t) => assert.strictEqual(tabel(t).length, 0, t));
  assert.strictEqual(tabel('Users').length, users); assert.strictEqual(ok(api('hsAtur', {}, adm())).kamar.length, kamar);
  assert.strictEqual(ok(api('tokoHariIni', {}, T.stafftoko)).uangKemarin, 0); assert.strictEqual(ok(api('tokoHariIni', {}, T.stafftoko)).terakhir, '');
  const f = Object.values(gas.files).find((z) => z.name === x.file); assert.ok(f && f.ss.getSheetByName('Toko_Transaksi'));
  assert.strictEqual(ctx.bacaTabel_('Toko_Transaksi', f.ss).length, sebelum.Toko_Transaksi);
  assert.ok(tabel('Log').length > logSebelum && tabel('Log').some((l) => l.aksi === 'KOSONGKAN_LATIHAN')); assert.strictEqual(ctx.periksaLog_(), '');
  assert.ok(Object.values(gas.files).some((z) => /^Backup_/.test(z.name)));
  ctx.tambahBaris_('Arsip_Index', [{ bulan: '2027-06', fileId: 'x', jumlah: '0', dibuat: '' }]);
  ok(api('konfirmasi', { kunci: KB }, sa2)); tolak(api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, sa2), '', /sudah pernah berjalan/);
});
cek('migrasi sekali: akun Staff Gym lama diberi akses tambahan Staff Homestay lokasi gym', () => {
  setJam('2027-07-01T09:00:00+08:00'); masuk();
  const sa3 = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(rahasiaSa) })).token; ok(api('konfirmasi', { kunci: KB }, sa3));
  const k = kunci('sandiLama99', 'gym.lama'), r = ok(api('buatAkun', { username: 'gym.lama', nama: 'Gym Lama', role: 'staffgym' }, sa3));
  ok(api('aktivasi', { username: 'gym.lama', kode: r.kode, kunci: k })); const t = ok(api('masuk', { username: 'gym.lama', kunci: k })).token;
  tolak(api('hsPapan', {}, t), 'AKSES');
  const p = ctx.bacaTabel_('Pengaturan').find((x) => x.kunci === 'migrasi.staffGymHomestay'); ctx.hapusBaris_('Pengaturan', [p]); require('vm').runInContext('_aturCache = null', ctx);
  ctx.setup();
  const u = ctx.bacaTabel_('Users').find((x) => x.username === 'gym.lama'); assert.strictEqual(u.akses, 'staffhomestay'); assert.strictEqual(u.lokasi, 'gym');
  tolak(api('profil', {}, t), 'SESI'); // harus masuk lagi
  const t2 = ok(api('masuk', { username: 'gym.lama', kunci: k })).token; ok(api('hsPapan', {}, t2)); ok(api('gymHariIni', {}, t2));
  // Dijalankan lagi tidak mengubah apa-apa (misalnya setelah superadmin mencabut aksesnya)
  ok(api('ubahAkun', { id: u.id, nama: 'Gym Lama', role: 'staffgym', aktif: true, akses: [] }, sa3));
  ctx.setup(); assert.strictEqual(ctx.bacaTabel_('Users').find((x) => x.username === 'gym.lama').akses, '');
});
cek('sheet hanya memakai kolom yang dibutuhkan; kolom baru di kemudian hari tetap muat', () => {
  const ss = ctx.dbUtama_();
  assert.strictEqual(ss.getSheetByName('Log').getMaxColumns(), ctx.SKEMA.Log.length);
  ctx.SKEMA.Coba = ['id', 'nama'];
  ctx.siapkanSheet_(ss, 'Coba'); assert.strictEqual(ss.getSheetByName('Coba').getMaxColumns(), 2);
  ctx.tambahBaris_('Coba', [{ id: 'a1', nama: 'Lama' }]);
  ctx.SKEMA.Coba = ['id', 'nama', 'baru'];
  ctx.siapkanSheet_(ss, 'Coba'); assert.strictEqual(ss.getSheetByName('Coba').getMaxColumns(), 3);
  ctx.tambahBaris_('Coba', [{ id: 'a2', nama: 'Baru', baru: 'x' }]);
  assert.strictEqual(JSON.stringify(ctx.bacaTabel_('Coba').map((r) => [r.id, r.nama, r.baru])), '[["a1","Lama",""],["a2","Baru","x"]]');
  delete ctx.SKEMA.Coba;
});
console.log('\n' + n + ' pengujian fitur lulus');
