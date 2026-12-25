/* Halaman tahap 1. Setiap halaman mengembalikan elemen atau Promise elemen. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman;
  var ROLE = [['stafftoko', 'Staff Toko'], ['staffgym', 'Staff Gym'], ['staffhomestay', 'Staff Homestay'], ['admin', 'Admin'], ['superadmin', 'Superadmin']];
  var UNIT = {
    toko: ['Toko Tri Putri', 'Transfer dan tarik tunai, bayar supplier, bon, galon dan gas, tutup kasir.', 'Dibangun di tahap 2'],
    gym: ['The Central Gym', 'Tamu harian, member, kasir minuman, dan stok.', 'Dibangun di tahap 3'],
    homestay: ['Tri Putri Homestay', 'Papan kamar, reservasi, extend, dan pembayaran.', 'Dibangun di tahap 4']
  };
  var tabel = function (kepala, baris) {
    return h('div.gulir', h('table', h('thead', h('tr', kepala.map(function (k) { return h('th', k); }))), h('tbody', baris)));
  };
  var segarkan = function () { A.buka(A.kini); };

  P.beranda = { nama: 'Beranda', isi: function () {
    return h('div', h('p.sapaan', 'Halo, ' + A.user.nama), h('div.unit', A.user.unit.map(function (u) {
      return h('section.kartu.' + u, h('h2', UNIT[u][0]), h('p', UNIT[u][1]), h('p.redup', UNIT[u][2]));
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

  P.akun = { nama: 'Kelola Akun', role: ['superadmin'], isi: function () {
    return A.api('daftarAkun').then(function (r) {
      return h('div', h('div.alat', h('p.redup', r.akun.length + ' akun'), h('button.utama', { type: 'button', onclick: function () { formAkun(); } }, 'Tambah akun')),
        h('ul.daftar', r.akun.map(function (u) {
          var status = !u.aktif ? ['Nonaktif', 'mati'] : u.terkunci ? ['Terkunci sementara', 'awas'] : u.status === 'menunggu' ? ['Menunggu aktivasi', 'awas'] :
            u.status === 'kedaluwarsa' ? ['Kode kedaluwarsa', 'awas'] : ['Aktif', 'baik'];
          return h('li', h('div', h('b', u.nama), h('span.redup', u.username + ' · ' + u.roleNama),
            h('span.redup', 'Terakhir masuk: ' + A.waktu(u.loginAkhir))),
          h('span.tanda.' + status[1], status[0]),
          u.id !== A.user.id && h('div.aksi', h('button', { type: 'button', onclick: function () { formAkun(u); } }, 'Ubah'),
            h('button', { type: 'button', onclick: function () { resetAkun(u); } }, 'Reset')));
        })));
    });
  } };

  // ---------- Log ----------
  P.log = { nama: 'Log Aktivitas', role: ['superadmin'], isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', onchange: function () { muat(bulan.value); } });
    function muat(b) {
      wadah.replaceChildren(h('p.redup', 'Memuat…'));
      return A.api('lihatLog', b ? { bulan: b } : {}).then(function (r) {
        bulan.value = r.bulan;
        wadah.replaceChildren(h('p.redup', r.total + ' catatan' + (r.arsip ? ', dibuka dari arsip' : '') + (r.total > 300 ? '. Yang tampil 300 terbaru.' : '')),
          r.log.length ? h('div.log', tabel(['Waktu', 'Akun', 'Kejadian', 'Rincian'], r.log.map(function (x) {
            return h('tr', h('td', A.waktu(x.waktu)), h('td', x.username), h('td.kejadian', x.aksi.replace(/_/g, ' ').toLowerCase()), h('td', x.rincian));
          }))) : h('p', 'Tidak ada catatan di bulan ini.'));
      }).catch(function (e) { wadah.replaceChildren(h('p.galat', e.message)); });
    }
    muat();
    return h('div', A.kolom('Bulan', bulan), wadah);
  } };

  // ---------- Arsip ----------
  P.arsip = { nama: 'Arsip & Backup', role: ['superadmin'], isi: function () {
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
        })));
    });
  } };

  P.keamanan = { nama: 'Cek Keamanan', role: ['superadmin'], isi: function () {
    return A.api('cekKeamanan').then(function (r) {
      var n = r.hasil.filter(function (x) { return !x.ok; }).length;
      return h('div', h('p.sapaan', n ? n + ' hal perlu diperhatikan' : 'Semua pemeriksaan aman'), h('ul.daftar', r.hasil.map(function (x) {
        return h('li', h('div', h('b', x.judul), x.pesan && h('span.redup', x.pesan)), h('span.tanda.' + (x.ok ? 'baik' : 'awas'), x.ok ? 'Aman' : 'Periksa'));
      })));
    });
  } };

  // ---------- Uji foto ----------
  P.foto = { nama: 'Uji Kompres Foto', isi: function () {
    var jenis = A.pilihan({}, Object.keys(Foto.JENIS).map(function (k) { return [k, Foto.JENIS[k].nama]; }), 'nota');
    var target = h('input', { type: 'number', min: 10, max: 150, inputmode: 'numeric' });
    var file = h('input', { type: 'file', accept: 'image/*' }), hasil = h('div', { 'aria-live': 'polite' }), url = '', urut = 0;
    var setel = function () { target.value = Math.round(Foto.JENIS[jenis.value].target / 1024); };
    var kb = function (n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'; };
    function proses() {
      if (!file.files[0]) return;
      var ini = ++urut, kbTarget = Math.min(150, Math.max(10, Number(target.value) || 80));
      hasil.replaceChildren(h('p.redup', 'Mengecilkan foto…'));
      Foto.kompres(file.files[0], { target: kbTarget * 1024, sisi: Foto.JENIS[jenis.value].sisi }).then(function (r) {
        if (ini !== urut) return;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(r.blob);
        hasil.replaceChildren(h('p.sapaan', kb(r.asal) + ' menjadi ' + kb(r.blob.size)), h('p.redup', r.lebar + ' × ' + r.tinggi + ' piksel. Ketuk foto untuk ukuran penuh.'),
          h('div.gulir', h('img.hasil', { src: url, alt: 'Hasil kompres', onclick: function (e) { e.target.classList.toggle('penuh'); } })));
      }).catch(function (e) { if (ini === urut) hasil.replaceChildren(h('p.galat', e.message)); });
    }
    jenis.addEventListener('change', function () { setel(); proses(); });
    target.addEventListener('change', proses);
    file.addEventListener('change', proses);
    setel();
    return h('div.sempit', h('p', 'Coba dengan foto nota asli, lalu lihat apakah angkanya masih terbaca. Foto tidak dikirim ke mana pun.'),
      A.kolom('Jenis foto', jenis), A.kolom('Target ukuran (KB)', target), A.kolom('Foto', file), hasil);
  } };

  // ---------- Akun saya ----------
  P.saya = { nama: 'Akun Saya', isi: function () {
    return A.api('akunSaya').then(function (r) {
      var lama = A.sandi({ autocomplete: 'current-password' }), baru = A.isianSandiBaru();
      return h('div.unit',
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
