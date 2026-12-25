/** Lapisan database (Google Sheets). Semua nilai disimpan sebagai teks. */

var _ssCache = {};

function props_() { return PropertiesService.getScriptProperties(); }

function bukaSS_(id) {
  if (!_ssCache[id]) _ssCache[id] = SpreadsheetApp.openById(id);
  return _ssCache[id];
}

function dbUtama_() {
  var id = props_().getProperty('DB_ID');
  if (!id) throw new Error('Database belum dibuat. Jalankan fungsi setup.');
  return bukaSS_(id);
}

function tz_() { return Session.getScriptTimeZone() || 'Asia/Makassar'; }
function sekarangIso_() { return Utilities.formatDate(new Date(), tz_(), "yyyy-MM-dd'T'HH:mm:ss"); }
function bulanIni_() { return sekarangIso_().slice(0, 7); }

/**
 * Cegah "formula injection": teks yang diawali = + - @ diberi tanda petik,
 * sehingga Sheets menyimpannya sebagai teks biasa dan tidak menjalankannya.
 */
function amanSel_(v) {
  var s = v === undefined || v === null ? '' : String(v).replace(/^'+/, '');
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
}

function keBaris_(nama, o) {
  return SKEMA[nama].map(function (k) { return amanSel_(o[k]); });
}

function sheet_(nama, ss) {
  var sh = (ss || dbUtama_()).getSheetByName(nama);
  if (!sh) throw new Error('Sheet ' + nama + ' tidak ada. Jalankan setup.');
  return sh;
}

/** Baca satu tabel menjadi array objek; _row = nomor baris di sheet. */
function bacaTabel_(nama, ss) {
  var sh = sheet_(nama, ss), kolom = SKEMA[nama], n = sh.getLastRow(), hasil = [];
  if (n < 2) return hasil;
  sh.getRange(2, 1, n - 1, kolom.length).getValues().forEach(function (r, i) {
    var o = { _row: i + 2 }, isi = false;
    kolom.forEach(function (k, j) {
      var v = r[j];
      if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
      // Tanda petik pengaman dari amanSel_ dibuang bila Sheets ikut menyimpannya
      o[k] = v === null || v === undefined ? '' : String(v).replace(/^'/, '');
      if (o[k] !== '') isi = true;
    });
    if (isi) hasil.push(o);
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

function ubahBaris_(nama, o, ss) { tulisBaris_(sheet_(nama, ss), o._row, nama, [o]); }

function hapusBaris_(nama, rows, ss) {
  if (!rows.length) return;
  var sh = sheet_(nama, ss);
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
  var isi = JSON.stringify(nilai);
  if (r) { r.nilai = isi; ubahBaris_('Pengaturan', r); } else tambahBaris_('Pengaturan', [{ kunci: kunci, nilai: isi }]);
}

/** Tulis ulang angka rekap satu bulan untuk satu unit. */
function simpanRekap_(bulan, unit, angka) {
  var ada = bacaTabel_('Rekap_Bulanan').filter(function (r) { return r.bulan === bulan && r.unit === unit; });
  hapusBaris_('Rekap_Bulanan', ada.map(function (r) { return r._row; }));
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s + 'T00:00:00Z'))) throw tolak_(label + ' tidak valid.');
  return s;
}

function hariIni_() { return sekarangIso_().slice(0, 10); }
