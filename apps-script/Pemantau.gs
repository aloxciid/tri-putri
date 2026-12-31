/**
 * PEMANTAU TEKNIS (umur panjang aplikasi)
 * - Setiap pemicu otomatis mencatat kapan terakhir berhasil / gagal.
 * - Sekali sehari kesehatan aplikasi diperiksa: pemicu macet, backup / arsip terlambat, Drive hampir penuh, keutuhan log dan arsip.
 *   Diperiksa dari pemicu jam-an; kalau pemicu itu sendiri mati, dari pemakaian aplikasi (permintaan staff).
 * - Masalah teknis dikirim ke EMAIL TEKNIS (diatur superadmin di Pengaturan Sistem; kosong = pemilik akun Google), bukan ke lonceng.
 * - Pengaturan sistem: email teknis dan batas angka yang dulu tertanam di kode (pengeluaran kas, jumlah kamar, dll.).
 * - Hitung ulang rekap bulanan dari catatan asli (database utama + arsip).
 */

// ---------- Pengaturan sistem ----------
var BATAS_BAWAAN = { kasMaks: 5000000, kamarMaks: 80, layananMaks: 40, extendMaks: 60, bonusAdmin: 31, bonusStaff: 2 };
var BATAS_RENTANG = {
  kasMaks: [100000, 1000000000, 'Pengeluaran kas paling banyak'], kamarMaks: [1, 150, 'Jumlah kamar paling banyak'], // daftar kamar disimpan di satu sel Sheets (maks 50.000 karakter, ±200 kamar)
  layananMaks: [1, 200, 'Jumlah layanan homestay paling banyak'], extendMaks: [1, 365, 'Extend paling banyak (malam)'],
  bonusAdmin: [0, 365, 'Bonus member oleh admin paling banyak (hari)'], bonusStaff: [0, 365, 'Bonus member oleh staff paling banyak (hari)']
};
function batas_(k) {
  var b = ambilAtur_('sistem.batas', {}) || {};
  var v = Number(b[k]);
  return isFinite(v) && v >= BATAS_RENTANG[k][0] && v <= BATAS_RENTANG[k][1] ? v : BATAS_BAWAAN[k];
}
function semuaBatas_() { var o = {}; Object.keys(BATAS_BAWAAN).forEach(function (k) { o[k] = batas_(k); }); return o; }

function emailPemilik_() { try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; } }
/** Alamat email teknis: yang diatur superadmin, atau pemilik akun Google kalau kosong. */
function emailTeknis_() { return String(ambilAtur_('sistem.emailTeknis', '') || '') || emailPemilik_(); }
function cekEmail_(v) {
  v = String(v || '').trim().toLowerCase();
  if (v && (v.length > 120 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(v))) throw tolak_('Alamat email tidak valid.');
  return v;
}

