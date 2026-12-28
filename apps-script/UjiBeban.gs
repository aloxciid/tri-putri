/**
 * UJI BEBAN. Jalankan ujiBeban dari editor Apps Script.
 * Membuat file TERPISAH berisi data palsu (bawaan 45.000 baris sebulan), mengukur lama setiap aksi,
 * lalu membuang file itu ke sampah. Database asli, log, dan sesi tidak disentuh.
 * Hasilnya muncul di Execution log.
 */
var _ujiLogAkhir = '';

function ujiBeban() { return ujiBebanJumlah_(45000); }

function ujiBebanJumlah_(jumlah) {
  if (_dbUji) throw new Error('Uji beban sedang berjalan.');
  var hasil = [], hari = hariIni_(), bulan = hari.slice(0, 7), file = null;
  var ukur = function (nama, fn) {
    var t = Date.now(), ket = '';
    try { var r = fn(); ket = r && r.ket ? r.ket : ''; } catch (e) { ket = 'GAGAL: ' + e.message; }
    hasil.push({ aksi: nama, detik: (Date.now() - t) / 1000, ket: ket });
  };
  var sesi = { u: 'UJI', r: 'superadmin', n: 'Uji beban', k: 'ujibeban', _k: 'uji' };
  try {
    var ss = SpreadsheetApp.create('UJI BEBAN Tri Putri (boleh dihapus)');
    file = DriveApp.getFileById(ss.getId());
    file.moveTo(folderUtama_());
    _ssCache[ss.getId()] = ss;
    _dbUji = ss.getId(); _aturCache = null; _ujiLogAkhir = '';
    Object.keys(SKEMA).forEach(function (n) { siapkanSheet_(ss, n); });

    // ---------- Isi data palsu: 55% toko, 30% kunjungan gym, 10% minuman, sisanya log ----------
    var nToko = Math.round(jumlah * 0.55), nGym = Math.round(jumlah * 0.3), nJual = Math.round(jumlah * 0.1), nLog = jumlah - nToko - nGym - nJual;
    var tglKe = function (i, n) { return geserHari_(bulan + '-01', Math.min(27, Math.floor(i / n * 28))); };
    var isi = function (nama, n, buat) {
      for (var a = 0; a < n; a += 5000) {
        var blok = [];
        for (var i = a; i < Math.min(n, a + 5000); i++) blok.push(buat(i));
        tambahBaris_(nama, blok, ss);
      }
    };
    var jenis = ['transfer', 'tarik', 'rumah', 'breakfast', 'nontunai', 'bon', 'galon', 'supplier'];
    ukur('Isi ' + nToko + ' baris toko', function () {
      isi('Toko_Transaksi', nToko, function (i) {
        var buka = i >= nToko - 60, tgl = buka ? hari : tglKe(i, nToko);
        return { id: 'T' + i.toString(36) + 'u', tanggal: tgl, jenis: jenis[i % jenis.length], nama: 'Uji ' + (i % 50), bank: 'BRI', nominal: String(10000 + (i % 90) * 1000),
          admin: '5000', metode: 'tunai', tutupId: buka ? '' : 'K' + tgl.replace(/-/g, ''), oleh: 'UJI', olehNama: 'Uji', dibuat: tgl + 'T10:00:00' };
      });
      tambahBaris_('Toko_Tutup', [{ id: 'K' + geserHari_(hari, -1).replace(/-/g, ''), tanggal: geserHari_(hari, -1), sisa: '1000000', seharusnya: '0', rincian: '{}', sebelum: '{}' }], ss);
      setAtur_('toko.terakhir', { tanggal: geserHari_(hari, -1), sisa: 1000000, id: 'K' + geserHari_(hari, -1).replace(/-/g, '') });
    });
    ukur('Isi ' + nGym + ' kunjungan + ' + nJual + ' minuman gym', function () {
      isi('Gym_Kunjungan', nGym, function (i) {
        var tgl = i >= nGym - 80 ? hari : tglKe(i, nGym);
        return { id: 'K' + i.toString(36) + 'u', tanggal: tgl, nama: 'Tamu', kategori: 'local', paket: '1x', paketNama: '1 Time Pass', harga: '15000',
          metode: 'tunai', status: i % 997 === 0 ? 'belum' : 'lunas', mulai: tgl, sampai: tgl, memberId: i % 40 === 0 ? 'M' + (i % 200) + 'uji' : '', oleh: 'UJI', olehNama: 'Uji', dibuat: tgl + 'T10:00:00' };
      });
      isi('Gym_Penjualan', nJual, function (i) {
        var tgl = i >= nJual - 30 ? hari : tglKe(i, nJual);
        return { id: 'J' + i.toString(36) + 'u', nota: 'N' + Math.floor(i / 2).toString(36) + 'u', tanggal: tgl, item: 'aqua', nama: 'Aqua', jumlah: '1', harga: '5000', total: '5000', metode: 'tunai', oleh: 'UJI', olehNama: 'Uji', dibuat: tgl + 'T10:00:00' };
      });
      setAtur_('gym.barang', [{ id: 'aqua', nama: 'Aqua', harga: 5000, stok: 100000 }]);
    });
    ukur('Isi ' + nLog + ' baris log', function () {
      isi('Log', nLog, function (i) { return { id: 'L' + i.toString(36) + 'u', waktu: hari + 'T10:00:00', userId: 'UJI', username: 'uji', aksi: 'UJI', rincian: 'data uji' }; });
    });
    SpreadsheetApp.flush();

    // ---------- Ukur aksi yang dipakai staff sehari-hari ----------
    ukur('Buka Catatan Toko', function () { return { ket: aksiTokoHariIni_({}, sesi).transaksi.length + ' catatan terbuka' }; });
    var idBaru;
    ukur('Simpan transfer baru', function () { idBaru = aksiTokoSimpan_({ jenis: 'transfer', nominal: 500000, bank: 'BRI', admin: 5000 }, sesi).id; });
    ukur('Ubah catatan toko', function () { aksiTokoSimpan_({ id: idBaru, jenis: 'transfer', nominal: 600000, bank: 'BRI', admin: 5000 }, sesi); });
    ukur('Hapus catatan toko', function () { aksiTokoHapus_({ id: idBaru }, sesi); });
    ukur('Tutup kasir', function () {
      var rows = transaksiTerbuka_(), s = hitungTutup_(rows, 1000000, 2000000).seharusnya;
      aksiTokoTutup_({ tanggal: hari, penjualan: 2000000, laba: 200000, fisik: s, setor: 0, seharusnya: s }, sesi);
      return { ket: rows.length + ' catatan ditutup' };
    });
    ukur('Buka Kasir Gym', function () { var g = aksiGymHariIni_({}, sesi); return { ket: g.kunjungan.length + ' tamu hari ini, ' + g.belum.length + ' belum bayar' }; });
    var idGym;
    ukur('Simpan tamu harian', function () { idGym = aksiGymSimpan_({ kategori: 'local', paket: '1x', metode: 'tunai' }, sesi).id; });
    ukur('Ubah tamu harian', function () { aksiGymSimpan_({ id: idGym, kategori: 'foreigner', paket: '1x', metode: 'tunai' }, sesi); });
    ukur('Jual minuman', function () { aksiGymJual_({ isi: [{ id: 'aqua', jumlah: 2 }], metode: 'tunai' }, sesi); });
    ukur('Buka Member', function () { return { ket: aksiGymMember_({}, sesi).member.length + ' member' }; });
    ukur('Laporan gabungan bulan ini', function () { aksiLaporan_({ bulan: bulan }, sesi); });
    ukur('Riwayat gym sebulan (admin)', function () { aksiGymRiwayat_({ bulan: bulan }, sesi); });
    ukur('Baca seluruh tabel toko (pembanding)', function () { return { ket: bacaTabel_('Toko_Transaksi').length + ' baris' }; });
  } finally {
    _dbUji = null; _aturCache = null; _ujiLogAkhir = '';
    if (file) { try { file.setTrashed(true); } catch (e) { console.error(e); } }
  }
  var teks = hasil.map(function (h) { return ('     ' + h.detik.toFixed(2)).slice(-7) + ' dtk  ' + h.aksi + (h.ket ? '  (' + h.ket + ')' : ''); }).join('\n');
  console.log('HASIL UJI BEBAN (' + jumlah + ' baris)\n' + teks + '\nFile uji sudah dibuang ke sampah Drive.');
  return hasil;
}
