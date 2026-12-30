/**
 * BIAYA OPERASIONAL (admin dan superadmin)
 * Gaji, listrik, air, internet, sewa, perbaikan, dan biaya lain per unit, supaya laporan bisa menampilkan laba bersih.
 * Biaya yang dibayar dari uang kasir toko tetap dicatat juga di Catatan Toko (Pengeluaran lain) supaya kasir cocok;
 * laporan laba hanya mengambil biaya dari menu ini, jadi tidak terhitung dua kali.
 */

var BIAYA_UNIT = { toko: 'Toko Tri Putri', gym: 'The Central Gym', homestay: 'Tri Putri Homestay', umum: 'Umum (bersama)' };
var BIAYA_KATEGORI = ['Gaji', 'Listrik', 'Air', 'Internet', 'Sewa', 'Perawatan & perbaikan', 'Belanja operasional', 'Pajak & retribusi', 'Lainnya'];

function kategoriBiaya_() { return ambilAtur_('biaya.kategori', BIAYA_KATEGORI); }

/** Biaya satu bulan: arsip bulan itu (kalau ada) + database utama. */
function dataBiayaBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null;
  var dariArsip = ss && ss.getSheetByName('Biaya') ? bacaTabel_('Biaya', ss) : [], ada = {};
  return dariArsip.concat(bacaTabel_('Biaya')).filter(function (r) {
    if (r.tanggal.slice(0, 7) !== bulan || ada[r.id]) return false;
    ada[r.id] = true; return true;
  });
}

function rekapBiaya_(rows) {
  var a = { total: 0 };
  Object.keys(BIAYA_UNIT).forEach(function (u) { a[u] = 0; });
  rows.forEach(function (r) { var n = Number(r.jumlah) || 0; a[r.unit] = (a[r.unit] || 0) + n; a.total += n; a['kat_' + r.kategori] = (a['kat_' + r.kategori] || 0) + n; });
  return a;
}

REKAP_ULANG.biaya = function (bulan) { return rekapBiaya_(dataBiayaBulan_(bulan)); };
SETELAH_ARSIP.push(function (bulan) { simpanRekap_(bulan, 'biaya', REKAP_ULANG.biaya(bulan)); });

/** Unit biaya yang boleh dibuka akun ini: usaha yang dipegang, ditambah Umum (bersama) hanya untuk yang memegang ketiganya. */
function unitBiaya_(sesi) {
  var u = unitLaporan_(sesi), hasil = {}; // biaya homestay dipakai bersama kedua homestay: tidak untuk admin yang memegang satu homestay
  Object.keys(BIAYA_UNIT).forEach(function (k) { if (k === 'umum' ? adminSemua_(sesi) : u.indexOf(k) !== -1) hasil[k] = BIAYA_UNIT[k]; });
  return hasil;
}
function cekUnitBiaya_(sesi, unit) {
  if (!unitBiaya_(sesi)[unit]) throw tolak_('Biaya ini milik usaha yang tidak Anda pegang.', 'AKSES');
}

function aksiBiaya_(d, sesi) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var boleh = unitBiaya_(sesi);
  var rows = dataBiayaBulan_(bulan).filter(function (r) { return boleh[r.unit]; }), arsip = bacaTabel_('Arsip_Index').some(function (r) { return r.bulan === bulan; });
  return {
    bulan: bulan, arsip: arsip, hariIni: hariIni_(), unit: boleh, semua: adminSemua_(sesi), kategori: kategoriBiaya_(), rekap: rekapBiaya_(rows),
    biaya: rows.map(function (r) {
      return { id: r.id, tanggal: r.tanggal, unit: r.unit, unitNama: BIAYA_UNIT[r.unit] || r.unit, kategori: r.kategori, keterangan: r.keterangan,
        jumlah: Number(r.jumlah), metode: r.metode, foto: r.foto, olehNama: r.olehNama, bisaUbah: !arsip };
    }).sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; })
  };
}

function aksiBiayaSimpan_(d, sesi) {
  var lama = d.id ? cariId_('Biaya', d.id) : null;
  if (d.id && !lama) throw tolak_('Biaya tidak ditemukan. Mungkin bulannya sudah diarsip.');
  if (lama) cekUnitBiaya_(sesi, lama.unit);
  var tanggal = cekTanggal_(d.tanggal, 'Tanggal');
  if (tanggal > hariIni_()) throw tolak_('Tanggal biaya tidak boleh setelah hari ini.');
  if (bacaTabel_('Arsip_Index').some(function (r) { return r.bulan === tanggal.slice(0, 7); })) throw tolak_('Bulan ' + tanggal.slice(0, 7) + ' sudah diarsip, jadi biayanya tidak bisa ditambah atau diubah lagi.');
  var b = lama || { id: 'Y' + Date.now().toString(36) + acakHex_().slice(0, 6), foto: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
  var sebelum = lama ? rp_(Number(lama.jumlah)) + ' ' + lama.kategori : '';
  b.tanggal = tanggal;
  b.unit = cekPilihan_(d.unit, Object.keys(BIAYA_UNIT), 'Unit');
  cekUnitBiaya_(sesi, b.unit);
  b.kategori = cekPilihan_(d.kategori, kategoriBiaya_(), 'Kategori');
  b.keterangan = cekTeks_(d.keterangan, 'Keterangan', 120, b.kategori === 'Lainnya');
  b.jumlah = String(cekUang_(d.jumlah, 'Jumlah'));
  b.metode = cekPilihan_(d.metode || 'tf', ['tf', 'tunai'], 'Cara bayar');
  if (d.foto) b.foto = simpanFoto_(d.foto, b.unit, 'biaya', sesi); // foto bukti ikut unit biayanya
  if (lama) { b.diubah = sekarangIso_(); ubahBaris_('Biaya', b); } else tambahBaris_('Biaya', [b]);
  catat_(sesi, lama ? 'BIAYA_UBAH' : 'BIAYA_CATAT', BIAYA_UNIT[b.unit] + ': ' + b.kategori + (b.keterangan ? ' ' + b.keterangan : '') + ' ' + rp_(Number(b.jumlah)) +
    ' (' + tanggal + ')' + (lama ? ', sebelumnya ' + sebelum : ''));
  return { id: b.id };
}

function aksiBiayaHapus_(d, sesi) {
  var b = cariId_('Biaya', d.id);
  if (!b) throw tolak_('Biaya tidak ditemukan.');
  cekUnitBiaya_(sesi, b.unit);
  var alasan = cekTeks_(d.alasan, 'Alasan', 150, true);
  hapusBaris_('Biaya', [b]);
  catat_(sesi, 'BIAYA_HAPUS', BIAYA_UNIT[b.unit] + ': ' + b.kategori + ' ' + rp_(Number(b.jumlah)) + ' (' + b.tanggal + '), dicatat ' + b.olehNama + '. Alasan: ' + alasan);
  return {};
}

function aksiBiayaKategori_(d, sesi) {
  if (!adminSemua_(sesi)) throw tolak_('Kategori biaya dipakai bersama ketiga usaha, jadi hanya bisa diubah admin yang memegang ketiganya.', 'AKSES');
  setAtur_('biaya.kategori', cekDaftar_(d.kategori, 'kategori biaya'));
  catat_(sesi, 'BIAYA_PENGATURAN', 'daftar kategori biaya');
  return {};
}