function aksiSistemAtur_() {
  return { emailTeknis: String(ambilAtur_('sistem.emailTeknis', '') || ''), emailPemilik: emailPemilik_(), emailTerakhir: emailTerakhir_(), batas: semuaBatas_(), bawaan: BATAS_BAWAAN,
    rentang: BATAS_RENTANG, kesehatan: ringkasPemicu_(), drive: infoDrive_() };
}
function aksiSistemSimpan_(d, sesi) {
  var beda = [];
  if (d.emailTeknis !== undefined) {
    var e = cekEmail_(d.emailTeknis), lama = String(ambilAtur_('sistem.emailTeknis', '') || '');
    if (e !== lama) { setAtur_('sistem.emailTeknis', e); beda.push('email teknis ' + (lama || '(pemilik akun)') + ' > ' + (e || '(pemilik akun)')); }
  }
  if (d.batas !== undefined) {
    if (!d.batas || typeof d.batas !== 'object' || Array.isArray(d.batas)) throw tolak_('Batas tidak valid.');
    var baru = {}, kini = semuaBatas_();
    Object.keys(BATAS_BAWAAN).forEach(function (k) {
      var v = d.batas[k] === undefined || d.batas[k] === '' ? kini[k] : Number(d.batas[k]), r = BATAS_RENTANG[k];
      if (!isFinite(v) || Math.floor(v) !== v || v < r[0] || v > r[1]) throw tolak_(r[2] + ' harus ' + r[0].toLocaleString('id-ID') + ' sampai ' + r[1].toLocaleString('id-ID') + '.');
      baru[k] = v;
    });
    if (baru.bonusStaff > baru.bonusAdmin) throw tolak_('Bonus oleh staff tidak boleh lebih besar dari bonus oleh admin.');
    var kamar = aturHs_('kamar').length, layanan = aturHs_('layanan').length;
    if (baru.kamarMaks < kamar) throw tolak_('Sudah ada ' + kamar + ' kamar, jadi batasnya tidak boleh kurang dari itu.');
    if (baru.layananMaks < layanan) throw tolak_('Sudah ada ' + layanan + ' layanan, jadi batasnya tidak boleh kurang dari itu.');
    var ubah = Object.keys(baru).filter(function (k) { return baru[k] !== kini[k]; });
    if (ubah.length) { setAtur_('sistem.batas', baru); beda.push('batas ' + ubah.map(function (k) { return k + ' ' + kini[k] + ' > ' + baru[k]; }).join(', ')); }
  }
  if (beda.length) catat_(sesi, 'SISTEM_PENGATURAN', beda.join('; '));
  return aksiSistemAtur_();
}
function aksiSistemUjiEmail_(d, sesi) {
  // Alamat yang sedang diketik (belum disimpan) boleh diuji; kalau kosong, alamat yang tersimpan (atau pemilik akun)
  var ke = cekEmail_(d.ke) || emailTeknis_();
  if (!ke) throw tolak_('Alamat email teknis belum diisi.');
  try {
    kirimEmail_(ke, 'Uji email teknis', ['Ini email uji dari aplikasi Tri Putri. Kalau email ini sampai, pemberitahuan teknis (Drive hampir penuh, backup atau arsip tidak jalan, dan sebagainya) akan dikirim ke alamat ini.']);
  } catch (e) {
    catatEmail_(ke, 'Uji email teknis', e);
    catat_(sesi, 'SISTEM_UJI_EMAIL', ke + ' GAGAL: ' + String(e.message || e).slice(0, 150));
    throw tolak_('Google menolak mengirim email: ' + String(e.message || e).slice(0, 200) + '. ' + saranEmail_(e));
  }
  catatEmail_(ke, 'Uji email teknis', null);
  catat_(sesi, 'SISTEM_UJI_EMAIL', ke);
  return { ke: ke, sisaKuota: sisaKuotaEmail_() };
}

// ---------- Email teknis ----------
/** Kirim email teknis. baris = daftar paragraf (teks biasa). kunci = cegah dobel: email dengan kunci sama tidak dikirim lagi selama 20 jam. */
function kirimEmailTeknis_(judul, baris, kunci, paksa) {
  var ke = emailTeknis_();
  if (!ke) return false;
  var catat = {};
  if (kunci && !paksa) {
    try { catat = JSON.parse(props_().getProperty('EMAIL_TEKNIS') || '{}'); } catch (e) { catat = {}; }
    if (catat[kunci] && Date.now() - catat[kunci] < 20 * 3600000) return false;
  }
  try { kirimEmail_(ke, judul, baris); catatEmail_(ke, judul, null); }
  catch (e) { console.error(e); catatEmail_(ke, judul, e); return false; } // tidak bisa diemail: tampil di Pengaturan Sistem dan Cek Keamanan; dicoba lagi nanti
  if (kunci && !paksa) {
    // Baru dicatat setelah benar-benar terkirim. Simpan paling banyak 30 kunci terbaru (properti punya batas ukuran)
    catat[kunci] = Date.now();
    var urut = Object.keys(catat).sort(function (a, b) { return catat[b] - catat[a]; }).slice(0, 30), kecil = {};
    urut.forEach(function (k) { kecil[k] = catat[k]; });
    props_().setProperty('EMAIL_TEKNIS', JSON.stringify(kecil));
  }
  return true;
}

