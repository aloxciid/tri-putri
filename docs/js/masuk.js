/* Layar masuk, aktivasi, dan pemasangan verifikasi 2 langkah. */
(function () {
  'use strict';
  var h = A.h, akar = document.getElementById('akar');

  function sapaan() {
    var j = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', hour12: false }));
    return j < 11 ? 'Selamat pagi' : j < 15 ? 'Selamat siang' : j < 18 ? 'Selamat sore' : 'Selamat malam';
  }

  function layar(judul, ket, isi, ringkas, sapa) {
    A.ganti(akar, h('main.gerbang' + (ringkas ? '.ringkas' : ''),
      h('section.merek', h('img', { src: 'img/logo-512.png', alt: '', width: 150, height: 150 }), h('h1', 'Tri Putri'),
        h('p.slogan', 'Bersama melayani, bersama bertumbuh'),
        h('ul.unit-chip', [['toko', 'toko', 'Toko Tri Putri'], ['gym', 'gym', 'The Central Gym'], ['homestay', 'rumah', 'Tri Putri Homestay']].map(function (u) {
          return h('li.' + u[0], A.ikon(u[1]), u[2]);
        }))),
      h('section.lembar', h('div.kartu-masuk',
        sapa && h('p.sapa', sapaan()), h('h2', judul), ket && h('p.redup', ket), isi,
        h('div.kaki-masuk', h('p.aman', A.ikon('gembok'), 'Koneksi terenkripsi'), h('p.hak-cipta', A.hakCipta()))))));
  }
  var isianUser = function () {
    return h('input', { name: 'username', required: true, maxlength: 24, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
  };

  A.layarMasuk = function () {
    var user = isianUser(), sandi = A.sandi({ autocomplete: 'current-password' });
    var kode = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7 });
    var baris = A.kolomIkon('Kode 6 angka dari Google Authenticator', 'perisai', kode);
    baris.hidden = true;
    layar('Masuk ke akun Anda', 'Satu akun untuk Toko, Gym, dan Homestay.', [A.form([A.kolomIkon('Username', 'user', user), A.kolomIkon('Password', 'gembok', sandi), baris], 'Masuk', function () {
      return A.kunciSandi(sandi.input.value, user.value).then(function (k) {
        return A.api('masuk', { username: user.value, kunci: k, kode: kode.value, perangkat: A.perangkat() });
      }).then(function (r) {
        if (r.perlu2fa) { baris.hidden = false; kode.required = true; kode.focus(); return; }
        A.simpanToken(r.token);
        A.user = r.user;
        A.tampil();
      });
    }, 'lanjut'), h('p.pemisah', h('span', 'Baru dapat kode dari superadmin?')),
      h('button.garis-tepi', { type: 'button', onclick: A.layarAktivasi }, A.ikon('tiket'), 'Aktivasi akun baru')], false, true);
  };

  /**
   * Isian password baru. ketat: true = superadmin (aturan ketat), false = staff/admin (minimal 6), undefined = belum tahu (aktivasi):
   * minimal 6 di sini, dan server menolak kalau akunnya superadmin tapi passwordnya tidak memenuhi aturan ketat.
   * .ambil(username) -> Promise { kunci, kuat }.
   */
  A.isianSandiBaru = function (ketat) {
    var a = A.sandi({ autocomplete: 'new-password' }), b = A.sandi({ autocomplete: 'new-password' });
    var bantu = ketat ? 'Minimal 10 karakter, gabungan huruf dan angka atau simbol.' : ketat === false ? 'Minimal 6 karakter.' : 'Minimal 6 karakter. Superadmin: minimal 10 karakter, gabungan huruf dan angka.';
    return {
      el: [A.kolom('Password baru', a, bantu), A.kolom('Ulangi password baru', b)],
      ambil: function (username) {
        var m = A.cekSandi(a.input.value, username, ketat) || (a.input.value !== b.input.value ? 'Kedua password tidak sama.' : '');
        if (m) throw new Error(m);
        var kuat = !A.cekSandi(a.input.value, username, true);
        return A.kunciSandi(a.input.value, username).then(function (k) { return { kunci: k, kuat: kuat }; });
      }
    };
  };

  A.layarAktivasi = function () {
    var user = isianUser(), kode = h('input', { required: true, maxlength: 20, autocomplete: 'off', autocapitalize: 'characters' });
    var baru = A.isianSandiBaru();
    layar('Aktivasi akun', 'Pakai kode dari superadmin, lalu buat password Anda sendiri.', [
      A.form([A.kolomIkon('Username', 'user', user), A.kolomIkon('Kode aktivasi', 'tiket', kode), baru.el], 'Aktifkan', function () {
        return Promise.resolve().then(function () { return baru.ambil(user.value); }).then(function (k) {
          return A.api('aktivasi', { username: user.value, kode: kode.value, kunci: k.kunci, kuat: k.kuat });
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
        A.ganti(wadah, h('ol.langkah',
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
