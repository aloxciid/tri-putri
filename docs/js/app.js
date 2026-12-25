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
      if (b.getAttribute('data-ke') === nama) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    document.body.classList.remove('menu');
    isi.replaceChildren(A.memuat());
    Promise.resolve().then(p.isi).then(function (el) { if (A.kini === nama && isi.isConnected) isi.replaceChildren(el); }, function (e) {
      if (isi.isConnected) isi.replaceChildren(h('p.galat', e.message), h('button', { type: 'button', onclick: function () { A.buka(nama); } }, 'Coba lagi'));
    });
  };

  /** Menu dikelompokkan per unit, diurutkan menurut "urut". */
  function menu() {
    var grup = '', isi = [];
    Object.keys(A.halaman).filter(function (k) { return boleh(A.halaman[k]); })
      .sort(function (a, b) { return (A.halaman[a].urut || 0) - (A.halaman[b].urut || 0); }).forEach(function (k) {
        var p = A.halaman[k];
        if ((p.grup || '') !== grup) { grup = p.grup || ''; if (grup) isi.push(h('p.grup-menu', grup)); }
        isi.push(h('button', { type: 'button', 'data-ke': k, onclick: function () { A.buka(k); } }, p.nama));
      });
    return isi;
  }

  /** Staff yang hanya memegang satu unit langsung masuk ke halaman unitnya. */
  function awal() {
    var u = A.user.unit, ke = { toko: 'toko' };
    return u.length === 1 && ke[u[0]] && boleh(A.halaman[ke[u[0]]]) ? ke[u[0]] : 'beranda';
  }

  A.tampil = function () {
    if (A.user.wajib2fa) { A.layarWajib2fa(); return; }
    var tutup = function () { document.body.classList.remove('menu'); };
    akar.replaceChildren(h('div.rangka',
      h('nav', { 'aria-label': 'Menu utama' }, h('div.logo', h('img', { src: 'img/logo-192.png', alt: '', width: 44, height: 44 }), 'Tri Putri'),
        menu(),
        h('div.siapa', h('b', { id: 'nama-saya' }, A.user.nama), h('span', A.user.roleNama), h('button', { type: 'button', onclick: A.keluar }, 'Keluar'))),
      h('div.tirai', { onclick: tutup }),
      h('div.badan', h('header', h('button.menu', { type: 'button', onclick: function () { document.body.classList.toggle('menu'); } }, h('span.garis', { 'aria-hidden': 'true' }), 'Menu'), h('h1', { id: 'judul' }), h('img', { src: 'img/logo-192.png', alt: '', width: 44, height: 44 })),
        h('main', { id: 'isi' }))));
    A.buka(awal());
  };

  A.mulai = function () {
    document.querySelectorAll('dialog').forEach(function (d) { d.close(); });
    if (!A.token()) { A.layarMasuk(); return; }
    akar.replaceChildren(h('div.layar-muat', A.memuat(0), h('p', 'Tri Putri')));
    A.api('profil').then(function (r) {
      A.user = r.user;
      A.tampil();
      if (r.versi !== A.VERSI) A.pesan('Versi server (' + r.versi + ') berbeda dengan aplikasi (' + A.VERSI + '). Muat ulang halaman, atau perbarui Apps Script.', true);
    }, function (e) {
      if (e.kode === 'SESI') { A.simpanToken(''); A.layarMasuk(); return; }
      akar.replaceChildren(h('div.tunggu', h('p.galat', e.message), h('button', { type: 'button', onclick: A.mulai }, 'Coba lagi')));
    });
  };

  // Tolak ditampilkan di dalam bingkai situs lain (clickjacking)
  if (window.top !== window.self) { akar.replaceChildren(h('p.tunggu', 'Buka aplikasi ini langsung di browser.')); return; }
  A.mulai();
})();