/** Kirim satu email teknis. Galat dari Google diteruskan (tidak ditelan). */
function kirimEmail_(ke, judul, baris) {
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c1a15;max-width:640px">' +
    '<h2 style="margin:0 0 12px">' + escHtml_(judul) + '</h2>' +
    baris.map(function (p) { return '<p style="margin:0 0 10px">' + escHtml_(p) + '</p>'; }).join('') +
    '<p style="color:#67625a;font-size:13px;margin-top:18px">Email teknis otomatis dari aplikasi Tri Putri (' + waktuTeks_(Date.now()) + ' WITA). ' +
    'Alamat penerima diatur superadmin di menu Sistem, Pengaturan Sistem.</p></div>';
  MailApp.sendEmail({ to: ke, subject: '[Tri Putri teknis] ' + judul, htmlBody: html, body: judul + '\n\n' + baris.join('\n\n') });
}
/** Hasil email teknis terakhir (berhasil/gagal) disimpan, supaya kegagalan mengirim email tetap kelihatan di aplikasi. */
function catatEmail_(ke, judul, galat) {
  var x = { w: Date.now(), ke: ke, j: String(judul).slice(0, 80), ok: !galat };
  if (galat) x.e = String(galat.message || galat).slice(0, 200);
  props_().setProperty('EMAIL_TERAKHIR', JSON.stringify(x));
}
function emailTerakhir_() { try { return JSON.parse(props_().getProperty('EMAIL_TERAKHIR') || 'null'); } catch (e) { return null; } }
function sisaKuotaEmail_() { try { return MailApp.getRemainingDailyQuota(); } catch (e) { return null; } }
var MANIFEST_EMAIL = 'File appsscript.json di proyek Apps Script belum memuat izin kirim email. Buka editor Apps Script > Project Settings (ikon gerigi) > centang Show "appsscript.json". ' +
  'Kembali ke Editor, buka appsscript.json, ganti seluruh isinya dengan file apps-script-gabungan/appsscript.json dari GitHub, lalu Simpan. ' +
  'Setelah itu pilih fungsi setup, klik Jalankan, setujui izin "Kirim email atas nama Anda", lalu Deploy > Manage deployments > New version.';
/** Saran perbaikan menurut pesan galat Google. */
function saranEmail_(e) {
  var m = String((e && e.message) || e);
  // Daftar izin di appsscript.json tidak memuat izin kirim email: setup saja tidak cukup, file appsscript.json harus diganti dulu
  if (/specified permissions are not sufficient|izin yang ditentukan tidak cukup/i.test(m)) return MANIFEST_EMAIL;
  if (/permission|izin|authori[sz]|otorisasi|scope/i.test(m)) return 'Izin kirim email belum disetujui (di layar izin Google, kotak "Kirim email atas nama Anda" tidak dicentang). Buka editor Apps Script, pilih fungsi setup, klik Jalankan; saat layar izin muncul, centang Pilih semua, lalu Lanjutkan. Kalau layar izin tidak muncul: buka myaccount.google.com/connections, pilih Tri Putri, hapus aksesnya, lalu jalankan setup lagi. Setelah itu Deploy > Manage deployments > New version.';
  if (/quota|kuota|too many|limit/i.test(m)) return 'Kuota email harian Google habis (akun Gmail biasa: 100 email per hari). Coba lagi besok.';
  if (/invalid|tidak valid|recipient/i.test(m)) return 'Periksa lagi alamat emailnya.';
  return 'Coba lagi beberapa menit lagi. Kalau tetap gagal, buka editor Apps Script > Executions untuk melihat rinciannya.';
}

