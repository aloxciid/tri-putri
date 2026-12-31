/**
 * PENGELUARAN KAS dan TUTUP KASIR PER LOKASI
 * Satu laci per lokasi: lokasi toko (toko + homestay dekat toko) dan lokasi gym (gym + homestay dekat gym).
 * Kolom tutup: '' = uang tunai yang belum ikut tutup kasir, '-' = bukan tunai, lainnya = id tutup kasir.
 */

var KAS_KATEGORI = ['Kebersihan', 'Es batu / galon', 'Perlengkapan', 'Perbaikan kecil', 'Bensin / transport', 'Stok minuman', 'Lainnya'];
var KAS_STOK = 'Stok minuman'; // gym membeli minuman sendiri: stok gym bertambah, bukan biaya (biayanya dihitung saat terjual)

function publikKas_(k, sesi) {
  return { id: k.id, tanggal: k.tanggal, lokasi: k.lokasi, unit: k.unit, kategori: k.kategori, keterangan: k.keterangan, jumlah: Number(k.jumlah),
    foto: k.foto, olehNama: k.olehNama, dibuat: k.dibuat, qty: Number(k.qty) || 0, susulan: susulan_(k), bolehUbah: !!sesi && k.tutup === '' && (adminRole_(sesi) || (k.oleh === sesi.u && k.tanggal === hariIni_())) };
}

function stempelTutup_(ekstra, id) {
  ekstra.tamu.forEach(function (b) { b.tutup = id; });
  ekstra.kas.forEach(function (k) { k.tutup = id; });
  if (ekstra.tamu.length) ubahBanyak_('Hs_Bayar', ekstra.tamu);
  if (ekstra.kas.length) ubahBanyak_('Kas', ekstra.kas);
  if (ekstra.kunjungan) { ekstra.kunjungan.forEach(function (x) { x.tutup = id; }); if (ekstra.kunjungan.length) ubahBanyak_('Gym_Kunjungan', ekstra.kunjungan); }
  if (ekstra.jual) { ekstra.jual.forEach(function (x) { x.tutup = id; }); if (ekstra.jual.length) ubahBanyak_('Gym_Penjualan', ekstra.jual); }
}

/** Buka ulang tutup kasir: semua yang distempel id itu kembali menunggu tutup kasir. */
function lepasTutup_(id) {
  ['Hs_Bayar', 'Kas', 'Gym_Kunjungan', 'Gym_Penjualan'].forEach(function (t) {
    var rows = barisCocok_(t, 'tutup', function (v) { return v === id; });
    rows.forEach(function (x) { x.tutup = ''; });
    if (rows.length) ubahBanyak_(t, rows);
  });
}

function lokasiStaff_(sesi, d) {
  var l = lokasiLaciSesi_(sesi);
  if (!l.length) throw tolak_('Lokasi homestay akun Anda belum diatur. Minta superadmin mengaturnya di Kelola Akun.');
  if (l.length === 1) return l[0];
  return cekPilihan_(d.lokasi, l, 'Lokasi'); // admin, atau staff yang memegang dua lokasi
}

