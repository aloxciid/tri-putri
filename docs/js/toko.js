/* TOKO TRI PUTRI: catatan harian, tutup kasir, bon, riwayat, dan pengaturan. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman, TOKO = ['superadmin', 'admin', 'stafftoko'], ADMIN = ['superadmin', 'admin'];

  // Tombol catatan. tanda: + menambah uang kasir, − mengurangi, ± tergantung cara bayar.
  var JENIS = [
    ['transfer', 'Transfer', '+'], ['tarik', 'Tarik tunai', '−'], ['supplier', 'Bayar supplier', '±'], ['galon', 'Galon / gas', '+'],
    ['bon', 'Bon pelanggan', '−'], ['bayarbon', 'Bayar bon', '±'], ['rumah', 'Rumah', '−'], ['breakfast', 'Breakfast', '−'], ['stokgym', 'Minuman untuk gym', '−'], ['untukgym', 'Barang pakai gym', '−'],
    ['nontunai', 'Penjualan TF / QRIS', '−'], ['ambilbos', 'Ambil dari bos', '+'], ['agen', 'Isi saldo agen', '±'],
    ['masuk', 'Pemasukan lain', '+'], ['keluar', 'Pengeluaran lain', '−']
  ];
  // Tombol dikelompokkan supaya mudah dicari
  var KELOMPOK_CATAT = [
    ['Layanan pelanggan', ['transfer', 'tarik', 'nontunai', 'agen']],
    ['Bon pelanggan', ['bon', 'bayarbon']],
    ['Barang toko dipakai', ['rumah', 'breakfast', 'stokgym', 'untukgym']],
    ['Uang masuk & keluar', ['supplier', 'galon', 'ambilbos', 'masuk', 'keluar']]
  ];
  var NAMA = {};
  JENIS.forEach(function (j) { NAMA[j[0]] = j[1]; });
  var BANTU = {
    transfer: 'Pelanggan menyerahkan uang tunai, toko mentransfer.',
    tarik: 'Pelanggan mentransfer ke toko, toko menyerahkan uang tunai.',
    bon: 'Barang sudah di-scan di iPos tapi belum dibayar (kredit).',
    rumah: 'Barang toko yang diambil untuk rumah bos (sudah di-scan di iPos).',
    breakfast: 'Barang toko untuk breakfast homestay (sudah di-scan di iPos).',
    untukgym: 'Barang toko yang habis dipakai gym, misalnya tisu, sabun, atau galon (sudah di-scan di iPos). Langsung jadi biaya gym.',
    stokgym: 'Minuman toko untuk dijual lagi di gym (sudah di-scan di iPos). Stok gym bertambah otomatis; biayanya dihitung saat minuman terjual di gym.',
    nontunai: 'Penjualan di iPos yang dibayar lewat transfer atau QRIS.',
    ambilbos: 'Uang tunai dari bos, misalnya untuk membayar supplier.',
    agen: 'Isi saldo agen CIMB Niaga.',
    galon: 'Hanya harga galon atau tabungnya. Isi ulangnya tetap lewat iPos.'
  };
  var kelasNominal = function (e) { return e > 0 ? 'plus' : e < 0 ? 'minus' : 'nol'; };
  var segarkan = function () { A.buka(A.kini); };

  // ---------- Formulir catatan ----------
  function formulir(jenis, data, t) {
    t = t || {};
    var isian = [], f = {};
    var uang = function (k, label, bantuan) { f[k] = A.uang({ required: true }, t[k]); isian.push(A.kolom(label, f[k], bantuan)); };
    var teks = function (k, label, wajib, daftar, bantuan) {
      var id = daftar ? 'daftar-' + k : null;
      f[k] = h('input', { maxlength: 80, required: wajib, value: t[k] || '', list: id, autocomplete: 'off' });
      isian.push(A.kolom(label + (wajib ? '' : ' (boleh kosong)'), f[k], bantuan));
      if (daftar) isian.push(h('datalist', { id: id }, daftar.map(function (x) { return h('option', { value: x }); })));
    };
    var pilih = function (k, label, daftar, bawaan, ubah) { f[k] = A.pilihTombol(k, daftar, t[k] || bawaan, ubah); isian.push(A.kolom(label, f[k])); };
    if (BANTU[jenis]) isian.push(h('p.redup', BANTU[jenis]));

    if (jenis === 'transfer' || jenis === 'tarik') {
      uang('nominal', 'Nominal ' + (jenis === 'transfer' ? 'transfer' : 'tarik tunai'));
      f.bank = A.pilihan({ required: true }, [['', 'Pilih bank']].concat(data.bank.map(function (b) { return [b, b]; })), t.bank || '');
      isian.push(A.kolom('Bank', f.bank));
      f.admin = A.uang({}, t.admin);
      var kolomAdmin = A.kolom('Biaya admin', f.admin);
      f.gratisCek = h('input', { type: 'checkbox' });
      f.gratis = h('input', { maxlength: 40, value: t.gratis || '', placeholder: 'Nama staff atau yang menggratiskan' });
      var kolomGratis = A.kolom('Digratiskan oleh', f.gratis);
      var aturGratis = function () { kolomAdmin.hidden = f.gratisCek.checked; kolomGratis.hidden = !f.gratisCek.checked; f.gratis.required = f.gratisCek.checked; };
      f.gratisCek.checked = !!t.gratis;
      f.gratisCek.addEventListener('change', aturGratis);
      isian.push(kolomAdmin, h('label.centang', f.gratisCek, 'Gratis biaya admin'), kolomGratis);
      aturGratis();
      teks('nama', 'Nama pelanggan', false);
    } else if (jenis === 'supplier') {
      teks('nama', 'Nama supplier / PT / CV', true, data.supplier);
      uang('nominal', 'Jumlah dibayar');
      var bukti;
      pilih('metode', 'Dibayar dengan', [['tunai', 'Uang kasir'], ['tf', 'Transfer']], 'tunai', function (v) { bukti.hidden = v !== 'tf'; });
      pilih('cara', 'Jenis pembayaran', [['langsung', 'Bayar langsung'], ['tagihan', 'Nota tagihan']], 'langsung');
      f.nota = A.isianFoto('Foto nota', 'nota', t.foto1);
      f.bukti = bukti = A.isianFoto('Foto bukti transfer', 'nota', t.foto2);
      bukti.hidden = (t.metode || 'tunai') !== 'tf';
      isian.push(f.nota, bukti);
    } else if (jenis === 'bon') {
      // Bon baru: total dari iPos (siapa berutang dicatat di iPos), tamu homestay (ditagihkan ke kamar), atau atas nama (bon lama)
      var tamu = data.tamuHomestay || [];
      var mode = t.id ? (t.cara === 'ipos' ? 'ipos' : 'biasa') : t.nama ? 'biasa' : 'ipos';
      f.siapa = A.pilihTombol('bon-siapa', [['ipos', 'Total dari iPos'], ['tamu', 'Tamu homestay'], ['biasa', 'Atas nama']], mode, aturBon);
      if (!t.id) isian.push(A.kolom('Bon untuk', f.siapa));
      var infoIpos = h('p.redup.info-ipos', 'Isi total penjualan kredit (merah) di iPos yang belum dicatat. Nama pelanggannya cukup di iPos. Jangan termasuk belanja tamu homestay yang ditagihkan ke kamar.');
      isian.push(infoIpos);
      teks('nama', 'Nama pelanggan', true, data.pelanggan.map(function (p) { return p.nama; }));
      var kolomNama = isian[isian.length - 2];
      f.grup = A.pilihan({}, [['', tamu.length ? 'Pilih tamu' : 'Tidak ada tamu yang sedang menginap']].concat(tamu.map(function (x) { return [x.grup, x.tamu + ' · kamar ' + x.kamar]; })), '');
      var kolomTamu = A.kolom('Tamu (belanjanya ditagihkan ke kamar)', f.grup, 'Dilunasi nanti bersama tagihan menginap, dari detail tamu homestay.');
      isian.push(kolomTamu);
      uang('nominal', 'Jumlah bon');
      function aturBon(v) {
        infoIpos.hidden = v !== 'ipos'; kolomNama.hidden = v !== 'biasa'; kolomTamu.hidden = v !== 'tamu';
        f.nama.required = v === 'biasa'; f.grup.required = v === 'tamu';
      }
      aturBon(mode);
    } else if (jenis === 'bayarbon') {
      // Pelunasan: total dari iPos, atau atas nama untuk bon yang tercatat bernama di aplikasi (bon lama)
      var punya = data.pelanggan.filter(function (p) { return p.saldo > 0 || p.nama === t.nama; });
      var modeB = t.id ? (t.cara === 'ipos' ? 'ipos' : 'nama') : t.nama ? 'nama' : 'ipos';
      f.siapa = A.pilihTombol('bayar-siapa', [['ipos', 'Total dari iPos']].concat(punya.length ? [['nama', 'Atas nama']] : []), modeB, aturBayar);
      if (!t.id && punya.length) isian.push(A.kolom('Pelunasan', f.siapa));
      var infoBayar = h('p.redup.info-ipos', 'Isi total pelunasan bon (piutang) yang diterima hari ini menurut iPos, dipisah tunai dan transfer.');
      isian.push(infoBayar);
      f.nama = A.pilihan({}, [['', 'Pilih pelanggan']].concat(punya.map(function (p) { return [p.nama, p.nama + ' (sisa ' + A.rp(p.saldo) + ')']; })), t.nama || '');
      var kolomPel = A.kolom('Pelanggan', f.nama);
      isian.push(kolomPel);
      uang('nominal', 'Jumlah dibayar');
      pilih('metode', 'Dibayar dengan', [['tunai', 'Tunai'], ['tf', 'Transfer']], 'tunai');
      function aturBayar(v) { infoBayar.hidden = v !== 'ipos'; kolomPel.hidden = v !== 'nama'; f.nama.required = v === 'nama'; }
      aturBayar(modeB);
    } else if (jenis === 'rumah' || jenis === 'breakfast' || jenis === 'untukgym') {
      teks('nama', 'Nama barang', true);
      f.jumlah = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: t.jumlah || '' });
      isian.push(A.kolom('Jumlah barang (boleh kosong)', f.jumlah));
      uang('nominal', 'Harga total');
    } else if (jenis === 'stokgym') {
      var mg = data.barangGym || [];
      if (!mg.length) return A.dialog(NAMA[jenis], h('p', 'Belum ada minuman gym yang memakai stok. Minta admin mengaturnya di Pengaturan Gym.'));
      f.item = A.pilihan({ required: true }, [['', 'Pilih minuman']].concat(mg.map(function (g) { return [g.id, g.nama + ' · stok gym ' + g.stok + (g.satuan ? ' ' + g.satuan : '')]; })), t.item || '');
      f.jumlah = h('input', { type: 'number', min: 1, max: 500, inputmode: 'numeric', required: true, value: t.jumlah || '' });
      var ubahManual = !!t.id;
      var isiTotal = function () {
        var g = mg.filter(function (x) { return x.id === f.item.value; })[0];
        if (!ubahManual && g && g.modal) { f.nominal.value = String(g.modal * (Number(f.jumlah.value) || 0)); f.nominal.dispatchEvent(new Event('input')); }
      };
      f.item.addEventListener('change', isiTotal); f.jumlah.addEventListener('input', isiTotal);
      isian.push(A.kolom('Minuman', f.item), A.kolom('Jumlah (dalam satuan)', f.jumlah, 'Satuan seperti di Pengaturan Gym, misalnya botol atau sachet. 1 box isi 12 = 12.'));
      uang('nominal', 'Total harga scan iPos');
      f.nominal.addEventListener('input', function (e) { if (e.isTrusted) ubahManual = true; });
      isian[isian.length - 1].append(h('small', 'Terisi otomatis dari harga modal di Pengaturan Gym. Samakan dengan total di iPos.'));
    } else if (jenis === 'galon') {
      var total = h('p.total');
      f.item = A.pilihan({ required: true }, [['', 'Pilih galon / tabung']].concat(data.galon.map(function (g) {
        return [g.id, g.nama + ' · ' + A.rp(g.harga) + ' · stok ' + g.stok];
      })), t.item || '');
      f.jumlah = h('input', { type: 'number', min: 1, max: 100, inputmode: 'numeric', required: true, value: t.jumlah || 1 });
      var hitung = function () {
        var g = data.galon.filter(function (x) { return x.id === f.item.value; })[0];
        total.textContent = g ? 'Total ' + A.rp(g.harga * (Number(f.jumlah.value) || 0)) : '';
      };
      f.item.addEventListener('change', hitung); f.jumlah.addEventListener('input', hitung);
      isian.push(A.kolom('Galon / tabung', f.item), A.kolom('Jumlah', f.jumlah), total);
      hitung();
    } else if (jenis === 'nontunai') {
      f.nama = A.pilihan({ required: true }, [['', 'Pilih']].concat(data.nontunai.map(function (x) { return [x, x]; })), t.nama || '');
      isian.push(A.kolom('Penjualan', f.nama));
      uang('nominal', 'Nominal');
    } else if (jenis === 'agen') {
      uang('nominal', 'Nominal');
      pilih('metode', 'Sumber uang', [['tf', 'Transfer / m-banking'], ['tunai', 'Uang kasir']], 'tf');
    } else if (jenis === 'masuk' || jenis === 'keluar') {
      teks('nama', 'Keterangan', true);
      uang('nominal', 'Nominal');
      if (jenis === 'masuk') pilih('metode', 'Diterima sebagai', [['tunai', 'Tunai'], ['tf', 'Transfer']], 'tunai');
    } else {
      uang('nominal', 'Nominal');
      teks('nama', 'Keterangan', false);
    }
    f.catatan = h('input', { maxlength: 200, value: t.catatan || '' });
    isian.push(A.kolom('Catatan (boleh kosong)', f.catatan));
    // Catat susulan: transfer atau catatan lain yang lupa dicatat kemarin (hari yang belum tutup kasir)
    var tgl = A.isianTanggal('toko', t.tanggal);
    isian.unshift(tgl);

    var d = A.dialog((t.id ? 'Ubah: ' : '') + NAMA[jenis], A.form(isian, 'Simpan', function () {
      var kirim = { id: t.id, jenis: jenis, catatan: f.catatan.value, tanggal: tgl.nilai() };
      Object.keys(f).forEach(function (k) {
        if (['catatan', 'nota', 'bukti', 'gratisCek', 'siapa'].indexOf(k) !== -1) return;
        var el = f[k];
        kirim[k] = el.nilai ? el.nilai() : el.value;
      });
      if (f.gratisCek) { if (f.gratisCek.checked) kirim.admin = 0; else kirim.gratis = ''; }
      if (f.siapa) {
        var sp = f.siapa.nilai();
        kirim.ipos = sp === 'ipos';
        if (sp === 'ipos') { kirim.nama = ''; kirim.grup = ''; }
        else if (sp === 'tamu') { kirim.nama = ''; if (!kirim.grup) throw new Error('Pilih tamu homestay.'); }
        else kirim.grup = '';
      }
      if (f.nota) {
        if (!f.nota.ada()) throw new Error('Foto nota wajib dilampirkan.');
        if (kirim.metode === 'tf' && !f.bukti.ada()) throw new Error('Foto bukti transfer wajib dilampirkan.');
        return Promise.all([f.nota.ambil(), kirim.metode === 'tf' ? f.bukti.ambil() : '']).then(function (x) {
          kirim.foto = { nota: x[0], bukti: x[1] };
          return A.api('tokoSimpan', kirim);
        }).then(selesai);
      }
      return A.api('tokoSimpan', kirim).then(selesai);
    }));
    function selesai() { d.close(); A.pesan(tgl.nilai() ? 'Tersimpan sebagai catatan susulan ' + A.tglPanjang(tgl.nilai()) + '.' : 'Tersimpan.'); segarkan(); }
    return d;
  }

  function hapus(t) {
    A.yakin('Hapus catatan?', NAMA[t.jenis] + ' ' + A.rp(t.nominal) + (t.nama ? ', ' + t.nama : '') + ' akan dihapus.', 'Hapus', true).then(function (ya) {
      if (ya) A.api('tokoHapus', { id: t.id }).then(function () { A.pesan('Dihapus.'); segarkan(); }, function (e) { A.pesan(e.message, true); });
    });
  }

  var teksCatatan = function (t) { return [t.jenisNama, t.nama, t.bank, t.nominal, A.rp(t.nominal), t.catatan, t.olehNama, t.tanggal].join(' '); };
  function barisCatatan(t, data) {
    var rinci = [t.bank, t.nama && t.jenis !== 'galon' ? t.nama : '', t.jenis === 'galon' ? t.jumlah + ' × ' + t.nama : '',
      t.gratis ? 'admin gratis (' + t.gratis + ')' : t.admin ? 'admin ' + A.rp(t.admin) : '',
      t.metode === 'tf' && t.efek === 0 ? 'lewat transfer' : '', t.cara === 'tagihan' ? 'nota tagihan' : ''].filter(Boolean).join(' · ');
    return h('li.catatan',
      h('div', h('b', t.jenisNama), rinci && h('span', rinci), t.catatan && h('span.redup', t.catatan),
        h('span.redup', (A.jam(t.dibuat) ? A.jam(t.dibuat) + ' · ' : '') + t.olehNama), A.tandaSusulan(t),
        (t.foto1 || t.foto2) && h('span.foto-tautan',
          t.foto1 && h('button.polos', { type: 'button', onclick: function () { A.lihatFoto(t.foto1, 'Nota ' + t.nama); } }, 'Lihat nota'),
          t.foto2 && h('button.polos', { type: 'button', onclick: function () { A.lihatFoto(t.foto2, 'Bukti transfer ' + t.nama); } }, 'Bukti TF'))),
      h('div.kanan', h('b.nominal.' + kelasNominal(t.efek), (t.efek > 0 ? '+' : t.efek < 0 ? '−' : '') + A.rp(t.efek ? Math.abs(t.efek) : t.nominal)),
        t.efek === 0 && h('span.redup', 'tidak memengaruhi kasir'),
        data && t.bolehUbah && h('div.aksi',
          h('button', { type: 'button', onclick: function () { formulir(t.jenis, data, t); } }, 'Ubah'),
          h('button', { type: 'button', onclick: function () { hapus(t); } }, 'Hapus'))));
  }

  // ---------- Pengeluaran kas (dipakai juga di gym dan homestay) ----------
  var KAS_KATEGORI = ['Kebersihan', 'Es batu / galon', 'Perlengkapan', 'Perbaikan kecil', 'Bensin / transport', 'Lainnya'];
  A.formKas = function (opsi) {
    opsi = opsi || {};
    var admin = ['superadmin', 'admin'].indexOf(A.user.role) !== -1;
    var laci = A.user.laci || A.user.lokasi || [];
    // Laci yang dipegang dihitung server (admin yang dibatasi hanya laci usahanya)
    var lokasi = A.pilihTombol('kas-lokasi', [['toko', 'Lokasi toko'], ['gym', 'Lokasi gym']].filter(function (x) { return laci.indexOf(x[0]) !== -1; }),
      laci.indexOf(opsi.lokasi) !== -1 ? opsi.lokasi : laci[0], function (v) { aturUnit(v); });
    var unit = A.pilihTombol('kas-unit', [['gym', 'Gym'], ['homestay', 'Homestay']], opsi.unit || 'homestay');
    var kolomUnit = A.kolom('Untuk', unit);
    // Stok minuman: hanya dari layar gym (daftar minumannya ikut dikirim)
    var mg = opsi.barangGym || [], STOK = 'Stok minuman';
    var kategori = A.pilihan({ required: true }, [['', 'Pilih jenis']].concat(KAS_KATEGORI.concat(mg.length ? [STOK] : []).map(function (k) { return [k, k]; })), '');
    var item = A.pilihan({}, [['', 'Pilih minuman']].concat(mg.map(function (g) { return [g.id, g.nama + ' · stok ' + g.stok + (g.satuan ? ' ' + g.satuan : '')]; })), '');
    var qty = h('input', { type: 'number', min: 1, max: 500, inputmode: 'numeric' });
    var kolomStok = h('div.kolom-stok', A.kolom('Minuman', item), A.kolom('Jumlah (dalam satuan)', qty, '1 box isi 12 = 12.'),
      h('p.redup', 'Stok gym bertambah otomatis. Ini tidak dihitung sebagai biaya, karena modalnya dihitung saat minuman terjual.'));
    kolomStok.hidden = true;
    kategori.addEventListener('change', function () {
      var s = kategori.value === STOK;
      kolomStok.hidden = !s; item.required = s; qty.required = s;
      if (s) { unit.querySelector('input[value=gym]').checked = true; }
    });
    var ket = h('input', { maxlength: 100, placeholder: 'Misalnya: sabun dan tisu kamar' }), jumlah = A.uang({ required: true }), foto = A.isianFoto('Foto nota (boleh kosong)', 'nota');
    // Lokasi laci: staff dengan satu laci langsung terpakai; admin dan staff dengan dua laci memilih.
    // Untuk gym hanya yang memegang gym; untuk homestay hanya yang memegang homestay lokasi itu.
    var lok = laci.length === 1 ? laci[0] : null;
    var aturUnit = function (v) {
      var gym = v === 'gym' && ((admin && A.pegangUnit('gym')) || A.punya(['staffgym'])), hs = (A.user.lokasi || []).indexOf(v) !== -1;
      unit.querySelector('input[value=gym]').parentNode.hidden = !gym; unit.querySelector('input[value=homestay]').parentNode.hidden = !hs;
      kolomUnit.hidden = !(gym && hs);
      unit.querySelector('input[value=' + (gym && (!hs || opsi.unit === 'gym') ? 'gym' : 'homestay') + ']').checked = true;
    };
    aturUnit(lok || lokasi.nilai() || 'toko');
    var tgl = A.isianTanggal(lok || lokasi.nilai() || 'toko'); // catat susulan untuk laci yang dipilih
    lokasi.addEventListener('change', function () { tgl.laci(lokasi.nilai()); });
    var dlg = A.dialog('Pengeluaran kas', A.form([
      h('p.redup', 'Uang diambil dari laci lokasi ini dan mengurangi hitungan tutup kasir. Barang yang diambil dari toko tidak dicatat di sini, tapi di Catatan Toko (Breakfast, Minuman untuk gym, atau Barang pakai gym).'),
      !lok && A.kolom('Lokasi laci', lokasi), kolomUnit, A.kolom('Jenis', kategori), kolomStok, A.kolom('Keterangan', ket), A.kolom('Jumlah uang', jumlah), foto, tgl
    ], 'Simpan', function () {
      return foto.ambil().then(function (b64) {
        var stok = kategori.value === STOK;
        return A.api('kasSimpan', { lokasi: lok || lokasi.nilai(), unit: stok ? 'gym' : unit.nilai(), kategori: kategori.value, keterangan: ket.value, jumlah: jumlah.nilai(), foto: b64 || undefined,
          item: stok ? item.value : undefined, qty: stok ? Number(qty.value) : undefined, tanggal: tgl.nilai() });
      }).then(function () { dlg.close(); A.pesan('Pengeluaran dicatat.'); A.buka(A.kini); });
    }));
  };

  /** Daftar pengeluaran kas yang belum ikut tutup kasir. */
  A.daftarKas = function (kas) {
    return h('ul.daftar.catatan-daftar', kas.map(function (k) {
      return h('li.catatan', h('div', h('b', 'Pengeluaran kas · ' + k.kategori), h('span', (k.keterangan ? k.keterangan + ' · ' : '') + 'untuk ' + k.unit),
        h('span.redup', A.jam(k.dibuat) + ' · ' + k.olehNama), A.tandaSusulan(k), k.foto && h('span.foto-tautan', h('button.polos', { type: 'button', onclick: function () { A.lihatFoto(k.foto, 'Nota ' + k.kategori); } }, 'Lihat nota'))),
        h('div.kanan', h('b.nominal.minus', '−' + A.rp(k.jumlah)), k.bolehUbah && h('div.aksi', h('button', { type: 'button', onclick: function () {
          A.yakin('Hapus pengeluaran?', k.kategori + ' · ' + A.rp(k.jumlah), 'Hapus', true).then(function (ya) {
            if (ya) A.api('kasHapus', { id: k.id }).then(function () { A.pesan('Dihapus.'); A.buka(A.kini); }, function (e) { A.pesan(e.message, true); });
          });
        } }, 'Hapus'))));
    }));
  };

  function laciHomestay(d, lokasi) {
    var tb = d.tamuBayar || [], bayar = tb.filter(function (b) { return b.jumlah > 0; }), balik = tb.filter(function (b) { return b.jumlah < 0; });
    var masuk = bayar.reduce(function (a, b) { return a + b.jumlah; }, 0), keluar = -balik.reduce(function (a, b) { return a + b.jumlah; }, 0);
    return h('section.laci-hs', h('div.alat', h('h2.subjudul', 'Homestay di laci ini'),
      (A.user.lokasi || []).indexOf(lokasi) !== -1 && h('button', { type: 'button', onclick: function () { A.formKas({ lokasi: lokasi, unit: 'homestay' }); } }, 'Pengeluaran kas')),
      h('p.redup', masuk ? 'Bayar tunai tamu homestay ' + A.rp(masuk) + ' (' + bayar.length + ' kali) ikut dihitung di tutup kasir.' : 'Belum ada bayar tunai tamu homestay sejak tutup kasir terakhir.'),
      keluar > 0 && h('p.redup', 'Uang dikembalikan ke tamu homestay ' + A.rp(keluar) + ' (' + balik.length + ' kali) keluar dari laci ini.'),
      (d.kas || []).length > 0 && A.daftarKas(d.kas));
  }

  // ---------- Catatan hari ini ----------
  P.toko = { nama: 'Catatan Toko', label: 'Catatan harian', grup: 'Toko', urut: 10, role: TOKO, isi: function () {
    return A.api('tokoHariIni').then(function (d) {
      var kasir = d.uangKemarin + d.ringkasan.kas;
      var saring = h('select', { 'aria-label': 'Tampilkan jenis' }, h('option', { value: '' }, 'Semua catatan'),
        JENIS.filter(function (j) { return d.transaksi.some(function (t) { return t.jenis === j[0]; }); }).map(function (j) { return h('option', { value: j[0] }, j[1]); }));
      var daftar = A.daftarCari({ data: d.transaksi, kelas: 'ul.daftar.catatan-daftar', per: 15, kosong: 'Belum ada catatan sejak tutup kasir terakhir.',
        placeholder: 'Cari nama, bank, nominal', cari: teksCatatan, alat: d.transaksi.length > 5 && saring,
        saring: function (t) { return !saring.value || t.jenis === saring.value; }, baris: function (t) { return barisCatatan(t, d); } });
      saring.addEventListener('change', function () { daftar.segarkan(); });
      return h('div.toko',
        h('section.ringkas-kas',
          h('div.ringkas-kas-isi',
            h('p', 'Uang kasir di luar penjualan iPos'), h('p.besar', A.rp(kasir)),
            h('p.redup', 'Uang kemarin ' + A.rp(d.uangKemarin) + ' · ' + d.transaksi.length + ' catatan' +
              (d.terakhir ? ' · tutup kasir terakhir ' + A.tglPanjang(d.terakhir) : ''))),
          ADMIN.indexOf(A.user.role) !== -1 ? h('button.tutup-di-kas', { type: 'button', onclick: function () { A.buka('tokoTutup'); } }, A.ikon('kunci'), 'Tutup kasir')
            : h('p.redup.catatan-tutup', 'Tutup kasir dilakukan oleh admin.')),
        h('h2.subjudul', 'Tambah catatan'),
        h('div.tombol-catat', KELOMPOK_CATAT.map(function (g) {
          return h('section.kelompok-catat', h('h3', g[0]), h('div.kelompok-tombol', g[1].map(function (k) {
            var j = JENIS.filter(function (x) { return x[0] === k; })[0];
            return h('button', { type: 'button', onclick: function () { formulir(j[0], d); } }, h('span.ikon-tanda.' + (j[2] === '+' ? 'plus' : j[2] === '−' ? 'minus' : 'nol'), { 'aria-hidden': 'true' }, j[2]), j[1]);
          })));
        })),
        h('p.legenda-tanda', h('span', h('span.ikon-tanda.plus', '+'), ' menambah uang kasir'), h('span', h('span.ikon-tanda.minus', '−'), ' mengurangi'), h('span', h('span.ikon-tanda.nol', '±'), ' tergantung cara bayar')),
        laciHomestay(d, 'toko'),
        h('h2.subjudul', 'Catatan sejak tutup kasir terakhir (' + d.transaksi.length + ')'), daftar);
    });
  } };

  // ---------- Tutup kasir ----------
  function tabelRincian(d, uangKemarin, penjualan) {
    var baris = function (k, n, kelas) { return h('tr' + (kelas ? '.' + kelas : ''), h('td', k), h('td.angka', A.rp(n))); };
    var r = d.ringkasan || d.rincian, masuk = [], keluar = [], info = [];
    masuk.push(baris('Uang kemarin', uangKemarin));
    if (penjualan !== null) masuk.push(baris('Penjualan iPos', penjualan));
    Object.keys(r.masuk).forEach(function (k) { masuk.push(baris(k, r.masuk[k])); });
    Object.keys(r.keluar).forEach(function (k) { keluar.push(baris(k, r.keluar[k])); });
    Object.keys(r.info).forEach(function (k) { info.push(baris(k, r.info[k])); });
    return h('div.rincian',
      h('table', h('caption', 'Uang masuk'), h('tbody', masuk)),
      h('table', h('caption', 'Uang keluar'), h('tbody', keluar.length ? keluar : h('tr', h('td.redup', 'Tidak ada')))),
      info.length > 0 && h('table', h('caption', 'Tidak memakai uang kasir'), h('tbody', info)));
  }

  function hasilSelisih(selisih) {
    return selisih === 0 ? h('p.hasil-kas.pas', 'PAS') : h('p.hasil-kas.' + (selisih < 0 ? 'kurang' : 'lebih'), (selisih < 0 ? 'KURANG ' : 'LEBIH ') + A.rp(Math.abs(selisih)));
  }

  P.tokoTutup = { nama: 'Tutup Kasir Toko', label: 'Tutup kasir', grup: 'Toko', urut: 11, role: ADMIN, isi: function () {
    return A.api('tokoHariIni').then(function (d) {
      var jamKini = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', hour12: false });
      var kemarin = new Date(Date.parse(d.hariIni + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
      var min = d.terakhir ? new Date(Date.parse(d.terakhir + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10) : '';
      var bawaan = Number(jamKini) < 6 && (!min || kemarin >= min) ? kemarin : d.hariIni;
      // Ada hari yang terlewat: mulai dari hari pertama yang belum ditutup (tutup susulan satu per satu)
      if (min && min < bawaan) bawaan = min;
      if (!min && d.tertua && d.tertua < bawaan) bawaan = d.tertua; // belum pernah tutup kasir: mulai dari catatan paling lama
      bawaan = A.tanggalDibukaUlang(d.dibukaUlang, min, d.hariIni) || bawaan; // tanggal yang tadi dibuka ulang ditutup lagi lebih dulu
      if (min && min > d.hariIni) return h('div.sempit', h('p.sapaan', 'Hari ini sudah tutup kasir'), h('p', 'Tutup kasir terakhir: ' + A.tglPanjang(d.terakhir) + '. Catatan baru akan masuk ke tutup kasir berikutnya.'));
      var tanggal = h('input', { type: 'date', required: true, value: bawaan, max: d.hariIni, min: min || undefined }), infoSusulan = h('div');
      var penjualan = A.uang({ required: true }), laba = A.uang({ required: true }), fisik = A.uang({ required: true }), setor = A.uang({}, '0');
      var catatan = h('textarea', { maxlength: 300, rows: 3 });
      var hasil = h('div.kotak-hasil', { 'aria-live': 'polite' }), rincian = h('div');
      var seharusnya = 0, memuat = false, terkunci = [];
      // Pratinjau sesuai tanggal: tanggal yang sudah lewat hanya memuat catatan hari itu.
      // Selama data tanggal itu dimuat, isian dan tombol dikunci supaya tidak tertutup dengan angka tanggal lain.
      var muatTanggal = function (ganti) {
        var t = tanggal.value;
        if (!t) return;
        if (ganti && (penjualan.value || laba.value || fisik.value || catatan.value)) {
          // Angka yang sudah diketik milik tanggal sebelumnya
          penjualan.value = ''; laba.value = ''; fisik.value = ''; setor.value = '0'; catatan.value = '';
          A.pesan('Tanggal diganti: isi lagi angka iPos dan uang fisik untuk ' + A.tglPanjang(t) + '.'); hitung();
        }
        memuat = true; A.kunciMuat(terkunci, true);
        A.ganti(infoSusulan, A.tandaMuat('Memuat catatan ' + A.tglPanjang(t) + '…'));
        return A.api('tokoHariIni', t < d.hariIni ? { sampai: t } : {}).then(function (x) {
          if (tanggal.value !== t) return;
          d = x; memuat = false; A.kunciMuat(terkunci, false); isiLama(); hitung(); gambarBon();
          A.ganti(infoSusulan, infoLama, t < d.hariIni && h('p.catatan-susulan', 'Tutup susulan ' + A.tglPanjang(t) + ': hanya catatan hari itu (termasuk yang dicatat sebelum jam 06.00 besoknya). ' +
            (d.sesudahnya ? d.sesudahnya + ' catatan sesudahnya tetap terbuka untuk tutup kasir berikutnya. ' : '') + 'Isi penjualan iPos dan uang fisik untuk tanggal itu.'));
        }, function (e) {
          if (tanggal.value !== t) return;
          A.ganti(infoSusulan, h('div.galat-muat', h('p.galat', 'Data ' + A.tglPanjang(t) + ' gagal dimuat: ' + e.message), h('button', { type: 'button', onclick: function () { muatTanggal(false); } }, 'Coba lagi')));
        });
      };
      tanggal.addEventListener('change', function () { muatTanggal(true); });
      var hitung = function () {
        seharusnya = d.uangKemarin + penjualan.nilai() + d.ringkasan.kas;
        A.ganti(rincian, tabelRincian(d, d.uangKemarin, penjualan.nilai()));
        var s = fisik.nilai() - seharusnya;
        A.ganti(hasil, fisik.value ? hasilSelisih(s) : h('p.hasil-kas.menunggu', 'Isi uang fisik'),
          h('div.baris-hasil', h('span', 'Seharusnya'), h('b', A.rp(seharusnya))),
          h('div.baris-hasil', h('span', 'Uang fisik'), h('b', fisik.value ? A.rp(fisik.nilai()) : '-')),
          fisik.value && h('div.baris-hasil', h('span', 'Sisa di kasir untuk besok'), h('b', A.rp(fisik.nilai() - setor.nilai()))));
        A.ganti(ringkasRincian, 'Rincian dari catatan · masuk ' + A.rp(seharusnya - d.uangKemarin - penjualan.nilai() + totalKeluar()) + ', keluar ' + A.rp(totalKeluar()));
        catatan.required = !!fisik.value && s !== 0;
        catatanLabel.firstChild.textContent = catatan.required ? 'Penjelasan selisih (wajib)' : 'Catatan (boleh kosong)';
      };
      var catatanLabel = A.kolom('Catatan', catatan);
      var ringkasRincian = h('summary'), totalKeluar = function () { var k = (d.ringkasan || {}).keluar || {}; return Object.keys(k).reduce(function (a, x) { return a + Number(k[x]); }, 0); };
      [penjualan, laba, fisik, setor].forEach(function (i) { i.addEventListener('input', hitung); });
      // Tanggal yang tadi dibuka ulang: angka tutup kasir sebelumnya langsung terisi lagi
      var infoLama = null, isiLama = function () { infoLama = A.isiTutupLama(d.dibukaUlang, tanggal.value, { penjualan: penjualan, laba: laba, fisik: fisik, setor: setor, catatan: catatan }); };
      isiLama(); if (infoLama) A.ganti(infoSusulan, infoLama);
      hitung();
      var langkah = function (no, judul, isi) { return h('div.langkah', h('h3', h('span.no-langkah', no), judul), isi); };
      // Bon lewat iPos: total kredit dan pelunasan hari itu harus sudah dicatat di Catatan Toko (bon mengurangi uang yang seharusnya ada)
      var infoBon = h('div.info-bon-ipos');
      var gambarBon = function () {
        var tr = (d.transaksi || []).filter(function (x) { return x.cara === 'ipos'; });
        var bon = tr.filter(function (x) { return x.jenis === 'bon'; }).reduce(function (a, x) { return a + x.nominal; }, 0);
        var bayar = tr.filter(function (x) { return x.jenis === 'bayarbon'; }).reduce(function (a, x) { return a + x.nominal; }, 0);
        var buka = function (j) { return function () { formulir(j, d); }; };
        A.ganti(infoBon, h('p.redup', tr.length ? 'Bon dari iPos sudah dicatat: bon baru ' + A.rp(bon) + ', pelunasan ' + A.rp(bayar) + '.'
            : 'Ada penjualan kredit (bon) atau pelunasan bon di iPos? Catat totalnya dulu supaya uang kasir cocok.'),
          h('div.tombol-dua', h('button', { type: 'button', onclick: buka('bon') }, '+ Bon (total iPos)'), h('button', { type: 'button', onclick: buka('bayarbon') }, '+ Pelunasan (total iPos)')));
      };
      gambarBon();
      var l1 = langkah('1', 'Angka dari iPos', h('div', h('div.dua', A.kolom('Total penjualan di iPos', penjualan, 'Termasuk penjualan kredit (bon). Pelunasan bon tidak termasuk.'), A.kolom('Laba di iPos', laba)), infoBon));
      var l2 = langkah('2', 'Hitung uang di kasir', h('div.dua', A.kolom('Uang fisik di kasir (hasil hitung)', fisik), A.kolom('Disetor ke bos', setor)));
      var form = A.form([
          A.kolom('Tanggal', tanggal, 'Catatan setelah tengah malam (sampai jam 06.00) masuk ke tanggal sebelumnya.'), infoSusulan, l1, l2, hasil, catatanLabel
        ], 'Tutup kasir', function () {
          if (memuat) throw new Error('Tunggu sebentar, catatan ' + A.tglPanjang(tanggal.value) + ' masih dimuat.');
          if (setor.nilai() > fisik.nilai()) throw new Error('Uang yang disetor tidak boleh lebih besar dari uang fisik.');
          var s = fisik.nilai() - seharusnya;
          return A.yakin('Tutup kasir ' + A.tglPanjang(tanggal.value) + '?', (s === 0 ? 'Hasilnya PAS. ' : 'Hasilnya ' + (s < 0 ? 'KURANG ' : 'LEBIH ') + A.rp(Math.abs(s)) + '. ') +
            'Setelah ditutup, catatan hari ini terkunci dan hanya admin yang bisa membukanya lagi.', 'Ya, tutup kasir').then(function (ya) {
            if (!ya) return;
            return A.api('tokoTutup', { tanggal: tanggal.value, penjualan: penjualan.nilai(), laba: laba.nilai(), fisik: fisik.nilai(), setor: setor.nilai(),
              catatan: catatan.value, seharusnya: seharusnya }).then(function (r) {
              var teksBos = function () {
                return ['*Tutup kasir Toko Tri Putri*', A.tglPanjang(r.tanggal), 'Hasil: ' + (r.selisih === 0 ? 'PAS' : (r.selisih < 0 ? 'KURANG ' : 'LEBIH ') + A.rp(Math.abs(r.selisih))),
                  'Penjualan iPos: ' + A.rp(r.penjualan), 'Uang fisik: ' + A.rp(r.fisik), 'Disetor ke bos: ' + A.rp(r.setor), 'Sisa di kasir: ' + A.rp(r.sisa),
                  'Ditutup oleh: ' + A.user.nama, '', 'Rincian lengkap ada di aplikasi Tri Putri.'].join('\n');
              };
              A.dialog('Kasir sudah ditutup', h('div', hasilSelisih(r.selisih), h('p', 'Sisa uang di kasir untuk besok: ' + A.rp(r.sisa) + '.'),
                r.waBos ? A.tombolWa('Kabari bos lewat WhatsApp', r.waBos, teksBos) : h('p.redup', 'Nomor WhatsApp bos belum diisi. Admin bisa mengisinya di Pengaturan Toko.')));
              A.buka('toko');
            }, function (e) { if (e.kode === 'BERUBAH') { A.pesan(e.message, true); segarkan(); } throw e; });
          });
        });
      var kartuRincian = h('details.kartu.rincian-tutup', { open: window.matchMedia('(min-width: 1100px)').matches }, ringkasRincian, rincian);
      terkunci = [l1, l2, hasil, catatanLabel, form.querySelector('button[type=submit]'), kartuRincian];
      if (bawaan < d.hariIni) muatTanggal(false);
      return h('div.tutup', h('section.kartu.kartu-tutup', h('h2', 'Hitung kasir'), form), kartuRincian);
    });
  } };

  // ---------- Stok dan opname (dipakai toko dan gym) ----------
  A.layarStok = function (apiStok, apiOpname) {
    var kunciTab = 'stok-' + apiStok;
    return A.api(apiStok).then(function (d) {
      var catatan = h('textarea', { maxlength: 200, rows: 2 }), labelCatatan = A.kolom('Catatan (boleh kosong)', catatan);
      var dihitung = d.barang.filter(function (g) { return g.pakaiStok !== false; });
      var satuan = function (g) { return g.satuan ? ' ' + g.satuan : ''; };
      var keadaan = function (g) { return g.pakaiStok === false ? 'tanpa' : g.stok <= 0 ? 'habis' : g.stok <= 3 ? 'menipis' : 'aman'; };
      var habis = dihitung.filter(function (g) { return keadaan(g) === 'habis'; }).length, menipis = dihitung.filter(function (g) { return keadaan(g) === 'menipis'; }).length;
      var isian = dihitung.map(function (g) {
        var i = h('input', { type: 'number', min: 0, max: 99999, inputmode: 'numeric', placeholder: '-', 'aria-label': 'Hasil hitung ' + g.nama });
        var beda = h('span.beda');
        i.addEventListener('input', function () {
          var s = i.value === '' ? null : Number(i.value) - g.stok;
          beda.className = 'beda ' + (s === null ? '' : s === 0 ? 'plus' : 'minus');
          beda.textContent = s === null ? '' : s === 0 ? 'Cocok' : (s > 0 ? 'Lebih ' : 'Kurang ') + Math.abs(s);
          cekCatatan();
        });
        return { g: g, i: i, beda: beda };
      });
      function cekCatatan() {
        var ada = isian.some(function (x) { return x.i.value !== '' && Number(x.i.value) !== x.g.stok; });
        catatan.required = ada;
        labelCatatan.firstChild.textContent = ada ? 'Penjelasan selisih (wajib)' : 'Catatan (boleh kosong)';
      }
      // Tab Stok: saring Semua / Menipis / Habis
      var saring = A.pilihTombol('saring-' + kunciTab, [['', 'Semua (' + d.barang.length + ')'], ['menipis', 'Menipis (' + menipis + ')'], ['habis', 'Habis (' + habis + ')']], '', function () { daftar.segarkan(); });
      saring.classList.add('pil');
      var daftar = A.daftarCari({ data: d.barang, kelas: 'ul.daftar.stok-daftar', per: 50, alat: saring, cariMin: 8, placeholder: 'Cari barang', cari: function (g) { return g.nama; },
        saring: function (g) { var v = saring.nilai(); return !v || keadaan(g) === v; }, kosong: 'Tidak ada barang di sini.', baris: function (g) {
          var k = keadaan(g);
          return h('li.stok-baris.' + k, h('div', h('b', g.nama), h('span.redup', A.rp(g.harga) + (g.satuan ? ' / ' + g.satuan : '') + (g.kemasan ? ' · ' + g.kemasan.nama + ' isi ' + g.kemasan.isi + ' ' + A.rp(g.kemasan.harga) : ''))),
            h('div.kanan', k === 'tanpa' ? h('span.redup', 'tanpa stok') : h('b.stok', 'Stok ' + g.stok + satuan(g)),
              g.kemasan && g.stok >= g.kemasan.isi && h('span.redup', '= ' + Math.floor(g.stok / g.kemasan.isi) + ' ' + g.kemasan.nama + (g.stok % g.kemasan.isi ? ' + ' + g.stok % g.kemasan.isi : '')),
              k === 'habis' ? h('span.tanda.habis', 'Habis') : k === 'menipis' ? h('span.tanda.awas', 'Menipis') : null));
        } });
      var formOpname = h('section.kartu', h('p.redup', 'Hitung barang yang ada, lalu isi hasilnya. Yang tidak dihitung biarkan kosong. Stok di aplikasi disamakan dengan hasil hitung, dan selisihnya tercatat.'),
        A.form([h('div.opname', isian.map(function (x) {
          return h('label.opname-baris', h('span', h('b', x.g.nama), h('small', 'Di aplikasi: ' + x.g.stok + satuan(x.g))), x.i, x.beda);
        })), labelCatatan], 'Simpan hasil opname', function () {
          var hitung = isian.filter(function (x) { return x.i.value !== ''; }).map(function (x) { return { id: x.g.id, sistem: x.g.stok, fisik: Number(x.i.value) }; });
          if (!hitung.length) throw new Error('Isi hasil hitung minimal satu jenis.');
          return A.api(apiOpname, { hitung: hitung, catatan: catatan.value }).then(function (r) {
            A.pesan(r.beda ? 'Opname disimpan. ' + r.beda + ' jenis berbeda dan stoknya sudah disesuaikan.' : 'Opname disimpan. Semua cocok.');
            sessionStorage.setItem('triputri_tab_' + kunciTab, '0'); // kembali ke tab Stok untuk melihat hasilnya
            segarkan();
          }, function (e) { if (e.kode === 'BERUBAH') { A.pesan(e.message, true); segarkan(); } throw e; });
        }));
      var riwayat = d.opname.length > 0 && A.daftarCari({ data: d.opname, per: 10, cari: function (o) { return o.nama + ' ' + o.olehNama + ' ' + o.tanggal; },
        placeholder: 'Cari barang atau nama staff', baris: function (o) {
        return h('li', h('div', h('b', o.nama), h('span.redup', A.tglPanjang(o.tanggal) + ' · ' + o.olehNama), o.catatan && h('span.redup', o.catatan)),
          h('span.tanda.' + (o.selisih === 0 ? 'baik' : 'awas'), o.selisih === 0 ? 'Cocok, ' + o.fisik : o.sistem + ' → ' + o.fisik + ' (' + (o.selisih > 0 ? '+' : '') + o.selisih + ')'));
      } });
      var angka = function (n, label, kelas) { return h('div.angka-tamu' + (kelas && n ? '.' + kelas : ''), h('b', String(n)), h('span', label)); };
      return h('div.sempit.halaman-stok',
        h('div.tamu-atas.stok-atas', h('div.tamu-ringkas.tiga', angka(dihitung.length, 'barang dihitung'), angka(menipis, 'menipis (≤ 3)', 'awas'), angka(habis, 'habis', 'merah'))),
        A.tab(kunciTab, [['Stok', daftar], ['Opname', formOpname], riwayat && ['Riwayat opname (' + d.opname.length + ')', riwayat]]));
    });
  };


  P.tokoStok = { nama: 'Stok Galon', label: 'Stok galon', grup: 'Toko', urut: 13, role: TOKO, isi: function () { return A.layarStok('tokoStok', 'tokoOpname'); } };

  // ---------- Bon di iPos: saldo berjalan dan opname bon ----------
  // Siapa berutang berapa dicatat di iPos. Aplikasi menyimpan totalnya: saldo opname terakhir + bon baru - pelunasan (total iPos).
  // Opname bon: total sisa piutang di laporan iPos dicocokkan dengan saldo itu, selisihnya dijelaskan.
  var umurHari = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); };
  A.perluOpnameBon = function (b, hari) { return !b.tanggal ? b.saldo !== 0 : umurHari(b.tanggal, hari) > 31; };
  function kartuBonIpos(d, catat) {
    var b = d.bonIpos, perlu = A.perluOpnameBon(b, d.hariIni);
    return h('section.kartu.bon-ipos',
      h('h2', 'Bon di iPos'),
      // Sebelum opname pertama saldo belum punya titik awal: angka (bisa minus setelah pelunasan) tidak berarti apa-apa, jadi tidak ditampilkan
      h('div.baris-ringkas.besar', h('span', 'Sisa bon menurut aplikasi'), b.tanggal ? h('b' + (b.saldo < 0 ? '.minus' : ''), A.rp(b.saldo)) : h('b', 'Saldo awal belum diisi')),
      h('p.redup', 'Bulan ini: bon baru ' + A.rp(b.bulanIni.bon) + ' · pelunasan ' + A.rp(b.bulanIni.bayar) + '. Rincian per pelanggan ada di laporan piutang iPos.'),
      b.tanggal ? h('p' + (perlu ? '.peringatan-stok' : '.redup'), 'Opname bon terakhir ' + A.tglPanjang(b.tanggal) + ' oleh ' + b.oleh + (perlu ? '. Sudah lebih dari sebulan: lakukan opname bon.' : '.'))
        : h('p.peringatan-stok', 'Belum pernah opname bon. Tekan "Opname bon" dan isi total sisa piutang semua pelanggan di iPos SEKARANG (setelah bon dan pelunasan hari ini dicatat di iPos). Angka itu menjadi saldo awal. Uang tunai pelunasan tetap masuk laci seperti biasa.'),
      b.tanggal && b.saldo < 0 && h('p.galat.kecil', 'Saldo minus: pelunasan yang dicatat lebih besar dari bon. Lakukan opname bon untuk mencocokkan dengan iPos.'),
      h('div.aksi-mitra',
        h('button.utama', { type: 'button', onclick: function () { opnameBon(d); } }, 'Opname bon'),
        h('button', { type: 'button', onclick: function () { catat('bon'); } }, '+ Bon (total iPos)'),
        h('button', { type: 'button', onclick: function () { catat('bayarbon'); } }, 'Pelunasan (total iPos)')),
      b.opname.length > 0 && h('details.mitra-riwayat', h('summary', 'Riwayat opname bon (' + b.opname.length + ' terakhir)'),
        h('ul.daftar.catatan-daftar', b.opname.map(function (o) {
          return h('li.catatan', h('div', h('b', A.tglPanjang(o.tanggal)), h('span', 'iPos ' + A.rp(o.ipos) + ' · aplikasi ' + A.rp(o.sistem)), o.catatan && h('span.redup', o.catatan), h('span.redup', o.olehNama)),
            h('div.kanan', o.selisih ? h('b.nominal.' + (o.selisih > 0 ? 'minus' : 'plus'), (o.selisih > 0 ? '+' : '−') + A.rp(Math.abs(o.selisih))) : h('span.tanda.baik', 'Cocok')));
        }))));
  }
  function opnameBon(d) {
    var b = d.bonIpos, pertama = !b.tanggal;
    var ipos = A.uang({ required: true }), catatan = h('input', { maxlength: 200, placeholder: 'Misalnya: pelunasan Pak Budi tgl 12 lupa dicatat' });
    var hasil = h('div.kotak-hasil', { 'aria-live': 'polite' }), kolomCatatan = A.kolom('Penjelasan selisih', catatan);
    var hitung = function () {
      var v = ipos.nilai(), s = v - b.saldo, ada = ipos.value !== '';
      kolomCatatan.hidden = !ada || !s || pertama; catatan.required = ada && !!s && !pertama;
      if (pertama) { A.ganti(hasil, h('p.redup', 'Opname pertama: angka ini menjadi saldo awal bon. Sejak itu saldo bergerak setiap ada bon baru dan pelunasan.')); return; }
      A.ganti(hasil, h('div.baris-hasil', h('span', 'Menurut aplikasi'), h('b', A.rp(b.saldo))),
        ada && h('div.baris-hasil', h('span', 'Selisih'), h('b' + (s ? '.minus' : ''), s ? (s > 0 ? '+' : '−') + A.rp(Math.abs(s)) : 'Cocok')),
        ada && s !== 0 && h('p.redup', pertama ? 'Opname pertama: angka iPos dipakai sebagai saldo awal.' : s > 0
          ? 'Di iPos lebih besar: kemungkinan ada bon baru yang belum dicatat di aplikasi, atau pelunasan tercatat terlalu besar.'
          : 'Di iPos lebih kecil: kemungkinan ada pelunasan yang belum dicatat di aplikasi (uang tunainya mungkin sudah masuk laci sebagai lebih kas).'));
    };
    ipos.addEventListener('input', hitung); hitung();
    var dlg = A.dialog('Opname bon', A.form([
      h('p', 'Buka laporan piutang per pelanggan di iPos, lalu isi TOTAL sisa piutang semua pelanggan saat ini.'),
      A.kolom('Total sisa bon (piutang) di iPos', ipos), hasil, kolomCatatan,
      h('p.redup', 'Setelah disimpan, saldo di aplikasi disamakan dengan iPos. Uang kasir tidak berubah.')], 'Simpan opname', function () {
      return A.api('tokoOpnameBon', { ipos: ipos.nilai(), sistem: b.saldo, catatan: catatan.value }).then(function (x) {
        dlg.close(); A.pesan(x.pertama ? 'Saldo awal bon disimpan.' : x.selisih ? 'Opname bon disimpan, selisih tercatat.' : 'Cocok. Opname bon disimpan.'); segarkan();
      }, function (e) { if (e.kode === 'BERUBAH') { dlg.close(); A.pesan(e.message, true); segarkan(); } throw e; });
    }));
  }

  // ---------- Bon pelanggan ----------
  P.tokoBon = { nama: 'Bon Pelanggan', label: 'Bon pelanggan', grup: 'Toko', urut: 12, role: TOKO, isi: function () {
    return A.api('tokoBon').then(function (d) {
      var ada = d.pelanggan.filter(function (p) { return p.saldo > 0; }), lunas = d.pelanggan.filter(function (p) { return p.saldo <= 0; });
      var total = ada.reduce(function (a, p) { return a + p.saldo; }, 0);
      // Catat bon / bayar bon langsung dari sini (form yang sama dengan Catatan Toko; nama boleh terisi)
      var catat = function (jenis, nama) { A.tunggu(function () { return A.api('tokoHariIni').then(function (x) { formulir(jenis, x, nama ? { nama: nama } : null); }); }); };
      var akhir = function (p) { return p.riwayat[0]; };
      var keterangan = function (r) { return r ? (r.jenis === 'bon' ? 'bon ' : 'bayar ' + (r.metode === 'tf' ? '(TF) ' : '')) + A.rp(r.nominal) + ' · ' + A.tglPanjang(r.tanggal) : 'riwayat lama sudah diarsip'; };
      var detailBon = function (p) {
        var dlg = A.dialog(p.nama, h('div.member-detail',
          h('div.status-member', h('p.hasil-kas.' + (p.saldo > 0 ? 'lebih' : 'pas'), p.saldo > 0 ? 'Sisa bon ' + A.rp(p.saldo) : 'Lunas')),
          h('div.aksi-member.dua',
            p.saldo > 0 && h('button.utama', { type: 'button', onclick: function () { dlg.close(); catat('bayarbon', p.nama); } }, 'Bayar bon'),
            h('button', { type: 'button', onclick: function () { dlg.close(); catat('bon', p.nama); } }, 'Tambah bon')),
          h('h3', 'Riwayat (' + p.riwayat.length + ' terakhir)'),
          p.riwayat.length ? h('ul.daftar.riwayat-bon', p.riwayat.map(function (r) {
            return h('li', h('div', h('b', r.jenis === 'bon' ? 'Bon' : 'Bayar bon' + (r.metode === 'tf' ? ' (transfer)' : ' (tunai)')), h('span.redup', A.tglPanjang(r.tanggal) + ' · ' + r.olehNama)),
              h('b.nominal.' + (r.jenis === 'bon' ? 'minus' : 'plus'), (r.jenis === 'bon' ? '+' : '−') + A.rp(r.nominal)));
          })) : h('p.redup', 'Riwayat lama sudah diarsip.')));
        dlg.classList.add('lebar');
      };
      var item = function (p) {
        var inisial = p.nama.split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
        return h('li.klik.tamu-baris', { tabindex: 0, role: 'button', onclick: function () { detailBon(p); }, onkeydown: function (e) { if (e.key === 'Enter') detailBon(p); } },
          h('span.avatar.tk', { 'aria-hidden': 'true' }, inisial),
          h('div.tamu-info', h('b', p.nama), h('span.redup', 'Terakhir: ' + keterangan(akhir(p)))),
          h('div.kanan', p.saldo > 0 ? h('b.nominal.minus', A.rp(p.saldo)) : h('span.tanda.baik', 'Lunas')));
      };
      var tab = A.pilihTombol('bon-tab', [['ada', 'Belum lunas (' + ada.length + ')'], ['lunas', 'Sudah lunas (' + lunas.length + ')']], 'ada', function () { w.segarkan(); });
      tab.classList.add('pil');
      var w = A.daftarCari({ data: d.pelanggan, kelas: 'ul.daftar.bon', per: 15, placeholder: 'Cari nama pelanggan', cari: function (p) { return p.nama; },
        alat: lunas.length > 0 && tab, saring: function (p) { return (tab.nilai() === 'lunas') === (p.saldo <= 0); }, baris: item,
        kosong: 'Tidak ada bon yang belum dibayar.' });
      return h('div.sempit.halaman-bon',
        kartuBonIpos(d, catat),
        // Bon yang tercatat bernama di aplikasi: bon lama dan belanja tamu homestay yang ditagihkan ke kamar
        d.pelanggan.length > 0 && h('section.ringkas-kas.bon-hero',
          h('div.ringkas-kas-isi', h('p', 'Bon atas nama & tamu homestay (belum dibayar)'), h('p.besar', A.rp(total)), h('p.redup', ada.length + ' pelanggan belum lunas' + (ada.length ? ' · terbesar ' + ada[0].nama + ' ' + A.rp(ada[0].saldo) : '') + '. Ketuk nama untuk bayar atau tambah bon.'))),
        d.pelanggan.length > 0 && w,
        d.admin && h('button.polos.bon-lama', { type: 'button', onclick: function () {
          var nama = h('input', { required: true, maxlength: 40 }), n = A.uang({ required: true });
          var dlg = A.dialog('Bon lama', A.form([h('p', 'Untuk bon yang sudah ada sebelum aplikasi dipakai. Tidak memengaruhi uang kasir.'),
            A.kolom('Nama pelanggan', nama), A.kolom('Jumlah bon', n)], 'Simpan', function () {
            return A.api('tokoBonAwal', { nama: nama.value, nominal: n.nilai() }).then(function () { dlg.close(); segarkan(); });
          }));
        } }, '+ Tambah bon lama (sebelum aplikasi dipakai)'));
    });
  } };

  // ---------- Riwayat (admin) ----------
  function detail(k) {
    var isi = h('div', A.memuat(2)), d = A.dialog('Tutup kasir ' + A.tglPanjang(k.tanggal), isi);
    d.classList.add('lebar');
    A.api('tokoDetail', { id: k.id, tanggal: k.tanggal }).then(function (r) {
      A.ganti(isi, hasilSelisih(r.selisih),
        h('div.baris-hasil', h('span', 'Seharusnya'), h('b', A.rp(r.seharusnya))), h('div.baris-hasil', h('span', 'Uang fisik'), h('b', A.rp(r.fisik))),
        h('div.baris-hasil', h('span', 'Laba iPos'), h('b', A.rp(r.laba))), h('div.baris-hasil', h('span', 'Disetor ke bos'), h('b', A.rp(r.setor))),
        h('p.redup', 'Ditutup ' + r.olehNama + ', ' + A.waktu(r.dibuat)), r.catatan && h('p', 'Catatan: ' + r.catatan),
        tabelRincian(r, r.uangKemarin, r.penjualan),
        h('h3', r.transaksi.length + ' catatan'), A.daftarCari({ data: r.transaksi, kelas: 'ul.daftar.catatan-daftar', per: 10, placeholder: 'Cari nama, bank, nominal',
          cari: teksCatatan, baris: function (t) { return barisCatatan(t, null); }, kosong: 'Tidak ada catatan.' }),
        r.bisaBuka && A.form([h('p', 'Buka ulang kalau ada catatan yang perlu diperbaiki. Setelah diperbaiki, tutup kasir tanggal ini lagi: angka iPos dan uang fisik yang tadi sudah terisi otomatis.'),
          A.kolom('Alasan', h('input', { name: 'alasan', required: true, maxlength: 200 }))], 'Buka ulang tutup kasir', function (f) {
          return A.api('tokoBukaUlang', { id: r.id, alasan: f.elements.alasan.value }).then(function () { d.close(); A.pesan('Tutup kasir dibuka ulang.'); segarkan(); });
        }, 'bahaya'));
    }, function (e) { A.ganti(isi, h('p.galat', e.message)); });
  }

  P.tokoRiwayat = { nama: 'Riwayat Toko', label: 'Riwayat toko', grup: 'Laporan', urut: 42, role: ADMIN, isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', onchange: function () { muat(bulan.value); } });
    var urutan = 0;
    function muat(b) {
      var giliran = ++urutan;
      A.ganti(wadah, A.tandaMuat('Memuat ' + (b ? A.namaBulan(b) : 'bulan ini') + '…'), A.memuat());
      A.api('tokoRiwayat', b ? { bulan: b } : {}).then(function (r) {
        if (giliran !== urutan) return; // bulan sudah diganti lagi
        bulan.value = r.bulan;
        var x = r.rekap, n = function (k) { return Number(x[k]) || 0; };
        var baris = function (k, v, kelas) { return h('div.baris-ringkas' + (kelas ? '.' + kelas : ''), h('span', k), h('b', v)); };
        var uang = function (k, kunci, kelas) { return baris(k, A.rp(n(kunci)), kelas); };
        A.ganti(wadah,
          x.hari ? [
            h('section.ringkas-kas.riwayat-hero', h('p', 'Penjualan iPos · ' + A.namaBulan(r.bulan)), h('p.besar', A.rp(n('penjualan'))),
              h('div.kas-pecah', h('span', 'Laba iPos ', h('b', A.rp(n('laba')))), h('span', 'Biaya admin ', h('b', A.rp(n('admin')))), h('span', 'Disetor ke bos ', h('b', A.rp(n('setor'))))),
              r.arsip && h('p.redup', 'Dibuka dari arsip.')),
            h('div.riwayat-grid',
              h('section.kartu-ringkas.toko', h('h3', 'Tutup kasir'), baris('Hari tutup kasir', String(r.tutup.length)),
                uang('Total kurang', 'kurang', n('kurang') ? 'minus' : ''), uang('Total lebih', 'lebih'), uang('Disetor ke bos', 'setor')),
              h('section.kartu-ringkas.toko', h('h3', 'Layanan & uang keluar'), uang('Transfer', 'transfer'), uang('Tarik tunai', 'tarik'), uang('Bayar supplier', 'supplier'), uang('Galon / gas', 'galon')),
              h('section.kartu-ringkas.toko', h('h3', 'Bon & barang dipakai'), uang('Bon baru', 'bon'), uang('Rumah', 'rumah'), uang('Breakfast', 'breakfast'),
                n('stokgym') > 0 && uang('Minuman untuk gym', 'stokgym'), n('untukgym') > 0 && uang('Barang pakai gym', 'untukgym')))] : h('p.redup', 'Belum ada tutup kasir di bulan ini.'),
          h('h2.subjudul', 'Tutup kasir (' + r.tutup.length + ')'),
          A.daftarCari({ data: r.tutup, per: 10, kosong: 'Belum ada tutup kasir di bulan ini.', baris: function (k) {
            return h('li.klik.tamu-baris', { tabindex: 0, role: 'button', onclick: function () { detail(k); }, onkeydown: function (e) { if (e.key === 'Enter') detail(k); } },
              h('span.avatar.tk', { 'aria-hidden': 'true' }, String(Number(k.tanggal.slice(8, 10)))),
              h('div.tamu-info', h('b', A.tglPanjang(k.tanggal)), h('span.redup', 'Penjualan ' + A.rp(k.penjualan) + ' · laba ' + A.rp(k.laba || 0) + ' · ditutup ' + k.olehNama)),
              h('div.kanan', h('span.tanda.' + (k.selisih === 0 ? 'baik' : 'awas'), k.selisih === 0 ? 'Pas' : (k.selisih < 0 ? 'Kurang ' : 'Lebih ') + A.rp(Math.abs(k.selisih)))));
          } }));
      }, function (e) { if (giliran === urutan) A.ganti(wadah, h('p.galat', e.message)); });
    }
    muat();
    // Cari catatan dan unduh CSV sebulan
    var q = h('input', { type: 'search', placeholder: 'Cari nama, bank, nominal, catatan', 'aria-label': 'Cari catatan toko' }), hasilCari = h('div');
    var cari = function (semua) {
      if (!semua && q.value.trim().length < 2) { A.pesan('Ketik minimal 2 huruf.', true); return; }
      A.ganti(hasilCari, A.memuat(1));
      A.api('tokoCari', { bulan: bulan.value, q: semua ? '' : q.value, semua: !!semua }).then(function (x) {
        if (semua) {
          A.unduhCsv('Catatan-Toko-' + x.bulan + '.csv', [['Tanggal', 'Jenis', 'Nama', 'Bank', 'Nominal', 'Biaya admin', 'Gratis oleh', 'Cara', 'Pengaruh ke kasir', 'Catatan', 'Dicatat', 'Sudah ditutup']]
            .concat(x.transaksi.slice().reverse().map(function (t) { return [t.tanggal, t.jenisNama, t.nama, t.bank, t.nominal, t.admin, t.gratis, t.metode === 'tf' ? 'Transfer' : 'Tunai', t.efek, t.catatan, t.olehNama, t.ditutup ? 'ya' : 'belum']; })));
          A.ganti(hasilCari, h('p.redup', x.jumlah + ' catatan diunduh.'));
          return;
        }
        A.ganti(hasilCari, h('p.redup', x.jumlah + ' catatan cocok' + (x.terpotong ? ', yang tampil 300 terbaru' : '') + '.'), A.daftarCari({ data: x.transaksi,
          kelas: 'ul.daftar.catatan-daftar', per: 15, kosong: 'Tidak ada yang cocok.', baris: function (t) {
            var li = barisCatatan(t, null); li.firstChild.append(h('span.redup', A.tglPanjang(t.tanggal))); return li;
          } }));
      }, function (e) { A.ganti(hasilCari, h('p.galat', e.message)); });
    };
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') cari(false); });
    return h('div.riwayat-unit', h('div.alat-laporan', A.kolom('Bulan', bulan), h('div.alat-tombol', h('button', { type: 'button', onclick: function () { cari(true); } }, 'Unduh CSV bulan ini'))),
      wadah,
      h('section.cari-catatan', h('h2.subjudul', 'Cari catatan bulan ini'), h('div.alat-cari', h('div.dengan-ikon', A.ikon('cari'), q), h('button', { type: 'button', onclick: function () { cari(false); } }, 'Cari')), hasilCari));
  } };

  // ---------- Pengaturan toko (admin) ----------
  P.tokoAtur = { nama: 'Pengaturan Toko', label: 'Toko', grup: 'Pengaturan', urut: 60, role: ADMIN, isi: function () {
    return A.api('tokoAtur').then(function (d) {
      var simpan = function (data) { return A.api('tokoSimpanAtur', data).then(function () { A.pesan('Pengaturan disimpan.'); segarkan(); }); };

      // Galon dan gas: nama, harga, stok sekarang, barang datang (stok akhir langsung terlihat)
      var wadah = h('div.galon-atur');
      var barisGalon = function (g) {
        var o = { id: g ? g.id : '', stok: g ? Number(g.stok) || 0 : 0 };
        o.nama = h('input', { value: g ? g.nama : '', maxlength: 40, required: true, 'aria-label': 'Nama', placeholder: 'Galon …' });
        o.harga = A.uang({ required: true, 'aria-label': 'Harga ' + (g ? g.nama : 'jenis baru') }, g ? g.harga : '');
        o.tambah = h('input', { type: 'number', min: 0, max: 9999, inputmode: 'numeric', placeholder: '0', 'aria-label': 'Barang datang ' + (g ? g.nama : 'jenis baru') });
        var nilaiStok = h('b.stok-galon' + (o.id && !o.stok ? '.habis' : ''), h('span.hp-saja', o.id ? 'stok ' : ''), o.id ? String(o.stok) : 'baru');
        var jadi = h('span.stok-jadi');
        o.tambah.addEventListener('input', function () { var t = Number(o.tambah.value) || 0; jadi.textContent = t > 0 ? '→ ' + (o.stok + t) : ''; });
        o.el = h('div.galon-baris.galon-toko', A.kolom('Nama', o.nama), A.kolom('Harga jual', o.harga),
          h('div.kolom.kolom-stok', h('span', 'Stok sekarang'), h('div.stok', nilaiStok, jadi,
            !o.id && h('button.hapus-baris', { type: 'button', 'aria-label': 'Batalkan jenis baru', title: 'Batalkan', onclick: function () { baris.splice(baris.indexOf(o), 1); o.el.remove(); } }, '×'))),
          A.kolom('Barang datang', o.tambah));
        return o;
      };
      var baris = d.galon.map(barisGalon); wadah.append.apply(wadah, baris.map(function (o) { return o.el; }));
      var habis = d.galon.filter(function (g) { return !Number(g.stok); }).length;

      // Pilihan di catatan
      var bank = A.editorDaftar(d.bank, 'bank', 'Nama bank, misalnya Jago');
      var nontunai = A.editorDaftar(d.nontunai, 'penjualan TF / QRIS', 'Misalnya Pulsa');

      // Kasir dan WhatsApp
      var wa = h('input', { type: 'tel', maxlength: 20, value: d.waBos || '', placeholder: '08xx atau +62xx', inputmode: 'tel', autocomplete: 'tel' });
      var awal = A.uang({ 'aria-label': 'Uang kasir awal' });
      var t = d.terakhir || {};

      return h('div.unit.atur-toko',
        h('section.kartu',
          h('h2', 'Galon dan gas'),
          h('p.redup', 'Harga dipakai otomatis saat staff mencatat, dan stok berkurang sendiri setiap penjualan. Isi Barang datang saat ada kiriman. Kalau hitungan stok beda, pakai Stok Galon, bagian Opname.'),
          habis ? h('p.peringatan-stok', habis + ' jenis stoknya 0. Isi Barang datang kalau sudah ada kiriman.') : null,
          A.form([wadah, h('button.tambah-jenis', { type: 'button', onclick: function () { var o = barisGalon(); baris.push(o); wadah.append(o.el); o.nama.focus(); } }, '+ Tambah jenis galon / gas')],
            'Simpan galon dan gas', function () {
              return simpan({ galon: baris.map(function (o) { return { id: o.id, nama: o.nama.value, harga: o.harga.nilai(), tambah: Number(o.tambah.value) || 0 }; }) });
            })),
        h('section.kartu',
          h('h2', 'Pilihan di catatan'),
          h('p.redup', 'Muncul sebagai pilihan saat staff mencatat. Pilihan yang dihapus tidak mengubah catatan lama.'),
          h('div.sub-atur', h('h3', 'Bank untuk transfer dan tarik tunai'),
            A.form([bank.el], 'Simpan daftar bank', function () { return simpan({ bank: bank.nilai() }); })),
          h('div.sub-atur', h('h3', 'Penjualan TF / QRIS'), h('p.redup', 'Penjualan iPos yang uangnya masuk rekening, misalnya Komputer atau Rokok Dane.'),
            A.form([nontunai.el], 'Simpan daftar penjualan', function () { return simpan({ nontunai: nontunai.nilai() }); }))),
        h('section.kartu',
          h('h2', 'Kasir dan WhatsApp'),
          (function () {
            var jt = h('input', { type: 'time', required: true, value: d.jamTutup || '21:00' });
            return h('div.sub-atur', h('h3', 'Jam closing'),
              A.form([A.kolom('Toko tutup jam', jt, 'Lonceng mengingatkan admin 30 menit sebelumnya untuk tutup kasir (dilewati kalau kasir hari itu sudah ditutup).')], 'Simpan jam closing', function () { return simpan({ jamTutup: jt.value }); }));
          })(),
          h('div.sub-atur', h('h3', 'WhatsApp bos'),
            A.form([A.kolom('Nomor yang dikabari setelah tutup kasir', wa, 'Setelah tutup kasir, admin menekan tombol Kabari bos; WhatsApp terbuka dengan ringkasannya.'),
              h('button.wa.coba-wa', { type: 'button', onclick: function () {
                if (!/^[0-9+ ()-]{8,20}$/.test(wa.value.trim())) { A.pesan('Isi nomor WhatsApp dulu.', true); return; }
                A.bukaWa(wa.value.trim(), 'Tes dari aplikasi Tri Putri: nomor ini akan menerima ringkasan tutup kasir toko dan gym.');
              } }, 'Coba kirim pesan tes')], 'Simpan nomor', function () { return simpan({ waBos: wa.value }); })),
          h('div.sub-atur', h('h3', 'Uang kasir awal'),
            t.id ? h('div.info-awal',
              h('p', 'Sudah tidak bisa diubah karena tutup kasir pertama sudah dilakukan.'),
              h('div.baris-ringkas', h('span', 'Tutup kasir terakhir'), h('b', t.tanggal ? A.tglPanjang(t.tanggal) : '-')),
              h('div.baris-ringkas', h('span', 'Sisa uang kasir untuk besok'), h('b', A.rp(t.sisa))))
              : A.form([h('p.redup', 'Uang di laci kasir sebelum aplikasi dipakai. Hanya bisa diisi sebelum tutup kasir pertama. Sekarang: ' + A.rp(t.sisa) + '.'),
                A.kolom('Uang di laci saat mulai memakai aplikasi', awal)], 'Simpan uang kasir awal', function () { return simpan({ uangAwal: awal.nilai() }); }))));
    });
  } };
})();
