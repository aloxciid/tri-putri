/* BIAYA OPERASIONAL: gaji, listrik, sewa, dll. per unit (admin dan superadmin). */
(function () {
  'use strict';
  var h = A.h, ADMIN = ['superadmin', 'admin'];
  var segarkan = function () { A.buka(A.kini); };

  function formBiaya(d, b) {
    b = b || {};
    var tanggal = h('input', { type: 'date', required: true, max: d.hariIni, value: b.tanggal || d.hariIni });
    var unitBoleh = Object.keys(d.unit), bawaan = b.unit || (unitBoleh.indexOf('umum') !== -1 ? 'umum' : unitBoleh[0]);
    var unit = A.pilihTombol('unit-biaya', unitBoleh.map(function (k) { return [k, d.unit[k]]; }), bawaan);
    var kategori = A.pilihan({ required: true }, [['', 'Pilih kategori']].concat(d.kategori.map(function (k) { return [k, k]; })), b.kategori || '');
    var ket = h('input', { maxlength: 120, value: b.keterangan || '', placeholder: 'Misalnya: gaji Desember 3 staff, token listrik gym' });
    var jumlah = A.uang({ required: true }, b.jumlah), metode = A.pilihTombol('metode-biaya', [['tf', 'Transfer'], ['tunai', 'Tunai']], b.metode || 'tf');
    var foto = A.isianFoto('Foto bukti (boleh kosong)', 'nota', b.foto);
    var dlg = A.dialog(b.id ? 'Ubah biaya' : 'Catat biaya', A.form([A.kolom('Untuk unit', unit), h('div.dua-kolom', A.kolom('Kategori', kategori), A.kolom('Tanggal', tanggal)),
      A.kolom('Keterangan', ket), h('div.dua-kolom', A.kolom('Jumlah', jumlah), A.kolom('Dibayar dengan', metode)), foto,
      h('p.redup', 'Kalau dibayar dari uang kasir toko, catat juga di Catatan Toko sebagai Pengeluaran lain supaya kasir cocok. Laporan laba hanya mengambil dari menu ini.')], 'Simpan', function () {
      return foto.ambil().then(function (f) {
        return A.api('biayaSimpan', { id: b.id, tanggal: tanggal.value, unit: unit.nilai(), kategori: kategori.value, keterangan: ket.value, jumlah: jumlah.nilai(), metode: metode.nilai(), foto: f || undefined });
      }).then(function () { dlg.close(); A.pesan('Biaya disimpan.'); segarkan(); });
    }));
    dlg.classList.add('lebar');
  }

  var PENDEK = { toko: 'Toko', gym: 'Gym', homestay: 'Homestay', umum: 'Umum' }, AVATAR = { toko: 'tk', gym: 'gy', homestay: 'hs', umum: 'um' };
  var bayar = function (m) { return m === 'tf' ? 'Transfer' : 'Tunai'; };
  var batang = function (persen, kelas) { return h('span.isian-kamar', { role: 'img', 'aria-label': Math.round(persen) + '%' }, h('span.isian-batang' + (kelas ? '.' + kelas : ''), { 'data-persen': String(Math.min(100, Math.round(persen / 5) * 5)) })); };

  function detailBiaya(d, b) {
    var dlg = A.dialog(b.kategori, h('div.member-detail',
      h('div.status-member', h('p.hasil-kas.kurang', A.rp(b.jumlah)), h('span', A.tglPanjang(b.tanggal))),
      h('div.baris-hasil', h('span', 'Untuk unit'), h('b', b.unitNama)),
      h('div.baris-hasil', h('span', 'Kategori'), h('b', b.kategori)),
      b.keterangan && h('div.baris-hasil', h('span', 'Keterangan'), h('b', b.keterangan)),
      h('div.baris-hasil', h('span', 'Dibayar dengan'), h('b', bayar(b.metode))),
      h('div.baris-hasil', h('span', 'Dicatat'), h('b', b.olehNama)),
      b.foto ? h('button', { type: 'button', onclick: function () { A.lihatFoto(b.foto, 'Bukti ' + b.kategori); } }, 'Lihat foto bukti') : h('p.redup', 'Tanpa foto bukti.'),
      b.bisaUbah ? h('div.aksi-member.dua',
        h('button.utama', { type: 'button', onclick: function () { dlg.close(); formBiaya(d, b); } }, 'Ubah'),
        h('button.bahaya', { type: 'button', onclick: function () {
          dlg.close();
          var alasan = h('input', { required: true, maxlength: 150 });
          var x2 = A.dialog('Hapus biaya?', A.form([h('p', b.kategori + ' · ' + A.rp(b.jumlah) + ' · ' + A.tglPanjang(b.tanggal)), A.kolom('Alasan', alasan)], 'Hapus', function () {
            return A.api('biayaHapus', { id: b.id, alasan: alasan.value }).then(function () { x2.close(); A.pesan('Dihapus.'); segarkan(); });
          }, 'bahaya'));
        } }, 'Hapus')) : h('p.redup', 'Bulan ini sudah diarsip, jadi biaya tidak bisa diubah lagi.')));
    dlg.classList.add('lebar');
  }

  A.halaman.biaya = { nama: 'Biaya Operasional', label: 'Biaya operasional', grup: 'Laporan', urut: 41, role: ADMIN, isi: function () {
    var wadah = h('div'), data = null, bulan = h('input', { type: 'month', 'aria-label': 'Bulan', onchange: function () { muat(bulan.value); } });
    var tCatat = h('button.utama', { type: 'button', hidden: true, onclick: function () { if (data) formBiaya(data); } }, 'Catat biaya');
    var tUnduh = h('button', { type: 'button', hidden: true, onclick: function () {
      if (!data) return;
      A.unduhCsv('Biaya-' + data.bulan + '.csv', [['Tanggal', 'Unit', 'Kategori', 'Keterangan', 'Jumlah', 'Cara bayar', 'Dicatat']]
        .concat(data.biaya.map(function (b) { return [b.tanggal, b.unitNama, b.kategori, b.keterangan, b.jumlah, bayar(b.metode), b.olehNama]; })));
    } }, 'Unduh CSV');
    var urutan = 0;
    function muat(bl) {
      var giliran = ++urutan; A.kunciMuat([tCatat, tUnduh], true);
      A.ganti(wadah, A.tandaMuat('Memuat ' + (bl ? A.namaBulan(bl) : 'bulan ini') + '…'), A.memuat(2));
      A.api('biaya', bl ? { bulan: bl } : {}).then(function (d) {
        if (giliran !== urutan) return; // bulan sudah diganti lagi
        A.kunciMuat([tCatat, tUnduh], false);
        data = d; bulan.value = d.bulan; tCatat.hidden = !!d.arsip; tUnduh.hidden = !d.biaya.length;
        var x = d.rekap, total = Number(x.total) || 0, persen = function (v) { return total ? v * 100 / total : 0; };
        var units = Object.keys(d.unit);
        var kat = Object.keys(x).filter(function (k) { return k.indexOf('kat_') === 0 && x[k]; }).sort(function (a, b) { return x[b] - x[a]; });
        var tf = d.biaya.filter(function (b) { return b.metode === 'tf'; }), tunai = d.biaya.filter(function (b) { return b.metode !== 'tf'; });
        var jumlah = function (r) { return r.reduce(function (a, b) { return a + b.jumlah; }, 0); };
        var baris = function (k, v, kelas) { return h('div.baris-ringkas' + (kelas ? '.' + kelas : ''), h('span', k), h('b', v)); };

        var tab = A.pilihTombol('biaya-unit', [['', 'Semua (' + d.biaya.length + ')']].concat(units.filter(function (u) { return d.biaya.some(function (b) { return b.unit === u; }); })
          .map(function (u) { return [u, PENDEK[u] + ' (' + d.biaya.filter(function (b) { return b.unit === u; }).length + ')']; })), '', function () { daftar.segarkan(); });
        tab.classList.add('pil');
        var daftar = A.daftarCari({ data: d.biaya, kelas: 'ul.daftar.daftar-biaya', per: 15, placeholder: 'Cari kategori, keterangan, nominal', alat: d.biaya.length > 3 && tab, cariMin: 1,
          cari: function (b) { return [b.kategori, b.keterangan, b.unitNama, b.jumlah, A.rp(b.jumlah), b.olehNama, b.tanggal].join(' '); },
          saring: function (b) { return !tab.nilai() || b.unit === tab.nilai(); }, kosong: d.biaya.length ? 'Tidak ada biaya yang cocok.' : 'Belum ada biaya di bulan ini.',
          baris: function (b) {
            var buka = function () { detailBiaya(d, b); };
            return h('li.klik.tamu-baris', { tabindex: 0, role: 'button', onclick: buka, onkeydown: function (e) { if (e.key === 'Enter') buka(); } },
              h('span.avatar.' + (AVATAR[b.unit] || 'um'), { 'aria-hidden': 'true' }, (PENDEK[b.unit] || '?').charAt(0)),
              h('div.tamu-info', h('b', b.kategori + (b.keterangan ? ' · ' + b.keterangan : '')),
                h('span.redup', PENDEK[b.unit] + ' · ' + A.tglPanjang(b.tanggal) + ' · ' + bayar(b.metode) + (b.foto ? ' · ada bukti' : ''))),
              h('div.kanan', h('b.nominal.minus', A.rp(b.jumlah))));
          } });

        var kategori = A.editorDaftar(d.kategori, 'kategori biaya', 'Misalnya Asuransi');
        A.ganti(wadah,
          h('section.ringkas-kas.riwayat-hero', h('p', 'Biaya operasional · ' + A.namaBulan(d.bulan)), h('p.besar', A.rp(total)),
            h('div.kas-pecah', units.map(function (u) { return h('span', PENDEK[u] + ' ', h('b', A.rp(x[u] || 0))); })),
            d.arsip && h('p.redup', 'Bulan ini sudah diarsip, jadi biayanya tidak bisa diubah lagi.')),
          total > 0 && h('div.riwayat-grid',
            h('section.kartu-ringkas', h('h3', 'Per unit'), units.map(function (u) {
              return h('div.sumber-baris', baris(d.unit[u], A.rp(x[u] || 0)), batang(persen(x[u] || 0), 'u-' + u));
            })),
            h('section.kartu-ringkas', h('h3', 'Per kategori'), kat.map(function (k) {
              return h('div.sumber-baris', baris(k.slice(4), A.rp(x[k])), batang(persen(x[k]), 'u-umum'));
            })),
            h('section.kartu-ringkas', h('h3', 'Cara bayar'),
              baris('Transfer (' + tf.length + ')', A.rp(jumlah(tf))), baris('Tunai (' + tunai.length + ')', A.rp(jumlah(tunai))),
              baris('Dengan foto bukti', d.biaya.filter(function (b) { return b.foto; }).length + ' dari ' + d.biaya.length),
              tunai.length > 0 && h('p.redup.kecil', 'Biaya tunai dari uang kasir toko juga dicatat di Catatan Toko sebagai Pengeluaran lain, supaya kasir cocok.'))),
          h('h2.subjudul', d.biaya.length + ' catatan biaya'),
          daftar,
          d.semua !== false && h('details.atur-kategori', h('summary', 'Atur kategori biaya (' + d.kategori.length + ')'),
            h('p.redup', 'Pilihan kategori saat mencatat biaya. Kategori yang dihapus tidak mengubah catatan lama.'),
            A.form([kategori.el], 'Simpan kategori', function () {
              return A.api('biayaKategori', { kategori: kategori.nilai() }).then(function () { A.pesan('Kategori disimpan.'); segarkan(); });
            })));
      }, function (e) { if (giliran === urutan) A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return h('div.riwayat-biaya', h('div.alat-laporan', A.kolom('Bulan', bulan), h('div.alat-tombol', tCatat, tUnduh)), wadah);
  } };
})();
