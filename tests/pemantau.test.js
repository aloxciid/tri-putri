'use strict';
// Umur panjang aplikasi: pemantau teknis (email, bukan lonceng), pemicu macet/gagal, Drive, arsip terlambat, backup bulanan,
// pengingat unduh backup, batas angka yang bisa diatur, hitung ulang rekap dari catatan asli, lonceng ikut dikosongkan.
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-01-04T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t, ss) => ctx.bacaTabel_(t, ss);
let jam = Date.parse('2027-01-04T09:00:00+08:00');
const setJam = (iso) => { jam = Date.parse(iso); gas.setSekarang(new Date(jam).toISOString()); };
const maju = (jamN) => { jam += jamN * 3600000; gas.setSekarang(new Date(jam).toISOString()); };
const surat = () => gas.surat.filter((s) => /^\[Tri Putri teknis\]/.test(s.subject));
const suratBaru = (dari) => surat().slice(dari);
const loncengTeknis = () => tabel('Notif').filter((x) => /Drive|backup|Backup|arsip|Arsip|pemicu|Pemicu/.test(x.judul + x.isi));

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RAHASIA = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RAHASIA) }, sa));
let geserKode = 1;
const masukBos = () => { const r = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RAHASIA, geserKode++ % 2 ? 1 : -1) })); sa = r.token; ok(api('konfirmasi', { kunci: KB }, sa)); return sa; };
const AKUN = { admin: { role: 'admin' }, toko: { role: 'stafftoko' }, gym: { role: 'staffgym' }, hs: { role: 'staffhomestay', lokasi: 'toko' } };
Object.keys(AKUN).forEach((k) => { const u = 'uji.' + k, r = ok(api('buatAkun', Object.assign({ username: u, nama: 'Uji ' + k }, AKUN[k]), sa)); ok(api('aktivasi', { username: u, kode: r.kode, kunci: kunci('Sandi' + k + '!9', u) })); });
const T = {}; const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'uji.' + k, kunci: kunci('Sandi' + k + '!9', 'uji.' + k) })).token; });
masuk();
const semuaJalan = () => ctx.PEMICU.forEach((p) => ctx.catatJalan_(p[0], true));

// ---------------- Pengaturan sistem ----------------
cek('pengaturan sistem: hanya superadmin, perlu password, email divalidasi; kosong = email pemilik akun', () => {
  tolak(api('sistemAtur', {}, T.admin), 'AKSES'); tolak(api('sistemSimpan', { emailTeknis: 'a@b.co' }, T.admin), 'AKSES');
  tolak(api('hitungUlangRekap', { bulan: '2027-01' }, T.admin), 'AKSES');
  const d = ok(api('sistemAtur', {}, sa));
  assert.strictEqual(d.emailTeknis, ''); assert.strictEqual(d.emailPemilik, 'pemilik@contoh.test');
  assert.deepStrictEqual(d.batas, { kasMaks: 5000000, kamarMaks: 80, layananMaks: 40, extendMaks: 60, bonusAdmin: 31, bonusStaff: 2 });
  assert.strictEqual(ctx.emailTeknis_(), 'pemilik@contoh.test');
  ['bukan-email', 'a@b', 'x y@contoh.com', 'a@b.c'].forEach((e) => tolak(api('sistemSimpan', { emailTeknis: e }, sa), '', /tidak valid/));
  ok(api('sistemSimpan', { emailTeknis: '  Teknis@Contoh.Test ' }, sa));
  assert.strictEqual(ok(api('sistemAtur', {}, sa)).emailTeknis, 'teknis@contoh.test');
  assert.strictEqual(ctx.emailTeknis_(), 'teknis@contoh.test');
  assert.ok(tabel('Log').some((x) => x.aksi === 'SISTEM_PENGATURAN' && /email teknis \(pemilik akun\) > teknis@contoh\.test/.test(x.rincian)));
  // Butuh konfirmasi password (tindakan penting): sesi baru tanpa konfirmasi ditolak
  maju(1); const s2 = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RAHASIA, 1) })).token;
  tolak(api('sistemSimpan', { emailTeknis: 'lain@contoh.test' }, s2), 'KONFIRMASI');
  sa = s2; ok(api('konfirmasi', { kunci: KB }, sa));
});

cek('kirim email uji ke alamat teknis; email teknis tidak pernah membuat pemberitahuan lonceng', () => {
  const a = surat().length;
  const r = ok(api('sistemUjiEmail', {}, sa)); assert.strictEqual(r.ke, 'teknis@contoh.test');
  const s = suratBaru(a); assert.strictEqual(s.length, 1); assert.strictEqual(s[0].to, 'teknis@contoh.test'); assert.match(s[0].subject, /Uji email teknis/);
  assert.match(s[0].htmlBody, /Pengaturan Sistem/); assert.ok(s[0].body.length > 20);
  assert.strictEqual(loncengTeknis().length, 0);
});

