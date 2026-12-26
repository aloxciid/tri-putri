/* Halaman tahap 1. Setiap halaman mengembalikan elemen atau Promise elemen. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman;
  var ROLE = [['stafftoko', 'Staff Toko'], ['staffgym', 'Staff Gym'], ['staffhomestay', 'Staff Homestay'], ['admin', 'Admin'], ['superadmin', 'Superadmin']];
  var UNIT = {
    toko: ['Toko Tri Putri', 'Transfer dan tarik tunai, bayar supplier, bon, galon dan gas, tutup kasir.', ''],
    gym: ['The Central Gym', 'Tamu harian, member, kasir minuman, dan stok.', ''],
    homestay: ['Tri Putri Homestay', 'Papan kamar, reservasi, extend, dan pembayaran.', '']
  };
  var tabel = function (kepala, baris) {
    return h('div.gulir', h('table', h('thead', h('tr', kepala.map(function (k) { return h('th', k); }))), h('tbody', baris)));
  };
  var segarkan = function () { A.buka(A.kini); };

  P.beranda = { nama: 'Beranda', ikon: 'beranda', urut: 0, isi: function () {
    var admin = ['superadmin', 'admin'].indexOf(A.user.role) !== -1, ringkas = h('div');
    if (admin) {
      A.ganti(ringkas, A.memuat(1));
      A.api('beranda').then(function (b) {
        var r = b.lalu.ringkas, H = b.hariIni;
        A.ganti(ringkas, h('section.pahlawan.beranda-lalu', h('p', 'Rekap ' + A.namaBulan(b.lalu.bulan)), h('p.besar' + (r.labaBersih < 0 ? '.rugi' : ''), A.rp(r.labaBersih)),
          h('p.redup', 'Laba bersih · laba kotor ' + A.rp(r.laba) + ' − biaya ' + A.rp(r.biaya)),
          h('p.redup', 'Toko ' + A.rp(r.labaToko) + ' · Gym ' + A.rp(r.gymBersih) + ' · Homestay ' + A.rp(r.homestayBersih)),
          h('button', { type: 'button', onclick: function () { A.buka('laporan'); } }, 'Buka laporan lengkap')),
          h('div.angka-grid',
            h('div.angka-kartu', h('span', 'Kasir toko di luar iPos'), h('b', A.rp(H.toko.kas))),
            h('div.angka-kartu', h('span', 'Gym hari ini'), h('b', A.rp(H.gym.pendapatan))),
            h('div.angka-kartu', h('span', 'Kamar terisi'), h('b', H.homestay.terisi + ' / ' + H.homestay.kamar)),
            h('div.angka-kartu' + (H.gym.belum + H.homestay.sisa ? '.minus' : ''), h('span', 'Belum dibayar (gym + homestay)'), h('b', A.rp(H.gym.belum + H.homestay.sisa)))));
      }, function (e) { A.ganti(ringkas, h('p.galat', e.message)); });
    }
    return h('div', h('p.sapaan', 'Halo, ' + A.user.nama), admin && ringkas, h('div.unit', A.user.unit.map(function (u) {
      var halaman = { toko: 'toko', gym: 'gym', homestay: 'homestay' }[u];
      return h('section.kartu.' + u, h('h2', UNIT[u][0]), h('p', UNIT[u][1]),
        halaman ? h('button.utama', { type: 'button', onclick: function () { A.buka(halaman); } }, 'Buka') : h('p.redup', UNIT[u][2]));
    })));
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
    var aktif = h('input', { type: 'checkbox' });
    aktif.checked = !u || u.aktif;
    var d = A.dialog(u ? 'Ubah ' + u.username : 'Tambah akun', A.form([
      A.kolom('Nama', nama), !u && A.kolom('Username', user, 'Huruf kecil, angka, titik, atau garis bawah. Tidak bisa diubah lagi.'),
      A.kolom('Role', role), u && h('label.centang', aktif, 'Akun aktif'),
      u && h('p.redup', 'Kalau disimpan, orang ini harus masuk lagi di semua perangkatnya.')
    ], 'Simpan', function () {
      return A.api(u ? 'ubahAkun' : 'buatAkun', { id: u && u.id, nama: nama.value, username: user.value, role: role.value, aktif: aktif.checked })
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

  P.akun = { nama: 'Kelola Akun', label: 'Kelola akun', grup: 'Sistem', urut: 70, role: ['superadmin'], isi: function () {
    return A.api('daftarAkun').then(function (r) {
      return h('div', h('div.alat', h('p.redup', r.akun.length + ' akun'), h('button.utama', { type: 'button', onclick: function () { formAkun(); } }, 'Tambah akun')),
        A.daftarCari({ data: r.akun, per: 15, placeholder: 'Cari nama, username, atau role', cari: function (u) { return u.nama + ' ' + u.username + ' ' + u.roleNama; }, baris: function (u) {
          var status = !u.aktif ? ['Nonaktif', 'mati'] : u.terkunci ? ['Terkunci sementara', 'awas'] : u.status === 'menunggu' ? ['Menunggu aktivasi', 'awas'] :
            u.status === 'kedaluwarsa' ? ['Kode kedaluwarsa', 'awas'] : ['Aktif', 'baik'];
          return h('li', h('div', h('b', u.nama), h('span.redup', u.username + ' · ' + u.roleNama),
            h('span.redup', 'Terakhir masuk: ' + A.waktu(u.loginAkhir))),
          h('span.tanda.' + status[1], status[0]),
          u.id !== A.user.id && h('div.aksi', h('button', { type: 'button', onclick: function () { formAkun(u); } }, 'Ubah'),
            h('button', { type: 'button', onclick: function () { resetAkun(u); } }, 'Reset')));
        } }));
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