function aksiKasSimpan_(d, sesi) {
  var lokasi = lokasiStaff_(sesi, d);
  // Lokasi toko: pengeluaran toko sendiri tetap lewat "Pengeluaran lain" di Catatan Toko; di sini untuk homestay
  // Untuk gym hanya oleh yang memegang gym; untuk homestay hanya oleh yang memegang homestay lokasi itu
  var bolehUnit = [];
  if (lokasi === 'gym' && (adminUnit_(sesi, 'gym') || punyaPeran_(sesi, 'staffgym'))) bolehUnit.push('gym');
  if (lokasiSesi_(sesi).indexOf(lokasi) !== -1) bolehUnit.push('homestay');
  if (!bolehUnit.length) throw tolak_('Anda tidak memegang laci ini.', 'AKSES');
  var unit = bolehUnit.length === 1 ? bolehUnit[0] : cekPilihan_(d.unit, bolehUnit, 'Untuk');
  var k = { id: 'X' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggalCatat_(d, lokasi), lokasi: lokasi, unit: unit,
    kategori: cekPilihan_(d.kategori, KAS_KATEGORI, 'Jenis pengeluaran'), keterangan: '', jumlah: String(cekUang_(d.jumlah, 'Jumlah')),
    foto: '', tutup: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  k.keterangan = cekTeks_(d.keterangan, 'Keterangan', 100, k.kategori === 'Lainnya');
  if (k.kategori === KAS_STOK) {
    if (lokasi !== 'gym' || unit !== 'gym') throw tolak_('Stok minuman hanya untuk gym. Minuman dari toko dicatat di Catatan Toko (Minuman untuk gym).');
    var mg = minumanGym_(d.item);
    k.item = mg.id; k.qty = String(cekUang_(d.qty, 'Jumlah botol'));
    if (Number(k.qty) > 500) throw tolak_('Jumlah botol terlalu banyak.');
    if (!k.keterangan) k.keterangan = k.qty + ' ' + mg.nama;
  }
  if (Number(k.jumlah) > batas_('kasMaks')) throw tolak_('Pengeluaran kas paling banyak ' + rp_(batas_('kasMaks')) + '. Yang lebih besar dicatat admin di Biaya Operasional.');
  if (d.foto) k.foto = simpanFoto_(d.foto, unit, 'kas', sesi);
  if (k.item) { var ps = {}; ps[k.item] = Number(k.qty); ubahStokGym_(ps); }
  tambahBaris_('Kas', [k]);
  catat_(sesi, 'KAS_KELUAR', 'lokasi ' + lokasi + ' (' + unit + '): ' + k.kategori + (k.keterangan ? ' ' + k.keterangan : '') + ' ' + rp_(Number(k.jumlah)));
  return { id: k.id };
}

function aksiKasHapus_(d, sesi) {
  var k = cariId_('Kas', d.id);
  if (!k) throw tolak_('Catatan tidak ditemukan.');
  if (k.tutup !== '') throw tolak_('Pengeluaran ini sudah ikut tutup kasir. Admin bisa membuka ulang tutup kasir terakhir.');
  if (!adminRole_(sesi) && lokasiLaciSesi_(sesi).indexOf(k.lokasi) === -1) throw tolak_('Catatan ini di lokasi lain.', 'AKSES');
  if (adminRole_(sesi) && !adminUnit_(sesi, k.unit)) throw tolak_('Catatan ini milik usaha yang tidak Anda pegang.', 'AKSES');
  if (adminRole_(sesi) && k.unit === 'homestay' && lokasiSesi_(sesi).indexOf(k.lokasi) === -1) throw tolak_('Catatan ini milik homestay lokasi lain.', 'AKSES');
  if (!adminRole_(sesi) && (k.oleh !== sesi.u || k.tanggal !== hariIni_())) throw tolak_('Catatan ini hanya bisa dihapus admin.', 'AKSES');
  var alasan = alasanAdmin_(d, sesi, k.oleh === sesi.u && k.tanggal === hariIni_());
  if (k.item) { var ps = {}; ps[k.item] = -Number(k.qty); ubahStokGym_(ps); }
  hapusBaris_('Kas', [k]);
  catat_(sesi, 'KAS_HAPUS', k.lokasi + ': ' + k.kategori + ' ' + rp_(Number(k.jumlah)) + ', dicatat ' + k.olehNama + alasan);
  return {};
}

/** Pengeluaran kas sebulan per unit: arsip bulan itu + database utama. */
function dataKasBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null, ada = {};
  return (ss && ss.getSheetByName('Kas') ? bacaTabel_('Kas', ss) : []).concat(bacaTabel_('Kas')).filter(function (r) {
    if (r.tanggal.slice(0, 7) !== bulan || ada[r.id]) return false; ada[r.id] = true; return true;
  });
}
function rekapKas_(rows) {
  var a = { gym: 0, homestay: 0, homestay_toko: 0, homestay_gym: 0, stokgym: 0 };
  rows.forEach(function (k) {
    var n = Number(k.jumlah);
    if (k.kategori === KAS_STOK) { a.stokgym += n; return; } // bukan biaya: modalnya dihitung saat minuman terjual
    a[k.unit] += n; if (k.unit === 'homestay') a['homestay_' + k.lokasi] += n;
  });
  return a;
}
REKAP_ULANG.kas = function (bulan) { return rekapKas_(dataKasBulan_(bulan)); };
SETELAH_ARSIP.push(function (bulan) { simpanRekap_(bulan, 'kas', REKAP_ULANG.kas(bulan)); });