cek('email uji gagal (izin / kuota): pesan Google dan saran perbaikannya tampil, hasilnya tercatat di Pengaturan Sistem dan Cek Keamanan', () => {
  const asli = ctx.MailApp.sendEmail;
  ctx.MailApp.sendEmail = () => { throw new Error('You do not have permission to call MailApp.sendEmail. Required permissions: https://www.googleapis.com/auth/script.send_mail'); };
  try {
    const r = tolak(api('sistemUjiEmail', {}, sa), '', /Google menolak mengirim email: You do not have permission/);
    assert.match(r.error, /Izin kirim email belum diberikan.*jalankan|Jalankan/);
    const t = ok(api('sistemAtur', {}, sa)).emailTerakhir; assert.strictEqual(t.ok, false); assert.match(t.e, /permission/); assert.strictEqual(t.ke, 'teknis@contoh.test');
    const c = ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Email teknis bisa terkirim'); assert.ok(!c.ok); assert.match(c.pesan, /gagal dikirim/);
    // Email teknis otomatis yang gagal tidak dianggap terkirim: dicoba lagi pada pemeriksaan berikutnya
    assert.strictEqual(ctx.kirimEmailTeknis_('Uji gagal', ['x'], 'uji_gagal'), false);
    // Pesan yang dilihat pemilik di HP: daftar izin di appsscript.json kurang -> saran mengganti appsscript.json (setup saja tidak cukup)
    ctx.MailApp.sendEmail = () => { throw new Error('Specified permissions are not sufficient to call MailApp.sendEmail. Required permissions: https://www.googleapis.com/auth/script.send_mail'); };
    const rm = tolak(api('sistemUjiEmail', {}, sa)).error;
    assert.match(rm, /appsscript\.json di proyek Apps Script belum memuat izin kirim email/); assert.match(rm, /Show "appsscript\.json"/); assert.match(rm, /apps-script-gabungan\/appsscript\.json/);
    assert.match(ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Email teknis bisa terkirim').pesan, /ganti seluruh isinya/);
    // Setup memberi peringatan di Execution log kalau izin email belum ada
    const kuota = ctx.MailApp.getRemainingDailyQuota; ctx.MailApp.getRemainingDailyQuota = () => { throw new Error('Specified permissions are not sufficient to call MailApp.getRemainingDailyQuota.'); };
    try { ctx.setup(); } finally { ctx.MailApp.getRemainingDailyQuota = kuota; }
    assert.ok(gas.logs.some((l) => /PERHATIAN: email belum bisa dikirim\. File appsscript\.json/.test(l)), 'peringatan setup');
    // Izin ada di appsscript.json tapi tidak dicentang di layar izin Google: setup meminta SEMUA izin lagi, dan sarannya mencentang Pilih semua
    assert.ok(ctx.ScriptApp.mintaIzin.length > 0 && ctx.ScriptApp.mintaIzin.every((x) => x === 'FULL'), 'setup memanggil requireAllScopes(FULL)');
    ctx.MailApp.sendEmail = () => { throw new Error('You do not have permission to call MailApp.sendEmail. Required permissions: https://www.googleapis.com/auth/script.send_mail'); };
    assert.match(tolak(api('sistemUjiEmail', {}, sa)).error, /tidak dicentang[\s\S]*Pilih semua[\s\S]*myaccount\.google\.com\/connections/);
    ctx.MailApp.sendEmail = () => { throw new Error('Service invoked too many times for one day: email.'); };
    assert.match(tolak(api('sistemUjiEmail', {}, sa)).error, /Kuota email harian Google habis/);
  } finally { ctx.MailApp.sendEmail = asli; }
  const a = surat().length;
  assert.strictEqual(ctx.kirimEmailTeknis_('Uji gagal', ['x'], 'uji_gagal'), true, 'dicoba lagi setelah Google bisa mengirim');
  assert.strictEqual(suratBaru(a).length, 1);
  assert.strictEqual(ctx.kirimEmailTeknis_('Uji gagal', ['x'], 'uji_gagal'), false, 'yang sudah terkirim tidak dikirim dua kali dalam 20 jam');
  // Uji alamat yang baru diketik (belum disimpan); setelah berhasil, Cek Keamanan aman lagi
  const r2 = ok(api('sistemUjiEmail', { ke: 'Baru@Contoh.test' }, sa)); assert.strictEqual(r2.ke, 'baru@contoh.test');
  assert.strictEqual(surat()[surat().length - 1].to, 'baru@contoh.test');
  assert.strictEqual(ok(api('sistemAtur', {}, sa)).emailTeknis, 'teknis@contoh.test', 'menguji tidak menyimpan alamatnya');
  tolak(api('sistemUjiEmail', { ke: 'bukan email' }, sa), '', /Alamat email tidak valid/);
  assert.ok(ctx.aksiCekKeamanan_().hasil.find((x) => x.judul === 'Email teknis bisa terkirim').ok);
  assert.strictEqual(loncengTeknis().length, 0, 'tetap tidak lewat lonceng');
});

cek('batas angka: rentang divalidasi; kas, kamar, layanan, extend, dan bonus mengikuti pengaturan; profil membawa batasnya', () => {
  tolak(api('sistemSimpan', { batas: { kasMaks: 50000 } }, sa), '', /Pengeluaran kas paling banyak harus/);
  tolak(api('sistemSimpan', { batas: { bonusStaff: 40, bonusAdmin: 31 } }, sa), '', /tidak boleh lebih besar/);
  tolak(api('sistemSimpan', { batas: { extendMaks: 1.5 } }, sa));
  tolak(api('sistemSimpan', { batas: 'banyak' }, sa), '', /tidak valid/);
  // Bawaan: kas 6 juta ditolak, 81 kamar ditolak, extend 61 ditolak, bonus staff 3 ditolak
  const kamar81 = Array.from({ length: 81 }, (_, i) => ({ nama: 'K' + (i + 1), harga: 100000, lokasi: 'toko' }));
  tolak(api('hsSimpanAtur', { kamar: kamar81, motor: [] }, T.admin), '', /Paling banyak 80 kamar/);
  ok(api('hsSimpanAtur', { kamar: kamar81.slice(0, 3), motor: [] }, T.admin));
  tolak(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Perlengkapan', jumlah: 6000000 }, T.gym), '', /paling banyak Rp5\.000\.000/);
  tolak(api('gymSimpan', { nama: 'Ani', kategori: 'local', paket: '1m', mulai: '2027-01-04', metode: 'tunai', bonus: 3, bonusAlasan: 'promo' }, T.gym), '', /paling banyak 2 hari/);
  const K = ok(api('hsAtur', {}, T.admin)).kamar[0].id;
  const g = ok(api('hsSimpan', { kamar: K, tamu: 'Tamu Lama', checkin: '2027-01-04', checkout: '2027-01-05', langsungMasuk: true }, T.hs)).grup;
  const idRes = tabel('Hs_Reservasi').find((r) => r.grup === g).id;
  tolak(api('hsExtend', { id: idRes, malam: 61 }, T.hs), '', /Paling banyak 60 malam/);
  // Kamar sudah ada 3: batas kamar tidak boleh di bawahnya
  tolak(api('sistemSimpan', { batas: { kamarMaks: 2 } }, sa), '', /Sudah ada 3 kamar/);
  const d = ok(api('sistemSimpan', { batas: { kasMaks: 10000000, kamarMaks: 120, layananMaks: 60, extendMaks: 90, bonusAdmin: 45, bonusStaff: 5 } }, sa));
  assert.deepStrictEqual(d.batas, { kasMaks: 10000000, kamarMaks: 120, layananMaks: 60, extendMaks: 90, bonusAdmin: 45, bonusStaff: 5 });
  // 3 kamar lama (satu ada tamunya) tetap, ditambah 78 kamar baru = 81
  const lama = ok(api('hsAtur', {}, T.admin)).kamar.map((k) => ({ id: k.id, nama: k.nama, harga: k.harga, lokasi: 'toko' }));
  ok(api('hsSimpanAtur', { kamar: lama.concat(kamar81.slice(3)), motor: [] }, T.admin));
  assert.strictEqual(ok(api('hsAtur', {}, T.admin)).kamar.length, 81);
  ok(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Perlengkapan', jumlah: 6000000 }, T.gym));
  ok(api('gymSimpan', { nama: 'Ani', kategori: 'local', paket: '1m', mulai: '2027-01-04', metode: 'tunai', bonus: 5, bonusAlasan: 'promo' }, T.gym));
  tolak(api('gymSimpan', { nama: 'Ani', kategori: 'local', paket: '1m', mulai: '2027-01-04', metode: 'tunai', bonus: 6, bonusAlasan: 'promo' }, T.gym), '', /paling banyak 5 hari/);
  ok(api('hsExtend', { id: idRes, malam: 61 }, T.hs));
  assert.deepStrictEqual(ok(api('profil', {}, T.gym)).user.batas.bonusStaff, 5);
  assert.ok(tabel('Log').some((x) => x.aksi === 'SISTEM_PENGATURAN' && /kasMaks 5000000 > 10000000/.test(x.rincian)));
  // Isi pengaturan rusak (diketik langsung di Sheets): kembali ke bawaan, tidak mengunci aplikasi
  ctx.setAtur_('sistem.batas', { kasMaks: 'banyak', kamarMaks: -1 });
  assert.strictEqual(ctx.batas_('kasMaks'), 5000000); assert.strictEqual(ctx.batas_('kamarMaks'), 80);
  ctx.setAtur_('sistem.batas', { kasMaks: 10000000, kamarMaks: 120, layananMaks: 60, extendMaks: 90, bonusAdmin: 45, bonusStaff: 5 });
});

// ---------------- Pemicu: berhasil, gagal, macet ----------------
cek('setiap pemicu mencatat kapan berhasil; galat langsung dikirim ke email teknis sekali (tidak berulang dalam sehari)', () => {
  ctx.backupMingguan();
  assert.ok(ctx.bacaJalan_('backupMingguan').o > 0);
  const asli = ctx.buatBackup_, a = surat().length;
  ctx.buatBackup_ = () => { throw new Error('Drive penuh, file tidak bisa dibuat'); };
  assert.throws(() => ctx.backupMingguan(), /Drive penuh/);
  assert.throws(() => ctx.backupMingguan(), /Drive penuh/);
  ctx.buatBackup_ = asli;
  const j = ctx.bacaJalan_('backupMingguan'); assert.ok(j.g >= j.o); assert.match(j.e, /Drive penuh/);
  const s = suratBaru(a); assert.strictEqual(s.length, 1, 'galat yang sama hanya diemail sekali');
  assert.match(s[0].subject, /Backup mingguan gagal berjalan/); assert.match(s[0].body, /Drive penuh/); assert.strictEqual(s[0].to, 'teknis@contoh.test');
  // Ringkasan di Pengaturan Sistem menampilkan galat terakhir
  const p = ok(api('sistemAtur', {}, sa)).kesehatan.find((x) => x.fn === 'backupMingguan');
  assert.ok(p.terpasang); assert.match(p.galat, /Drive penuh/);
  ctx.backupMingguan(); assert.strictEqual(ok(api('sistemAtur', {}, sa)).kesehatan.find((x) => x.fn === 'backupMingguan').galat, '');
  assert.strictEqual(loncengTeknis().length, 0);
});

cek('pemeriksaan harian: normal tidak mengirim apa-apa; backup macet 10 hari -> email; tidak berulang tiap hari; diulang setelah 3 hari; email "normal kembali" sekali', () => {
  semuaJalan(); gas.props.KESEHATAN_TERAKHIR = '0'; delete gas.props.KESEHATAN_EMAIL;
  let a = surat().length;
  assert.deepStrictEqual(Array.from(ctx.cekKesehatanHarian_('pemicu')), []); assert.strictEqual(suratBaru(a).length, 0);
  // 10 hari: pengingat jam-an tetap jalan, backup tidak
  for (let i = 0; i < 10; i++) { maju(24); ['pengingatCheckout', 'pengingatTutupKasir', 'laporanBulanan', 'arsipOtomatis', 'pengingatClosing'].forEach((f) => ctx.catatJalan_(f, true)); }
  a = surat().length;
  const mm = ctx.cekKesehatanHarian_('pemicu');
  assert.deepStrictEqual(Array.from(mm, (x) => x.kode), ['macet_backupMingguan']);
  let s = suratBaru(a); assert.strictEqual(s.length, 1); assert.match(s[0].subject, /Backup mingguan tidak berjalan/); assert.match(s[0].body, /terakhir berhasil .* \(\d+ hari lalu\)/);
  // Kurang dari 20 jam: tidak diperiksa lagi
  maju(5); a = surat().length; assert.strictEqual(ctx.cekKesehatanHarian_('pemicu'), null); assert.strictEqual(suratBaru(a).length, 0);
  // Hari berikutnya: masalah sama, belum 3 hari -> tidak diemail lagi
  maju(20); ['pengingatCheckout', 'pengingatClosing'].forEach((f) => ctx.catatJalan_(f, true)); a = surat().length; ctx.cekKesehatanHarian_('pemicu'); assert.strictEqual(suratBaru(a).length, 0);
  // Lewat 3 hari: diingatkan lagi
  maju(24 * 3); ['pengingatCheckout', 'pengingatTutupKasir', 'pengingatClosing'].forEach((f) => ctx.catatJalan_(f, true)); a = surat().length; ctx.cekKesehatanHarian_('pemicu');
  assert.strictEqual(suratBaru(a).length, 1);
  // Backup jalan lagi -> email "Semua kembali normal" sekali, lalu diam
  ctx.backupMingguan(); maju(24); ['pengingatCheckout', 'pengingatTutupKasir', 'pengingatClosing'].forEach((f) => ctx.catatJalan_(f, true));
  a = surat().length; ctx.cekKesehatanHarian_('pemicu'); s = suratBaru(a); assert.strictEqual(s.length, 1); assert.match(s[0].subject, /Semua kembali normal/);
  maju(24); ['pengingatCheckout', 'pengingatTutupKasir', 'pengingatClosing'].forEach((f) => ctx.catatJalan_(f, true)); a = surat().length; ctx.cekKesehatanHarian_('pemicu'); assert.strictEqual(suratBaru(a).length, 0);
  assert.strictEqual(loncengTeknis().length, 0, 'tidak ada pemberitahuan teknis di lonceng');
});

cek('pemicu jam-an menjalankan pemeriksaan harian (sekali sehari, lewat pengingatCheckout)', () => {
  semuaJalan(); gas.props.KESEHATAN_TERAKHIR = '0';
  ctx.pengingatCheckout();
  const t1 = Number(gas.props.KESEHATAN_TERAKHIR); assert.ok(t1 > 0);
  maju(1); ctx.pengingatCheckout(); assert.strictEqual(Number(gas.props.KESEHATAN_TERAKHIR), t1, 'satu jam kemudian tidak diperiksa lagi');
  // 21 jam tanpa pemicu jam-an lain berjalan: pemicu ini mencatat keberhasilannya dulu, jadi tidak melaporkan dirinya macet
  maju(21); const a = surat().length; ctx.pengingatCheckout(); assert.ok(Number(gas.props.KESEHATAN_TERAKHIR) > t1);
  assert.ok(!suratBaru(a).some((x) => /Pengingat check-out dan member/.test(x.body)), 'pemicu tidak melaporkan dirinya sendiri');
});

cek('semua pemicu mati: pemeriksaan berjalan dari pemakaian aplikasi (permintaan staff), paling cepat sekali sehari', () => {
  semuaJalan(); gas.props.KESEHATAN_TERAKHIR = '0'; delete gas.props.KESEHATAN_EMAIL;
  assert.deepStrictEqual(Array.from(ctx.cekKesehatanHarian_('pemicu')), []); // terakhir diperiksa sekarang, semua normal
  maju(25); masuk();
  const a1 = Number(gas.props.KESEHATAN_TERAKHIR);
  ok(api('tokoHariIni', {}, T.toko)); assert.strictEqual(Number(gas.props.KESEHATAN_TERAKHIR), a1, 'kurang dari 26 jam: tidak diperiksa dari permintaan');
  // Sudah 2 hari tidak ada pemeriksaan jam-an dan tidak ada pemicu yang jalan
  maju(24); const a = surat().length;
  masuk(); ok(api('tokoHariIni', {}, T.toko)); // permintaan pertama (masuk) sudah menjalankan pemeriksaan
  const s = suratBaru(a); assert.strictEqual(s.length, 1);
  assert.match(s[0].body, /Pengingat check-out dan member tidak berjalan/); assert.match(s[0].body, /berjalan dari pemakaian aplikasi/);
  const b = surat().length; ok(api('tokoHariIni', {}, T.toko)); ok(api('profil', {}, T.toko)); assert.strictEqual(suratBaru(b).length, 0, 'tidak dobel');
  semuaJalan();
});

cek('pemicu terhapus (tidak terpasang) dan galat terakhir tampil di Cek Keamanan', () => {
  masukBos(); semuaJalan();
  const simpan = gas.triggers.slice(); const i = gas.triggers.findIndex((t) => t.getHandlerFunction() === 'laporanBulanan'); gas.triggers.splice(i, 1);
  let h = ok(api('cekKeamanan', {}, sa)).hasil.find((x) => x.judul === 'Pemicu otomatis terpasang dan berjalan');
  assert.ok(!h.ok); assert.match(h.pesan, /Email rekap bulanan tidak ada di Apps Script\. .*jalankan fungsi setup/);
  gas.triggers.length = 0; simpan.forEach((t) => gas.triggers.push(t));
  ctx.catatJalan_('pengingatTutupKasir', false, 'Service Spreadsheets timed out');
  h = ok(api('cekKeamanan', {}, sa)).hasil.find((x) => x.judul === 'Pemicu otomatis terpasang dan berjalan');
  assert.ok(!h.ok); assert.match(h.pesan, /Pengingat tutup kasir gagal pada percobaan|gagal: Service Spreadsheets timed out/);
  semuaJalan();
  assert.ok(ok(api('cekKeamanan', {}, sa)).hasil.find((x) => x.judul === 'Pemicu otomatis terpasang dan berjalan').ok);
});

cek('Drive 86% -> email "mulai penuh"; 96% -> email "hampir penuh"; Cek Keamanan dan Pengaturan Sistem menampilkannya', () => {
  semuaJalan(); gas.props.KESEHATAN_TERAKHIR = '0'; delete gas.props.KESEHATAN_EMAIL;
  gas.ruangDrive.pakai = 12.9e9; gas.ruangDrive.batas = 15e9;
  let a = surat().length; ctx.cekKesehatanHarian_('pemicu');
  let s = suratBaru(a); assert.strictEqual(s.length, 1); assert.match(s[0].subject, /Google Drive mulai penuh/); assert.match(s[0].body, /86% \(12,9 GB dari 15 GB\)/);
  const d = ok(api('sistemAtur', {}, sa)).drive; assert.strictEqual(d.persen, 86);
  assert.ok(!ok(api('cekKeamanan', {}, sa)).hasil.find((x) => x.judul === 'Ruang Google Drive cukup').ok);
  gas.ruangDrive.pakai = 14.5e9; maju(21); semuaJalan(); a = surat().length; ctx.cekKesehatanHarian_('pemicu');
  s = suratBaru(a); assert.strictEqual(s.length, 1); assert.match(s[0].subject, /Google Drive hampir penuh/);
  // Kuota tak terbatas (batas 0): tidak diperiksa
  gas.ruangDrive.batas = 0; assert.ok(!ctx.masalahTeknis_(false).some((x) => /^drive/.test(x.kode)));
  gas.ruangDrive.pakai = 2e9; gas.ruangDrive.batas = 15e9;
  assert.strictEqual(loncengTeknis().length, 0);
});

// ---------------- Arsip terlambat, backup bulanan, pengingat unduh ----------------
cek('arsip terlambat terdeteksi (bulan lalu belum diarsip lewat tanggal 6), lalu hilang setelah diarsip', () => {
  semuaJalan();
  setJam('2027-02-07T10:00:00+08:00'); masuk(); semuaJalan();
  const mm = ctx.masalahTeknis_(false).filter((x) => /^arsip_/.test(x.kode));
  assert.strictEqual(mm.length, 1); assert.match(mm[0].isi, /2027-01/);
  ctx.arsipOtomatis(); semuaJalan();
  assert.strictEqual(ctx.masalahTeknis_(false).filter((x) => /^arsip_/.test(x.kode)).length, 0);
  // Tanggal 5 dan 6 belum dianggap terlambat (arsip berjalan tanggal 5)
  setJam('2027-03-06T10:00:00+08:00'); ok(api('profil', {}, ok(api('masuk', { username: 'uji.toko', kunci: kunci('Sanditoko!9', 'uji.toko') })).token));
  assert.strictEqual(ctx.masalahTeknis_(false).filter((x) => /^arsip_/.test(x.kode)).length, 0);
});

cek('bulan yang SUDAH diarsip lalu dapat pelunasan susulan (tamu belum bayar, tamu mitra) bukan "arsip terlambat"; ikut arsip berikutnya', () => {
  setJam('2027-03-08T10:00:00+08:00'); masuk(); semuaJalan();
  // Tamu gym Februari yang belum bayar (tetap di database utama setelah arsip 5 Maret), dilunasi transfer 8 Maret
  const id = ok(api('gymSimpan', { kategori: 'local', paket: '1x', status: 'belum', tanggal: '2027-02-27' }, T.admin)).id;
  setJam('2027-03-05T02:00:00+08:00'); ctx.arsipOtomatis();
  setJam('2027-03-08T10:00:00+08:00'); masuk(); semuaJalan();
  assert.ok(tabel('Arsip_Index').some((x) => x.bulan === '2027-02'));
  ok(api('gymLunas', { id, metode: 'tf' }, T.admin));
  assert.strictEqual(ctx.masalahTeknis_(false).filter((x) => /^arsip_/.test(x.kode)).length, 0, 'bukan arsip terlambat');
  // Rekap Februari langsung benar (tidak menunggu arsip April)
  assert.strictEqual(ctx.hitungUlangRekap_('2027-02').berubah.length, 0);
  // Arsip 5 April memindahkannya ke file arsip Februari
  setJam('2027-04-05T02:00:00+08:00'); ctx.arsipOtomatis();
  assert.ok(!tabel('Gym_Kunjungan').some((x) => x.id === id), 'pindah ke arsip Februari');
  assert.ok(ctx.bacaTabel_('Gym_Kunjungan', ctx.bukaSS_(tabel('Arsip_Index').find((x) => x.bulan === '2027-02').fileId)).some((x) => x.id === id));
});

cek('backup: 8 terbaru + backup pertama tiap bulan selama 24 bulan (simulasi 30 bulan backup mingguan)', () => {
  Object.values(gas.files).filter((f) => /^Backup_/.test(f.name)).forEach((f) => { f.trashed = true; });
  setJam('2027-03-07T03:00:00+08:00');
  for (let i = 0; i < 130; i++) { ctx.buatBackup_(ctx.SISTEM); maju(24 * 7); }
  maju(-24 * 7); // backup terakhir
  const tersisa = Object.values(gas.files).filter((f) => /^Backup_/.test(f.name) && !f.trashed).map((f) => f.name).sort().reverse();
  const semua = Object.values(gas.files).filter((f) => /^Backup_/.test(f.name)).map((f) => f.name).filter((x) => x >= 'Backup_2027-03-07').sort().reverse();
  const kini = ctx.bulanIni_(), batasBulan = ctx.geserBulan_(kini, -23), harap = new Set(semua.slice(0, 8)), bulan = {};
  semua.slice().reverse().forEach((x) => { const b = x.slice(7, 14); if (b >= batasBulan && !bulan[b]) { bulan[b] = true; harap.add(x); } });
  assert.deepStrictEqual(tersisa, [...harap].sort().reverse());
  assert.ok(tersisa.length >= 24 && tersisa.length <= 32, 'jumlah backup tersimpan: ' + tersisa.length);
  // Bulan tertua yang disimpan = 23 bulan sebelum bulan berjalan
  assert.strictEqual(tersisa[tersisa.length - 1].slice(7, 14), batasBulan);
});

cek('pengingat unduh backup ke luar akun: Januari/April/Juli/Oktober, sekali per bulan itu', () => {
  semuaJalan();
  setJam('2029-04-01T03:00:00+08:00'); delete gas.props.PENGINGAT_UNDUH;
  let a = surat().length; ctx.backupMingguan(); let s = suratBaru(a).filter((x) => /simpan salinan backup/.test(x.subject));
  assert.strictEqual(s.length, 1); assert.match(s[0].body, /folder Backup/);
  maju(24 * 7); a = surat().length; ctx.backupMingguan(); assert.strictEqual(suratBaru(a).filter((x) => /simpan salinan/.test(x.subject)).length, 0);
  setJam('2029-05-06T03:00:00+08:00'); a = surat().length; ctx.backupMingguan(); assert.strictEqual(suratBaru(a).filter((x) => /simpan salinan/.test(x.subject)).length, 0);
  setJam('2029-07-01T03:00:00+08:00'); a = surat().length; ctx.backupMingguan(); assert.strictEqual(suratBaru(a).filter((x) => /simpan salinan/.test(x.subject)).length, 1);
});

// ---------------- Rekap toko dari catatan asli ----------------
cek('rekap toko yang melenceng diperbaiki "Hitung ulang rekap"; tutup kasir lintas bulan ikut terhitung', () => {
  setJam('2030-01-30T09:00:00+08:00'); masuk(); masukBos(); semuaJalan();
  const tutup = (tgl, jual, laba) => { const h = ok(api('tokoHariIni', { sampai: tgl }, T.admin)), s = h.uangKemarin + jual + h.ringkasan.kas; ok(api('tokoTutup', { tanggal: tgl, penjualan: jual, laba, fisik: s, setor: 0, seharusnya: s }, T.admin)); };
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 200000, bank: 'BRI', admin: 5000 }, T.toko)); tutup('2030-01-30', 1000000, 150000);
  // 31 Januari tidak ditutup; 1 Februari ditutup sekaligus (catatan 31 Jan ikut tutup Februari)
  setJam('2030-01-31T10:00:00+08:00'); masuk(); ok(api('tokoSimpan', { jenis: 'transfer', nominal: 300000, bank: 'BRI', admin: 7000 }, T.toko));
  setJam('2030-02-01T21:00:00+08:00'); masuk(); masukBos(); ok(api('tokoSimpan', { jenis: 'transfer', nominal: 100000, bank: 'BRI', admin: 3000 }, T.toko));
  tutup('2030-02-01', 800000, 90000);
  const asliJan = ctx.bacaRekap_('2030-01', 'toko'), asliFeb = ctx.bacaRekap_('2030-02', 'toko');
  assert.strictEqual(asliFeb.admin, 10000); assert.strictEqual(asliFeb.transfer, 400000); assert.strictEqual(asliJan.admin, 5000);
  // Sudah cocok: tidak ada yang diubah
  assert.deepStrictEqual(ok(api('hitungUlangRekap', { bulan: '2030-02' }, sa)).berubah, []);
  // Rekap rusak (misalnya tutup kasir terputus di tengah jalan)
  ctx.simpanRekap_('2030-02', 'toko', Object.assign({}, asliFeb, { laba: 1, admin: 0 }));
  const r = ok(api('hitungUlangRekap', { bulan: '2030-02' }, sa));
  assert.deepStrictEqual(r.berubah.map((x) => x.unit + '.' + x.kunci).sort(), ['toko.admin', 'toko.laba']);
  sama(ctx.bacaRekap_('2030-02', 'toko'), asliFeb);
  assert.ok(tabel('Log').some((x) => x.aksi === 'REKAP_ULANG' && /2030-02: 2 angka diperbaiki/.test(x.rincian)));
  tolak(api('hitungUlangRekap', { bulan: '2099-01' }, sa), '', /Bulan tidak valid/);
  tolak(api('hitungUlangRekap', { bulan: 'kemarin' }, sa), '', /Bulan tidak valid/);
});
function sama(a, b) { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))); }

