/* LAPORAN GABUNGAN: ringkasan bulanan dan tahunan ketiga unit (admin dan superadmin). */
(function () {
  'use strict';
  var h = A.h, ADMIN = ['superadmin', 'admin'];
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var blnPendek = function (b) { return BLN[Number(b.slice(5, 7)) - 1]; };

  /** Rupiah ringkas untuk sumbu dan label grafik: Rp15 rb, Rp1,2 jt, Rp1,5 M. */
  A.rpRingkas = function (n) {
    var a = Math.abs(n), t = function (x, s) { return (n < 0 ? '−' : '') + 'Rp' + (Math.round(x * 10) / 10).toString().replace('.', ',') + ' ' + s; };
    return a >= 1e9 ? t(a / 1e9, 'M') : a >= 1e6 ? t(a / 1e6, 'jt') : a >= 1e3 ? t(a / 1e3, 'rb') : A.rp(n);
  };

  /** Grafik batang satu seri (satu unit). Tinggi diatur lewat CSSOM, tanpa atribut style. opsi.angka: untuk jumlah (orang), bukan rupiah. */
  function grafik(judul, unit, data, aktif, pilih, opsi) {
    var penuh = opsi && opsi.angka ? function (n) { return n.toLocaleString('id-ID') + ' ' + opsi.angka; } : A.rp;
    var ringkas = opsi && opsi.angka ? function (n) { return (Math.round(n * 10) / 10).toLocaleString('id-ID'); } : A.rpRingkas;
    // Skala dibulatkan ke angka rapi (1, 2, 2,5, 5 x 10^n) supaya garis bantu mudah dibaca
    var tertinggi = Math.max.apply(null, data.map(function (x) { return x.nilai; }).concat([opsi && opsi.angka ? 2 : 1])); // jumlah orang: skala minimal 2
    var p10 = Math.pow(10, Math.floor(Math.log10(tertinggi))), maks = (opsi && opsi.angka ? [1, 2, 4, 6, 8, 10] : [1, 2, 2.5, 5, 10]).map(function (f) { return f * p10; }).filter(function (v) { return v >= tertinggi; })[0];
    var total = data.reduce(function (a, x) { return a + x.nilai; }, 0), puncak = data.reduce(function (a, x) { return x.nilai > a.nilai ? x : a; }, data[0]);
    var batang = h('div.batang-wadah', data.map(function (x) {
      var b = h('span.batang'), kolom = h('button.kolom-batang' + (x.bulan === aktif ? '.aktif' : '') + (x.nilai > 0 ? '' : '.nol'), { type: 'button', 'aria-label': judul + ' ' + A.namaBulan(x.bulan) + ': ' + penuh(x.nilai),
        onclick: function () { if (pilih) pilih(x.bulan); } },
        b, h('span.tip', A.namaBulan(x.bulan), h('b', penuh(x.nilai))), h('span.bln', blnPendek(x.bulan)));
      if (x === puncak && x.nilai > 0) b.append(h('span.label-puncak', ringkas(x.nilai)));
      b.style.height = Math.max(0, x.nilai) / maks * 100 + '%';
      if (x.nilai > 0) b.style.minHeight = '3px';
      return kolom;
    }));
    return h('figure.grafik.' + unit, h('figcaption', h('span', judul), h('b', penuh(total))),
      h('div.plot', h('span.garis-bantu.atas', h('span.label-sumbu', ringkas(maks))), h('span.garis-bantu.tengah', h('span.label-sumbu', ringkas(maks / 2))),
        h('span.garis-bantu.dasar', h('span.label-sumbu', opsi && opsi.angka ? '0' : 'Rp0')), batang));
  }
  A.grafikBatang = grafik;

  function baris(k, v, kelas) { return h('div.baris-hasil' + (kelas ? '.' + kelas : ''), h('span', k), h('b', v)); }
  // Admin yang memegang sebagian usaha: laporan hanya berisi usaha itu (server sudah menyaringnya; ini menyembunyikan tempatnya)
  var adaU = function (L, u) { return (L.unit || ['toko', 'gym', 'homestay']).indexOf(u) !== -1; };
  var semuaU = function (L) { return L.semua !== false; };
  var NAMA_U = { toko: 'toko', gym: 'gym', homestay: 'homestay' };
  var namaGabung = function (L) { return semuaU(L) ? 'gabungan' : ['toko', 'gym', 'homestay'].filter(function (u) { return adaU(L, u); }).map(function (u) { return NAMA_U[u]; }).join(' + '); };
  // Kolom tabel tahunan sesuai usaha yang dipegang
  var kolomTahun = function (L) {
    return [adaU(L, 'toko') && ['labaToko', 'Laba toko'], adaU(L, 'gym') && ['gymBersih', 'Gym bersih'], adaU(L, 'homestay') && ['homestayBersih', 'Homestay bersih'],
      ['laba', 'Laba kotor'], ['biaya', 'Biaya'], ['labaBersih', 'Laba bersih']].filter(Boolean);
  };

  function unduhCsv(L) {
    var r = L.bulan.ringkas, t = L.bulan.toko, g = L.bulan.gym, hs = L.bulan.homestay;
    var sel = function (v) { var s = String(v === undefined ? '' : v); return /[",;\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
    var b = [['Laporan gabungan Tri Putri', A.namaBulan(L.bulan.bulan)], [],
      ['Bagian', 'Angka', 'Rupiah'],
      ['Toko', 'Penjualan iPos', r.omzetToko], ['Toko', 'Laba iPos', t.laba || 0], ['Toko', 'Biaya admin transfer', t.admin || 0], ['Toko', 'Bayar supplier', t.supplier || 0],
      ['Toko', 'Bon baru', t.bon || 0], ['Toko', 'Rumah (diambil bos)', r.rumah], ['Toko', 'Margin barang rumah (dipotong dari laba)', r.marginRumah || 0], ['Toko', 'Breakfast (biaya homestay)', r.breakfast], ['Toko', 'Total kurang kas', t.kurang || 0], ['Toko', 'Total lebih kas', t.lebih || 0],
      ['Gym', 'Pendapatan', r.gym], ['Gym', 'Paket tunai', g.pendapatanTunai || 0], ['Gym', 'Paket transfer/QRIS', g.pendapatanTf || 0], ['Gym', 'Minuman', (g.minumanTunai || 0) + (g.minumanTf || 0)], ['Gym', 'Belum bayar', g.belum || 0],
      ['Homestay', 'Uang diterima', r.homestay], ['Homestay', 'Layanan tambahan', hs.layanan || 0], ['Homestay', 'Okupansi (%)', hs.okupansi || 0], ['Homestay', 'Malam terjual', hs.malam || 0],
      ['Biaya', 'Toko', r.biayaToko], ['Biaya', 'Gym', r.biayaGym], ['Biaya', 'Homestay', r.biayaHomestay], ['Biaya', 'Umum (bersama)', r.biayaUmum],
      ['Gabungan', 'Laba kotor', r.laba], ['Gabungan', 'Biaya operasional', r.biaya], ['Gabungan', 'Laba bersih', r.labaBersih], [],
      ['Gym', 'Modal minuman terjual', r.modalMinuman], ['Gym', 'Laba minuman', r.labaMinuman], ['Gym', 'Barang pakai dari toko', r.untukGym], ['Gym', 'Pengeluaran kas', r.kasGym],
      ['Gym', 'Bagian mitra (paket bersama)', r.bagianMitra || 0], ['Gym', 'Dibayar mitra (tamu mitra)', r.dariMitra || 0], ['Gym', 'Tagihan mitra belum dibayar', r.tagihanMitra || 0],
      ['Gym', 'Minuman dari toko untuk stok (tidak dipotong)', r.stokGymToko], ['Gym', 'Minuman dibeli dengan kas gym (tidak dipotong)', r.stokGymKas], ['Homestay', 'Pengeluaran kas', r.kasHomestay],
      ['Homestay', 'Uang diterima lokasi toko', r.homestayToko], ['Homestay', 'Uang diterima lokasi gym', r.homestayGym],
      ['Bulan'].concat(kolomTahun(L).map(function (k) { return k[1]; }))].concat(L.tahun.map(function (x) {
        return [A.namaBulan(x.bulan)].concat(kolomTahun(L).map(function (k) { return x.ringkas[k[0]]; }));
      }));
    // Baris usaha yang tidak dipegang tidak ikut diunduh
    var BAGIAN = { Toko: 'toko', Gym: 'gym', Homestay: 'homestay' };
    b = b.filter(function (x) {
      if (BAGIAN[x[0]] && x.length === 3) return adaU(L, BAGIAN[x[0]]);
      if (x[0] === 'Biaya' && x.length === 3) return x[1] === 'Umum (bersama)' ? semuaU(L) : adaU(L, BAGIAN[x[1]]);
      return true;
    }).map(function (x) { return x[0] === 'Gabungan' && !semuaU(L) ? ['Total ' + namaGabung(L)].concat(x.slice(1)) : x; });
    var isi = '\ufeff' + b.map(function (r) { return r.map(sel).join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' })), a = h('a', { href: url, download: 'Laporan-Tri-Putri-' + L.bulan.bulan + '.csv' });
    document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // Saat dicetak, "Rincian lain" dibuka supaya semua angka ikut tercetak
  var rincianDibuka = [];
  window.addEventListener('beforeprint', function () { rincianDibuka = Array.prototype.filter.call(document.querySelectorAll('details.rincian-lain:not([open]), details.rumus:not([open])'), function (d) { d.open = true; return true; }); });
  window.addEventListener('afterprint', function () { rincianDibuka.forEach(function (d) { d.open = false; }); rincianDibuka = []; });

  A.halaman.laporan = { nama: 'Laporan Gabungan', label: 'Laporan gabungan', grup: 'Laporan', urut: 40, role: ADMIN, isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', 'aria-label': 'Bulan laporan', onchange: function () { muat(bulan.value); } }), data = null;
    var urutan = 0;
    function muat(b) {
      var giliran = ++urutan; data = null;
      A.ganti(wadah, A.tandaMuat('Memuat ' + (b ? A.namaBulan(b) : 'bulan ini') + '…'), A.memuat());
      A.api('laporan', b ? { bulan: b } : {}).then(function (L) {
        if (giliran !== urutan) return; // bulan sudah diganti lagi
        data = L; bulan.value = L.bulan.bulan;
        var r = L.bulan.ringkas, t = L.bulan.toko, g = L.bulan.gym, hs = L.bulan.homestay, H = L.hariIni;
        var lain = function () { var isi = Array.prototype.slice.call(arguments).filter(Boolean); return h('details.rincian-lain', h('summary', 'Rincian lain'), isi); };
        var ubin = function (kelas, judul, nilai, ket, tab) {
          return h('button.ubin-laporan.' + kelas, { type: 'button', onclick: function () { var b = wadah.querySelectorAll('.tab-bar button')[tab]; if (b) b.click(); } },
            h('span', judul), h('b' + (nilai < 0 ? '.rugi' : ''), A.rp(nilai)), h('small', ket));
        };
        var ringkasan = h('div.laporan-ringkas',
          h('section.pahlawan', h('p', 'Laba bersih ' + namaGabung(L) + ' · ' + A.namaBulan(L.bulan.bulan)), h('p.besar' + (r.labaBersih < 0 ? '.rugi' : ''), A.rp(r.labaBersih)),
            h('p.redup', 'Laba kotor ' + A.rp(r.laba) + ' − biaya operasional ' + A.rp(r.biaya) + ' · uang masuk ' + (semuaU(L) ? 'ketiga unit ' : '') + A.rp(r.uangMasuk) + (L.bulan.arsip ? ' · dibuka dari arsip' : '')),
            h('details.rumus', h('summary', 'Cara menghitung'), h('p.redup.kecil', 'Laba kotor: toko = laba iPos + biaya admin − margin barang rumah; gym = pendapatan; homestay = uang diterima dikurangi breakfast dari toko. Biaya operasional dari menu Biaya Operasional.' +
              (r.biaya ? '' : ' Bulan ini belum ada biaya yang dicatat.')))),
          h('div.ubin-grid',
            adaU(L, 'toko') && ubin('toko', 'Laba toko', r.labaToko, 'omzet ' + A.rp(r.omzetToko), 1),
            adaU(L, 'gym') && ubin('gym', 'Gym bersih', r.gymBersih, 'pendapatan ' + A.rp(r.gym), 1),
            adaU(L, 'homestay') && ubin('homestay', 'Homestay bersih', r.homestayBersih, 'diterima ' + A.rp(r.homestay), 1),
            ubin('biaya', 'Biaya operasional', -r.biaya, [adaU(L, 'toko') && 'toko ' + A.rp(r.biayaToko), adaU(L, 'gym') && 'gym ' + A.rp(r.biayaGym),
              adaU(L, 'homestay') && 'homestay ' + A.rp(r.biayaHomestay), semuaU(L) && 'umum ' + A.rp(r.biayaUmum)].filter(Boolean).join(' · '), 1)));
        var perUnit = h('div',
          h('div.unit.tiga',
            adaU(L, 'toko') && h('section.kartu.toko', h('h2', 'Toko Tri Putri'), h('p.angka-unit', A.rp(r.labaToko)), h('p.redup', 'laba iPos + biaya admin − margin barang rumah'),
              baris('Penjualan iPos', A.rp(r.omzetToko)), baris('Laba iPos', A.rp(t.laba || 0)), baris('Biaya admin transfer', A.rp(t.admin || 0)),
              (r.marginRumah || 0) > 0 && baris('Margin barang rumah (' + String(r.persenLaba || 0).replace('.', ',') + '% dari ' + A.rp(r.rumah) + ')', '−' + A.rp(r.marginRumah), 'minus'),
              baris('Kurang kas', A.rp(t.kurang || 0), t.kurang ? 'minus' : ''),
              lain(baris('Bayar supplier', A.rp(t.supplier || 0)), baris('Bon baru', A.rp(t.bon || 0)), baris('Hari tutup kasir', String(t.hari || 0)), baris('Lebih kas', A.rp(t.lebih || 0)))),
            adaU(L, 'gym') && h('section.kartu.gym', h('h2', 'The Central Gym'), h('p.angka-unit', A.rp(r.gymBersih)), h('p.redup', 'pendapatan − modal minuman − barang pakai − kas' + (r.bagianMitra ? ' − bagian mitra' : '')),
              baris('Pendapatan (paket + minuman)', A.rp(r.gym)), baris('Modal minuman terjual', '−' + A.rp(r.modalMinuman || 0)),
              (r.bagianMitra || 0) > 0 && baris('Bagian mitra (paket bersama)', '−' + A.rp(r.bagianMitra)),
              (r.tagihanMitra || 0) > 0 && baris('Tagihan mitra (belum dibayar mitra)', A.rp(r.tagihanMitra)),
              baris('Barang pakai dari toko', '−' + A.rp(r.untukGym || 0)), baris('Pengeluaran kas', '−' + A.rp(r.kasGym || 0)),
              baris('Belum bayar', A.rp(g.belum || 0), g.belum ? 'minus' : ''),
              lain((r.omzetMinuman || 0) > 0 && baris('Laba minuman', A.rp(r.labaMinuman || 0)),
                baris('Paket tunai', A.rp(g.pendapatanTunai || 0)), baris('Paket transfer/QRIS', A.rp(g.pendapatanTf || 0)),
                baris('Minuman', A.rp((g.minumanTunai || 0) + (g.minumanTf || 0))), baris('Tamu harian', String(g.tamu || 0)), baris('Paket member', String(g.paket || 0)))),
            adaU(L, 'homestay') && h('section.kartu.homestay', h('h2', 'Tri Putri Homestay'), h('p.angka-unit', A.rp(r.homestayBersih)), h('p.redup', 'uang diterima − breakfast − pengeluaran kas'),
              baris('Uang diterima', A.rp(r.homestay)), baris('Breakfast dari toko', '−' + A.rp(r.breakfast)), baris('Pengeluaran kas', '−' + A.rp(r.kasHomestay || 0)),
              baris('Okupansi', (hs.okupansi || 0) + '%'),
              lain(baris('· lokasi toko', A.rp(r.homestayToko || 0)), baris('· lokasi gym', A.rp(r.homestayGym || 0)),
                (L.bulan.homestay.rental || 0) > 0 && baris('· rental motor (' + L.bulan.homestay.rentalJumlah + ' kali)', A.rp(L.bulan.homestay.rental)),
                baris('Layanan tambahan', A.rp(hs.layanan || 0)), baris('Malam terjual', String(hs.malam || 0)), baris('Tamu check-in', String(hs.tamu || 0))))),
          semuaU(L) && h('section.kartu.antar', h('h2', 'Antar unit'),
            baris('Breakfast: barang toko untuk homestay', A.rp(r.breakfast)), baris('Rumah: barang toko yang diambil bos', A.rp(r.rumah)),
            baris('Biaya toko', A.rp(r.biayaToko)), baris('Biaya gym', A.rp(r.biayaGym)), baris('Biaya homestay', A.rp(r.biayaHomestay)), baris('Biaya umum (bersama)', A.rp(r.biayaUmum)),
            h('p.redup', 'Breakfast dihitung sebagai biaya homestay. Barang untuk rumah dicatat sebagai pengambilan bos, bukan biaya usaha; laba yang ikut terhitung di iPos dipotong dari laba toko memakai persentase laba rata-rata iPos bulan itu.')));
        var hariIni = H && h('div.unit.hari-ini',
          adaU(L, 'toko') && h('section.kartu.toko', h('h2', 'Toko Tri Putri'), baris('Uang kasir di luar iPos', A.rp(H.toko.kas)), baris('Catatan belum ditutup', String(H.toko.catatan)),
            baris('Tutup kasir terakhir', H.toko.terakhir ? A.tglPanjang(H.toko.terakhir) : 'belum ada')),
          adaU(L, 'gym') && h('section.kartu.gym', h('h2', 'The Central Gym'), baris('Pendapatan hari ini', A.rp(H.gym.pendapatan)), baris('Tamu harian · paket', H.gym.tamu + ' · ' + H.gym.paket),
            baris('Belum bayar (semua)', A.rp(H.gym.belum), H.gym.belum ? 'minus' : '')),
          adaU(L, 'homestay') && h('section.kartu.homestay', h('h2', 'Tri Putri Homestay'), baris('Kamar terisi', H.homestay.terisi + ' / ' + H.homestay.kamar), baris('Uang diterima hari ini', A.rp(H.homestay.uang)),
            baris('Sisa tagihan tamu', A.rp(H.homestay.sisa), H.homestay.sisa ? 'minus' : '')));
        var tahun = h('div',
          h('p.redup', 'Ketuk batang untuk membuka bulan itu.'),
          h('div.grafik-grid',
            adaU(L, 'toko') && grafik('Laba toko', 'toko', L.tahun.map(function (x) { return { bulan: x.bulan, nilai: x.ringkas.labaToko }; }), L.bulan.bulan, muat),
            adaU(L, 'gym') && grafik('Gym bersih', 'gym', L.tahun.map(function (x) { return { bulan: x.bulan, nilai: x.ringkas.gymBersih !== undefined ? x.ringkas.gymBersih : x.ringkas.gym }; }), L.bulan.bulan, muat),
            adaU(L, 'homestay') && grafik('Homestay bersih', 'homestay', L.tahun.map(function (x) { return { bulan: x.bulan, nilai: x.ringkas.homestayBersih }; }), L.bulan.bulan, muat)),
          h('div.gulir.kartu-tabel', h('table.tabel-tahun', h('thead', h('tr', ['Bulan'].concat(kolomTahun(L).map(function (k) { return k[1]; })).map(function (x) { return h('th', x); }))),
            h('tbody', L.tahun.map(function (x) {
              return h('tr' + (x.bulan === L.bulan.bulan ? '.aktif' : ''), h('td', A.namaBulan(x.bulan)), kolomTahun(L).map(function (k) {
                return h('td.angka', k[0] === 'labaBersih' ? h('b', A.rp(x.ringkas[k[0]])) : A.rp(x.ringkas[k[0]]));
              }));
            }), h('tr.total', h('td', 'Total'), kolomTahun(L).map(function (k) {
              return h('td.angka', h('b', A.rp(L.tahun.reduce(function (a, x) { return a + x.ringkas[k[0]]; }, 0))));
            }))))));
        A.ganti(wadah, A.tab('laporan', [['Ringkasan', ringkasan], ['Per unit', perUnit], hariIni && ['Hari ini', hariIni], ['Tahun ' + L.bulan.bulan.slice(0, 4), tahun]]));
      }, function (e) { if (giliran === urutan) A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return h('div.laporan', h('div.alat-laporan', A.kolom('Bulan', bulan), h('div.alat-tombol',
      h('button', { type: 'button', onclick: function () { if (data) unduhCsv(data); } }, 'Unduh CSV (Excel)'),
      h('button', { type: 'button', onclick: function () { window.print(); } }, 'Cetak / simpan PDF'))), wadah);
  } };
})();
