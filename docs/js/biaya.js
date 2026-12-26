/* BIAYA OPERASIONAL: gaji, listrik, sewa, dll. per unit (admin dan superadmin). */
(function () {
  'use strict';
  var h = A.h, ADMIN = ['superadmin', 'admin'];
  var segarkan = function () { A.buka(A.kini); };

  function formBiaya(d, b) {
    b = b || {};
    var tanggal = h('input', { type: 'date', required: true, max: d.hariIni, value: b.tanggal || d.hariIni });
    var unit = A.pilihTombol('unit-biaya', Object.keys(d.unit).map(function (k) { return [k, d.unit[k]]; }), b.unit || 'umum');
    var kategori = A.pilihan({ required: true }, [['', 'Pilih kategori']].concat(d.kategori.map(function (k) { return [k, k]; })), b.kategori || '');
    var ket = h('input', { maxlength: 120, value: b.keterangan || '', placeholder: 'Misalnya: gaji Desember 3 staff, token listrik gym' });
    var jumlah = A.uang({ required: true }, b.jumlah), metode = A.pilihTombol('metode-biaya', [['tf', 'Transfer'], ['tunai', 'Tunai']], b.metode || 'tf');
    var foto = A.isianFoto('Foto bukti (boleh kosong)', 'nota', b.foto);
    var dlg = A.dialog(b.id ? 'Ubah biaya' : 'Catat biaya', A.form([A.kolom('Tanggal', tanggal), A.kolom('Untuk unit', unit), A.kolom('Kategori', kategori),
      A.kolom('Keterangan', ket), A.kolom('Jumlah', jumlah), A.kolom('Dibayar dengan', metode), foto,
      h('p.redup', 'Kalau dibayar dari uang kasir toko, catat juga di Catatan Toko sebagai Pengeluaran lain supaya kasir cocok. Laporan laba hanya mengambil dari menu ini.')], 'Simpan', function () {
      return foto.ambil().then(function (f) {
        return A.api('biayaSimpan', { id: b.id, tanggal: tanggal.value, unit: unit.nilai(), kategori: kategori.value, keterangan: ket.value, jumlah: jumlah.nilai(), metode: metode.nilai(), foto: f || undefined });
      }).then(function () { dlg.close(); A.pesan('Biaya disimpan.'); segarkan(); });
    }));
    dlg.classList.add('lebar');
  }

  A.halaman.biaya = { nama: 'Biaya Operasional', label: 'Biaya operasional', grup: 'Laporan', urut: 41, role: ADMIN, isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', 'aria-label': 'Bulan', onchange: function () { muat(bulan.value); } });
    function muat(bl) {
      A.ganti(wadah, A.memuat(2));
      A.api('biaya', bl ? { bulan: bl } : {}).then(function (d) {
        bulan.value = d.bulan;
        var x = d.rekap, kat = Object.keys(x).filter(function (k) { return k.indexOf('kat_') === 0; }).sort(function (a, b) { return x[b] - x[a]; });
        A.ganti(wadah,
          h('section.pahlawan', h('p', 'Biaya operasional · ' + A.namaBulan(d.bulan)), h('p.besar', A.rp(x.total)),
            h('p.redup', Object.keys(d.unit).map(function (u) { return d.unit[u].replace('Tri Putri ', '').replace('The Central ', '') + ' ' + A.rp(x[u] || 0); }).join(' · ')),
            d.arsip && h('p.redup.kecil', 'Bulan ini sudah diarsip, jadi biayanya tidak bisa diubah lagi.')),
          !d.arsip && h('button.utama.lebar', { type: 'button', onclick: function () { formBiaya(d); } }, 'Catat biaya'),
          kat.length > 0 && h('div.angka-grid', kat.map(function (k) { return h('div.angka-kartu', h('span', k.slice(4)), h('b', A.rp(x[k]))); })),
          h('div.alat-cari', h('h2.subjudul', d.biaya.length + ' catatan biaya'), d.biaya.length > 0 && h('button', { type: 'button', onclick: function () {
            A.unduhCsv('Biaya-' + d.bulan + '.csv', [['Tanggal', 'Unit', 'Kategori', 'Keterangan', 'Jumlah', 'Cara bayar', 'Dicatat']]
              .concat(d.biaya.map(function (b) { return [b.tanggal, b.unitNama, b.kategori, b.keterangan, b.jumlah, b.metode === 'tf' ? 'Transfer' : 'Tunai', b.olehNama]; })));
          } }, 'Unduh CSV')),
          (function () {
            var unit = h('select', { 'aria-label': 'Saring unit' }, h('option', { value: '' }, 'Semua unit'), Object.keys(d.unit).map(function (u) { return h('option', { value: u }, d.unit[u]); }));
            var w = A.daftarCari({ data: d.biaya, kelas: 'ul.daftar.catatan-daftar', per: 15, placeholder: 'Cari kategori, keterangan, nominal', alat: d.biaya.length > 5 && unit,
              cari: function (b) { return [b.kategori, b.keterangan, b.unitNama, b.jumlah, A.rp(b.jumlah), b.olehNama, b.tanggal].join(' '); },
              saring: function (b) { return !unit.value || b.unit === unit.value; }, kosong: 'Belum ada biaya di bulan ini.', baris: function (b) {
            return h('li.catatan', h('div', h('b', b.kategori + (b.keterangan ? ' · ' + b.keterangan : '')), h('span', b.unitNama),
              h('span.redup', A.tglPanjang(b.tanggal) + ' · ' + (b.metode === 'tf' ? 'Transfer' : 'Tunai') + ' · ' + b.olehNama),
              b.foto && h('span.foto-tautan', h('button.polos', { type: 'button', onclick: function () { A.lihatFoto(b.foto, 'Bukti ' + b.kategori); } }, 'Lihat bukti'))),
              h('div.kanan', h('b.nominal.minus', A.rp(b.jumlah)), b.bisaUbah && h('div.aksi',
                h('button', { type: 'button', onclick: function () { formBiaya(d, b); } }, 'Ubah'),
                h('button', { type: 'button', onclick: function () {
                  var alasan = h('input', { required: true, maxlength: 150 });
                  var x2 = A.dialog('Hapus biaya?', A.form([h('p', b.kategori + ' · ' + A.rp(b.jumlah) + ' · ' + A.tglPanjang(b.tanggal)), A.kolom('Alasan', alasan)], 'Hapus', function () {
                    return A.api('biayaHapus', { id: b.id, alasan: alasan.value }).then(function () { x2.close(); A.pesan('Dihapus.'); segarkan(); });
                  }, 'bahaya'));
                } }, 'Hapus'))));
            } });
            unit.addEventListener('change', function () { w.segarkan(); });
            return w;
          })(),
          h('details', h('summary', 'Atur kategori biaya'), (function () {
            var t = h('textarea', { rows: d.kategori.length + 1, required: true }, d.kategori.join('\n'));
            return A.form([A.kolom('Satu kategori per baris', t)], 'Simpan kategori', function () {
              return A.api('biayaKategori', { kategori: t.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean) }).then(function () { A.pesan('Kategori disimpan.'); segarkan(); });
            });
          })()));
      }, function (e) { A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return h('div.sempit', A.kolom('Bulan', bulan), wadah);
  } };
})();