cek('saat arsip: rekap toko dihitung ulang dari catatan asli; kalau melenceng diperbaiki + email teknis + log (catatan 31 Jan sudah di arsip Januari)', () => {
  setJam('2030-02-05T02:00:00+08:00'); semuaJalan(); ctx.arsipOtomatis(); // Januari diarsip, catatan 31 Jan (tutup Februari) ikut arsip Januari
  assert.ok(tabel('Arsip_Index').some((x) => x.bulan === '2030-01'));
  const asliFeb = ctx.bacaRekap_('2030-02', 'toko');
  ctx.simpanRekap_('2030-02', 'toko', Object.assign({}, asliFeb, { transfer: 99 }));
  setJam('2030-03-05T02:00:00+08:00'); const a = surat().length; ctx.arsipOtomatis();
  sama(ctx.bacaRekap_('2030-02', 'toko'), asliFeb);
  const s = suratBaru(a).filter((x) => /Rekap toko 2030-02 diperbaiki/.test(x.subject)); assert.strictEqual(s.length, 1);
  assert.match(s[0].body, /transfer: Rp99 menjadi Rp400\.000/);
  assert.ok(tabel('Log').some((x) => x.aksi === 'REKAP_ULANG' && /2030-02 toko diperbaiki saat arsip/.test(x.rincian)));
  // Rekap yang benar tidak memicu email apa pun saat arsip
  assert.strictEqual(suratBaru(a).filter((x) => /Rekap toko 2030-01/.test(x.subject)).length, 0);
});

