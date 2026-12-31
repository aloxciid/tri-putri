/* Halaman tahap 1. Setiap halaman mengembalikan elemen atau Promise elemen. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman;
  var ROLE = [['stafftoko', 'Staff Toko'], ['staffgym', 'Staff Gym'], ['staffhomestay', 'Staff Homestay'], ['admin', 'Admin'], ['superadmin', 'Superadmin']];
  var tabel = function (kepala, baris) {
    return h('div.gulir', h('table', h('thead', h('tr', kepala.map(function (k) { return h('th', k); }))), h('tbody', baris)));
  };
  var segarkan = function () { A.buka(A.kini); };

  /** Kartu statistik yang bisa ditekan: membuka halaman tujuannya. */

  /** Pengunjung 12 bulan terakhir: kapan ramai. Reservasi batal tidak dihitung. */
  function grafikPengunjung(data, adaHs, adaGym) {
    if (adaHs === undefined) { adaHs = true; adaGym = true; }
    if (!data.length || !A.grafikBatang) return null;
    var BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var ramai = function (k) {
      var p = data.reduce(function (a, x) { return x[k] > a[k] ? x : a; }, data[0]);
      return p[k] > 0 ? BLN[Number(p.bulan.slice(5, 7)) - 1] + ' ' + p.bulan.slice(0, 4) : '-';
    };
    var hs = data.map(function (x) { return { bulan: x.bulan, nilai: x.hsOrang }; }), gym = data.map(function (x) { return { bulan: x.bulan, nilai: x.gymTamu + x.gymMember }; });
    var malam = data.map(function (x) { return { bulan: x.bulan, nilai: x.hsMalam }; });
    var akhir = data[data.length - 1].bulan;
    return h('section.pengunjung', h('h2.subjudul', 'Pengunjung 12 bulan terakhir'),
      h('div.grafik-grid.tiga',
        adaHs && A.grafikBatang('Orang menginap', 'homestay', hs, akhir, null, { angka: 'orang' }),
        adaHs && A.grafikBatang('Malam terjual', 'homestay', malam, akhir, null, { angka: 'malam' }),
        adaGym && A.grafikBatang('Pengunjung gym', 'gym', gym, akhir, null, { angka: 'orang' })),
      h('p.redup', 'Paling ramai: ' + [adaHs && 'homestay ' + ramai('hsOrang'), adaGym && 'gym ' + ramai('gymTamu') + ' (tamu harian)'].filter(Boolean).join(', ') + '. ' +
        'Pengunjung gym = tamu harian + paket member yang dibeli. Reservasi yang dibatalkan tidak dihitung. Bulan berjalan masih bertambah.'));
  }

  P.beranda = { nama: 'Beranda', ikon: 'beranda', urut: 0, isi: function () {
    var admin = ['superadmin', 'admin'].indexOf(A.user.role) !== -1;
    var sapa = function (tgl) { return h('div.sapa-baris', h('p.sapaan', 'Halo, ' + A.user.nama), tgl && h('p.redup.sapa-tgl', A.tglPanjang(tgl))); };
    var unitK = function (k) { return /^toko/.test(k) ? 'toko' : /^gym/.test(k) ? 'gym' : /^(hs|homestay|rental)/.test(k) ? 'homestay' : ''; };
    var boleh = function (k) { var p = A.halaman[k]; return p && (!p.role || A.punya(p.role)) && !(A.user.role !== 'superadmin' && unitK(k) && !A.pegangUnit(unitK(k))); };
    var buka = function (k) { return boleh(k) ? { type: 'button', onclick: function () { A.buka(k); } } : { type: 'button', disabled: true }; };
    if (!admin) {
      // Staff: pintasan ke halaman kerjanya, dikelompokkan per usaha
      var UNIT = [['toko', 'Toko', 'toko', [['toko', 'Catatan harian', 'catatan'], ['tokoBon', 'Bon pelanggan', 'struk'], ['tokoStok', 'Stok galon', 'tetes']]],
        ['gym', 'Gym', 'gym', [['gym', 'Kasir gym', 'kasir'], ['gymMinuman', 'Kasir minuman', 'gelas'], ['gymMember', 'Daftar member', 'orang'], ['gymStok', 'Stok minuman', 'kotak']]],
        ['homestay', 'Homestay', 'rumah', [['homestay', 'Papan kamar', 'kasur'], ['hsKalender', 'Kalender kamar', 'kalender'], ['hsTamu', 'Daftar tamu', 'orang'], ['rental', 'Rental motor', 'motor']]]];
      return h('div.beranda', sapa(), h('div.unit-grid', UNIT.map(function (u) {
        var isi = u[3].filter(function (x) { return boleh(x[0]); });
        return isi.length > 0 && h('section.unit-beranda.' + u[0], h('h2', A.ikon(u[2]), u[1]),
          h('div.pintas-staff', isi.map(function (x) { return h('button.pintas', buka(x[0]), A.ikon(x[2]), h('span', x[1]), h('span.stat-panah', { 'aria-hidden': 'true' })); })));
      })));
    }
    return A.api('beranda').then(function (b) {
      // Admin yang memegang sebagian usaha: hanya kartu usaha yang dipegang
      var ada = function (u) { return (b.unit || ['toko', 'gym', 'homestay']).indexOf(u) !== -1; }, semua = b.semua !== false;
      // Rekap bulan dan grafik: usaha laporan (admin yang memegang satu homestay: tanpa homestay; kartu Hari ini tetap lokasinya)
      var adaLap = function (u) { return (b.unitLaporan || b.unit || ['toko', 'gym', 'homestay']).indexOf(u) !== -1; };
      var r = b.lalu.ringkas, H = b.hariIni, t = H.toko || {};
      var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      var tglPendek = function (x) { return Number(x.slice(8, 10)) + ' ' + BLN[Number(x.slice(5, 7)) - 1]; };
      // Perlu perhatian: kasir yang belum ditutup (hari ini belum dihitung), tagihan yang belum dibayar
      var tt = H.tutup || {}, perhatian = [];
      [['toko', 'Kasir toko', 'tokoTutup'], ['gym', 'Kasir gym', 'gymTutup']].forEach(function (x) {
        var s = tt[x[0]];
        if (s && s.telat > 0) perhatian.push(['merah.' + x[0], 'kunci', x[1] + ' belum ditutup', s.telat + ' hari', (s.terakhir ? 'terakhir ' + tglPendek(s.terakhir) : 'belum pernah'), x[2], 'Tutup kasir']);
      });
      var bi = ada('toko') && H.toko.bonIpos;
      if (bi && A.perluOpnameBon && A.perluOpnameBon(bi, H.tanggal)) perhatian.push(['kuning.toko', 'kasir', 'Opname bon iPos', A.rp(bi.saldo), bi.tanggal ? 'terakhir lebih dari sebulan lalu' : 'belum pernah', 'tokoBon', 'Opname']);
      if (ada('gym') && H.gym.belum) perhatian.push(['kuning.gym', 'kasir', 'Tamu gym belum bayar', A.rp(H.gym.belum), 'perlu ditagih', 'gym', 'Lihat']);
      if (ada('gym') && H.gym.tagihanMitra && A.adminKah()) perhatian.push(['kuning.gym', 'orang', 'Tagihan mitra gym', A.rp(H.gym.tagihanMitra), 'belum dibayar mitra', 'gymMitra', 'Lihat']);
      if (ada('homestay') && H.homestay.sisa) perhatian.push(['kuning.homestay', 'orang', 'Tamu homestay belum lunas', A.rp(H.homestay.sisa), 'sisa tagihan tamu', 'hsTamu', 'Lihat']);
      var metrik = function (label, nilai, ket, ke, kelas) {
        return h('button.metrik' + (kelas || ''), buka(ke), h('span.metrik-label', label), h('b.metrik-nilai', nilai), ket && h('span.metrik-ket', ket));
      };
      var persen = ada('homestay') && H.homestay.kamar ? Math.round(H.homestay.terisi * 100 / H.homestay.kamar) : 0;
      var kartuUnit = function (kelas, ikon, nama, ke, isi) {
        return h('section.unit-beranda.' + kelas, h('div.unit-kepala', h('h2', A.ikon(ikon), nama), boleh(ke) && h('button.polos.unit-buka', buka(ke), 'Buka ›')), h('div.metrik-grid', isi));
      };
      // Member gym: jumlah aktif dan yang paling cepat berakhir (ketuk untuk membuka detail member)
      var kartuMember = function (M) {
        var bukaMember = function (m) { return boleh('gymMember') ? function () { A.cariMemberAwal = m.nomor; A.buka('gymMember'); } : null; };
        return h('section.unit-beranda.gym.member-beranda',
          h('div.unit-kepala', h('h2', A.ikon('orang'), 'Member gym'), boleh('gymMember') && h('button.polos.unit-buka', buka('gymMember'), 'Daftar member ›')),
          h('div.member-angka', h('b', String(M.aktif)), h('span', 'member aktif'), M.segera > 0 && h('span.tanda.awas', M.segera + ' berakhir dalam 7 hari')),
          M.terdekat.length ? [h('p.redup.member-judul', 'Paling cepat berakhir'),
            h('ul.daftar.member-segera', M.terdekat.map(function (m) {
              var f = bukaMember(m);
              return h('li.member-baris' + (f ? '.klik' : ''), f ? { tabindex: 0, role: 'button', onclick: f, onkeydown: function (e) { if (e.key === 'Enter') f(); } } : {},
                h('div.member-info', h('b', m.nama, m.nomor && h('span.no-member', 'No. ' + m.nomor)), h('span.redup', m.kategoriNama + ' · s.d. ' + tglPendek(m.sampai))),
                h('span.tanda.' + (m.sisa <= 7 ? 'awas' : 'baik'), m.sisa === 1 ? 'hari terakhir' : 'sisa ' + m.sisa + ' hari'));
            }))] : h('p.redup', 'Belum ada member aktif.'));
      };
      var ubin = function (kelas, judul, nilai, ket, ke) {
        return h('button.ubin-laporan.' + kelas, buka(ke), h('span', judul), h('b' + (nilai < 0 ? '.rugi' : ''), A.rp(nilai)), h('small', ket));
      };
      return h('div.beranda', sapa(H.tanggal),
        perhatian.length > 0 && h('section.perhatian' + (perhatian.some(function (x) { return /^merah/.test(x[0]); }) ? '.pengingat-tutup' : ''),
          h('h2.subjudul', 'Perlu perhatian'),
          h('div.perhatian-daftar', perhatian.map(function (x) {
            return h('button.perhatian-baris.' + x[0], buka(x[5]), h('span.perhatian-ikon', A.ikon(x[1])),
              h('span.perhatian-teks', h('b', x[2]), h('span', x[4])), h('b.perhatian-nilai', x[3]), h('span.perhatian-aksi', x[6] + ' ›'));
          }))),
        h('h2.subjudul', 'Hari ini'),
        h('div.unit-grid',
          ada('toko') && kartuUnit('toko', 'toko', 'Toko', 'toko', [
            metrik('Uang kasir di luar iPos', A.rp(t.kas), t.catatan !== undefined ? t.catatan + ' catatan belum ditutup' : '', 'toko'),
            metrik('Tutup kasir terakhir', t.terakhir ? tglPendek(t.terakhir) : 'belum ada', '', 'tokoRiwayat')]),
          ada('gym') && kartuUnit('gym', 'gym', 'Gym', 'gym', [
            metrik('Pendapatan hari ini', A.rp(H.gym.pendapatan), H.gym.tamu + ' tamu · ' + H.gym.paket + ' member', 'gym'),
            metrik('Belum bayar', A.rp(H.gym.belum), H.gym.belum ? 'perlu ditagih' : 'semua lunas', 'gym', H.gym.belum ? '.awas' : '')]),
          ada('homestay') && kartuUnit('homestay', 'rumah', 'Homestay', 'homestay', [
            h('button.metrik.lebar-penuh', buka('homestay'), h('span.metrik-label', 'Kamar terisi'), h('b.metrik-nilai', H.homestay.terisi + ' / ' + H.homestay.kamar),
              h('span.isian-kamar', { role: 'img', 'aria-label': persen + '% terisi' }, h('span.isian-batang', { 'data-persen': String(Math.round(persen / 5) * 5) })),
              h('span.metrik-ket', H.homestay.kamar ? persen + '% terisi' : 'belum ada kamar')),
            metrik('Uang masuk', A.rp(H.homestay.uang), 'hari ini', 'hsTamu'),
            metrik('Belum lunas', A.rp(H.homestay.sisa), H.homestay.sisa ? 'sisa tagihan' : 'semua lunas', 'hsTamu', H.homestay.sisa ? '.awas' : '')])),
        ada('gym') && H.gym.member && kartuMember(H.gym.member),
        h('h2.subjudul', 'Rekap ' + A.namaBulan(b.lalu.bulan)),
        h('div.rekap-beranda',
          h('button.pahlawan.beranda-lalu', { type: 'button', onclick: function () { A.buka('laporan'); } },
            h('span', semua ? 'Laba bersih gabungan' : 'Laba bersih ' + ['toko', 'gym', 'homestay'].filter(adaLap).map(function (x) { return { toko: 'toko', gym: 'gym', homestay: 'homestay' }[x]; }).join(' + ')), h('span.besar' + (r.labaBersih < 0 ? '.rugi' : ''), A.rp(r.labaBersih)),
            h('span.redup', 'laba kotor ' + A.rp(r.laba) + ' − biaya ' + A.rp(r.biaya)), h('span.pahlawan-ajak', 'Buka laporan lengkap ›')),
          h('div.ubin-grid',
            adaLap('toko') && ubin('toko', 'Laba toko', r.labaToko, 'omzet ' + A.rp(r.omzetToko), 'tokoRiwayat'),
            adaLap('gym') && ubin('gym', 'Gym bersih', r.gymBersih, 'pendapatan ' + A.rp(r.gym), 'gymRiwayat'),
            adaLap('homestay') && ubin('homestay', 'Homestay bersih', r.homestayBersih, 'diterima ' + A.rp(r.homestay), 'hsRiwayat'),
            ubin('biaya', 'Biaya', -r.biaya, semua ? 'gaji, listrik, dll.' : 'biaya usaha Anda', 'biaya'))),
        (adaLap('gym') || adaLap('homestay')) && grafikPengunjung(b.pengunjung || [], adaLap('homestay'), adaLap('gym')));
    });
  } };

  // ---------- Pemberitahuan ----------
  P.notif = { nama: 'Pemberitahuan', sembunyi: true, urut: 89, role: ['superadmin', 'admin', 'stafftoko', 'staffgym', 'staffhomestay'], isi: function () {
    return (A.cekNotif ? A.cekNotif() : Promise.resolve()).then(function () {
      var dilihat = A.notifDilihat(), daftar = A.notifTerakhir || [];
      A.tandaiNotif();
      // Pemberitahuan usaha membuka halamannya: member hampir habis -> Daftar Member, stok habis -> halaman stok
      var tujuan = function (x) {
        var k = /^Member hampir habis/.test(x.judul) ? 'gymMember' : /^Stok habis/.test(x.judul) ? (x.lokasi === 'unit:gym' ? 'gymStok' : 'tokoStok')
          : /^(Toko tutup jam|Kasir toko belum)/.test(x.judul) ? 'tokoTutup' : /^(Gym tutup jam|Kasir gym belum)/.test(x.judul) ? 'gymTutup' : /^Homestay tutup jam/.test(x.judul) ? 'hsTamu' : '';
        var p = k && A.halaman[k];
        return p && (!p.role || A.punya(p.role)) ? k : '';
      };
      // Jenis pemberitahuan: ikon, warna, dan saringan
      var jenis = function (x) {
        if (/^Member hampir habis/.test(x.judul)) return 'member';
        if (/^Stok habis/.test(x.judul)) return 'stok';
        if (/^Kasir|tutup kasir|^Homestay tutup jam/i.test(x.judul)) return 'kasir';
        return 'tamu';
      };
      var JENIS = { tamu: ['Tamu', 'kasur', 'hs'], stok: ['Stok', 'kotak', 'tk'], member: ['Member', 'orang', 'gy'], kasir: ['Kasir', 'kasir', 'um'] };
      var ada = Object.keys(JENIS).filter(function (j) { return daftar.some(function (x) { return jenis(x) === j; }); });
      var baruN = daftar.filter(function (x) { return x.waktu > dilihat; }).length;
      var tab = A.pilihTombol('notif-jenis', [['', 'Semua (' + daftar.length + ')']].concat(ada.map(function (j) { return [j, JENIS[j][0] + ' (' + daftar.filter(function (x) { return jenis(x) === j; }).length + ')']; })), '', function () { w.segarkan(); });
      tab.classList.add('pil');
      var w = A.daftarCari({ data: daftar, per: 15, kelas: 'ul.daftar.daftar-notif', kosong: 'Belum ada pemberitahuan.', alat: ada.length > 1 && tab, cariMin: 1,
        cari: function (x) { return x.judul + ' ' + x.isi; }, saring: function (x) { return !tab.nilai() || jenis(x) === tab.nilai(); },
        placeholder: 'Cari nama tamu, kamar, barang, atau member', baris: function (x) {
          var ke = tujuan(x), buka = x.grup && A.detailTamu ? function () { A.detailTamu(x.grup); } : ke ? function () { A.buka(ke); } : null, j = JENIS[jenis(x)];
          if (jenis(x) === 'stok') j = ['Stok', 'kotak', x.lokasi === 'unit:gym' ? 'gy' : 'tk'];
          return h('li.tamu-baris' + (buka ? '.klik' : '') + (x.waktu > dilihat ? '.notif-baru' : ''), buka ? { tabindex: 0, role: 'button', onclick: buka, onkeydown: function (e) { if (e.key === 'Enter') buka(); } } : {},
            h('span.avatar.' + j[2], { 'aria-hidden': 'true' }, A.ikon(j[1])),
            h('div.tamu-info', h('b', x.judul), h('span', x.isi), h('span.redup', A.waktu(x.waktu) + ' · dari ' + x.olehNama)),
            buka && h('span.panah-buka', { 'aria-hidden': 'true' }, '›'));
        } });
      return h('div.sempit.halaman-notif',
        h('p.redup', (baruN ? baruN + ' pemberitahuan baru. ' : '') + 'Pemberitahuan 14 hari terakhir: tamu homestay, stok habis, member hampir habis, dan tutup kasir.'),
        w);
    });
  } };

  // ---------- Kelola akun ----------
  function tampilkanKode(r) {
    A.dialog('Kode aktivasi', h('div', h('p', 'Kirim ke pemilik akun secara pribadi. Kode ini hanya tampil sekali dan berlaku ' + r.jam + ' jam.'),
      h('p', 'Username: ', h('b', r.username)), h('code.kunci', r.kode)));
  }

  function formAkun(u) {
    var nama = h('input', { required: true, maxlength: 40, value: u ? u.nama : '' });
    var user = h('input', { required: true, maxlength: 24, autocapitalize: 'none', spellcheck: 'false' });
    var role = A.pilihan({ required: true }, ROLE, u ? u.role : 'stafftoko');
    // Staff Homestay memegang satu homestay saja
    var lokasi = A.pilihan({}, [['', 'Pilih lokasi'], ['toko', 'Homestay lokasi toko'], ['gym', 'Homestay lokasi gym']], u ? u.lokasi || '' : '');
    var kolomLokasi = A.kolom('Lokasi homestay', lokasi, 'Staff ini hanya melihat kamar dan tamu homestay di lokasi ini.');
    // Akses tambahan: peran staff lain yang ikut dipegang (misalnya Staff Homestay juga Staff Gym)
    var STAFF = [['stafftoko', 'Staff Toko'], ['staffgym', 'Staff Gym'], ['staffhomestay', 'Staff Homestay']], cek = {};
    var daftarAkses = h('div.akses-tambahan', STAFF.map(function (x) {
      cek[x[0]] = h('input', { type: 'checkbox', value: x[0] });
      cek[x[0]].checked = !!u && (u.akses || []).indexOf(x[0]) !== -1;
      cek[x[0]].addEventListener('change', atur);
      return h('label.centang', { 'data-peran': x[0] }, cek[x[0]], x[1]);
    }));
    var kolomAkses = h('div.kolom', h('span', 'Akses tambahan (boleh kosong)'), daftarAkses,
      h('small', 'Centang kalau orang ini juga bertugas di bagian lain. Menu bagian itu ikut terbuka di akunnya. Staff Toko atau Staff Gym yang juga melayani tamu homestay: centang Staff Homestay, lalu pilih lokasinya.'));
    // Admin: usaha yang dipegang (bawaan ketiganya). Menu dan fiturnya tetap sama, hanya untuk usaha yang dicentang.
    // Homestay dipilih per lokasi (seperti Staff Homestay): keduanya dicentang = kedua homestay
    var USAHA = [['toko', 'Toko Tri Putri'], ['gym', 'The Central Gym'], ['hs-toko', 'Tri Putri Homestay lokasi toko'], ['hs-gym', 'Tri Putri Homestay lokasi gym']], cekUnit = {};
    var awalAdmin = !u || u.role !== 'admin', unitLama = (u && u.unit) || [];
    var pegangAwal = function (k) {
      if (awalAdmin || !unitLama.length) return true;
      if (k === 'hs-toko' || k === 'hs-gym') return unitLama.indexOf('homestay') !== -1 && (!u.lokasi || u.lokasi === k.slice(3));
      return unitLama.indexOf(k) !== -1;
    };
    var daftarUnit = h('div.akses-tambahan.unit-admin', USAHA.map(function (x) {
      cekUnit[x[0]] = h('input', { type: 'checkbox', value: x[0] });
      cekUnit[x[0]].checked = pegangAwal(x[0]);
      return h('label.centang', { 'data-unit': x[0] }, cekUnit[x[0]], x[1]);
    }));
    var kolomUnit = h('div.kolom', h('span', 'Usaha yang dipegang admin ini'), daftarUnit,
      h('small', 'Admin hanya melihat menu, laporan, dan biaya usaha yang dicentang. Admin yang memegang satu homestay hanya mengurus kamar dan tamu lokasi itu; laporan dan biaya homestay (gabungan kedua lokasi) serta Pengaturan Homestay hanya untuk admin yang memegang kedua homestay. Biaya bersama (umum) dan laba gabungan hanya untuk admin yang memegang semuanya.'));
    function atur() {
      var staff = role.value.indexOf('staff') === 0;
      kolomAkses.hidden = !staff;
      STAFF.forEach(function (x) {
        var lbl = daftarAkses.querySelector('[data-peran="' + x[0] + '"]');
        lbl.hidden = x[0] === role.value;
        if (lbl.hidden || !staff) cek[x[0]].checked = false;
      });
      kolomLokasi.hidden = !(role.value === 'staffhomestay' || cek.staffhomestay.checked); lokasi.required = !kolomLokasi.hidden;
      kolomUnit.hidden = role.value !== 'admin';
    }
    role.addEventListener('change', atur); atur();
    var aktif = h('input', { type: 'checkbox' });
    aktif.checked = !u || u.aktif;
    var d = A.dialog(u ? 'Ubah ' + u.username : 'Tambah akun', A.form([
      A.kolom('Nama', nama), !u && A.kolom('Username', user, 'Huruf kecil, angka, titik, atau garis bawah. Tidak bisa diubah lagi.'),
      A.kolom('Peran utama', role), kolomAkses, kolomUnit, kolomLokasi, u && h('label.centang', aktif, 'Akun aktif'),
      u && h('p.redup', 'Kalau disimpan, orang ini harus masuk lagi di semua perangkatnya.')
    ], 'Simpan', function () {
      var akses = STAFF.map(function (x) { return x[0]; }).filter(function (p) { return cek[p].checked; });
      var hsT = cekUnit['hs-toko'].checked, hsG = cekUnit['hs-gym'].checked;
      var unit = ['toko', 'gym'].filter(function (p) { return cekUnit[p].checked; }).concat(hsT || hsG ? ['homestay'] : []);
      if (role.value === 'admin' && !unit.length) throw new Error('Centang minimal satu usaha untuk admin ini.');
      // Admin: lokasi = homestay yang dipegang ('' = kedua lokasi)
      var lokasiKirim = role.value === 'admin' ? (hsT && !hsG ? 'toko' : hsG && !hsT ? 'gym' : '') : kolomLokasi.hidden ? '' : lokasi.value;
      return A.api(u ? 'ubahAkun' : 'buatAkun', { id: u && u.id, nama: nama.value, username: user.value, role: role.value, aktif: aktif.checked,
        lokasi: lokasiKirim, akses: akses, unit: role.value === 'admin' ? unit : undefined })
        .then(function (r) { d.close(); segarkan(); if (r.kode) tampilkanKode(r); else A.pesan('Tersimpan.'); });
    }));
  }

  function resetAkun(u) {
    var d = A.dialog('Reset ' + u.username, A.form([
      h('p', 'Password dan verifikasi 2 langkahnya dihapus, dan semua perangkatnya dikeluarkan. Anda akan mendapat kode aktivasi baru.')
    ], 'Reset akun', function () {
      return A.api('resetAkun', { id: u.id }).then(function (r) { d.close(); segarkan(); tampilkanKode(r); });
    }, 'bahaya'));
  }

  /** Mengaktifkan lagi akun yang dinonaktifkan (misalnya staff kembali bekerja). Peran, lokasi, dan akses lamanya dipakai lagi. */
  function aktifkanLagi(u) {
    var baru = h('input', { type: 'checkbox' });
    baru.checked = true;
    var d = A.dialog('Aktifkan lagi ' + u.nama + '?', A.form([
      h('p', u.username + ' · ' + (u.peranNama || u.roleNama) + (u.lokasi ? ' · homestay lokasi ' + u.lokasi : '') + '. Peran, lokasi, dan akses tambahannya sama seperti dulu; bisa diubah setelah ini.'),
      h('label.centang', baru, 'Buat kode aktivasi baru (password lama tidak berlaku lagi). Disarankan kalau sudah lama tidak bekerja.')
    ], 'Aktifkan lagi', function () {
      return A.api('ubahAkun', { id: u.id, nama: u.nama, role: u.role, aktif: true, lokasi: u.lokasi, akses: u.akses || [] }).then(function () {
        if (!baru.checked) { d.close(); A.pesan(u.nama + ' aktif lagi.'); segarkan(); return; }
        return A.api('resetAkun', { id: u.id }).then(function (r) { d.close(); segarkan(); tampilkanKode(r); });
      });
    }));
  }

  var NAMA_PERAN = { superadmin: 'Superadmin', admin: 'Admin', stafftoko: 'Staff Toko', staffgym: 'Staff Gym', staffhomestay: 'Staff Homestay' };
  var NAMA_UNIT = { toko: 'Toko', gym: 'Gym', homestay: 'Homestay' };
  /** Lencana usaha untuk admin yang tidak memegang ketiga usaha. */
  var lencanaUnit = function (role, unit) {
    return role === 'admin' && unit && unit.length && unit.length < 3 && h('span.peran.usaha', 'Usaha: ' + unit.map(function (x) { return NAMA_UNIT[x] || x; }).join(' + '));
  };
  P.akun = { nama: 'Kelola Akun', label: 'Kelola akun', grup: 'Sistem', urut: 70, role: ['superadmin'], isi: function () {
    return A.api('daftarAkun').then(function (r) {
      // Akun nonaktif (misalnya staff yang sudah keluar) disembunyikan dari daftar utama, tapi bisa dibuka dan diaktifkan lagi
      var aktif = r.akun.filter(function (u) { return u.aktif; }).length, mati = r.akun.length - aktif;
      var tab = A.pilihTombol('akun-tab', [['aktif', 'Aktif (' + aktif + ')'], ['mati', 'Nonaktif (' + mati + ')']], 'aktif', function () { daftar.segarkan(); });
      tab.classList.add('pil');
      var daftar = A.daftarCari({ data: r.akun, per: 15, alat: mati > 0 && tab, placeholder: 'Cari nama, username, atau role', saring: function (u) { return u.aktif === (tab.nilai() === 'aktif'); },
        kosong: 'Tidak ada akun di sini.', cari: function (u) { return u.nama + ' ' + u.username + ' ' + (u.peranNama || u.roleNama); }, baris: function (u) {
          var status = !u.aktif ? ['Nonaktif', 'mati'] : u.terkunci ? ['Terkunci sementara', 'awas'] : u.status === 'menunggu' ? ['Menunggu aktivasi', 'awas'] :
            u.status === 'kedaluwarsa' ? ['Kode kedaluwarsa', 'awas'] : ['Aktif', 'baik'];
          var tanpaLokasi = (u.role === 'staffhomestay' || (u.akses || []).indexOf('staffhomestay') !== -1) && !u.lokasi;
          if (tanpaLokasi) status = ['Lokasi belum diatur', 'awas'];
          var peran = [u.role].concat((u.akses || []).filter(function (x) { return x !== u.role; }));
          var inisial = u.nama.split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
          return h('li.akun-baris' + (u.aktif ? '' : '.mati'), h('span.avatar.peran-' + u.role, { 'aria-hidden': 'true' }, inisial),
            h('div.akun-info', h('b', u.nama, u.id === A.user.id && h('span.asal-tamu', '(Anda)')), h('span.redup', u.username),
              h('span.peran-daftar', peran.map(function (p) { return h('span.peran.peran-' + p, NAMA_PERAN[p] || p); }), lencanaUnit(u.role, u.unit), u.lokasi && h('span.peran.lokasi', 'Homestay lokasi ' + u.lokasi)),
              h('span.redup.kecil', 'Terakhir masuk: ' + A.waktu(u.loginAkhir))),
          h('span.tanda.status-akun.' + status[1], status[0]),
          u.id !== A.user.id && (u.aktif ? h('div.aksi', h('button', { type: 'button', onclick: function () { formAkun(u); } }, 'Ubah'),
            h('button', { type: 'button', onclick: function () { resetAkun(u); } }, 'Reset'))
            : h('div.aksi', h('button.utama', { type: 'button', onclick: function () { aktifkanLagi(u); } }, 'Aktifkan lagi'),
              h('button', { type: 'button', onclick: function () { formAkun(u); } }, 'Ubah'))));
        } });
      var menunggu = r.akun.filter(function (u) { return u.aktif && (u.status === 'menunggu' || u.status === 'kedaluwarsa'); }).length;
      var angka = function (n, label, kelas) { return h('div.angka-tamu' + (kelas && n ? '.' + kelas : ''), h('b', String(n)), h('span', label)); };
      return h('div.sempit.halaman-akun',
        h('div.tamu-atas.akun-atas', h('div.tamu-ringkas.tiga', angka(aktif, 'akun aktif'), angka(menunggu, 'menunggu aktivasi', 'awas'), angka(mati, 'nonaktif')),
          h('button.utama', { type: 'button', onclick: function () { formAkun(); } }, '+ Tambah akun')),
        daftar);
    });
  } };

  // ---------- Log ----------
  // Kategori log menurut kode kejadian; kejadian keamanan penting ditandai
  var KATEGORI_LOG = [['akun', 'Akun & keamanan', 'perisai'], ['toko', 'Toko', 'toko'], ['gym', 'Gym', 'gym'], ['homestay', 'Homestay', 'rumah'], ['uang', 'Keuangan', 'uang'], ['sistem', 'Sistem', 'atur']];
  var kategoriLog = function (a) {
    if (/^TOKO_/.test(a)) return 'toko';
    if (/^GYM_/.test(a)) return 'gym';
    if (/^(HS_|RENTAL_)/.test(a)) return 'homestay';
    if (/^(KAS_|BIAYA_)/.test(a)) return 'uang';
    if (/^(MASUK|KELUAR|GAGAL_MASUK|AKUN_TERKUNCI|AKTIVASI|BUAT_AKUN|UBAH_AKUN|RESET_AKUN|GANTI_|KELUARKAN_|PULIHKAN_|AKTIFKAN_2|MATIKAN_2)/.test(a)) return 'akun';
    return 'sistem';
  };
  var PENTING = /^(GAGAL_MASUK|AKUN_TERKUNCI|PULIHKAN_SUPERADMIN|KOSONGKAN_LATIHAN|TOKO_BUKA_ULANG|GYM_BUKA_ULANG)/;
  var judulLog = function (a) { var t = a.replace(/^(TOKO|GYM|HS|RENTAL|KAS|BIAYA)_/, '').replace(/_/g, ' ').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
  P.log = { nama: 'Log Aktivitas', label: 'Log aktivitas', grup: 'Sistem', urut: 71, role: ['superadmin'], isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', 'aria-label': 'Bulan', onchange: function () { muat(bulan.value); } }), data = null;
    var unduh = h('button', { type: 'button', onclick: function () {
      if (!data) return;
      A.unduhCsv('Log-Tri-Putri-' + data.bulan + '.csv', [['Waktu', 'Akun', 'Kategori', 'Kejadian', 'Rincian']].concat(data.log.slice().reverse().map(function (x) {
        var k = KATEGORI_LOG.filter(function (y) { return y[0] === kategoriLog(x.aksi); })[0];
        return [x.waktu, x.username, k[1], x.aksi, x.rincian];
      })));
    } }, 'Unduh CSV');
    var urutan = 0;
    function muat(b) {
      var giliran = ++urutan; data = null;
      A.ganti(wadah, A.tandaMuat('Memuat ' + (b ? A.namaBulan(b) : 'bulan ini') + '…'), A.memuat(4));
      return A.api('lihatLog', b ? { bulan: b } : {}).then(function (r) {
        if (giliran !== urutan) return; // bulan sudah diganti lagi
        data = r; bulan.value = r.bulan;
        var hitung = {}; r.log.forEach(function (x) { var k = kategoriLog(x.aksi); hitung[k] = (hitung[k] || 0) + 1; });
        var penting = r.log.filter(function (x) { return PENTING.test(x.aksi); }).length;
        var pilihan = [['', 'Semua (' + r.log.length + ')']].concat(KATEGORI_LOG.filter(function (k) { return hitung[k[0]]; }).map(function (k) { return [k[0], k[1] + ' (' + hitung[k[0]] + ')']; }));
        if (penting) pilihan.push(['penting', 'Penting (' + penting + ')']);
        var saring = A.pilihTombol('log-saring', pilihan, '', function () { daftar.segarkan(); });
        saring.classList.add('pil');
        var daftar = A.daftarCari({ data: r.log, kelas: 'ul.daftar.log-daftar', per: 25, alat: saring, cariMin: 1, placeholder: 'Cari kejadian, akun, atau rincian', kosong: 'Tidak ada catatan di sini.',
          saring: function (x) { var v = saring.nilai(); return !v || (v === 'penting' ? PENTING.test(x.aksi) : kategoriLog(x.aksi) === v); },
          cari: function (x) { return x.aksi.replace(/_/g, ' ') + ' ' + x.username + ' ' + x.rincian + ' ' + A.waktu(x.waktu); }, baris: function (x) {
            var k = kategoriLog(x.aksi), ikon = KATEGORI_LOG.filter(function (y) { return y[0] === k; })[0][2], p = PENTING.test(x.aksi);
            return h('li.log-baris' + (p ? '.penting' : ''), h('span.avatar.log-' + k, { 'aria-hidden': 'true' }, A.ikon(ikon)),
              h('div.tamu-info', h('b.kejadian', judulLog(x.aksi), p && h('span.tanda.habis', 'Penting')), x.rincian && h('span', x.rincian),
                h('span.redup.kecil', A.waktu(x.waktu) + ' · ' + x.username)));
          } });
        A.ganti(wadah,
          h('div.tamu-atas.log-atas', h('div.tamu-ringkas.tiga',
            h('div.angka-tamu', h('b', String(r.total)), h('span', 'catatan ' + A.namaBulan(r.bulan))),
            h('div.angka-tamu', h('b', String(hitung.akun || 0)), h('span', 'akun & keamanan')),
            h('div.angka-tamu' + (penting ? '.merah' : ''), h('b', String(penting)), h('span', 'kejadian penting'))),
            (r.arsip || r.total > 300) && h('p.redup.kecil', (r.arsip ? 'Dibuka dari arsip. ' : '') + (r.total > 300 ? 'Yang tampil 300 catatan terbaru.' : ''))),
          daftar);
      }).catch(function (e) { if (giliran === urutan) A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return h('div.sempit.halaman-log', h('div.alat-laporan', A.kolom('Bulan', bulan), h('div.alat-tombol', unduh)), wadah);
  } };

  // ---------- Arsip ----------
  P.arsip = { nama: 'Arsip & Backup', label: 'Arsip & backup', grup: 'Sistem', urut: 72, role: ['superadmin'], isi: function () {
    return A.api('daftarArsip').then(function (r) {
      var tombol = function (teks, aksi, beres) {
        return A.form([], teks, function () { return A.api(aksi).then(function (x) { A.pesan(beres(x)); segarkan(); }); });
      };
      // Jadwal otomatis berikutnya (hari ini menurut waktu Lombok)
      var kini = new Date(Date.now() + 8 * 3600000), y = kini.getUTCFullYear(), m = kini.getUTCMonth(), t = kini.getUTCDate();
      var isoTgl = function (d) { return d.toISOString().slice(0, 10); };
      var arsipBerikut = new Date(Date.UTC(y, t < r.tanggal ? m : m + 1, r.tanggal));
      var mingguBerikut = new Date(Date.UTC(y, m, t + ((7 - kini.getUTCDay()) % 7 || 7)));
      var jadwal = function (ikon, judul, isi) { return h('div.jadwal-baris', h('span.avatar.log-sistem', { 'aria-hidden': 'true' }, A.ikon(ikon)), h('div', h('b', judul), h('span.redup', isi))); };
      return h('div.sempit.halaman-arsip',
        h('div.tamu-atas.arsip-atas',
          jadwal('kotak', 'Arsip otomatis', 'Setiap tanggal ' + r.tanggal + ', bulan yang sudah lewat dipindah ke file arsip. Berikutnya: ' + A.tglPanjang(isoTgl(arsipBerikut)) + '.'),
          jadwal('jam', 'Backup otomatis', 'Setiap Minggu, salinan database disimpan di Drive: 8 terbaru, ditambah backup pertama tiap bulan selama 24 bulan. Berikutnya: ' + A.tglPanjang(isoTgl(mingguBerikut)) + '.')),
        h('div.riwayat-grid.dua-kolom',
          h('section.kartu-ringkas.arsip', h('h3', 'Arsip'),
            h('p', r.siap.length ? 'Siap diarsip: ' + r.siap.map(A.namaBulan).join(', ') + '.' : 'Semua bulan yang sudah lewat sudah diarsip.'),
            r.siap.length > 0 ? tombol('Arsipkan sekarang', 'arsipkan', function (x) { return x.hasil.length + ' bulan diarsip.'; }) : h('span.tanda.baik', 'Beres')),
          h('section.kartu-ringkas.arsip', h('h3', 'Backup'), h('p', 'Buat salinan database sekarang, misalnya sebelum perubahan besar.'),
            tombol('Backup sekarang', 'backup', function (x) { return x.nama + ' dibuat.'; }))),
        hitungUlangRekap(r.arsip),
        h('h2.subjudul', 'Bulan yang sudah diarsip (' + r.arsip.length + ')'),
        r.arsip.length ? h('ul.daftar.daftar-arsip', r.arsip.map(function (x) {
          return h('li.tamu-baris', h('span.avatar.log-sistem', { 'aria-hidden': 'true' }, x.bulan.slice(5, 7)),
            h('div.tamu-info', h('b', A.namaBulan(x.bulan)), h('span.redup', x.jumlah + ' baris · diarsip ' + A.waktu(x.dibuat))));
        })) : h('p.redup', 'Belum ada. Arsip pertama berjalan otomatis tanggal ' + r.tanggal + ' bulan depan.'),
        kosongkanLatihan(r.arsip.length > 0));
    });
  } };

  /**
   * Hitung ulang rekap laporan dari catatan asli (database utama + arsip). Dipakai kalau angka laporan diragukan, atau setelah
   * pembaruan aplikasi yang mengubah cara menghitung. Semua bulan diproses satu per satu.
   */
  function hitungUlangRekap(arsip) {
    var pilih = A.pilihan({ 'aria-label': 'Bulan' }, [['semua', 'Semua bulan (' + (arsip.length + 1) + ')']].concat(
      arsip.map(function (x) { return x.bulan; }).concat([]).sort().reverse().map(function (b) { return [b, A.namaBulan(b)]; })), 'semua');
    var hasil = h('div.hasil-rekap', { 'aria-live': 'polite' });
    return h('section.kartu-ringkas.rekap-ulang', h('h3', 'Hitung ulang rekap laporan'),
      h('p.redup', 'Angka laporan dihitung ulang dari catatan aslinya. Pakai kalau angka laporan diragukan, atau setelah pembaruan aplikasi yang mengubah cara menghitung. Catatan transaksi tidak berubah.'),
      A.form([A.kolom('Bulan', pilih)], 'Hitung ulang', function () {
        return A.api('daftarRekap').then(function (d) {
          var daftar = pilih.value === 'semua' ? d.bulan : [pilih.value], ubah = [], i = 0;
          var satu = function () {
            if (i >= daftar.length) return;
            A.ganti(hasil, A.tandaMuat('Menghitung ' + A.namaBulan(daftar[i]) + ' (' + (i + 1) + ' dari ' + daftar.length + ')…'));
            return A.api('hitungUlangRekap', { bulan: daftar[i++] }).then(function (x) { if (x.berubah.length) ubah.push(x); return satu(); });
          };
          return Promise.resolve(satu()).then(function () {
            A.ganti(hasil, ubah.length ? h('div', h('p', h('b', ubah.length + ' bulan diperbaiki:')), h('ul', ubah.map(function (x) {
              return h('li', A.namaBulan(x.bulan) + ': ' + x.berubah.map(function (y) { return y.unit + ' ' + y.kunci + ' ' + A.rp(y.lama) + ' → ' + A.rp(y.baru); }).join(', '));
            }))) : h('p', h('span.tanda.baik', 'Cocok'), ' ' + daftar.length + ' bulan sudah sesuai dengan catatan aslinya.'));
          });
        });
      }), hasil);
  }

  /**
   * Zona berbahaya: kosongkan data latihan (pengaturan tetap; hanya sebelum arsip pertama) atau reboot (semua kecuali akun).
   * sudahArsip: arsip bulanan sudah pernah berjalan, jadi hanya reboot yang tersedia.
   */
  function kosongkanLatihan(sudahArsip) {
    var jenis = A.pilihTombol('jenis-kosong', (sudahArsip ? [] : [['data', 'Data transaksi saja']]).concat([['semua', 'Reboot: semua kecuali akun']]), sudahArsip ? 'semua' : 'data', gambar);
    var ketik = h('input', { required: true, maxlength: 20, autocomplete: 'off', autocapitalize: 'characters' });
    var info = h('div'), label = h('span');
    function gambar() {
      var semua = jenis.nilai() === 'semua';
      ketik.placeholder = semua ? 'REBOOT' : 'KOSONGKAN'; ketik.value = ''; label.textContent = 'Ketik ' + ketik.placeholder + ' untuk melanjutkan';
      A.ganti(info, semua ? h('ul',
          h('li', h('b', 'Dipindah ke file LATIHAN di Drive: '), 'semua catatan dan riwayat toko, gym, dan homestay (termasuk member, bon, tamu, tutup kasir, biaya, rekap, lonceng), daftar arsip bulanan, daftar foto, dan SEMUA pengaturan usaha: harga, stok galon dan minuman, paket gym, mitra, kamar, motor, layanan, kop formulir, bank, jam closing, kategori biaya.'),
          h('li', h('b', 'Tetap: '), 'daftar akun (user, password, peran, perangkat), log keamanan, email teknis, dan batas angka.'),
          h('li', 'Setelah reboot, pengaturan kembali ke bawaan aplikasi dan diisi ulang dari awal.'))
        : h('ul',
          h('li', h('b', 'Dipindah ke file LATIHAN di Drive: '), 'semua catatan toko, tutup kasir, bon, supplier, kunjungan dan member gym, penjualan minuman, tamu homestay, pembayaran, biaya, opname, rekap, dan pemberitahuan lonceng.'),
          h('li', h('b', 'Tetap: '), 'akun, harga, stok, kamar, paket, layanan, foto, dan log.')));
    }
    gambar();
    var kolom = h('label.kolom', label, ketik);
    return h('section.kartu.latihan', h('p.zona-bahaya', 'Zona berbahaya'), h('h2', 'Kosongkan data / reboot aplikasi'),
      h('p', 'Untuk memulai dari nol, misalnya setelah staff selesai mencoba aplikasi.'),
      A.kolom('Yang dikosongkan', jenis), info,
      h('p.redup', 'Database dibackup otomatis dulu, dan semua yang dipindah tersimpan di file LATIHAN (folder TRI PUTRI/Arsip/Latihan).' + (sudahArsip ? ' Arsip bulanan sudah pernah berjalan, jadi hanya reboot yang tersedia.' : '')),
      A.form([kolom], 'Kosongkan sekarang', function () {
        var semua = jenis.nilai() === 'semua';
        return A.api('kosongkanLatihan', { konfirmasi: ketik.value, semua: semua }).then(function (x) {
          A.dialog(semua ? 'Aplikasi sudah di-reboot' : 'Data latihan sudah dikosongkan', h('div', h('p', x.total + ' baris dipindah ke file ' + x.file + ' (folder TRI PUTRI/Arsip/Latihan).'),
            h('p', h('b', 'Langkah berikutnya:')), h('ol', semua ? [
              h('li', 'Pengaturan Toko: galon, bank, kasir & WhatsApp, uang kasir awal.'),
              h('li', 'Pengaturan Gym: paket dan harga, minuman, mitra, jam closing, uang laci gym awal.'),
              h('li', 'Pengaturan Homestay: kamar (dan fotonya), motor, layanan, kop formulir, jam check-out.'),
              h('li', 'Biaya Operasional: kategori biaya kalau perlu.'),
              h('li', 'Lalu masukkan data awal: bon lama, member aktif, tamu yang sedang menginap.')
            ] : [
              h('li', 'Stok Galon dan Stok Minuman: hitung ulang lalu isi lewat Opname.'),
              h('li', 'Pengaturan Toko: isi uang kasir awal. Pengaturan Gym (tab Jam closing): isi uang laci gym awal.'),
              h('li', 'Bon Pelanggan: tambah bon lama yang belum lunas.'),
              h('li', 'Gym: daftarkan ulang member yang masih aktif.'),
              h('li', 'Homestay: masukkan tamu yang sedang menginap dan pesanan yang sudah ada.')])));
          segarkan();
        });
      }, 'bahaya'));
  }

  /** Hasil email teknis terakhir: kegagalan mengirim email harus kelihatan di aplikasi (tidak bisa diberitahukan lewat email). */
  function statusEmail(x) {
    if (!x) return h('p.redup.status-email', 'Belum ada email teknis yang dikirim. Email hanya dikirim kalau ada masalah, atau saat Anda menekan Kirim email uji.');
    return h('p.status-email' + (x.ok ? '.redup' : '.galat'), x.ok ? 'Email terakhir terkirim ' + A.waktuMs(x.w) + ': "' + x.j + '" ke ' + x.ke + '.'
      : 'Email terakhir GAGAL ' + A.waktuMs(x.w) + ' ("' + x.j + '" ke ' + x.ke + '): ' + x.e);
  }

  /** Pengaturan Sistem (superadmin): email teknis, keadaan pemicu otomatis dan Drive, batas angka yang dulu tertanam di kode. */
  P.sistem = { nama: 'Pengaturan Sistem', label: 'Pengaturan sistem', grup: 'Sistem', urut: 74, role: ['superadmin'], isi: function () {
    return A.api('sistemAtur').then(function (d) {
      // Diperiksa aplikasi (pesan bahasa Indonesia), bukan pemeriksaan bawaan browser
      var email = h('input', { type: 'text', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', maxlength: 120, autocomplete: 'off', value: d.emailTeknis, placeholder: d.emailPemilik || 'nama@contoh.com' });
      var bagianEmail = h('section.kartu-ringkas.sistem-email', h('h3', A.ikon('perisai'), 'Email pemberitahuan teknis'),
        h('p.redup', 'Hal teknis dikirim ke email ini, bukan ke lonceng: Drive hampir penuh, backup atau arsip tidak berjalan, pemicu otomatis gagal, dan isi data yang berubah di luar aplikasi. Dicek sekali sehari; email dikirim kalau ada masalah, diulang 3 hari sekali selama belum beres, dan sekali saat normal kembali.'),
        A.form([A.kolom('Alamat email', email, d.emailPemilik ? 'Kosongkan untuk memakai email pemilik akun Google (' + d.emailPemilik + ').' : '')], 'Simpan email', function () {
          return A.api('sistemSimpan', { emailTeknis: email.value }).then(function () { A.pesan('Email teknis disimpan.'); segarkan(); });
        }),
        h('button', { type: 'button', onclick: function (e) {
          var b = e.currentTarget; b.disabled = true;
          // Alamat yang sedang diketik ikut diuji walaupun belum disimpan
          A.api('sistemUjiEmail', { ke: email.value.trim() }).then(function (x) {
            A.dialog('Email uji terkirim', h('div', h('p', 'Google sudah menerima email uji ke ', h('b', x.ke), '. Biasanya sampai dalam 1–2 menit. Periksa kotak masuk, folder Spam, dan tab Promosi/Pembaruan.'),
              email.value.trim() && email.value.trim().toLowerCase() !== d.emailTeknis && h('p.awas-teks', 'Alamat ini belum disimpan. Tekan Simpan email supaya pemberitahuan teknis dikirim ke sini.'),
              x.sisaKuota !== null && x.sisaKuota !== undefined && h('p.redup', 'Sisa kuota email Google hari ini: ' + x.sisaKuota + '.')));
            segarkan();
          }, function (er) { A.dialog('Email uji gagal', h('p.galat', er.message)); segarkan(); }).then(function () { b.disabled = false; });
        } }, 'Kirim email uji'),
        statusEmail(d.emailTerakhir));
      var lama = function (ms) { return ms ? A.waktuMs(ms) : 'belum pernah'; };
      var bagianStatus = h('section.kartu-ringkas.sistem-status', h('h3', A.ikon('jam'), 'Berjalan otomatis'),
        h('ul.daftar.cek-daftar', d.kesehatan.map(function (p) {
          var masalah = !p.terpasang || !!p.galat;
          return h('li.cek-baris' + (masalah ? '.gagal' : ''), h('span.cek-ikon', { 'aria-hidden': 'true' }, masalah ? '!' : '✓'),
            h('div.tamu-info', h('b', p.nama), h('span.redup', !p.terpasang ? 'Tidak terpasang. Jalankan setup di Apps Script.' : 'Terakhir berhasil: ' + lama(p.terakhirOk)),
              p.galat && h('span.cek-pesan', 'Gagal terakhir ' + A.waktuMs(p.terakhirGagal) + ': ' + p.galat)));
        })),
        d.drive && d.drive.batas > 0 && h('div.ruang-drive', h('div.baris-hasil', h('span', 'Ruang Google Drive'), h('b', String(d.drive.persen).replace('.', ',') + '% terpakai')),
          h('span.isian-kamar', { role: 'img', 'aria-label': d.drive.persen + '% terpakai' }, h('span.isian-batang', { 'data-persen': String(Math.min(100, Math.round(d.drive.persen / 5) * 5)) })),
          h('span.redup.kecil', (Math.round(d.drive.pakai / 1e8) / 10).toString().replace('.', ',') + ' dari ' + (Math.round(d.drive.batas / 1e8) / 10).toString().replace('.', ',') + ' GB. Email teknis dikirim di 85% dan 95%.')));
      // Batas angka
      var LABEL = { kasMaks: ['Pengeluaran kas paling banyak (Rp)', 'Per catatan. Yang lebih besar dicatat admin di Biaya Operasional.'],
        kamarMaks: ['Jumlah kamar paling banyak', 'Kamar homestay di Pengaturan Homestay.'], layananMaks: ['Jumlah layanan homestay paling banyak', 'Layanan tambahan (laundry, sewa, dll.).'],
        extendMaks: ['Extend paling banyak (malam)', 'Sekali extend.'], bonusAdmin: ['Bonus member oleh admin (hari)', 'Hari gratis yang bisa diberikan saat daftar atau perpanjang.'],
        bonusStaff: ['Bonus member oleh staff (hari)', 'Lebih dari ini harus admin.'] };
      var isian = {};
      var kolom = Object.keys(LABEL).map(function (k) {
        isian[k] = k === 'kasMaks' ? A.uang({ required: true }, d.batas[k]) : h('input', { type: 'number', required: true, min: d.rentang[k][0], max: d.rentang[k][1], inputmode: 'numeric', value: d.batas[k] });
        return A.kolom(LABEL[k][0], isian[k], LABEL[k][1] + (d.batas[k] !== d.bawaan[k] ? ' Bawaan: ' + (k === 'kasMaks' ? A.rp(d.bawaan[k]) : d.bawaan[k]) + '.' : ''));
      });
      var bagianBatas = h('section.kartu-ringkas.sistem-batas', h('h3', A.ikon('atur'), 'Batas angka'),
        h('p.redup', 'Batas pengaman supaya salah ketik tidak tersimpan. Naikkan kalau usaha bertambah besar atau harga naik.'),
        A.form([h('div.dua-kolom', kolom)], 'Simpan batas', function () {
          var b = {}; Object.keys(isian).forEach(function (k) { b[k] = k === 'kasMaks' ? isian[k].nilai() : Number(isian[k].value); });
          return A.api('sistemSimpan', { batas: b }).then(function () { A.pesan('Batas disimpan. Berlaku setelah aplikasi dimuat ulang di perangkat lain.'); segarkan(); });
        }));
      return h('div.sempit.halaman-sistem', bagianEmail, bagianStatus, bagianBatas);
    });
  } };

  P.keamanan = { nama: 'Cek Keamanan', label: 'Cek keamanan', grup: 'Sistem', urut: 73, role: ['superadmin'], isi: function () {
    // Penjelasan dan kelompok tiap pemeriksaan (dicocokkan dari judulnya)
    var INFO = [
      [/Folder Drive/, 'drive', 'Folder aplikasi di Google Drive tidak dibagikan ke siapa pun, jadi hanya pemilik akun Google yang bisa membukanya.', 'Buka Drive, klik kanan folder TRI PUTRI, Bagikan, lalu hapus orang lain dan setel akses umum ke Dibatasi.'],
      [/Database/, 'drive', 'File database (Sheets) tidak dibagikan. Semua akses lewat aplikasi, yang memeriksa hak setiap akun.', 'Buka file database di Drive, Bagikan, hapus orang lain dan setel akses umum ke Dibatasi.'],
      [/Log aktivitas/, 'utuh', 'Tidak ada catatan log yang dihapus atau diubah langsung di Sheets: setiap baris dikunci dengan sidik digital yang bersambung ke baris sebelumnya.', 'Ada yang mengubah sheet Log langsung. Periksa riwayat versi file database di Google Sheets.'],
      [/arsip/i, 'utuh', 'File arsip (12 bulan terbaru) masih sama seperti saat diarsip: sidik digitalnya cocok.', 'Ada file arsip yang berubah. Periksa riwayat versi file arsip itu di Drive.'],
      [/Superadmin memakai/, 'akun', 'Superadmin wajib memakai kode dari aplikasi autentikator setiap masuk.', 'Superadmin masuk lalu buka Akun Saya, Verifikasi 2 langkah.'],
      [/Admin memakai/, 'akun', 'Akun admin memakai verifikasi 2 langkah (sangat disarankan, karena admin bisa membuka ulang tutup kasir dan melihat laporan).', 'Minta admin mengaktifkannya di Akun Saya, Verifikasi 2 langkah.'],
      [/Jumlah superadmin/, 'akun', 'Paling banyak 2 akun superadmin, supaya akses penuh tidak tersebar.', 'Periksa Kelola Akun dan nonaktifkan superadmin yang tidak dipakai.'],
      [/Pemicu otomatis/, 'otomatis', 'Arsip bulanan, backup mingguan, email rekap, dan pengingat terpasang dan berhasil berjalan sesuai jadwal.', 'Buka editor Apps Script, jalankan setup, lalu setujui izinnya. Rincian ada di menu Pengaturan Sistem.'],
      [/Arsip bulanan tepat/, 'otomatis', 'Bulan yang sudah lewat sudah dipindah ke file arsip tepat waktu.', 'Buka Arsip & Backup lalu tekan Arsipkan sekarang.'],
      [/Ruang Google Drive/, 'drive', 'Ruang Google Drive akun pemilik masih cukup (di bawah 85%).', 'Kosongkan sampah Drive dan Gmail, hapus file yang tidak dipakai, atau tambah penyimpanan Google One.'],
      [/Setup sesuai/, 'otomatis', 'Fungsi setup sudah dijalankan untuk kode yang terpasang, jadi kolom data di Sheets sesuai.', 'Buka editor Apps Script, pilih fungsi setup, lalu klik Jalankan.'],
      [/Email teknis bisa/, 'perisai', 'Email teknis terakhir berhasil dikirim Google ke alamat di Pengaturan Sistem.', 'Buka Pengaturan Sistem, periksa alamatnya, lalu tekan Kirim email uji untuk melihat pesan dari Google.']
    ];
    var KELOMPOK = [['drive', 'Data di Google Drive', 'kotak'], ['utuh', 'Keutuhan data', 'perisai'], ['akun', 'Akun', 'akun'], ['otomatis', 'Berjalan otomatis', 'jam'], ['lain', 'Lainnya', 'atur']];
    return A.api('cekKeamanan').then(function (r) {
      var hasil = r.hasil.map(function (x) { var i = INFO.filter(function (y) { return y[0].test(x.judul); })[0]; return { x: x, kel: i ? i[1] : 'lain', arti: i ? i[2] : '', saran: i ? i[3] : '' }; });
      var n = hasil.filter(function (y) { return !y.x.ok; }).length;
      var baris = function (y) {
        return h('li.cek-baris' + (y.x.ok ? '' : '.gagal'), h('span.cek-ikon', { 'aria-hidden': 'true' }, y.x.ok ? '✓' : '!'),
          h('div.tamu-info', h('b', y.x.judul), y.arti && h('span.redup', y.arti), !y.x.ok && y.x.pesan && h('span.cek-pesan', y.x.pesan), !y.x.ok && y.saran && h('span.cek-saran', 'Yang perlu dilakukan: ' + y.saran)),
          h('span.tanda.' + (y.x.ok ? 'baik' : 'habis'), y.x.ok ? 'Aman' : 'Periksa'));
      };
      return h('div.sempit.halaman-keamanan',
        h('section.status-keamanan.' + (n ? 'bahaya' : 'aman'), h('span.status-ikon', { 'aria-hidden': 'true' }, A.ikon('perisai')),
          h('div', h('b', n ? n + ' hal perlu diperhatikan' : 'Semua pemeriksaan aman'), h('span', hasil.length + ' pemeriksaan · ' + A.waktuMs(Date.now()))),
          h('button', { type: 'button', onclick: segarkan }, 'Periksa lagi')),
        n > 0 && h('section', h('h2.subjudul', 'Perlu diperhatikan'), h('ul.daftar.cek-daftar', hasil.filter(function (y) { return !y.x.ok; }).map(baris))),
        KELOMPOK.map(function (k) {
          var isi = hasil.filter(function (y) { return y.kel === k[0] && y.x.ok; });
          return isi.length > 0 && h('section.kartu-ringkas.cek-kelompok', h('h3', A.ikon(k[2]), k[1]), h('ul.daftar.cek-daftar', isi.map(baris)));
        }));
    });
  } };

  // ---------- Akun saya ----------
  P.saya = { nama: 'Akun Saya', sembunyi: true, urut: 90, isi: function () {
    return A.api('akunSaya').then(function (r) {
      var lama = A.sandi({ autocomplete: 'current-password' }), baru = A.isianSandiBaru(A.user.role === 'superadmin');
      var nama = h('input', { required: true, maxlength: 40, value: r.user.nama, autocomplete: 'name' });
      var u = r.user, peran = (u.peran && u.peran.length ? u.peran : [u.role]);
      var inisial = u.nama.split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
      var judul = function (ikon, teks) { return h('h3', A.ikon(ikon), teks); };
      return h('div.sempit.halaman-saya',
        h('section.profil-atas', h('span.avatar.besar.peran-' + u.role, { 'aria-hidden': 'true' }, inisial),
          h('div', h('b', u.nama), h('span.redup', u.username),
            h('span.peran-daftar', peran.map(function (p) { return h('span.peran.peran-' + p, NAMA_PERAN[p] || p); }), lencanaUnit(u.role, A.user.unit),
              !A.adminKah() && (u.lokasi || []).length > 0 && h('span.peran.lokasi', 'Homestay lokasi ' + [].concat(u.lokasi).join(' & '))))),
        h('section.kartu-ringkas.saya', judul('user', 'Profil'), h('p.redup', 'Username tidak bisa diubah.'),
          A.form([A.kolom('Nama tampilan', nama, 'Nama ini muncul di menu, catatan, dan tutup kasir.')], 'Simpan nama', function () {
            return A.api('ubahNama', { nama: nama.value }).then(function (x) {
              A.user = x.user; document.getElementById('nama-saya').textContent = x.user.nama; A.pesan('Nama disimpan.');
            });
          })),
        h('section.kartu-ringkas.saya', judul('perisai', 'Keamanan'),
          h('div.baris-ringkas.status-2fa', h('span', 'Verifikasi 2 langkah'), h('span.tanda.' + (r.totpAktif ? 'baik' : 'awas'), r.totpAktif ? 'Aktif' : 'Belum aktif')),
          h('p.redup', r.totpAktif ? 'Setiap masuk perlu kode dari aplikasi autentikator di HP Anda.' : 'Sangat disarankan, terutama untuk admin: password saja tidak cukup untuk masuk.'),
          !r.totpAktif && A.pasang2fa(segarkan),
          r.totpAktif && A.user.role !== 'superadmin' && A.form([], 'Matikan verifikasi 2 langkah', function () { return A.api('matikan2fa').then(segarkan); }, 'bahaya'),
          h('details.ganti-sandi', h('summary', 'Ganti password'), A.form([A.kolom('Password sekarang', lama), baru.el], 'Ganti password', function () {
            return Promise.all([A.kunciSandi(lama.input.value, A.user.username), Promise.resolve().then(function () { return baru.ambil(A.user.username); })])
              .then(function (k) { return A.api('gantiPassword', { kunci: k[0], kunciBaru: k[1].kunci, kuat: k[1].kuat }); })
              .then(function () { A.pesan('Password diganti. Perangkat lain sudah dikeluarkan.'); segarkan(); });
          }))),
        h('section.kartu-ringkas.saya', judul('kasir', 'Perangkat yang masuk (' + r.sesi.length + ')'),
          h('ul.daftar.perangkat-daftar', r.sesi.map(function (s) {
            return h('li.tamu-baris', h('span.avatar.log-sistem', { 'aria-hidden': 'true' }, A.ikon(/android|iphone|ipad|mobile/i.test(s.perangkat) ? 'kasir' : 'beranda')),
              h('div.tamu-info', h('b', s.perangkat), h('span.redup', 'Terakhir dipakai ' + A.waktuMs(s.terakhir))),
              s.ini ? h('span.tanda.baik', 'Perangkat ini') : h('button.keluarkan-satu', { type: 'button', onclick: function () {
                // Seperti "keluar dari perangkat" di WhatsApp: perangkat itu harus masuk lagi dengan password
                var dlg = A.dialog('Keluarkan perangkat?', A.form([h('p', h('b', s.perangkat), ', terakhir dipakai ' + A.waktuMs(s.terakhir) + '.'),
                  h('p.redup', 'Perangkat itu langsung keluar dan harus masuk lagi dengan username dan password.')], 'Keluarkan', function () {
                  return A.api('keluarkanPerangkat', { id: s.id }).then(function () { dlg.close(); A.pesan(s.perangkat + ' sudah dikeluarkan.'); segarkan(); });
                }, 'bahaya'));
              } }, 'Keluarkan'));
          })),
          r.sesi.length > 2 ? A.form([], 'Keluarkan semua perangkat lain', function () { return A.api('keluarkanLain').then(segarkan); })
            : r.sesi.length > 1 ? null
            : h('p.redup', 'Hanya perangkat ini yang sedang masuk.')));
    });
  } };
})();
