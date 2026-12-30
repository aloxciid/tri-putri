/* TRI PUTRI HOMESTAY: papan kamar, kalender, tamu, riwayat, dan pengaturan. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman, HS = ['superadmin', 'admin', 'staffhomestay'], ADMIN = ['superadmin', 'admin'], GRUP = 'Homestay';
  var segarkan = function () { A.buka(A.kini); };
  var geser = function (t, n) { return new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
  var malam = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); };
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var tgl = function (t) { return Number(t.slice(8, 10)) + ' ' + BLN[Number(t.slice(5, 7)) - 1]; };
  var adminKah = function () { return ADMIN.indexOf(A.user.role) !== -1; };
  var BAYAR = [['tunai', 'Tunai'], ['tf', 'Transfer / QRIS']];
  var NAMA_BAYAR = { tunai: 'Tunai', tf: 'Transfer / QRIS', ota: 'Lewat aplikasi pemesanan' };
  // Admin juga mencatat pembayaran yang diterima lewat aplikasi (Traveloka, Booking.com, dll.)
  var bayarPilihan = function () { return adminKah() ? BAYAR.concat([['ota', 'Lewat aplikasi']]) : BAYAR; };

  /** Keadaan kamar pada hari ini. */
  // Jam sekarang di Lombok (WITA), "HH:MM"
  var jamWita = function () { return new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', hour12: false }); };
  var jamTeks = function (j) { return (j || '11:00').replace(':', '.'); };
  function keadaan(k, d) {
    var res = d.reservasi.filter(function (r) { return r.kamar === k.id; }).sort(function (a, b) { return a.checkin < b.checkin ? -1 : 1; });
    var isi = res.filter(function (r) { return r.status === 'menginap'; })[0];
    var datang = res.filter(function (r) { return r.status === 'pesan' && r.checkin <= d.hariIni; })[0];
    var berikut = res.filter(function (r) { return r.status === 'pesan' && r.checkin > d.hariIni; })[0];
    if (isi) {
      // Tamu berikutnya di kamar yang sama hari ini (pindah masuk, atau pesanan yang datang) selagi tamu lama belum check-out
      var lalu = isi.checkout <= d.hariIni ? res.filter(function (r) { return r !== isi && (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= d.hariIni)); })[0] : null;
      // Check-out hari ini: pengingat sampai jam check-out, lalu merah kalau tamu belum di-check-out
      var lewatJam = isi.checkout < d.hariIni || (isi.checkout === d.hariIni && jamWita() >= (d.jamCheckout || '11:00'));
      return { kelas: isi.checkout <= d.hariIni ? 'keluar' : 'isi', telat: isi.checkout <= d.hariIni && lewatJam, r: isi, lalu: lalu, berikut: berikut, res: res,
        ket: isi.checkout < d.hariIni ? 'Lewat tanggal check-out (' + tgl(isi.checkout) + ')' : isi.checkout === d.hariIni ? (lewatJam ? 'Lewat jam check-out (' + jamTeks(d.jamCheckout) + ')' : 'Check-out hari ini, jam ' + jamTeks(d.jamCheckout))
          : 's.d. ' + tgl(isi.checkout) + ' · ' + malam(d.hariIni, isi.checkout) + ' malam lagi' };
    }
    if (datang) return { kelas: 'datang', r: datang, berikut: berikut, res: res, ket: datang.checkin === d.hariIni ? 'Check-in hari ini' : 'Belum datang sejak ' + tgl(datang.checkin) };
    return { kelas: 'kosong', berikut: berikut, res: res, ket: berikut ? 'Dipesan mulai ' + tgl(berikut.checkin) : 'Siap ditempati' };
  }

  // ---------- Foto kamar ----------
  /** Gambar kecil foto kamar. Diketuk: penampil geser mulai dari foto itu. satu = hanya gambar kecil nomor itu (pengaturan). */
  function galeri(foto, judul, satu) {
    var w = h('div.galeri');
    foto.forEach(function (id, i) {
      if (satu !== undefined && i !== satu) return;
      var kotak = h('button.foto-kecil', { type: 'button', 'aria-label': 'Lihat foto kamar ' + (i + 1) + ' dari ' + foto.length,
        onclick: function () { A.galeriFoto(foto, i, judul || 'Foto kamar'); } }, h('span.putar'));
      w.append(kotak);
      A.urlFoto(id).then(function (url) { A.ganti(kotak, h('img', { src: url, alt: '' })); }, function () { A.ganti(kotak, h('span.redup', '!')); });
    });
    return w;
  }

  // ---------- Pesan / ubah reservasi ----------
  function formPesan(d, opsi) {
    opsi = opsi || {};
    var r = opsi.ubah || {}, menginap = r.status === 'menginap';
    var kamar = A.pilihan({ required: true, disabled: menginap }, [['', 'Pilih kamar']].concat(d.kamar.map(function (k) { return [k.id, k.nama + (k.tipe ? ' · ' + k.tipe : '') + ' · ' + A.rp(k.harga)]; })), r.kamar || opsi.kamar || '');
    var masuk = h('input', { type: 'date', required: true, disabled: menginap, value: r.checkin || opsi.tanggal || d.hariIni });
    var keluar = h('input', { type: 'date', required: true, value: r.checkout || geser(r.checkin || opsi.tanggal || d.hariIni, 1) });
    var tamu = h('input', { required: true, maxlength: 60, value: r.tamu || '', autocomplete: 'off' });
    var hp = h('input', { type: 'tel', maxlength: 25, value: r.hp || '' }), asal = h('input', { maxlength: 40, value: r.asal || '' });
    var identitas = h('input', { maxlength: 30, value: r.identitas || '', autocapitalize: 'characters', autocomplete: 'off', placeholder: 'Boleh diisi saat check-in' });
    var orang = h('input', { type: 'number', min: 1, max: 20, inputmode: 'numeric', value: r.orang || 1 });
    // Staff hanya membuat reservasi langsung; booking aplikasi dimasukkan admin
    var admin = adminKah(), sumber = A.pilihan({ disabled: !admin }, d.sumber.map(function (s) { return [s, s]; }), r.sumber || (admin ? d.sumber[0] : 'Langsung'));
    // Pembayaran yang sudah diterima saat pesan (hanya untuk reservasi baru)
    var statusBayar = A.pilihTombol('status-bayar', [['belum', 'Belum bayar'], ['lunas', 'Sudah lunas'], ['sebagian', 'Bayar sebagian']], 'belum', function () { hitung(); });
    var caraBayar = A.pilihTombol('cara-bayar-pesan', bayarPilihan(), admin ? 'ota' : 'tunai'), jumlahBayar = A.uang({});
    var kolomJumlahBayar = A.kolom('Jumlah yang sudah dibayar', jumlahBayar), kolomCara = A.kolom('Dibayar lewat', caraBayar);
    var bagianBayar = h('section.bayar-pesan', A.kolom('Status pembayaran', statusBayar), kolomCara, kolomJumlahBayar,
      h('p.redup', 'Yang sudah lunas tidak perlu ditagih lagi saat tamu datang. Yang sebagian: sisanya tampil di papan kamar.'));
    jumlahBayar.addEventListener('input', function () { hitung(); });
    var harga = A.uang({ required: true }, r.harga), kolomHarga = A.kolom('Harga per malam', harga, ' ');
    var alasanHarga = h('input', { maxlength: 100, value: r.alasanHarga || '', placeholder: 'Misalnya: tamu langganan, harga Booking.com, menginap lama' });
    var kolomAlasan = A.kolom('Alasan harga khusus', alasanHarga), hargaTadi = r.kamar || '';
    var catatan = h('input', { maxlength: 200, value: r.catatan || '' });
    var langsung = h('input', { type: 'checkbox' }), kolomLangsung = h('label.centang', langsung, 'Tamu sudah datang (langsung check-in)');
    var ringkas = h('div.kotak-hasil', { 'aria-live': 'polite' }), saran = h('div'), dlg = null, pilihKosong = h('div.kamar-kosong');
    // Kamar yang kosong di tanggal yang dipilih (dari data papan; server tetap memeriksa bentrok)
    function gambarKosong() {
      if (menginap || !masuk.value || !keluar.value || keluar.value <= masuk.value) { A.ganti(pilihKosong); return; }
      var kosong = d.kamar.filter(function (k) {
        return !d.reservasi.some(function (x) { return x.kamar === k.id && x.id !== r.id && (x.status === 'pesan' || x.status === 'menginap') && x.checkin < keluar.value && masuk.value < x.checkout; });
      });
      A.ganti(pilihKosong, h('p.redup', kosong.length ? kosong.length + ' kamar kosong untuk ' + tgl(masuk.value) + ' – ' + tgl(keluar.value) + '. Ketuk untuk memilih.' : 'Tidak ada kamar kosong di tanggal ini.'),
        kosong.length > 0 && h('div.pilih-kamar', kosong.map(function (k) {
          return h('button' + (kamar.value === k.id ? '.dipilih' : ''), { type: 'button', 'aria-pressed': kamar.value === k.id ? 'true' : 'false', onclick: function () { kamar.value = k.id; hitung(); } },
            h('b', k.nama), h('span', (k.tipe ? k.tipe + ' · ' : '') + A.rp(k.harga)));
        })));
    }
    var hargaKamar = function () { var k = d.kamar.filter(function (x) { return x.id === kamar.value; })[0]; return k ? k.harga : 0; };

    function hitung() {
      gambarKosong();
      // Ganti kamar = isi ulang dengan harga kamar itu (format ribuan, tanpa memicu event input)
      if (kamar.value !== hargaTadi) { hargaTadi = kamar.value; harga.value = hargaKamar() ? A.rp(hargaKamar()).replace('Rp', '') : ''; }
      var khusus = !!kamar.value && harga.nilai() !== hargaKamar();
      kolomHarga.querySelector('small').textContent = kamar.value ? 'Harga kamar ' + A.rp(hargaKamar()) + '. Boleh diganti kalau ada harga khusus.' : 'Pilih kamar dulu.';
      kolomAlasan.hidden = !khusus; alasanHarga.required = khusus;
      kolomLangsung.hidden = !!r.id || masuk.value > d.hariIni;
      var n = masuk.value && keluar.value ? malam(masuk.value, keluar.value) : 0, total = n * harga.nilai(), sb = statusBayar.nilai();
      kolomCara.hidden = sb === 'belum'; kolomJumlahBayar.hidden = sb !== 'sebagian'; jumlahBayar.required = sb === 'sebagian';
      var dibayar = sb === 'lunas' ? total : sb === 'sebagian' ? jumlahBayar.nilai() : 0;
      A.ganti(ringkas, n > 0 ? [h('div.baris-hasil', h('span', n + ' malam × ' + A.rp(harga.nilai())), h('b', A.rp(total))),
        h('div.baris-hasil', h('span', 'Check-in → check-out'), h('b', tgl(masuk.value) + ' → ' + tgl(keluar.value))),
        !r.id && sb !== 'belum' && h('div.baris-hasil', h('span', 'Sisa yang harus ditagih'), h('b' + (total - dibayar > 0 ? '.minus' : ''), total - dibayar > 0 ? A.rp(total - dibayar) : 'Lunas'))]
        : h('p.galat', 'Tanggal check-out harus setelah check-in.'));
    }
    [kamar, masuk, keluar, sumber].forEach(function (x) { x.addEventListener('change', hitung); }); harga.addEventListener('input', hitung);
    masuk.addEventListener('change', function () { if (keluar.value <= masuk.value) keluar.value = geser(masuk.value, 1); hitung(); });
    hitung();
    var langkah = function (no, judul, isi) { return h('div.langkah', h('h3', h('span.no-langkah', no), judul), isi); };
    var form = A.form([
      langkah('1', 'Tanggal & kamar', [h('div.dua', A.kolom('Check-in', masuk), A.kolom('Check-out', keluar)), A.kolom('Kamar', kamar), pilihKosong, saran,
        menginap && h('p.redup', 'Tamu sudah menginap, jadi kamar dan tanggal check-in terkunci. Untuk tambah malam pakai Extend.')]),
      langkah('2', 'Data tamu', [A.kolom('Nama tamu', tamu), h('div.dua', A.kolom('Nomor HP / WA', hp), A.kolom('Jumlah orang', orang)), h('div.dua', A.kolom('Asal / negara (boleh kosong)', asal), A.kolom('No. KTP / paspor', identitas))]),
      langkah('3', 'Harga & pembayaran', [admin ? A.kolom('Sumber pemesanan', sumber) : h('p.redup', 'Sumber: Langsung. Booking dari aplikasi (Traveloka, Booking.com, dll.) dimasukkan admin.'),
        kolomHarga, kolomAlasan, ringkas, !r.id && bagianBayar]),
      A.kolom('Catatan (boleh kosong)', catatan), kolomLangsung
    ], 'Simpan reservasi', function () {
      A.ganti(saran);
      var n = malam(masuk.value, keluar.value), sb = statusBayar.nilai();
      var bayar = !r.id && sb !== 'belum' ? { jumlah: sb === 'lunas' ? n * harga.nilai() : jumlahBayar.nilai(), metode: caraBayar.nilai() } : undefined;
      if (bayar && !bayar.jumlah) throw new Error('Isi jumlah yang sudah dibayar.');
      return A.api('hsSimpan', { id: r.id, kamar: kamar.value, checkin: masuk.value, checkout: keluar.value, tamu: tamu.value, hp: hp.value, asal: asal.value,
        orang: orang.value, sumber: sumber.value, harga: harga.nilai(), identitas: identitas.value, alasanHarga: kolomAlasan.hidden ? '' : alasanHarga.value, catatan: catatan.value, langsungMasuk: langsung.checked,
        bayar: bayar })
        .then(function () { if (dlg) { dlg.close(); A.pesan('Reservasi disimpan.'); segarkan(); if (opsi.selesai) opsi.selesai(); } else { A.pesan('Reservasi disimpan.'); A.buka('homestay'); } }, function (e) {
          if (e.kode === 'BENTROK' && e.data && e.data.kosong) {
            A.ganti(saran, h('div.saran', h('p', e.data.kosong.length ? 'Kamar yang kosong di tanggal itu:' : 'Tidak ada kamar kosong di tanggal itu.'),
              h('div.pilih-kamar', e.data.kosong.map(function (k) {
                return h('button', { type: 'button', onclick: function () { kamar.value = k.id; hitung(); A.ganti(saran); } }, h('b', k.nama), h('span', (k.tipe ? k.tipe + ' · ' : '') + A.rp(k.harga)));
              }))));
          }
          throw e;
        });
    });
    dlg = A.dialog(r.id ? 'Ubah reservasi' : 'Reservasi baru', form);
    dlg.classList.add('lebar');
  }

  // ---------- Extend ----------
  function formExtend(r, selesai) {
    var n = h('input', { type: 'number', min: 1, max: (A.user.batas || {}).extendMaks || 60, inputmode: 'numeric', required: true, value: 1 }), info = h('p.redup'), saran = h('div');
    var tampil = function () { info.textContent = 'Check-out baru: ' + A.tglPanjang(geser(r.checkout, Number(n.value) || 0)) + '.'; };
    n.addEventListener('input', tampil); tampil();
    var kirim = function (pindah) {
      return A.api('hsExtend', { id: r.id, malam: Number(n.value), pindahKe: pindah }).then(function (x) {
        dlg.close(); A.pesan('Extend sampai ' + tgl(x.checkout) + (x.pindah ? ', pindah ke kamar ' + x.pindah : '') + '.'); selesai();
      });
    };
    var dlg = A.dialog('Extend: ' + r.tamu, A.form([h('p', 'Kamar ' + r.kamarNama + ', check-out sekarang ' + A.tglPanjang(r.checkout) + '.'), A.kolom('Tambah berapa malam?', n), info, saran], 'Extend', function () {
      A.ganti(saran);
      return kirim().catch(function (e) {
        if (e.kode !== 'BENTROK' || !e.data) throw e;
        A.ganti(saran, h('div.saran', h('p', e.message), e.data.kosong.length ? h('div.pilih-kamar', e.data.kosong.map(function (k) {
          return h('button', { type: 'button', onclick: function () { kirim(k.id).catch(function (x) { A.pesan(x.message, true); }); } },
            h('b', 'Pindah ke ' + k.nama), h('span', tgl(e.data.dari) + ' – ' + tgl(e.data.sampai) + ' · ' + (k.tipe ? k.tipe + ' · ' : '') + A.rp(k.harga)));
        })) : h('p.galat', 'Tidak ada kamar kosong untuk tanggal itu.')));
      });
    }));
  }

  // ---------- Detail tamu (tagihan) ----------
  /** Formulir tamu untuk dicetak dan ditandatangani, seperti formulir kertas homestay. */
  function cetakFormulir(d, kertas, mode) {
    var seg = d.reservasi.filter(function (r) { return r.status !== 'batal'; }), r0 = seg[0] || d.reservasi[0], akhir = seg[seg.length - 1] || r0;
    var tglInggris = function (t) { return new Date(t + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
    var baris = function (k, v) { return h('div.form-baris', h('span', k), h('span.titik', ':'), h('b', v || '')); };
    var motor = (d.rental || []).filter(function (v) { return v.status !== 'batal'; });
    var lembar = h('div.formulir-tamu',
      h('div.form-kop', h('img.form-logo', { src: 'img/logo-cetak.png', alt: 'Tri Putri' }),
        h('div', h('b.form-nama', 'TRI PUTRI'), h('span.form-sub', 'Homestay'), d.kop && d.kop.alamat && h('small', d.kop.alamat), d.kop && d.kop.kontak && h('small', d.kop.kontak))),
      h('div.form-isi',
        baris('Guest Name', r0.tamu), baris('Nationality', r0.asal), baris('No. ID/Passport', d.identitas),
        baris('Room Rate', seg.map(function (r) { return A.rp(r.harga) + ' / night'; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ')),
        baris('Room No.', seg.map(function (r) { return r.kamarNama; }).join(' → ')),
        baris('Check In', tglInggris(r0.checkin)), baris('Check Out', tglInggris(akhir.checkout) + ', ' + (d.jamCheckout || '11:00')),
        h('p.form-judul', 'Motorbike Rent ', h('i', '(No insurance)')),
        motor.length ? motor.map(function (v) {
          return [baris('Rate /day', A.rp(v.harga) + ' · ' + v.motorNama + ' ' + v.plat), baris('Time', tglInggris(v.mulai) + ' – ' + tglInggris(v.kembali || v.sampai) + ' (' + v.hari + ' day' + (v.hari > 1 ? 's' : '') + ')')];
        }) : [baris('Rate /day', ''), baris('Time', '')],
        h('div.form-ttd', h('span', 'Guest Signature'), h('span.garis-ttd'), h('span', '( ' + r0.tamu + ' )')),
        h('p.form-terima', 'Enjoy your time... Thank you')));
    if (mode === 'pdf') return bagikanPdf(lembar, kertas, namaBerkas('Formulir-tamu', d.reservasi[0].tamu));
    cetakLembar(lembar, d, kertas);
  }

  /** Cetak satu lembar (formulir atau kwitansi) di kertas F4; elemen lain disembunyikan saat mencetak. */
  var KERTAS = [['F4', 'F4 / Folio'], ['A4', 'A4'], ['A5', 'A5']];
  /** Pilih ukuran kertas sebelum mencetak; yang terpilih awal mengikuti Pengaturan Homestay. */
  function pilihKertas(judul, d, cetak) {
    var awal = (d.kop && d.kop.kertas) || 'F4', pilih = A.pilihTombol('kertas-saat-cetak', KERTAS, awal);
    var dk = A.dialog(judul, h('div', A.form([A.kolom('Ukuran kertas', pilih, 'F4 215 × 330 mm · A4 210 × 297 mm · A5 148 × 210 mm. Samakan dengan kertas di printer.')], 'Cetak', function () {
      var k = pilih.nilai(); dk.close(); cetak(d, k);
    }), h('button.lebar.tombol-pdf', { type: 'button', onclick: function () { var k = pilih.nilai(); dk.close(); cetak(d, k, 'pdf'); } }, 'Bagikan PDF (WhatsApp, email, dll.)')));
  }

  function bagikanPdf(lembar, kertas, nama) {
    A.pesan('Menyiapkan PDF…');
    return A.lembarKePdf(lembar, kertas).then(function (b) { A.bagikanBerkas(b, nama); }, function (e) { A.pesan('PDF gagal dibuat: ' + e.message, true); });
  }
  var namaBerkas = function (awal, tamu) { return awal + '-' + String(tamu || 'tamu').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf'; };

  function cetakLembar(lembar, d, kertas) {
    var lama = document.getElementById('cetak-formulir');
    if (lama) lama.remove();
    lembar.id = 'cetak-formulir';
    var k = String(kertas || (d && d.kop && d.kop.kertas) || 'F4').toLowerCase();
    lembar.classList.add('kertas-' + k);
    document.body.append(lembar);
    document.body.classList.add('mencetak');
    var lepasKertas = A.kertasCetak(k); // ukuran kertas untuk seluruh dokumen, bukan hanya lembar ini (cegah halaman pertama kosong)
    var selesai = function () { document.body.classList.remove('mencetak'); lembar.remove(); lepasKertas(); window.removeEventListener('afterprint', selesai); };
    window.addEventListener('afterprint', selesai);
    setTimeout(function () { window.print(); }, 150);
  }

  /** Angka ke kata (terbilang) untuk kwitansi. */
  function terbilang(n, en) {
    n = Math.floor(Math.abs(n));
    if (en) {
      var s = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
      var p = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
      var ratus = function (x) { var o = []; if (x >= 100) { o.push(s[Math.floor(x / 100)] + ' hundred'); x %= 100; } if (x >= 20) { o.push(p[Math.floor(x / 10)] + (x % 10 ? '-' + s[x % 10] : '')); } else if (x) o.push(s[x]); return o.join(' '); };
      if (!n) return 'zero';
      var bag = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand'], [1, '']], o = [];
      bag.forEach(function (b) { var x = Math.floor(n / b[0]); if (x) { o.push(ratus(x) + (b[1] ? ' ' + b[1] : '')); n %= b[0]; } });
      return o.join(' ');
    }
    var a = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    var f = function (x) {
      if (x < 12) return a[x];
      if (x < 20) return f(x - 10) + ' belas';
      if (x < 100) return f(Math.floor(x / 10)) + ' puluh' + (x % 10 ? ' ' + f(x % 10) : '');
      if (x < 200) return 'seratus' + (x - 100 ? ' ' + f(x - 100) : '');
      if (x < 1000) return f(Math.floor(x / 100)) + ' ratus' + (x % 100 ? ' ' + f(x % 100) : '');
      if (x < 2000) return 'seribu' + (x - 1000 ? ' ' + f(x - 1000) : '');
      if (x < 1e6) return f(Math.floor(x / 1000)) + ' ribu' + (x % 1000 ? ' ' + f(x % 1000) : '');
      if (x < 1e9) return f(Math.floor(x / 1e6)) + ' juta' + (x % 1e6 ? ' ' + f(x % 1e6) : '');
      return f(Math.floor(x / 1e9)) + ' miliar' + (x % 1e9 ? ' ' + f(x % 1e9) : '');
    };
    return n ? f(n) : 'nol';
  }

  /** Kwitansi tertulis untuk dicetak (F4): rincian, pembayaran, terbilang, tanda tangan. */
  function cetakKwitansi(d, kertas, mode) {
    var r0 = d.reservasi[0], en = r0.asal && !/indonesia|lokal|^wni$/i.test(r0.asal);
    var L = en ? { j: 'RECEIPT', no: 'No.', tgl: 'Date', dari: 'Received from', urai: 'Description', jml: 'Amount', kamar: 'Room', malam: 'night(s)', tot: 'Total', bayar: 'Payments',
      dibayar: 'Total paid', sisa: 'Balance due', lunas: 'PAID IN FULL', terb: 'Amount in words', mata: 'rupiah', tamu: 'Guest', terima: 'Received by', motor: 'Motorbike',
      toko: 'Shop purchases (unpaid)', metode: { tunai: 'Cash', tf: 'Transfer / QRIS', ota: 'Via booking app' } }
      : { j: 'KWITANSI', no: 'No.', tgl: 'Tanggal', dari: 'Telah terima dari', urai: 'Uraian', jml: 'Jumlah', kamar: 'Kamar', malam: 'malam', tot: 'Total', bayar: 'Pembayaran',
      dibayar: 'Total dibayar', sisa: 'Sisa tagihan', lunas: 'LUNAS', terb: 'Terbilang', mata: 'rupiah', tamu: 'Tamu', terima: 'Penerima', motor: 'Rental motor',
      toko: 'Belanja toko (belum dibayar)', metode: { tunai: 'Tunai', tf: 'Transfer / QRIS', ota: 'Lewat aplikasi pemesanan' } };
    var tglP = function (t) { return new Date(t + 'T00:00:00Z').toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
    var item = [];
    d.reservasi.filter(function (r) { return r.status !== 'batal'; }).forEach(function (r) {
      item.push([L.kamar + ' ' + r.kamarNama + ': ' + tglP(r.checkin) + ' – ' + tglP(r.checkout) + ', ' + r.malam + ' ' + L.malam + ' × ' + A.rp(r.harga), r.malam * r.harga]);
    });
    d.tambahan.forEach(function (t) { item.push([t.nama + (t.keterangan ? ' (' + t.keterangan + ')' : '') + ', ' + t.jumlah + ' ' + t.satuan + ' × ' + A.rp(t.harga), t.total]); });
    (d.rental || []).filter(function (v) { return v.status !== 'batal'; }).forEach(function (v) {
      item.push([L.motor + ' ' + v.motorNama + ' (' + v.plat + '): ' + tglP(v.mulai) + ' – ' + tglP(v.kembali || v.sampai) + ', ' + v.hari + ' × ' + A.rp(v.harga) + (v.biayaLain ? ' + ' + v.ketBiayaLain : ''), v.total]);
    });
    var lembar = h('div.formulir-tamu.kwitansi-cetak',
      h('div.form-kop', h('img.form-logo', { src: 'img/logo-cetak.png', alt: 'Tri Putri' }),
        h('div', h('b.form-nama', 'TRI PUTRI'), h('span.form-sub', 'Homestay'), d.kop && d.kop.alamat && h('small', d.kop.alamat), d.kop && d.kop.kontak && h('small', d.kop.kontak)),
        h('div.kw-judul', h('b', L.j), h('small', L.no + ' ' + String(r0.grup || '').slice(1, 9).toUpperCase()), h('small', L.tgl + ': ' + tglP(d.hariIni)))),
      h('p.kw-dari', L.dari + ': ', h('b', r0.tamu)),
      h('table.kw-tabel', h('thead', h('tr', h('th', L.urai), h('th.angka', L.jml))),
        h('tbody', item.map(function (x) { return h('tr', h('td', x[0]), h('td.angka', A.rp(x[1]))); })),
        h('tfoot', h('tr', h('th', L.tot), h('th.angka', A.rp(d.tagihan))))),
      d.bayar.length > 0 && h('table.kw-tabel', h('thead', h('tr', h('th', L.bayar), h('th.angka', L.jml))),
        h('tbody', d.bayar.map(function (b) {
          var nama = b.jumlah < 0 ? (en ? 'Refund' : 'Dikembalikan') + ' (' + (b.metode === 'tunai' ? L.metode.tunai : 'Transfer') + ')' : (L.metode[b.metode] || b.metode);
          return h('tr', h('td', tglP(b.tanggal) + ' · ' + nama + (b.catatan ? ' · ' + b.catatan : '')), h('td.angka', A.rp(b.jumlah)));
        })),
        h('tfoot', h('tr', h('th', L.dibayar), h('th.angka', A.rp(d.dibayar))))),
      h('p.kw-status', d.sisa > 0 ? L.sisa + ': ' + A.rp(d.sisa) : L.lunas),
      h('p.kw-terbilang', L.terb + ': ', h('i', terbilang(d.dibayar, en) + ' ' + L.mata)),
      d.bonToko && d.bonToko.saldo > 0 && h('p.redup', L.toko + ': ' + A.rp(d.bonToko.saldo)),
      h('div.kw-ttd', h('div', h('span', L.tamu), h('span.garis-ttd'), h('span', r0.tamu)), h('div', h('span', L.terima), h('span.garis-ttd'), h('span', A.user.nama))));
    if (mode === 'pdf') return bagikanPdf(lembar, kertas, namaBerkas(en ? 'Receipt' : 'Kwitansi', r0.tamu));
    cetakLembar(lembar, d, kertas);
  }
  A.cetakKwitansiTamu = cetakKwitansi;
  A.cetakFormulirTamu = cetakFormulir;

  A.detailTamu = function (grup) { detail(grup); };
  function detail(grup) {
    var isi = h('div', A.memuat(2)), dlg = A.dialog('Detail tamu', isi);
    dlg.classList.add('lebar');
    var muatUlang = function () { segarkan(); muat(); };
    function muat() {
      A.api('hsDetail', { grup: grup }).then(function (d) {
        var r0 = d.reservasi[0], wa = A.nomorWa(r0.hp);
        A.hariIniHs = d.hariIni;
        dlg.querySelector('h2').textContent = r0.tamu;
        var infoId = h('p.redup', d.identitas ? 'No. KTP / paspor: ' + d.identitas : 'No. KTP / paspor belum diisi (isi lewat Ubah atau saat check-in).');
        var aksiRes = function (r) {
          var tombol = [];
          if (r.status === 'pesan') tombol.push(h('button.utama', { type: 'button', onclick: function () { formCheckin(r, d.identitas || '', muatUlang); } },
            r.checkin > d.hariIni ? 'Check-in (mulai ' + tgl(r.checkin) + ')' : 'Check-in'));
          if (r.status === 'menginap') tombol.push(h('button.utama', { type: 'button', onclick: function () {
            var pesan = (d.sisa > 0 ? 'Masih ada sisa tagihan ' + A.rp(d.sisa) + '. ' : '') + (d.bonToko && d.bonToko.saldo > 0 ? 'Bon toko ' + A.rp(d.bonToko.saldo) + ' belum dilunasi. ' : '') + (r.checkout > d.hariIni ? 'Tamu pulang lebih awal: malamnya dihitung sampai hari ini. ' : '') +
              (d.rental.concat(d.rentalLangsung || []).some(function (v) { return v.status === 'sewa'; }) ? 'Motor sewaan belum dikembalikan. ' : '') +
              ((d.rentalLangsung || []).some(function (v) { return v.sisa > 0; }) ? 'Sewa motor (bayar langsung) belum lunas. ' : '') + 'Kamar ' + r.kamarNama + ' akan menjadi kosong.';
            // Lewat jam check-out di hari keluarnya: boleh dikenakan biaya late check-out (jarang, jadi tidak otomatis)
            var lewat = r.checkout < d.hariIni || (r.checkout === d.hariIni && jamWita() >= (d.jamCheckout || '11:00'));
            var biaya = A.uang({}), ketB = h('input', { maxlength: 80, placeholder: 'Misalnya: keluar jam 15.00' });
            // Sudah bayar lebih dari malam yang dipakai: kembalikan atau tidak (biaya late check-out mengurangi uang lebih)
            var lebih = isianLebih(r.lebihKeluar || 0, 'checkout');
            biaya.addEventListener('input', function () { lebih.perbarui((r.lebihKeluar || 0) - (lewat ? biaya.nilai() : 0)); });
            var dco = A.dialog('Check-out ' + r.tamu + '?', A.form([h('p', pesan),
              lewat && h('div.kolom-stok', h('p.catatan-susulan', 'Sudah lewat jam check-out (' + jamTeks(d.jamCheckout) + '). Kalau dikenakan biaya late check-out, isi di bawah.'),
                A.kolom('Biaya late check-out (boleh kosong)', biaya), A.kolom('Keterangan (boleh kosong)', ketB)), lebih], 'Check-out', function () {
              return A.api('hsCheckout', { id: r.id, biayaTelat: lewat ? biaya.nilai() : 0, ketTelat: ketB.value, kembali: lebih.nilai() })
                .catch(lebihBerubah(lebih)).then(function () { dco.close(); A.pesan('Check-out tercatat.'); muatUlang(); });
            })); } }, 'Check-out'));
          if (r.status === 'pesan' || r.status === 'menginap') {
            tombol.push(h('button', { type: 'button', onclick: function () { formExtend(r, muatUlang); } }, 'Extend'));
            tombol.push(h('button', { type: 'button', onclick: function () { formPindah(r, muatUlang); } }, 'Pindah kamar'));
            tombol.push(h('button', { type: 'button', onclick: function () { dlg.close(); A.tunggu(function () { return A.api('hsPapan').then(function (p) { formPesan(p, { ubah: r, selesai: function () { detail(grup); } }); }); }); } }, 'Ubah'));
            if (r.status === 'pesan' || d.admin) tombol.push(h('button', { type: 'button', onclick: function () {
              var alasan = h('input', { required: true, maxlength: 200 }), lebih = isianLebih(r.lebihBatal || 0, 'batal');
              var x = A.dialog('Batalkan reservasi?', A.form([h('p', r.kamarNama + ' · ' + tgl(r.checkin) + ' – ' + tgl(r.checkout)), A.kolom('Alasan batal', alasan), lebih], 'Batalkan', function () {
                return A.api('hsBatal', { id: r.id, alasan: alasan.value, kembali: lebih.nilai() })
                  .catch(lebihBerubah(lebih)).then(function () { x.close(); A.pesan('Reservasi dibatalkan.'); muatUlang(); });
              }, 'bahaya'));
            } }, 'Batal'));
          }
          return tombol.length ? h('div.aksi.aksi-res', tombol) : null;
        };
        A.ganti(isi,
          h('p.redup', [r0.asal, r0.orang + ' orang', r0.sumber].filter(Boolean).join(' · ')), infoId,
          r0.hp && h('p', h('a', { href: 'https://wa.me/' + wa, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp ' + r0.hp)),
          h('ul.daftar.catatan-daftar', d.reservasi.map(function (r) {
            return h('li.catatan', h('div', h('b', 'Kamar ' + r.kamarNama), h('span', tgl(r.checkin) + ' – ' + tgl(r.checkout) + ' · ' + r.malam + ' malam × ' + A.rp(r.harga)),
              r.alasanHarga && h('span.redup', 'Harga khusus: ' + r.alasanHarga),
              r.catatan && h('span.redup', r.catatan)),
              h('div.kanan', h('span.tanda.' + ({ menginap: 'baik', pesan: 'awas', selesai: '', batal: '' })[r.status], r.statusNama),
                h('b.nominal' + (r.status === 'batal' ? '.nol' : ''), A.rp(r.status === 'batal' ? 0 : r.malam * r.harga))), aksiRes(r));
          })),
          h('h3', 'Tambahan'),
          d.tambahan.length ? h('ul.daftar.catatan-daftar', d.tambahan.map(function (t) {
            return h('li.catatan', h('div', h('b', t.nama), t.keterangan && h('span', t.keterangan), h('span.redup', t.jumlah + ' ' + t.satuan + ' × ' + A.rp(t.harga) + ' · ' + tgl(t.tanggal) + ' · ' + t.olehNama)),
              h('div.kanan', h('b.nominal', A.rp(t.total)), t.bolehHapus && h('button', { type: 'button', onclick: function () { hapusItem('tambahan', t.id); } }, 'Hapus')));
          })) : h('p.redup', 'Belum ada laundry atau biaya lain.'),
          d.rental.length > 0 && h('h3', 'Rental motor'),
          d.rental.length > 0 && h('ul.daftar.catatan-daftar', d.rental.map(function (v) {
            return h('li.catatan', h('div', h('b', v.motorNama + ' · ' + v.plat), h('span.redup', tgl(v.mulai) + ' – ' + tgl(v.kembali || v.sampai) + ', ' + v.hari + ' hari × ' + A.rp(v.harga) +
              (v.status === 'sewa' ? ' · belum kembali' : v.status === 'batal' ? ' · batal' : ''))), h('div.kanan', h('b.nominal' + (v.status === 'batal' ? '.nol' : ''), A.rp(v.total))));
          })),
          // Motor yang disewa tamu ini dengan bayar langsung: tidak masuk tagihan kamar, hanya diingatkan
          (d.rentalLangsung || []).length > 0 && h('h3', 'Rental motor (bayar langsung, terpisah)'),
          (d.rentalLangsung || []).length > 0 && h('ul.daftar.catatan-daftar.rental-langsung', d.rentalLangsung.map(function (v) {
            return h('li.catatan', h('div', h('b', v.motorNama + ' · ' + v.plat), h('span.redup', tgl(v.mulai) + ' – ' + tgl(v.kembali || v.sampai) + ', ' + v.hari + ' hari × ' + A.rp(v.harga) +
              (v.status === 'sewa' ? ' · belum kembali' : ''))),
              h('div.kanan', h('b.nominal', A.rp(v.total)), h('span.tanda.' + (v.sisa > 0 ? 'awas' : 'baik'), v.sisa > 0 ? 'sisa ' + A.rp(v.sisa) : 'lunas')));
          })),
          h('button', { type: 'button', onclick: function () { formTambahan(d, grup, muatUlang); } }, 'Tambah biaya'),
          h('h3', 'Pembayaran'),
          d.bayar.length ? h('ul.daftar.catatan-daftar', d.bayar.map(function (b) {
            return h('li.catatan', h('div', h('b', b.kembali ? 'Dikembalikan ke tamu · ' + (b.metode === 'tunai' ? 'Tunai' : 'Transfer') : NAMA_BAYAR[b.metode] || b.metode),
              h('span.redup', tgl(b.tanggal) + ' · ' + b.olehNama + (b.catatan ? ' · ' + b.catatan : '')), A.tandaSusulan(b)),
              h('div.kanan', h('b.nominal.' + (b.kembali ? 'minus' : 'plus'), A.rp(b.jumlah)), b.bolehHapus && h('button', { type: 'button', onclick: function () { hapusItem('bayar', b.id); } }, 'Hapus')));
          })) : h('p.redup', 'Belum ada pembayaran.'),
          h('div.kotak-hasil', h('div.baris-hasil', h('span', 'Kamar'), h('b', A.rp(d.kamar))), h('div.baris-hasil', h('span', 'Tambahan'), h('b', A.rp(d.tambahanTotal))),
            d.sewaMotor > 0 && h('div.baris-hasil', h('span', 'Rental motor'), h('b', A.rp(d.sewaMotor))),
            h('div.baris-hasil', h('span', 'Total tagihan'), h('b', A.rp(d.tagihan))),
            dikembalikan(d) > 0 && h('div.baris-hasil', h('span', 'Dikembalikan ke tamu'), h('b', '−' + A.rp(dikembalikan(d)))),
            h('div.baris-hasil', h('span', dikembalikan(d) > 0 ? 'Sudah dibayar (bersih)' : 'Sudah dibayar'), h('b', A.rp(d.dibayar))),
            h('p.hasil-kas.' + (d.sisa > 0 ? 'kurang' : 'pas'), d.sisa > 0 ? 'SISA ' + A.rp(d.sisa) : d.sisa < 0 ? 'LEBIH BAYAR ' + A.rp(-d.sisa) : 'LUNAS')),
          d.bonToko && h('section.bon-tamu', h('h3', 'Bon toko'), h('div.baris-hasil', h('span', d.bonToko.nama), h('b' + (d.bonToko.saldo > 0 ? '.minus' : ''), d.bonToko.saldo > 0 ? 'Sisa ' + A.rp(d.bonToko.saldo) : 'Lunas')),
            h('ul.riwayat', d.bonToko.riwayat.map(function (t) { return h('li', h('span', tgl(t.tanggal) + ' · ' + (t.jenis === 'bon' ? 'Belanja' : 'Bayar' + (t.metode === 'tf' ? ' (TF)' : ''))), h('b', A.rp(t.nominal))); }))),
          // Sudah lunas: tidak ada tombol terima pembayaran (kecuali masih ada bon toko yang bisa dilunasi di sini)
          (function () {
            var bon = d.bonToko && d.bonToko.saldo > 0 && d.lokasi === 'toko' ? d.bonToko : null;
            if (d.sisa > 0) return h('button.utama.lebar', { type: 'button', onclick: function () { formBayar(grup, d.sisa, muatUlang, bon, d.lokasi); } }, 'Terima pembayaran');
            if (bon) return h('button.utama.lebar', { type: 'button', onclick: function () { formBayar(grup, 0, muatUlang, bon, d.lokasi); } }, 'Lunasi bon toko ' + A.rp(bon.saldo));
            // Uang lebih yang belum diselesaikan (misalnya tagihan dikurangi setelah dibayar)
            if (d.sisa < 0) return h('button.utama.lebar', { type: 'button', onclick: function () {
              var isian = isianLebih(-d.sisa, 'lain');
              var dk = A.dialog('Uang lebih ' + r0.tamu, A.form([isian], 'Simpan', function () {
                return A.api('hsKembali', { grup: grup, lebih: -d.sisa, kembali: isian.nilai() }).then(function () { dk.close(); A.pesan('Tersimpan.'); muatUlang(); });
              }));
            } }, 'Selesaikan uang lebih ' + A.rp(-d.sisa));
            return null;
          })(),
          A.tombolWa('Kirim kwitansi lewat WhatsApp', r0.hp, function () { return kwitansi(d); }),
          h('div.tombol-dua', h('button', { type: 'button', onclick: function () { pilihKertas('Cetak formulir tamu', d, cetakFormulir); } }, 'Cetak formulir tamu'),
            h('button', { type: 'button', onclick: function () { pilihKertas('Cetak kwitansi', d, cetakKwitansi); } }, 'Cetak kwitansi')),
          h('details', h('summary', 'Riwayat perubahan'), h('ul.riwayat', d.reservasi.map(function (r) {
            return r.riwayat.map(function (x) { return h('li', h('span', A.waktu(x.w) + ' · ' + r.kamarNama + ' · ' + x.a), h('span.redup', x.o)); });
          }))));
      }, function (e) { A.ganti(isi, h('p.galat', e.message)); });
    }
    function hapusItem(jenis, id) {
      A.yakin('Hapus catatan ini?', 'Tagihan tamu akan dihitung ulang.', 'Hapus', true).then(function (ya) {
        if (ya) A.api('hsHapusItem', { jenis: jenis, id: id }).then(function () { A.pesan('Dihapus.'); muatUlang(); }, function (e) { A.pesan(e.message, true); });
      });
    }
    muat();
  }

  /**
   * Uang tamu lebih (check-out lebih awal, batal setelah bayar): kembalikan semua, sebagian, atau tidak dikembalikan.
   * .perbarui(lebih) mengganti jumlahnya (misalnya setelah biaya late check-out diisi); .nilai() -> isian untuk server (atau galat).
   */
  function isianLebih(lebih, sebab) {
    var judul = h('p.lebih-judul'), ket = h('p.redup.kecil');
    var pilih = A.pilihTombol('lebih-pilih', [['semua', 'Kembalikan semua'], ['sebagian', 'Sebagian'], ['tidak', 'Tidak dikembalikan']], 'semua', atur);
    var jumlah = A.uang({ 'aria-label': 'Jumlah dikembalikan' }), cara = A.pilihTombol('lebih-cara', [['tunai', 'Tunai dari laci'], ['tf', 'Transfer']], 'tunai');
    var catatan = h('input', { maxlength: 100, placeholder: 'Misalnya: diterima langsung oleh tamu' });
    var alasan = h('input', { maxlength: 120, placeholder: sebab === 'batal' ? 'Misalnya: DP hangus sesuai ketentuan' : 'Misalnya: aturan homestay, tidak ada pengembalian' });
    var kJumlah = A.kolom('Jumlah dikembalikan', jumlah), kCara = A.kolom('Cara pengembalian', cara), kCatatan = A.kolom('Catatan (boleh kosong)', catatan);
    var kAlasan = A.kolom('Alasan tidak dikembalikan', alasan, 'Wajib diisi. Sisa uang dicatat sebagai tagihan "' + (sebab === 'batal' ? 'Uang muka' : sebab === 'checkout' ? 'Sisa malam' : 'Kelebihan bayar') + ' tidak dikembalikan".');
    var el = h('section.kotak-lebih', judul, ket, A.kolom('Uangnya', pilih), kJumlah, kCara, kCatatan, kAlasan);
    function atur() {
      var p = pilih.nilai();
      kJumlah.hidden = p !== 'sebagian'; kCara.hidden = kCatatan.hidden = p === 'tidak'; kAlasan.hidden = p === 'semua';
      ket.textContent = p === 'semua' ? 'Uang ' + A.rp(lebih) + ' dikembalikan ke tamu.' + (cara.nilai() === 'tunai' ? ' Uang tunai keluar dari laci dan ikut dihitung di tutup kasir.' : '')
        : p === 'tidak' ? 'Uang tetap diterima homestay, tidak ada yang dikembalikan.' : 'Isi jumlah yang dikembalikan; sisanya tidak dikembalikan.';
    }
    cara.addEventListener('change', atur);
    el.perbarui = function (n) {
      lebih = Math.max(0, n || 0); el.hidden = !lebih;
      judul.textContent = 'Uang tamu lebih ' + A.rp(lebih) + (sebab === 'checkout' ? ' (malam yang tidak dipakai)' : sebab === 'batal' ? ' (sudah dibayar)' : '');
      atur();
    };
    el.lebih = function () { return lebih; };
    el.nilai = function () {
      if (!lebih) return undefined;
      var p = pilih.nilai(), n = p === 'semua' ? lebih : p === 'tidak' ? 0 : jumlah.nilai();
      if (p === 'sebagian' && (!n || n >= lebih)) throw new Error('Jumlah dikembalikan sebagian harus lebih dari 0 dan kurang dari ' + A.rp(lebih) + '.');
      if (n < lebih && !alasan.value.trim()) throw new Error('Isi alasan tidak dikembalikan.');
      return { jumlah: n, metode: n > 0 ? cara.nilai() : undefined, catatan: n > 0 ? catatan.value : '', alasan: n < lebih ? alasan.value : '' };
    };
    el.perbarui(lebih);
    return el;
  }
  /** Server menghitung uang lebih yang berbeda (tagihan baru berubah): tampilkan jumlah baru lalu minta dipilih lagi. */
  function lebihBerubah(isian) {
    return function (e) { if (e && e.kode === 'LEBIH' && e.data) { isian.perbarui(e.data.lebih); throw new Error('Uang tamu lebih ' + A.rp(e.data.lebih) + '. Periksa pilihan di atas lalu simpan lagi.'); } throw e; };
  }

  function dikembalikan(d) { return d.bayar.filter(function (b) { return b.jumlah < 0; }).reduce(function (a, b) { return a - b.jumlah; }, 0); }

  /** Teks kwitansi untuk WhatsApp. Tamu asing (asal bukan Indonesia) mendapat versi Inggris. */
  function kwitansi(d) {
    var r0 = d.reservasi[0], en = r0.asal && !/indonesia|lokal|^wni$/i.test(r0.asal), garis = '------------------------';
    var L = en ? { j: 'RECEIPT', t: 'Guest', k: 'Room', n: 'night(s)', x: 'Extras', tot: 'Total', bay: 'Paid', sisa: 'Balance due', lunas: 'PAID IN FULL', ty: 'Thank you for staying with us!' }
      : { j: 'KWITANSI', t: 'Tamu', k: 'Kamar', n: 'malam', x: 'Tambahan', tot: 'Total', bay: 'Dibayar', sisa: 'Sisa tagihan', lunas: 'LUNAS', ty: 'Terima kasih sudah menginap di tempat kami.' };
    var baris = ['*Tri Putri Homestay*', L.j + ' · ' + A.tglPanjang(d.hariIni), garis, L.t + ': ' + r0.tamu];
    d.reservasi.filter(function (r) { return r.status !== 'batal'; }).forEach(function (r) {
      baris.push(L.k + ' ' + r.kamarNama + ': ' + tgl(r.checkin) + ' – ' + tgl(r.checkout) + ', ' + r.malam + ' ' + L.n + ' × ' + A.rp(r.harga) + ' = ' + A.rp(r.malam * r.harga));
    });
    d.tambahan.forEach(function (t) { baris.push(L.x + ': ' + t.nama + (t.keterangan ? ' (' + t.keterangan + ')' : '') + ' ' + t.jumlah + ' ' + t.satuan + ' × ' + A.rp(t.harga) + ' = ' + A.rp(t.total)); });
    d.rental.filter(function (v) { return v.status !== 'batal'; }).forEach(function (v) {
      baris.push((en ? 'Motorbike ' : 'Rental motor ') + v.motorNama + ' (' + v.plat + '): ' + tgl(v.mulai) + ' – ' + tgl(v.kembali || v.sampai) + ', ' + v.hari + (en ? ' day(s)' : ' hari') + ' × ' + A.rp(v.harga) +
        (v.biayaLain ? ' + ' + v.ketBiayaLain + ' ' + A.rp(v.biayaLain) : '') + ' = ' + A.rp(v.total));
    });
    if (d.bonToko) {
      var belanja = d.bonToko.riwayat.filter(function (t) { return t.jenis === 'bon'; }).reduce(function (a, t) { return a + t.nominal; }, 0);
      baris.push((en ? 'Shop purchases' : 'Belanja toko') + ': ' + A.rp(belanja) + (d.bonToko.saldo > 0 ? (en ? ' (unpaid ' : ' (belum dibayar ') + A.rp(d.bonToko.saldo) + ')' : (en ? ' (paid)' : ' (lunas)')));
    }
    if (d.reservasi.some(function (r) { return r.status === 'menginap' || r.status === 'pesan'; })) baris.push((en ? 'Check-out by ' : 'Check-out paling lambat jam ') + (d.jamCheckout || '11:00'));
    var balik = dikembalikan(d);
    baris.push(garis, L.tot + ': ' + A.rp(d.tagihan));
    if (balik) baris.push((en ? 'Received' : 'Diterima') + ': ' + A.rp(d.dibayar + balik), (en ? 'Refunded' : 'Dikembalikan') + ': ' + A.rp(balik));
    baris.push(L.bay + ': ' + A.rp(d.dibayar), d.sisa > 0 ? '*' + L.sisa + ': ' + A.rp(d.sisa) + '*' : '*' + L.lunas + '*', '', L.ty);
    return baris.join('\n');
  }

  function formPindah(r, selesai) {
    var isi = h('div', A.memuat(1)), dlg = A.dialog('Pindah kamar: ' + r.tamu, isi);
    var mulai = h('input', { type: 'date', required: true, value: r.status === 'pesan' ? r.checkin : (A.hariIniHs || r.checkin), min: r.checkin, max: geser(r.checkout, -1) });
    var alasan = h('input', { required: true, maxlength: 100, placeholder: 'Misalnya: AC rusak, permintaan tamu' });
    var hargaBaru = h('input', { type: 'checkbox' }), pilih = h('div');
    function cek() {
      var t = mulai.value;
      A.ganti(pilih, A.tandaMuat('Mencari kamar kosong mulai ' + tgl(t) + '…'));
      A.api('hsPindah', { id: r.id, mulai: t, cek: true }).then(function (c) {
        if (mulai.value !== t) return; // tanggal sudah diganti lagi
        var tombol = function (k) {
          var lain = k.lokasi !== c.lokasi;
          return h('button' + (lain ? '.lokasi-lain' : ''), { type: 'button', onclick: function () {
            if (!alasan.value.trim()) { alasan.focus(); A.pesan('Tulis alasan pindah dulu.', true); return; }
            var jalan = function () {
              A.api('hsPindah', { id: r.id, mulai: c.mulai, kamar: k.id, alasan: alasan.value, hargaBaru: hargaBaru.checked }).then(function (x) {
                dlg.close();
                if (x.lintas && !x.masihBoleh) {
                  // Tamu sekarang dipegang staff lokasi tujuan
                  document.querySelectorAll('dialog[open]').forEach(function (dd) { dd.close(); });
                  A.pesan('Pindah ke kamar ' + x.kamar + ' (' + c.namaLokasi[x.lokasi].toLowerCase() + '). Staff di sana sudah diberi tahu.');
                  A.buka(A.kini === 'homestay' ? 'homestay' : A.kini);
                  return;
                }
                A.pesan('Pindah ke kamar ' + x.kamar + ' mulai ' + tgl(x.mulai) + '.' + (x.lintas ? ' Staff ' + c.namaLokasi[x.lokasi].toLowerCase() + ' sudah diberi tahu.' : '')); selesai();
              }, function (e) { A.pesan(e.message, true); });
            };
            var lanjut = function () {
              if (!lain) { jalan(); return; }
              A.yakin('Pindah ke ' + c.namaLokasi[k.lokasi].toLowerCase() + '?', r.tamu + ' akan pindah ke kamar ' + k.nama + '. Setelah pindah, tamu ini dan sisa tagihannya diurus staff ' +
                c.namaLokasi[k.lokasi].toLowerCase() + ', dan mereka langsung mendapat pemberitahuan.', 'Ya, pindahkan').then(function (ya) { if (ya) jalan(); });
            };
            // Kamar tujuan masih ditempati tamu yang check-out hari itu
            if (!k.keluar) { lanjut(); return; }
            A.yakin('Kamar ' + k.nama + ' masih ditempati?', k.keluar + ' check-out ' + (c.mulai === A.hariIniHs ? 'hari ini' : tgl(c.mulai)) + ' tapi belum di-check-out. ' + r.tamu +
              ' bisa pindah ke kamar ' + k.nama + ' setelah ' + k.keluar + ' keluar dan kamar dibersihkan. Sampai ' + k.keluar + ' di-check-out, papan kamar menampilkan keduanya di kamar ' + k.nama + '.',
              'Ya, pindahkan').then(function (ya) { if (ya) lanjut(); });
          } }, h('b', 'Pindah ke ' + k.nama), h('span', (k.tipe ? k.tipe + ' · ' : '') + A.rp(k.harga) + '/malam'), lain && h('span.tanda.awas', c.namaLokasi[k.lokasi]),
            k.keluar && h('span.tanda.keluar-dulu', k.keluar + ' check-out dulu'));
        };
        var sini = c.kosong.filter(function (k) { return k.lokasi === c.lokasi; }), sana = c.kosong.filter(function (k) { return k.lokasi !== c.lokasi; });
        A.ganti(pilih, c.kosong.length ? [
          h('div.pilih-kamar', sini.length ? sini.map(tombol) : h('p.redup', 'Tidak ada kamar kosong di ' + c.namaLokasi[c.lokasi].toLowerCase() + '.')),
          sana.length > 0 && h('h3', 'Kamar kosong di homestay lokasi lain'), sana.length > 0 && h('div.pilih-kamar', sana.map(tombol))
        ] : h('p.galat', 'Tidak ada kamar kosong dari ' + tgl(c.mulai) + ' sampai ' + tgl(c.sampai) + '.'));
      }, function (e) { if (mulai.value === t) A.ganti(pilih, h('p.galat', e.message)); });
    }
    mulai.addEventListener('change', cek);
    A.ganti(isi, h('p', 'Kamar ' + r.kamarNama + ', ' + tgl(r.checkin) + ' – ' + tgl(r.checkout) + ' · ' + A.rp(r.harga) + '/malam.'),
      r.status === 'menginap' ? A.kolom('Mulai pindah tanggal', mulai, 'Malam sebelum tanggal ini tetap dihitung di kamar lama.') : h('p.redup', 'Tamu belum check-in, jadi seluruh pesanan dipindah.'),
      A.kolom('Alasan pindah', alasan), h('label.centang', hargaBaru, 'Pakai harga kamar baru (biasanya tidak, kalau pindah karena kamar bermasalah)'),
      h('h3', 'Kamar yang kosong'), pilih);
    cek();
  }

  function formTambahan(d, grup, selesai) {
    var BANTU = { hari: 'Berapa hari', jam: 'Berapa jam', kg: 'Berapa kg', kali: 'Jumlah' };
    var pilih = A.pilihan({ required: true, 'aria-label': 'Layanan' }, [['', 'Pilih layanan']].concat(d.layanan.map(function (l) {
      return [l.id, l.nama + (l.harga ? ' · ' + A.rp(l.harga) + '/' + l.satuan : '')];
    })).concat([['lain', 'Lainnya (tulis sendiri)']]), '');
    var ket = h('input', { maxlength: 80 }), labelKet = A.kolom('Keterangan (boleh kosong)', ket, 'Misalnya plat nomor kendaraan atau catatan.');
    var jumlah = h('input', { type: 'number', min: 1, max: 999, inputmode: 'numeric', required: true, value: 1 });
    var harga = A.uang({ required: true }), labelJumlah = A.kolom('Jumlah', jumlah), labelHarga = A.kolom('Harga satuan', harga), total = h('p.total');
    function atur() {
      var lain = pilih.value === 'lain', l = d.layanan.filter(function (x) { return x.id === pilih.value; })[0];
      labelJumlah.firstChild.textContent = l ? BANTU[l.satuan] || 'Jumlah' : 'Jumlah';
      labelHarga.firstChild.textContent = l ? 'Harga per ' + l.satuan : 'Harga satuan';
      harga.value = l && l.harga ? A.rp(l.harga).replace('Rp', '') : '';
      labelKet.firstChild.textContent = lain ? 'Nama biaya' : 'Keterangan (boleh kosong)';
      ket.required = lain; ket.placeholder = lain ? 'Misalnya: antar jemput bandara' : '';
      hitung();
    }
    function hitung() { total.textContent = 'Total ' + A.rp((Number(jumlah.value) || 0) * harga.nilai()); }
    pilih.addEventListener('change', atur); jumlah.addEventListener('input', hitung); harga.addEventListener('input', hitung);
    var dlg = A.dialog('Tambah biaya', A.form([A.kolom('Layanan', pilih), labelKet, labelJumlah, labelHarga, total], 'Simpan', function () {
      return A.api('hsTambahan', { grup: grup, layanan: pilih.value, jumlah: Number(jumlah.value), harga: harga.nilai(), keterangan: ket.value })
        .then(function () { dlg.close(); A.pesan('Biaya ditambahkan.'); selesai(); });
    }));
    atur();
  }

  /** Check-in tamu yang sudah dipesan. identitas: No. KTP/paspor yang sudah ada ('' kalau belum; undefined kalau tidak diketahui). */
  function formCheckin(r, identitas, selesai) {
    if (r.checkin > (A.hariIniHs || r.checkin)) { A.pesan('Tanggal check-in ' + tgl(r.checkin) + ' belum tiba. Kalau tamu datang lebih awal, ubah dulu tanggal check-in-nya lewat Ubah.', true); return; }
    // Saat check-in, catat No. KTP / paspor kalau belum diisi
    var no = h('input', { maxlength: 30, value: identitas || '', autocapitalize: 'characters', autocomplete: 'off', placeholder: identitas === undefined ? 'Kosongkan kalau sudah pernah diisi' : '' });
    var dc = A.dialog('Check-in ' + r.tamu, A.form([h('p', 'Kamar ' + r.kamarNama + ', ' + tgl(r.checkin) + ' – ' + tgl(r.checkout) + '.'),
      A.kolom('No. KTP / paspor (boleh kosong)', no, 'Cukup catat nomornya; tidak perlu memotret paspor.')], 'Check-in', function () {
      return A.api('hsCheckin', { id: r.id, identitas: no.value }).then(function () { dc.close(); A.pesan('Check-in tercatat: ' + r.tamu + ', kamar ' + r.kamarNama + '.'); selesai(); });
    }));
  }

  function formBayar(grup, sisa, selesai, bon, lokasi) {
    // Pembayaran yang lupa dicatat kemarin (laci lokasi tamu belum tutup kasir): catat susulan
    var tgl = A.isianTanggal(lokasi === 'gym' ? 'gym' : 'toko');
    var jumlah = A.uang({ disabled: sisa <= 0 }, sisa > 0 ? sisa : ''), metode = A.pilihTombol('bayar-hs', bayarPilihan(), 'tunai'), catatan = h('input', { maxlength: 120, placeholder: 'Misalnya: DP, pelunasan' });
    var lunasi = h('input', { type: 'checkbox' }), total = h('p.total');
    var hitung = function () { total.textContent = 'Diterima dari tamu: ' + A.rp(jumlah.nilai() + (lunasi.checked ? bon.saldo : 0)); };
    if (bon) { lunasi.checked = true; lunasi.addEventListener('change', hitung); jumlah.addEventListener('input', hitung); hitung(); }
    var dlg = A.dialog('Terima pembayaran', A.form([sisa > 0 && h('p', 'Sisa tagihan kamar ' + A.rp(sisa) + '.'), A.kolom('Untuk tagihan homestay', jumlah),
      bon && h('label.centang', lunasi, 'Sekalian lunasi bon toko ' + A.rp(bon.saldo) + ' (masuk ke toko)'), bon && total,
      A.kolom('Dibayar dengan', metode), A.kolom('Catatan (boleh kosong)', catatan), tgl], 'Simpan', function () {
      if (!jumlah.nilai() && !(bon && lunasi.checked)) throw new Error('Isi jumlah yang diterima.');
      var tanggal = tgl.nilai();
      if (jumlah.nilai() > Math.max(0, sisa)) throw new Error(sisa > 0 ? 'Jumlah melebihi sisa tagihan ' + A.rp(sisa) + '.' : 'Tagihan homestay sudah lunas.');
      return A.api('hsBayar', { grup: grup, jumlah: jumlah.nilai(), metode: metode.nilai(), catatan: catatan.value, lunasiBon: !!(bon && lunasi.checked), tanggal: tanggal })
        .then(function () { dlg.close(); A.pesan(tanggal ? 'Pembayaran dicatat susulan untuk ' + A.tglPanjang(tanggal) + '.' : 'Pembayaran dicatat.'); selesai(); });
    }));
  }

  // ---------- Papan kamar ----------
  function bukaKamar(k, d) {
    var s = keadaan(k, d);
    var dlg = A.dialog('Kamar ' + k.nama, h('div',
      k.foto.length ? galeri(k.foto, 'Kamar ' + k.nama) : h('p.redup', 'Belum ada foto kamar.'),
      h('div.baris-hasil', h('span', k.tipe || 'Kamar'), h('b', A.rp(k.harga) + ' / malam')),
      s.r && h('div.kotak-hasil', h('b', s.r.tamu), h('span', tgl(s.r.checkin) + ' – ' + tgl(s.r.checkout) + ' · ' + s.r.statusNama), h('span.redup', s.ket),
        s.r.sisa > 0 && h('span.minus', 'Sisa tagihan ' + A.rp(s.r.sisa)),
        s.kelas === 'datang' && s.r.status === 'pesan' && s.r.checkin <= d.hariIni
          ? h('div.aksi-member.dua', h('button.utama', { type: 'button', onclick: function () { dlg.close(); A.hariIniHs = d.hariIni; formCheckin(s.r, undefined, segarkan); } }, 'Check-in sekarang'),
              h('button', { type: 'button', onclick: function () { dlg.close(); detail(s.r.grup); } }, 'Buka tamu'))
          : h('button.utama', { type: 'button', onclick: function () { dlg.close(); detail(s.r.grup); } }, 'Buka tamu')),
      s.lalu && h('div.kotak-hasil.kotak-lalu', h('span.redup', s.lalu.status === 'menginap' ? 'Masuk hari ini (pindah kamar), setelah ' + s.r.tamu + ' check-out:' : 'Datang hari ini, setelah ' + s.r.tamu + ' check-out:'),
        h('b', s.lalu.tamu), h('span', tgl(s.lalu.checkin) + ' – ' + tgl(s.lalu.checkout) + ' · ' + s.lalu.statusNama),
        s.lalu.sisa > 0 && h('span.minus', 'Sisa tagihan ' + A.rp(s.lalu.sisa)),
        h('button', { type: 'button', onclick: function () { dlg.close(); detail(s.lalu.grup); } }, 'Buka tamu')),
      h('h3', 'Pesanan berikutnya'),
      h('ul.daftar', s.res.filter(function (r) { return r !== s.r && r !== s.lalu && r.status === 'pesan'; }).map(function (r) {
        return h('li.klik', { tabindex: 0, role: 'button', onclick: function () { dlg.close(); detail(r.grup); } }, h('div', h('b', r.tamu), h('span.redup', tgl(r.checkin) + ' – ' + tgl(r.checkout))), h('span.tanda.awas', r.malam + ' malam'));
      }).concat(s.res.filter(function (r) { return r !== s.r && r !== s.lalu && r.status === 'pesan'; }).length ? [] : [h('li', h('p.redup', 'Belum ada.'))])),
      h('button.lebar', { type: 'button', onclick: function () { dlg.close(); formPesan(d, { kamar: k.id, tanggal: s.kelas === 'kosong' ? d.hariIni : (s.r ? s.r.checkout : d.hariIni) }); } }, 'Pesan kamar ini')));
    dlg.classList.add('lebar');
  }

  var tanpaLokasi = function () {
    return A.punya(['staffhomestay']) && !A.adminKah() && !(A.user.lokasi || []).length &&
      h('div.sempit', h('p.sapaan', 'Lokasi belum diatur'), h('p', 'Akun Anda belum ditentukan memegang homestay lokasi toko atau lokasi gym. Minta superadmin mengaturnya di Kelola Akun, lalu masuk lagi.'));
  };
  P.homestay = { nama: 'Papan Kamar', label: 'Papan kamar', grup: GRUP, urut: 30, role: HS, isi: function () {
    if (tanpaLokasi()) return tanpaLokasi();
    return A.api('hsPapan').then(function (d) {
      if (!d.kamar.length) return h('div.sempit', h('p.sapaan', 'Belum ada kamar'), h('p', adminKah() ? 'Tambahkan kamar dulu di Pengaturan Homestay.' : 'Minta admin menambahkan kamar di Pengaturan Homestay.'),
        adminKah() && h('button.utama', { type: 'button', onclick: function () { A.buka('hsAtur'); } }, 'Buka Pengaturan Homestay'));
      var st = d.kamar.map(function (k) { return { k: k, s: keadaan(k, d) }; });
      var cocok = function (x, v) { return !v || x.s.kelas === v || (v === 'isi' && x.s.kelas === 'keluar'); };
      var duaLokasi = d.lokasi.length > 1 && d.kamar.some(function (k) { return k.lokasi === 'gym'; }) && d.kamar.some(function (k) { return k.lokasi === 'toko'; });
      var lokasiAktif = '', saringAktif = '';
      var papan = h('div.papan-wadah');
      // Saring sekaligus ringkasan: setiap tombol menampilkan jumlahnya
      var SARING = [['', 'Semua'], ['isi', 'Terisi'], ['kosong', 'Kosong'], ['datang', 'Check-in'], ['keluar', 'Check-out']];
      var tombolSaring = {}, barSaring = h('div.saring-papan', { role: 'group', 'aria-label': 'Saring kamar' }, SARING.map(function (x) {
        tombolSaring[x[0]] = h('button.saring-' + (x[0] || 'semua'), { type: 'button', 'aria-pressed': x[0] === '' ? 'true' : 'false', onclick: function () {
          saringAktif = x[0]; SARING.forEach(function (y) { tombolSaring[y[0]].setAttribute('aria-pressed', y[0] === saringAktif ? 'true' : 'false'); }); tampil();
        } }, h('span.titik', { 'aria-hidden': 'true' }), h('span', x[1]), h('b', '0'));
        return tombolSaring[x[0]];
      }));
      var pilihLokasi = duaLokasi && A.pilihTombol('lokasi-kamar', [['', 'Semua lokasi'], ['toko', 'Lokasi toko'], ['gym', 'Lokasi gym']], '', function () { lokasiAktif = pilihLokasi.nilai(); tampil(); });
      if (pilihLokasi) pilihLokasi.classList.add('pil');
      var cariKamar = h('input.cari', { type: 'search', placeholder: 'Cari nomor kamar atau nama tamu', 'aria-label': 'Cari kamar atau tamu', autocomplete: 'off' });
      cariKamar.addEventListener('input', function () { tampil(); });
      var STATUS = { kosong: 'Kosong', isi: 'Menginap', datang: 'Check-in', keluar: 'Check-out' };
      var kartu = function (x) {
        var r = x.s.r;
        return h('button.kamar.' + x.s.kelas + (x.s.telat ? '.telat' : ''), { type: 'button', onclick: function () { bukaKamar(x.k, d); } },
          h('span.kamar-atas', h('span.kamar-no', x.k.nama), h('span.kamar-status', x.s.telat ? 'Lewat jam' : STATUS[x.s.kelas] || '')),
          x.k.tipe && h('span.kamar-tipe', x.k.tipe),
          r && h('b.kamar-tamu', r.tamu),
          (r || x.s.berikut) && h('span.kamar-ket', x.s.ket), r && r.sisa > 0 && h('span.kamar-sisa', 'Sisa ' + A.rp(r.sisa)),
          x.s.lalu && h('span.kamar-lalu', (x.s.lalu.status === 'menginap' ? 'Masuk hari ini: ' : 'Datang hari ini: '), h('b', x.s.lalu.tamu)));
      };
      function tampil() {
        var q = cariKamar.value.trim().toLowerCase();
        var dasar = st.filter(function (x) {
          return (!lokasiAktif || x.k.lokasi === lokasiAktif) && (!q || (x.k.nama + ' ' + (x.k.tipe || '') + ' ' + (x.s.r ? x.s.r.tamu : '') + ' ' + (x.s.lalu ? x.s.lalu.tamu : '')).toLowerCase().indexOf(q) !== -1);
        });
        SARING.forEach(function (y) { tombolSaring[y[0]].querySelector('b').textContent = String(dasar.filter(function (x) { return cocok(x, y[0]); }).length); });
        var tampak = dasar.filter(function (x) { return cocok(x, saringAktif); });
        if (!tampak.length) { A.ganti(papan, h('p.redup.papan-kosong', q ? 'Tidak ada kamar atau tamu yang cocok dengan "' + cariKamar.value.trim() + '".' : 'Tidak ada kamar di sini.')); return; }
        // Dua lokasi: kamar dikelompokkan per homestay
        var bagian = duaLokasi && !lokasiAktif ? ['toko', 'gym'] : [''];
        A.ganti(papan, bagian.map(function (l) {
          var isi = tampak.filter(function (x) { return !l || x.k.lokasi === l; });
          return isi.length > 0 && h('section.papan-bagian', l && h('h2.subjudul', d.namaLokasi[l] || ('Lokasi ' + l), h('span.redup', ' · ' + isi.length + ' kamar')), h('div.papan.papan-kamar', isi.map(kartu)));
        }));
      }
      tampil();
      return h('div.halaman-papan',
        d.lokasi.length === 1 && h('p.redup.info-lokasi', d.namaLokasi[d.lokasi[0]] + ' · uang tunai tamu masuk ke laci ' + (d.lokasi[0] === 'toko' ? 'toko' : 'gym') + ' dan ikut tutup kasirnya.'),
        h('div.papan-alat',
          h('div.dengan-ikon.papan-cari', A.ikon('cari'), cariKamar),
          h('button.utama', { type: 'button', onclick: function () { formPesan(d); } }, 'Reservasi baru'),
          h('button', { type: 'button', onclick: function () { A.formKas({ lokasi: d.lokasi.length === 1 ? d.lokasi[0] : 'toko', unit: 'homestay' }); } }, 'Pengeluaran kas')),
        h('div.papan-saring-baris', barSaring, pilihLokasi),
        papan);
    });
  } };

  // ---------- Kalender ----------

  P.hsKalender = { nama: 'Kalender Kamar', label: 'Kalender', grup: GRUP, urut: 31, role: HS, isi: function () {
    // Rentang: 2 minggu (bawaan di HP) atau 1 bulan kalender (bawaan di layar lebar); pilihan terakhir diingat
    var KUNCI = 'triputri_rentang_kalender', mulai = null, wadah = h('div');
    var rentang = localStorage.getItem(KUNCI) || (window.matchMedia('(min-width: 860px)').matches ? 'bulan' : 'minggu');
    var NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var awalBulan = function (t) { return t.slice(0, 8) + '01'; };
    var geserBulan = function (t, n) { var y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + ('0' + (m + 1)).slice(-2) + '-01'; };
    function muat() {
      A.ganti(wadah, A.memuat(2));
      A.api('hsPapan').then(function (d) {
        if (!mulai) mulai = rentang === 'bulan' ? awalBulan(d.hariIni) : d.hariIni;
        var n = rentang === 'bulan' ? malam(mulai, geserBulan(mulai, 1)) : 14, hari = [];
        for (var i = 0; i < n; i++) hari.push(geser(mulai, i));
        var akhir = hari[hari.length - 1];
        var judul = rentang === 'bulan' ? NAMA_BULAN[Number(mulai.slice(5, 7)) - 1] + ' ' + mulai.slice(0, 4) : tgl(mulai) + ' – ' + tgl(akhir);
        var libur = function (t) { var w = new Date(t + 'T00:00:00Z').getUTCDay(); return w === 0 || w === 6; };
        var kelasHari = function (t) { return (t === d.hariIni ? '.hari-ini' : '') + (libur(t) ? '.libur' : ''); };
        var kepala = h('tr', h('th.kamar-kol', 'Kamar'), hari.map(function (t) {
          var w = new Date(t + 'T00:00:00Z').getUTCDay();
          return h('th' + kelasHari(t), h('span', ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][w]), h('b', String(Number(t.slice(8, 10)))));
        }));
        var barisKamar = function (k) {
          var sel = [h('th.kamar-kol', k.nama, k.tipe && h('small', k.tipe))], i = 0;
          while (i < hari.length) {
            var t = hari[i], r = d.reservasi.filter(function (x) { return x.kamar === k.id && x.checkin <= t && t < x.checkout; })[0];
            if (!r) { sel.push(h('td.kosong' + kelasHari(t), { tabindex: 0, 'aria-label': 'Pesan ' + k.nama + ' ' + t, onclick: (function (tt) { return function () { formPesan(d, { kamar: k.id, tanggal: tt }); }; })(t) })); i++; continue; }
            var span = 1; while (i + span < hari.length && hari[i + span] < r.checkout) span++;
            var lanjutKiri = r.checkin < hari[0], lanjutKanan = r.checkout > geser(akhir, 1);
            sel.push(h('td.terisi.' + r.status, { colspan: span, tabindex: 0, title: r.tamu + ' · ' + tgl(r.checkin) + ' – ' + tgl(r.checkout), onclick: (function (g) { return function () { detail(g); }; })(r.grup) },
              h('span.bar-tamu' + (lanjutKiri ? '.dari-kiri' : '') + (lanjutKanan ? '.ke-kanan' : ''), r.tamu)));
            i += span;
          }
          return h('tr', sel);
        };
        // Dua homestay: kamar dikelompokkan per lokasi
        var dua = d.lokasi.length > 1 && d.kamar.some(function (k) { return k.lokasi === 'gym'; }) && d.kamar.some(function (k) { return k.lokasi === 'toko'; });
        var badan = (dua ? ['toko', 'gym'] : ['']).reduce(function (a, l) {
          var isi = d.kamar.filter(function (k) { return !l || k.lokasi === l; });
          if (dua && isi.length) a.push(h('tr.kal-grup', h('th', { colspan: hari.length + 1 }, h('span', d.namaLokasi[l] || ('Lokasi ' + l)))));
          return a.concat(isi.map(barisKamar));
        }, []);
        // Baris bawah: berapa kamar terisi tiap malam
        var terisi = h('tr.kal-terisi', h('th.kamar-kol', 'Terisi'), hari.map(function (t) {
          var x = d.kamar.filter(function (k) { return d.reservasi.some(function (r) { return r.kamar === k.id && r.checkin <= t && t < r.checkout && r.status !== 'batal'; }); }).length;
          return h('td' + kelasHari(t) + (x === d.kamar.length && x ? '.penuh' : ''), String(x));
        }));
        var pilihRentang = A.pilihTombol('rentang-kalender', [['minggu', '2 minggu'], ['bulan', '1 bulan']], rentang, function (v) {
          rentang = v; localStorage.setItem(KUNCI, v); mulai = v === 'bulan' ? awalBulan(mulai) : (mulai.slice(0, 7) === d.hariIni.slice(0, 7) ? d.hariIni : mulai); muat();
        });
        pilihRentang.classList.add('pil');
        var langkah = function (arah) { mulai = rentang === 'bulan' ? geserBulan(mulai, arah) : geser(mulai, 7 * arah); muat(); };
        A.ganti(wadah,
          h('div.alat-kalender',
            h('div.nav-kalender',
              h('button', { type: 'button', 'aria-label': rentang === 'bulan' ? 'Bulan sebelumnya' : 'Minggu sebelumnya', onclick: function () { langkah(-1); } }, '‹'),
              h('b.judul-kalender', judul),
              h('button', { type: 'button', 'aria-label': rentang === 'bulan' ? 'Bulan berikutnya' : 'Minggu berikutnya', onclick: function () { langkah(1); } }, '›'),
              h('button.hari-ini-btn', { type: 'button', onclick: function () { mulai = rentang === 'bulan' ? awalBulan(d.hariIni) : d.hariIni; muat(); } }, 'Hari ini')),
            pilihRentang),
          h('div.gulir.kalender-gulir', h('table.kalender.rentang-' + rentang, h('thead', kepala), h('tbody', badan), h('tfoot', terisi))),
          h('div.kaki-kalender', h('p.legenda', h('span.terisi.menginap', 'Menginap'), h('span.terisi.pesan', 'Dipesan'), h('span.terisi.selesai', 'Selesai')),
            h('p.redup', 'Ketuk kotak kosong untuk memesan, atau nama tamu untuk membuka detailnya.')));
        var kolHariIni = wadah.querySelector('thead th.hari-ini');
        // Kalender lebih lebar dari layar: geser ke hari ini (kolom kamar tetap terlihat)
        if (kolHariIni) setTimeout(function () { var g = wadah.querySelector('.kalender-gulir'); if (g.scrollWidth > g.clientWidth) g.scrollLeft = Math.max(0, kolHariIni.offsetLeft - 160); }, 0);
      }, function (e) { A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return wadah;
  } };

  // ---------- Daftar tamu ----------
  P.hsTamu = { nama: 'Daftar Tamu', label: 'Daftar tamu', grup: GRUP, urut: 32, role: HS, isi: function () {
    return A.api('hsPapan').then(function (d) {
      var grup = {};
      d.reservasi.forEach(function (r) {
        var g = grup[r.grup] = grup[r.grup] || { grup: r.grup, tamu: r.tamu, hp: r.hp, asal: r.asal, sumber: r.sumber, orang: 0, kamar: [], checkin: r.checkin, checkout: r.checkout, status: [], sisa: r.sisa };
        g.kamar.push(r.kamarNama); g.status.push(r.status); g.orang = Math.max(g.orang, r.orang || 1);
        if (r.checkin < g.checkin) g.checkin = r.checkin; if (r.checkout > g.checkout) g.checkout = r.checkout;
      });
      var semua = Object.keys(grup).map(function (k) { return grup[k]; });
      var ada = function (g, s) { return g.status.indexOf(s) !== -1; };
      var kelompok = function (g) { return ada(g, 'menginap') ? 'menginap' : ada(g, 'pesan') ? 'pesan' : 'lain'; };
      // Menginap: yang keluar paling cepat di atas; akan datang: yang paling dekat; sudah pulang: yang terakhir pulang
      semua.sort(function (a, b) {
        var ka = kelompok(a), kb = kelompok(b);
        if (ka !== kb) return 0;
        if (ka === 'menginap') return a.checkout < b.checkout ? -1 : a.checkout > b.checkout ? 1 : 0;
        if (ka === 'pesan') return a.checkin < b.checkin ? -1 : a.checkin > b.checkin ? 1 : 0;
        return a.checkout > b.checkout ? -1 : a.checkout < b.checkout ? 1 : 0;
      });
      var hariIni = d.hariIni, besok = geser(hariIni, 1);
      var kapan = function (t) { return t === hariIni ? 'hari ini' : t === besok ? 'besok' : tgl(t); };
      var item = function (g) {
        var k = kelompok(g), inisial = g.tamu.split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
        var tanda = k === 'menginap' && g.checkout <= hariIni ? h('span.tanda.awas', g.checkout < hariIni ? 'Lewat check-out' : 'Check-out hari ini')
          : k === 'pesan' && g.checkin <= hariIni ? h('span.tanda.awas', g.checkin < hariIni ? 'Belum datang' : 'Datang hari ini')
          : k === 'pesan' ? h('span.tanda', 'Datang ' + kapan(g.checkin)) : null;
        return h('li.klik.tamu-baris', { tabindex: 0, role: 'button', onclick: function () { detail(g.grup); }, onkeydown: function (e) { if (e.key === 'Enter') detail(g.grup); } },
          h('span.avatar.hs', { 'aria-hidden': 'true' }, inisial),
          h('div.tamu-info', h('b', g.tamu, g.asal && h('span.asal-tamu', g.asal)),
            h('span.redup', 'Kamar ' + g.kamar.join(' → ') + ' · ' + tgl(g.checkin) + ' – ' + tgl(g.checkout) + ' · ' + malam(g.checkin, g.checkout) + ' malam'),
            h('span.redup', g.orang + ' orang' + (g.sumber ? ' · ' + g.sumber : '') + (g.hp ? ' · ' + g.hp : ''))),
          h('div.kanan', tanda, g.sisa > 0 ? h('span.tanda.awas', 'Sisa ' + A.rp(g.sisa)) : h('span.tanda.baik', 'Lunas')));
      };
      var hitung = function (k) { return semua.filter(function (g) { return kelompok(g) === k; }).length; };
      var keluarHariIni = semua.filter(function (g) { return kelompok(g) === 'menginap' && g.checkout <= hariIni; }).length;
      var datangHariIni = semua.filter(function (g) { return kelompok(g) === 'pesan' && g.checkin <= hariIni; }).length;
      var belumLunas = semua.filter(function (g) { return kelompok(g) !== 'pesan' && g.sisa > 0; }).length;
      var tab = A.pilihTombol('tamu-tab', [['menginap', 'Menginap (' + hitung('menginap') + ')'], ['pesan', 'Akan datang (' + hitung('pesan') + ')'], ['lain', 'Sudah pulang (' + hitung('lain') + ')']],
        'menginap', function () { daftar.segarkan(); });
      tab.classList.add('pil');
      var daftar = A.daftarCari({ data: semua, per: 15, alat: tab, placeholder: 'Cari nama tamu, HP, asal, atau kamar', cari: function (g) { return g.tamu + ' ' + g.hp + ' ' + (g.asal || '') + ' ' + (g.sumber || '') + ' ' + g.kamar.join(' '); },
        saring: function (g) { return kelompok(g) === tab.nilai(); }, baris: item, kosong: 'Tidak ada tamu di sini.' });
      var angka = function (n, label, kelas) { return h('div.angka-tamu' + (kelas && n ? '.' + kelas : ''), h('b', String(n)), h('span', label)); };
      return h('div.sempit.halaman-tamu',
        h('div.tamu-atas',
          h('div.tamu-ringkas', angka(hitung('menginap'), 'menginap'), angka(datangHariIni, 'datang hari ini', 'awas'), angka(keluarHariIni, 'check-out hari ini', 'awas'), angka(belumLunas, 'belum lunas', 'awas')),
          h('button.utama', { type: 'button', onclick: function () { formPesan(d); } }, '+ Reservasi baru')),
        daftar);
    });
  } };

  // ---------- Riwayat (admin) ----------
  P.hsRiwayat = { nama: 'Riwayat Homestay', label: 'Riwayat homestay', grup: 'Laporan', urut: 44, role: ADMIN, isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', 'aria-label': 'Bulan', onchange: function () { muat(bulan.value); } }), data = null;
    var unduh = h('button', { type: 'button', onclick: function () {
      if (!data) return;
      A.unduhCsv('Tamu-Homestay-' + data.bulan + '.csv', [['Tamu', 'Kamar', 'Check-in', 'Check-out', 'Sumber', 'Status', 'Tagihan', 'Dibayar', 'Sisa']]
        .concat(data.tamu.map(function (t) { return [t.tamu, t.kamar, t.checkin, t.checkout, t.sumber, t.status, t.tagihan, t.dibayar, t.sisa]; })));
    } }, 'Unduh CSV bulan ini');
    var urutan = 0;
    function muat(b) {
      var giliran = ++urutan; A.kunciMuat([unduh], true);
      A.ganti(wadah, A.tandaMuat('Memuat ' + (b ? A.namaBulan(b) : 'bulan ini') + '…'), A.memuat());
      A.api('hsRiwayat', b ? { bulan: b } : {}).then(function (r) {
        if (giliran !== urutan) return; // bulan sudah diganti lagi
        A.kunciMuat([unduh], false);
        data = r; bulan.value = r.bulan;
        var x = r.rekap, n = function (k) { return Number(x[k]) || 0; };
        var baris = function (k, v, kelas) { return h('div.baris-ringkas' + (kelas ? '.' + kelas : ''), h('span', k), h('b', v)); };
        var batang = function (persen) { return h('span.isian-kamar', { role: 'img', 'aria-label': persen + '%' }, h('span.isian-batang', { 'data-persen': String(Math.min(100, Math.round(persen / 5) * 5)) })); };
        var layanan = Object.keys(x).filter(function (k) { return k.indexOf('layanan_') === 0 && x[k]; });
        var sumber = r.sumber.filter(function (s) { return x['sumber_' + s]; }), totalSumber = sumber.reduce(function (a, s) { return a + n('sumber_' + s); }, 0);
        var belum = r.tamu.filter(function (t) { return !t.batal && t.sisa > 0; }), batal = r.tamu.filter(function (t) { return t.batal; });
        var tab = A.pilihTombol('riwayat-hs-tab', [['semua', 'Semua (' + (r.tamu.length - batal.length) + ')'], ['belum', 'Belum lunas (' + belum.length + ')'], ['batal', 'Batal (' + batal.length + ')']], 'semua', function () { daftar.segarkan(); });
        tab.classList.add('pil');
        var daftar = A.daftarCari({ data: r.tamu, kelas: 'ul.daftar.daftar-tamu', per: 15, alat: tab, cariMin: 1, placeholder: 'Cari nama tamu, kamar, atau sumber', cari: function (t) { return t.tamu + ' ' + t.kamar + ' ' + t.sumber; },
          saring: function (t) { var v = tab.nilai(); return v === 'batal' ? t.batal : v === 'belum' ? !t.batal && t.sisa > 0 : !t.batal; },
          kosong: 'Tidak ada tamu di sini.', baris: function (t) {
            var inisial = t.tamu.split(/\s+/).filter(Boolean).slice(0, 2).map(function (y) { return y[0]; }).join('').toUpperCase();
            return h('li.tamu-baris', h('span.avatar.hs', { 'aria-hidden': 'true' }, inisial),
              h('div.tamu-info', h('b', t.tamu + (t.batal ? ' (batal)' : '')), h('span.redup', 'Kamar ' + t.kamar.replace(/ > /g, ' → ') + ' · ' + tgl(t.checkin) + ' – ' + tgl(t.checkout) + ' · ' + t.sumber)),
              h('div.kanan', h('b', A.rp(t.tagihan)), t.batal ? h('span.tanda', 'Batal') : t.sisa > 0 ? h('span.tanda.awas', 'Sisa ' + A.rp(t.sisa)) : h('span.tanda.baik', 'Lunas')));
          } });
        A.ganti(wadah,
          h('section.ringkas-kas.riwayat-hero', h('p', 'Uang diterima · ' + A.namaBulan(r.bulan)), h('p.besar', A.rp(n('uang'))),
            h('div.kas-pecah', h('span', 'Tunai ', h('b', A.rp(n('uangTunai')))), h('span', 'Transfer/QRIS ', h('b', A.rp(n('uangTf'))))),
            r.arsip && h('p.redup', 'Sebagian dibuka dari arsip.')),
          h('div.riwayat-grid',
            h('section.kartu-ringkas', h('h3', 'Hunian'),
              h('div.baris-ringkas.besar-baris', h('span', 'Okupansi'), h('b', n('okupansi') + '%')), batang(n('okupansi')),
              baris('Malam terjual', String(n('malam'))), baris('Tamu check-in', String(n('tamu'))), belum.length > 0 && baris('Tamu belum lunas', String(belum.length), 'awas')),
            h('section.kartu-ringkas', h('h3', 'Pendapatan lain'),
              baris('Layanan tambahan', A.rp(n('layanan'))), layanan.map(function (k) { return baris('· ' + k.slice(8), A.rp(n(k)), 'anak'); }),
              baris('Rental motor', A.rp(n('rental'))), n('rentalJumlah') > 0 && baris('· ' + n('rentalJumlah') + ' kali, ' + n('rentalHari') + ' hari sewa', '', 'anak')),
            h('section.kartu-ringkas', h('h3', 'Sumber pemesanan'),
              sumber.length ? sumber.map(function (s) {
                var j = n('sumber_' + s);
                return h('div.sumber-baris', h('div.baris-ringkas', h('span', s), h('b', j + ' tamu')), batang(totalSumber ? j * 100 / totalSumber : 0));
              }) : h('p.redup', 'Belum ada tamu.'))),
          h('h2.subjudul', r.tamu.length + ' tamu' + (r.arsip ? ' (sebagian dari arsip)' : '')),
          daftar);
      }, function (e) { if (giliran === urutan) A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    return h('div.riwayat-hs', h('div.alat-laporan', A.kolom('Bulan', bulan), h('div.alat-tombol', unduh)), wadah);
  } };

  // ---------- Pengaturan (admin) ----------
  function aturFoto(k) {
    var isi = h('div'), dlg = A.dialog('Foto kamar ' + k.nama, isi);
    dlg.classList.add('lebar');
    var info = '';
    // Foto langsung disimpan begitu dipilih (boleh beberapa sekaligus), satu per satu
    function unggah(files, sisa) {
      files = Array.prototype.slice.call(files, 0, sisa);
      var status = isi.querySelector('.status-foto'), n = 0;
      var tulis = function (t, galat) { A.ganti(status, galat ? h('p.galat', t) : h('p.redup.sibuk', h('span.putar', { 'aria-hidden': 'true' }), t)); };
      isi.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      return files.reduce(function (p, f) {
        return p.then(function () {
          n++; tulis('Menyimpan foto ' + n + ' dari ' + files.length + '…');
          return Foto.kompres(f, Foto.JENIS.kamar).then(function (r) {
            info = 'Foto terakhir diperkecil dari ' + A.ukuranBerkas(r.asal) + ' menjadi ' + A.ukuranBerkas(r.blob.size) + '.';
            return A.keBase64(r.blob);
          }).then(function (b64) { return A.api('hsFoto', { kamar: k.id, foto: b64 }); }).then(function (r) { k.foto = r.foto; });
        });
      }, Promise.resolve()).then(function () {
        A.pesan(files.length > 1 ? files.length + ' foto disimpan.' : 'Foto disimpan.'); gambar(k.foto);
      }, function (e) { gambar(k.foto || []); tulis(e.message, true); });
    }
    function gambar(foto) {
      var file = h('input.sembunyi', { type: 'file', accept: 'image/*', multiple: true, onchange: function () { if (file.files.length) unggah(file.files, 5 - foto.length); } });
      A.ganti(isi, h('p.redup', foto.length + ' dari 5 foto. Foto dikecilkan otomatis dan langsung tersimpan begitu dipilih.'),
        h('div.galeri.atur', foto.map(function (id, i) {
          return h('div.foto-atur', galeri(foto, 'Kamar ' + k.nama, i), h('button', { type: 'button', onclick: function () {
            A.yakin('Hapus foto ini?', 'Foto akan dihapus dari kamar ' + k.nama + '.', 'Hapus', true).then(function (ya) {
              if (ya) A.api('hsFoto', { kamar: k.id, hapus: id }).then(function (r) { k.foto = r.foto; gambar(r.foto); }, function (e) { A.pesan(e.message, true); });
            });
          } }, 'Hapus'));
        })),
        foto.length < 5 ? h('div.tambah-foto', h('button.utama', { type: 'button', onclick: function () { file.click(); } }, 'Tambah foto' + (foto.length < 4 ? ' (bisa pilih beberapa)' : '')), file)
          : h('p.redup', 'Sudah 5 foto. Hapus satu untuk menambah foto lain.'),
        h('div.status-foto', info && h('p.redup', info)));
    }
    gambar(k.foto || []);
    dlg.addEventListener('close', segarkan);
  }

  P.hsAtur = { nama: 'Pengaturan Homestay', label: 'Homestay', grup: 'Pengaturan', urut: 62, role: ADMIN, isi: function () {
    return A.api('hsAtur').then(function (d) {
      var simpan = function (data) { return A.api('hsSimpanAtur', data).then(function () { A.pesan('Pengaturan disimpan.'); segarkan(); }); };
      var hapusX = function (label, fn) { return h('button.hapus-baris', { type: 'button', 'aria-label': label, title: 'Hapus', onclick: fn }, '×'); };

      // ---------- Kamar ----------
      var baris = [], wadah = h('div.kamar-atur'), ringkas = h('div.ringkas-kamar');
      var lokasiMassal = A.pilihan({ 'aria-label': 'Lokasi kamar baru' }, [['toko', 'Lokasi toko'], ['gym', 'Lokasi gym']], 'toko');
      var hitung = function () {
        var n = { toko: 0, gym: 0, mati: 0 };
        baris.forEach(function (o) { n[o.lokasi.value]++; if (!o.aktif.checked) n.mati++; });
        A.ganti(ringkas, h('span.pil-info', h('b', String(baris.length)), ' kamar'), h('span.pil-info', 'Lokasi toko ', h('b', String(n.toko))),
          h('span.pil-info', 'Lokasi gym ', h('b', String(n.gym))), n.mati ? h('span.pil-info.awas', h('b', String(n.mati)), ' nonaktif') : null);
      };
      var buatBaris = function (k) {
        k = k || { id: '', nama: '', tipe: '', harga: '', aktif: true, foto: [], lokasi: lokasiMassal.value };
        var o = { k: k, nama: h('input', { required: true, maxlength: 30, value: k.nama, 'aria-label': 'Nama kamar' }), tipe: h('input', { maxlength: 30, value: k.tipe || '', 'aria-label': 'Tipe kamar', placeholder: 'Standar' }),
          harga: A.uang({ required: true, 'aria-label': 'Harga per malam' }, k.harga), aktif: h('input', { type: 'checkbox' }),
          lokasi: A.pilihan({ 'aria-label': 'Lokasi kamar' }, [['toko', 'Lokasi toko'], ['gym', 'Lokasi gym']], k.lokasi || 'toko') };
        o.aktif.checked = k.aktif !== false;
        o.el = h('div.kamar-baris' + (o.aktif.checked ? '' : '.nonaktif'), A.kolom('Kamar', o.nama), A.kolom('Tipe', o.tipe), A.kolom('Harga / malam', o.harga), A.kolom('Lokasi', o.lokasi),
          h('div.kamar-tombol', h('label.centang', o.aktif, 'Aktif'),
            k.id ? h('button.foto-kamar', { type: 'button', onclick: function () { aturFoto(k); } }, 'Foto (' + (k.foto || []).length + ')') : h('span.tanda-baru', 'baru'),
            hapusX('Hapus kamar ' + (k.nama || 'baru'), function () { baris.splice(baris.indexOf(o), 1); o.el.remove(); hitung(); })));
        o.aktif.addEventListener('change', function () { o.el.classList.toggle('nonaktif', !o.aktif.checked); hitung(); });
        o.lokasi.addEventListener('change', hitung);
        baris.push(o); wadah.append(o.el);
      };
      d.kamar.forEach(buatBaris); hitung();
      var dari = h('input', { type: 'number', min: 1, max: 999, inputmode: 'numeric', value: 101, 'aria-label': 'Nomor awal' }), sampai = h('input', { type: 'number', min: 1, max: 999, inputmode: 'numeric', value: 110, 'aria-label': 'Nomor akhir' });
      var hargaMassal = A.uang({ 'aria-label': 'Harga kamar baru' }, 250000);
      var massal = h('details.tambah-massal-atur', { open: !d.kamar.length }, h('summary', 'Tambah banyak kamar sekaligus (misalnya 101 sampai 110)'),
        h('div.tambah-massal-isi', A.kolom('Nomor awal', dari), A.kolom('Nomor akhir', sampai), A.kolom('Harga / malam', hargaMassal), A.kolom('Lokasi', lokasiMassal),
          h('button', { type: 'button', onclick: function () {
            var a = Number(dari.value), b = Number(sampai.value);
            if (!a || !b || b < a || b - a > 60) { A.pesan('Isi nomor awal dan akhir (paling banyak 60 kamar sekaligus).', true); return; }
            var ada = baris.map(function (o) { return o.nama.value; }), n = 0;
            for (var i = a; i <= b; i++) if (ada.indexOf(String(i)) === -1) { buatBaris({ id: '', nama: String(i), tipe: '', harga: hargaMassal.nilai(), aktif: true, foto: [], lokasi: lokasiMassal.value }); n++; }
            hitung(); A.pesan(n ? n + ' kamar ditambahkan. Tekan Simpan kamar.' : 'Semua nomor itu sudah ada.');
          } }, 'Tambahkan')));

      // ---------- Motor dan layanan ----------
      var barisM = [], wadahM = h('div.galon-atur');
      var buatMotor = function (m) {
        m = m || { id: '', nama: '', plat: '', harga: '', aktif: true };
        var o = { id: m.id, nama: h('input', { required: true, maxlength: 40, value: m.nama, 'aria-label': 'Nama motor', placeholder: 'Misalnya: Vario 125cc' }),
          plat: h('input', { required: true, maxlength: 15, value: m.plat, 'aria-label': 'Plat nomor', placeholder: 'DR 2839 GX', autocapitalize: 'characters' }),
          harga: A.uang({ required: true, 'aria-label': 'Harga per hari' }, m.harga), aktif: h('input', { type: 'checkbox' }) };
        o.aktif.checked = m.aktif !== false;
        o.el = h('div.galon-baris.motor-baris' + (o.aktif.checked ? '' : '.nonaktif'), A.kolom('Motor', o.nama), A.kolom('Plat', o.plat), A.kolom('Harga / hari', o.harga),
          h('div.kamar-tombol', h('label.centang', o.aktif, 'Aktif'), hapusX('Hapus motor ' + (m.nama || 'baru'), function () { barisM.splice(barisM.indexOf(o), 1); o.el.remove(); })));
        o.aktif.addEventListener('change', function () { o.el.classList.toggle('nonaktif', !o.aktif.checked); });
        barisM.push(o); wadahM.append(o.el);
      };
      (d.motor || []).forEach(buatMotor);
      var barisL = [], wadahL = h('div.galon-atur');
      var buatLayanan = function (l) {
        l = l || { id: '', nama: '', satuan: 'hari', harga: '' };
        var o = { id: l.id, nama: h('input', { required: true, maxlength: 40, value: l.nama, 'aria-label': 'Nama layanan', placeholder: 'Misalnya: Laundry, antar jemput' }),
          satuan: A.pilihan({ 'aria-label': 'Satuan' }, d.satuan.map(function (s) { return [s, 'per ' + s]; }), l.satuan), harga: A.uang({ 'aria-label': 'Harga layanan', placeholder: '0' }, l.harga) };
        o.el = h('div.galon-baris.layanan-baris', A.kolom('Nama layanan', o.nama), A.kolom('Satuan', o.satuan), A.kolom('Harga', o.harga),
          hapusX('Hapus layanan ' + (l.nama || 'baru'), function () { barisL.splice(barisL.indexOf(o), 1); o.el.remove(); }));
        barisL.push(o); wadahL.append(o.el);
      };
      d.layanan.forEach(buatLayanan);

      // ---------- Reservasi dan cetak ----------
      var kop = d.kop || {};
      var jamCo = h('input', { type: 'time', required: true, value: d.jamCheckout || '11:00', 'aria-label': 'Batas jam check-out' });
      var sumber = A.editorDaftar(d.sumber, 'sumber pemesanan', 'Misalnya Tiket.com', 'Langsung');
      var alamat = h('input', { maxlength: 100, value: kop.alamat || '', placeholder: 'Misalnya: Jln. Raya Kuta Beach, Lombok - Indonesia', 'aria-label': 'Alamat' });
      var kontak = h('input', { maxlength: 100, value: kop.kontak || '', placeholder: 'Misalnya: Email / WhatsApp homestay', 'aria-label': 'Kontak' });
      var kertas = A.pilihTombol('kertas-cetak', [['F4', 'F4 / Folio'], ['A4', 'A4'], ['A5', 'A5']], kop.kertas || 'F4');
      var kAlamat = h('small'), kKontak = h('small');
      var segarKop = function () { kAlamat.textContent = alamat.value || '(alamat belum diisi)'; kKontak.textContent = kontak.value || '(kontak belum diisi)'; kAlamat.classList.toggle('kosong', !alamat.value); kKontak.classList.toggle('kosong', !kontak.value); };
      alamat.addEventListener('input', segarKop); kontak.addEventListener('input', segarKop); segarKop();
      var contohKop = h('div.contoh-kop', { 'aria-label': 'Contoh kop' }, h('div.form-kop', h('img.form-logo', { src: 'img/logo-cetak.png', alt: '' }),
        h('div', h('b.form-nama', 'TRI PUTRI'), h('span.form-sub', 'Homestay'), kAlamat, kKontak)));

      return h('div.unit.atur-hs',
        h('section.kartu', h('h2', 'Kamar'),
          h('p.redup', 'Lokasi menentukan siapa yang mengelola kamar: lokasi toko oleh staff toko, lokasi gym oleh staff gym. Kamar yang masih punya tamu atau pesanan tidak bisa dihapus, dinonaktifkan, atau dipindah lokasinya. Foto kamar maksimal 5.'),
          ringkas,
          A.form([wadah, massal, h('button.tambah-jenis', { type: 'button', onclick: function () { buatBaris(); hitung(); baris[baris.length - 1].nama.focus(); } }, '+ Tambah satu kamar')], 'Simpan kamar', function () {
            return simpan({ kamar: baris.map(function (o) { return { id: o.k.id, nama: o.nama.value, tipe: o.tipe.value, harga: o.harga.nilai(), aktif: o.aktif.checked, lokasi: o.lokasi.value }; }) });
          })),
        h('section.kartu', h('h2', 'Motor dan layanan'),
          h('div.sub-atur', h('h3', 'Rental motor'),
            h('p.redup', 'Motor dipakai bersama tamu homestay lokasi toko maupun gym. Harga per hari bisa didiskon staff saat menyewakan (dengan alasan). Motor yang sedang disewa tidak bisa dihapus atau dinonaktifkan.'),
            A.form([wadahM, h('button.tambah-jenis', { type: 'button', onclick: function () { buatMotor(); barisM[barisM.length - 1].nama.focus(); } }, '+ Tambah motor')], 'Simpan daftar motor', function () {
              return simpan({ motor: barisM.map(function (o) { return { id: o.id, nama: o.nama.value, plat: o.plat.value, harga: o.harga.nilai(), aktif: o.aktif.checked }; }) });
            })),
          h('div.sub-atur', h('h3', 'Layanan tambahan'),
            h('p.redup', 'Misalnya laundry, antar jemput, sewa mobil. Harga bisa diubah staff saat mencatat; harga 0 berarti staff mengisinya sendiri.'),
            A.form([wadahL, h('button.tambah-jenis', { type: 'button', onclick: function () { buatLayanan(); barisL[barisL.length - 1].nama.focus(); } }, '+ Tambah layanan')], 'Simpan layanan', function () {
              return simpan({ layanan: barisL.map(function (o) { return { id: o.id, nama: o.nama.value, satuan: o.satuan.value, harga: o.harga.nilai() }; }) });
            }))),
        h('section.kartu', h('h2', 'Reservasi dan cetak'),
          (function () {
            var jt = h('input', { type: 'time', required: true, value: d.jamTutup || '00:00' });
            return h('div.sub-atur', h('h3', 'Jam closing'),
              A.form([A.kolom('Homestay tutup hari jam', jt, 'Lonceng mengingatkan admin 30 menit sebelumnya kalau masih ada tamu yang belum check-in atau belum check-out. 00:00 = tengah malam.')],
                'Simpan jam closing', function () { return simpan({ jamTutup: jt.value }); }));
          })(),
          h('div.sub-atur', h('h3', 'Jam check-out'),
            A.form([A.kolom('Batas jam check-out', jamCo, 'Dipakai di papan kamar (oranye lalu merah), pengingat di lonceng 30 menit sesudahnya, formulir tamu, dan kwitansi.')],
              'Simpan jam check-out', function () { return simpan({ jamCheckout: jamCo.value }); })),
          h('div.sub-atur', h('h3', 'Sumber pemesanan'),
            h('p.redup', 'Pilihan sumber saat mencatat reservasi. "Langsung" dipakai staff untuk tamu yang datang sendiri, jadi tidak bisa dihapus; sumber lain diisi admin.'),
            A.form([sumber.el], 'Simpan sumber', function () { return simpan({ sumber: sumber.nilai() }); })),
          h('div.sub-atur', h('h3', 'Kop formulir dan kwitansi'),
            h('p.redup', 'Tampil di bagian atas formulir tamu dan kwitansi yang dicetak atau dibagikan sebagai PDF.'),
            contohKop,
            A.form([A.kolom('Alamat', alamat), A.kolom('Kontak', kontak), A.kolom('Ukuran kertas awal saat mencetak', kertas, 'Tetap bisa diganti setiap kali mencetak.')], 'Simpan kop', function () {
              return simpan({ kop: { alamat: alamat.value, kontak: kontak.value, kertas: kertas.nilai() } });
            }))));
    });
  } };
})();
