/** Lapisan database (Google Sheets). Semua nilai disimpan sebagai teks. */

var _ssCache = {};

function props_() { return PropertiesService.getScriptProperties(); }

function bukaSS_(id) {
  if (!_ssCache[id]) _ssCache[id] = SpreadsheetApp.openById(id);
  return _ssCache[id];
}

function adminRole_(sesi) { return sesi.r === 'superadmin' || sesi.r === 'admin'; }
/** Admin (atau superadmin) yang memegang usaha ini. */
function adminUnit_(sesi, unit) { return adminRole_(sesi) && unitSesi_(sesi).indexOf(unit) !== -1; }
/** Superadmin, atau admin yang memegang ketiga usaha (homestay di kedua lokasi): boleh melihat yang bersama (biaya umum, laba gabungan). */
function adminSemua_(sesi) { return adminRole_(sesi) && UNIT_SEMUA.every(function (u) { return unitLaporan_(sesi).indexOf(u) !== -1; }); }
/**
 * Admin yang hanya memegang SATU homestay (lokasi toko atau lokasi gym, diatur superadmin seperti Staff Homestay).
 * Halaman kerja homestay hanya lokasinya; rekap bulanan homestay (laporan, biaya) gabungan kedua lokasi, jadi tidak dibuka.
 */
function hsSebagian_(sesi) { return sesi.r === 'admin' && unitSesi_(sesi).indexOf('homestay') !== -1 && lokasiSesi_(sesi).length < 2; }
/** Usaha untuk laporan gabungan, beranda (rekap), dan biaya: tanpa homestay kalau admin hanya memegang satu homestay. */
function unitLaporan_(sesi) { var u = unitSesi_(sesi); return hsSebagian_(sesi) ? u.filter(function (x) { return x !== 'homestay'; }) : u; }
/** Usaha yang dipegang admin menurut baris Users (kosong = ketiganya). */
function unitAdmin_(u) {
  if (u.role !== 'admin' || !u.unit) return UNIT_SEMUA.slice();
  var x = String(u.unit).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return UNIT_SEMUA.indexOf(s) !== -1; });
  return x.length ? UNIT_SEMUA.filter(function (s) { return x.indexOf(s) !== -1; }) : UNIT_SEMUA.slice();
}

// Satu akun bisa memegang beberapa peran staff: peran utama + akses tambahan (diatur superadmin).
var PERAN_STAFF = ['stafftoko', 'staffgym', 'staffhomestay'];
function peranSesi_(sesi) { return sesi.a && sesi.a.length ? sesi.a : [sesi.r]; }
function punyaPeran_(sesi, peran) { return peranSesi_(sesi).indexOf(peran) !== -1; }
/** Gabungan unit dari semua peran akun ini. Admin bisa dibatasi superadmin ke sebagian usaha (sesi.x). */
var UNIT_SEMUA = ['toko', 'gym', 'homestay'];
function unitSesi_(sesi) {
  if (sesi.r === 'admin' && Array.isArray(sesi.x)) return sesi.x.filter(function (x) { return UNIT_SEMUA.indexOf(x) !== -1; });
  var u = [];
  peranSesi_(sesi).forEach(function (p) { (ROLE[p] ? ROLE[p].unit : []).forEach(function (x) { if (u.indexOf(x) === -1) u.push(x); }); });
  return u;
}
/** Peran dari baris Users: utama + tambahan (hanya peran staff, dan hanya kalau peran utama juga staff). */
function peranUser_(u) {
  var a = [u.role];
  if (PERAN_STAFF.indexOf(u.role) !== -1) String(u.akses || '').split(',').forEach(function (p) { p = p.trim(); if (PERAN_STAFF.indexOf(p) !== -1 && a.indexOf(p) === -1) a.push(p); });
  return a;
}

var _dbUji = null; // diisi hanya saat ujiBeban berjalan: semua baca/tulis diarahkan ke file uji

function dbUtama_() {
  var id = _dbUji || props_().getProperty('DB_ID');
  if (!id) throw new Error('Database belum dibuat. Jalankan fungsi setup.');
  return bukaSS_(id);
}