// ---------- Tutup kasir lokasi gym (gym + homestay dekat gym) ----------

function terakhirGym_() { return ambilAtur_('gym.terakhir', { tanggal: '', sisa: 0, id: '' }); }

function ekstraGym_(sampai) {
  var e = ekstraLaci_('gym', sampai);
  // Dilunasi belakangan: uangnya masuk pada hari pelunasan
  e.kunjungan = sampaiTanggal_(barisCocok_('Gym_Kunjungan', 'tutup', function (v) { return v === ''; }).filter(function (k) { return k.status === 'lunas' && k.metode === 'tunai'; }), sampai,
    function (k) { return k.dibayar && k.dibayar > k.tanggal ? k.dibayar : tanggalKas_(k); });
  e.jual = sampaiTanggal_(barisCocok_('Gym_Penjualan', 'tutup', function (v) { return v === ''; }).filter(function (j) { return j.metode === 'tunai'; }), sampai);
  var jml = function (a, k) { return a.reduce(function (s, x) { return s + Number(x[k]); }, 0); };
  e.paket = jml(e.kunjungan, 'harga'); e.minuman = jml(e.jual, 'total');
  e.rincian = { masuk: {}, keluar: {} };
  if (e.paket) e.rincian.masuk['Tamu dan member (tunai)'] = e.paket;
  if (e.minuman) e.rincian.masuk['Minuman (tunai)'] = e.minuman;
  if (e.masuk) e.rincian.masuk['Bayar tunai tamu homestay'] = e.masuk;
  if (e.kasKeluar) e.rincian.keluar['Pengeluaran kas'] = e.kasKeluar;
  if (e.kembali) e.rincian.keluar['Pengembalian uang tamu homestay'] = e.kembali;
  e.totalMasuk = e.paket + e.minuman + e.masuk;
  return e;
}

function aksiGymKasir_(d, sesi) {
  sesiGym_(sesi);
  var sampai = d.sampai ? cekTanggal_(d.sampai, 'Tanggal') : '', e = ekstraGym_(sampai), akhir = terakhirGym_();
  var semua = sampai ? ekstraGym_('') : e, hitungBaris = function (x) { return x.kunjungan.length + x.jual.length + x.tamu.length + x.kas.length; };
  return { hariIni: hariIni_(), uangKemarin: Number(akhir.sisa) || 0, terakhir: akhir.tanggal, rincian: e.rincian, masuk: e.totalMasuk, keluar: e.keluar,
    sampai: sampai, sesudahnya: hitungBaris(semua) - hitungBaris(e),
    tertua: semua.kunjungan.concat(semua.jual).map(function (x) { return hariUsaha_(x.dibuat); }).filter(Boolean).sort()[0] || '',
    kas: e.kas.map(function (k) { return publikKas_(k, sesi); }), kategoriKas: KAS_KATEGORI, barangGym: daftarMinumanGym_(), dibukaUlang: ambilAtur_('gym.dibukaUlang', null) };
}

