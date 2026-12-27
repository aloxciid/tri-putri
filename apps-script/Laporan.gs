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
  var gymBersih = n(gym, 'total') - n(gym, 'minumanModal') - untukGym - n(kas, 'gym'), hsBersih = n(hs, 'uang') - breakfast - n(kas, 'homestay');
  var laba = labaToko + gymBersih + hsBersih;
  return {
    bulan: bulan, arsip: arsip, toko: toko, gym: gym, homestay: hs, biaya: biaya, kas: kas,
    ringkas: {
      omzetToko: n(toko, 'penjualan'), labaToko: labaToko, gym: n(gym, 'total'), homestay: n(hs, 'uang'), breakfast: breakfast,
      untukGym: untukGym, kasGym: n(kas, 'gym'), kasHomestay: n(kas, 'homestay'), gymBersih: gymBersih,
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

/** Keadaan hari ini di ketiga unit. */
function laporanHariIni_() {
  var hari = hariIni_(), akhir = terakhirToko_(), buka = transaksiTerbuka_();
  var lewat = function (x) { return x.tanggal < hari; };
  var k = bacaEkor_('Gym_Kunjungan', lewat).filter(function (x) { return x.tanggal === hari; }), j = bacaEkor_('Gym_Penjualan', lewat).filter(function (x) { return x.tanggal === hari; });
  var g = rekapGym_(k, j), res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), bayar = bacaTabel_('Hs_Bayar'), rental = bacaTabel_('Hs_Rental');
  var kamar = aturHs_('kamar').filter(function (x) { return x.aktif !== false; }), terisi = {}, sisa = 0, grup = {};
  res.forEach(function (r) {
    if (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= hari && hari < r.checkout)) terisi[r.kamar] = true;
    if ((r.status === 'menginap' || r.status === 'selesai') && !grup[r.grup]) { grup[r.grup] = true; var s = infoGrup_(r.grup, res, tambah, bayar, rental).sisa; if (s > 0) sisa += s; }
  });
  return {
    tanggal: hari, tutup: keadaanTutup_(),
    toko: { terakhir: akhir.tanggal, catatan: buka.length, kas: (Number(akhir.sisa) || 0) + buka.reduce(function (a, t) { return a + efekKas_(t); }, 0) },
    gym: { pendapatan: g.total, tamu: g.tamu, paket: g.paket, belum: barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'belum'; }).reduce(function (a, x) { return a + Number(x.harga); }, 0) },
    homestay: { terisi: Object.keys(terisi).length, kamar: kamar.length, sisa: sisa,
      uang: bayar.filter(function (b) { return b.tanggal === hari; }).reduce(function (a, b) { return a + Number(b.jumlah); }, 0) }
  };
}

function aksiLaporan_(d) { return bacaSekali_(function () { return laporanLengkap_(d); }); }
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
function aksiBeranda_() { return bacaSekali_(berandaIsi_); }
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
function laporanBulanan() {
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
