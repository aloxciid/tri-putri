/* Rental motor: menu sendiri di kelompok Homestay, dipegang staff homestay sesuai lokasinya. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman, HS = ['superadmin', 'admin', 'staffhomestay'];
  var segarkan = function () { A.buka(A.kini); };
  var geser = function (t, n) { return new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
  var selisih = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); };
  var hariSewa = function (a, b) { return Math.max(1, selisih(a, b)); };
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var tgl = function (t) { return t ? Number(t.slice(8, 10)) + ' ' + BLN[Number(t.slice(5, 7)) - 1] : ''; };
  var BAYAR = [['tunai', 'Tunai'], ['tf', 'Transfer / QRIS']];

  function statusRental(v) {
    if (v.status === 'batal') return ['Batal', 'mati'];
    if (v.status === 'selesai') return ['Sudah kembali', 'baik'];
    if (v.telat) return ['Terlambat', 'awas'];
    if (v.jatuhTempo) return ['Kembali hari ini', 'awas'];
    return ['Disewa', ''];
  }

  // ---------- Sewa baru / ubah ----------
  function formSewa(d, opsi) {
    opsi = opsi || {};
    var v = opsi.ubah || {}, ubah = !!v.id;
    var tersedia = d.motor.filter(function (m) { return m.aktif && (!d.rental.some(function (r) { return r.status === 'sewa' && r.motor === m.id; }) || m.id === v.motor); });
    if (!tersedia.length) return A.dialog('Sewa baru', h('p', 'Semua motor sedang disewa atau tidak aktif.'));
    var motor = A.pilihan({ required: true }, [['', 'Pilih motor']].concat(tersedia.map(function (m) { return [m.id, m.nama + ' · ' + m.plat + ' · ' + A.rp(m.harga) + '/hari']; })), v.motor || opsi.motor || '');
    var jenis = A.pilihTombol('jenis-penyewa', [['tamu', 'Tamu homestay'], ['luar', 'Orang luar']], d.tamu.length ? 'tamu' : 'luar', function () { atur(); });
    var tamu = A.pilihan({}, [['', d.tamu.length ? 'Pilih tamu' : 'Tidak ada tamu yang sedang menginap']].concat(d.tamu.map(function (t) {
      return [t.grup, t.tamu + ' · kamar ' + t.kamar + (d.namaLokasi ? ' (' + (t.lokasi === 'gym' ? 'homestay gym' : 'homestay toko') + ')' : '')]; })), '');
    // Penyewa luar: dicatat di homestay lokasi mana (untuk staff yang memegang dua lokasi)
    var lokasiLuar = A.pilihTombol('lokasi-rental', [['toko', 'Homestay toko'], ['gym', 'Homestay gym']].filter(function (x) { return d.lokasi.indexOf(x[0]) !== -1; }), d.lokasi[0]);
    var kolomLokasiLuar = A.kolom('Dicatat di', lokasiLuar);
    var nama = h('input', { maxlength: 60, value: v.penyewa || '', autocomplete: 'off' }), hp = h('input', { type: 'tel', maxlength: 25, value: v.hp || '' });
    var asal = h('input', { maxlength: 40, value: v.asal || '' });
    var mulai = h('input', { type: 'date', required: true, value: v.mulai || d.hariIni }), sampai = h('input', { type: 'date', required: true, value: v.sampai || geser(d.hariIni, 1) });
    var harga = A.uang({ required: true }, v.harga || ''), kolomHarga = A.kolom('Harga per hari', harga, ' ');
    var alasan = h('input', { maxlength: 100, value: v.alasanHarga || '', placeholder: 'Misalnya: sewa seminggu, tamu langganan' }), kolomAlasan = A.kolom('Alasan diskon / harga khusus', alasan);
    var jaminan = h('input', { maxlength: 60, value: v.jaminan || '', placeholder: 'Misalnya: Paspor, KTP, deposit Rp500.000' });
    var catatan = h('input', { maxlength: 200, value: v.catatan || '' });
    var statusBayar = A.pilihTombol('status-bayar-rental', [['belum', 'Belum bayar'], ['lunas', 'Sudah lunas'], ['sebagian', 'Bayar sebagian']], 'belum', function () { atur(); });
    var cara = A.pilihTombol('cara-bayar-rental', BAYAR, 'tunai'), jumlahBayar = A.uang({});
    var kolomCara = A.kolom('Dibayar dengan', cara), kolomJumlah = A.kolom('Jumlah yang sudah dibayar', jumlahBayar);
    var bagianBayar = h('section.bayar-pesan', h('h3', 'Pembayaran'), A.kolom('Status pembayaran', statusBayar), kolomCara, kolomJumlah);
    // Tamu homestay biasanya bayar langsung; bisa juga ditagihkan ke kamar (dibayar bersama tagihan menginap)
    var tagihan = A.pilihTombol('tagihan-rental', [['langsung', 'Bayar langsung'], ['kamar', 'Tagihkan ke kamar']], 'langsung', function () { atur(); });
    var kolomTagihan = A.kolom('Cara bayar sewa', tagihan);
    var kolomTamu = A.kolom('Tamu', tamu), bagianLuar = h('div.kolom-stok', A.kolom('Nama penyewa', nama),
      h('div.dua', A.kolom('Nomor HP / WA', hp), A.kolom('Asal / negara', asal)), !ubah && d.lokasi.length > 1 && kolomLokasiLuar);
    var ringkas = h('div.kotak-hasil', { 'aria-live': 'polite' }), motorTadi = v.motor || '';
    var patokan = function () { var m = d.motor.filter(function (x) { return x.id === motor.value; })[0]; return m ? m.harga : 0; };
    function atur() {
      if (motor.value !== motorTadi) { motorTadi = motor.value; harga.value = patokan() ? A.rp(patokan()).replace('Rp', '') : ''; }
      var luar = ubah ? !v.ditagihkanKamar : jenis.nilai() === 'luar';
      var kamarTagih = !ubah && !luar && tagihan.nilai() === 'kamar'; // tamu homestay, ditagihkan ke kamar
      kolomTamu.hidden = luar || ubah; tamu.required = !kolomTamu.hidden; kolomTagihan.hidden = luar || ubah;
      bagianLuar.hidden = !luar || (ubah && !!v.tamuGrup); nama.required = !bagianLuar.hidden;
      bagianBayar.hidden = ubah || kamarTagih;
      var khusus = !!motor.value && harga.nilai() !== patokan();
      kolomAlasan.hidden = !khusus; alasan.required = khusus;
      kolomHarga.querySelector('small').textContent = motor.value ? 'Harga normal ' + A.rp(patokan()) + '/hari. Boleh didiskon, tulis alasannya.' : 'Pilih motor dulu.';
      var n = mulai.value && sampai.value && sampai.value > mulai.value ? hariSewa(mulai.value, sampai.value) : 0, total = n * harga.nilai(), sb = statusBayar.nilai();
      kolomCara.hidden = sb === 'belum'; kolomJumlah.hidden = sb !== 'sebagian'; jumlahBayar.required = !bagianBayar.hidden && sb === 'sebagian';
      var dibayar = sb === 'lunas' ? total : sb === 'sebagian' ? jumlahBayar.nilai() : 0;
      A.ganti(ringkas, n ? [h('div.baris-hasil', h('span', n + ' hari × ' + A.rp(harga.nilai())), h('b', A.rp(total))),
        h('div.baris-hasil', h('span', 'Ambil → rencana kembali'), h('b', tgl(mulai.value) + ' → ' + tgl(sampai.value))),
        !bagianBayar.hidden && sb !== 'belum' && h('div.baris-hasil', h('span', 'Sisa yang harus ditagih'), h('b' + (total - dibayar > 0 ? '.minus' : ''), total - dibayar > 0 ? A.rp(total - dibayar) : 'Lunas')),
        kamarTagih && h('p.redup', 'Ditagihkan ke kamar tamu; dibayar bersama tagihan menginap.'),
        !ubah && !luar && !kamarTagih && h('p.redup', 'Dibayar langsung, terpisah dari tagihan kamar. Uang tunai masuk laci saat diterima.')] : h('p.galat', 'Rencana kembali harus setelah tanggal ambil.'));
    }
    [motor, mulai, sampai, tamu].forEach(function (x) { x.addEventListener('change', atur); });
    [harga, jumlahBayar].forEach(function (x) { x.addEventListener('input', atur); });
    mulai.addEventListener('change', function () { if (sampai.value <= mulai.value) sampai.value = geser(mulai.value, 1); atur(); });
    atur();
    var dlg = A.dialog(ubah ? 'Ubah rental' : 'Sewa motor', A.form([
      A.kolom('Motor', motor), !ubah && A.kolom('Penyewa', jenis), kolomTamu, kolomTagihan, bagianLuar,
      h('div.dua', A.kolom('Tanggal ambil', mulai), A.kolom('Rencana kembali', sampai)), kolomHarga, kolomAlasan, ringkas,
      A.kolom('Jaminan (boleh kosong)', jaminan), bagianBayar, A.kolom('Catatan (boleh kosong)', catatan)
    ], ubah ? 'Simpan perubahan' : 'Simpan sewa', function () {
      var luar = ubah ? !v.ditagihkanKamar : jenis.nilai() === 'luar', n = hariSewa(mulai.value, sampai.value), sb = statusBayar.nilai();
      var langsung = !ubah && (luar || tagihan.nilai() === 'langsung');
      var bayar = langsung && sb !== 'belum' ? { jumlah: sb === 'lunas' ? n * harga.nilai() : jumlahBayar.nilai(), metode: cara.nilai() } : undefined;
      if (bayar && !bayar.jumlah) throw new Error('Isi jumlah yang sudah dibayar.');
      return A.api('rentalSimpan', { id: v.id, motor: motor.value, grup: !luar && !ubah ? tamu.value : undefined, tagihan: !luar && !ubah ? tagihan.nilai() : undefined,
        lokasi: luar && !ubah ? lokasiLuar.nilai() : undefined,
        penyewa: nama.value, hp: hp.value, asal: asal.value,
        mulai: mulai.value, sampai: sampai.value, harga: harga.nilai(), alasanHarga: kolomAlasan.hidden ? '' : alasan.value, jaminan: jaminan.value, catatan: catatan.value, bayar: bayar })
        .then(function () { dlg.close(); A.pesan(ubah ? 'Rental diubah.' : 'Motor disewa.'); segarkan(); });
    }));
    dlg.classList.add('lebar');
  }

  // ---------- Detail rental ----------
  function kwitansi(v) {
    var en = v.asal && !/indonesia|lokal|^wni$/i.test(v.asal), g = '------------------------';
    var L = en ? { j: 'RENTAL RECEIPT', p: 'Renter', m: 'Motorbike', d: 'day(s)', x: 'Other charges', t: 'Total', b: 'Paid', s: 'Balance due', l: 'PAID IN FULL', r: 'Return by', ty: 'Thank you and ride safe!' }
      : { j: 'KWITANSI RENTAL', p: 'Penyewa', m: 'Motor', d: 'hari', x: 'Biaya lain', t: 'Total', b: 'Dibayar', s: 'Sisa tagihan', l: 'LUNAS', r: 'Kembali paling lambat', ty: 'Terima kasih, hati-hati di jalan!' };
    var b = ['*Tri Putri Homestay*', L.j + ' · ' + A.tglPanjang(v.hariIni), g, L.p + ': ' + v.penyewa, L.m + ': ' + v.motorNama + ' (' + v.plat + ')',
      tgl(v.mulai) + ' – ' + tgl(v.kembali || v.sampai) + ', ' + v.hari + ' ' + L.d + ' × ' + A.rp(v.harga) + ' = ' + A.rp(v.hari * v.harga)];
    if (v.biayaLain) b.push(L.x + ': ' + v.ketBiayaLain + ' ' + A.rp(v.biayaLain));
    b.push(g, L.t + ': ' + A.rp(v.total));
    if (!v.ditagihkanKamar) b.push(L.b + ': ' + A.rp(v.dibayar), v.sisa > 0 ? '*' + L.s + ': ' + A.rp(v.sisa) + '*' : '*' + L.l + '*');
    if (v.status === 'sewa') b.push(L.r + ': ' + A.tglPanjang(v.sampai));
    b.push('', L.ty);
    return b.join('\n');
  }
  function pengingat(v) {
    var en = v.asal && !/indonesia|lokal|^wni$/i.test(v.asal);
    return en ? 'Hello ' + v.penyewa + ', a friendly reminder from Tri Putri Homestay: the ' + v.motorNama + ' (' + v.plat + ') is due back on ' + A.tglPanjang(v.sampai) +
      '. Please let us know if you would like to extend. Thank you!'
      : 'Halo ' + v.penyewa + ', pengingat dari Tri Putri Homestay: motor ' + v.motorNama + ' (' + v.plat + ') dijadwalkan kembali ' + A.tglPanjang(v.sampai) +
      '. Kabari kami kalau ingin memperpanjang. Terima kasih!';
  }

  function detail(id, d) {
    var isi = h('div', A.memuat(2)), dlg = A.dialog('Rental motor', isi), muatUlang = function () { dlg.close(); detail(id, d); segarkan(); };
    dlg.classList.add('lebar');
    A.api('rentalDetail', { id: id }).then(function (v) {
      var st = statusRental(v), sewa = v.status === 'sewa';
      A.ganti(isi,
        h('p.hasil-kas.' + (v.status === 'selesai' ? 'pas' : st[1] === 'awas' ? 'kurang' : 'lebih'), st[0] + (sewa ? ' · kembali ' + A.tglPanjang(v.sampai) : '')),
        h('div.baris-hasil', h('span', 'Motor'), h('b', v.motorNama + ' · ' + v.plat)),
        h('div.baris-hasil', h('span', 'Penyewa'), h('b', v.penyewa + (v.kamar ? ' (kamar ' + v.kamar + ')' : ''))),
        v.tamuGrup && h('p.redup', 'Tamu homestay, bayar langsung (terpisah dari tagihan kamar).'),
        v.hp && h('div.baris-hasil', h('span', 'HP'), A.tombolWa(v.hp, v.hp, function () { return ''; })),
        h('div.baris-hasil', h('span', 'Tanggal'), h('b', tgl(v.mulai) + ' – ' + tgl(v.kembali || v.sampai) + ' (' + v.hari + ' hari)')),
        h('div.baris-hasil', h('span', 'Harga per hari'), h('b', A.rp(v.harga) + (v.harga !== v.hargaNormal ? ' (normal ' + A.rp(v.hargaNormal) + ')' : ''))),
        v.alasanHarga && h('p.redup', 'Alasan harga: ' + v.alasanHarga),
        v.biayaLain > 0 && h('div.baris-hasil', h('span', 'Biaya lain: ' + v.ketBiayaLain), h('b', A.rp(v.biayaLain))),
        v.jaminan && h('div.baris-hasil', h('span', 'Jaminan'), h('b', v.jaminan + (v.status === 'selesai' ? ' (kembalikan ke penyewa)' : ''))),
        v.catatan && h('p.redup', 'Catatan: ' + v.catatan),
        v.grupMotor.length > 0 && h('div', h('h3', 'Motor sebelumnya / sesudahnya'), h('ul.riwayat', v.grupMotor.map(function (x) {
          return h('li', h('span', x.motorNama + ' · ' + x.plat + ' · ' + tgl(x.mulai) + ' – ' + tgl(x.sampai)), h('b', A.rp(x.total)));
        }))),
        h('div.kotak-hasil', h('div.baris-hasil', h('span', 'Total sewa motor ini'), h('b', A.rp(v.total))),
          v.jumlahMotor > 1 && !v.ditagihkanKamar && h('div.baris-hasil', h('span', 'Total semua motor'), h('b', A.rp(v.totalGrup))),
          v.ditagihkanKamar ? [h('p.redup', 'Ditagihkan ke kamar tamu dan dibayar bersama tagihan menginap.'),
              h('p.hasil-kas.' + (v.sisaKamar > 0 ? 'kurang' : 'pas'), v.sisaKamar > 0 ? 'TAGIHAN KAMAR SISA ' + A.rp(v.sisaKamar) : 'TAGIHAN KAMAR LUNAS'),
              A.detailTamu && h('button', { type: 'button', onclick: function () { A.detailTamu(v.grup); } }, 'Buka tagihan tamu')]
            : [h('div.baris-hasil', h('span', 'Sudah dibayar'), h('b', A.rp(v.dibayar))),
              h('p.hasil-kas.' + (v.sisa > 0 ? 'kurang' : 'pas'), v.sisa > 0 ? 'SISA ' + A.rp(v.sisa) : v.sisa < 0 ? 'LEBIH BAYAR ' + A.rp(-v.sisa) : 'LUNAS')]),
        !v.ditagihkanKamar && v.bayar.length > 0 && h('ul.daftar.catatan-daftar', v.bayar.map(function (b) {
          return h('li.catatan', h('div', h('b', b.metode === 'tf' ? 'Transfer / QRIS' : 'Tunai'), h('span.redup', tgl(b.tanggal) + ' · ' + b.olehNama + (b.catatan ? ' · ' + b.catatan : ''))),
            h('div.kanan', h('b.nominal.plus', A.rp(b.jumlah)), b.bolehHapus && h('button', { type: 'button', onclick: function () {
              A.yakin('Hapus pembayaran?', A.rp(b.jumlah) + ' · ' + tgl(b.tanggal), 'Hapus', true).then(function (ya) {
                if (ya) A.api('hsHapusItem', { jenis: 'bayar', id: b.id }).then(muatUlang, function (e) { A.pesan(e.message, true); });
              });
            } }, 'Hapus')));
        })),
        h('div.aksi.aksi-res',
          sewa && h('button.utama', { type: 'button', onclick: function () { formKembali(v, muatUlang); } }, 'Motor kembali'),
          sewa && h('button', { type: 'button', onclick: function () { formPerpanjang(v, muatUlang); } }, 'Perpanjang'),
          sewa && h('button', { type: 'button', onclick: function () { formGanti(v, d, function (idBaru) { dlg.close(); detail(idBaru, d); segarkan(); }); } }, 'Ganti motor'),
          !v.ditagihkanKamar && v.status !== 'batal' && v.sisa > 0 && h('button', { type: 'button', onclick: function () { formBayar(v, muatUlang); } }, 'Terima pembayaran'),
          v.ditagihkanKamar && A.detailTamu && h('button', { type: 'button', onclick: function () { dlg.close(); A.detailTamu(v.grup); } }, 'Buka tagihan tamu'),
          sewa && h('button', { type: 'button', onclick: function () { dlg.close(); formSewa(d, { ubah: v }); } }, 'Ubah'),
          sewa && h('button', { type: 'button', onclick: function () { formBatal(v, muatUlang); } }, 'Batal')),
        v.hp && A.tombolWa('Kirim kwitansi lewat WhatsApp', v.hp, function () { return kwitansi(v); }),
        v.hp && sewa && A.tombolWa('Ingatkan jadwal kembali', v.hp, function () { return pengingat(v); }),
        h('details', h('summary', 'Riwayat perubahan'), h('ul.riwayat', v.riwayat.map(function (x) { return h('li', h('span', A.waktu(x.w) + ' · ' + x.a), h('span.redup', x.o)); }))));
    }, function (e) { A.ganti(isi, h('p.galat', e.message)); });
  }

  function formKembali(v, selesai) {
    var kembali = h('input', { type: 'date', required: true, value: v.hariIni, min: v.mulai, max: v.hariIni });
    var lain = A.uang({}), ket = h('input', { maxlength: 100, placeholder: 'Misalnya: denda telat, spion pecah, bensin' }), ringkas = h('div.kotak-hasil');
    var hitung = function () {
      var n = hariSewa(v.mulai, kembali.value), total = n * v.harga + lain.nilai();
      ket.required = lain.nilai() > 0;
      A.ganti(ringkas, h('div.baris-hasil', h('span', n + ' hari × ' + A.rp(v.harga)), h('b', A.rp(n * v.harga))),
        lain.nilai() > 0 && h('div.baris-hasil', h('span', 'Biaya lain'), h('b', A.rp(lain.nilai()))),
        h('div.baris-hasil', h('span', 'Total'), h('b', A.rp(total))),
        kembali.value > v.sampai && h('p.galat', 'Terlambat ' + selisih(v.sampai, kembali.value) + ' hari dari rencana; harinya otomatis ditambahkan.'),
        !v.ditagihkanKamar && h('div.baris-hasil', h('span', 'Sisa yang harus dibayar'), h('b', A.rp(total - v.dibayar))));
    };
    kembali.addEventListener('change', hitung); lain.addEventListener('input', hitung); hitung();
    var dlg = A.dialog('Motor kembali', A.form([h('p', v.motorNama + ' · ' + v.plat + ' · ' + v.penyewa), A.kolom('Tanggal kembali', kembali), ringkas,
      A.kolom('Biaya lain (boleh kosong)', lain), A.kolom('Keterangan biaya lain', ket), v.jaminan && h('p.redup', 'Jangan lupa kembalikan jaminan: ' + v.jaminan + '.')], 'Simpan', function () {
      return A.api('rentalKembali', { id: v.id, kembali: kembali.value, biayaLain: lain.nilai(), ketBiayaLain: ket.value }).then(function (r) {
        dlg.close(); A.pesan(r.ditagihkanKamar || r.sisa <= 0 ? 'Motor sudah kembali.' : 'Motor sudah kembali. Sisa ' + A.rp(r.sisa) + ' belum dibayar.'); selesai();
      });
    }));
  }
  function formGanti(v, d, selesai) {
    var disewa = function (m) { return d.rental.some(function (r) { return r.status === 'sewa' && r.motor === m.id; }); };
    var pilihan = d.motor.filter(function (m) { return m.aktif && m.id !== v.motor && !disewa(m); });
    if (!pilihan.length) return A.dialog('Ganti motor', h('p', 'Tidak ada motor lain yang tersedia saat ini.'));
    var mulai = h('input', { type: 'date', required: true, value: v.hariIni < v.sampai ? (v.hariIni > v.mulai ? v.hariIni : v.mulai) : v.mulai, min: v.mulai, max: geser(v.sampai, -1) });
    var alasan = h('input', { required: true, maxlength: 100, placeholder: 'Misalnya: tidak nyaman, rem kurang pakem' }), hargaBaru = h('input', { type: 'checkbox' });
    var info = h('p.redup');
    var hitung = function () {
      info.textContent = mulai.value === v.mulai ? 'Ganti di hari pertama: motornya saja yang diganti.' :
        'Motor lama dihitung ' + hariSewa(v.mulai, mulai.value) + ' hari (sampai ' + tgl(mulai.value) + '), motor baru mulai ' + tgl(mulai.value) + ' sampai ' + tgl(v.sampai) + '.';
    };
    mulai.addEventListener('change', hitung); hitung();
    var dlg = A.dialog('Ganti motor: ' + v.penyewa, h('div', h('p', 'Sekarang: ' + v.motorNama + ' · ' + v.plat + ', ' + A.rp(v.harga) + '/hari.'),
      A.kolom('Tanggal ganti', mulai), info, A.kolom('Alasan ganti', alasan),
      h('label.centang', hargaBaru, 'Pakai harga motor baru (biasanya tidak, kalau gantinya karena motor bermasalah)'),
      h('h3', 'Pilih motor pengganti'), h('div.pilih-kamar', pilihan.map(function (m) {
        return h('button', { type: 'button', onclick: function () {
          if (!alasan.value.trim()) { alasan.focus(); A.pesan('Tulis alasan ganti dulu.', true); return; }
          A.api('rentalGanti', { id: v.id, motor: m.id, mulai: mulai.value, alasan: alasan.value, hargaBaru: hargaBaru.checked }).then(function (x) {
            dlg.close(); A.pesan('Diganti ke ' + x.motor + ' mulai ' + tgl(x.mulai) + '.'); selesai(x.id);
          }, function (e) { A.pesan(e.message, true); });
        } }, h('b', m.nama), h('span', m.plat + ' · ' + A.rp(m.harga) + '/hari'));
      }))));
  }

  function formPerpanjang(v, selesai) {
    var sampai = h('input', { type: 'date', required: true, value: geser(v.sampai, 1), min: geser(v.sampai, 1) }), info = h('p.redup');
    var hitung = function () { var n = hariSewa(v.mulai, sampai.value); info.textContent = 'Jadi ' + n + ' hari, total ' + A.rp(n * v.harga + v.biayaLain) + '.'; };
    sampai.addEventListener('change', hitung); hitung();
    var dlg = A.dialog('Perpanjang rental', A.form([h('p', 'Rencana kembali sekarang: ' + A.tglPanjang(v.sampai) + '.'), A.kolom('Rencana kembali baru', sampai), info], 'Perpanjang', function () {
      return A.api('rentalPerpanjang', { id: v.id, sampai: sampai.value }).then(function () { dlg.close(); A.pesan('Rental diperpanjang.'); selesai(); });
    }));
  }
  function formBayar(v, selesai) {
    var jumlah = A.uang({ required: true }, v.sisa > 0 ? v.sisa : ''), metode = A.pilihTombol('bayar-rental', BAYAR, 'tunai'), catatan = h('input', { maxlength: 120 });
    var tgl = A.isianTanggal(v.lokasi === 'gym' ? 'gym' : 'toko'); // catat susulan
    var dlg = A.dialog('Terima pembayaran rental', A.form([h('p', 'Sisa ' + A.rp(v.sisa) + '.'), A.kolom('Jumlah diterima', jumlah), A.kolom('Dibayar dengan', metode),
      A.kolom('Catatan (boleh kosong)', catatan), tgl], 'Simpan', function () {
      if (jumlah.nilai() > v.sisa) throw new Error('Jumlah melebihi sisa ' + A.rp(v.sisa) + '.');
      var tanggal = tgl.nilai();
      return A.api('rentalBayar', { id: v.id, jumlah: jumlah.nilai(), metode: metode.nilai(), catatan: catatan.value, tanggal: tanggal })
        .then(function () { dlg.close(); A.pesan(tanggal ? 'Pembayaran dicatat susulan untuk ' + A.tglPanjang(tanggal) + '.' : 'Pembayaran dicatat.'); selesai(); });
    }));
  }
  function formBatal(v, selesai) {
    var alasan = h('input', { required: true, maxlength: 100 });
    var dlg = A.dialog('Batalkan rental?', A.form([h('p', v.motorNama + ' · ' + v.penyewa + '. Motor kembali tersedia.'), A.kolom('Alasan', alasan)], 'Batalkan rental', function () {
      return A.api('rentalBatal', { id: v.id, alasan: alasan.value }).then(function () { dlg.close(); A.pesan('Rental dibatalkan.'); selesai(); });
    }, 'bahaya'));
  }

  // ---------- Halaman Rental Motor ----------
  P.rental = { nama: 'Rental Motor', label: 'Rental motor', ikon: null, grup: 'Homestay', urut: 32.5, role: HS, isi: function () {
    if (A.punya(['staffhomestay']) && !A.adminKah() && !(A.user.lokasi || []).length) {
      return h('div.sempit', h('p.sapaan', 'Lokasi belum diatur'), h('p', 'Akun Anda belum ditentukan memegang lokasi toko atau lokasi gym. Minta superadmin mengaturnya di Kelola Akun.'));
    }
    return A.api('rentalPapan').then(function (d) {
      if (!d.motor.length) return h('div.sempit', h('p.sapaan', 'Belum ada motor'), h('p', A.adminKah() ? 'Tambahkan motor di Pengaturan Homestay, bagian Rental motor.' : 'Minta admin menambahkan motor di Pengaturan Homestay.'),
        A.adminKah() && h('button.utama', { type: 'button', onclick: function () { A.buka('hsAtur'); } }, 'Buka Pengaturan Homestay'));
      var aktif = d.rental.filter(function (v) { return v.status === 'sewa'; });
      var sewaMotor = function (m) { return aktif.filter(function (v) { return v.motor === m.id; })[0]; };
      var telat = aktif.filter(function (v) { return v.telat || v.jatuhTempo; }).length;
      var tersedia = d.motor.filter(function (m) { return m.aktif && !sewaMotor(m); }).length;
      var angka = function (n, label, kelas) { return h('div.angka-tamu' + (kelas && n ? '.' + kelas : ''), h('b', String(n)), h('span', label)); };
      var tab = A.pilihTombol('rental-tab', [['sewa', 'Sedang disewa (' + aktif.length + ')'], ['selesai', 'Selesai (' + (d.rental.length - aktif.length) + ')']], aktif.length ? 'sewa' : 'selesai', function () { daftar.segarkan(); });
      tab.classList.add('pil');
      var daftar = A.daftarCari({ data: d.rental, per: 15, alat: tab, placeholder: 'Cari penyewa, motor, atau plat', kosong: 'Tidak ada rental di sini.', cariMin: 1,
        saring: function (v) { return (v.status === 'sewa') === (tab.nilai() === 'sewa'); },
        cari: function (v) { return v.penyewa + ' ' + v.motorNama + ' ' + v.plat + ' ' + (v.hp || ''); }, baris: function (v) {
          var st = statusRental(v);
          return h('li.klik.tamu-baris', { tabindex: 0, role: 'button', onclick: function () { detail(v.id, d); }, onkeydown: function (e) { if (e.key === 'Enter') detail(v.id, d); } },
            h('span.avatar.hs', { 'aria-hidden': 'true' }, A.ikon('motor')),
            h('div.tamu-info', h('b', v.penyewa, h('span.asal-tamu', v.motorNama + ' · ' + v.plat)),
              h('span.redup', tgl(v.mulai) + ' – ' + tgl(v.kembali || v.sampai) + ' · ' + v.hari + ' hari · ' + A.rp(v.total)), v.hp && h('span.redup', v.hp),
              (v.tamuGrup || v.ditagihkanKamar) && h('span.redup', v.ditagihkanKamar ? 'Tamu homestay · ditagihkan ke kamar' : 'Tamu homestay · bayar langsung')),
            h('div.kanan', h('span.tanda.' + st[1], st[0]), v.status === 'batal' ? null
              // Tamu homestay: dibayar lewat tagihan kamar, jadi yang ditampilkan status tagihan kamarnya
              : v.ditagihkanKamar ? (v.sisaKamar > 0 ? h('span.tanda.awas', 'Tagihan kamar sisa ' + A.rp(v.sisaKamar)) : h('span.tanda.baik', 'Tagihan kamar lunas'))
              : v.sisa > 0 ? h('span.tanda.awas', 'Sisa ' + A.rp(v.sisa)) : h('span.tanda.baik', 'Lunas')));
        } });
      var STATUS = function (m, v) { return !m.aktif ? 'Tidak aktif' : !v ? 'Tersedia' : v.telat ? 'Terlambat' : v.jatuhTempo ? 'Kembali hari ini' : 'Disewa'; };
      return h('div.halaman-rental',
        h('div.tamu-atas',
          h('div.tamu-ringkas.tiga', angka(tersedia, 'tersedia'), angka(aktif.length, 'sedang disewa'), angka(telat, 'kembali hari ini / terlambat', 'awas')),
          h('button.utama', { type: 'button', onclick: function () { formSewa(d); } }, '+ Sewa motor')),
        h('div.papan.papan-motor.papan-kamar', d.motor.map(function (m) {
          var v = sewaMotor(m), kelas = !m.aktif ? 'mati' : !v ? 'kosong' : v.telat || v.jatuhTempo ? 'keluar' : 'isi';
          return h('button.kamar.' + kelas + (v && v.telat ? '.telat' : ''), { type: 'button', onclick: function () { if (v) detail(v.id, d); else if (m.aktif) formSewa(d, { motor: m.id }); } },
            h('span.kamar-atas', h('span.kamar-no', m.nama), h('span.kamar-status', STATUS(m, v))),
            h('span.plat', m.plat),
            v && h('b.kamar-tamu', v.penyewa),
            h('span.kamar-ket', v ? (v.telat ? 'Harusnya kembali ' + tgl(v.sampai) : v.jatuhTempo ? 'Kembali hari ini' : 's.d. ' + tgl(v.sampai)) : m.aktif ? A.rp(m.harga) + ' / hari' : ''),
            v && v.sisa > 0 && h('span.kamar-sisa', 'Sisa ' + A.rp(v.sisa)));
        })),
        h('h2.subjudul', 'Rental 30 hari terakhir'), daftar);
    });
  } };

  A.formSewaMotor = formSewa;
})();