// ---------- Catatan pemicu ----------
var PEMICU = [
  ['arsipOtomatis', 'Arsip bulanan', 0],
  ['backupMingguan', 'Backup mingguan', 9 * 24],
  ['laporanBulanan', 'Email rekap bulanan', 33 * 24],
  ['pengingatTutupKasir', 'Pengingat tutup kasir', 50],
  ['pengingatCheckout', 'Pengingat check-out dan member', 4],
  ['pengingatClosing', 'Pengingat jam closing', 3]
];
function bacaJalan_(fn) { try { return JSON.parse(props_().getProperty('JALAN_' + fn) || '{}'); } catch (e) { return {}; } }
function catatJalan_(fn, ok, pesan) {
  var j = bacaJalan_(fn);
  if (ok) { j.o = Date.now(); j.z = 'o'; } else { j.g = Date.now(); j.e = String(pesan || '').slice(0, 300); j.z = 'g'; } // z = hasil terakhir
  props_().setProperty('JALAN_' + fn, JSON.stringify(j));
}
/** Jalankan isi pemicu: catat berhasil/gagal; kalau gagal, email teknis langsung dan galatnya diteruskan (Google juga mencatatnya). */
function jalankanPemicu_(fn, kerja) {
  try {
    // Pemicu juga menulis data: tunggu setup dijalankan kalau kode baru menambah kolom (email teknis dikirim)
    if (!skemaSiap_()) cekSkemaSiap_();
    var h = kerja();
    catatJalan_(fn, true);
    return h;
  } catch (e) {
    try {
      catatJalan_(fn, false, e && e.message);
      var nama = (PEMICU.filter(function (p) { return p[0] === fn; })[0] || [fn, fn])[1];
      kirimEmailTeknis_(nama + ' gagal berjalan', [nama + ' baru saja gagal dengan pesan: ' + (e && e.message ? e.message : String(e)),
        'Biasanya karena Google sedang bermasalah dan akan berhasil di jadwal berikutnya. Kalau email ini datang lagi, buka Apps Script, menu Eksekusi, untuk melihat rinciannya.'], 'gagal_' + fn);
    } catch (x) { console.error(x); }
    throw e;
  }
}

function ringkasPemicu_() {
  var pasang = Number(props_().getProperty('PASANG_PEMICU') || 0), ada = {};
  try { ScriptApp.getProjectTriggers().forEach(function (t) { ada[t.getHandlerFunction()] = true; }); } catch (e) { /* tanpa izin */ }
  return PEMICU.map(function (p) {
    var j = bacaJalan_(p[0]);
    return { fn: p[0], nama: p[1], terpasang: !!ada[p[0]], terakhirOk: j.o || 0, terakhirGagal: j.g || 0, galat: j.z === 'g' || (!j.z && j.g && (!j.o || j.g > j.o)) ? j.e || '' : '', batasJam: p[2], dipasang: pasang };
  });
}

function infoDrive_() {
  try {
    var pakai = Number(DriveApp.getStorageUsed()), batas = Number(DriveApp.getStorageLimit());
    if (!(batas > 0)) return { pakai: pakai, batas: 0, persen: 0 };
    return { pakai: pakai, batas: batas, persen: Math.round(pakai * 1000 / batas) / 10 };
  } catch (e) { return null; }
}
function gb_(n) { return (Math.round(n / 1e8) / 10).toString().replace('.', ',') + ' GB'; }
function lamaJam_(ms) { var j = Math.floor((Date.now() - ms) / 3600000); return j < 48 ? j + ' jam lalu' : Math.floor(j / 24) + ' hari lalu'; }
function waktuTeks_(ms) { var d = new Date(ms); return tglPendek_(Utilities.formatDate(d, tz_(), 'yyyy-MM-dd')) + ' ' + Utilities.formatDate(d, tz_(), 'HH:mm'); }

/**
 * Daftar masalah teknis: [{ kode, judul, isi }]. lengkap = ikut periksa keutuhan log dan isi arsip (lebih lambat; dari pemicu).
 */
