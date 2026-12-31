/* Tri Putri: inti aplikasi (API, sandi, dan pembuat elemen). Tidak ada innerHTML di aplikasi ini. */
(function () {
  'use strict';
  var KUNCI = 'triputri_sesi';
  var A = window.A = { VERSI: '2.30.0', user: null, halaman: {} };
  /** Pesan singkat kalau versi Code.gs (server) dan aplikasi berbeda. */
  A.pesanVersi = function (server, aplikasi) {
    var angka = function (v) { return String(v).split('.').map(function (x) { return Number(x) || 0; }); };
    var a = angka(server), b = angka(aplikasi), lama = false;
    for (var i = 0; i < 3; i++) { if (a[i] !== b[i]) { lama = a[i] < b[i]; break; } }
    return lama ? 'Aplikasi belum di-update dari versi ' + server + ' ke ' + aplikasi + '.' // Code.gs belum ditempel
      : 'Muat ulang aplikasi: versi di HP ' + aplikasi + ', server sudah ' + server + '.'; // HP masih menyimpan aplikasi lama
  };

  // ---------- Elemen ----------
  /** h('div.kartu', {onclick: fn}, 'teks', anak...). Teks selalu masuk sebagai teks, bukan HTML. */
  A.h = function (nama, atribut) {
    var p = nama.split('.'), el = document.createElement(p[0]), mulai = 1;
    if (p.length > 1) el.className = p.slice(1).join(' ');
    if (atribut && typeof atribut === 'object' && !Array.isArray(atribut) && !(atribut instanceof Node)) {
      mulai = 2;
      Object.keys(atribut).forEach(function (k) {
        var v = atribut[k];
        if (v === undefined || v === null || v === false) return;
        if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    (function isi(daftar) {
      daftar.forEach(function (x) {
        if (Array.isArray(x)) isi(x);
        else if (x !== undefined && x !== null && x !== false) el.append(x instanceof Node ? x : String(x));
      });
    })(Array.prototype.slice.call(arguments, mulai));
    return el;
  };
  var h = A.h;

  /** Ganti isi elemen. Berbeda dengan replaceChildren, nilai kosong (false/null) dilewati, bukan ditulis sebagai teks. */
  /** Apakah akun ini memegang salah satu peran ini (peran utama atau akses tambahan). */
  A.punya = function (peran) {
    var milik = (A.user && (A.user.peran || [A.user.role])) || [];
    return milik.some(function (p) { return peran.indexOf(p) !== -1; });
  };
  A.adminKah = function () { return !!A.user && (A.user.role === 'admin' || A.user.role === 'superadmin'); };
  /** Usaha yang dipegang akun ini (toko, gym, homestay). Admin bisa dibatasi superadmin ke sebagian usaha. */
  A.pegangUnit = function (u) { return !!A.user && (A.user.unit || []).indexOf(u) !== -1; };
  /** Superadmin, atau admin yang memegang ketiga usaha: melihat biaya bersama dan laba gabungan. */
  A.adminSemua = function () {
    // Admin yang memegang satu homestay tidak termasuk (rekap homestay gabungan kedua lokasi)
    var u = (A.user && (A.user.unitLaporan || A.user.unit)) || [];
    return A.adminKah() && ['toko', 'gym', 'homestay'].every(function (x) { return u.indexOf(x) !== -1; });
  };

  A.ganti = function (el) {
    var isi = [];
    (function rata(a) { a.forEach(function (x) { if (Array.isArray(x)) rata(x); else if (x !== false && x !== null && x !== undefined) isi.push(x); }); })(Array.prototype.slice.call(arguments, 1));
    el.replaceChildren.apply(el, isi);
  };

  /** Tampilan memuat: logo berdenyut dan kerangka isi yang berkilau. */
  /** Tanda kecil "sedang memuat" dengan teks, misalnya saat tanggal diganti. */
  A.tandaMuat = function (teks) { return h('p.tanda-muat', { role: 'status' }, h('span.putar', { 'aria-hidden': 'true' }), teks || 'Memuat…'); };
  /** Kunci (ya) atau buka bagian layar selama data dimuat: tidak bisa diketik atau ditekan, tampil pudar. */
  A.kunciMuat = function (els, ya) {
    els.forEach(function (e) {
      if (!e) return;
      e.inert = !!ya; e.classList.toggle('sedang-muat', !!ya);
      if (ya) e.setAttribute('aria-busy', 'true'); else e.removeAttribute('aria-busy');
      if (e.tagName === 'BUTTON') e.disabled = !!ya;
    });
  };
  A.memuat = function (baris) {
    var k = [];
    for (var i = 0; i < (baris === undefined ? 3 : baris); i++) k.push(h('div.kerangka-blok', h('span'), h('span'), h('span')));
    return h('div.memuat', { role: 'status' }, h('div.memuat-logo', h('img', { src: 'img/logo-192.png', alt: '' }), h('span.cincin')),
      h('span.sr', 'Memuat…'), k.length > 0 && h('div.kerangka', k));
  };

  // Ikon garis sederhana (dibuat lewat DOM, tanpa file luar)
  var IKON = {
    user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
    gembok: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    pindai: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10',
    cari: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    mata: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    lonceng: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
    muatUlang: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5',
    motor: 'M5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM19 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7.5 15.5h6l3-6h-3M13.5 9.5L12 6H9M5 13l2.5-4H11',
    mataTutup: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 4l16 16',
    perisai: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    tiket: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM10 7v10',
    toko: 'M4 10h16l-1-5H5zM5 10v10h14V10M10 20v-5h4v5',
    gym: 'M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12',
    rumah: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
    beranda: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    grafik: 'M4 20h16M7 16v-5M12 16V7M17 16v-8',
    atur: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
    menu: 'M4 7h16M4 12h16M4 17h16',
    catatan: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
    kasir: 'M3 7h18v12H3zM3 11h18M7 15h3',
    kasur: 'M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M6.5 11.5h.01',
    gelas: 'M6 3h12l-2 18H8zM6.5 8h11',
    kalender: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
    orang: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    kunci: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    tetes: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
    struk: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    jam: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    daftar: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    kotak: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
    uang: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6.5 12h.01M17.5 12h.01',
    tambahKal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M12 12.5v5M9.5 15h5',
    akun: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5'
  };
  /** Muat skrip tambahan hanya saat dibutuhkan (misalnya pembaca QR). Hanya berkas di daftar ini yang boleh (Trusted Types). */
  var SKRIP_BOLEH = ['js/jsqr.js'], kebijakanSkrip = null, skripDimuat = {};
  A.muatSkrip = function (src) {
    if (skripDimuat[src]) return skripDimuat[src];
    skripDimuat[src] = new Promise(function (ok, gagal) {
      if (SKRIP_BOLEH.indexOf(src) === -1) { gagal(new Error('Skrip tidak diizinkan.')); return; }
      if (!kebijakanSkrip && window.trustedTypes && trustedTypes.createPolicy) {
        kebijakanSkrip = trustedTypes.createPolicy('triputri-skrip', { createScriptURL: function (u) {
          if (SKRIP_BOLEH.indexOf(String(u).split('?')[0]) === -1) throw new Error('Skrip tidak diizinkan.');
          return u;
        } });
      }
      var s = document.createElement('script'), url = src + '?v=' + A.VERSI;
      s.src = kebijakanSkrip ? kebijakanSkrip.createScriptURL(url) : url;
      s.onload = function () { ok(); };
      s.onerror = function () { delete skripDimuat[src]; s.remove(); gagal(new Error('Gagal memuat. Periksa internet lalu coba lagi.')); };
      document.head.appendChild(s);
    });
    return skripDimuat[src];
  };
  A.ikon = function (nama) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ikon');
    p.setAttribute('d', IKON[nama]); s.appendChild(p);
    return s;
  };
  A.kolomIkon = function (label, ikon, input, bantuan) {
    return h('label.kolom', h('span', label), h('div.dengan-ikon', A.ikon(ikon), input), bantuan && h('small', bantuan));
  };

  A.kolom = function (label, input, bantuan) {
    return h('label.kolom', h('span', label), input, bantuan && h('small', bantuan));
  };
  /**
   * Halaman berisi banyak kartu (mis. pengaturan) → tab: satu kartu tampil penuh, judulnya jadi tab.
   * Tab terakhir diingat selama tab browser terbuka, jadi setelah simpan tetap di tab yang sama.
   */
  /** Tab umum: daftar [judul, isi]. Tab terakhir diingat per kunci selama tab browser terbuka. */
  A.tab = function (kunci, daftar) {
    daftar = daftar.filter(Boolean);
    var simpanan = 'triputri_tab_' + kunci, aktif = Number(sessionStorage.getItem(simpanan)) || 0;
    if (aktif >= daftar.length) aktif = 0;
    var tombol = [], panel = [];
    daftar.forEach(function (x, i) {
      var id = 'tab-' + kunci + '-' + i;
      panel.push(h('div.tab-panel', { id: id, role: 'tabpanel', 'data-judul': x[0], hidden: i !== aktif }, x[1]));
      tombol.push(h('button', { type: 'button', role: 'tab', 'aria-controls': id, 'aria-selected': i === aktif ? 'true' : 'false', onclick: function () { pilih(i); } }, x[0]));
    });
    function pilih(i) {
      tombol.forEach(function (b, j) { b.setAttribute('aria-selected', i === j ? 'true' : 'false'); panel[j].hidden = i !== j; });
      sessionStorage.setItem(simpanan, String(i));
      tombol[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return h('div.tab-halaman', h('div.tab-bar', { role: 'tablist' }, tombol), panel);
  };
  /** Halaman berisi banyak kartu (mis. pengaturan) → satu kartu per tab, judul kartu jadi nama tab. */
  /** Daftar pilihan (bank, penjualan TF, sumber pemesanan) yang diubah satu per satu: hapus dengan tombol, tambah lewat kotak isian.
   kunci = pilihan yang tidak boleh dihapus (tetap paling atas). */
  A.editorDaftar = function (awal, label, contoh, kunci) {
    var isi = awal.slice(), daftar = h('ul.daftar-pilih'), salah = h('p.galat', { hidden: true });
    var masuk = h('input', { maxlength: 40, placeholder: contoh, 'aria-label': 'Tambah ' + label, enterkeyhint: 'done' });
    var gambar = function () {
      daftar.replaceChildren.apply(daftar, isi.map(function (x, i) {
        if (kunci && x === kunci) return h('li.terkunci', { title: 'Tidak bisa dihapus' }, h('span', x), A.ikon('gembok'));
        return h('li', h('span', x), h('button.hapus-pilih', { type: 'button', 'aria-label': 'Hapus ' + x, title: 'Hapus', disabled: isi.length === 1, onclick: function () { isi.splice(i, 1); gambar(); } }, '×'));
      }));
    };
    var tambah = function () {
      var v = masuk.value.trim(); salah.hidden = true;
      if (!v) return;
      if (isi.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) { salah.textContent = v + ' sudah ada.'; salah.hidden = false; return; }
      if (isi.length >= 30) { salah.textContent = 'Paling banyak 30 pilihan.'; salah.hidden = false; return; }
      // Pilihan "Lainnya" tetap paling bawah
      var j = isi.map(function (x) { return x.toLowerCase(); }).indexOf('lainnya');
      if (j === -1) isi.push(v); else isi.splice(j, 0, v);
      masuk.value = ''; gambar(); masuk.focus();
    };
    masuk.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); tambah(); } });
    gambar();
    return { el: h('div.editor-daftar', daftar, h('div.tambah-pilih', masuk, h('button', { type: 'button', onclick: tambah }, 'Tambah')), salah),
      nilai: function () { if (masuk.value.trim()) tambah(); return isi.slice(); } };
  };
  A.tabKartu = function (kunci, root, pendek) {
    var kartu = Array.prototype.filter.call(root.querySelectorAll('section.kartu'), function (s) { return !s.parentElement.closest('section.kartu'); });
    if (kartu.length < 2) return root;
    // Isi lain di luar kartu (mis. penjelasan di atas) tetap di atas tab
    var lain = Array.prototype.filter.call(root.children, function (c) { return !c.matches('section.kartu') && !c.querySelector('section.kartu'); });
    var t = A.tab(kunci, kartu.map(function (s, i) { var j = (s.querySelector('h2') || {}).textContent || 'Bagian ' + (i + 1); return [(pendek && pendek[j]) || j, s]; }));
    t.prepend.apply(t, lain);
    return t;
  };
  A.sandi = function (atribut) {
    var i = h('input', Object.assign({ type: 'password', required: true, maxlength: 100, autocapitalize: 'none', spellcheck: 'false' }, atribut));
    var b = h('button.lihat', { type: 'button', 'aria-label': 'Tampilkan password', 'aria-pressed': 'false', onclick: function () {
      var buka = i.type === 'password';
      i.type = buka ? 'text' : 'password';
      b.setAttribute('aria-label', buka ? 'Sembunyikan password' : 'Tampilkan password');
      b.setAttribute('aria-pressed', buka ? 'true' : 'false');
      A.ganti(b, A.ikon(buka ? 'mataTutup' : 'mata'));
    } }, A.ikon('mata'));
    var w = h('span.sandi', i, b);
    w.input = i;
    return w;
  };
  A.pilihan = function (atribut, daftar, terpilih) {
    var s = h('select', atribut, daftar.map(function (x) { return h('option', { value: x[0] }, x[1]); }));
    if (terpilih !== undefined) s.value = terpilih;
    return s;
  };

  A.pesan = function (teks, salah) {
    var el = h('div.roti' + (salah ? '.salah' : ''), teks);
    document.getElementById('pesan').replaceChildren(el);
    setTimeout(function () { el.remove(); }, salah ? 6000 : 3000);
  };

  /** Dialog bawaan browser: fokus terkurung dan Esc berfungsi. */
  A.dialog = function (judul, isi) {
    var d = h('dialog', h('div.dialog-kepala', h('h2', judul),
      h('button.polos.tutup-x', { type: 'button', 'aria-label': 'Tutup', title: 'Tutup', onclick: function () { d.close(); } }, '×')), isi);
    // Tombol kembali di HP menutup dialog ini dulu (lihat app.js), bukan meninggalkan halaman
    if (A.riwayatDialog) A.riwayatDialog(d);
    d.addEventListener('close', function () { d.remove(); });
    document.body.append(d);
    d.showModal();
    return d;
  };

  /**
   * Daftar dengan kotak cari dan halaman.
   * o: { data, baris(item) -> li, cari(item) -> teks yang dicari, saring(item) -> boolean, per, kelas, placeholder, kosong, alat }
   * Kembalian punya .segarkan() (setelah saringan luar berubah) dan .ganti(dataBaru).
   */
  A.daftarCari = function (o) {
    var per = o.per || 15, hal = 0, data = o.data || [], tunda;
    var ul = h(o.kelas || 'ul.daftar'), nav = h('div.halaman-nav'), info = h('p.redup.jumlah-cari');
    var q = o.cari ? h('input.cari', { type: 'search', placeholder: o.placeholder || 'Cari', 'aria-label': o.placeholder || 'Cari', autocomplete: 'off', enterkeyhint: 'search' }) : null;
    if (q && o.awal) q.value = o.awal; // kata pencarian awal (misalnya dari kode QR kartu member)
    var baris = (q || o.alat) && h('div.cari-baris', q && h('div.dengan-ikon', A.ikon('cari'), q), o.alat);
    var w = h('div.daftar-cari', baris, info, ul, nav);
    var rata = function (s) { return String(s === undefined || s === null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    function hasil() {
      var kata = q ? rata(q.value).trim().split(/\s+/).filter(Boolean) : [];
      return data.filter(function (x) {
        if (o.saring && !o.saring(x)) return false;
        if (!kata.length) return true;
        var t = rata(o.cari(x));
        return kata.every(function (k) { return t.indexOf(k) !== -1; });
      });
    }
    function tampil(gulir) {
      var rows = hasil(), n = Math.max(1, Math.ceil(rows.length / per)), dicari = q && q.value.trim();
      if (hal >= n) hal = n - 1;
      A.ganti(ul, rows.length ? rows.slice(hal * per, hal * per + per).map(o.baris)
        : h('li.kosong', h('p.redup', dicari ? 'Tidak ada yang cocok dengan "' + dicari + '".' : (o.kosong || 'Belum ada data.'))));
      info.textContent = dicari ? rows.length + ' hasil' : '';
      info.hidden = !dicari;
      if (q) baris.hidden = !o.alat && data.length < (o.cariMin || 6) && !dicari;
      var ke = function (i) { return function () { hal = i; tampil(true); }; };
      A.ganti(nav, n > 1 && [h('button', { type: 'button', disabled: hal === 0, onclick: ke(hal - 1), 'aria-label': 'Halaman sebelumnya' }, '‹ Sebelumnya'),
        h('span', hal + 1 + ' / ' + n), h('button', { type: 'button', disabled: hal >= n - 1, onclick: ke(hal + 1), 'aria-label': 'Halaman berikutnya' }, 'Berikutnya ›')]);
      if (gulir) w.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    if (q) q.addEventListener('input', function () { clearTimeout(tunda); tunda = setTimeout(function () { hal = 0; tampil(); }, 150); });
    w.segarkan = function () { hal = 0; tampil(); };
    w.ganti = function (baru) { data = baru || []; hal = 0; tampil(); };
    w.kotakCari = q;
    tampil();
    return w;
  };

  /** Formulir dengan penahan tekan ganda. kirim(form) mengembalikan Promise. */
  A.form = function (isi, tombol, kirim, kelas) {
    var salah = h('p.galat', { role: 'alert' });
    var b = h('button.utama' + (kelas ? '.' + kelas : ''), { type: 'submit' }, tombol);
    var f = h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (b.disabled) return;
      b.disabled = true; A.ganti(b, h('span.putar', { 'aria-hidden': 'true' }), 'Memproses…'); salah.textContent = '';
      Promise.resolve().then(function () { return A.tanpaGaris(function () { return kirim(f); }); }).catch(function (err) {
        if (err.kode !== 'BATAL') salah.textContent = err.message;
      }).then(function () { b.disabled = false; A.ganti(b, tombol); });
    } }, isi, salah, b);
    return f;
  };

  // ---------- Waktu ----------
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  A.namaBulan = function (b) { return BULAN[Number(b.slice(5, 7)) - 1] + ' ' + b.slice(0, 4); };
  A.waktu = function (iso) {
    return iso ? Number(iso.slice(8, 10)) + ' ' + BULAN[Number(iso.slice(5, 7)) - 1].slice(0, 3) + ' ' + iso.slice(0, 4) + ', ' + iso.slice(11, 16) : '-';
  };
  A.waktuMs = function (ms) {
    return new Date(ms).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  // ---------- Password ----------
  var LEMAH = /(password|sandi|qwerty|asdf|admin|triputri|tri\.?putri|12345|11111|00000|abcde|bismillah|indonesia|lombok)/i;
  /**
   * Server tidak pernah menerima password asli, jadi kekuatannya diperiksa di sini.
   * Staff dan admin: bebas, minimal 6 karakter. Superadmin (ketat): minimal 10 karakter, huruf + angka/simbol, tidak mudah ditebak.
   */
  A.cekSandi = function (sandi, username, ketat) {
    if (!ketat) return sandi.length < 6 ? 'Password minimal 6 karakter.' : '';
    if (sandi.length < 10) return 'Password superadmin minimal 10 karakter.';
    if (!/[a-zA-Z]/.test(sandi) || !/[^a-zA-Z]/.test(sandi)) return 'Pakai gabungan huruf dan angka atau simbol.';
    if (LEMAH.test(sandi) || new Set(sandi).size < 6) return 'Password terlalu mudah ditebak.';
    if (username && sandi.toLowerCase().indexOf(username.toLowerCase()) !== -1) return 'Password tidak boleh memuat username.';
    return '';
  };

  A.kunciSandi = function (sandi, username) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('Buka aplikasi lewat alamat https.'));
    var e = new TextEncoder();
    return crypto.subtle.importKey('raw', e.encode(sandi.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 300000,
        salt: e.encode('tri-putri/v1/' + username.trim().toLowerCase()) }, k, 256);
    }).then(function (b) {
      return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  };

  // ---------- Sesi dan API ----------
  A.token = function () { return localStorage.getItem(KUNCI) || ''; };
  A.simpanToken = function (t) { if (t) localStorage.setItem(KUNCI, t); else localStorage.removeItem(KUNCI); };

  function galat(pesan, kode) { var e = new Error(pesan); e.kode = kode || ''; return e; }

  function alamat() {
    var u = window.CONFIG.API_URL;
    if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) return u;
    if (location.hostname === 'localhost' && u === '/api') return u; // pengujian
    throw galat('Aplikasi belum terhubung ke server. Isi API_URL di js/config.js.', 'BELUM');
  }

  function acakReq() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12))).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }

  A.api = function (aksi, data, reqId) {
    reqId = reqId || acakReq();
    // Permintaan karena ketukan/tombol: garis memuat tipis + ketukan lain ditahan sampai jawaban datang (cegah klik dobel).
    // Pemeriksaan latar (lonceng tiap 2 menit) tidak ditahan.
    // Membuka halaman dan menyimpan formulir sudah punya tanda memuat sendiri (kerangka halaman, tombol "Memproses…"): tanpa garis
    var milikPengguna = !API_LATAR[aksi] && tenang === 0 && Date.now() - ketukTerakhir < 1500, sudah = false;
    var tombol = milikPengguna && tombolTerakhir && tombolTerakhir.isConnected ? tombolTerakhir : null;
    var lepas = function () {
      if (milikPengguna && !sudah) { sudah = true; A.sibuk(-1); if (tombol) { tombol.classList.remove('menunggu'); tombol.removeAttribute('aria-busy'); } }
    };
    if (milikPengguna) { A.sibuk(1); if (tombol) { tombol.classList.add('menunggu'); tombol.setAttribute('aria-busy', 'true'); } }
    return Promise.resolve().then(function () {
      return fetch(alamat(), { method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'follow',
        body: JSON.stringify({ aksi: aksi, token: A.token(), data: data || {}, reqId: reqId }) });
    }).catch(function (e) {
      lepas(); throw e.kode ? e : galat('Tidak bisa terhubung ke server. Periksa internet Anda.', 'JARINGAN');
    }).then(function (r) { return r.json(); }).catch(function (e) {
      lepas(); throw e.kode ? e : galat('Jawaban server tidak terbaca. Coba lagi.', 'SERVER');
    }).then(function (j) {
      lepas(); // jawaban sudah datang: sebelum meminta password/alasan, ketukan dibuka lagi
      if (j.ok) {
        // Tanggal tutup kasir terakhir tiap laci, untuk isian tanggal catat susulan
        var s = j.data && (j.data.susulan || (j.data.user && j.data.user.susulan));
        if (s && s.hariIni) A.susulan = s;
        return j.data;
      }
      if (j.kode === 'KONFIRMASI') return A.mintaSandi().then(function () { return A.api(aksi, data, reqId); });
      if (j.kode === 'ALASAN') return A.mintaAlasan(j.error).then(function (a) { return A.api(aksi, Object.assign({}, data, { alasan: a }), reqId); });
      if (j.kode === 'SESI' && A.user) { A.simpanToken(''); A.user = null; A.mulai(); A.pesan(j.error, true); }
      var e = galat(j.error || 'Terjadi kesalahan.', j.kode); e.data = j.data; throw e;
    });
  };

  /**
   * Tombol yang harus menunggu server (atau gambar) sebelum popup muncul: garis memuat tipis di atas layar dan
   * lapisan transparan yang menahan ketukan lain, jadi popup tidak terbuka dua kali. Ketukan selama menunggu diabaikan.
   */
  var sibukBuka = false, lapisBuka = null, jalanSibuk = 0, jamLama = 0, tenang = 0;
  /**
   * Jalankan pekerjaan yang sudah punya tanda memuat sendiri (buka halaman, kirim formulir): selama berjalan, permintaannya
   * tidak menampilkan garis memuat global, supaya tidak ada dua tanda memuat sekaligus.
   */
  A.tanpaGaris = function (fn) {
    tenang++;
    var selesai = function () { tenang = Math.max(0, tenang - 1); };
    var janji;
    try { janji = Promise.resolve(fn()); } catch (e) { selesai(); return Promise.reject(e); }
    janji.then(selesai, selesai);
    return janji;
  };
  var API_LATAR = { notif: 1, gymCariMember: 1 }; // dipanggil otomatis di latar (lonceng, saran nama member saat mengetik), bukan karena ketukan
  var ketukTerakhir = 0, tombolTerakhir = null;
  // Tombol yang terakhir diketuk: selama permintaannya berjalan tombol itu memutar tanda memuat (terlihat juga di dalam popup)
  var catatKetuk = function (e) { ketukTerakhir = Date.now(); var b = e.target && e.target.closest && e.target.closest('button'); tombolTerakhir = b && b.type !== 'submit' ? b : null; };
  ['pointerdown', 'click'].forEach(function (j) { document.addEventListener(j, catatKetuk, true); });
  // Enter/Spasi hanya dihitung ketukan kalau sedang di tombol (mengetik spasi di kotak isian bukan ketukan; Enter di formulir lewat submit)
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('button, [role=button], a[href], summary')) catatKetuk(e);
  }, true);
  document.addEventListener('submit', function () { ketukTerakhir = Date.now(); }, true);
  /**
   * Garis memuat tipis di atas layar + lapisan transparan penahan ketukan, selama ada yang ditunggu (n: +1 mulai, -1 selesai).
   * Lebih dari 20 detik (sinyal lambat): lapisan berhenti menahan supaya aplikasi tidak terasa macet, garis tetap tampil.
   */
  A.sibuk = function (n) {
    jalanSibuk = Math.max(0, jalanSibuk + n);
    var aktif = jalanSibuk > 0 || sibukBuka;
    if (aktif) {
      if (!lapisBuka) lapisBuka = h('div.muat-buka', { role: 'progressbar', 'aria-label': 'Memuat' }, h('span'));
      // Popup terbuka tampil di lapisan teratas browser, jadi garisnya ikut masuk ke popup itu
      var atas = document.querySelectorAll('dialog[open]');
      var wadah = atas.length ? atas[atas.length - 1] : document.body;
      if (lapisBuka.parentNode !== wadah) wadah.append(lapisBuka);
      if (lapisBuka.hidden) { lapisBuka.hidden = false; lapisBuka.classList.remove('lama'); clearTimeout(jamLama); jamLama = setTimeout(function () { lapisBuka.classList.add('lama'); }, 20000); }
    } else if (lapisBuka) { lapisBuka.hidden = true; clearTimeout(jamLama); }
  };
  A.tunggu = function (kerja) {
    if (sibukBuka) return Promise.resolve();
    sibukBuka = true; A.sibuk(0);
    var selesai = function () { sibukBuka = false; A.sibuk(0); };
    return Promise.resolve().then(kerja).then(selesai, function (e) { selesai(); if (e && e.message) A.pesan(e.message, true); });
  };

  /**
   * Isian "Tanggal catatan" untuk catat susulan: bawaan hari ini; bisa dipilih hari sebelumnya yang kasir lacinya ('toko' / 'gym')
   * belum ditutup. awal = tanggal catatan yang sedang diubah. .nilai() -> tanggal kalau diganti (undefined = tidak diganti).
   */
  A.isianTanggal = function (laci, awal) {
    var s = A.susulan || (A.user && A.user.susulan) || {}, hari = s.hariIni || new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    var geser = function (t, n) { return new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
    var i = h('input', { type: 'date', required: true, max: hari, value: awal || hari }), ket = h('small'), akhir = '';
    var el = h('label.kolom.tanggal-catat', h('span', 'Tanggal catatan'), i, ket);
    var atur = function () {
      var susul = i.value && i.value < hari;
      el.classList.toggle('susulan', !!susul);
      ket.textContent = susul ? 'Catat susulan untuk ' + A.tglPanjang(i.value) + '. Masuk tutup kasir tanggal itu.'
        : 'Hari ini. Ganti kalau mencatat yang lupa dicatat di hari sebelumnya' + (akhir ? ' (paling awal ' + A.tglPanjang(geser(akhir, 1)) + '; ' + A.tglPanjang(akhir) + ' sudah tutup kasir)' : '') + '.';
    };
    el.laci = function (l) {
      akhir = (l === 'gym' ? s.gym : s.toko) || '';
      if (akhir) i.min = geser(akhir, 1); else i.removeAttribute('min');
      atur();
    };
    el.nilai = function () {
      if (!i.value) throw new Error('Isi tanggal catatan.');
      if (i.value > hari) throw new Error('Tanggal catatan tidak boleh setelah hari ini.');
      return i.value === (awal || hari) ? undefined : i.value;
    };
    i.addEventListener('change', atur); i.addEventListener('input', atur);
    el.laci(laci);
    return el;
  };
  /** Tanda kecil di daftar untuk catatan susulan: tanggal catatannya. */
  A.tandaSusulan = function (x) { return x && x.susulan && x.tanggal ? h('span.tanda.susulan', 'Susulan ' + A.tglPendek(x.tanggal)) : null; };

  A.mintaSandi = function () {
    return new Promise(function (ok, batal) {
      var s = A.sandi({ autocomplete: 'current-password', autofocus: true }), beres = false;
      var d = A.dialog('Masukkan password', A.form([
        h('p', 'Tindakan ini penting, jadi perlu dipastikan memang Anda. Berlaku 10 menit.'), A.kolom('Password Anda', s)
      ], 'Lanjutkan', function () {
        return A.kunciSandi(s.input.value, A.user.username).then(function (k) { return A.api('konfirmasi', { kunci: k }); })
          .then(function () { beres = true; d.close(); ok(); });
      }));
      d.addEventListener('close', function () { if (!beres) batal(galat('Dibatalkan.', 'BATAL')); });
    });
  };

  A.mintaAlasan = function (pesan) {
    return new Promise(function (ok, batal) {
      var i = h('input', { required: true, maxlength: 150, autofocus: true, placeholder: 'Misalnya: salah input harga, tamu batal' }), beres = false;
      var d = A.dialog('Tulis alasan', A.form([h('p', pesan), A.kolom('Alasan (tercatat di log)', i)], 'Lanjutkan', function () { beres = true; d.close(); ok(i.value); }));
      d.addEventListener('close', function () { if (!beres) batal(galat('Dibatalkan.', 'BATAL')); });
    });
  };

  A.perangkat = function () {
    var u = navigator.userAgent;
    var os = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Lainnya';
    var b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Browser';
    return b + ', ' + os;
  };
})();

