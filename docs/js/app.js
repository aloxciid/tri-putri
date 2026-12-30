/* Kerangka aplikasi: menu, perpindahan halaman, dan penyalaan. */
(function () {
  'use strict';
  var h = A.h, akar = document.getElementById('akar');

  A.keluar = function () {
    tutupMenu();
    A.yakin('Keluar dari aplikasi?', 'Untuk masuk lagi, Anda perlu memasukkan username dan password' +
      (A.user && A.user.role === 'superadmin' ? ', juga kode dari Google Authenticator' : '') + '.', 'Keluar', true).then(function (ya) { if (ya) keluarSekarang(); });
  };

  function keluarSekarang() {
    var selesai = function () { A.simpanToken(''); A.user = null; A.layarMasuk(); };
    A.api('keluar').then(selesai, function (e) {
      selesai();
      if (e.kode !== 'SESI') A.pesan('Anda keluar di perangkat ini, tapi server belum menerima kabarnya. Sesi akan berakhir sendiri.', true);
    });
  }

  // Halaman milik satu usaha (dari awalan namanya): admin yang tidak memegang usaha itu tidak melihatnya
  var unitHalaman = function (p) {
    var k = Object.keys(A.halaman).filter(function (x) { return A.halaman[x] === p; })[0] || '';
    return /^toko/.test(k) ? 'toko' : /^gym/.test(k) ? 'gym' : /^(hs|homestay|rental)/.test(k) ? 'homestay' : '';
  };
  var boleh = function (p) {
    if (!p || (p.role && !A.punya(p.role))) return false;
    // Halaman satu usaha hanya untuk akun yang memegang usaha itu (admin terbatas; staff lewat peran dan akses tambahan)
    var u = unitHalaman(p); if (u && A.user && A.user.role !== 'superadmin' && !A.pegangUnit(u)) return false;
    // Admin yang memegang satu homestay: Pengaturan Homestay (dipakai kedua homestay) tidak dibuka
    if (A.user && A.user.role === 'admin' && p === A.halaman.hsAtur && (A.user.lokasi || []).length < 2) return false;
    // Laporan gabungan dan biaya: hanya kalau ada usaha yang laporannya boleh dibuka
    if (A.user && A.user.role === 'admin' && A.user.unitLaporan && !A.user.unitLaporan.length && (p === A.halaman.laporan || p === A.halaman.biaya)) return false;
    return true;
  };

  // ---------- Tombol kembali (HP dan browser) ----------
  // Setiap halaman yang dibuka masuk riwayat browser, jadi tombol kembali membuka halaman sebelumnya.
  // Dialog dan menu samping juga punya entri sendiri: kembali menutupnya dulu.
  // Di halaman pertama, kembali sekali memberi peringatan; kembali lagi dalam 2,5 detik baru keluar.
  var SESI = Math.random().toString(36).slice(2), nomorDialog = 0, riwayatSiap = false, keluarSiap = 0, lewati = false, abaikan = 0;
  var punyaKita = function (s) { return s && s.s === SESI; };
  // Entri dialog/menu yang ditutup lewat tombolnya: ditandai bekas, lalu dibuang dengan mundur diam-diam,
  // kecuali kalau langsung ditimpa halaman atau dialog baru.
  function buangBekas(id) {
    setTimeout(function () { var s = history.state; if (punyaKita(s) && s.bekas === id) { abaikan++; history.back(); } }, 0);
  }
  function tandaiBekas(id) {
    var s = history.state;
    history.replaceState({ s: SESI, hal: s.hal, bekas: id }, '');
    buangBekas(id);
  }
  // Entri bekas di puncak dipakai ulang, supaya riwayat tidak menumpuk
  function dorong(st) { var s = history.state; if (punyaKita(s) && s.bekas) history.replaceState(st, ''); else history.pushState(st, ''); }
  function catatRiwayat(nama) {
    var s = history.state, baru = { s: SESI, hal: nama };
    if (!riwayatSiap) { history.replaceState({ s: SESI, akar: true }, ''); history.pushState(baru, ''); riwayatSiap = true; return; }
    if (nama === A.kini) return; // muat ulang halaman yang sama: entri bekas (kalau ada) dibuang sendiri
    // Entri menu atau dialog yang sudah ditutup diganti, supaya tidak ada tekan kembali yang sia-sia
    if (punyaKita(s) && (s.menu || s.bekas)) history.replaceState(baru, '');
    else history.pushState(baru, '');
  }
  A.riwayatDialog = function (d) {
    if (!riwayatSiap) return;
    var id = 'd' + (++nomorDialog), selesai = false, asli = d.close.bind(d);
    dorong({ s: SESI, hal: A.kini, dialog: id });
    var catat = function () {
      if (selesai) return;
      selesai = true;
      var s = history.state;
      if (punyaKita(s) && s.dialog === id) tandaiBekas(id);
    };
    d.close = function (v) { catat(); asli(v); };
    d.addEventListener('close', catat);
    d.tutupKembali = function () { selesai = true; asli(); };
  };
  function bukaMenu() {
    document.body.classList.add('menu');
    if (riwayatSiap && !(punyaKita(history.state) && history.state.menu)) dorong({ s: SESI, hal: A.kini, menu: true });
  }
  function tutupMenu() {
    if (!document.body.classList.contains('menu')) return;
    document.body.classList.remove('menu');
    var s = history.state;
    if (punyaKita(s) && s.menu) tandaiBekas('menu' + (++nomorDialog));
  }
  window.addEventListener('popstate', function (e) {
    if (!A.user || !document.getElementById('isi')) return;
    if (/^#member-/.test(location.hash)) return; // tautan kartu member: diurus hashchange
    var s = e.state, dialog = document.querySelectorAll('dialog[open]');
    if (abaikan) { abaikan--; if (punyaKita(s) && s.bekas) { abaikan++; history.back(); } return; }
    if (!lewati && dialog.length) {
      var d = dialog[dialog.length - 1];
      if (d.tutupKembali) d.tutupKembali(); else d.close();
      if (punyaKita(s) && s.bekas) { lewati = true; history.back(); }
      return;
    }
    lewati = false;
    if (document.body.classList.contains('menu')) document.body.classList.remove('menu');
    if (punyaKita(s) && s.bekas) { lewati = true; history.back(); return; }
    if (punyaKita(s) && s.hal && !s.menu) { if (s.hal !== A.kini) A.buka(s.hal, true); return; }
    if (punyaKita(s) && s.menu) { history.back(); return; }
    // Sampai di dasar riwayat
    if (Date.now() - keluarSiap < 2500) { history.back(); return; }
    if (punyaKita(s) && s.akar) {
      if (A.kini !== awal()) { history.pushState({ s: SESI, hal: awal() }, ''); A.buka(awal(), true); return; }
      keluarSiap = Date.now();
      A.pesan('Tekan kembali sekali lagi untuk keluar dari aplikasi.');
      history.pushState({ s: SESI, hal: A.kini }, '');
      return;
    }
    history.back(); // entri dari kunjungan sebelumnya (sebelum halaman dimuat ulang)
  });

  A.buka = function (nama, dariRiwayat) {
    if (!boleh(A.halaman[nama])) nama = 'beranda';
    tutupMenu();
    if (!dariRiwayat) catatRiwayat(nama);
    A.kini = nama;
    var p = A.halaman[nama], isi = document.getElementById('isi'), tanda = p.induk || nama; // halaman tanpa menu menandai menu induknya
    document.getElementById('judul').textContent = p.nama;
    document.querySelectorAll('[data-ke]').forEach(function (b) {
      if (b.getAttribute('data-ke') !== tanda) { b.removeAttribute('aria-current'); return; }
      b.setAttribute('aria-current', 'page');
      var g = b.closest('.grup[data-grup]');
      if (g) setGrup(g, true); // kelompok halaman yang dibuka selalu terlihat
    });
    document.querySelectorAll('nav.samping .grup').forEach(function (g) { g.classList.toggle('berisi-aktif', !!g.querySelector('[data-ke="' + tanda + '"]')); });
    window.scrollTo(0, 0);
    A.ganti(isi, A.memuat());
    Promise.resolve().then(function () { return A.tanpaGaris(p.isi); }).then(function (el) {
      if (HALAMAN_TAB[nama] && el instanceof Element) el = A.tabKartu(nama, el, TAB_PENDEK);
      if (A.kini === nama && isi.isConnected) A.ganti(isi, el);
    }, function (e) {
      if (isi.isConnected) A.ganti(isi, h('p.galat', e.message), h('button', { type: 'button', onclick: function () { A.buka(nama); } }, 'Coba lagi'));
    });
  };

  // Kelompok menu yang sedang terbuka disimpan selama tab browser masih terbuka
  var KUNCI_GRUP = 'triputri_grup';
  var grupTerbuka = function () { try { return JSON.parse(sessionStorage.getItem(KUNCI_GRUP) || '{}'); } catch (e) { return {}; } };
  function setGrup(el, buka, simpan) {
    el.querySelector('.grup-kepala').setAttribute('aria-expanded', buka ? 'true' : 'false');
    el.querySelector('.grup-isi').hidden = !buka;
    if (simpan) { var g = grupTerbuka(); g[el.getAttribute('data-grup')] = buka; sessionStorage.setItem(KUNCI_GRUP, JSON.stringify(g)); }
  }

  var IKON_GRUP = { 'Toko': 'toko', 'Gym': 'gym', 'Homestay': 'rumah', 'Laporan': 'grafik', 'Sistem': 'perisai' };
  var WARNA_GRUP = { 'Toko': 'toko', 'Gym': 'gym', 'Homestay': 'homestay', 'Laporan': 'laporan', 'Sistem': 'sistem' };

  /*
   * Susunan menu di satu tempat: semua halaman satu usaha berkumpul di kelompok usaha itu
   * (harian di atas, "Kelola" untuk admin di bawah). [kelompok, urutan, label, ikon, kelola]
   */
  var SUSUNAN = {
    toko: ['Toko', 10, 'Catatan harian', 'catatan'], tokoBon: ['Toko', 11, 'Bon pelanggan', 'struk'], tokoStok: ['Toko', 12, 'Stok galon', 'tetes'],
    tokoTutup: ['Toko', 13, 'Tutup kasir', 'kunci', 1], tokoRiwayat: ['Toko', 14, 'Riwayat', 'jam', 1], tokoAtur: ['Toko', 15, 'Pengaturan', 'atur', 1],
    gym: ['Gym', 20, 'Kasir gym', 'kasir'], gymMinuman: ['Gym', 21, 'Kasir minuman', 'gelas'], gymMember: ['Gym', 22, 'Daftar member', 'orang'], gymScan: ['Gym', 22.5, 'Scan kartu member', 'pindai'],
    gymStok: ['Gym', 23, 'Stok minuman', 'kotak'], gymTutup: ['Gym', 24, 'Tutup kasir', 'kunci', 1], gymRiwayat: ['Gym', 25, 'Riwayat', 'jam', 1], gymAtur: ['Gym', 26, 'Pengaturan', 'atur', 1],
    homestay: ['Homestay', 30, 'Papan kamar', 'kasur'], hsKalender: ['Homestay', 32, 'Kalender', 'kalender'],
    hsTamu: ['Homestay', 33, 'Daftar tamu', 'orang'], rental: ['Homestay', 34, 'Rental motor', 'motor'], hsRiwayat: ['Homestay', 35, 'Riwayat', 'jam', 1], hsAtur: ['Homestay', 36, 'Pengaturan', 'atur', 1],
    laporan: ['Laporan', 40, 'Laporan gabungan', 'grafik'], biaya: ['Laporan', 41, 'Biaya operasional', 'uang'],
    akun: ['Sistem', 70, 'Kelola akun', 'akun'], log: ['Sistem', 71, 'Log aktivitas', 'daftar'], arsip: ['Sistem', 72, 'Arsip & backup', 'kotak'], keamanan: ['Sistem', 73, 'Cek keamanan', 'perisai'], sistem: ['Sistem', 74, 'Pengaturan sistem', 'atur']
  };
  // Halaman pengaturan ditampilkan bertab (satu bagian per tab)
  var HALAMAN_TAB = { tokoAtur: 1, gymAtur: 1, hsAtur: 1 };
  var TAB_PENDEK = { 'Mitra kerja sama': 'Mitra', 'Check-out, formulir, dan kwitansi': 'Check-out & cetak', 'Penjualan TF / QRIS': 'Penjualan TF/QRIS', 'Minuman dan barang': 'Minuman & barang', 'Paket dan harga': 'Paket & harga', 'Kasir dan WhatsApp': 'Kasir & WhatsApp', 'Motor dan layanan': 'Motor & layanan', 'Reservasi dan cetak': 'Reservasi & cetak' };
  var susunanDipasang = false;
  function pasangSusunan() {
    if (susunanDipasang) return; susunanDipasang = true;
    Object.keys(SUSUNAN).forEach(function (k) {
      var p = A.halaman[k], s = SUSUNAN[k];
      if (p) { p.grup = s[0]; p.urut = s[1]; p.label = s[2]; p.ikon = s[3]; p.kelola = !!s[4]; }
    });
  }

  /** Menu dikelompokkan per usaha, diurutkan menurut "urut". Staff: kelompok selalu terbuka. Admin: satu kelompok terbuka. */
  function menu() {
    pasangSusunan();
    var kelompok = [], simpan = grupTerbuka(), staff = !A.adminKah();
    Object.keys(A.halaman).filter(function (k) { return boleh(A.halaman[k]) && !A.halaman[k].sembunyi; })
      .sort(function (a, b) { return (A.halaman[a].urut || 0) - (A.halaman[b].urut || 0); }).forEach(function (k) {
        var g = A.halaman[k].grup || '', akhir = kelompok[kelompok.length - 1];
        if (!akhir || akhir.nama !== g) kelompok.push(akhir = { nama: g, isi: [] });
        akhir.isi.push(k);
      });
    var tombol = function (k) { var p = A.halaman[k]; return h('button', { type: 'button', 'data-ke': k, onclick: function () { A.buka(k); } }, p.ikon && A.ikon(p.ikon), h('span', p.label || p.nama)); };
    // Isi kelompok: menu harian, lalu "Kelola" (khusus admin) kalau ada keduanya
    var isiGrup = function (daftar) {
      var harian = daftar.filter(function (k) { return !A.halaman[k].kelola; }), kelola = daftar.filter(function (k) { return A.halaman[k].kelola; });
      return harian.map(tombol).concat(kelola.length && harian.length ? [h('p.sub-grup', 'Kelola')] : [], kelola.map(tombol));
    };
    return kelompok.map(function (g, i) {
      if (!g.nama) return g.isi.map(tombol);
      var ikon = IKON_GRUP[g.nama] && h('span.grup-ikon', A.ikon(IKON_GRUP[g.nama])), warna = '.w-' + (WARNA_GRUP[g.nama] || 'sistem');
      if (staff) return h('div.grup.tetap' + warna, h('p.grup-judul', ikon, h('span', g.nama)), h('div.grup-isi', isiGrup(g.isi)));
      var id = 'grup-' + i, el = h('div.grup' + warna, { 'data-grup': g.nama },
        h('button.grup-kepala', { type: 'button', 'aria-controls': id, onclick: function () {
          var buka = el.querySelector('.grup-isi').hidden;
          if (buka) el.parentNode.querySelectorAll('.grup[data-grup]').forEach(function (x) { if (x !== el) setGrup(x, false, true); });
          setGrup(el, buka, true);
        } }, h('span', ikon, h('span.grup-nama', g.nama)), h('span.grup-kanan', h('span.grup-jumlah', String(g.isi.length)), h('span.panah', { 'aria-hidden': 'true' }))),
        h('div.grup-isi', { id: id }, isiGrup(g.isi)));
      setGrup(el, simpan[g.nama] === true); // kelompok halaman yang dibuka selalu terbuka (lihat A.buka)
      return el;
    });
  }

  // Pintasan di bawah layar HP: halaman yang paling sering dipakai tiap role
  var PINTAS = {
    stafftoko: [['toko', 'Catatan', 'catatan'], ['tokoBon', 'Bon', 'orang'], ['tokoStok', 'Galon', 'tetes']],
    staffgym: [['gym', 'Kasir', 'kasir'], ['gymMinuman', 'Minuman', 'gelas'], ['gymMember', 'Member', 'orang']],
    staffhomestay: [['homestay', 'Kamar', 'kasur'], ['rental', 'Motor', 'motor'], ['hsTamu', 'Tamu', 'orang']],
    admin: [['beranda', 'Beranda', 'beranda'], ['laporan', 'Laporan', 'grafik'], ['homestay', 'Kamar', 'kasur']]
  };
  function pintasan() {
    // Akun dengan beberapa peran: halaman utama tiap peran digabung (paling banyak 3 + Menu)
    var isi = [], ada = {};
    (A.adminKah() ? ['admin'] : (A.user.peran || [A.user.role])).forEach(function (p, i, semua) {
      (PINTAS[p] || []).slice(0, semua.length > 1 ? 2 : 3).forEach(function (x) { if (!ada[x[0]] && boleh(A.halaman[x[0]])) { ada[x[0]] = true; isi.push(x); } });
    });
    isi = isi.slice(0, 3);
    return h('nav.bawah', { 'aria-label': 'Pintasan' }, isi.map(function (x) {
      return h('button', { type: 'button', 'data-ke': x[0], onclick: function () { A.buka(x[0]); } }, A.ikon(x[2]), h('span', x[1]));
    }), h('button', { type: 'button', 'aria-label': 'Buka semua menu', onclick: function () { if (document.body.classList.contains('menu')) tutupMenu(); else bukaMenu(); } }, A.ikon('menu'), h('span', 'Menu')));
  }

  /** Staff yang hanya memegang satu unit langsung masuk ke halaman unitnya. */
  function awal() {
    var u = A.user.unit, ke = { toko: 'toko', gym: 'gym', homestay: 'homestay' };
    return !A.adminKah() && ke[u[0]] && boleh(A.halaman[ke[u[0]]]) ? ke[u[0]] : 'beranda';
  }

  // Kartu member lama berisi alamat aplikasi + #member-0042 (kartu baru berisi kode TCGYM:0042 yang hanya dibaca
  // dari halaman Scan kartu). Tautan lama tetap dilayani: langsung ke data member itu
  function bukaDariKartu() {
    var m = /^#member-(\w{1,10})$/.exec(location.hash);
    if (!m) return false;
    history.replaceState(history.state, '', location.pathname + location.search);
    if (!A.user || !boleh(A.halaman.gymMember)) return false;
    document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
    A.cariMemberAwal = m[1]; A.buka('gymMember');
    return true;
  }
  window.addEventListener('hashchange', function () { if (A.user && !A.user.wajib2fa) bukaDariKartu(); });

  A.tampil = function () {
    if (A.user.wajib2fa) { A.layarWajib2fa(); return; }
    A.ganti(akar, h('div.rangka',
      h('nav.samping', { 'aria-label': 'Menu utama' }, h('div.logo', h('img', { src: 'img/logo-192.png', alt: '', width: 44, height: 44 }), 'Tri Putri'),
        h('div.menu-isi', menu()),
        h('div.siapa', h('b', { id: 'nama-saya' }, A.user.nama), h('span', A.user.roleNama + (A.user.role === 'admin' && !A.adminSemua() ? ' ' + (A.user.unit || []).map(function (x) { return { toko: 'Toko', gym: 'Gym', homestay: 'Homestay' }[x]; }).join(' + ') : '')),
          h('div.siapa-tombol', h('button', { type: 'button', 'data-ke': 'saya', onclick: function () { A.buka('saya'); } }, 'Akun saya'), h('button', { type: 'button', onclick: A.keluar }, 'Keluar')),
          h('small.hak-cipta', A.hakCipta()))),
      h('div.tirai', { onclick: tutupMenu }),
      h('div.badan', h('header', h('img', { src: 'img/logo-192.png', alt: '', width: 44, height: 44 }), h('h1', { id: 'judul' }),
        // Muat ulang data halaman ini tanpa memuat ulang browser
        h('button.ikon-kepala.muat-ulang', { type: 'button', 'aria-label': 'Muat ulang data', title: 'Muat ulang data', onclick: function () {
          var b = this; b.classList.add('berputar'); setTimeout(function () { b.classList.remove('berputar'); }, 700);
          A.buka(A.kini); if (A.cekNotif) A.cekNotif();
        } }, A.ikon('muatUlang')),
        boleh(A.halaman.notif) && h('button.lonceng.ikon-kepala', { type: 'button', 'aria-label': 'Pemberitahuan', title: 'Pemberitahuan', onclick: function () { A.buka('notif'); } },
          A.ikon('lonceng'), h('span.lencana', { id: 'lencana', hidden: true }))),
        h('main', { id: 'isi' }), pintasan())));
    riwayatSiap = false;
    mulaiNotif();
    if (!bukaDariKartu()) A.buka(awal());
  };

  // ---------- Pemberitahuan di aplikasi ----------
  // Dibaca saat aplikasi dibuka, setiap 2 menit selama layar terlihat, dan saat kembali ke aplikasi.
  // Yang sudah dilihat diingat di HP ini (waktu pemberitahuan terakhir yang dibuka).
  var jamNotif = null, notifTerlihat = {}, notifPertama = true;
  var kunciLihat = function () { return 'triputri_notif_' + A.user.id; };
  A.notifDilihat = function () { return localStorage.getItem(kunciLihat()) || ''; };
  A.tandaiNotif = function () { if (A.notifTerakhir && A.notifTerakhir.length) localStorage.setItem(kunciLihat(), A.notifTerakhir[0].waktu); perbaruiLencana(); };
  function perbaruiLencana() {
    var l = document.getElementById('lencana');
    if (!l) return;
    var n = (A.notifTerakhir || []).filter(function (x) { return x.waktu > A.notifDilihat(); }).length;
    l.textContent = n > 9 ? '9+' : String(n); l.hidden = !n;
  }
  A.cekNotif = function () {
    if (!A.user || !boleh(A.halaman.notif) || document.visibilityState === 'hidden') return Promise.resolve();
    return A.api('notif').then(function (r) {
      var baru = r.notif.filter(function (x) { return !notifTerlihat[x.id] && x.waktu > A.notifDilihat(); });
      r.notif.forEach(function (x) { notifTerlihat[x.id] = true; });
      A.notifTerakhir = r.notif;
      perbaruiLencana();
      if (!notifPertama && baru.length) A.pesan(baru.length === 1 ? baru[0].judul + ': ' + baru[0].isi.slice(0, 90) : baru.length + ' pemberitahuan baru. Ketuk lonceng di atas.');
      notifPertama = false;
    }, function () {});
  };
  function mulaiNotif() {
    clearInterval(jamNotif); notifTerlihat = {}; notifPertama = true; A.notifTerakhir = [];
    if (!boleh(A.halaman.notif)) return;
    A.cekNotif();
    jamNotif = setInterval(A.cekNotif, 120000);
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && A.user) A.cekNotif(); });

  A.mulai = function () {
    document.querySelectorAll('dialog').forEach(function (d) { d.close(); });
    if (!A.token()) { A.layarMasuk(); return; }
    A.ganti(akar, h('div.layar-muat', A.memuat(0), h('p', 'Tri Putri')));
    A.api('profil').then(function (r) {
      A.user = r.user;
      A.tampil();
      if (r.versi !== A.VERSI) A.pesan('Versi server (' + r.versi + ') berbeda dengan aplikasi (' + A.VERSI + '). Muat ulang halaman, atau perbarui Apps Script.', true);
    }, function (e) {
      if (e.kode === 'SESI') { A.simpanToken(''); A.layarMasuk(); return; }
      A.ganti(akar, h('div.tunggu', h('p.galat', e.message), h('button', { type: 'button', onclick: A.mulai }, 'Coba lagi')));
    });
  };

  // Tolak ditampilkan di dalam bingkai situs lain (clickjacking)
  if (window.top !== window.self) { A.ganti(akar, h('p.tunggu', 'Buka aplikasi ini langsung di browser.')); return; }
  A.mulai();
})();