function aksiGymTutup_(d, sesi) {
  sesiGym_(sesi);
  var akhir = terakhirGym_(), tanggal = cekTanggal_(d.tanggal, 'Tanggal');
  if (tanggal > hariIni_()) throw tolak_('Tanggal tutup kasir tidak boleh setelah hari ini.');
  if (akhir.tanggal && tanggal <= akhir.tanggal) throw tolak_('Tanggal ' + tanggal + ' sudah ditutup. Tutup kasir terakhir: ' + akhir.tanggal + '.');
  var fisik = cekUang_(d.fisik, 'Uang fisik', true), setor = cekUang_(d.setor, 'Setor ke bos', true);
  if (setor > fisik) throw tolak_('Uang yang disetor tidak boleh lebih besar dari uang fisik.');
  var e = ekstraGym_(tanggal), kemarin = Number(akhir.sisa) || 0, seharusnya = kemarin + e.totalMasuk - e.keluar, selisih = fisik - seharusnya;
  if (Number(d.seharusnya) !== seharusnya) throw tolak_('Ada catatan yang berubah sejak layar ini dibuka. Periksa lagi angkanya.', 'BERUBAH');
  var k = { id: 'G' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggal, uangKemarin: String(kemarin), masuk: String(e.totalMasuk), keluar: String(e.keluar),
    seharusnya: String(seharusnya), fisik: String(fisik), selisih: String(selisih), setor: String(setor), sisa: String(fisik - setor),
    rincian: JSON.stringify(e.rincian), catatan: cekTeks_(d.catatan, 'Catatan', 300, selisih !== 0), sebelum: JSON.stringify(akhir),
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  stempelTutup_(e, k.id);
  tambahBaris_('Gym_Tutup', [k]);
  setAtur_('gym.terakhir', { tanggal: tanggal, sisa: fisik - setor, id: k.id });
  selesaiDibukaUlang_('gym', tanggal);
  catat_(sesi, 'GYM_TUTUP_KASIR', tanggal + ': seharusnya ' + rp_(seharusnya) + ', fisik ' + rp_(fisik) + ', selisih ' + rp_(selisih));
  return { selisih: selisih, sisa: fisik - setor, tanggal: tanggal, seharusnya: seharusnya, fisik: fisik, setor: setor, masuk: e.totalMasuk, waBos: ambilAtur_('toko.waBos', '') };
}

// ---------- Pengingat tutup kasir ----------

/** Keadaan tutup kasir: tanggal terakhir, dan berapa hari yang sudah lewat tapi belum ditutup (hari ini belum dihitung). */
function keadaanTutup_() {
  var kemarin = geserHari_(hariIni_(), -1);
  var hitung = function (terakhir, adaTerbuka, tertua) {
    if (terakhir) return { terakhir: terakhir, telat: terakhir < kemarin ? malam_(terakhir, kemarin) : 0 };
    // Belum pernah tutup kasir: baru dihitung telat kalau sudah ada catatan dari hari yang sudah lewat
    return { terakhir: '', telat: adaTerbuka && tertua && tertua <= kemarin ? malam_(tertua, kemarin) + 1 : 0 };
  };
  var toko = transaksiTerbuka_(), tTua = toko.map(tanggalKas_).sort()[0];
  var g = ekstraGym_(''), gTua = g.kunjungan.concat(g.jual).map(tanggalKas_).sort()[0];
  return { toko: hitung(terakhirToko_().tanggal, toko.length > 0, tTua), gym: hitung(terakhirGym_().tanggal, g.kunjungan.length + g.jual.length > 0, gTua) };
}

/** Pemicu harian jam 07.00 WITA: beri tahu admin kalau kasir kemarin belum ditutup. */
function pengingatTutupKasir() { return jalankanPemicu_('pengingatTutupKasir', pengingatTutupKasirIsi_); }
function pengingatTutupKasirIsi_() {
  denganKunci_(function () {
    var k = keadaanTutup_(), hari = hariIni_(), sistem = { u: 'SISTEM', n: 'Pengingat otomatis' };
    var sudah = bacaEkor_('Notif', function (x) { return x.waktu.slice(0, 10) < hari; }).filter(function (x) { return /^admin/.test(x.lokasi); }).map(function (x) { return x.judul; });
    // Dikirim hanya ke admin yang memegang usaha itu (saluran admin:toko / admin:gym)
    [['toko', 'Kasir toko'], ['gym', 'Kasir gym']].forEach(function (x) {
      var s = k[x[0]], judul = x[1] + ' belum ditutup';
      if (!s.telat || sudah.indexOf(judul) !== -1) return;
      kirimNotif_('admin:' + x[0], judul, (s.terakhir ? 'Tutup kasir terakhir ' + tglPendek_(s.terakhir) + '. ' : 'Belum pernah tutup kasir. ') + s.telat + ' hari belum ditutup, termasuk kemarin (' +
        tglPendek_(geserHari_(hari, -1)) + '). Buka menu Tutup Kasir: tanggal yang terlewat bisa ditutup satu per satu.', '', sistem);
    });
  });
}

function aksiGymRiwayatTutup_(d) {
  var akhir = terakhirGym_(), bulan = String(d.bulan || bulanTutup_(akhir.tanggal));
  return { tutup: bacaTabel_('Gym_Tutup').filter(function (k) { return k.tanggal.slice(0, 7) === bulan; }).map(function (k) {
    return { id: k.id, tanggal: k.tanggal, seharusnya: Number(k.seharusnya), fisik: Number(k.fisik), selisih: Number(k.selisih), setor: Number(k.setor),
      masuk: Number(k.masuk), keluar: Number(k.keluar), rincian: JSON.parse(k.rincian || '{}'), catatan: k.catatan, olehNama: k.olehNama, terakhir: k.id === akhir.id };
  }).reverse() };
}

// ---------- Angka tutup kasir yang dibuka ulang ----------
// Saat tutup kasir dibuka ulang, angkanya (penjualan & laba iPos, uang fisik, setor, catatan) disimpan per tanggal, supaya formulir tutup kasir
// tanggal itu langsung terisi lagi dan admin cukup mengubah yang perlu. Dihapus begitu tanggal itu ditutup lagi.
function simpanDibukaUlang_(laci, k, sesi) {
  var kunci = laci + '.dibukaUlang', semua = ambilAtur_(kunci, null) || {};
  semua[k.tanggal] = { penjualan: Number(k.penjualan) || 0, laba: Number(k.laba) || 0, fisik: Number(k.fisik) || 0, setor: Number(k.setor) || 0,
    catatan: String(k.catatan || ''), ditutup: k.olehNama, dibuka: sesi.n, waktu: sekarangIso_() };
  setAtur_(kunci, semua);
}
function selesaiDibukaUlang_(laci, tanggal) {
  var kunci = laci + '.dibukaUlang', semua = ambilAtur_(kunci, null);
  if (!semua) return;
  var sisa = {};
  Object.keys(semua).forEach(function (t) { if (t > tanggal) sisa[t] = semua[t]; }); // tanggal ini (dan yang lebih lama) sudah ditutup
  setAtur_(kunci, Object.keys(sisa).length ? sisa : null);
}

function aksiGymBukaUlang_(d, sesi) {
  var alasan = cekTeks_(d.alasan, 'Alasan', 200, true), akhir = terakhirGym_();
  var k = bacaTabel_('Gym_Tutup').filter(function (x) { return x.id === akhir.id; })[0];
  if (!k || k.id !== String(d.id)) throw tolak_('Hanya tutup kasir terakhir yang bisa dibuka ulang.');
  simpanDibukaUlang_('gym', k, sesi);
  lepasTutup_(k.id);
  hapusBaris_('Gym_Tutup', [k]);
  setAtur_('gym.terakhir', JSON.parse(k.sebelum || '{}'));
  catat_(sesi, 'GYM_BUKA_ULANG', k.tanggal + ', dulu ditutup ' + k.olehNama + '. Alasan: ' + alasan);
  return {};
}

// ---------- Jam closing dan pengingat 30 menit sebelumnya ----------
// Toko 21.00, gym 22.00, homestay 00.00 (bisa diubah di Pengaturan masing-masing). Admin yang memegang usaha itu mendapat lonceng
// 30 menit sebelum jam closing; dilewati kalau kasir hari itu sudah ditutup (homestay: kalau tidak ada tamu yang menunggu dicatat).
var JAM_TUTUP_BAWAAN = { toko: '21:00', gym: '22:00', homestay: '00:00' };
function cekJam_(v, label) {
  var j = String(v || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(j)) throw tolak_(label + ' tidak valid (contoh 21:00).');
  return j;
}
function jamTutup_(unit) {
  var j = String(ambilAtur_(unit + '.jamTutup', JAM_TUTUP_BAWAAN[unit]) || '');
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(j) ? j : JAM_TUTUP_BAWAAN[unit];
}
function simpanJamTutup_(unit, v, ubah) {
  var j = cekJam_(v, 'Jam closing');
  if (j !== jamTutup_(unit)) { setAtur_(unit + '.jamTutup', j); ubah.push('jam closing ' + j); }
}
function menitJam_(j) { return Number(j.slice(0, 2)) * 60 + Number(j.slice(3, 5)); }
function jamTitik_(j) { return j.replace(':', '.'); }

function pengingatClosing() { return jalankanPemicu_('pengingatClosing', function () { return denganKunci_(pengingatClosingIsi_); }); }
function pengingatClosingIsi_() {
  var kini = sekarangIso_(), m = menitJam_(kini.slice(11, 16)), hari = hariIni_(), sudah = {}, terkirim = [];
  try { sudah = JSON.parse(props_().getProperty('PENGINGAT_CLOSING') || '{}'); } catch (e) { sudah = {}; }
  var sistem = { u: 'SISTEM', n: 'Pengingat otomatis' };
  ['toko', 'gym', 'homestay'].forEach(function (u) {
    var jt = jamTutup_(u), tutup = menitJam_(jt) || 24 * 60; // 00:00 = tengah malam di akhir hari
    // Hari yang ditutup: closing dini hari (sebelum jam ganti hari) masih termasuk hari kemarin
    var hariIt = tutup <= JAM_GANTI_HARI * 60 ? geserHari_(hari, -1) : hari;
    if (m < tutup - 30 || m >= tutup || sudah[u] === hariIt) return;
    sudah[u] = hariIt;
    if (u === 'homestay') {
      // Per lokasi homestay: admin yang memegang satu homestay hanya menerima lokasinya
      var ada = false;
      ['toko', 'gym'].forEach(function (l) {
        var q = isiPengingatClosing_(u, hariIt, jt, l);
        if (q) { kirimNotif_('admin:homestay:' + l, q.judul, q.isi, '', sistem); ada = true; }
      });
      if (ada) terkirim.push(u);
      return;
    }
    var p = isiPengingatClosing_(u, hariIt, jt);
    if (p) { kirimNotif_('admin:' + u, p.judul, p.isi, '', sistem); terkirim.push(u); }
  });
  props_().setProperty('PENGINGAT_CLOSING', JSON.stringify(sudah));
  return terkirim;
}
function isiPengingatClosing_(u, hari, jt, lokasi) {
  var jam = jamTitik_(jt), susul = ' Yang lupa dicatat (juga dari hari sebelumnya yang belum ditutup) bisa ditambahkan dengan memilih tanggalnya di formulir.';
  if (u === 'toko') {
    if ((terakhirToko_().tanggal || '') >= hari) return null;
    return { judul: 'Toko tutup jam ' + jam + ': tutup kasir toko', isi: '30 menit lagi toko tutup. Sebelum tutup kasir, pastikan transfer, tarik tunai, bon, dan pengeluaran hari ini sudah dicatat.' + susul };
  }
  if (u === 'gym') {
    if ((terakhirGym_().tanggal || '') >= hari) return null;
    return { judul: 'Gym tutup jam ' + jam + ': tutup kasir gym', isi: '30 menit lagi gym tutup. Sebelum tutup kasir gym, pastikan tamu harian, member, dan penjualan minuman hari ini sudah dicatat.' + susul };
  }
  // Homestay: tidak punya kasir sendiri (uang tunainya masuk laci toko atau gym); diingatkan kalau ada tamu yang menunggu dicatat
  var kamar = {};
  aturHs_('kamar').forEach(function (k) { kamar[k.id] = lokasiKamar_(k); });
  var res = bacaTabel_('Hs_Reservasi').filter(function (r) { return kamar[r.kamar] === lokasi; });
  var datang = res.filter(function (r) { return r.status === 'pesan' && r.checkin <= hari; }).length;
  var pulang = res.filter(function (r) { return r.status === 'menginap' && r.checkout <= hari; }).length;
  if (!datang && !pulang) return null;
  var isi = [];
  if (datang) isi.push(datang + ' tamu dijadwalkan datang tapi belum check-in');
  if (pulang) isi.push(pulang + ' tamu dijadwalkan pulang tapi belum check-out');
  return { judul: 'Homestay lokasi ' + lokasi + ' tutup jam ' + jam + ': cek tamu hari ini', isi: isi.join(', ') + '. Catat check-in, check-out, dan pembayarannya sebelum hari berganti, atau ubah tanggalnya kalau rencananya berubah.' };
}