function masalahTeknis_(lengkap) {
  var m = [], kini = Date.now(), pasang = Number(props_().getProperty('PASANG_PEMICU') || 0);
  ringkasPemicu_().forEach(function (p) {
    if (!p.terpasang) { m.push({ kode: 'pasang_' + p.fn, judul: p.nama + ' tidak terpasang', isi: 'Pemicu ' + p.nama + ' tidak ada di Apps Script. Buka editor Apps Script lalu jalankan fungsi setup sekali.' }); return; }
    if (!p.batasJam) return;
    var acuan = Math.max(p.terakhirOk || 0, pasang || 0);
    if (acuan && kini - acuan > p.batasJam * 3600000) {
      m.push({ kode: 'macet_' + p.fn, judul: p.nama + ' tidak berjalan',
        isi: p.nama + (p.terakhirOk ? ' terakhir berhasil ' + waktuTeks_(p.terakhirOk) + ' (' + lamaJam_(p.terakhirOk) + ').' : ' belum pernah berhasil sejak dipasang ' + waktuTeks_(pasang) + '.') +
          (p.galat ? ' Pesan galat terakhir: ' + p.galat : '') + ' Kemungkinan izin akun Google pemilik perlu disetujui ulang: buka editor Apps Script, jalankan setup, lalu setujui izinnya.' });
    } else if (p.galat) {
      m.push({ kode: 'galat_' + p.fn, judul: p.nama + ' gagal pada percobaan terakhir', isi: 'Percobaan ' + waktuTeks_(p.terakhirGagal) + ' gagal: ' + p.galat + '. Akan dicoba lagi di jadwal berikutnya.' });
    }
  });
  // Arsip: bulan yang sudah lewat (sebelum bulan lalu) belum diarsip, atau bulan lalu belum diarsip setelah tanggal arsip + 1.
  // Bulan yang SUDAH diarsip tapi punya catatan susulan (misalnya tamu mitra yang dibayar hostel tanggal 10, atau tamu yang dilunasi
  // belakangan) bukan terlambat: catatan itu ikut ke file arsip bulannya pada arsip berikutnya.
  try {
    var sudah = {}; bacaTabel_('Arsip_Index').forEach(function (r) { sudah[r.bulan] = true; });
    var siap = bulanSiapArsip_(), lalu = geserBulan_(bulanIni_(), -1), tgl = Number(hariIni_().slice(8, 10));
    var telat = siap.filter(function (b) { return !sudah[b] && (b < lalu || (b === lalu && tgl > APP.TANGGAL_ARSIP + 1)); });
    if (telat.length) m.push({ kode: 'arsip_' + telat.join('_'), judul: 'Arsip bulanan terlambat',
      isi: 'Bulan ' + telat.join(', ') + ' seharusnya sudah diarsip tanggal ' + APP.TANGGAL_ARSIP + '. Buka aplikasi, menu Arsip & Backup, lalu tekan Arsipkan sekarang. Kalau gagal, lihat menu Eksekusi di Apps Script.' });
  } catch (e) { m.push({ kode: 'arsip_cek', judul: 'Arsip tidak bisa diperiksa', isi: String(e && e.message || e) }); }
  if (!skemaSiap_()) m.push({ kode: 'setup', judul: 'Setup belum dijalankan setelah pembaruan', isi: 'Kode baru menambah kolom data tapi setup belum dijalankan, jadi penyimpanan ditolak. Buka editor Apps Script lalu jalankan fungsi setup.' });
  var dr = infoDrive_();
  if (dr && dr.batas && dr.persen >= 85) {
    m.push({ kode: dr.persen >= 95 ? 'drive_95' : 'drive_85', judul: dr.persen >= 95 ? 'Google Drive hampir penuh' : 'Google Drive mulai penuh',
      isi: 'Drive akun pemilik terisi ' + String(dr.persen).replace('.', ',') + '% (' + gb_(dr.pakai) + ' dari ' + gb_(dr.batas) + '). Kalau penuh, foto nota, backup, dan arsip gagal tersimpan. ' +
        'Kosongkan sampah Drive dan Gmail, hapus file yang tidak dipakai, atau tambah penyimpanan Google One.' });
  }
  if (lengkap) {
    try { var log = periksaLog_(); if (log) m.push({ kode: 'log', judul: 'Log aktivitas tidak utuh', isi: log + ' Ada yang mengubah sheet Log langsung di Google Sheets.' }); } catch (e) { /* diabaikan */ }
    try {
      var ubah = bacaTabel_('Arsip_Index').slice(-12).filter(function (r) { return !sama_(r.sidik, sidikArsip_(bukaSS_(r.fileId))); }).map(function (r) { return r.bulan; });
      if (ubah.length) m.push({ kode: 'sidik_' + ubah.join('_'), judul: 'Isi file arsip berubah', isi: 'File arsip ' + ubah.join(', ') + ' tidak sama lagi dengan saat diarsip. Periksa riwayat versi file itu di Drive.' });
    } catch (e) { /* diabaikan */ }
  }
  return m;
}

/**
 * Pemeriksaan harian. sumber 'pemicu' (jam-an, lengkap) atau 'pakai' (dari permintaan staff, ringan; hanya kalau pemicu jam-an
 * sudah lebih dari 26 jam tidak memeriksa, artinya pemicunya sendiri mati).
 * Email dikirim saat masalah berubah, diulang 3 hari sekali selama belum beres, dan sekali saat semuanya normal kembali.
 */
