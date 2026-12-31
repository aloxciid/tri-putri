/**
 * Dijalankan dari editor Apps Script.
 *   setup              : pertama kali, dan setelah kode diperbarui. Data tidak dihapus.
 *   pulihkanSuperadmin : bila superadmin lupa password atau kehilangan HP.
 * Kode aktivasi hanya muncul di Execution log milik pemilik script.
 */
/** Member yang masa aktifnya belum selesai dan belum punya tanggal mulai: dihitung dari rantai paketnya (yang masih ada di database utama). */
function migrasiMulaiMember_() {
  var hari = hariIni_(), per = {}, n = 0;
  bacaTabel_('Gym_Kunjungan').forEach(function (k) { if (k.memberId && k.mulai && k.sampai) (per[k.memberId] = per[k.memberId] || []).push(k); });
  bacaTabel_('Gym_Member').forEach(function (m) {
    if (m.mulai || !m.sampai || m.sampai < hari || !per[m.id]) return;
    var awal = '', akhir = '';
    per[m.id].sort(function (a, b) { return a.mulai < b.mulai ? -1 : 1; }).forEach(function (k) {
      if (!akhir || geserHari_(akhir, 1) < k.mulai) awal = k.mulai;
      if (k.sampai > akhir) akhir = k.sampai;
    });
    if (akhir === m.sampai && awal > hari) { m.mulai = awal; ubahBaris_('Gym_Member', m); n++; }
  });
  return n;
}

