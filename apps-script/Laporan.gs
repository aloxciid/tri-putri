/**
 * LAPORAN GABUNGAN (admin dan superadmin)
 * Menggabungkan rekap toko, gym, dan homestay per bulan dan per tahun.
 *
 * "Laba kotor" di sini perkiraan: toko = laba iPos + biaya admin transfer; gym = pendapatan;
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
  var labaToko = n(toko, 'laba') + n(toko, 'admin'), breakfast = n(toko, 'breakfast');
  return {
    bulan: bulan, arsip: arsip, toko: toko, gym: gym, homestay: hs,
    ringkas: {
      omzetToko: n(toko, 'penjualan'), labaToko: labaToko, gym: n(gym, 'total'), homestay: n(hs, 'uang'), breakfast: breakfast,
      homestayBersih: n(hs, 'uang') - breakfast, rumah: n(toko, 'rumah'),
      laba: labaToko + n(gym, 'total') + n(hs, 'uang') - breakfast,
      uangMasuk: n(toko, 'penjualan') + n(toko, 'admin') + n(gym, 'total') + n(hs, 'uang')
    }
  };
}

/** Keadaan hari ini di ketiga unit. */
function laporanHariIni_() {
  var hari = hariIni_(), akhir = terakhirToko_(), buka = transaksiTerbuka_();
  var lewat = function (x) { return x.tanggal < hari; };
  var k = bacaEkor_('Gym_Kunjungan', lewat).filter(function (x) { return x.tanggal === hari; }), j = bacaEkor_('Gym_Penjualan', lewat).filter(function (x) { return x.tanggal === hari; });
  var g = rekapGym_(k, j), res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), bayar = bacaTabel_('Hs_Bayar');
  var kamar = aturHs_('kamar').filter(function (x) { return x.aktif !== false; }), terisi = {}, sisa = 0, grup = {};
  res.forEach(function (r) {
    if (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= hari && hari < r.checkout)) terisi[r.kamar] = true;
    if ((r.status === 'menginap' || r.status === 'selesai') && !grup[r.grup]) { grup[r.grup] = true; var s = infoGrup_(r.grup, res, tambah, bayar).sisa; if (s > 0) sisa += s; }
  });
  return {
    tanggal: hari,
    toko: { terakhir: akhir.tanggal, catatan: buka.length, kas: (Number(akhir.sisa) || 0) + buka.reduce(function (a, t) { return a + efekKas_(t); }, 0) },
    gym: { pendapatan: g.total, tamu: g.tamu, paket: g.paket, belum: barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'belum'; }).reduce(function (a, x) { return a + Number(x.harga); }, 0) },
    homestay: { terisi: Object.keys(terisi).length, kamar: kamar.length, sisa: sisa,
      uang: bayar.filter(function (b) { return b.tanggal === hari; }).reduce(function (a, b) { return a + Number(b.jumlah); }, 0) }
  };
}

function aksiLaporan_(d) {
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
