/*
 * Mesin kompres foto. Dijalankan di HP, sebelum foto dikirim.
 * Foto digambar ulang di kanvas, jadi data tersembunyi (lokasi GPS, tipe HP) ikut hilang.
 */
(function () {
  'use strict';
  var JENIS = {
    kamar: { nama: 'Foto kamar', target: 40 * 1024, sisi: 1280 }, // target 20-40 KB
    nota:  { nama: 'Nota / bukti TF', target: 80 * 1024, sisi: 1600 }
  };

  function keBlob(kanvas, tipe, mutu) {
    return new Promise(function (ok) { kanvas.toBlob(ok, tipe, mutu); });
  }

  function gambar(sumber, sisi) {
    var skala = Math.min(1, sisi / Math.max(sumber.width, sumber.height));
    var k = document.createElement('canvas');
    k.width = Math.max(1, Math.round(sumber.width * skala));
    k.height = Math.max(1, Math.round(sumber.height * skala));
    var c = k.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height);
    c.imageSmoothingQuality = 'high';
    c.drawImage(sumber, 0, 0, k.width, k.height);
    return k;
  }

  /** Hasil: { blob, lebar, tinggi, asal }. Ukuran blob tidak melebihi target. */
  async function kompres(file, opsi) {
    if (!file || !/^image\//.test(file.type)) throw new Error('Pilih file foto.');
    if (file.size > 40 * 1024 * 1024) throw new Error('Foto terlalu besar (maksimal 40 MB).');
    // Pakai <img>, bukan createImageBitmap: arah foto ikut benar juga di Safari iPhone lama
    var bmp = new Image(), url = URL.createObjectURL(file);
    try {
      bmp.src = url;
      try { await bmp.decode(); }
      catch (e) { throw new Error('Format foto ini tidak didukung. Ambil ulang sebagai JPG.'); }
      // Safari tidak bisa membuat WebP, jadi pakai JPEG
      var uji = await keBlob(gambar(bmp, 8), 'image/webp', 0.5);
      var tipe = uji && uji.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      var minMutu = 0.45;
      for (var sisi = opsi.sisi; sisi >= 160; sisi = Math.round(sisi * 0.85)) {
        var k = gambar(bmp, sisi), terbaik = null;
        var b = await keBlob(k, tipe, minMutu);
        if (b.size > opsi.target) continue; // masih kebesaran: kecilkan ukuran gambar
        terbaik = b;
        var bawah = minMutu, atas = 0.92;
        for (var i = 0; i < 5; i++) { // cari mutu tertinggi yang masih muat
          var m = (bawah + atas) / 2;
          b = await keBlob(k, tipe, m);
          if (b.size <= opsi.target) { terbaik = b; bawah = m; } else atas = m;
        }
        return { blob: terbaik, lebar: k.width, tinggi: k.height, asal: file.size };
      }
      throw new Error('Foto tidak bisa dikecilkan sampai target.');
    } finally { URL.revokeObjectURL(url); }
  }

  window.Foto = { JENIS: JENIS, kompres: kompres };
})();
