/**
 * Arsip bulanan dan backup.
 * Tanggal 5: semua bulan yang sudah lewat dipindah ke satu file Arsip_YYYY-MM.
 * Aman diulang: baris yang sudah tersalin tidak disalin dua kali, dan data utama
 * baru dihapus setelah isi arsip terbukti sama persis.
 */

function folderUtama_() {
  var id = props_().getProperty('FOLDER_ID');
  if (!id) throw new Error('Folder belum dibuat. Jalankan setup.');
  return DriveApp.getFolderById(id);
}

function subfolder_(induk, nama) {
  var it = induk.getFoldersByName(nama);
  while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) return f; }
  return induk.createFolder(nama);
}

function denganKunci_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(120000);
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

var SISTEM = { id: 'SISTEM', username: 'sistem' };

function isiBaris_(nama, r) { return JSON.stringify(SKEMA[nama].map(function (k) { return r[k]; })); }

/**
 * Sidik arsip dihitung dari kolom yang ADA DI FILE ARSIP ITU (judul baris 1), dengan urutannya sendiri. Jadi kolom baru di versi
 * aplikasi berikutnya tidak membuat arsip lama dianggap berubah; angka yang diubah orang tetap ketahuan.
 * Hasilnya sama dengan cara lama (semua kolom SKEMA saat arsip dibuat), karena saat itu judul file = SKEMA.
 */
function isiSheetArsip_(sh) {
  var isi = bacaSheet_(sh), pakai = [];
  isi.kepala.forEach(function (k, j) { if (k) pakai.push(j); });
  return isi.baris.filter(function (r) { return pakai.some(function (j) { return (r[j] || '') !== ''; }); })
    .map(function (r) { return JSON.stringify(pakai.map(function (j) { return r[j] === undefined ? '' : r[j]; })); });
}
function sidikArsip_(ss) {
  // Foto baru ikut diarsip sejak v2.12: arsip lama tanpa sheet Foto tetap punya sidik yang sama
  return hmac_('arsip', Object.keys(TABEL_BULANAN).filter(function (t) { return t !== 'Foto' || ss.getSheetByName(t); }).map(function (t) {
    var sh = ss.getSheetByName(t);
    return sh ? t + (sh.getLastRow() < 2 ? '' : isiSheetArsip_(sh).join('\n')) : t;
  }).join('\n\n'));
}

function ikutArsip_(t, r) { return !TABEL_BULANAN[t].syarat || TABEL_BULANAN[t].syarat(r); }

function bulanSiapArsip_() {
  var ini = bulanIni_(), set = {};
  Object.keys(TABEL_BULANAN).forEach(function (t) {
    bacaTabel_(t).forEach(function (r) {
      var b = String(r[TABEL_BULANAN[t].kolom]).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(b) && b < ini && ikutArsip_(t, r)) set[b] = true;
    });
  });
  return Object.keys(set).sort();
}

function arsipkanBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss;
  if (idx) {
    ss = bukaSS_(idx.fileId);
  } else {
    ss = SpreadsheetApp.create('Arsip_' + bulan);
    DriveApp.getFileById(ss.getId()).moveTo(subfolder_(subfolder_(folderUtama_(), 'Arsip'), bulan.slice(0, 4)));
    _ssCache[ss.getId()] = ss;
    tambahBaris_('Arsip_Index', [{ bulan: bulan, fileId: ss.getId(), jumlah: '0', dibuat: sekarangIso_() }]);
    idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0];
  }

  var hapus = {};
  Object.keys(TABEL_BULANAN).forEach(function (t) {
    siapkanSheet_(ss, t);
    var pindah = bacaTabel_(t).filter(function (r) { return String(r[TABEL_BULANAN[t].kolom]).slice(0, 7) === bulan && ikutArsip_(t, r); });
    var ada = {};
    bacaTabel_(t, ss).forEach(function (r) { ada[r.id] = true; });
    tambahBaris_(t, pindah.filter(function (r) { return !ada[r.id]; }), ss);
    hapus[t] = pindah;
  });
  ss.getSheets().forEach(function (sh) {
    if (!TABEL_BULANAN[sh.getName()] && sh.getLastRow() === 0) ss.deleteSheet(sh);
  });
  SpreadsheetApp.flush();

  // Bandingkan isi, bukan hanya jumlah baris
  var total = 0;
  Object.keys(hapus).forEach(function (t) {
    var salinan = {};
    bacaTabel_(t, ss).forEach(function (r) { salinan[r.id] = isiBaris_(t, r); total++; });
    hapus[t].forEach(function (r) {
      if (salinan[r.id] !== isiBaris_(t, r)) throw new Error('Arsip ' + bulan + ' tidak sama dengan data utama. Data utama tidak dihapus.');
    });
  });

  idx.jumlah = String(total);
  SETELAH_ARSIP.forEach(function (fn) { fn(bulan, ss); });
  idx.sidik = sidikArsip_(ss);
  ubahBaris_('Arsip_Index', idx);
  if (hapus.Log && hapus.Log.length) props_().setProperty('LOG_ARSIP', hapus.Log[hapus.Log.length - 1].hash);
  Object.keys(hapus).forEach(function (t) { hapusBaris_(t, hapus[t]); });
  return { bulan: bulan, jumlah: total };
}

function arsipkanSemua_(user) {
  return bulanSiapArsip_().map(function (b) {
    var h = arsipkanBulan_(b);
    catat_(user, 'ARSIP', b + ': ' + h.jumlah + ' baris');
    return h;
  });
}

/** Pemicu tanggal 5. */
function arsipOtomatis() {
  return jalankanPemicu_('arsipOtomatis', function () {
    return denganKunci_(function () {
      var h = arsipkanSemua_(SISTEM);
      // Arsip sudah selesai; kalau penghapusan data lama gagal, cukup dilaporkan (dicoba lagi bulan depan)
      try { hapusDataLama_(SISTEM); } catch (e) {
        kirimEmailTeknis_('Hapus data lama gagal', ['Arsip bulanan sudah selesai, tapi penghapusan member gym dan pelanggan bon yang tidak aktif 1.000 hari gagal: ' + (e.message || e) + '.', 'Tidak ada data yang hilang. Akan dicoba lagi saat arsip bulan depan.'], 'hapus_lama');
      }
      return h;
    });
  });
}

/** Pemicu mingguan. */
function backupMingguan() {
  return jalankanPemicu_('backupMingguan', function () {
    var h = denganKunci_(function () { bersihkanSesi_(); return buatBackup_(SISTEM); });
    try { pengingatUnduhBackup_(); } catch (e) { console.error(e); }
    return h;
  });
}

function buatBackup_(user) {
  var folder = subfolder_(folderUtama_(), 'Backup');
  SpreadsheetApp.flush();
  var nama = 'Backup_' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd_HHmm');
  DriveApp.getFileById(props_().getProperty('DB_ID')).makeCopy(nama, folder);
  var semua = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/^Backup_\d{4}-/.test(f.getName())) semua.push(f); }
  semua.sort(function (a, b) { return b.getName() < a.getName() ? -1 : 1; }); // terbaru dulu
  // Disimpan: 8 terbaru, ditambah backup PERTAMA tiap bulan selama 24 bulan terakhir (untuk kerusakan yang baru ketahuan lama kemudian)
  var simpan = {}, bulanan = {}, batasBulan = geserBulan_(bulanIni_(), -(APP.SIMPAN_BULANAN - 1));
  semua.slice(0, APP.SIMPAN_BACKUP).forEach(function (f) { simpan[f.getName()] = true; });
  semua.slice().reverse().forEach(function (f) { var b = f.getName().slice(7, 14); if (b >= batasBulan && !bulanan[b]) { bulanan[b] = true; simpan[f.getName()] = true; } });
  semua.forEach(function (f) { if (!simpan[f.getName()]) f.setTrashed(true); });
  catat_(user, 'BACKUP', nama);
  return { nama: nama };
}

