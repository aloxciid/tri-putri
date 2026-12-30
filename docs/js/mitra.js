/* MITRA GYM: kerja sama dengan usaha lain (hostel, sasana, perusahaan, dll.), tidak terikat ke satu mitra.
   Pola 1 tamu mitra: mitra membayar kita per kunjungan tamunya. Pola 2 paket bersama: kita menjual paket gym + layanan mitra,
   lalu membayarkan bagian mitra. Pengaturannya di Pengaturan Gym; tagihan dan pembayarannya di halaman Mitra Gym. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman, ADMIN = ['superadmin', 'admin'];
  var segarkan = function () { A.buka(A.kini); };
  var CARA = [['tf', 'Transfer / QRIS'], ['tunai', 'Tunai']];
  var cara = function (m) { return m === 'tf' ? 'transfer' : 'tunai'; };
  var nomorHp = function (k) { var d = String(k || '').replace(/\D/g, ''); return d.length >= 8 ? d : ''; };

  // ---------- Pengaturan Gym: daftar mitra ----------
  A.aturMitra = function (d, simpan) {
    var paketMember = d.paket.filter(function (p) { return !(p.jenis === 'hari' && p.n === 1); });
    var daftar = [], wadah = h('div.mitra-atur');
    var barisBundel = function (o, b) {
      b = b || {};
      var x = { id: b.id, nama: h('input', { maxlength: 50, required: true, value: b.nama || '', placeholder: 'Misalnya: Gym + Tinju 1 bulan' }),
        paket: A.pilihan({ required: true }, [['', 'Pilih paket member']].concat(paketMember.map(function (p) { return [p.id, p.nama]; })), b.paket || ''),
        harga: A.uang({ required: true }, b.harga ? String(b.harga) : ''),
        bagian: A.uang({}, b.bagian ? String(b.bagian) : '') };
      x.el = h('div.bundel-baris', A.kolom('Nama paket bersama', x.nama), A.kolom('Masa aktif gym', x.paket), A.kolom('Harga jual ke pelanggan', x.harga),
        A.kolom('Bagian mitra (kita bayarkan)', x.bagian),
        h('button.hapus-baris', { type: 'button', 'aria-label': 'Hapus paket bersama', title: 'Hapus', onclick: function () { o.bundel.splice(o.bundel.indexOf(x), 1); x.el.remove(); } }, '×'));
      return x;
    };
    var kartu = function (m) {
      m = m || { aktif: true, paket: [] };
      var o = { id: m.id, bundel: [],
        nama: h('input', { maxlength: 40, required: true, value: m.nama || '', placeholder: 'Misalnya: nama hostel atau sasana' }),
        kontak: h('input', { maxlength: 60, value: m.kontak || '', placeholder: 'Nomor WhatsApp atau nama orang yang dihubungi' }),
        perjanjian: h('textarea', { maxlength: 300, rows: 2, placeholder: 'Ringkasan isi perjanjian, supaya staff dan admin lain paham' }),
        aktif: h('input', { type: 'checkbox' }), tarif: A.uang({}, m.tarifTamu ? String(m.tarifTamu) : '') };
      o.perjanjian.value = m.perjanjian || ''; o.aktif.checked = m.aktif !== false;
      var wadahB = h('div.bundel-atur');
      (m.paket || []).forEach(function (b) { var x = barisBundel(o, b); o.bundel.push(x); wadahB.append(x.el); });
      o.el = h('fieldset.mitra-kartu',
        h('div.mitra-kepala', A.kolom('Nama mitra', o.nama), h('label.centang', o.aktif, 'Aktif'),
          h('button.hapus-baris', { type: 'button', 'aria-label': 'Hapus mitra', title: 'Hapus mitra', onclick: function () {
            A.yakin('Hapus ' + (o.nama.value || 'mitra ini') + '?', 'Mitra yang sudah punya catatan tidak bisa dihapus; matikan "Aktif" saja. Perubahan tersimpan setelah Anda menekan Simpan mitra.', 'Hapus', true)
              .then(function (ya) { if (ya) { daftar.splice(daftar.indexOf(o), 1); o.el.remove(); } });
          } }, '×')),
        A.kolom('Kontak (boleh kosong)', o.kontak), A.kolom('Isi perjanjian (boleh kosong)', o.perjanjian),
        h('h3', 'Tamu mitra'),
        A.kolom('Tarif per orang per hari', o.tarif, 'Dibayar mitra ke kita untuk setiap tamunya yang latihan. Kosongkan kalau tidak ada kerja sama ini.'),
        h('h3', 'Paket bersama'),
        h('p.redup', 'Paket yang kita jual: gym + layanan mitra. Pelanggan membayar kita, lalu bagian mitra kita bayarkan. Muncul di pilihan paket saat daftar/perpanjang member.'),
        wadahB, h('button.tambah-jenis', { type: 'button', onclick: function () { var x = barisBundel(o); o.bundel.push(x); wadahB.append(x.el); x.nama.focus(); } }, '+ Tambah paket bersama'));
      return o;
    };
    (d.mitra || []).forEach(function (m) { var o = kartu(m); daftar.push(o); wadah.append(o.el); });
    return h('section.kartu', h('h2', 'Mitra kerja sama'),
      h('p.redup', 'Untuk kerja sama dengan usaha lain, misalnya hostel yang tamunya latihan di gym, atau sasana yang membuat paket bersama. Tagihan dan pembayarannya di halaman Mitra Gym.'),
      A.form([wadah, h('button.tambah-jenis', { type: 'button', onclick: function () { var o = kartu(); daftar.push(o); wadah.append(o.el); o.nama.focus(); } }, '+ Tambah mitra')],
        'Simpan mitra', function () {
          return simpan({ mitra: daftar.map(function (o) {
            return { id: o.id, nama: o.nama.value, kontak: o.kontak.value, perjanjian: o.perjanjian.value, aktif: o.aktif.checked, tarifTamu: o.tarif.nilai(),
              paket: o.bundel.map(function (x) { return { id: x.id, nama: x.nama.value, paket: x.paket.value, harga: x.harga.nilai(), bagian: x.bagian.nilai() }; }) };
          }) });
        }));
  };

  // ---------- Halaman Mitra Gym: tagihan, pembayaran dari dan ke mitra ----------
  var teksTagihan = function (m, daftar, sampai) {
    var total = daftar.reduce(function (a, t) { return a + t.harga; }, 0);
    return ['Tagihan The Central Gym untuk ' + m.nama, 'Kunjungan tamu sampai ' + A.tglPanjang(sampai) + ':']
      .concat(daftar.map(function (t, i) { return (i + 1) + '. ' + A.tglPendek(t.tanggal) + ' · ' + t.nama + ' (' + t.kategoriNama + ') ' + A.rp(t.harga); }))
      .concat(['', 'Total: ' + A.rp(total) + ' (' + daftar.length + ' kunjungan)', 'Terima kasih.']).join('\n');
  };
  function terima(m, hari) {
    var sampai = h('input', { type: 'date', required: true, value: hari, max: hari });
    var bayar = A.pilihTombol('bayar-mitra', CARA, 'tf'), catatan = h('input', { maxlength: 200, placeholder: 'Misalnya: transfer minggu pertama' });
    var hasil = h('div.kotak-hasil', { 'aria-live': 'polite' });
    var pilih = function () { return m.tagihan.filter(function (t) { return t.tanggal <= sampai.value; }); };
    var hitung = function () {
      var x = pilih();
      A.ganti(hasil, h('div.baris-hasil', h('span', x.length + ' kunjungan'), h('b', A.rp(x.reduce(function (a, t) { return a + t.harga; }, 0)))),
        h('p.redup', 'Tunai masuk laci gym dan ikut tutup kasir gym hari ini. Transfer tidak masuk laci.'));
    };
    sampai.addEventListener('change', hitung); hitung();
    var dlg = A.dialog('Terima pembayaran ' + m.nama, A.form([A.kolom('Tagihan sampai tanggal', sampai), hasil, A.kolom('Dibayar dengan', bayar), A.kolom('Catatan (boleh kosong)', catatan)],
      'Terima pembayaran', function () {
        var x = pilih();
        if (!x.length) throw new Error('Tidak ada tagihan sampai tanggal itu.');
        return A.api('gymMitraTerima', { mitra: m.id, sampai: sampai.value, jumlah: x.reduce(function (a, t) { return a + t.harga; }, 0), metode: bayar.nilai(), catatan: catatan.value })
          .then(function (r) { dlg.close(); A.pesan('Diterima ' + A.rp(r.jumlah) + ' dari ' + m.nama + ' (' + r.kunjungan + ' kunjungan).'); segarkan(); },
            function (e) { if (e.kode === 'BERUBAH') { dlg.close(); A.pesan(e.message, true); segarkan(); } throw e; });
      }));
  }
  function bayarKeMitra(m) {
    var jumlah = A.uang({ required: true }, String(m.utang)), bayar = A.pilihTombol('bayar-ke-mitra', CARA, 'tf');
    var catatan = h('input', { maxlength: 200, placeholder: 'Misalnya: transfer bagian bulan April' });
    var dlg = A.dialog('Bayar ke ' + m.nama, A.form([h('p.redup', 'Bagian ' + m.nama + ' yang belum dibayar: ' + A.rp(m.utang) + '. Dibayar di luar laci kasir (misalnya transfer pemilik).'),
      A.kolom('Jumlah', jumlah), A.kolom('Dibayar dengan', bayar), A.kolom('Catatan (boleh kosong)', catatan)], 'Simpan pembayaran', function () {
      return A.api('gymMitraBayar', { mitra: m.id, jumlah: jumlah.nilai(), metode: bayar.nilai(), catatan: catatan.value })
        .then(function (r) { dlg.close(); A.pesan('Tersimpan. Sisa bagian ' + m.nama + ': ' + A.rp(r.sisa) + '.'); segarkan(); });
    }));
  }
  var JENIS = { bagian: 'Bagian mitra (paket bersama)', bayar_masuk: 'Diterima dari mitra', bayar_keluar: 'Dibayar ke mitra' };
  var barisBuku = function (x) {
    return h('li.catatan', h('div', h('b', JENIS[x.jenis] || x.jenis), h('span', x.nama), x.catatan && h('span.redup', x.catatan),
      h('span.redup', A.tglPanjang(x.tanggal) + ' · ' + x.olehNama)),
      h('div.kanan', h('b.nominal' + (x.jenis === 'bayar_masuk' ? '.plus' : ''), A.rp(x.jumlah)), x.metode && h('span.redup', cara(x.metode))));
  };

  P.gymMitra = { nama: 'Mitra Gym', label: 'Mitra kerja sama', grup: 'Gym', urut: 25, role: ADMIN, isi: function () {
    return A.api('gymMitra').then(function (d) {
      var ke = h('button', { type: 'button', onclick: function () { A.buka('gymAtur'); } }, 'Atur mitra di Pengaturan Gym');
      if (!d.mitra.length) return h('section.kartu.kosong-mitra', h('h2', 'Belum ada mitra'),
        h('p.redup', 'Tambahkan mitra kerja sama (misalnya hostel atau sasana) di Pengaturan Gym. Setelah itu tamu mitra dan paket bersama bisa dicatat di Kasir Gym.'), ke);
      var semuaTagihan = d.mitra.reduce(function (a, m) { return a + m.totalTagihan; }, 0), semuaUtang = d.mitra.reduce(function (a, m) { return a + m.utang; }, 0);
      return h('div.mitra',
        h('section.ringkas-kas', h('div.ringkas-kas-isi', h('p', 'Belum dibayar mitra ke kita'), h('p.besar', A.rp(semuaTagihan)),
          h('div.kas-pecah', h('span', 'Bagian mitra yang belum kita bayar ', h('b', A.rp(semuaUtang)))))),
        d.mitra.map(function (m) {
          var hp = nomorHp(m.kontak);
          return h('section.kartu.mitra-kartu' + (m.aktif ? '' : '.nonaktif'),
            h('h2', m.nama, !m.aktif && h('span.tanda', 'Tidak aktif')),
            m.perjanjian && h('p.redup', m.perjanjian), m.kontak && h('p.redup', 'Kontak: ' + m.kontak),
            (m.tarifTamu > 0 || m.tagihan.length > 0) && h('div.mitra-bagian',
              h('h3', 'Tamu mitra' + (m.tarifTamu ? ' · ' + A.rp(m.tarifTamu) + ' per orang per hari' : '')),
              h('div.baris-ringkas', h('span', 'Belum dibayar ' + m.nama + ' (' + m.tagihan.length + ' kunjungan)'), h('b', A.rp(m.totalTagihan))),
              m.diterima > 0 && h('div.baris-ringkas.anak', h('span', 'Sudah diterima sejauh ini'), h('b', A.rp(m.diterima))),
              m.tagihan.length > 0 && A.daftarCari({ data: m.tagihan.slice().reverse(), kelas: 'ul.daftar.catatan-daftar', per: 5, cari: function (t) { return t.nama + ' ' + t.tanggal + ' ' + t.catatan; },
                placeholder: 'Cari nama tamu', baris: function (t) {
                  return h('li.catatan', h('div', h('b', t.nama), h('span', t.kategoriNama), t.catatan && h('span.redup', t.catatan), h('span.redup', A.tglPanjang(t.tanggal))),
                    h('div.kanan', h('b.nominal.tagih', A.rp(t.harga))));
                } }),
              m.tagihan.length > 0 && h('div.aksi-mitra',
                h('button.utama', { type: 'button', onclick: function () { terima(m, d.hariIni); } }, 'Terima pembayaran'),
                hp ? A.tombolWa('Kirim tagihan', hp, function () { return teksTagihan(m, m.tagihan, d.hariIni); }) : null,
                h('button', { type: 'button', onclick: function () {
                  A.unduhCsv('Tagihan-' + m.nama.replace(/[^A-Za-z0-9]+/g, '-') + '-' + d.hariIni + '.csv', [['Tanggal', 'Nama tamu', 'Kategori', 'Tarif', 'Catatan']]
                    .concat(m.tagihan.map(function (t) { return [t.tanggal, t.nama, t.kategoriNama, t.harga, t.catatan]; })));
                } }, 'Unduh daftar'))),
            (m.paket.length > 0 || m.bagian > 0) && h('div.mitra-bagian',
              h('h3', 'Paket bersama'),
              m.paket.length > 0 && h('ul.daftar-polos', m.paket.map(function (b) { return h('li', b.nama + ': ' + A.rp(b.harga) + ', bagian mitra ' + A.rp(b.bagian)); })),
              h('div.baris-ringkas', h('span', 'Bagian ' + m.nama + ' yang belum kita bayar'), h('b', A.rp(m.utang))),
              h('div.baris-ringkas.anak', h('span', 'Total bagian / sudah dibayar'), h('b', A.rp(m.bagian) + ' / ' + A.rp(m.dibayarKeMitra))),
              m.utang > 0 && h('div.aksi-mitra', h('button.utama', { type: 'button', onclick: function () { bayarKeMitra(m); } }, 'Bayar ke mitra'))),
            m.riwayat.length > 0 && h('details.mitra-riwayat', h('summary', 'Riwayat (' + m.riwayat.length + ')'), h('ul.daftar.catatan-daftar', m.riwayat.map(barisBuku))));
        }),
        h('p', ke));
    });
  } };
})();