/* Tambahan untuk halaman transaksi: uang, pilihan, foto, dan tanggal. */
(function () {
  'use strict';
  var h = A.h;

  A.rp = function (n) {
    n = Math.round(Number(n) || 0);
    return (n < 0 ? '−' : '') + 'Rp' + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };

  /** Isian rupiah dengan titik ribuan otomatis. .nilai() mengembalikan angka. */
  A.uang = function (atribut, nilai) {
    var i = h('input.angka', Object.assign({ type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 16, placeholder: '0' }, atribut));
    var rapikan = function () {
      var d = i.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 11);
      i.value = d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
    };
    i.addEventListener('input', rapikan);
    if (nilai) { i.value = String(nilai); rapikan(); }
    i.nilai = function () { return Number(i.value.replace(/\D/g, '')) || 0; };
    return i;
  };

  /**
   * Formulir tutup kasir untuk tanggal yang tadi dibuka ulang: isi lagi angka lamanya (hanya isian yang masih kosong).
   * isian: { penjualan, laba, fisik, setor, catatan } (elemen input; yang tidak ada dilewati). Kembalikan keterangan untuk ditampilkan, atau null.
   */
  /** Tanggal paling awal yang dibuka ulang dan belum ditutup lagi (dipilih otomatis di formulir tutup kasir), atau ''. */
  A.tanggalDibukaUlang = function (dibuka, min, hariIni) {
    return Object.keys(dibuka || {}).sort().filter(function (t) { return (!min || t >= min) && t <= hariIni; })[0] || '';
  };
  A.isiTutupLama = function (dibuka, tanggal, isian) {
    var x = dibuka && dibuka[tanggal];
    if (!x) return null;
    var titik = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    ['penjualan', 'laba', 'fisik', 'setor'].forEach(function (k) {
      var i = isian[k]; if (i && (!i.value || (k === 'setor' && i.value === '0'))) i.value = titik(Number(x[k]) || 0);
    });
    if (isian.catatan && !isian.catatan.value && x.catatan) isian.catatan.value = x.catatan;
    return h('p.catatan-susulan.isi-lama', 'Angka dari tutup kasir sebelumnya (ditutup ' + x.ditutup + ', dibuka ulang ' + x.dibuka + '). Periksa dan ubah kalau perlu, terutama uang fisik.');
  };

  /**
   * Ukuran kertas cetak untuk SELURUH dokumen selama mencetak (aturan @page tanpa nama, ditambahkan ke style.css lewat CSSOM karena CSP
   * melarang <style>). Dulu ukuran ditempel ke lembar cetak saja (halaman bernama); Chrome lalu membuat halaman pertama ukuran bawaan
   * yang KOSONG sebelum lembar itu. Kembalikan fungsi untuk melepas aturannya.
   */
  var KERTAS = { f4: '215mm 330mm', a4: '210mm 297mm', a5: '148mm 210mm' }, TEPI = { f4: '14mm', a4: '12mm', a5: '8mm' };
  A.kertasCetak = function (kertas) {
    var k = String(kertas || 'f4').toLowerCase(); if (!KERTAS[k]) k = 'f4';
    var sh = [].slice.call(document.styleSheets).filter(function (s) { return s.href && /style\.css/.test(s.href); })[0];
    if (!sh) return function () {};
    var i = sh.insertRule('@page { size: ' + KERTAS[k] + '; margin: ' + TEPI[k] + '; }', sh.cssRules.length), aturan = sh.cssRules[i];
    return function () { var j = [].indexOf.call(sh.cssRules, aturan); if (j !== -1) sh.deleteRule(j); };
  };

  /**
   * Isian harga yang boleh diubah (harga khusus), seperti harga kamar homestay: terisi harga normal; kalau diubah, alasan wajib.
   * patokan: harga normal sekarang. awal/alasanAwal: harga dan alasan yang sedang diubah (catatan lama). ubah(): dipanggil saat berubah.
   * .patokan(n) mengganti harga normal (misalnya kategori/paket diganti): harga ikut berganti kalau belum diubah tangan.
   */
  A.isianHarga = function (patokan, awal, alasanAwal, ubah, tanpaAlasan) { // tanpaAlasan: alasan ditulis di tempat lain (keranjang minuman)
    var normal = Number(patokan) || 0, diubahTangan = awal !== undefined && awal !== null && Number(awal) !== normal;
    var harga = A.uang({ required: true }, String(diubahTangan ? awal : normal || ''));
    var alasan = h('input', { maxlength: 100, value: alasanAwal || '', placeholder: 'Misalnya: teman pemilik, promo, langganan' });
    var kolomHarga = A.kolom('Harga', harga, ' '), kolomAlasan = A.kolom('Alasan harga khusus', alasan);
    var el = h('div.isian-harga', kolomHarga, kolomAlasan);
    function atur() {
      var khusus = harga.nilai() !== normal;
      kolomAlasan.hidden = !khusus || !!tanpaAlasan; alasan.required = khusus && !tanpaAlasan;
      kolomHarga.querySelector('small').textContent = 'Harga normal ' + A.rp(normal) + '. Boleh diubah, tulis alasannya.';
      el.classList.toggle('khusus', khusus);
    }
    harga.addEventListener('input', function () { diubahTangan = harga.nilai() !== normal; atur(); if (ubah) ubah(); });
    el.patokan = function (n) {
      normal = Number(n) || 0;
      if (!diubahTangan) harga.value = normal ? String(normal).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
      atur();
    };
    el.nilai = function () { return harga.nilai(); };
    el.khusus = function () { return harga.nilai() !== normal; };
    el.alasan = function () { return el.khusus() ? alasan.value.trim() : ''; };
    atur();
    return el;
  };

  /** Pilihan berbentuk tombol. daftar: [[nilai, label], ...]. */
  A.pilihTombol = function (nama, daftar, terpilih, ubah) {
    var w = h('div.segmen', { role: 'radiogroup' }, daftar.map(function (x) {
      var r = h('input', { type: 'radio', name: nama, value: x[0] });
      r.checked = x[0] === terpilih;
      r.addEventListener('change', function () { if (ubah) ubah(x[0]); });
      return h('label', r, h('span', x[1]));
    }));
    w.nilai = function () { var c = w.querySelector('input:checked'); return c ? c.value : ''; };
    return w;
  };

  A.yakin = function (judul, pesan, tombol, bahaya) {
    return new Promise(function (ok) {
      var jawab = false;
      var f = A.form([h('p', pesan)], tombol || 'Ya, lanjutkan', function () { jawab = true; d.close(); }, bahaya ? 'bahaya' : '');
      f.append(h('button', { type: 'button', onclick: function () { d.close(); } }, 'Batal'));
      var d = A.dialog(judul, f);
      d.addEventListener('close', function () { ok(jawab); });
    });
  };

  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  /** Tahun sekarang (WITA), untuk tulisan hak cipta yang berganti sendiri setiap tahun. */
  A.hakCipta = function () {
    return '© ' + new Date().toLocaleString('en-GB', { timeZone: 'Asia/Makassar', year: 'numeric' }) + ' Tri Putri. Hak cipta dilindungi.';
  };

  A.tglPanjang = function (t) {
    var d = new Date(t + 'T00:00:00Z');
    return HARI[d.getUTCDay()] + ', ' + Number(t.slice(8, 10)) + ' ' + A.namaBulan(t.slice(0, 7));
  };
  A.jam = function (iso) { return iso ? iso.slice(11, 16) : ''; };
  A.tglPendek = function (t) { var B = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']; return t ? Number(t.slice(8, 10)) + ' ' + B[Number(t.slice(5, 7)) - 1] : ''; };

  // ---------- Foto ----------
  var keBase64 = function (blob) {
    return new Promise(function (ok, gagal) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1]); };
      r.onerror = function () { gagal(new Error('Foto tidak terbaca.')); };
      r.readAsDataURL(blob);
    });
  };
  var kb = function (n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };

  /**
   * Isian foto. Foto langsung dikecilkan di HP begitu dipilih, lalu pratinjaunya ditampilkan.
   * .ambil() -> Promise base64 ('' bila tidak memilih foto baru). .ada() -> sudah ada foto (baru atau lama).
   */
  A.keBase64 = keBase64;
  A.ukuranBerkas = kb;
  A.isianFoto = function (label, jenis, idLama) {
    var hasil = null, url = '', proses = null, sedang = false;
    var file = h('input.sembunyi', { type: 'file', accept: 'image/*' });
    var pratinjau = h('div.pratinjau');
    var tombol = h('button', { type: 'button', onclick: function () { file.click(); } }, idLama ? 'Ganti foto' : 'Ambil / pilih foto');
    var tampilLama = function () {
      A.ganti(pratinjau, h('p.redup', 'Foto tersimpan. ', h('button.polos', { type: 'button', onclick: function () { A.lihatFoto(idLama, label); } }, 'Lihat')));
    };
    if (idLama) tampilLama();
    file.addEventListener('change', function () {
      var f = file.files[0];
      if (!f) return;
      A.ganti(pratinjau, h('p.redup.sibuk', h('span.putar', { 'aria-hidden': 'true' }), 'Mengecilkan foto…'));
      sedang = true;
      proses = Foto.kompres(f, Foto.JENIS[jenis]).then(function (r) {
        sedang = false;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(r.blob);
        hasil = r.blob;
        A.ganti(pratinjau, h('img', { src: url, alt: 'Pratinjau ' + label.toLowerCase() }),
          h('p.redup', 'Diperkecil dari ' + kb(r.asal) + ' menjadi ' + kb(r.blob.size) + '. Pastikan tulisannya masih terbaca.'));
        tombol.textContent = 'Ganti foto';
      }, function (e) {
        hasil = null; sedang = false;
        A.ganti(pratinjau, h('p.galat', e.message));
        if (idLama) pratinjau.append(h('p.redup', 'Foto lama tetap dipakai.'));
      });
      file.value = '';
    });
    var w = h('div.kolom.foto-isian', h('span', label), pratinjau, tombol, file);
    // Foto yang masih dikecilkan juga dihitung: .ambil() menunggu prosesnya selesai
    w.ada = function () { return !!hasil || !!idLama || sedang; };
    w.ambil = function () {
      return Promise.resolve(proses).then(function () { return hasil ? keBase64(hasil) : ''; });
    };
    return w;
  };

  /** Foto kamar: dimuat sekali per sesi, dipakai ulang oleh gambar kecil dan penampil geser. */
  var urlFotoSimpan = {};
  A.urlFoto = function (id) {
    if (!urlFotoSimpan[id]) {
      urlFotoSimpan[id] = A.api('lihatFoto', { id: id }).then(function (r) {
        var b = atob(r.isi), a = new Uint8Array(b.length);
        for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
        return URL.createObjectURL(new Blob([a], { type: r.tipe }));
      }, function (e) { delete urlFotoSimpan[id]; throw e; });
    }
    return urlFotoSimpan[id];
  };

  /**
   * Penampil beberapa foto: satu foto besar, geser kiri/kanan (jari, tombol ‹ ›, atau panah keyboard).
   * Foto dimuat saat didekati (yang tampil dan kiri-kanannya).
   */
  A.galeriFoto = function (ids, mulai, judul) {
    var n = ids.length, idx = Math.max(0, Math.min(n - 1, mulai || 0)), dimuat = {};
    var slide = ids.map(function (id, i) { return h('div.geser-slide', { role: 'group', 'aria-label': 'Foto ' + (i + 1) + ' dari ' + n }, A.memuat(0)); });
    var jalur = h('div.geser-jalur', { tabindex: 0, 'aria-label': (judul || 'Foto') + ', geser ke kiri atau kanan' }, slide);
    var hitung = h('span.geser-hitung', { 'aria-live': 'polite' });
    var kiri = h('button.geser-tombol.kiri', { type: 'button', 'aria-label': 'Foto sebelumnya', onclick: function () { ke(idx - 1); } }, '‹');
    var kanan = h('button.geser-tombol.kanan', { type: 'button', 'aria-label': 'Foto berikutnya', onclick: function () { ke(idx + 1); } }, '›');
    var d = A.dialog(judul || 'Foto', h('div.geser' + (n > 1 ? '' : '.satu'), jalur, n > 1 && kiri, n > 1 && kanan, n > 1 && hitung));
    d.classList.add('lebar'); d.classList.add('dialog-galeri');
    function muat(i) {
      if (i < 0 || i >= n || dimuat[i]) return;
      dimuat[i] = true;
      A.urlFoto(ids[i]).then(function (url) { A.ganti(slide[i], h('img', { src: url, alt: (judul || 'Foto') + ' ' + (i + 1), draggable: 'false' })); },
        function (e) { dimuat[i] = false; A.ganti(slide[i], h('p.galat', e.message)); });
    }
    function tampil(i) {
      idx = i; hitung.textContent = (i + 1) + ' / ' + n;
      var fokusHilang = (i === 0 && document.activeElement === kiri) || (i === n - 1 && document.activeElement === kanan);
      kiri.disabled = i === 0; kanan.disabled = i === n - 1;
      if (fokusHilang) jalur.focus({ preventScroll: true }); // tombol di ujung mati: fokus pindah ke foto
      muat(i); muat(i + 1); muat(i - 1);
    }
    var halus = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // Geser lewat tombol/panah: foto tujuan diingat, supaya tekanan berikutnya saat foto masih bergeser tetap maju dari foto tujuan
    // (bukan dari posisi geser yang belum sampai). Geseran jari/mouse membatalkan tujuan ini.
    var tujuan = null, lepasTujuan = 0;
    function ke(i) {
      i = Math.max(0, Math.min(n - 1, i));
      tujuan = i * jalur.clientWidth;
      clearTimeout(lepasTujuan); lepasTujuan = setTimeout(function () { tujuan = null; }, 1500);
      jalur.scrollTo({ left: tujuan, behavior: halus ? 'smooth' : 'auto' });
      tampil(i);
    }
    ['pointerdown', 'touchstart', 'wheel'].forEach(function (ev) { jalur.addEventListener(ev, function () { tujuan = null; }, { passive: true }); });
    var tunda = 0;
    jalur.addEventListener('scroll', function () {
      clearTimeout(tunda);
      tunda = setTimeout(function () {
        if (tujuan !== null) { if (Math.abs(jalur.scrollLeft - tujuan) > 2) return; tujuan = null; } // masih bergeser ke foto tujuan
        var i = Math.round(jalur.scrollLeft / Math.max(1, jalur.clientWidth)); if (i !== idx) tampil(i);
      }, 80);
    });
    // Panah keyboard selama penampil ini yang paling atas (juga setelah tombol di ujung mati dan fokusnya hilang)
    var panah = function (e) {
      var atas = document.querySelectorAll('dialog[open]');
      if (atas[atas.length - 1] !== d || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); ke(idx - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); ke(idx + 1); }
    };
    document.addEventListener('keydown', panah);
    d.addEventListener('close', function () { document.removeEventListener('keydown', panah); });
    // Ukuran baru (HP diputar): tetap di foto yang sama
    window.addEventListener('resize', function ulang() { if (!d.isConnected) { window.removeEventListener('resize', ulang); return; } jalur.scrollLeft = idx * jalur.clientWidth; });
    tampil(idx);
    requestAnimationFrame(function () { jalur.scrollLeft = idx * jalur.clientWidth; jalur.focus({ preventScroll: true }); });
    return d;
  };

  A.lihatFoto = function (id, judul) {
    var isi = h('div.foto-besar', A.memuat(0));
    var d = A.dialog(judul || 'Foto', isi), url = '';
    d.classList.add('lebar');
    d.addEventListener('close', function () { if (url) URL.revokeObjectURL(url); });
    A.api('lihatFoto', { id: id }).then(function (r) {
      var b = atob(r.isi), a = new Uint8Array(b.length);
      for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
      url = URL.createObjectURL(new Blob([a], { type: r.tipe }));
      A.ganti(isi, h('img', { src: url, alt: judul || 'Foto' }));
    }, function (e) { A.ganti(isi, h('p.galat', e.message)); });
  };
})();

