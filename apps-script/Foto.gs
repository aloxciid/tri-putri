/**
 * Foto (nota, bukti transfer, kamar). Foto sudah dikecilkan di HP sebelum dikirim.
 * Server memeriksa lagi ukuran dan isi file, lalu menyimpannya privat di Drive: Foto/YYYY-MM.
 * Foto hanya bisa dilihat lewat aplikasi oleh role yang boleh membuka unitnya.
 */

/** b64 = isi foto dalam base64 (tanpa awalan data:). Mengembalikan id foto. Dipanggil saat kunci tulis dipegang. */
function simpanFoto_(b64, unit, jenis, sesi) {
  if (typeof b64 !== 'string' || b64.length > Math.ceil(APP.MAKS_FOTO / 3) * 4 + 4) throw tolak_('Foto terlalu besar. Pilih ulang fotonya.');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { throw tolak_('Foto rusak. Pilih ulang fotonya.'); }
  var u = function (i) { return bytes[i] & 255; }, tipe = '';
  if (bytes.length > 12 && u(0) === 0xff && u(1) === 0xd8 && u(2) === 0xff) tipe = 'image/jpeg';
  else if (bytes.length > 12 && String.fromCharCode(u(0), u(1), u(2), u(3)) === 'RIFF' &&
           String.fromCharCode(u(8), u(9), u(10), u(11)) === 'WEBP') tipe = 'image/webp';
  if (!tipe) throw tolak_('File ini bukan foto JPG atau WebP.');
  if (bytes.length > APP.MAKS_FOTO) throw tolak_('Foto terlalu besar. Pilih ulang fotonya.');

  // Nomor foto memuat bulannya (F202701-…), supaya foto yang sudah diarsip bisa dicari langsung di arsip bulan itu
  var bulan = bulanIni_(), id = 'F' + bulan.replace('-', '') + '-' + acakHex_().slice(0, 12);
  var folder = subfolder_(subfolder_(folderUtama_(), 'Foto'), bulan);
  var file = folder.createFile(Utilities.newBlob(bytes, tipe, bulan + '_' + jenis + '_' + id + (tipe === 'image/webp' ? '.webp' : '.jpg')));
  tambahBaris_('Foto', [{ id: id, unit: unit, jenis: jenis, fileId: file.getId(), tipe: tipe, ukuran: String(bytes.length), oleh: sesi.u, dibuat: sekarangIso_() }]);
  return id;
}

var FOTO_LAMA = /^F[0-9a-f]{16}$/, FOTO_BULAN = /^F(\d{4})(\d{2})-[0-9a-f]{12}$/;

/** Cari data foto: di database utama, lalu (foto nota/bukti yang sudah diarsip) di arsip bulan pembuatannya. */
function cariFoto_(id) {
  if (!FOTO_LAMA.test(id) && !FOTO_BULAN.test(id)) return null;
  var f = bacaTabel_('Foto').filter(function (x) { return x.id === id; })[0];
  var m = !f && FOTO_BULAN.exec(id);
  if (m) {
    var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === m[1] + '-' + m[2]; })[0];
    var ss = idx && bukaSS_(idx.fileId);
    if (ss && ss.getSheetByName('Foto')) f = bacaTabel_('Foto', ss).filter(function (x) { return x.id === id; })[0];
  }
  return f || null;
}

/** Foto bukti biaya lama tersimpan sebagai 'umum': admin yang dibatasi boleh membukanya kalau biayanya milik usaha yang dipegang. */
function fotoBiayaDipegang_(f, sesi) {
  if (!adminRole_(sesi) || f.jenis !== 'biaya') return false;
  var m = /^F(\d{4})(\d{2})-/.exec(f.id), rows = m ? dataBiayaBulan_(m[1] + '-' + m[2]) : bacaTabel_('Biaya');
  return rows.some(function (b) { return b.foto === f.id && b.unit !== 'umum' && unitSesi_(sesi).indexOf(b.unit) !== -1; });
}
function aksiLihatFoto_(d, sesi) {
  var id = String(d.id || ''), f = cariFoto_(id);
  if (!f) throw tolak_('Foto tidak ditemukan.');
  if (unitSesi_(sesi).indexOf(f.unit) === -1 && !(f.unit === 'umum' && (adminSemua_(sesi) || fotoBiayaDipegang_(f, sesi)))) throw tolak_('Anda tidak punya akses ke foto ini.', 'AKSES');
  return { tipe: f.tipe, isi: Utilities.base64Encode(DriveApp.getFileById(f.fileId).getBlob().getBytes()) };
}
