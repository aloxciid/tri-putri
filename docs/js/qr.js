/*
 * Pembuat kode QR kecil (versi 6, koreksi L, maksimal 134 byte).
 * Dibuat di browser sendiri supaya kunci rahasia tidak dikirim ke layanan QR luar.
 */
(function () {
  'use strict';
  var N = 41, DATA = 136, BLOK = 2, EC = 18;

  function kali(a, b) { // perkalian di GF(256)
    var r = 0;
    for (; b; b >>= 1) { if (b & 1) r ^= a; a = (a << 1) ^ (a & 128 ? 0x11d : 0); }
    return r;
  }

  function koreksi(data) {
    var g = [1], akar = 1, i;
    for (i = 0; i < EC; i++) {
      var baru = g.concat(0);
      g.forEach(function (x, j) { baru[j + 1] ^= kali(x, akar); });
      g = baru; akar = kali(akar, 2);
    }
    var sisa = data.concat(new Array(EC).fill(0));
    for (i = 0; i < data.length; i++) {
      var f = sisa[i];
      for (var j = 0; j < g.length; j++) sisa[i + j] ^= kali(g[j], f);
    }
    return sisa.slice(data.length);
  }

  /** Mengembalikan matriks 41 x 41 berisi true (hitam) atau false. */
  function matriks(teks) {
    var byte = Array.from(new TextEncoder().encode(teks));
    if (byte.length > DATA - 2) throw new Error('Teks QR terlalu panjang.');
    var bit = '0100' + byte.length.toString(2).padStart(8, '0') + byte.map(function (b) { return b.toString(2).padStart(8, '0'); }).join('') + '0000';
    var kata = bit.match(/.{8}/g).map(function (x) { return parseInt(x, 2); });
    for (var p = 0; kata.length < DATA; p++) kata.push(p % 2 ? 0x11 : 0xec);

    var per = DATA / BLOK, a = kata.slice(0, per), b = kata.slice(per), ea = koreksi(a), eb = koreksi(b), semua = [];
    a.forEach(function (x, i) { semua.push(x, b[i]); });
    ea.forEach(function (x, i) { semua.push(x, eb[i]); });
    var arus = semua.map(function (x) { return x.toString(2).padStart(8, '0'); }).join('');

    var m = Array.from({ length: N }, function () { return new Array(N).fill(null); });
    var pola = function (y, x, r, fn) { // pola persegi berpusat di (y, x)
      for (var i = -r; i <= r; i++) for (var j = -r; j <= r; j++) {
        if (m[y + i] && m[y + i][x + j] !== undefined) m[y + i][x + j] = fn(Math.max(Math.abs(i), Math.abs(j)));
      }
    };
    var sudut = function (d) { return d !== 2 && d !== 4; };
    pola(3, 3, 4, sudut); pola(3, N - 4, 4, sudut); pola(N - 4, 3, 4, sudut);
    pola(34, 34, 2, function (d) { return d !== 1; });
    for (var i = 8; i < N - 8; i++) m[6][i] = m[i][6] = i % 2 === 0;

    var format = '111011111000100'; // koreksi L, topeng 0
    for (i = 0; i < 15; i++) {
      var v = format[14 - i] === '1';
      if (i < 6) m[i][8] = v; else if (i < 8) m[i + 1][8] = v; else if (i === 8) m[8][7] = v; else m[8][14 - i] = v;
      if (i < 8) m[8][N - 1 - i] = v; else m[N - 15 + i][8] = v;
    }
    m[N - 8][8] = true;

    var k = 0, naik = true;
    for (var x = N - 1; x > 0; x -= 2) {
      if (x === 6) x--;
      for (var s = 0; s < N; s++) {
        var y = naik ? N - 1 - s : s;
        for (var c = x; c > x - 2; c--) {
          if (m[y][c] === null) m[y][c] = (arus[k++] === '1') !== ((y + c) % 2 === 0);
        }
      }
      naik = !naik;
    }
    return m;
  }

  function kanvas(teks) {
    var m = matriks(teks), s = 6, tepi = 4, k = document.createElement('canvas');
    k.width = k.height = (N + tepi * 2) * s;
    k.className = 'qr';
    k.setAttribute('role', 'img');
    k.setAttribute('aria-label', 'Kode QR untuk aplikasi autentikator');
    var c = k.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height);
    c.fillStyle = '#000';
    m.forEach(function (r, y) { r.forEach(function (v, x) { if (v) c.fillRect((x + tepi) * s, (y + tepi) * s, s, s); }); });
    return k;
  }

  window.QR = { matriks: matriks, kanvas: kanvas };
})();
