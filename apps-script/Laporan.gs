/**
 * LAPORAN GABUNGAN (admin dan superadmin)
 * Menggabungkan rekap toko, gym, dan homestay per bulan dan per tahun.
 *
 * "Laba kotor" di sini perkiraan: toko = laba iPos + biaya admin transfer - margin barang rumah; gym = pendapatan;
 * homestay = uang diterima dikurangi breakfast yang diambil dari toko.
 * Belum termasuk gaji, listrik, sewa, dan biaya operasional lain.
 */

/** ringan = untuk bulan yang sudah diarsip pakai rekap tersimpan, supaya tidak membuka banyak file arsip. */
function laporanBulan_(bulan, ringan, arsipSet) {
  var arsip = !!arsipSet[bulan];
  var toko = bacaRekap_(bulan, 'toko');
  var gym = ringan && arsip ? bacaRekap_(bulan, 'gym') : (function () { var x = dataGymBulan_(bulan); return rekapGym_(x.k, x.j); })();
  var hs = ringan && arsip ? bacaRekap_(bulan, 'homestay') : rekapHs_(bulan, dataHsBulan_(bulan));
  var n = function (o, k) { return Number(o[k]) || 0; };
  var biaya = ringan && arsip ? bacaRekap_(bulan, 'biaya') : rekapBiaya_(dataBiayaBulan_(bulan));
  var kas = ringan && arsip ? bacaRekap_(bulan, 'kas') : rekapKas_(dataKasBulan_(bulan));
  // Barang rumah ikut di-scan di iPos, jadi labanya ikut terhitung padahal tidak dijual. iPos tidak menunjukkan laba per barang,
  // maka marginnya diperkirakan dengan persentase laba rata-rata iPos bulan itu (laba / penjualan dari tutup kasir).
  var persenLaba = n(toko, 'penjualan') > 0 ? n(toko, 'laba') / n(toko, 'penjualan') : 0, marginRumah = Math.round(n(toko, 'rumah') * persenLaba);
  var labaToko = n(toko, 'laba') + n(toko, 'admin') - marginRumah, breakfast = n(toko, 'breakfast'), untukGym = n(toko, 'untukgym');
  // Gym bersih: modal minuman yang terjual dihitung sekali (minuman dari toko/kas untuk stok tidak dipotong lagi)
  var gymBersih = n(gym, 'total') - n(gym, 'minumanModal') - untukGym - n(kas, 'gym') - n(gym, 'bagianMitra'), hsBersih = n(hs, 'uang') - breakfast - n(kas, 'homestay');
  var laba = labaToko + gymBersih + hsBersih;
  return {
    bulan: bulan, arsip: arsip, toko: toko, gym: gym, homestay: hs, biaya: biaya, kas: kas,
    ringkas: {
      omzetToko: n(toko, 'penjualan'), labaToko: labaToko, gym: n(gym, 'total'), homestay: n(hs, 'uang'), breakfast: breakfast,
      untukGym: untukGym, kasGym: n(kas, 'gym'), kasHomestay: n(kas, 'homestay'), gymBersih: gymBersih,
      bagianMitra: n(gym, 'bagianMitra'), tagihanMitra: n(gym, 'tagihanMitra'), dariMitra: n(gym, 'dariMitra'),
      modalMinuman: n(gym, 'minumanModal'), labaMinuman: n(gym, 'minumanLaba'), omzetMinuman: n(gym, 'minumanTunai') + n(gym, 'minumanTf'),
      stokGymToko: n(toko, 'stokgym'), stokGymKas: n(kas, 'stokgym'),
      homestayToko: n(hs, 'uang_toko'), homestayGym: n(hs, 'uang_gym'),
      homestayBersih: hsBersih, rumah: n(toko, 'rumah'), marginRumah: marginRumah, persenLaba: Math.round(persenLaba * 1000) / 10,
      laba: laba, biaya: n(biaya, 'total'), biayaToko: n(biaya, 'toko'), biayaGym: n(biaya, 'gym'), biayaHomestay: n(biaya, 'homestay'), biayaUmum: n(biaya, 'umum'),
      labaBersih: laba - n(biaya, 'total'),
      uangMasuk: n(toko, 'penjualan') + n(toko, 'admin') + n(gym, 'total') + n(hs, 'uang')
    }
  };
}