// ---------- Kosongkan data latihan ----------
// Dipakai sekali sebelum aplikasi dipakai sungguhan. Akun, pengaturan (harga, kamar, paket, layanan), foto, dan log tetap.
var TABEL_LATIHAN = ['Toko_Transaksi', 'Toko_Tutup', 'Toko_Pelanggan', 'Toko_Supplier', 'Toko_Opname', 'Gym_Kunjungan', 'Gym_Member', 'Gym_Mitra',
  'Gym_Penjualan', 'Gym_Opname', 'Gym_Tutup', 'Hs_Reservasi', 'Hs_Tambahan', 'Hs_Rental', 'Hs_Bayar', 'Kas', 'Biaya', 'Rekap_Bulanan', 'Notif'];

// Reboot (semua): semua kecuali akun. Pengaturan usaha (harga, kamar, motor, paket, minuman, galon, mitra, bank, kop, jam closing,
// kategori biaya), daftar foto, dan daftar arsip ikut dipindah; yang tetap: akun, log keamanan, dan pengaturan sistem (email teknis, batas angka).
// Reboot hanya dijalankan pemilik dari editor Apps Script (fungsi rebootAplikasi), tidak dari aplikasi.
var ATUR_SISTEM = /^(sistem|migrasi)\./;
function aksiKosongkanLatihan_(d, sesi) {
  if (String(d.konfirmasi || '').trim() !== 'KOSONGKAN') throw tolak_('Ketik KOSONGKAN (huruf besar) untuk melanjutkan.');
  if (bacaTabel_('Arsip_Index').length) {
    throw tolak_('Arsip bulanan sudah pernah berjalan, artinya aplikasi sudah dipakai sungguhan. Data tidak dikosongkan.');
  }
  return kosongkan_(false, sesi);
}

/**
 * REBOOT, dijalankan pemilik dari editor Apps Script: pilih fungsi rebootAplikasi lalu Run.
 * Run pertama hanya menampilkan apa yang akan dikosongkan (tidak menghapus apa pun). Run kedua dalam 10 menit menjalankan reboot.
 * Yang tetap: daftar akun (password, peran, perangkat), Log, email teknis, batas angka. Semua yang dipindah tersalin ke file LATIHAN di Drive
 * (TRI PUTRI/Arsip/Latihan), dan database dibackup dulu.
 */
function rebootAplikasi() {
  var siap = Number(props_().getProperty('REBOOT_SIAP') || 0);
  if (!siap || Date.now() - siap > 10 * 60000) {
    props_().setProperty('REBOOT_SIAP', String(Date.now()));
    var n = {};
    TABEL_LATIHAN.concat(['Foto', 'Arsip_Index']).forEach(function (t) { var j = bacaTabel_(t).length; if (j) n[t] = j; });
    var pesan = 'REBOOT BELUM DIJALANKAN. Ini pemeriksaan dulu.\n' +
      'Yang akan dipindah ke file LATIHAN di Drive: semua catatan toko, gym, homestay, member, bon, biaya, rekap, lonceng, daftar arsip, daftar foto, ' +
      'dan semua pengaturan usaha (harga, stok, paket gym, mitra, kamar, motor, layanan, kop, bank, jam closing, kategori biaya).\n' +
      'Jumlah baris sekarang: ' + (Object.keys(n).map(function (t) { return t + ' ' + n[t]; }).join(', ') || 'tidak ada data') + '.\n' +
      'Yang tetap: daftar akun (password, peran, perangkat), Log, email teknis, batas angka.\n' +
      'Kalau yakin, jalankan rebootAplikasi SEKALI LAGI dalam 10 menit.';
    console.log(pesan);
    return pesan;
  }
  props_().deleteProperty('REBOOT_SIAP');
  var hasil = denganKunci_(function () { return kosongkan_(true, { u: 'SISTEM', k: 'apps-script', n: 'Pemilik (Apps Script)' }); });
  var selesai = 'REBOOT SELESAI. ' + hasil.total + ' baris dipindah ke file ' + hasil.file + ' (TRI PUTRI/Arsip/Latihan). ' +
    'Akun tetap; semua orang masuk dengan password lama. Isi ulang Pengaturan Toko, Gym, dan Homestay dari aplikasi.';
  console.log(selesai);
  return selesai;
}

