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
  function kartuStat(kelas, label, nilai, ket, ke, ikon) {
    var bisa = ke && A.halaman[ke] && (!A.halaman[ke].role || A.punya(A.halaman[ke].role));
    return h(bisa ? 'button.stat-kartu' + kelas : 'div.stat-kartu' + kelas, bisa ? { type: 'button', onclick: function () { A.buka(ke); } } : {},
      h('span.stat-label', ikon && A.ikon(ikon), label), h('b.stat-nilai', nilai), ket && h('span.stat-ket', ket), bisa && h('span.stat-panah', { 'aria-hidden': 'true' }));
  }

  /** Pengunjung 12 bulan terakhir: kapan ramai. Reservasi batal tidak dihitung. */
  function grafikPengunjung(data) {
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
        A.grafikBatang('Orang menginap', 'homestay', hs, akhir, null, { angka: 'orang' }),
        A.grafikBatang('Malam terjual', 'homestay', malam, akhir, null, { angka: 'malam' }),
        A.grafikBatang('Pengunjung gym', 'gym', gym, akhir, null, { angka: 'orang' })),
      h('p.redup', 'Paling ramai: homestay ' + ramai('hsOrang') + ', gym ' + ramai('gymTamu') + ' (tamu harian). ' +
        'Pengunjung gym = tamu harian + paket member yang dibeli. Reservasi yang dibatalkan tidak dihitung. Bulan berjalan masih bertambah.'));
  }

  P.beranda = { nama: 'Beranda', ikon: 'beranda', urut: 0, isi: function () {
    var admin = ['superadmin', 'admin'].indexOf(A.user.role) !== -1;
    var sapa = h('p.sapaan', 'Halo, ' + A.user.nama);
    if (!admin) {
      // Staff: pintasan ke halaman kerjanya
      var tujuan = [['toko', 'Catatan harian', 'catatan', '.toko'], ['tokoTutup', 'Tutup kasir toko', 'kasir', '.toko'], ['gym', 'Kasir tamu & member', 'kasir', '.gym'],
        ['gymMinuman', 'Kasir minuman', 'gelas', '.gym'], ['gymTutup', 'Tutup kasir gym', 'kasir', '.gym'], ['homestay', 'Papan kamar', 'kasur', '.homestay'], ['hsTamu', 'Daftar tamu', 'orang', '.homestay']];
      return h('div', sapa, h('div.stat-grid', tujuan.filter(function (x) { var p = A.halaman[x[0]]; return p && (!p.role || A.punya(p.role)); })
        .map(function (x) { return kartuStat(x[3], x[1], '', '', x[0], x[2]); })));
    }
    return A.api('beranda').then(function (b) {
      var r = b.lalu.ringkas, H = b.hariIni, t = H.toko;
      var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      var tglPendek = function (x) { return Number(x.slice(8, 10)) + ' ' + BLN[Number(x.slice(5, 7)) - 1]; };
      var tutupTeks = t.terakhir ? 'tutup terakhir ' + tglPendek(t.terakhir) : 'belum pernah tutup kasir';
      // Pengingat: kasir yang belum ditutup (hari ini belum dihitung)
      var tt = H.tutup || {}, telat = [['toko', 'Kasir toko', 'tokoTutup', 'toko'], ['gym', 'Kasir gym', 'gymTutup', 'gym']].filter(function (x) { return tt[x[0]] && tt[x[0]].telat > 0; });
      return h('div', sapa,
        telat.length > 0 && h('section.pengingat-tutup', h('h2.subjudul', 'Perlu tutup kasir'),
          h('div.stat-grid', telat.map(function (x) {
            var s = tt[x[0]];
            return kartuStat('.' + x[3] + '.awas', x[1] + ' belum ditutup', s.telat + ' hari', (s.terakhir ? 'terakhir ' + tglPendek(s.terakhir) : 'belum pernah') + ' · ditutup satu per satu', x[2], 'kasir');
          }))),
        h('h2.subjudul', 'Hari ini'),
        h('div.stat-grid.tiga',
          kartuStat('.toko', 'Kasir toko', A.rp(t.kas), 'di luar iPos · ' + tutupTeks, 'toko', 'toko'),
          kartuStat('.gym', 'Gym', A.rp(H.gym.pendapatan), H.gym.tamu + ' tamu · ' + H.gym.paket + ' member', 'gym', 'gym'),
          kartuStat('.gym' + (H.gym.belum ? '.awas' : ''), 'Gym belum bayar', A.rp(H.gym.belum), H.gym.belum ? 'perlu ditagih' : 'semua lunas', 'gym', 'kasir'),
          kartuStat('.homestay', 'Kamar terisi', H.homestay.terisi + ' / ' + H.homestay.kamar, H.homestay.kamar ? Math.round(H.homestay.terisi * 100 / H.homestay.kamar) + '% terisi' : 'belum ada kamar', 'homestay', 'kasur'),
          kartuStat('.homestay', 'Homestay', A.rp(H.homestay.uang), 'uang masuk hari ini', 'hsTamu', 'rumah'),
          kartuStat('.homestay' + (H.homestay.sisa ? '.awas' : ''), 'Tamu belum lunas', A.rp(H.homestay.sisa), H.homestay.sisa ? 'sisa tagihan tamu' : 'semua lunas', 'hsTamu', 'orang')),
        h('h2.subjudul', 'Rekap ' + A.namaBulan(b.lalu.bulan)),
        h('button.pahlawan.beranda-lalu', { type: 'button', onclick: function () { A.buka('laporan'); } },
          h('span', 'Laba bersih gabungan'), h('span.besar' + (r.labaBersih < 0 ? '.rugi' : ''), A.rp(r.labaBersih)),
          h('span.redup', 'laba kotor ' + A.rp(r.laba) + ' − biaya operasional ' + A.rp(r.biaya)), h('span.pahlawan-ajak', 'Buka laporan lengkap ›')),
        h('div.stat-grid',
          kartuStat('.toko', 'Laba toko', A.rp(r.labaToko), 'omzet ' + A.rp(r.omzetToko), 'tokoRiwayat', 'toko'),
          kartuStat('.gym', 'Gym bersih', A.rp(r.gymBersih), 'pendapatan ' + A.rp(r.gym), 'gymRiwayat', 'gym'),
          kartuStat('.homestay', 'Homestay bersih', A.rp(r.homestayBersih), 'diterima ' + A.rp(r.homestay), 'hsRiwayat', 'rumah'),
          kartuStat('', 'Biaya', A.rp(r.biaya), 'gaji, listrik, dll.', 'biaya', 'grafik')),
        grafikPengunjung(b.pengunjung || []));
    });
  } };

  // ---------- Pemberitahuan ----------
  P.notif = { nama: 'Pemberitahuan', sembunyi: true, urut: 89, role: ['superadmin', 'admin', 'stafftoko', 'staffgym', 'staffhomestay'], isi: function () {
    return (A.cekNotif ? A.cekNotif() : Promise.resolve()).then(function () {
      var dilihat = A.notifDilihat(), daftar = A.notifTerakhir || [];
      A.tandaiNotif();
      return h('div.sempit', h('p.redup', 'Pemberitahuan 14 hari terakhir untuk lokasi Anda.'),
        A.daftarCari({ data: daftar, per: 15, kosong: 'Belum ada pemberitahuan.', cari: function (x) { return x.judul + ' ' + x.isi; }, placeholder: 'Cari nama tamu atau kamar', baris: function (x) {
          var bisa = x.grup && A.detailTamu;
          return h('li' + (bisa ? '.klik' : '') + (x.waktu > dilihat ? '.notif-baru' : ''), bisa ? { tabindex: 0, role: 'button', onclick: function () { A.detailTamu(x.grup); } } : {},
            h('div', h('b', x.judul), h('span', x.isi), h('span.redup', A.waktu(x.waktu) + ' · dari ' + x.olehNama)));
        } }));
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
      h('small', 'Centang kalau orang ini juga bertugas di bagian lain. Menu bagian itu ikut terbuka di akunnya.'));
    function atur() {
      var staff = role.value.indexOf('staff') === 0;
      kolomAkses.hidden = !staff;
      STAFF.forEach(function (x) {
        var lbl = daftarAkses.querySelector('[data-peran="' + x[0] + '"]');
        lbl.hidden = x[0] === role.value;
        if (lbl.hidden || !staff) cek[x[0]].checked = false;
      });
      kolomLokasi.hidden = !(role.value === 'staffhomestay' || cek.staffhomestay.checked); lokasi.required = !kolomLokasi.hidden;
    }
    role.addEventListener('change', atur); atur();
    var aktif = h('input', { type: 'checkbox' });
    aktif.checked = !u || u.aktif;
    var d = A.dialog(u ? 'Ubah ' + u.username : 'Tambah akun', A.form([
      A.kolom('Nama', nama), !u && A.kolom('Username', user, 'Huruf kecil, angka, titik, atau garis bawah. Tidak bisa diubah lagi.'),
      A.kolom('Peran utama', role), kolomAkses, kolomLokasi, u && h('label.centang', aktif, 'Akun aktif'),
      u && h('p.redup', 'Kalau disimpan, orang ini harus masuk lagi di semua perangkatnya.')
    ], 'Simpan', function () {
      var akses = STAFF.map(function (x) { return x[0]; }).filter(function (p) { return cek[p].checked; });
      return A.api(u ? 'ubahAkun' : 'buatAkun', { id: u && u.id, nama: nama.value, username: user.value, role: role.value, aktif: aktif.checked,
        lokasi: kolomLokasi.hidden ? '' : lokasi.value, akses: akses })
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
          return h('li', h('div', h('b', u.nama), h('span.redup', u.username + ' · ' + (u.peranNama || u.roleNama) + (u.lokasi ? ' · homestay lokasi ' + u.lokasi : '')),
            h('span.redup', 'Terakhir masuk: ' + A.waktu(u.loginAkhir))),
          h('span.tanda.' + status[1], status[0]),
          u.id !== A.user.id && (u.aktif ? h('div.aksi', h('button', { type: 'button', onclick: function () { formAkun(u); } }, 'Ubah'),
            h('button', { type: 'button', onclick: function () { resetAkun(u); } }, 'Reset'))
            : h('div.aksi', h('button.utama', { type: 'button', onclick: function () { aktifkanLagi(u); } }, 'Aktifkan lagi'),
              h('button', { type: 'button', onclick: function () { formAkun(u); } }, 'Ubah'))));
        } });
      return h('div', h('div.alat', h('p.redup', aktif + ' akun aktif' + (mati ? ', ' + mati + ' nonaktif' : '')), h('button.utama', { type: 'button', onclick: function () { formAkun(); } }, 'Tambah akun')), daftar);
    });
  } };

  // ---------- Log ----------
  P.log = { nama: 'Log Aktivitas', label: 'Log aktivitas', grup: 'Sistem', urut: 71, role: ['superadmin'], isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', onchange: function () { muat(bulan.value); } });
    function muat(b) {
      A.ganti(wadah, A.memuat(4));
      return A.api('lihatLog', b ? { bulan: b } : {}).then(function (r) {
        bulan.value = r.bulan;
        A.ganti(wadah, h('p.redup', r.total + ' catatan' + (r.arsip ? ', dibuka dari arsip' : '') + (r.total > 300 ? '. Yang tampil 300 terbaru.' : '')),
          A.daftarCari({ data: r.log, kelas: 'ul.daftar.log-daftar', per: 20, placeholder: 'Cari kejadian, akun, atau rincian', kosong: 'Tidak ada catatan di bulan ini.',
            cari: function (x) { return x.aksi.replace(/_/g, ' ') + ' ' + x.username + ' ' + x.rincian + ' ' + A.waktu(x.waktu); }, baris: function (x) {
              return h('li', h('div', h('b.kejadian', x.aksi.replace(/_/g, ' ').toLowerCase()), x.rincian && h('span', x.rincian),
                h('span.redup', A.waktu(x.waktu) + ' · ' + x.username)));
            } }));
      }).catch(function (e) { A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return h('div', A.kolom('Bulan', bulan), wadah);
  } };

  // ---------- Arsip ----------
  P.arsip = { nama: 'Arsip & Backup', label: 'Arsip & backup', grup: 'Sistem', urut: 72, role: ['superadmin'], isi: function () {
    return A.api('daftarArsip').then(function (r) {
      var tombol = function (teks, aksi, beres) {
        return A.form([], teks, function () { return A.api(aksi).then(function (x) { A.pesan(beres(x)); segarkan(); }); });
      };
      return h('div', h('p', 'Bulan yang sudah lewat diarsip otomatis setiap tanggal ' + r.tanggal + '. Database dibackup otomatis setiap Minggu.'),
        h('div.unit', h('section.kartu', h('h2', 'Arsip'), h('p', r.siap.length ? 'Siap diarsip: ' + r.siap.map(A.namaBulan).join(', ') : 'Belum ada bulan yang perlu diarsip.'),
          r.siap.length > 0 && tombol('Arsipkan sekarang', 'arsipkan', function (x) { return x.hasil.length + ' bulan diarsip.'; })),
        h('section.kartu', h('h2', 'Backup'), h('p', 'Delapan backup terbaru disimpan di Drive.'),
          tombol('Backup sekarang', 'backup', function (x) { return x.nama + ' dibuat.'; }))),
        r.arsip.length > 0 && tabel(['Bulan', 'Jumlah baris', 'Dibuat'], r.arsip.map(function (x) {
          return h('tr', h('td', A.namaBulan(x.bulan)), h('td', x.jumlah), h('td', A.waktu(x.dibuat)));
        })),
        !r.arsip.length && kosongkanLatihan());
    });
  } };

  /** Hanya tampil sebelum arsip bulanan pertama berjalan. */
  function kosongkanLatihan() {
    var ketik = h('input', { required: true, maxlength: 20, autocomplete: 'off', autocapitalize: 'characters', placeholder: 'KOSONGKAN' });
    return h('section.kartu.latihan', h('h2', 'Kosongkan data latihan'),
      h('p', 'Pakai sekali, setelah staff selesai mencoba aplikasi dan sebelum dipakai sungguhan.'),
      h('ul', h('li', h('b', 'Dipindah ke file LATIHAN di Drive: '), 'semua catatan toko, tutup kasir, bon, supplier, kunjungan dan member gym, penjualan minuman, tamu homestay, pembayaran, biaya, opname, dan rekap.'),
        h('li', h('b', 'Tetap: '), 'akun, harga, stok, kamar, paket, layanan, foto, dan log.')),
      h('p.redup', 'Database dibackup otomatis dulu. Fungsi ini tidak bisa dipakai lagi setelah arsip bulanan pertama berjalan.'),
      A.form([A.kolom('Ketik KOSONGKAN untuk melanjutkan', ketik)], 'Kosongkan data latihan', function () {
        return A.api('kosongkanLatihan', { konfirmasi: ketik.value }).then(function (x) {
          A.dialog('Data latihan sudah dikosongkan', h('div', h('p', x.total + ' baris dipindah ke file ' + x.file + ' (folder TRI PUTRI/Arsip/Latihan).'),
            h('p', h('b', 'Langkah berikutnya:')), h('ol',
              h('li', 'Stok Galon dan Stok Minuman: hitung ulang lalu isi lewat Opname.'),
              h('li', 'Pengaturan Toko: isi uang kasir awal.'),
              h('li', 'Bon Pelanggan: tambah bon lama yang belum lunas.'),
              h('li', 'Gym: daftarkan ulang member yang masih aktif.'),
              h('li', 'Homestay: masukkan tamu yang sedang menginap dan pesanan yang sudah ada.'))));
          segarkan();
        });
      }, 'bahaya'));
  }

  P.keamanan = { nama: 'Cek Keamanan', label: 'Cek keamanan', grup: 'Sistem', urut: 73, role: ['superadmin'], isi: function () {
    return A.api('cekKeamanan').then(function (r) {
      var n = r.hasil.filter(function (x) { return !x.ok; }).length;
      return h('div', h('p.sapaan', n ? n + ' hal perlu diperhatikan' : 'Semua pemeriksaan aman'), h('ul.daftar', r.hasil.map(function (x) {
        return h('li', h('div', h('b', x.judul), x.pesan && h('span.redup', x.pesan)), h('span.tanda.' + (x.ok ? 'baik' : 'awas'), x.ok ? 'Aman' : 'Periksa'));
      })));
    });
  } };

  // ---------- Akun saya ----------
  P.saya = { nama: 'Akun Saya', sembunyi: true, urut: 90, isi: function () {
    return A.api('akunSaya').then(function (r) {
      var lama = A.sandi({ autocomplete: 'current-password' }), baru = A.isianSandiBaru();
      var nama = h('input', { required: true, maxlength: 40, value: r.user.nama, autocomplete: 'name' });
      return h('div.unit',
        h('section.kartu', h('h2', 'Profil'), h('p.redup', 'Username: ' + r.user.username + ' · ' + r.user.roleNama + '. Username tidak bisa diubah.'),
          A.form([A.kolom('Nama tampilan', nama, 'Nama ini muncul di menu, catatan, dan tutup kasir.')], 'Simpan nama', function () {
            return A.api('ubahNama', { nama: nama.value }).then(function (x) {
              A.user = x.user; document.getElementById('nama-saya').textContent = x.user.nama; A.pesan('Nama disimpan.');
            });
          })),
        h('section.kartu', h('h2', 'Verifikasi 2 langkah'), h('p', r.totpAktif ? 'Aktif. Setiap masuk perlu kode dari HP Anda.' : 'Belum aktif. Sangat disarankan untuk admin.'),
          !r.totpAktif && A.pasang2fa(segarkan),
          r.totpAktif && A.user.role !== 'superadmin' && A.form([], 'Matikan', function () { return A.api('matikan2fa').then(segarkan); }, 'bahaya')),
        h('section.kartu', h('h2', 'Perangkat yang masuk'), h('ul.daftar', r.sesi.map(function (s) {
          return h('li', h('div', h('b', s.perangkat), h('span.redup', 'Terakhir dipakai ' + A.waktuMs(s.terakhir))), s.ini && h('span.tanda.baik', 'Perangkat ini'));
        })), r.sesi.length > 1 && A.form([], 'Keluarkan perangkat lain', function () { return A.api('keluarkanLain').then(segarkan); })),
        h('section.kartu', h('h2', 'Ganti password'), A.form([A.kolom('Password sekarang', lama), baru.el], 'Ganti password', function () {
          return Promise.all([A.kunciSandi(lama.input.value, A.user.username), Promise.resolve().then(function () { return baru.ambil(A.user.username); })])
            .then(function (k) { return A.api('gantiPassword', { kunci: k[0], kunciBaru: k[1] }); })
            .then(function () { A.pesan('Password diganti. Perangkat lain sudah dikeluarkan.'); segarkan(); });
        })));
    });
  } };
})();
