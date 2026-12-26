/* Kerangka aplikasi: menu, perpindahan halaman, dan penyalaan. */
(function () {
  'use strict';
  var h = A.h, akar = document.getElementById('akar');

  A.keluar = function () {
    document.body.classList.remove('menu');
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

  var boleh = function (p) { return p && (!p.role || p.role.indexOf(A.user.role) !== -1); };

  A.buka = function (nama) {
    if (!boleh(A.halaman[nama])) nama = 'beranda';
    A.kini = nama;
    var p = A.halaman[nama], isi = document.getElementById('isi');
    document.getElementById('judul').textContent = p.nama;
    document.querySelectorAll('nav [data-ke]').forEach(function (b) {
      if (b.getAttribute('data-ke') !== nama) { b.removeAttribute('aria-current'); return; }
      b.setAttribute('aria-current', 'page');
      var g = b.closest('.grup');
      if (g) setGrup(g, true); // kelompok halaman yang dibuka selalu terlihat
    });
    document.body.classList.remove('menu');
    A.ganti(isi, A.memuat());
    Promise.resolve().then(p.isi).then(function (el) { if (A.kini === nama && isi.isConnected) A.ganti(isi, el); }, function (e) {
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

  /** Menu dikelompokkan per unit (bisa dibuka-tutup), diurutkan menurut "urut". */
  function menu() {
    var kelompok = [], simpan = grupTerbuka();
    Object.keys(A.halaman).filter(function (k) { return boleh(A.halaman[k]); })
      .sort(function (a, b) { return (A.halaman[a].urut || 0) - (A.halaman[b].urut || 0); }).forEach(function (k) {
        var g = A.halaman[k].grup || '', akhir = kelompok[kelompok.length - 1];
        if (!akhir || akhir.nama !== g) kelompok.push(akhir = { nama: g, isi: [] });
        akhir.isi.push(k);
      });
    var tombol = function (k) { return h('button', { type: 'button', 'data-ke': k, onclick: function () { A.buka(k); } }, A.halaman[k].nama); };
    return kelompok.map(function (g, i) {
      // Halaman tanpa kelompok, atau kelompok berisi satu halaman, tampil biasa
      if (!g.nama || g.isi.length < 2) return g.isi.map(tombol);
      var id = 'grup-' + i, el = h('div.grup', { 'data-grup': g.nama },
        h('button.grup-kepala', { type: 'button', 'aria-controls': id, onclick: function () {
          setGrup(el, el.querySelector('.grup-isi').hidden, true);
        } }, h('span', g.nama), h('span.panah', { 'aria-hidden': 'true' })),
        h('div.grup-isi', { id: id }, g.isi.map(tombol)));
      setGrup(el, simpan[g.nama] === true); // selain itu tertutup; kelompok halaman yang dibuka selalu terbuka (lihat A.buka)
      return el;
    });
  }

  /** Staff yang hanya memegang satu unit langsung masuk ke halaman unitnya. */
  function awal() {
    var u = A.user.unit, ke = { toko: 'toko', gym: 'gym', homestay: 'homestay' };
    return A.user.role.indexOf('staff') === 0 && ke[u[0]] && boleh(A.halaman[ke[u[0]]]) ? ke[u[0]] : 'beranda';
  }

  A.tampil = function () {
    if (A.user.wajib2fa) { A.layarWajib2fa(); return; }
    var tutup = function () { document.body.classList.remove('menu'); };
    A.ganti(akar, h('div.rangka',
      h('nav', { 'aria-label': 'Menu utama' }, h('div.logo', h('img', { src: 'img/logo-192.png', alt: '', width: 44, height: 44 }), 'Tri Putri'),
        menu(),
        h('div.siapa', h('b', { id: 'nama-saya' }, A.user.nama), h('span', A.user.roleNama), h('button', { type: 'button', onclick: A.keluar }, 'Keluar'), h('small.hak-cipta', A.hakCipta()))),
      h('div.tirai', { onclick: tutup }),
      h('div.badan', h('header', h('img', { src: 'img/logo-192.png', alt: '', width: 44, height: 44 }), h('h1', { id: 'judul' }),
        h('button.menu', { type: 'button', 'aria-label': 'Buka menu', onclick: function () { document.body.classList.toggle('menu'); } }, 'Menu', h('span.garis', { 'aria-hidden': 'true' }))),
        h('main', { id: 'isi' }))));
    A.buka(awal());
  };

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