cek('hitung ulang rekap bulan arsip: gym, homestay, kas, biaya dari file arsip; daftar bulan untuk "semua bulan"', () => {
  masuk(); masukBos();
  const d = ok(api('daftarRekap', {}, sa)); assert.ok(d.bulan.includes('2030-01') && d.bulan.includes('2030-02') && d.bulan.includes(ctx.bulanIni_()));
  assert.deepStrictEqual(d.bulan, d.bulan.slice().sort());
  const asliGym = ctx.bacaRekap_('2027-01', 'gym'), asliKas = ctx.bacaRekap_('2027-01', 'kas');
  ctx.simpanRekap_('2027-01', 'gym', Object.assign({}, asliGym, { total: 123 })); ctx.simpanRekap_('2027-01', 'kas', { gym: 1 });
  const r = ok(api('hitungUlangRekap', { bulan: '2027-01' }, sa)); assert.ok(r.arsip);
  assert.ok(r.berubah.some((x) => x.unit === 'gym' && x.kunci === 'total' && x.lama === 123));
  assert.ok(r.berubah.some((x) => x.unit === 'kas' && x.kunci === 'gym'));
  sama(ctx.bacaRekap_('2027-01', 'gym'), asliGym); sama(ctx.bacaRekap_('2027-01', 'kas'), asliKas);
  // Laporan bulan itu memakai angka yang sudah benar
  assert.strictEqual(ok(api('laporan', { bulan: '2027-01' }, T.admin)).tahun[0].ringkas.gym, asliGym.total || 0);
  assert.ok(ctx.aksiCekKeamanan_().hasil.find((h) => h.judul === 'Isi arsip tidak diubah').ok);
});

