/**
 * Dijalankan dari editor Apps Script.
 *   setup              : pertama kali, dan setelah kode diperbarui. Data tidak dihapus.
 *   pulihkanSuperadmin : bila superadmin lupa password atau kehilangan HP.
 * Kode aktivasi hanya muncul di Execution log milik pemilik script.
 */
function setup() {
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
      if (['arsipOtomatis', 'backupMingguan', 'laporanBulanan'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('arsipOtomatis').timeBased().onMonthDay(APP.TANGGAL_ARSIP).atHour(2).create();
    ScriptApp.newTrigger('backupMingguan').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
    ScriptApp.newTrigger('laporanBulanan').timeBased().onMonthDay(1).atHour(8).create();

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