// ---------- Admin yang memegang sebagian usaha: laporan hanya berisi usahanya ----------
var RINGKAS_UNIT = {
  toko: ['omzetToko', 'labaToko', 'rumah', 'marginRumah', 'persenLaba', 'stokGymToko', 'biayaToko'],
  gym: ['gym', 'gymBersih', 'bagianMitra', 'tagihanMitra', 'dariMitra', 'modalMinuman', 'labaMinuman', 'omzetMinuman', 'kasGym', 'stokGymKas', 'untukGym', 'biayaGym'],
  homestay: ['homestay', 'homestayBersih', 'breakfast', 'kasHomestay', 'homestayToko', 'homestayGym', 'biayaHomestay']
};
/** Ringkasan bulan untuk usaha yang dipegang saja; laba, biaya, dan uang masuk dihitung ulang dari usaha itu. */
function saringRingkas_(r, unit) {
  if (UNIT_SEMUA.every(function (u) { return unit.indexOf(u) !== -1; })) return r;
  var x = {}, n = function (k) { return Number(r[k]) || 0; };
  Object.keys(r).forEach(function (k) { x[k] = 0; });
  unit.forEach(function (u) { RINGKAS_UNIT[u].forEach(function (k) { x[k] = r[k]; }); });
  var ada = function (u) { return unit.indexOf(u) !== -1; };
  x.biayaUmum = 0;
  x.laba = (ada('toko') ? n('labaToko') : 0) + (ada('gym') ? n('gymBersih') : 0) + (ada('homestay') ? n('homestayBersih') : 0);
  x.biaya = (ada('toko') ? n('biayaToko') : 0) + (ada('gym') ? n('biayaGym') : 0) + (ada('homestay') ? n('biayaHomestay') : 0);
  x.labaBersih = x.laba - x.biaya;
  x.uangMasuk = (ada('toko') ? n('omzetToko') + (Number(r.uangMasuk) - n('omzetToko') - n('gym') - n('homestay')) : 0) + (ada('gym') ? n('gym') : 0) + (ada('homestay') ? n('homestay') : 0);
  return x;
}
function saringBulan_(L, unit) {
  if (UNIT_SEMUA.every(function (u) { return unit.indexOf(u) !== -1; })) return L;
  var x = {}; Object.keys(L).forEach(function (k) { x[k] = L[k]; });
  if (unit.indexOf('toko') === -1) x.toko = {};
  if (unit.indexOf('gym') === -1) x.gym = {};
  if (unit.indexOf('homestay') === -1) x.homestay = {};
  // Biaya dan kas hanya bagian usaha yang dipegang
  var b = {}; Object.keys(L.biaya || {}).forEach(function (k) { if (k === 'total' || k.indexOf('kat_') === 0 || k === 'umum') return; if (unit.indexOf(k) !== -1) b[k] = L.biaya[k]; });
  b.total = Object.keys(b).reduce(function (a, k) { return a + (Number(b[k]) || 0); }, 0); x.biaya = b;
  var kas = {}; Object.keys(L.kas || {}).forEach(function (k) { if (unit.indexOf(k) !== -1) kas[k] = L.kas[k]; }); x.kas = kas;
  x.ringkas = saringRingkas_(L.ringkas, unit);
  return x;
}
function saringHariIni_(H, unit) {
  if (!H) return H;
  var x = { tanggal: H.tanggal, tutup: {} };
  unit.forEach(function (u) { x[u] = H[u]; if (H.tutup && H.tutup[u]) x.tutup[u] = H.tutup[u]; });
  return x;
}

/** Beranda: jumlah member gym aktif dan yang masa aktifnya paling cepat berakhir (5 teratas). */
function ringkasMember_(hari) {
  var aktif = bacaTabel_('Gym_Member').map(function (m) { return publikMember_(m, hari); }).filter(function (m) { return m.aktif; })
    .sort(function (a, b) { return a.sampai.localeCompare(b.sampai) || (a.nama < b.nama ? -1 : 1); });
  return {
    aktif: aktif.length, segera: aktif.filter(function (m) { return m.sisa <= 7; }).length,
    terdekat: aktif.slice(0, 5).map(function (m) { return { nomor: m.nomor, nama: m.nama, kategoriNama: m.kategoriNama, sampai: m.sampai, sisa: m.sisa, hp: m.hp }; })
  };
}