// ---------------- Kosongkan data latihan ----------------
cek('kosongkan data latihan ikut membersihkan lonceng (aplikasi baru, sebelum arsip pertama)', () => {
  const m2 = muat(new Date(Date.parse('2027-01-10T09:00:00+08:00')).toISOString());
  m2.ctx.setup(); const b2 = m2.aktivasiLog(), k2 = m2.kunci('rahasiaBesar77', b2.user);
  const ok2 = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
  ok2(m2.api('aktivasi', { username: b2.user, kode: b2.kode, kunci: k2 })); const s2 = ok2(m2.api('masuk', { username: b2.user, kunci: k2 })).token;
  ok2(m2.api('konfirmasi', { kunci: k2 }, s2)); ok2(m2.api('aktifkan2fa', { kode: m2.totp(ok2(m2.api('mulai2fa', {}, s2)).rahasia) }, s2));
  m2.ctx.kirimNotif_('unit:toko', 'Stok habis: Galon', 'uji', '', { u: 'SISTEM', n: 'Uji' });
  m2.gas.props.NOTIF_MEMBER = '{"M1":"2027-01-12"}';
  assert.strictEqual(m2.ctx.bacaTabel_('Notif').length, 1);
  const r = ok2(m2.api('kosongkanLatihan', { konfirmasi: 'KOSONGKAN' }, s2));
  assert.strictEqual(r.jumlah.Notif, 1);
  assert.strictEqual(m2.ctx.bacaTabel_('Notif').length, 0); assert.ok(!('NOTIF_MEMBER' in m2.gas.props));
});

console.log(n + ' pengujian umur panjang aplikasi lulus');