function cekKesehatanHarian_(sumber) {
  var p = props_(), akhir = Number(p.getProperty('KESEHATAN_TERAKHIR') || 0), kini = Date.now();
  if (sumber === 'pakai' ? kini - akhir < 26 * 3600000 : kini - akhir < 20 * 3600000) return null;
  p.setProperty('KESEHATAN_TERAKHIR', String(kini)); // dicatat dulu supaya permintaan bersamaan tidak ikut memeriksa
  var m = masalahTeknis_(sumber === 'pemicu');
  var lalu = {}; try { lalu = JSON.parse(p.getProperty('KESEHATAN_EMAIL') || '{}'); } catch (e) { lalu = {}; }
  var tanda = m.map(function (x) { return x.kode; }).sort().join('|');
  var kirim = false, judul;
  if (m.length && (tanda !== lalu.h || kini - (lalu.t || 0) > 3 * 24 * 3600000)) {
    kirim = true; judul = m.length === 1 ? m[0].judul : m.length + ' hal teknis perlu dicek';
  } else if (!m.length && lalu.h) {
    kirim = true; judul = 'Semua kembali normal';
  }
  if (kirim) {
    var baris = m.length ? m.map(function (x) { return x.judul + ': ' + x.isi; }) : ['Masalah teknis yang dilaporkan sebelumnya sudah beres. Pemicu otomatis, arsip, dan ruang Drive normal.'];
    if (sumber === 'pakai') baris.push('Pemeriksaan ini berjalan dari pemakaian aplikasi karena pemeriksaan otomatis jam-an tidak berjalan lebih dari sehari.');
    if (kirimEmailTeknis_(judul, baris)) p.setProperty('KESEHATAN_EMAIL', JSON.stringify({ h: tanda, t: kini }));
  }
  return m;
}

/** Pengingat tiap 3 bulan (Januari, April, Juli, Oktober): unduh salinan backup ke luar akun Google. Dipanggil backup mingguan. */
function pengingatUnduhBackup_() {
  var bulan = bulanIni_(), m = Number(bulan.slice(5, 7));
  if ([1, 4, 7, 10].indexOf(m) === -1 || props_().getProperty('PENGINGAT_UNDUH') === bulan) return false;
  var folder = subfolder_(folderUtama_(), 'Backup');
  var ok = kirimEmailTeknis_('Pengingat: simpan salinan backup di luar akun Google', [
    'Semua data dan backup aplikasi tersimpan di satu akun Google. Kalau akun itu hilang atau ditangguhkan, backup-nya ikut hilang.',
    'Tiga bulan sekali, unduh backup terbaru: buka folder Backup di Drive (' + folder.getUrl() + '), klik kanan file Backup terbaru, Unduh, lalu simpan di laptop atau flashdisk yang aman.',
    'File itu berisi data usaha dan data tamu. Simpan di tempat yang tidak dibagikan.']);
  if (ok) props_().setProperty('PENGINGAT_UNDUH', bulan);
  return ok;
}

// ---------- Hitung ulang rekap dari catatan asli ----------
/** Rekap toko satu bulan dihitung dari tutup kasir bulan itu + catatannya (database utama + arsip bulan itu dan 2 bulan sebelumnya). */
function rekapTokoDariData_(bulan, ssBulan) {
  var sumber = [null], idx = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { idx[r.bulan] = r.fileId; });
  [geserBulan_(bulan, -2), geserBulan_(bulan, -1), bulan].forEach(function (b) { if (idx[b]) sumber.push(b === bulan && ssBulan ? ssBulan : bukaSS_(idx[b])); });
  if (ssBulan && sumber.indexOf(ssBulan) === -1) sumber.push(ssBulan);
  var gabung = function (t, saring) {
    var ada = {}, hasil = [];
    sumber.forEach(function (ss) {
      if (ss && !ss.getSheetByName(t)) return;
      bacaTabel_(t, ss || undefined).forEach(function (r) { if (!ada[r.id] && saring(r)) { ada[r.id] = true; hasil.push(r); } });
    });
    return hasil;
  };
  var tutup = gabung('Toko_Tutup', function (r) { return String(r.tanggal).slice(0, 7) === bulan; }), ids = {};
  tutup.forEach(function (k) { ids[k.id] = true; });
  var rows = tutup.length ? gabung('Toko_Transaksi', function (r) { return ids[r.tutupId]; }) : [];
  var total = {};
  tutup.forEach(function (k) {
    var d = deltaRekapToko_(k, rows.filter(function (r) { return r.tutupId === k.id; }));
    Object.keys(d).forEach(function (x) { total[x] = (total[x] || 0) + d[x]; });
  });
  return total;
}
/** Bandingkan dua rekap: [{ kunci, lama, baru }] yang berbeda. */
function bedaRekap_(lama, baru) {
  var k = {}; Object.keys(lama).concat(Object.keys(baru)).forEach(function (x) { k[x] = true; });
  return Object.keys(k).sort().filter(function (x) { return (Number(lama[x]) || 0) !== (Number(baru[x]) || 0); })
    .map(function (x) { return { kunci: x, lama: Number(lama[x]) || 0, baru: Number(baru[x]) || 0 }; });
}