/** Keadaan hari ini di ketiga unit. */
function laporanHariIni_() {
  var hari = hariIni_(), akhir = terakhirToko_(), buka = transaksiTerbuka_();
  var lewat = function (x) { return String(x.dibuat).slice(0, 10) < hari; }; // waktu dibuat urut; tanggal catatan tidak (catat susulan)
  var k = bacaEkor_('Gym_Kunjungan', lewat).filter(function (x) { return x.tanggal === hari; }), j = bacaEkor_('Gym_Penjualan', lewat).filter(function (x) { return x.tanggal === hari; });
  // Belum bayar dan tagihan mitra: satu kali baca kolom status
  var jumlahStatus = { belum: 0, mitra: 0 };
  barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'belum' || v === 'mitra'; }).forEach(function (x) { jumlahStatus[x.status] += Number(x.harga); });
  var g = rekapGym_(k, j), res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), bayar = bacaTabel_('Hs_Bayar'), rental = bacaTabel_('Hs_Rental');
  return {
    tanggal: hari, tutup: keadaanTutup_(),
    toko: { terakhir: akhir.tanggal, catatan: buka.length, bonIpos: (function () { var b = bonIpos_(); return { saldo: Number(b.saldo) || 0, tanggal: b.tanggal }; })(), kas: (Number(akhir.sisa) || 0) + buka.reduce(function (a, t) { return a + efekKas_(t); }, 0) },
    gym: { pendapatan: g.total, tamu: g.tamu, paket: g.paket, belum: jumlahStatus.belum, tagihanMitra: jumlahStatus.mitra, member: ringkasMember_(hari) },
    homestay: hsHariIni_(hari, null, res, tambah, bayar, rental)
  };
}

/** Homestay hari ini: kamar terisi, sisa tagihan, uang masuk. izin = lokasi (admin yang memegang satu homestay), kosong = keduanya. */
function hsHariIni_(hari, izin, res, tambah, bayar, rental) {
  res = res || bacaTabel_('Hs_Reservasi'); tambah = tambah || bacaTabel_('Hs_Tambahan'); bayar = bayar || bacaTabel_('Hs_Bayar'); rental = rental || bacaTabel_('Hs_Rental');
  var boleh = function (kamarId) { return !izin || izin.indexOf(lokasiKamarId_(kamarId)) !== -1; };
  var kamar = aturHs_('kamar').filter(function (x) { return x.aktif !== false && (!izin || izin.indexOf(lokasiKamar_(x)) !== -1); }), terisi = {}, sisa = 0, grup = {}, milik = {};
  res.forEach(function (r) {
    if (!boleh(r.kamar)) return;
    milik[r.grup] = true;
    if (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= hari && hari < r.checkout)) terisi[r.kamar] = true;
    if ((r.status === 'menginap' || r.status === 'selesai') && !grup[r.grup]) { grup[r.grup] = true; var s = infoGrup_(r.grup, res, tambah, bayar, rental).sisa; if (s > 0) sisa += s; }
  });
  if (izin) rental.forEach(function (v) { if (izin.indexOf(v.lokasi) !== -1) milik[v.grup] = true; });
  return { terisi: Object.keys(terisi).length, kamar: kamar.length, sisa: sisa,
    uang: bayar.filter(function (b) { return b.tanggal === hari && (!izin || milik[b.grup]); }).reduce(function (a, b) { return a + Number(b.jumlah); }, 0) };
}

function aksiLaporan_(d, sesi) {
  return bacaSekali_(function () {
    var L = laporanLengkap_(d), u = unitLaporan_(sesi); // admin yang memegang satu homestay: rekap homestay (gabungan kedua lokasi) tidak ikut
    L.unit = u; L.semua = adminSemua_(sesi);
    if (L.semua) return L;
    L.bulan = saringBulan_(L.bulan, u); L.hariIni = saringHariIni_(L.hariIni, u);
    L.tahun = L.tahun.map(function (t) { return { bulan: t.bulan, ringkas: saringRingkas_(t.ringkas, u) }; });
    if (u.indexOf('homestay') === -1) L.sumber = [];
    return L;
  });
}
function laporanLengkap_(d) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var arsipSet = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { arsipSet[r.bulan] = true; });
  var kini = bulanIni_(), tahun = bulan.slice(0, 4), daftar = [];
  for (var m = 1; m <= 12; m++) {
    var b = tahun + '-' + ('0' + m).slice(-2);
    if (b > kini) break;
    daftar.push(b === bulan ? null : b);
  }
  var utama = laporanBulan_(bulan, false, arsipSet);
  return {
    bulan: utama, hariIni: bulan === kini ? laporanHariIni_() : null, sumber: aturHs_('sumber'),
    tahun: daftar.map(function (b) { var x = b ? laporanBulan_(b, true, arsipSet) : utama; return { bulan: x.bulan, ringkas: x.ringkas }; })
  };
}

function bulanLalu_() { return geserBulan_(bulanIni_(), -1); }