function kosongkan_(semua, sesi) {
  buatBackup_(sesi); // jaga-jaga: salinan lengkap sebelum dikosongkan
  var nama = 'LATIHAN Tri Putri ' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HHmm');
  var ss = SpreadsheetApp.create(nama);
  DriveApp.getFileById(ss.getId()).moveTo(subfolder_(subfolder_(folderUtama_(), 'Arsip'), 'Latihan'));
  _ssCache[ss.getId()] = ss;
  var data = {}, jumlah = {}, tabel = TABEL_LATIHAN.concat(semua ? ['Foto', 'Arsip_Index', 'Pengaturan'] : []);
  tabel.forEach(function (t) {
    data[t] = bacaTabel_(t);
    if (t === 'Pengaturan') data[t] = data[t].filter(function (x) { return !ATUR_SISTEM.test(x.kunci); });
    siapkanSheet_(ss, t);
    tambahBaris_(t, data[t], ss);
  });
  ss.getSheets().forEach(function (sh) { if (tabel.indexOf(sh.getName()) === -1 && sh.getLastRow() === 0) ss.deleteSheet(sh); });
  SpreadsheetApp.flush();
  // Hapus dari database utama hanya kalau salinannya lengkap
  tabel.forEach(function (t) {
    if (bacaTabel_(t, ss).length !== data[t].length) throw new Error('Salinan ' + t + ' tidak lengkap. Data utama tidak dikosongkan.');
  });
  tabel.forEach(function (t) {
    hapusBaris_(t, data[t]);
    if (data[t].length) jumlah[t] = data[t].length;
  });
  setAtur_('toko.terakhir', { tanggal: '', sisa: 0, id: '' });
  setAtur_('gym.terakhir', { tanggal: '', sisa: 0, id: '' });
  setAtur_('toko.dibukaUlang', null); setAtur_('gym.dibukaUlang', null);
  setAtur_('toko.bonIpos', null); // saldo bon iPos latihan ikut bersih; diisi lagi lewat Opname bon (saldo awal)
  props_().deleteProperty('NOTIF_MEMBER'); // lonceng latihan ikut bersih; member baru diingatkan dari awal
  props_().deleteProperty('GYM_NOMOR');    // nomor kartu member sungguhan mulai dari 0001
  var total = Object.keys(jumlah).reduce(function (a, t) { return a + jumlah[t]; }, 0);
  if (semua) _aturCache = null;
  catat_(sesi, semua ? 'REBOOT' : 'KOSONGKAN_LATIHAN', total + ' baris dipindah ke ' + nama + ': ' + Object.keys(jumlah).map(function (t) { return t + ' ' + jumlah[t]; }).join(', ').slice(0, 220));
  return { total: total, jumlah: jumlah, file: nama, semua: semua };
}

function aksiDaftarArsip_() {
  return {
    arsip: bacaTabel_('Arsip_Index').map(function (r) {
      return { bulan: r.bulan, jumlah: Number(r.jumlah), dibuat: r.dibuat };
    }).sort(function (a, b) { return a.bulan < b.bulan ? 1 : -1; }),
    siap: bulanSiapArsip_(), tanggal: APP.TANGGAL_ARSIP
  };
}

function aksiArsipkan_(d, sesi) {
  var h = arsipkanSemua_(sesi);
  if (h.length) hapusDataLama_(sesi);
  if (!h.length) throw tolak_('Belum ada bulan yang bisa diarsip.');
  return { hasil: h };
}

function aksiBackup_(d, sesi) { return buatBackup_(sesi); }