/**
 * Hitung ulang rekap satu bulan. Toko: dari tutup kasir dan catatannya (berlaku juga untuk bulan berjalan).
 * Gym, homestay, kas, biaya: hanya untuk bulan yang sudah diarsip (bulan berjalan memang dihitung langsung).
 */
function hitungUlangRekap_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null, berubah = [];
  var unit = { toko: function () { return rekapTokoDariData_(bulan, ss); } };
  if (ss) Object.keys(REKAP_ULANG).forEach(function (u) { unit[u] = function () { return REKAP_ULANG[u](bulan, ss); }; });
  Object.keys(unit).forEach(function (u) {
    var baru = unit[u](), lama = bacaRekap_(bulan, u), b = bedaRekap_(lama, baru);
    if (!Object.keys(baru).length && !Object.keys(lama).length) return;
    if (b.length) { simpanRekap_(bulan, u, baru); b.forEach(function (x) { x.unit = u; berubah.push(x); }); }
  });
  if (ss && berubah.length) { idx.sidik = sidikArsip_(ss); ubahBaris_('Arsip_Index', idx); }
  return { bulan: bulan, arsip: !!ss, berubah: berubah };
}
function aksiHitungUlangRekap_(d, sesi) {
  var bulan = String(d.bulan || '');
  if (!/^\d{4}-\d{2}$/.test(bulan) || bulan > bulanIni_()) throw tolak_('Bulan tidak valid.');
  var h = hitungUlangRekap_(bulan);
  catat_(sesi, 'REKAP_ULANG', bulan + ': ' + (h.berubah.length ? h.berubah.length + ' angka diperbaiki (' + h.berubah.slice(0, 6).map(function (x) { return x.unit + '.' + x.kunci + ' ' + x.lama + ' > ' + x.baru; }).join(', ') + ')' : 'sudah cocok'));
  return h;
}
function aksiDaftarRekap_() {
  var b = bacaTabel_('Arsip_Index').map(function (r) { return r.bulan; }), kini = bulanIni_();
  if (b.indexOf(kini) === -1) b.push(kini);
  return { bulan: b.sort() };
}

// ---------- Penjaga setup setelah pembaruan ----------
// Kode baru yang menambah kolom butuh setup supaya kolom di Sheets ikut bertambah. Kalau setup lupa dijalankan, data yang disimpan bisa
// masuk ke kolom yang salah. Setup mencatat sidik susunan kolom (SKEMA); selama sidiknya berbeda, penyimpanan ditolak dan email teknis dikirim.
function sidikSkema_() {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(SKEMA))).slice(0, 16);
}
function skemaSiap_() { return props_().getProperty('SETUP_SKEMA') === sidikSkema_(); }
function cekSkemaSiap_() {
  if (skemaSiap_()) return;
  kirimEmailTeknis_('Setup belum dijalankan setelah pembaruan', ['Kode aplikasi baru sudah dipasang dan menambah kolom data, tapi fungsi setup belum dijalankan. Sampai setup dijalankan, staff tidak bisa menyimpan catatan (melihat data tetap bisa).',
    'Buka editor Apps Script, pilih fungsi setup, lalu klik Jalankan. Data tidak dihapus.'], 'setup_skema');
  throw tolak_('Aplikasi baru diperbarui dan setup belum dijalankan pemiliknya, jadi data belum bisa disimpan. Kabari admin, lalu coba lagi setelah setup dijalankan.', 'SETUP');
}