function setup() {
  // Layar izin Google bercentang (sejak 2025): izin yang tidak dicentang (misalnya "Kirim email atas nama Anda") membuat fitur itu gagal.
  // Perintah ini menghentikan setup dan menampilkan lagi layar izin sampai SEMUA izin di appsscript.json disetujui.
  if (typeof ScriptApp.requireAllScopes === 'function') ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  denganKunci_(function () {
    var p = props_();
    if (!p.getProperty('SECRET')) {
      if (p.getProperty('DB_ID')) throw new Error('SECRET hilang padahal database sudah ada. Jangan lanjut, periksa Script Properties.');
      p.setProperty('SECRET', [1, 2, 3, 4].map(function () { return Utilities.getUuid().replace(/-/g, ''); }).join(''));
    }

    // Sengaja tidak mencari folder bernama sama, supaya tidak memakai folder yang sudah dibagikan
    var folder;
    if (p.getProperty('FOLDER_ID')) {
      folder = folderUtama_();
    } else {
      folder = DriveApp.getRootFolder().createFolder(APP.FOLDER);
      p.setProperty('FOLDER_ID', folder.getId());
    }
    ['Arsip', 'Backup', 'Foto'].forEach(function (n) { subfolder_(folder, n); });

    var ss;
    if (p.getProperty('DB_ID')) {
      ss = dbUtama_();
    } else {
      ss = SpreadsheetApp.create(APP.DB_NAMA);
      DriveApp.getFileById(ss.getId()).moveTo(folder);
      p.setProperty('DB_ID', ss.getId());
      _ssCache[ss.getId()] = ss;
    }
    Object.keys(SKEMA).forEach(function (n) { siapkanSheet_(ss, n); });
    ss.getSheets().forEach(function (sh) { if (!SKEMA[sh.getName()] && sh.getLastRow() === 0) ss.deleteSheet(sh); });

    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (['arsipOtomatis', 'backupMingguan', 'laporanBulanan', 'pengingatTutupKasir', 'pengingatCheckout', 'pengingatClosing'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('arsipOtomatis').timeBased().onMonthDay(APP.TANGGAL_ARSIP).atHour(2).create();
    ScriptApp.newTrigger('backupMingguan').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
    ScriptApp.newTrigger('laporanBulanan').timeBased().onMonthDay(1).atHour(8).create();
    ScriptApp.newTrigger('pengingatTutupKasir').timeBased().everyDays(1).atHour(7).create();
    ScriptApp.newTrigger('pengingatCheckout').timeBased().everyHours(1).create();
    ScriptApp.newTrigger('pengingatClosing').timeBased().everyMinutes(15).create(); // lonceng 30 menit sebelum jam closing
    p.setProperty('PASANG_PEMICU', String(Date.now())); // acuan pemantau: pemicu yang belum pernah jalan sejak dipasang

    // Sekali saja (v2.6): Staff Gym tidak lagi otomatis memegang homestay gym. Supaya kerja hari ini tidak berubah,
    // akun Staff Gym yang sudah ada diberi akses tambahan Staff Homestay lokasi gym. Superadmin bisa mencabutnya nanti.
    if (!ambilAtur_('migrasi.staffGymHomestay', false)) {
      var dipindah = [];
      bacaTabel_('Users').forEach(function (x) {
        if (x.role !== 'staffgym') return;
        var a = String(x.akses || '').split(',').filter(Boolean);
        if (a.indexOf('staffhomestay') === -1) a.push('staffhomestay');
        x.akses = a.join(','); if (!x.lokasi) x.lokasi = 'gym';
        ubahBaris_('Users', x); matikanSesi_(x.id); dipindah.push(x.username);
      });
      setAtur_('migrasi.staffGymHomestay', true);
      if (dipindah.length) catat_(SISTEM, 'MIGRASI', 'Staff Gym diberi akses tambahan Staff Homestay lokasi gym: ' + dipindah.join(', '));
    }

    // v2.30: tanggal mulai masa aktif member (paket yang mulainya nanti). Diisi dari catatan paket di database utama.
    var diisi = migrasiMulaiMember_();
    if (diisi) catat_(SISTEM, 'MIGRASI', diisi + ' member diberi tanggal mulai masa aktif.');

    // Sekali (v2.11): nomor member untuk kartu
    var bernomor = migrasiNomorMember_();
    if (bernomor) catat_(SISTEM, 'MIGRASI', bernomor + ' member lama diberi nomor kartu.');

    if (!bacaTabel_('Users').length) {
      // Username dibuat acak supaya tidak bisa ditebak ("admin")
      var u = {
        id: 'U' + acakHex_().slice(0, 12), username: 'bos' + kodeAcak_(5).toLowerCase(), nama: 'Superadmin',
        role: 'superadmin', aktif: 'TRUE', totpAktif: 'FALSE', dibuat: sekarangIso_()
      };
      var kode = buatAktivasi_(u);
      tambahBaris_('Users', [u]);
      catat_(SISTEM, 'SETUP', 'Superadmin pertama dibuat');
      tampilkanAktivasi_(u, kode);
    }
    p.setProperty('SETUP_SKEMA', sidikSkema_()); // susunan kolom di Sheets sudah sesuai kode ini
    // Izin kirim email (email teknis dan rekap bulanan) harus tercantum di appsscript.json
    try { MailApp.getRemainingDailyQuota(); } catch (e) { console.log('PERHATIAN: email belum bisa dikirim. ' + saranEmail_(e) + ' (' + (e.message || e) + ')'); }
    console.log('Setup selesai. Folder Drive: ' + folder.getUrl());
  });
}

function tampilkanAktivasi_(u, kode) {
  console.log('AKTIVASI SUPERADMIN\nUsername : ' + u.username + '\nKode     : ' + kode +
    '\nBuka aplikasi > Aktivasi akun. Berlaku ' + APP.AKTIVASI_JAM + ' jam dan hanya sekali pakai.');
}

function pulihkanSuperadmin() {
  denganKunci_(function () {
    var u = cariUser_(function (x) { return x.role === 'superadmin'; });
    if (!u) throw new Error('Tidak ada akun superadmin.');
    var kode = buatAktivasi_(u);
    u.aktif = 'TRUE'; u.totp = ''; u.totpAktif = 'FALSE'; u.totpLangkah = '';
    ubahBaris_('Users', u);
    matikanSesi_(u.id);
    hapusGagal_(u.username);
    catat_(SISTEM, 'PULIHKAN_SUPERADMIN', u.username);
    tampilkanAktivasi_(u, kode);
  });
}