/** Kartu beranda admin: rekap bulan lalu dan keadaan hari ini. */
function aksiBeranda_(d, sesi) {
  return bacaSekali_(function () {
    var B = berandaIsi_(), u = unitLaporan_(sesi), uKerja = unitSesi_(sesi);
    B.unit = uKerja; B.unitLaporan = u; B.semua = adminSemua_(sesi);
    if (B.semua) return B;
    B.lalu.ringkas = saringRingkas_(B.lalu.ringkas, u); B.hariIni = saringHariIni_(B.hariIni, uKerja);
    // Admin yang memegang satu homestay: kartu Homestay hari ini hanya lokasinya
    if (hsSebagian_(sesi)) B.hariIni.homestay = hsHariIni_(B.hariIni.tanggal, lokasiSesi_(sesi));
    B.pengunjung = B.pengunjung.map(function (p) {
      return { bulan: p.bulan, hsOrang: u.indexOf('homestay') !== -1 ? p.hsOrang : 0, hsTamu: u.indexOf('homestay') !== -1 ? p.hsTamu : 0, hsMalam: u.indexOf('homestay') !== -1 ? p.hsMalam : 0,
        gymTamu: u.indexOf('gym') !== -1 ? p.gymTamu : 0, gymMember: u.indexOf('gym') !== -1 ? p.gymMember : 0 };
    });
    return B;
  });
}
function berandaIsi_() {
  var arsipSet = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { arsipSet[r.bulan] = true; });
  var lalu = laporanBulan_(bulanLalu_(), true, arsipSet);
  // Pengunjung 12 bulan terakhir: tamu homestay (orang, malam) dan pengunjung gym (tamu harian, paket member)
  var kini = bulanIni_(), pengunjung = [];
  for (var i = 11; i >= 0; i--) {
    var b = geserBulan_(kini, -i), x = b === lalu.bulan ? lalu : laporanBulan_(b, true, arsipSet), n = function (o, k) { return Number(o[k]) || 0; };
    pengunjung.push({ bulan: b, hsOrang: n(x.homestay, 'orang') || n(x.homestay, 'tamu'), hsTamu: n(x.homestay, 'tamu'), hsMalam: n(x.homestay, 'malam'),
      gymTamu: n(x.gym, 'tamu'), gymMember: n(x.gym, 'paket') });
  }
  return { lalu: { bulan: lalu.bulan, ringkas: lalu.ringkas, arsip: lalu.arsip }, hariIni: laporanHariIni_(), pengunjung: pengunjung };
}

function escHtml_(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/** Pemicu tanggal 1 pukul 08.00: email rekap bulan lalu dan hasil Cek Keamanan ke pemilik akun Google. */
function laporanBulanan() { return jalankanPemicu_('laporanBulanan', laporanBulananIsi_); }
function laporanBulananIsi_() {
  var arsipSet = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { arsipSet[r.bulan] = true; });
  var bulan = bulanLalu_(), L = laporanBulan_(bulan, false, arsipSet), r = L.ringkas, cek = aksiCekKeamanan_().hasil;
  var baris = function (k, v) { return '<tr><td style="padding:4px 12px 4px 0">' + escHtml_(k) + '</td><td style="padding:4px 0;text-align:right"><b>' + escHtml_(v) + '</b></td></tr>'; };
  var masalah = cek.filter(function (x) { return !x.ok; });
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c1a15">' +
    '<h2 style="margin:0 0 4px">Rekap Tri Putri, ' + escHtml_(bulan) + '</h2>' +
    '<p style="margin:0 0 16px;color:#67625a">Dikirim otomatis setiap tanggal 1. Arsip bulan lalu berjalan otomatis tanggal ' + APP.TANGGAL_ARSIP + '.</p>' +
    '<table>' + baris('Laba bersih gabungan', rp_(r.labaBersih)) + baris('Laba kotor gabungan', rp_(r.laba)) + baris('Biaya operasional', rp_(r.biaya)) +
    baris('Toko: laba iPos + admin - margin barang rumah', rp_(r.labaToko)) + baris('Gym: pendapatan - modal minuman - barang pakai - kas', rp_(r.gymBersih)) + baris('Homestay: uang diterima - breakfast - kas', rp_(r.homestayBersih)) +
    baris('Barang toko untuk rumah', rp_(r.rumah)) + baris('Margin barang rumah (dipotong dari laba toko, ' + r.persenLaba + '%)', rp_(r.marginRumah)) + '</table>' +
    '<h3 style="margin:20px 0 6px">Cek Keamanan</h3>' +
    (masalah.length ? '<ul>' + masalah.map(function (x) { return '<li><b>' + escHtml_(x.judul) + '</b>: ' + escHtml_(x.pesan) + '</li>'; }).join('') + '</ul>'
      : '<p>Semua pemeriksaan aman.</p>') +
    '<p style="color:#67625a;font-size:13px">Rincian lengkap ada di menu Laporan Gabungan.</p></div>';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: 'Rekap Tri Putri ' + bulan + (masalah.length ? ' (' + masalah.length + ' hal perlu dicek)' : ''), htmlBody: html });
  denganKunci_(function () { catat_(SISTEM, 'EMAIL_LAPORAN', bulan + (masalah.length ? ', ' + masalah.length + ' hal perlu dicek' : '')); });
  return { bulan: bulan, masalah: masalah.length };
}
