/* Layar masuk, aktivasi, dan pemasangan verifikasi 2 langkah. */
(function () {
  'use strict';
  var h = A.h, akar = document.getElementById('akar');

  function layar(judul, ket, isi, ringkas) {
    akar.replaceChildren(h('main.gerbang' + (ringkas ? '.ringkas' : ''),
      h('section.merek', h('img', { src: 'img/logo-512.png', alt: '', width: 150, height: 150 }), h('h1', 'Tri Putri'),
        h('p', 'Toko Tri Putri'), h('p', 'The Central Gym'), h('p', 'Tri Putri Homestay')),
      h('section.lembar', h('h2', judul), ket && h('p.redup', ket), isi)));
  }
  var isianUser = function () {
    return h('input', { name: 'username', required: true, maxlength: 24, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
  };

  A.layarMasuk = function () {
    var user = isianUser(), sandi = A.sandi({ autocomplete: 'current-password' });
    var kode = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7 });
    var baris = A.kolom('Kode 6 angka dari aplikasi autentikator', kode);
    baris.hidden = true;
    layar('Masuk', null, [A.form([A.kolom('Username', user), A.kolom('Password', sandi), baris], 'Masuk', function () {
      return A.kunciSandi(sandi.input.value, user.value).then(function (k) {
        return A.api('masuk', { username: user.value, kunci: k, kode: kode.value, perangkat: A.perangkat() });
      }).then(function (r) {
        if (r.perlu2fa) { baris.hidden = false; kode.required = true; kode.focus(); return; }
        A.simpanToken(r.token);
        A.user = r.user;
        A.tampil();
      });
    }), h('button.polos', { type: 'button', onclick: A.layarAktivasi }, 'Aktivasi akun baru')]);
  };

  A.isianSandiBaru = function () {
    var a = A.sandi({ autocomplete: 'new-password' }), b = A.sandi({ autocomplete: 'new-password' });
    return {
      el: [A.kolom('Password baru', a, 'Minimal 10 karakter, gabungan huruf dan angka.'), A.kolom('Ulangi password baru', b)],
      ambil: function (username) {
        var m = A.cekSandi(a.input.value, username) || (a.input.value !== b.input.value ? 'Kedua password tidak sama.' : '');
        if (m) throw new Error(m);
        return A.kunciSandi(a.input.value, username);
      }
    };
  };

  A.layarAktivasi = function () {
    var user = isianUser(), kode = h('input', { required: true, maxlength: 20, autocomplete: 'off', autocapitalize: 'characters' });
    var baru = A.isianSandiBaru();
    layar('Aktivasi akun', 'Pakai kode dari superadmin, lalu buat password Anda sendiri.', [
      A.form([A.kolom('Username', user), A.kolom('Kode aktivasi', kode), baru.el], 'Aktifkan', function () {
        return Promise.resolve().then(function () { return baru.ambil(user.value); }).then(function (k) {
          return A.api('aktivasi', { username: user.value, kode: kode.value, kunci: k });
        }).then(function () { A.layarMasuk(); A.pesan('Akun aktif. Silakan masuk.'); });
      }), h('button.polos', { type: 'button', onclick: A.layarMasuk }, 'Kembali ke halaman masuk')], true);
  };

  /** Isi pemasangan 2 langkah; selesai() dipanggil setelah aktif. */
  A.pasang2fa = function (selesai) {
    var wadah = h('div');
    wadah.append(A.form([h('p', 'Pasang Google Authenticator atau aplikasi sejenis di HP Anda dulu, lalu tekan Mulai.')], 'Mulai', function () {
      return A.api('mulai2fa').then(function (r) {
        var kode = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true });
        var tautan = 'otpauth://totp/Tri%20Putri:' + encodeURIComponent(A.user.username) + '?secret=' + r.rahasia + '&issuer=Tri%20Putri';
        wadah.replaceChildren(h('ol.langkah',
          h('li', 'Di Google Authenticator, tekan tanda + lalu pilih pindai kode QR.', QR.kanvas(tautan)),
          h('li', 'Ketik 6 angka yang muncul di sana.')),
        h('details', h('summary', 'Memakai HP ini juga, atau QR tidak bisa dipindai?'),
          h('p', h('a', { href: tautan }, 'Buka langsung di aplikasi autentikator'), ', atau salin kunci ini dan pilih jenis "berbasis waktu". Kunci ini berbeda dengan kode aktivasi.'),
          h('code.kunci', r.rahasia),
          h('button', { type: 'button', onclick: function () {
            navigator.clipboard.writeText(r.rahasia).then(function () { A.pesan('Kunci disalin.'); }, function () { A.pesan('Tidak bisa menyalin. Tekan lama kuncinya, lalu salin.', true); });
          } }, 'Salin kunci'),
          h('p.redup', 'Kalau terpaksa mengetik: hanya ada huruf dan angka 2 sampai 7. Jadi yang mirip nol adalah huruf O, dan yang mirip satu adalah huruf I atau L.')),
        A.form([A.kolom('Kode 6 angka', kode)], 'Aktifkan', function () {
          return A.api('aktifkan2fa', { kode: kode.value }).then(function (x) {
            A.user = x.user; A.pesan('Verifikasi 2 langkah aktif.'); selesai();
          });
        }));
      });
    }));
    return wadah;
  };

  A.layarWajib2fa = function () {
    layar('Verifikasi 2 langkah', 'Superadmin wajib memasangnya sebelum memakai aplikasi. Kalau password bocor, akun tetap tidak bisa dibuka tanpa HP Anda.',
      [A.pasang2fa(A.tampil), h('button.polos', { type: 'button', onclick: A.keluar }, 'Keluar')], true);
    window.scrollTo(0, 0);
  };
})();