function tz_() { return Session.getScriptTimeZone() || 'Asia/Makassar'; }
function sekarangIso_() { return Utilities.formatDate(new Date(), tz_(), "yyyy-MM-dd'T'HH:mm:ss"); }
function bulanIni_() { return sekarangIso_().slice(0, 7); }
/**
 * Bulan bawaan daftar tutup kasir: jam 00.00-06.00 tanggal 1 masih hari usaha tanggal terakhir bulan lalu, jadi tutup kasir malam itu
 * (milik tanggal 31) harus tetap terlihat. Diambil yang paling akhir dari bulan hari usaha dan bulan tutup kasir terakhir.
 * Catatan gym, homestay, biaya, dan laporan tetap memakai bulan kalender.
 */
function bulanTutup_(terakhir) {
  var a = hariUsaha_(sekarangIso_()).slice(0, 7), b = String(terakhir || '').slice(0, 7);
  return b > a ? b : a;
}

/**
 * Hari usaha sebuah catatan: tanggal waktu dibuat, tapi yang dibuat sebelum jam 06.00 masuk hari sebelumnya
 * (shift malam lewat tengah malam). Dipakai tutup kasir susulan supaya tiap hari ditutup terpisah.
 */
var JAM_GANTI_HARI = 6;
function hariUsaha_(iso) {
  iso = String(iso || '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  var tgl = iso.slice(0, 10), jam = Number(iso.slice(11, 13)) || 0;
  return jam < JAM_GANTI_HARI ? geserHari_(tgl, -1) : tgl;
}
/** Catatan yang ikut tutup kasir tanggal ini: hari usahanya sampai tanggal itu (tanpa tanggal: semua). */
/**
 * Hari kasir sebuah catatan: hari usaha saat dibuat (dibuat sebelum jam 06.00 = hari sebelumnya), KECUALI catatan susulan
 * (tanggal yang dipilih lebih awal dari hari usaha saat dibuat): ikut tutup kasir tanggal yang dipilih.
 */
function tanggalKas_(y) { return susulan_(y) ? y.tanggal : hariUsaha_(y.dibuat) || y.tanggal; }
function sampaiTanggal_(rows, sampai, fn) {
  if (!sampai) return rows;
  return rows.filter(function (x) { var t = (fn || tanggalKas_)(x); return !t || t <= sampai; });
}

// ---------- Catat susulan ----------
/** Tanggal tutup kasir terakhir sebuah laci (toko atau gym). */
function laciTerakhir_(laci) { return laci === 'gym' ? terakhirGym_().tanggal || '' : terakhirToko_().tanggal || ''; }
/** Untuk formulir: hari ini dan tutup kasir terakhir tiap laci (tanggal susulan paling awal = sehari sesudahnya). */
function infoSusulan_() { return { hariIni: hariIni_(), toko: laciTerakhir_('toko'), gym: laciTerakhir_('gym') }; }
/**
 * Tanggal catatan: hari ini (bawaan), atau tanggal lalu yang kasir lacinya belum ditutup (catat susulan, misalnya transfer kemarin
 * yang lupa dicatat). lama = tanggal catatan yang sedang diubah.
 */
function tanggalCatat_(d, laci, lama) {
  var hari = hariIni_(), awal = lama || hari;
  if (d.tanggal === undefined || d.tanggal === null || d.tanggal === '') return awal;
  var t = cekTanggal_(d.tanggal, 'Tanggal catatan');
  if (t === awal) return t;
  if (t > hari) throw tolak_('Tanggal catatan tidak boleh setelah hari ini.');
  var akhir = laciTerakhir_(laci), nama = laci === 'gym' ? 'gym' : 'toko';
  if (akhir && t <= akhir) throw tolak_('Kasir ' + nama + ' tanggal ' + tglPendek_(t) + ' sudah ditutup. Pilih tanggal sesudah ' + tglPendek_(akhir) + ', atau minta admin membuka ulang tutup kasir terakhir.');
  if (bulanDiarsip_(t)) throw tolak_('Bulan ' + t.slice(0, 7) + ' sudah diarsip, jadi tidak bisa dicatat susulan lagi.');
  return t;
}
/** Catatan susulan: tanggalnya lebih awal dari hari usaha saat dicatat. */
function susulan_(x) { return !!(x.tanggal && x.dibuat && x.tanggal < hariUsaha_(x.dibuat)); }

/**
 * Cegah "formula injection": teks yang diawali = + - @ diberi tanda petik,
 * sehingga Sheets menyimpannya sebagai teks biasa dan tidak menjalankannya.
 */
function amanSel_(v) {
  var s = v === undefined || v === null ? '' : String(v).replace(/^'+/, '');
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
}

function keBaris_(nama, o) {
  return SKEMA[nama].map(function (k) {
    var s = amanSel_(o[k]);
    // Satu sel Google Sheets maksimal 50.000 karakter; tanpa ini penyimpanan gagal dengan pesan yang tidak jelas
    if (s.length > 50000) throw tolak_('Isian terlalu panjang untuk disimpan (' + nama + ', ' + k + ': ' + s.length + ' karakter, maksimal 50.000).');
    return s;
  });
}

function sheet_(nama, ss) {
  var sh = (ss || dbUtama_()).getSheetByName(nama);
  if (!sh) throw new Error('Sheet ' + nama + ' tidak ada. Jalankan setup.');
  return sh;
}

/** Baca satu tabel menjadi array objek; _row = nomor baris di sheet. */
// Untuk layar yang hanya membaca (laporan, beranda): satu tabel cukup dibaca sekali per permintaan.
var _bacaCache = null;
function bacaSekali_(fn) {
  var lama = _bacaCache;
  _bacaCache = lama || {};
  try { return fn(); } finally { _bacaCache = lama; }
}

function bacaTabel_(nama, ss) {
  if (_bacaCache && !ss) {
    if (!_bacaCache[nama]) _bacaCache[nama] = bacaTabelLangsung_(nama);
    return _bacaCache[nama].slice();
  }
  return bacaTabelLangsung_(nama, ss);
}

/** Isi sel sebagai teks seperti yang ditulis aplikasi. */
function nilaiSel_(v) {
  if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
  // Tanda petik pengaman dari amanSel_ dibuang bila Sheets ikut menyimpannya
  return v === null || v === undefined ? '' : String(v).replace(/^'/, '');
}
/** Isi sheet apa adanya: judul kolom (baris 1) dan baris data sebagai teks. */
function bacaSheet_(sh) {
  var n = sh.getLastRow(), lebar = Math.min(sh.getMaxColumns(), Math.max(1, sh.getLastColumn()));
  if (n < 1) return { kepala: [], baris: [] };
  var semua = sh.getRange(1, 1, n, lebar).getValues();
  return { kepala: semua[0].map(function (k) { return String(k).trim(); }), baris: semua.slice(1).map(function (r) { return r.map(nilaiSel_); }) };
}
/**
 * Kolom dicari menurut JUDULNYA, bukan urutannya. Arsip yang dibuat versi lama (kolomnya lebih sedikit atau urutannya lain)
 * tetap terbaca oleh versi baru; kolom yang belum ada di file itu terbaca kosong.
 */
function bacaTabelLangsung_(nama, ss) {
  var sh = sheet_(nama, ss), kolom = SKEMA[nama], hasil = [];
  if (sh.getLastRow() < 2) return hasil;
  var isi = bacaSheet_(sh), kosong = !isi.kepala.join('');
  var posisi = kolom.map(function (k, j) { var p = isi.kepala.indexOf(k); return p !== -1 ? p : kosong ? j : -1; }); // tanpa judul: urutan SKEMA
  isi.baris.forEach(function (r, i) {
    var o = { _row: i + 2 }, ada = false;
    kolom.forEach(function (k, j) { o[k] = posisi[j] === -1 || posisi[j] >= r.length ? '' : r[posisi[j]]; if (o[k] !== '') ada = true; });
    if (ada) hasil.push(o);
  });
  return hasil;
}

function tulisBaris_(sh, baris, nama, objs) {
  var maks = sh.getMaxRows(), akhir = baris + objs.length - 1;
  if (akhir > maks) sh.insertRowsAfter(maks, akhir - maks);
  sh.getRange(baris, 1, objs.length, SKEMA[nama].length)
    .setNumberFormat('@')
    .setValues(objs.map(function (o) { return keBaris_(nama, o); }));
}

function tambahBaris_(nama, objs, ss) {
  if (!objs.length) return;
  var sh = sheet_(nama, ss);
  tulisBaris_(sh, sh.getLastRow() + 1, nama, objs);
}

/*
 * PENGAMAN BARIS
 * Mengubah atau menghapus selalu memastikan dulu bahwa baris di sheet itu memang milik data yang dimaksud
 * (dicocokkan lewat kolom kunci, biasanya id). Kalau nomor barisnya sudah bergeser, baris yang benar dicari
 * lewat kuncinya; kalau tidak ketemu (misalnya sudah pindah ke arsip), perubahan DITOLAK. Tidak pernah
 * menulis ke baris lain.
 */
var KUNCI_BARIS = { Rekap_Bulanan: 2 }; // jumlah kolom awal yang bersama-sama unik (selain itu kolom pertama)

function kunciDari_(nama, nilai) {
  return SKEMA[nama].slice(0, KUNCI_BARIS[nama] || 1).map(function (k, j) {
    var v = nilai[j];
    if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
    return v === null || v === undefined ? '' : String(v).replace(/^'/, '');
  }).join('|');
}
function kunciObjek_(nama, o) { return SKEMA[nama].slice(0, KUNCI_BARIS[nama] || 1).map(function (k) { return String(o[k] === undefined ? '' : o[k]); }).join('|'); }

/** Pastikan _row setiap objek menunjuk ke barisnya sendiri. Membetulkan _row yang bergeser, atau menolak. */
function pastikanBaris_(sh, nama, objs) {
  var n = sh.getLastRow(), lebar = KUNCI_BARIS[nama] || 1, semua = null;
  objs.forEach(function (o) {
    var kunci = kunciObjek_(nama, o);
    if (!kunci.replace(/\|/g, '')) throw tolak_('Data tanpa kunci tidak bisa diubah.');
    if (o._row >= 2 && o._row <= n && kunciDari_(nama, sh.getRange(o._row, 1, 1, lebar).getValues()[0]) === kunci) return;
    // Bergeser: cari ulang lewat kuncinya (sekali baca kolom kunci untuk semua objek yang bergeser)
    if (!semua) {
      semua = {};
      if (n >= 2) sh.getRange(2, 1, n - 1, lebar).getValues().forEach(function (v, i) { var k = kunciDari_(nama, v); if (!(k in semua)) semua[k] = i + 2; else semua[k] = -1; });
    }
    var baris = semua[kunci];
    if (baris === -1) throw tolak_('Ada dua data dengan kunci yang sama di ' + nama + '. Perubahan dibatalkan; lapor ke superadmin.', 'BERUBAH');
    if (!baris) throw tolak_('Data yang mau diubah sudah tidak ada di sini (mungkin sudah diarsip atau dihapus orang lain). Muat ulang halaman.', 'BERUBAH');
    o._row = baris;
  });
}

function ubahBaris_(nama, o, ss) {
  var sh = sheet_(nama, ss);
  pastikanBaris_(sh, nama, [o]);
  tulisBaris_(sh, o._row, nama, [o]);
}

/** Hapus baris milik objek-objek ini (bukan nomor baris mentah), setelah dipastikan lewat kuncinya. */
function hapusBaris_(nama, objs, ss) {
  if (!objs.length) return;
  if (objs.some(function (o) { return typeof o !== 'object'; })) throw new Error('hapusBaris_ butuh objek data, bukan nomor baris.');
  var sh = sheet_(nama, ss);
  pastikanBaris_(sh, nama, objs);
  var rows = objs.map(function (o) { return o._row; });
  // Sheets menolak menghapus semua baris yang tidak dibekukan
  if (sh.getMaxRows() - rows.length < 2) sh.insertRowsAfter(sh.getMaxRows(), 5);
  var urut = rows.slice().sort(function (a, b) { return b - a; });
  for (var i = 0; i < urut.length; i++) {
    var akhir = urut[i], awal = akhir;
    while (i + 1 < urut.length && urut[i + 1] === awal - 1) { awal--; i++; }
    sh.deleteRows(awal, akhir - awal + 1);
  }
}

/** Buat sheet bila belum ada. Kolom baru di versi berikutnya dipetakan menurut nama kolom. */
function siapkanSheet_(ss, nama) {
  var sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
  var kolom = SKEMA[nama], nBaris = sh.getLastRow(), nKolom = sh.getLastColumn();
  // Kolom baru di SKEMA butuh tempat di sheet yang kolomnya sudah dirampingkan
  if (sh.getMaxColumns() < kolom.length) sh.insertColumnsAfter(sh.getMaxColumns(), kolom.length - sh.getMaxColumns());
  if (nBaris >= 1 && nKolom >= 1) {
    var lama = sh.getRange(1, 1, 1, nKolom).getValues()[0].map(String);
    var hilang = lama.filter(function (k) { return k && kolom.indexOf(k) === -1; });
    if (hilang.length) throw new Error('Kolom ' + hilang.join(', ') + ' di sheet ' + nama + ' tidak dikenal. Setup dihentikan supaya data tidak hilang.');
    if (nBaris >= 2 && lama.join('|') !== kolom.join('|')) {
      var baru = sh.getRange(2, 1, nBaris - 1, nKolom).getValues().map(function (r) {
        return kolom.map(function (k) { var p = lama.indexOf(k); return p === -1 ? '' : amanSel_(r[p]); });
      });
      sh.getRange(2, 1, baru.length, kolom.length).setNumberFormat('@').setValues(baru);
    }
  }
  // Sheet baru berisi 26 kolom. Kolom kosong di kanan dibuang karena ikut dihitung dalam batas 10 juta sel per file.
  var lebih = sh.getMaxColumns() - kolom.length;
  if (lebih > 0 && sh.getLastColumn() <= kolom.length) sh.deleteColumns(kolom.length + 1, lebih);
  sh.getRange(1, 1, sh.getMaxRows(), kolom.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, kolom.length).setValues([kolom]).setFontWeight('bold').setBackground('#efe7ec');
  sh.setFrozenRows(1);
  return sh;
}

// ---------- Pengaturan (kunci -> nilai JSON) ----------

var _aturCache = null; // berlaku selama satu permintaan saja

function ambilAtur_(kunci, bawaan) {
  _aturCache = _aturCache || bacaTabel_('Pengaturan');
  var r = _aturCache.filter(function (x) { return x.kunci === kunci; })[0];
  if (!r || r.nilai === '') return bawaan;
  try { return JSON.parse(r.nilai); } catch (e) { return bawaan; }
}

function setAtur_(kunci, nilai) {
  _aturCache = null;
  var r = bacaTabel_('Pengaturan').filter(function (x) { return x.kunci === kunci; })[0];
  var isi = JSON.stringify(nilai), lama = null;
  if (r && PANTAU_STOK[kunci]) { try { lama = JSON.parse(r.nilai); } catch (e) { lama = null; } }
  if (r) { r.nilai = isi; ubahBaris_('Pengaturan', r); } else tambahBaris_('Pengaturan', [{ kunci: kunci, nilai: isi }]);
  if (lama) pantauStok_(kunci, lama, nilai); // stok yang baru habis -> lonceng
}

/** Tulis ulang angka rekap satu bulan untuk satu unit. */
function simpanRekap_(bulan, unit, angka) {
  var ada = bacaTabel_('Rekap_Bulanan').filter(function (r) { return r.bulan === bulan && r.unit === unit; });
  hapusBaris_('Rekap_Bulanan', ada);
  tambahBaris_('Rekap_Bulanan', Object.keys(angka).map(function (k) {
    return { bulan: bulan, unit: unit, kunci: k, nilai: String(angka[k]), diubah: sekarangIso_() };
  }));
}

function bacaRekap_(bulan, unit) {
  var o = {};
  bacaTabel_('Rekap_Bulanan').forEach(function (r) { if (r.bulan === bulan && r.unit === unit) o[r.kunci] = Number(r.nilai); });
  return o;
}

// ---------- Pemeriksa isian ----------

/** Bulan tanggal ini sudah diarsip (datanya terkunci)? */
function bulanDiarsip_(t) { return bacaTabel_('Arsip_Index').some(function (x) { return x.bulan === String(t).slice(0, 7); }); }
/** Tanggal (check-in, ambil motor, dll.) tidak boleh jatuh di bulan yang sudah diarsip, kecuali tidak diubah dari sebelumnya. */
function cekBukanArsip_(t, label, lama) {
  if (t !== lama && bulanDiarsip_(t)) throw tolak_(label + ' ' + tglPendek_(t) + ' ada di bulan yang sudah diarsip (' + t.slice(0, 7) + '). Data bulan itu terkunci.');
  return t;
}

function cekUang_(v, label, bolehNol) {
  var n = Number(v);
  if (!isFinite(n) || Math.floor(n) !== n || n < 0 || n > 10000000000 || (!bolehNol && n === 0)) {
    throw tolak_(label + (bolehNol ? ' tidak valid.' : ' harus diisi dengan angka lebih dari 0.'));
  }
  return n;
}

function cekTeks_(v, label, maks, wajib) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (wajib && !s) throw tolak_(label + ' harus diisi.');
  if (s.length > maks) throw tolak_(label + ' paling panjang ' + maks + ' karakter.');
  return s;
}

function cekPilihan_(v, daftar, label) {
  if (daftar.indexOf(String(v)) === -1) throw tolak_(label + ' tidak valid.');
  return String(v);
}

function cekTanggal_(v, label) {
  var s = String(v || '');
  // Tanggal yang tidak ada di kalender (30 Februari, 31 April) juga ditolak: dibandingkan dengan hasil bacanya kembali
  var t = Date.parse(s + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s) throw tolak_(label + ' tidak valid.');
  return s;
}

function hariIni_() { return sekarangIso_().slice(0, 10); }

/**
 * Admin yang mengubah atau menghapus catatan orang lain (atau catatan hari sebelumnya) wajib menulis alasan.
 * milikSendiriHariIni = catatan itu dibuat orang yang sama pada hari ini. Mengembalikan ' (alasan: ...)' untuk log.
 */
function alasanAdmin_(d, sesi, milikSendiriHariIni) {
  if (!adminRole_(sesi) || milikSendiriHariIni) return '';
  var a = cekTeks_(d.alasan, 'Alasan', 150);
  if (!a) throw tolak_('Catatan ini dibuat orang lain atau di hari sebelumnya. Tulis alasan perubahannya.', 'ALASAN');
  return ' (alasan: ' + a + ')';
}

// ---------- Baca hemat (supaya tetap cepat walau tabel berisi puluhan ribu baris) ----------

/**
 * Letak tiap kolom SKEMA di sheet menurut JUDUL baris 1 (bukan urutan), dan lebar yang aman dibaca. Pembaca cepat (ekor tabel,
 * cari id, cari per kolom) tetap benar walaupun kode baru menambah kolom sebelum setup dijalankan.
 */
function petaKolom_(sh, nama) {
  var kolom = SKEMA[nama], lebar = Math.max(1, Math.min(sh.getMaxColumns(), sh.getLastColumn() || kolom.length));
  var kepala = sh.getRange(1, 1, 1, lebar).getValues()[0].map(function (k) { return String(k).trim(); });
  if (!kepala.join('')) return { lebar: Math.min(sh.getMaxColumns(), kolom.length), pos: kolom.map(function (k, j) { return j; }) };
  return { lebar: lebar, pos: kolom.map(function (k) { return kepala.indexOf(k); }) };
}
function keObjek_(nama, r, baris, peta) {
  var o = { _row: baris }, isi = false;
  SKEMA[nama].forEach(function (k, j) {
    var p = peta ? peta.pos[j] : j, v = p === -1 ? '' : r[p];
    if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
    o[k] = v === null || v === undefined ? '' : String(v).replace(/^'/, '');
    if (o[k] !== '') isi = true;
  });
  return isi ? o : null;
}

/**
 * Baca dari baris paling bawah ke atas, per potongan, sampai lewat(baris) bernilai true.
 * Baris selalu ditambah di bawah, jadi data hari ini dan catatan yang belum ditutup ada di ekor tabel.
 * maks: batas jumlah baris yang dibaca (opsional). Hasil urut dari atas ke bawah.
 */
function bacaEkor_(nama, lewat, ss, maks) {
  var sh = sheet_(nama, ss), n = sh.getLastRow(), hasil = [], potong = 400, selesai = false;
  var peta = n >= 2 ? petaKolom_(sh, nama) : null, kolom = peta ? peta.lebar : 1;
  // Dibaca per potongan dari bawah; potongan berikutnya dimulai tepat di atas potongan sebelumnya (dulu: ukuran potongan dinaikkan
  // sebelum mundur, sehingga sebagian baris terlewat begitu yang dibaca lebih dari 400 baris).
  for (var akhir = n; akhir >= 2 && !selesai;) {
    var awal = Math.max(2, akhir - potong + 1), nilai = sh.getRange(awal, 1, akhir - awal + 1, kolom).getValues();
    for (var i = nilai.length - 1; i >= 0; i--) {
      var o = keObjek_(nama, nilai[i], awal + i, peta);
      if (!o) continue;
      if (lewat(o) || (maks && hasil.length >= maks)) { selesai = true; break; }
      hasil.push(o);
    }
    akhir = awal - 1;
    potong = Math.min(potong * 2, 4000);
  }
  return hasil.reverse();
}

/** Cari satu baris lewat id (kolom pertama) dengan pencarian bawaan Sheets, tanpa membaca seluruh tabel. */
function cariId_(nama, id, ss) {
  id = String(id || '');
  if (!/^[A-Za-z0-9]{4,40}$/.test(id)) return null;
  var sh = sheet_(nama, ss), n = sh.getLastRow();
  if (n < 2) return null;
  var sel = sh.getRange(2, 1, n - 1, 1).createTextFinder(id).matchEntireCell(true).matchCase(true).findNext();
  if (!sel) return null;
  var peta = petaKolom_(sh, nama), baris = sel.getRow(), o = keObjek_(nama, sh.getRange(baris, 1, 1, peta.lebar).getValues()[0], baris, peta);
  return o && o.id === id ? o : null;
}

/** Baris yang kolom tertentunya cocok. Hanya satu kolom yang dibaca penuh, lalu baris yang cocok saja. */
function barisCocok_(nama, kolom, cocok, ss) {
  var sh = sheet_(nama, ss), n = sh.getLastRow();
  if (n < 2 || SKEMA[nama].indexOf(kolom) === -1) return [];
  var peta = petaKolom_(sh, nama), k = peta.pos[SKEMA[nama].indexOf(kolom)] + 1, lebar = peta.lebar;
  if (!k) return []; // kolom belum ada di sheet (setup belum dijalankan): tidak ada yang cocok
  var nomor = [];
  sh.getRange(2, k, n - 1, 1).getValues().forEach(function (r, i) { if (cocok(String(r[0]).replace(/^'/, ''))) nomor.push(i + 2); });
  if (nomor.length > 300) return bacaTabel_(nama, ss).filter(function (o) { return cocok(o[kolom]); }); // banyak: satu kali baca lebih cepat
  var hasil = [];
  for (var i = 0; i < nomor.length;) {
    var awal = nomor[i], j = i;
    while (j + 1 < nomor.length && nomor[j + 1] === nomor[j] + 1) j++;
    sh.getRange(awal, 1, nomor[j] - awal + 1, lebar).getValues().forEach(function (r, x) { var o = keObjek_(nama, r, awal + x, peta); if (o) hasil.push(o); });
    i = j + 1;
  }
  return hasil;
}

/** Tulis banyak baris yang sudah ada sekaligus (baris berurutan digabung jadi satu penulisan). */
function ubahBanyak_(nama, objs, ss) {
  if (!objs.length) return;
  var sh = sheet_(nama, ss);
  pastikanBaris_(sh, nama, objs);
  var urut = objs.slice().sort(function (a, b) { return a._row - b._row; });
  for (var i = 0; i < urut.length;) {
    var j = i;
    while (j + 1 < urut.length && urut[j + 1]._row === urut[j]._row + 1) j++;
    tulisBaris_(sh, urut[i]._row, nama, urut.slice(i, j + 1));
    i = j + 1;
  }
}

/** Tambahkan (arah 1) atau kurangi (arah -1) angka rekap bulanan, tanpa menghitung ulang seluruh bulan. */
function tambahRekap_(bulan, unit, delta, arah) {
  var lama = bacaRekap_(bulan, unit);
  Object.keys(delta).forEach(function (k) { lama[k] = (Number(lama[k]) || 0) + arah * (Number(delta[k]) || 0); });
  simpanRekap_(bulan, unit, lama);
}
