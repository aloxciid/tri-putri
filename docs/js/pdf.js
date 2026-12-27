/*
 * Lembar (formulir / kwitansi) ke PDF, langsung di HP tanpa pustaka luar.
 * Lembar ditata dulu oleh browser di luar layar selebar isi kertas; posisi setiap kata, garis, dan gambar
 * dibaca dari tata letak itu lalu ditulis sebagai PDF dengan huruf standar Helvetica (teks asli, bukan gambar).
 */
(function (A) {
  'use strict';
  var UKURAN = { F4: [215, 330, 14], A4: [210, 297, 12], A5: [148, 210, 8] }; // lebar, tinggi, margin (mm)
  var PT_PX = 0.75; // lebar wadah = lebar isi kertas pada 96 px/inci, jadi 1 px = 0,75 pt
  var mmPt = function (mm) { return mm * 72 / 25.4; };
  var f2 = function (n) { return (Math.round(n * 100) / 100).toString(); };

  // Huruf ke WinAnsi (dipakai huruf standar PDF); yang tidak ada diganti tanda tanya
  var KHUSUS = { 8211: 150, 8212: 151, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8230: 133, 8364: 128 };
  function hex(teks) {
    teks = teks.replace(/→/g, '->').replace(/\u00a0/g, ' ');
    var o = '';
    for (var i = 0; i < teks.length; i++) {
      var c = teks.charCodeAt(i), b = c < 128 || (c >= 160 && c < 256) ? c : KHUSUS[c] || 63;
      o += ('0' + b.toString(16)).slice(-2);
    }
    return '<' + o + '>';
  }
  function ubahHuruf(teks, tt) {
    if (tt === 'uppercase') return teks.toUpperCase();
    if (tt === 'capitalize') return teks.replace(/(^|[\s(-])(\S)/g, function (_, a, b) { return a + b.toUpperCase(); });
    return teks;
  }

  /** Baca tata letak lembar: kata (posisi, ukuran, gaya), garis tepi, gambar. Satuan px relatif terhadap lembar. */
  function bacaLembar(lembar) {
    var asal = lembar.getBoundingClientRect(), kata = [], garis = [], gambar = [];
    var jalan = document.createTreeWalker(lembar, NodeFilter.SHOW_TEXT), node, r = document.createRange();
    while ((node = jalan.nextNode())) {
      var gaya = getComputedStyle(node.parentElement), isi = node.nodeValue;
      if (!isi.trim() || gaya.visibility === 'hidden') continue;
      var huruf = { ukuran: parseFloat(gaya.fontSize), tebal: Number(gaya.fontWeight) >= 600, miring: gaya.fontStyle === 'italic',
        jarak: parseFloat(gaya.letterSpacing) || 0, tt: gaya.textTransform };
      var re = /\S+/g, m;
      while ((m = re.exec(isi))) {
        r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
        var kotak = r.getClientRects();
        if (kotak.length > 1) { // kata terpotong ke baris berikutnya: tulis per huruf
          for (var j = 0; j < m[0].length; j++) {
            r.setStart(node, m.index + j); r.setEnd(node, m.index + j + 1);
            var k1 = r.getClientRects()[0];
            if (k1) kata.push({ x: k1.left - asal.left, y: k1.top - asal.top, t: k1.height, teks: ubahHuruf(m[0][j], huruf.tt), f: huruf });
          }
        } else if (kotak.length) {
          var k = kotak[0], teks = m[0];
          if (huruf.tt === 'capitalize' && m.index > 0 && !/\s$/.test(isi.slice(0, m.index))) teks = teks; else teks = ubahHuruf(teks, huruf.tt);
          kata.push({ x: k.left - asal.left, y: k.top - asal.top, t: k.height, teks: teks, f: huruf });
        }
      }
    }
    Array.prototype.forEach.call(lembar.querySelectorAll('*'), function (el) {
      var g = getComputedStyle(el), b = el.getBoundingClientRect();
      if (!b.width && !b.height) return;
      var x0 = b.left - asal.left, y0 = b.top - asal.top, x1 = x0 + b.width, y1 = y0 + b.height;
      [['Top', x0, y0, x1, y0, 1], ['Bottom', x0, y1, x1, y1, -1], ['Left', x0, y0, x0, y1, 1], ['Right', x1, y0, x1, y1, -1]].forEach(function (s) {
        var lebar = parseFloat(g['border' + s[0] + 'Width']), jenis = g['border' + s[0] + 'Style'];
        if (!lebar || jenis === 'none' || jenis === 'hidden') return;
        var geser = s[5] * lebar / 2, datar = s[2] === s[4];
        garis.push({ x1: s[1] + (datar ? 0 : geser), y1: s[2] + (datar ? geser : 0), x2: s[3] + (datar ? 0 : geser), y2: s[4] + (datar ? geser : 0), lebar: lebar, titik: jenis === 'dotted' || jenis === 'dashed' });
      });
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) gambar.push({ el: el, x: x0, y: y0, w: b.width, h: b.height });
    });
    return { kata: kata, garis: garis, gambar: gambar, tinggi: asal.height };
  }

  /** Gambar ke JPEG (latar putih, karena logo transparan). */
  function keJpeg(img, w, h) {
    var k = document.createElement('canvas'); k.width = Math.round(w * 3); k.height = Math.round(h * 3);
    var c = k.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height); c.drawImage(img, 0, 0, k.width, k.height);
    var b64 = atob(k.toDataURL('image/jpeg', 0.92).split(',')[1]), u = new Uint8Array(b64.length);
    for (var i = 0; i < b64.length; i++) u[i] = b64.charCodeAt(i);
    return { data: u, w: k.width, h: k.height };
  }

  function susun(t, uk) {
    var W = mmPt(uk[0]), H = mmPt(uk[1]), M = mmPt(uk[2]), tinggiHal = (H - 2 * M) / PT_PX; // px isi per halaman
    var jmlHal = Math.max(1, Math.ceil((t.tinggi - 1) / tinggiHal));
    var hal = []; for (var i = 0; i < jmlHal; i++) hal.push([]);
    var letak = function (x, y) { var p = Math.min(jmlHal - 1, Math.floor(y / tinggiHal)); return { p: p, x: M + x * PT_PX, y: H - M - (y - p * tinggiHal) * PT_PX }; };
    t.garis.forEach(function (g) {
      var a = letak(g.x1, g.y1), b = letak(g.x2, g.y2);
      hal[a.p].push(f2(g.lebar * PT_PX) + ' w ' + (g.titik ? '1 J [0.01 ' + f2(Math.max(1.6, g.lebar * 2.2)) + '] 0 d ' : '0 J [] 0 d ') + f2(a.x) + ' ' + f2(a.y) + ' m ' + f2(b.x) + ' ' + f2(b.y) + ' l S');
    });
    var img = t.gambar.map(function (g, i) { var a = letak(g.x, g.y + g.h); hal[a.p].push('q ' + f2(g.w * PT_PX) + ' 0 0 ' + f2(g.h * PT_PX) + ' ' + f2(a.x) + ' ' + f2(a.y) + ' cm /Im' + i + ' Do Q'); return keJpeg(g.el, g.w, g.h); });
    t.kata.forEach(function (k) {
      var a = letak(k.x, k.y + k.t * 0.8), font = 'F' + (1 + (k.f.tebal ? 1 : 0) + (k.f.miring ? 2 : 0));
      hal[a.p].push('BT /' + font + ' ' + f2(k.f.ukuran * PT_PX) + ' Tf ' + f2(k.f.jarak * PT_PX) + ' Tc 1 0 0 1 ' + f2(a.x) + ' ' + f2(a.y) + ' Tm ' + hex(k.teks) + ' Tj ET');
    });

    var enc = new TextEncoder(), bagian = [], posisi = [], pos = 0;
    var tulis = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; bagian.push(b); pos += b.length; };
    var obj = function (n, isi, aliran) { posisi[n] = pos; tulis(n + ' 0 obj\n' + isi); if (aliran) { tulis('\nstream\n'); tulis(aliran); tulis('\nendstream'); } tulis('\nendobj\n'); };
    var nImg = 7, nHal = nImg + img.length;
    tulis('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + hal.map(function (_, i) { return (nHal + i * 2) + ' 0 R'; }).join(' ') + '] /Count ' + jmlHal + ' >>');
    ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'].forEach(function (f, i) {
      obj(3 + i, '<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>');
    });
    img.forEach(function (g, i) { obj(nImg + i, '<< /Type /XObject /Subtype /Image /Width ' + g.w + ' /Height ' + g.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + g.data.length + ' >>', g.data); });
    var sumber = '<< /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> /XObject << ' + img.map(function (_, i) { return '/Im' + i + ' ' + (nImg + i) + ' 0 R'; }).join(' ') + ' >> >>';
    hal.forEach(function (isi, i) {
      var aliran = enc.encode(isi.join('\n'));
      obj(nHal + i * 2, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f2(W) + ' ' + f2(H) + '] /Resources ' + sumber + ' /Contents ' + (nHal + i * 2 + 1) + ' 0 R >>');
      obj(nHal + i * 2 + 1, '<< /Length ' + aliran.length + ' >>', aliran);
    });
    var xref = pos, jml = nHal + jmlHal * 2;
    tulis('xref\n0 ' + jml + '\n0000000000 65535 f \n');
    for (var n = 1; n < jml; n++) tulis(('000000000' + posisi[n]).slice(-10) + ' 00000 n \n');
    tulis('trailer\n<< /Size ' + jml + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(bagian, { type: 'application/pdf' });
  }

  /** Lembar (elemen belum terpasang) → Blob PDF ukuran kertas yang dipilih. */
  A.lembarKePdf = function (lembar, kertas) {
    var uk = UKURAN[kertas] || UKURAN.F4;
    var wadah = document.createElement('div');
    wadah.className = 'pdf-render pdf-' + (UKURAN[kertas] ? kertas.toLowerCase() : 'f4');
    wadah.setAttribute('aria-hidden', 'true');
    lembar.classList.add('kertas-' + (UKURAN[kertas] ? kertas.toLowerCase() : 'f4'));
    wadah.append(lembar); document.body.append(wadah);
    var tunggu = [document.fonts ? document.fonts.ready : null].concat(Array.prototype.map.call(lembar.querySelectorAll('img'), function (i) {
      return i.complete ? null : new Promise(function (ok) { i.onload = i.onerror = ok; });
    }));
    return Promise.all(tunggu).then(function () { return susun(bacaLembar(lembar), uk); })
      .then(function (b) { wadah.remove(); return b; }, function (e) { wadah.remove(); throw e; });
  };

  /** Bagikan berkas (menu bagikan HP: WhatsApp, email, …); kalau tidak bisa, unduh. */
  A.bagikanBerkas = function (blob, nama, teks) {
    var berkas = new File([blob], nama, { type: blob.type });
    var unduh = function () {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); A.pesan('Berkas diunduh: ' + nama);
    };
    if (!(navigator.canShare && navigator.canShare({ files: [berkas] }))) return unduh();
    var bagi = function () { return navigator.share(teks ? { files: [berkas], title: nama, text: teks } : { files: [berkas], title: nama }); };
    bagi().catch(function (e) {
      if (e.name === 'AbortError') return;
      var h = A.h, dl = A.dialog('Berkas siap', h('div', h('p', nama), h('div.tombol-dua',
        h('button.utama', { type: 'button', onclick: function () { bagi().then(function () { dl.close(); }, function (e2) { if (e2.name !== 'AbortError') A.pesan(e2.message, true); }); } }, 'Bagikan'),
        h('button', { type: 'button', onclick: function () { dl.close(); unduh(); } }, 'Unduh'))));
    });
  };
})(window.A);
