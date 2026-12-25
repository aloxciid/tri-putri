/* Tri Putri: inti aplikasi (API, sandi, dan pembuat elemen). Tidak ada innerHTML di aplikasi ini. */
(function () {
  'use strict';
  var KUNCI = 'triputri_sesi';
  var A = window.A = { VERSI: '1.0.0', user: null, halaman: {} };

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

  A.kolom = function (label, input, bantuan) {
    return h('label.kolom', h('span', label), input, bantuan && h('small', bantuan));
  };
  A.sandi = function (atribut) {
    var i = h('input', Object.assign({ type: 'password', required: true, maxlength: 100, autocapitalize: 'none', spellcheck: 'false' }, atribut));
    var b = h('button.lihat', { type: 'button', 'aria-label': 'Tampilkan password', onclick: function () {
      var buka = i.type === 'password';
      i.type = buka ? 'text' : 'password';
      b.textContent = buka ? 'Tutup' : 'Lihat';
    } }, 'Lihat');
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
      h('button.polos', { type: 'button', 'aria-label': 'Tutup', onclick: function () { d.close(); } }, 'Tutup')), isi);
    d.addEventListener('close', function () { d.remove(); });
    document.body.append(d);
    d.showModal();
    return d;
  };

  /** Formulir dengan penahan tekan ganda. kirim(form) mengembalikan Promise. */
  A.form = function (isi, tombol, kirim, kelas) {
    var salah = h('p.galat', { role: 'alert' });
    var b = h('button.utama' + (kelas ? '.' + kelas : ''), { type: 'submit' }, tombol);
    var f = h('form', { onsubmit: function (e) {
      e.preventDefault();
      if (b.disabled) return;
      b.disabled = true; b.textContent = 'Memproses…'; salah.textContent = '';
      Promise.resolve().then(function () { return kirim(f); }).catch(function (err) {
        if (err.kode !== 'BATAL') salah.textContent = err.message;
      }).then(function () { b.disabled = false; b.textContent = tombol; });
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
  /** Server tidak pernah menerima password asli, jadi kekuatannya diperiksa di sini. */
  A.cekSandi = function (sandi, username) {
    if (sandi.length < 10) return 'Password minimal 10 karakter.';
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
    return Promise.resolve().then(function () {
      return fetch(alamat(), { method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'follow',
        body: JSON.stringify({ aksi: aksi, token: A.token(), data: data || {}, reqId: reqId }) });
    }).catch(function (e) {
      throw e.kode ? e : galat('Tidak bisa terhubung ke server. Periksa internet Anda.', 'JARINGAN');
    }).then(function (r) { return r.json(); }).catch(function (e) {
      throw e.kode ? e : galat('Jawaban server tidak terbaca. Coba lagi.', 'SERVER');
    }).then(function (j) {
      if (j.ok) return j.data;
      if (j.kode === 'KONFIRMASI') return A.mintaSandi().then(function () { return A.api(aksi, data, reqId); });
      if (j.kode === 'SESI' && A.user) { A.simpanToken(''); A.user = null; A.mulai(); A.pesan(j.error, true); }
      throw galat(j.error || 'Terjadi kesalahan.', j.kode);
    });
  };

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

  A.perangkat = function () {
    var u = navigator.userAgent;
    var os = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Lainnya';
    var b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Browser';
    return b + ', ' + os;
  };
})();