/* WhatsApp dan unduh CSV */
(function () {
  'use strict';
  var h = A.h;
  /** Nomor jadi format internasional: 0812... -> 62812...; +49... tetap. Kosong = pilih kontak di WhatsApp. */
  A.nomorWa = function (n) {
    var d = String(n || '').replace(/[^0-9+]/g, '');
    if (!d) return '';
    if (d[0] === '+') return d.slice(1).replace(/\D/g, '');
    return d.replace(/\D/g, '').replace(/^0/, '62');
  };
  A.bukaWa = function (nomor, teks) {
    var a = h('a', { href: 'https://wa.me/' + A.nomorWa(nomor) + '?text=' + encodeURIComponent(teks), target: '_blank', rel: 'noopener noreferrer' });
    document.body.append(a); a.click(); a.remove();
  };
  A.tombolWa = function (label, nomor, teks) {
    return h('button.wa', { type: 'button', onclick: function (e) { e.stopPropagation(); A.bukaWa(nomor, typeof teks === 'function' ? teks() : teks); } }, label);
  };
  /** baris = array of array. Pemisah titik koma (Excel Indonesia), sel diawali = + - @ diberi petik. */
  A.unduhCsv = function (nama, baris) {
    var sel = function (v) { var s = String(v === undefined || v === null ? '' : v); return /[";\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };
    var isi = '\ufeff' + baris.map(function (r) { return r.map(sel).join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' })), a = h('a', { href: url, download: nama });
    document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };
})();