function aksiLihatLog_(d) {
  var bulan = String(d.bulan || bulanIni_()), ss = null;
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0];
  if (idx) ss = bukaSS_(idx.fileId);
  var rows = bacaTabel_('Log', ss).filter(function (r) { return r.waktu.slice(0, 7) === bulan; });
  return {
    bulan: bulan, arsip: !!idx, total: rows.length,
    log: rows.slice(-300).reverse().map(function (r) { return { waktu: r.waktu, username: r.username, aksi: r.aksi, rincian: r.rincian }; })
  };
}

// ---------- Cek keamanan ----------

function aksiCekKeamanan_() {
  var hasil = [], cek = function (judul, fn) {
    var masalah;
    try { masalah = fn(); } catch (e) { console.error(e); masalah = 'Pemeriksaan gagal dijalankan.'; }
    hasil.push({ judul: judul, ok: !masalah, pesan: masalah || '' });
  };
  var pribadi = function (f) {
    if (String(f.getSharingAccess()) !== String(DriveApp.Access.PRIVATE)) return 'Bisa dibuka lewat link. Ubah ke "Dibatasi" di Drive.';
    var n = f.getEditors().length + f.getViewers().length;
    return n ? 'Dibagikan ke ' + n + ' orang lain di Drive.' : '';
  };
  var users = bacaTabel_('Users').filter(function (u) { return u.aktif === 'TRUE'; });
  cek('Folder Drive tidak dibagikan', function () { return pribadi(folderUtama_()); });
  cek('Database tidak dibagikan', function () { return pribadi(DriveApp.getFileById(props_().getProperty('DB_ID'))); });
  cek('Log aktivitas utuh', periksaLog_);
  cek('Isi arsip tidak diubah', function () {
    // 12 arsip terbaru saja, supaya tetap cepat
    return bacaTabel_('Arsip_Index').slice(-12).filter(function (r) { return !sama_(r.sidik, sidikArsip_(bukaSS_(r.fileId))); })
      .map(function (r) { return r.bulan; }).join(', ');
  });
  cek('Superadmin memakai verifikasi 2 langkah', function () {
    return users.filter(function (u) { return u.role === 'superadmin' && u.totpAktif !== 'TRUE'; }).map(function (u) { return u.username; }).join(', ');
  });
  cek('Admin memakai verifikasi 2 langkah', function () {
    return users.filter(function (u) { return u.role === 'admin' && u.totpAktif !== 'TRUE'; }).map(function (u) { return u.username; }).join(', ');
  });
  cek('Jumlah superadmin wajar', function () {
    var n = users.filter(function (u) { return u.role === 'superadmin'; }).length;
    return n > 2 ? 'Ada ' + n + ' superadmin. Sebaiknya paling banyak 2.' : '';
  });
  // Masalah teknis yang sama dengan email teknis harian (pemicu, arsip, Drive)
  var teknis = null, tek = function (awal) {
    if (!teknis) teknis = masalahTeknis_(false);
    return teknis.filter(function (x) { return awal.some(function (a) { return x.kode.indexOf(a) === 0; }); }).map(function (x) { return x.isi; }).join(' ');
  };
  cek('Pemicu otomatis terpasang dan berjalan', function () { return tek(['pasang_', 'macet_', 'galat_']); });
  cek('Arsip bulanan tepat waktu', function () { return tek(['arsip_']); });
  cek('Ruang Google Drive cukup', function () { return tek(['drive_']); });
  cek('Setup sesuai versi kode', function () { return tek(['setup']); });
  cek('Email teknis bisa terkirim', function () {
    var x = emailTerakhir_();
    if (!emailTeknis_()) return 'Alamat email teknis belum diisi di Pengaturan Sistem.';
    return x && !x.ok ? 'Email "' + x.j + '" ke ' + x.ke + ' gagal dikirim (' + waktuTeks_(x.w) + '): ' + x.e + '. ' + saranEmail_(x.e) : '';
  });
  return { hasil: hasil };
}
