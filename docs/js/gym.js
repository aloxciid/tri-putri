/* THE CENTRAL GYM: tamu harian, member, kasir minuman, stok, riwayat, dan pengaturan. */
(function () {
  'use strict';
  var h = A.h, P = A.halaman, GYM = ['superadmin', 'admin', 'staffgym'], ADMIN = ['superadmin', 'admin'], GRUP = 'Gym';
  var segarkan = function () { A.buka(A.kini); };
  var BAYAR = [['tunai', 'Tunai'], ['tf', 'Transfer / QRIS'], ['belum', 'Belum bayar']];
  var ADMIN_ROLE = function () { return ADMIN.indexOf(A.user.role) !== -1; };

  // ---------- Tanggal (sama dengan server) ----------
  var geser = function (t, n) { return new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
  function akhirPaket(mulai, p) {
    if (p.jenis === 'hari') return geser(mulai, p.n - 1);
    var y = +mulai.slice(0, 4), m = +mulai.slice(5, 7) - 1 + p.n, d = +mulai.slice(8, 10);
    var y2 = y + Math.floor(m / 12), m2 = ((m % 12) + 12) % 12, akhirBulan = new Date(Date.UTC(y2, m2 + 1, 0)).getUTCDate();
    if (d > akhirBulan) return new Date(Date.UTC(y2, m2, akhirBulan)).toISOString().slice(0, 10);
    return geser(new Date(Date.UTC(y2, m2, d)).toISOString().slice(0, 10), -1);
  }
  var lamaHari = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1; };
  var tglPendek = function (t) { return Number(t.slice(8, 10)) + ' ' + A.namaBulan(t.slice(0, 7)); };
  var satuHari = function (p) { return p.jenis === 'hari' && p.n === 1; };
  var lamaPaket = function (p) { return p.n + (p.jenis === 'bulan' ? ' bulan' : ' hari'); };

  function bayarDari(t) { return t.status === 'belum' ? 'belum' : t.metode; }
  function kirimBayar(v) { return v === 'belum' ? { status: 'belum' } : { status: 'lunas', metode: v }; }
  function labelBayar(t) {
    if (t.status === 'mitra') return 'Ditagihkan ke ' + t.mitraNama;
    var cara = t.metode === 'tf' ? 'Transfer / QRIS' : 'Tunai';
    return t.status === 'belum' ? 'Belum bayar' : tamuMitra(t) ? 'Dibayar ' + t.mitraNama + ' (' + cara.toLowerCase() + ')' : cara;
  }
  // Mitra: tamu mitra (dibayar mitra per kunjungan) atau paket bersama (bagian mitra dibayarkan kita)
  var tamuMitra = function (t) { return !!t.mitra && !t.bagianMitra; };
  var terkunciMitra = function (t) { return tamuMitra(t) && t.status === 'lunas'; }; // sudah dibayar mitra
  var mitraDari = function (d, t) {
    return (d.mitra || []).filter(function (m) { return m.id === t.mitra; })[0] || { id: t.mitra, nama: t.mitraNama, tarifTamu: t.hargaNormal, paket: [] };
  };

  // ---------- Tamu mitra (pola 1): mitra membayar kita per kunjungan tamunya ----------
  function formTamuMitra(d, m, t) {
    t = t || {};
    var p = d.paket.filter(satuHari)[0];
    var kat = A.pilihTombol('kategori', Object.keys(d.kategori).map(function (k) { return [k, d.kategori[k]]; }), t.kategori || 'foreigner');
    var nama = h('input', { maxlength: 40, required: true, value: t.nama || '', autocomplete: 'off' });
    var catatan = h('input', { maxlength: 200, value: t.catatan || '', placeholder: 'Misalnya: nomor kamar atau voucher dari ' + m.nama });
    var tgl = !t.id && A.isianTanggal('gym');
    var dlg = A.dialog(t.id ? 'Ubah tamu ' + m.nama : 'Tamu ' + m.nama, A.form([tgl,
      h('div.kotak-hasil', h('div.baris-hasil', h('span', 'Tarif kerja sama'), h('b', A.rp(t.id ? t.harga : m.tarifTamu) + ' / orang / hari')),
        h('p.redup', 'Tamu tidak membayar di kasir. Tarif ini ditagihkan ke ' + m.nama + ' (halaman Mitra Gym) dan tidak masuk laci.')),
      A.kolom('Nama tamu', nama, 'Wajib, untuk daftar tagihan ke mitra.'), A.kolom('Kategori', kat), A.kolom('Bukti / catatan (boleh kosong)', catatan)], 'Simpan', function () {
      var tanggal = tgl ? tgl.nilai() : undefined;
      return A.api('gymSimpan', { id: t.id, mitra: m.id, paket: p.id, kategori: kat.nilai(), nama: nama.value, catatan: catatan.value, tanggal: tanggal })
        .then(function () { dlg.close(); A.pesan(tanggal ? 'Tersimpan sebagai catatan susulan ' + A.tglPanjang(tanggal) + '.' : 'Tersimpan, ditagihkan ke ' + m.nama + '.'); segarkan(); });
    }));
  }

  // ---------- Tamu harian ----------
  function formTamu(d, kategori, t) {
    t = t || {};
    var p = d.paket.filter(satuHari)[0];
    var kat = A.pilihTombol('kategori', Object.keys(d.kategori).map(function (k) { return [k, d.kategori[k]]; }), t.kategori || kategori, hitung);
    var bayar = A.pilihTombol('bayar', BAYAR, t.id ? bayarDari(t) : 'tunai');
    var nama = h('input', { maxlength: 40, value: t.nama && t.nama !== 'Tamu' ? t.nama : '', autocomplete: 'off' });
    var catatan = h('input', { maxlength: 200, value: t.catatan || '' });
    var harga = h('p.total');
    var isianHarga = A.isianHarga(p.harga[t.kategori || kategori], t.id ? t.harga : undefined, t.alasanHarga);
    function hitung() { var n = p.harga[kat ? kat.nilai() : kategori]; harga.textContent = p.nama + ' · harga normal ' + A.rp(n); if (isianHarga) isianHarga.patokan(n); }
    hitung();
    var tgl = !t.id && A.isianTanggal('gym'); // catat susulan (tamu kemarin yang lupa dicatat)
    var dlg = A.dialog(t.id ? 'Ubah tamu harian' : 'Tamu harian', A.form([tgl, harga, A.kolom('Kategori', kat), isianHarga, A.kolom('Pembayaran', bayar),
      A.kolom('Nama (boleh kosong)', nama), A.kolom('Catatan (boleh kosong)', catatan)], 'Simpan', function () {
      var tanggal = tgl ? tgl.nilai() : undefined;
      return A.api('gymSimpan', Object.assign({ id: t.id, paket: p.id, kategori: kat.nilai(), nama: nama.value, catatan: catatan.value, tanggal: tanggal,
        harga: isianHarga.nilai(), alasanHarga: isianHarga.alasan() }, kirimBayar(bayar.nilai())))
        .then(function () { dlg.close(); A.pesan(tanggal ? 'Tersimpan sebagai catatan susulan ' + A.tglPanjang(tanggal) + '.' : 'Tersimpan.'); segarkan(); });
    }));
  }

  // ---------- Member: daftar atau perpanjang ----------
  function formMember(d, opsi) {
    opsi = opsi || {};
    var t = opsi.ubah || {}, hari = d.hariIni;
    var member = opsi.member || (t.memberId ? d.member.filter(function (m) { return m.id === t.memberId; })[0] : null);
    var paketMember = d.paket.filter(function (p) { return !satuHari(p); });
    var label = function (m) { return m.nama + (m.hp ? ' · ' + m.hp : '') + (m.aktif ? ' (aktif s.d. ' + tglPendek(m.sampai) + ')' : m.belumMulai ? ' (mulai ' + tglPendek(m.mulai) + ')' : ''); };
    var cari = h('input', { list: 'daftar-member', autocomplete: 'off', maxlength: 80, placeholder: 'Ketik nama member lama, atau nama baru' });
    var hp = h('input', { type: 'tel', maxlength: 20, autocomplete: 'off', value: member ? member.hp : '' });
    var kat = A.pilihTombol('kategori', Object.keys(d.kategori).map(function (k) { return [k, d.kategori[k]]; }), t.kategori || (member && member.kategori) || 'local', hitung);
    // Paket bersama mitra (pola 2) ikut di pilihan paket: harga paket bersama, bagian mitra dicatat otomatis
    var BUNDEL = [];
    (d.mitra || []).forEach(function (m) { (m.paket || []).forEach(function (b) {
      var gp = paketMember.filter(function (p) { return p.id === b.paket; })[0];
      if (gp) BUNDEL.push({ kunci: 'B:' + m.id + ':' + b.id, m: m, b: b, p: gp });
    }); });
    if (t.paketMitra && !BUNDEL.some(function (x) { return x.b.id === t.paketMitra; })) {
      var gp0 = paketMember.filter(function (p) { return p.id === t.paket; })[0];
      if (gp0) BUNDEL.push({ kunci: 'B:' + t.mitra + ':' + t.paketMitra, m: { id: t.mitra, nama: t.mitraNama }, b: { id: t.paketMitra, nama: t.paketNama, harga: t.hargaNormal, bagian: t.bagianMitra }, p: gp0 });
    }
    var awalPaket = t.paketMitra ? 'B:' + t.mitra + ':' + t.paketMitra : t.paket || (paketMember[paketMember.length - 1] || {}).id;
    // Ubah catatan lama yang paketnya sudah dihapus: paketnya tetap tertulis (tidak diganti diam-diam ke paket lain)
    var paketHilang = t.id && !t.paketMitra && !paketMember.some(function (p) { return p.id === t.paket; }) ? [[t.paket, t.paketNama + ' (sudah dihapus)']] : [];
    var paket = A.pilihan({ required: true }, paketHilang.concat(paketMember.map(function (p) { return [p.id, p.nama + ' (' + lamaPaket(p) + ')']; }))
      .concat(BUNDEL.map(function (x) { return [x.kunci, 'Paket bersama: ' + x.b.nama + ' · ' + x.m.nama + ' (' + lamaPaket(x.p) + ')']; })), awalPaket);
    var pilih = function () {
      var x = BUNDEL.filter(function (y) { return y.kunci === paket.value; })[0];
      return x ? { p: x.p, bundel: x } : { p: paketMember.filter(function (y) { return y.id === paket.value; })[0], bundel: null };
    };
    var hargaPaket = function () { var x = pilih(); return x.bundel ? Number(x.bundel.b.harga) : x.p ? x.p.harga[kat.nilai()] : 0; };
    var mulai = h('input', { type: 'date', required: true });
    var BATAS = A.user.batas || { bonusAdmin: 31, bonusStaff: 2 }, maksBonus = ADMIN_ROLE() ? BATAS.bonusAdmin : BATAS.bonusStaff;
    var bonus = h('input', { type: 'number', min: 0, max: maksBonus, inputmode: 'numeric', value: t.bonus || 0 });
    var alasan = h('input', { maxlength: 100, value: t.bonusAlasan || '' }), kolomAlasan = A.kolom('Alasan bonus', alasan);
    var bayar = A.pilihTombol('bayar', BAYAR, t.id ? bayarDari(t) : 'tunai');
    var catatan = h('input', { maxlength: 200, value: t.catatan || '' });
    var ringkas = h('div.kotak-hasil', { 'aria-live': 'polite' }), infoMember = h('p.redup');
    var isianHarga = null; // harga khusus (diisi setelah paket dipilih)
    var kolomBaru = h('div.kolom-grup', A.kolom('Nomor HP (boleh kosong)', hp));

    // Data yang diisi otomatis (HP, kategori, tanggal mulai) hanya diganti kalau member yang dikenali BERUBAH. Pencarian member lama di latar
    // yang selesai belakangan (atau saat Simpan) tidak boleh menimpa tanggal mulai yang sudah diketik (misalnya mulai tanggal 28).
    var memberTadi;
    function pilihMember() {
      member = d.member.filter(function (m) { return label(m) === cari.value || m.nama.toLowerCase() === cari.value.trim().toLowerCase(); })[0] || null;
      var ganti = member !== memberTadi; memberTadi = member;
      if (!ganti) { infoMember.textContent = member ? infoMember.textContent : (cari.value.trim() ? 'Member baru.' : ''); hitung(); return; }
      if (member) {
        infoMember.textContent = member.aktif ? 'Member lama, masih aktif ' + member.sisa + ' hari lagi. Paket baru menyambung setelah ' + tglPendek(member.sampai) + '.'
          : member.belumMulai ? 'Member lama, paketnya mulai ' + tglPendek(member.mulai) + ' sampai ' + tglPendek(member.sampai) + '. Paket baru menyambung setelah ' + tglPendek(member.sampai) + '.' : 'Member lama, paketnya sudah habis.';
        hp.value = member.hp || ''; kat.querySelector('input[value="' + member.kategori + '"]').checked = true;
      } else infoMember.textContent = cari.value.trim() ? 'Member baru.' : '';
      mulai.value = berlaku(member) ? geser(member.sampai, 1) : hari;
      hitung();
    }
    function hitung() {
      var pl = pilih(), p = pl.p;
      if (!p || !mulai.value) return;
      var b = Math.max(0, Number(bonus.value) || 0), akhir = geser(akhirPaket(mulai.value, p), b);
      kolomAlasan.hidden = !b; alasan.required = b > 0;
      if (isianHarga) isianHarga.patokan(hargaPaket());
      var hg = isianHarga ? isianHarga.nilai() : hargaPaket();
      A.ganti(ringkas, h('div.baris-hasil', h('span', 'Harga'), h('b', A.rp(hg) + (isianHarga && isianHarga.khusus() ? ' (harga khusus)' : ''))),
        h('div.baris-hasil', h('span', 'Berlaku'), h('b', tglPendek(mulai.value) + ' – ' + tglPendek(akhir))),
        h('div.baris-hasil', h('span', 'Lama'), h('b', lamaHari(mulai.value, akhir) + ' hari' + (b ? ' (termasuk bonus ' + b + ')' : ''))),
        pl.bundel && h('div.baris-hasil', h('span', 'Bagian ' + pl.bundel.m.nama), h('b', A.rp(pl.bundel.b.bagian))),
        pl.bundel && h('p.redup', 'Pelanggan membayar kita ' + A.rp(hg) + '. Bagian mitra dibayarkan lewat halaman Mitra Gym.'));
    }
    cari.addEventListener('change', pilihMember); cari.addEventListener('input', pilihMember);
    // Member lama (habis lebih dari setahun) tidak ikut dikirim ke HP: dicari di server saat nama diketik, supaya tidak terdaftar dua kali
    var daftarMember = h('datalist', { id: 'daftar-member' }, d.member.map(function (m) { return h('option', { value: label(m) }); }));
    var sudahDicari = {}, tunda = 0;
    // Pencarian per nama diingat sebagai janji: Simpan yang ditekan saat pencarian latar masih berjalan menunggu hasilnya,
    // supaya member lama tidak terdaftar dua kali kalau sinyal lambat
    function cariLama(q) {
      q = String(q || '').trim();
      var kunci = q.toLowerCase();
      if (q.length < 2) return Promise.resolve();
      if (sudahDicari[kunci]) return sudahDicari[kunci];
      return sudahDicari[kunci] = A.api('gymCariMember', { q: q }).then(function (r) {
        r.member.forEach(function (m) { if (!d.member.some(function (x) { return x.id === m.id; })) { d.member.push(m); daftarMember.append(h('option', { value: label(m) })); } });
        pilihMember();
      }, function () { delete sudahDicari[kunci]; });
    }
    cari.addEventListener('input', function () {
      clearTimeout(tunda);
      if (member || cari.value.trim().length < 3) return;
      tunda = setTimeout(function () { cariLama(cari.value); }, 350);
    });
    [paket, mulai].forEach(function (x) { x.addEventListener('change', hitung); }); bonus.addEventListener('input', hitung);

    var isian = [];
    if (member || t.id) {
      isian.push(h('div.member-pilih', h('b', member ? member.nama : t.nama), member && member.hp && h('span.redup', member.hp)));
      mulai.value = t.mulai || (berlaku(member) ? geser(member.sampai, 1) : hari);
    } else {
      isian.push(A.kolom('Nama member', cari), daftarMember, infoMember, kolomBaru);
      mulai.value = hari;
    }
    if (member && !t.id && member.aktif) isian.push(h('p.redup', 'Masih aktif ' + member.sisa + ' hari lagi. Paket baru menyambung setelah ' + tglPendek(member.sampai) + '.'));
    if (member && !t.id && member.belumMulai) isian.push(h('p.redup', 'Paketnya mulai ' + tglPendek(member.mulai) + ' sampai ' + tglPendek(member.sampai) + '. Paket baru menyambung setelah ' + tglPendek(member.sampai) + '.'));
    isianHarga = A.isianHarga(hargaPaket(), t.id ? t.harga : undefined, t.alasanHarga, function () { hitung(); });
    isian.push(A.kolom('Kategori', kat), A.kolom('Paket', paket), isianHarga, A.kolom('Tanggal mulai', mulai),
      A.kolom('Bonus hari', bonus, ADMIN_ROLE() ? 'Admin bisa memberi sampai ' + maksBonus + ' hari.' : 'Staff paling banyak ' + maksBonus + ' hari. Lebih dari itu minta admin.'), kolomAlasan,
      ringkas, A.kolom('Pembayaran', bayar), A.kolom('Catatan (boleh kosong)', catatan));
    var tglBayar = !t.id && A.isianTanggal('gym'); // tanggal pembayaran (catat susulan); masa aktif tetap dari Tanggal mulai
    if (tglBayar) { tglBayar.querySelector('span').textContent = 'Tanggal pembayaran'; isian.push(tglBayar); }
    hitung();

    var dlg = A.dialog(t.id ? 'Ubah paket member' : member ? 'Perpanjang: ' + member.nama : 'Daftar member', A.form(isian, 'Simpan', function () {
      if (!member && !t.id && !cari.value.trim()) throw new Error('Isi nama member.');
      // Member baru: pastikan namanya bukan member lama yang belum dimuat (kalau ada, data lamanya yang dipakai)
      if (!member && !t.id) {
        var nama0 = cari.value.trim();
        return cariLama(nama0).then(function () {
          if (member) throw new Error(member.nama + ' sudah terdaftar sebagai member' + (member.nomor ? ' No. ' + member.nomor : '') + '. Data member lama dipakai; periksa lalu tekan Simpan lagi.');
          return simpanMember();
        });
      }
      return simpanMember();
    }));
    function simpanMember() {
      var pl = pilih();
      var kirim = Object.assign({ id: t.id, memberId: member ? member.id : '', nama: member ? '' : cari.value.trim(), hp: hp.value, kategori: kat.nilai(), paket: pl.p ? pl.p.id : paket.value,
        mitra: pl.bundel ? pl.bundel.m.id : '', paketMitra: pl.bundel ? pl.bundel.b.id : '',
        mulai: mulai.value, bonus: Number(bonus.value) || 0, bonusAlasan: alasan.value, catatan: catatan.value, tanggal: tglBayar ? tglBayar.nilai() : undefined,
        harga: isianHarga.nilai(), alasanHarga: isianHarga.alasan() }, kirimBayar(bayar.nilai()));
      return A.api('gymSimpan', kirim).then(function (r) {
        dlg.close(); A.pesan('Tersimpan. Berlaku sampai ' + tglPendek(r.sampai) + '.'); segarkan();
      });
    }
    dlg.classList.add('lebar');
  }

  function lunaskan(t) {
    var bayar = A.pilihTombol('lunas', BAYAR.slice(0, 2), 'tunai');
    var dlg = A.dialog('Tandai lunas', A.form([h('p', t.paketNama + ' · ' + t.nama + ' · ' + A.rp(t.harga)), h('p.redup', 'Dicatat ' + A.tglPanjang(t.tanggal) + ' oleh ' + t.olehNama),
      A.kolom('Dibayar dengan', bayar)], 'Tandai lunas', function () {
      return A.api('gymLunas', { id: t.id, metode: bayar.nilai() }).then(function () { dlg.close(); A.pesan('Sudah lunas.'); segarkan(); });
    }));
  }

  function hapusKunjungan(t) {
    A.yakin('Hapus catatan?', t.paketNama + ' · ' + t.nama + ' · ' + A.rp(t.harga) + ' akan dihapus.', 'Hapus', true).then(function (ya) {
      if (ya) A.api('gymHapus', { id: t.id }).then(function () { A.pesan('Dihapus.'); segarkan(); }, function (e) { A.pesan(e.message, true); });
    });
  }

  /** Kwitansi WhatsApp. Kategori Foreigner mendapat versi Inggris. */
  function kwitansiGym(t) {
    var en = t.kategori === 'foreigner', garis = '------------------------';
    return ['*The Central Gym*', (en ? 'RECEIPT · ' : 'KWITANSI · ') + A.tglPanjang(t.tanggal), garis,
      (en ? 'Name: ' : 'Nama: ') + t.nama, (en ? 'Package: ' : 'Paket: ') + t.paketNama + ' (' + t.kategoriNama + ')',
      t.memberId ? (en ? 'Valid: ' : 'Berlaku: ') + tglPendek(t.mulai) + ' – ' + tglPendek(t.sampai) + (t.bonus ? (en ? ' (incl. ' + t.bonus + ' bonus day/s)' : ' (termasuk bonus ' + t.bonus + ' hari)') : '') : null,
      (en ? 'Amount: ' : 'Jumlah: ') + A.rp(t.harga), (en ? 'Payment: ' : 'Pembayaran: ') + (t.metode === 'tf' ? (en ? 'Transfer / QRIS' : 'Transfer / QRIS') : (en ? 'Cash' : 'Tunai')),
      garis, en ? 'Thank you, see you at the gym!' : 'Terima kasih, sampai jumpa lagi!'].filter(function (x) { return x !== null; }).join('\n');
  }
  // Member yang paketnya sudah dibayar tapi mulainya nanti: belum boleh masuk, tapi masa aktifnya sudah ada (perpanjangan menyambung)
  var berlaku = function (m) { return !!m && (m.aktif || m.belumMulai); };
  var teksBelum = function (m) { return 'Belum mulai · mulai ' + tglPendek(m.mulai) + ', ' + m.sisa + ' hari'; };
  function pengingatGym(m) {
    var en = m.kategori === 'foreigner';
    if (m.belumMulai) return en ? 'Hi ' + m.nama + ', this is The Central Gym. Your membership starts on ' + tglPendek(m.mulai) + ' and ends on ' + tglPendek(m.sampai) + '. See you at the gym!'
      : 'Halo ' + m.nama + ', dari The Central Gym. Masa aktif member Anda mulai ' + tglPendek(m.mulai) + ' sampai ' + tglPendek(m.sampai) + '. Sampai jumpa di gym!';
    if (en) return 'Hi ' + m.nama + ', this is The Central Gym. ' + (m.aktif ? 'Your membership ends on ' + tglPendek(m.sampai) + ' (' + m.sisa + ' day/s left).' : 'Your membership ended on ' + tglPendek(m.sampai) + '.') + ' Would you like to renew? We would love to see you again!';
    return 'Halo ' + m.nama + ', dari The Central Gym. ' + (m.aktif ? 'Masa aktif member Anda berakhir ' + tglPendek(m.sampai) + ' (sisa ' + m.sisa + ' hari).' : 'Masa aktif member Anda sudah berakhir ' + tglPendek(m.sampai) + '.') + ' Mau diperpanjang? Kami tunggu kedatangannya.';
  }

  // ---------- Kartu member ----------
  // Digital (dikirim lewat WhatsApp setiap daftar/perpanjang, berisi masa berlaku) dan permanen (dicetak sekali, tanpa tanggal).
  var tglKartu = function (t, en) { return t ? new Date(t + 'T00:00:00Z').toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-'; };
  // Member Foreigner dan KITAS/KITAB menerima kartu dan pesan berbahasa Inggris; Local berbahasa Indonesia
  var kartuInggris = function (m) { return !!m.kategori && m.kategori !== 'local'; };
  // Isi QR kartu: kode yang hanya dimengerti aplikasi ini, BUKAN alamat aplikasi. Google Lens dan pemindai lain
  // hanya menampilkan teks "TCGYM:0001", jadi alamat aplikasi tidak tersebar lewat kartu member.
  var KODE_QR = 'TCGYM:';
  var isiQrKartu = A.isiQrKartu = function (nomor) { return KODE_QR + nomor; };
  // Logo The Central Gym (lingkaran, latar transparan), dimuat sekali saat kartu pertama digambar
  var logoGym = null, logoGymSiap = null;
  function siapLogoGym() {
    if (!logoGymSiap) {
      logoGym = new Image(); logoGym.src = 'img/logo-gym.png?v=1';
      logoGymSiap = (logoGym.decode ? logoGym.decode() : new Promise(function (ok, gagal) { logoGym.onload = ok; logoGym.onerror = gagal; })).then(function () { return logoGym; }, function () { return null; });
    }
    return logoGymSiap;
  }
  function gambarKartu(m, digital) {
    var W = 1012, H = 638, k = document.createElement('canvas'); k.width = W; k.height = H;
    lukisKartu(k, m, digital);
    // Logo belum termuat: gambar ulang begitu siap (kartu yang tampil ikut diperbarui)
    if (!(logoGym && logoGym.complete && logoGym.naturalWidth)) siapLogoGym().then(function (img) { if (img) lukisKartu(k, m, digital); });
    return k;
  }
  function lukisKartu(k, m, digital) {
    var W = k.width, H = k.height;
    var c = k.getContext('2d'), F = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    c.clearRect(0, 0, W, H);
    var g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0d0c0a'); g.addColorStop(1, '#2b2516');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(227,189,69,.08)'; c.lineWidth = 2;
    for (var i = -H; i < W; i += 46) { c.beginPath(); c.moveTo(i, H); c.lineTo(i + H, 0); c.stroke(); }
    c.fillStyle = '#e3bd45'; c.fillRect(0, 0, 16, H);
    var teks = function (t, x, y, ukuran, warna, tebal, rata) { c.font = (tebal ? '700 ' : '400 ') + ukuran + 'px ' + F; c.fillStyle = warna; c.textAlign = rata || 'left'; c.fillText(t, x, y); };
    var pas = function (t, ukuran, lebar, tebal) { c.font = (tebal ? '700 ' : '400 ') + ukuran + 'px ' + F; while (t.length > 3 && c.measureText(t).width > lebar) t = t.slice(0, -2).trim() + '…'; return t; };
    // Kepala kartu: logo bulat dengan cincin emas tipis, garis pemisah, lalu MEMBER dan lokasi
    var LX = 60, LY = 34, LD = 184, LR = LD / 2;
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 18; c.fillStyle = '#000'; c.beginPath(); c.arc(LX + LR, LY + LR, LR, 0, Math.PI * 2); c.fill(); c.restore();
    if (logoGym && logoGym.complete && logoGym.naturalWidth) {
      c.save(); c.beginPath(); c.arc(LX + LR, LY + LR, LR - 1, 0, Math.PI * 2); c.clip(); c.drawImage(logoGym, LX, LY, LD, LD); c.restore();
    } else teks('THE CENTRAL GYM', LX + LR, LY + LR + 8, 22, '#d9d4c7', true, 'center');
    var cincin = c.createLinearGradient(LX, LY, LX + LD, LY + LD); cincin.addColorStop(0, '#f3d77a'); cincin.addColorStop(.5, '#b8902f'); cincin.addColorStop(1, '#f3d77a');
    c.strokeStyle = cincin; c.lineWidth = 3; c.beginPath(); c.arc(LX + LR, LY + LR, LR + 6, 0, Math.PI * 2); c.stroke();
    var TX = LX + LD + 44;
    c.fillStyle = 'rgba(227,189,69,.55)'; c.fillRect(TX - 22, LY + 46, 2, LD - 92);
    teks(digital ? 'M E M B E R' : 'M E M B E R   C A R D', TX, LY + LR - 6, 30, '#e3bd45', true);
    teks('K U T A  ·  L O M B O K', TX, LY + LR + 34, 20, '#cfc6ae', false);
    var nm = m.nama.toUpperCase(), un = 58;
    c.font = '700 ' + un + 'px ' + F; while (un > 40 && c.measureText(nm).width > 560) { un -= 2; c.font = '700 ' + un + 'px ' + F; }
    teks(pas(nm, un, 560, true), 64, 292, un, '#ffffff', true);
    teks('No. ' + (m.nomor || '-'), 66, 352, 40, '#e3bd45', true);
    var en = kartuInggris(m);
    var baris = digital ? [[en ? 'Package' : 'Paket', (m.paket || '-') + ' · ' + (m.kategoriNama || '')], [en ? 'Start' : 'Mulai', tglKartu(m.mulai, en)], [en ? 'Valid until' : 'Berlaku s.d.', tglKartu(m.sampai, en)]]
      : [[en ? 'Category' : 'Kategori', m.kategoriNama || '-'], ['', en ? 'Personal card, not transferable.' : 'Kartu pribadi, tidak dapat dipinjamkan.'], ['', en ? 'Validity is checked at reception.' : 'Masa berlaku dicek di resepsionis.']];
    baris.forEach(function (b, j) {
      var y = 440 + j * 48;
      if (b[0]) { teks(b[0], 66, y, 26, '#a79f8b'); teks(pas(b[1], 28, 360, j === 2 && digital), 250, y, 28, j === 2 && digital ? '#e3bd45' : '#ece6d6', j === 2 && digital); }
      else teks(b[1], 66, y, 24, '#a79f8b');
    });
    // Kode QR: dipindai dengan kamera HP staff, membuka data member di aplikasi
    var mat = QR.matriks(isiQrKartu(m.nomor)), n = mat.length, kotak = 270, x0 = W - 60 - kotak, y0 = 210, s = Math.floor((kotak - 24) / n), tepi = (kotak - s * n) / 2;
    c.fillStyle = '#ffffff'; c.beginPath(); if (c.roundRect) c.roundRect(x0, y0, kotak, kotak, 18); else c.rect(x0, y0, kotak, kotak); c.fill();
    c.fillStyle = '#000000';
    mat.forEach(function (r, y) { r.forEach(function (v, x) { if (v) c.fillRect(x0 + tepi + x * s, y0 + tepi + y * s, s, s); }); });
    teks(en ? 'Scan to check membership' : 'Pindai untuk cek member', x0 + kotak / 2, y0 + kotak + 38, 20, '#a79f8b', false, 'center');
    k.setAttribute('role', 'img'); k.setAttribute('aria-label', 'Kartu member ' + m.nama + ', nomor ' + m.nomor);
    return k;
  }
  function cetakKartu(m) {
    A.tunggu(function () { return siapLogoGym().then(function () { return cetakKartuSiap(m); }); });
  }
  function cetakKartuSiap(m) {
    return new Promise(function (siap) { gambarKartu(m, false).toBlob(function (b) {
      var url = URL.createObjectURL(b), lama = document.getElementById('cetak-formulir');
      if (lama) lama.remove();
      var lembar = h('div.lembar-kartu', { id: 'cetak-formulir' }, h('img', { src: url, alt: 'Kartu member ' + m.nama }), h('p', 'Potong mengikuti garis, lalu laminasi. Kartu ini dipakai terus; perpanjangan cukup dicatat di aplikasi.'));
      document.body.append(lembar); document.body.classList.add('mencetak');
      var selesai = function () { document.body.classList.remove('mencetak'); lembar.remove(); URL.revokeObjectURL(url); window.removeEventListener('afterprint', selesai); };
      window.addEventListener('afterprint', selesai);
      setTimeout(function () { window.print(); siap(); }, 200);
    }); });
  }
  function kartuMember(m) {
    if (!m.nomor) { A.pesan('Member ini belum punya nomor. Minta admin menjalankan setup sekali.', true); return; }
    var kanvas = gambarKartu(m, true);
    var pesanWa = kartuInggris(m)
      ? 'Hi ' + m.nama + ', here is your The Central Gym membership card. No. ' + m.nomor + ', valid until ' + tglKartu(m.sampai, true) + '. Please show this card when you visit. Thank you!'
      : 'Halo ' + m.nama + ', ini kartu member The Central Gym Anda. No. ' + m.nomor + ', berlaku sampai ' + tglKartu(m.sampai) + '. Tunjukkan kartu ini saat datang. Terima kasih!';
    var dlg = A.dialog('Kartu member ' + m.nama, h('div.kartu-dialog', h('div.kartu-pratinjau', kanvas),
      h('p.redup', 'Kartu digital berisi masa berlaku terbaru. Kirim ke member setiap daftar atau perpanjang, jadi tidak perlu mencetak kartu baru.'),
      h('button.utama.lebar', { type: 'button', onclick: function () {
        A.tunggu(function () { return siapLogoGym().then(function () { return new Promise(function (ok) { kanvas.toBlob(function (b) { A.bagikanBerkas(b, 'Kartu-member-' + m.nomor + '.png', pesanWa); ok(); }); }); }); });
      } }, 'Kirim kartu (WhatsApp, dll.)'),
      h('div.tombol-dua', h('button', { type: 'button', onclick: function () { cetakKartu(m); } }, 'Cetak kartu permanen'),
        m.hp ? A.tombolWa('Kirim teks saja', m.hp, function () { return pesanWa; }) : h('span'))));
    dlg.classList.add('lebar');
  }
  A.kartuMember = kartuMember;
  var dataKartu = function (t, d) {
    var m = ((d && d.member) || []).filter(function (x) { return x.id === t.memberId; })[0] || {};
    return { nama: t.nama, nomor: m.nomor || '', kategori: m.kategori || t.kategori, kategoriNama: t.kategoriNama, paket: t.paketNama, mulai: t.mulai, sampai: m.sampai || t.sampai, hp: m.hp || '' };
  };

  function barisKunjungan(t, d, opsi) {
    opsi = opsi || {};
    var hp = opsi.hp || (d && t.memberId ? ((d.member || []).filter(function (m) { return m.id === t.memberId; })[0] || {}).hp : '');
    return h('li.catatan',
      h('div', h('b', opsi.tanpaNama ? t.paketNama : t.nama), h('span', opsi.tanpaNama ? t.kategoriNama : t.paketNama + ' · ' + t.kategoriNama),
        t.memberId && h('span', tglPendek(t.mulai) + ' – ' + tglPendek(t.sampai) + (t.bonus ? ' · bonus ' + t.bonus + ' hari (' + t.bonusAlasan + ')' : '')),
        t.alasanHarga && h('span.tanda-harga', 'Harga khusus (normal ' + A.rp(t.hargaNormal) + '): ' + t.alasanHarga),
        t.mitra && h('span.tanda-mitra', t.bagianMitra ? 'Paket bersama ' + t.mitraNama + ' · bagian mitra ' + A.rp(t.bagianMitra) : 'Tamu ' + t.mitraNama + (t.status === 'lunas' ? ' · sudah dibayar mitra' : ' · ditagihkan ke mitra')),
        t.catatan && h('span.redup', t.catatan),
        h('span.redup', (opsi.tanggal ? A.tglPanjang(t.tanggal) + ' · ' : A.jam(t.dibuat) + ' · ') + t.olehNama)),
      h('div.kanan', h('b.nominal' + (t.status === 'belum' ? '.minus' : t.status === 'mitra' ? '.tagih' : '.plus'), A.rp(t.harga)), h('span.redup', labelBayar(t)),
        h('div.aksi',
          t.status === 'belum' && h('button.utama', { type: 'button', onclick: function () { lunaskan(t); } }, 'Lunas'),
          t.status === 'lunas' && !tamuMitra(t) && A.tombolWa('Kwitansi', hp, function () { return kwitansiGym(t); }),
          d && t.memberId && h('button', { type: 'button', onclick: function () { kartuMember(dataKartu(t, d)); } }, 'Kartu'),
          d && t.bolehUbah && !terkunciMitra(t) && h('button', { type: 'button', onclick: function () { if (t.memberId) formMember(d, { ubah: t }); else if (tamuMitra(t)) formTamuMitra(d, mitraDari(d, t), t); else formTamu(d, t.kategori, t); } }, 'Ubah'),
          d && t.bolehUbah && !terkunciMitra(t) && h('button', { type: 'button', onclick: function () { hapusKunjungan(t); } }, 'Hapus'))));
  }

  // ---------- Kasir gym ----------
  var teksKunjungan = function (t) { return [t.nama, t.kategoriNama, t.paketNama, t.hp, t.harga, A.rp(t.harga), t.olehNama, t.catatan, t.tanggal].join(' '); };
  P.gym = { nama: 'Kasir Gym', label: 'Kasir tamu & member', grup: GRUP, urut: 20, role: GYM, isi: function () {
    return A.api('gymHariIni').then(function (d) {
      var p1 = d.paket.filter(satuHari)[0], lunas = d.kunjungan.filter(function (k) { return k.status === 'lunas'; });
      var tunai = lunas.filter(function (k) { return k.metode === 'tunai'; }).reduce(function (a, k) { return a + k.harga; }, 0)
        + d.penjualan.filter(function (n) { return n.metode === 'tunai'; }).reduce(function (a, n) { return a + n.total; }, 0);
      var tf = lunas.filter(function (k) { return k.metode === 'tf'; }).reduce(function (a, k) { return a + k.harga; }, 0)
        + d.penjualan.filter(function (n) { return n.metode === 'tf'; }).reduce(function (a, n) { return a + n.total; }, 0);
      var tamu = d.kunjungan.filter(function (k) { return !k.memberId; }).length, mitraHari = d.kunjungan.filter(function (k) { return k.status === 'mitra'; });
      return h('div.gym',
        h('section.ringkas-kas',
          h('div.ringkas-kas-isi', h('p', 'Pendapatan hari ini'), h('p.besar', A.rp(tunai + tf)),
            h('div.kas-pecah', h('span', 'Tunai ', h('b', A.rp(tunai))), h('span', 'Transfer/QRIS ', h('b', A.rp(tf)))),
            h('p.redup', tamu + ' tamu harian · ' + (d.kunjungan.length - tamu) + ' paket member' + (d.belum.length ? ' · ' + d.belum.length + ' belum bayar' : '') +
              (mitraHari.length ? ' · ' + mitraHari.length + ' tamu mitra (' + A.rp(mitraHari.reduce(function (a, k) { return a + k.harga; }, 0)) + ' ditagihkan)' : ''))),
          d.admin && h('button.tutup-di-kas', { type: 'button', onclick: function () { A.buka('gymTutup'); } }, A.ikon('kunci'), 'Tutup kasir gym')),
        h('div.gym-masuk',
          h('section.kartu-kasir', h('h2', A.ikon('kasir'), 'Tamu harian', p1 && h('small', p1.nama)),
            p1 ? h('div.tombol-tamu', Object.keys(d.kategori).map(function (k) {
              return h('button', { type: 'button', onclick: function () { formTamu(d, k); } }, h('span', d.kategori[k]), h('b', A.rp(p1.harga[k])));
            })) : h('p.galat', 'Paket 1 hari belum diatur.'),
            p1 && (d.mitra || []).some(function (m) { return m.tarifTamu > 0; }) && h('div.tamu-mitra', h('p.redup', 'Tamu mitra (dibayar mitranya):'),
              h('div.tombol-tamu', (d.mitra || []).filter(function (m) { return m.tarifTamu > 0; }).map(function (m) {
                return h('button', { type: 'button', onclick: function () { formTamuMitra(d, m); } }, h('span', m.nama), h('b', A.rp(m.tarifTamu)));
              })))),
          h('section.kartu-kasir', h('h2', A.ikon('orang'), 'Member'),
            h('button.utama.lebar', { type: 'button', onclick: function () { formMember(d); } }, 'Daftar / perpanjang member'),
            h('button.polos', { type: 'button', onclick: function () { A.buka('gymMember'); } }, 'Lihat daftar member ›'))),
        d.belum.length > 0 && h('section.belum-bayar', h('h2.subjudul', 'Belum bayar (' + d.belum.length + ')'), A.daftarCari({ data: d.belum, kelas: 'ul.daftar.catatan-daftar', per: 5,
          cari: teksKunjungan, placeholder: 'Cari nama', baris: function (t) { return barisKunjungan(t, d, { tanggal: true }); } })),
        d.kas.length > 0 && h('section', h('h2.subjudul', 'Pengeluaran kas (belum tutup kasir)'), A.daftarKas(d.kas)),
        h('div.judul-dengan-aksi', h('h2.subjudul', 'Catatan hari ini (' + d.kunjungan.length + ')'),
          h('button', { type: 'button', onclick: function () { A.formKas({ lokasi: 'gym', unit: 'gym', barangGym: d.barang.filter(function (b) { return b.pakaiStok !== false; }) }); } }, 'Pengeluaran kas')),
        A.daftarCari({ data: d.kunjungan, kelas: 'ul.daftar.catatan-daftar', per: 15, cari: teksKunjungan, placeholder: 'Cari nama, paket, nominal',
          kosong: 'Belum ada tamu hari ini.', baris: function (t) { return barisKunjungan(t, d); } }),
        // Dicatat hari ini untuk tanggal sebelumnya: masuk tutup kasir tanggal itu, bukan hari ini
        (d.susulan || []).length > 0 && h('section.daftar-susulan', h('h2.subjudul', 'Dicatat susulan hari ini (' + d.susulan.length + ')'),
          h('p.redup', 'Masuk tutup kasir gym tanggal masing-masing, tidak dihitung di pendapatan hari ini.'),
          h('ul.daftar.catatan-daftar', d.susulan.map(function (x) {
            return h('li.catatan', h('div', h('b', x.teks), h('span.redup', (x.jenis === 'minuman' ? 'Minuman' : 'Tamu/member') + ' · ' + A.jam(x.dibuat) + ' · ' + x.olehNama),
              h('span.tanda.susulan', 'Susulan ' + A.tglPendek(x.tanggal))), h('div.kanan', h('b.nominal', A.rp(x.jumlah)), h('span.redup', x.metode === 'tf' ? 'transfer/QRIS' : x.metode === 'tunai' ? 'tunai' : 'belum bayar')));
          }))));
    });
  } };

  // ---------- Member ----------
  function detailMember(m, d) {
    var nama = h('input', { required: true, maxlength: 40, value: m.nama }), hp = h('input', { type: 'tel', maxlength: 20, value: m.hp || '' });
    var catatan = h('input', { maxlength: 200, value: m.catatan || '' });
    var akhir = (m.riwayat || [])[0] || {};
    var dlg = A.dialog(m.nama, h('div.member-detail',
      h('div.status-member.' + (m.belumMulai ? 'lebih' : m.aktif ? (m.sisa <= 3 ? 'lebih' : 'pas') : 'kurang'),
        h('p.hasil-kas.' + (m.belumMulai ? 'lebih' : m.aktif ? (m.sisa <= 3 ? 'lebih' : 'pas') : 'kurang'), m.belumMulai ? teksBelum(m) : m.aktif ? 'Aktif, sisa ' + m.sisa + ' hari' : 'Sudah habis'),
        m.sampai && h('span', m.belumMulai ? 'Berlaku ' + A.tglPanjang(m.mulai) + ' sampai ' + A.tglPanjang(m.sampai) : (m.aktif ? 'Berlaku sampai ' : 'Habis ') + A.tglPanjang(m.sampai))),
      h('div.info-member',
        h('div.baris-hasil', h('span', 'Nomor member'), h('b', m.nomor || '-')),
        h('div.baris-hasil', h('span', 'Kategori'), h('b', m.kategoriNama)),
        h('div.baris-hasil', h('span', 'Paket terakhir'), h('b', akhir.paketNama || '-')),
        h('div.baris-hasil', h('span', 'Nomor HP'), h('b', m.hp || '-'))),
      h('div.aksi-member',
        h('button.utama', { type: 'button', onclick: function () {
          dlg.close(); A.tunggu(function () { return A.api('gymHariIni').then(function (x) { formMember(x, { member: x.member.filter(function (y) { return y.id === m.id; })[0] || m }); }); }); // member lama: tidak ada di daftar ringkas
        } }, 'Perpanjang'),
        h('button', { type: 'button', onclick: function () {
          kartuMember({ nama: m.nama, nomor: m.nomor, kategori: m.kategori, kategoriNama: m.kategoriNama, paket: akhir.paketNama, mulai: akhir.mulai, sampai: m.sampai, hp: m.hp });
        } }, 'Kartu member'),
        m.hp && A.tombolWa(m.aktif && m.sisa > 3 ? 'WhatsApp' : 'Ingatkan', m.hp, function () { return m.aktif && m.sisa > 3 ? 'Halo ' + m.nama + ', ' : pengingatGym(m); })),
      h('h3', 'Riwayat paket (' + (m.riwayat || []).length + ')'),
      A.daftarCari({ data: m.riwayat, kelas: 'ul.daftar.catatan-daftar', per: 5, kosong: 'Riwayat lama sudah diarsip.', baris: function (t) {
        var li = barisKunjungan(t, null, { tanggal: true, hp: m.hp, tanpaNama: true });
        // Ubah / hapus paket dari sini juga (misalnya tanggal mulai salah), dengan aturan yang sama seperti di Kasir Gym
        if (t.bolehUbah && !terkunciMitra(t)) li.querySelector('.aksi').append(
          h('button', { type: 'button', onclick: function () {
            dlg.close(); A.tunggu(function () { return A.api('gymHariIni').then(function (x) { formMember(x, { ubah: t }); }); });
          } }, 'Ubah'),
          h('button', { type: 'button', onclick: function () { dlg.close(); hapusKunjungan(t); } }, 'Hapus'));
        return li;
      } }),
      h('details', h('summary', 'Ubah data member'), A.form([A.kolom('Nama', nama), A.kolom('Nomor HP', hp), A.kolom('Catatan', catatan)], 'Simpan', function () {
        return A.api('gymUbahMember', { id: m.id, nama: nama.value, hp: hp.value, catatan: catatan.value }).then(function () { dlg.close(); A.pesan('Tersimpan.'); segarkan(); });
      }))));
    dlg.classList.add('lebar');
  }

  P.gymMember = { nama: 'Member Gym', label: 'Daftar member', grup: GRUP, urut: 23, role: GYM, isi: function () {
    return A.api('gymMember').then(function (d) {
      var item = function (m) {
        var inisial = m.nama.split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
        return h('li.klik.member-baris', { tabindex: 0, role: 'button', onclick: function () { detailMember(m, d); }, onkeydown: function (e) { if (e.key === 'Enter') detailMember(m, d); } },
          h('span.avatar.k-' + m.kategori, { 'aria-hidden': 'true' }, inisial),
          h('div.member-info', h('b', m.nama, m.nomor && h('span.no-member', 'No. ' + m.nomor)), h('span.redup', m.kategoriNama + (m.hp ? ' · ' + m.hp : '')),
            m.sampai && h('span.redup', m.belumMulai ? tglPendek(m.mulai) + ' – ' + tglPendek(m.sampai) : (m.aktif ? 's.d. ' : 'habis ') + tglPendek(m.sampai))),
          h('div.kanan', h('span.tanda.' + (m.belumMulai ? 'awas' : !m.aktif ? '' : m.sisa <= 3 ? 'awas' : 'baik'), m.belumMulai ? 'mulai ' + tglPendek(m.mulai) : m.aktif ? 'sisa ' + m.sisa + ' hari' : 'Habis'),
            m.hp && ((m.aktif && m.sisa <= 3) || (!m.aktif && m.sampai && m.sampai >= baruHabis)) && A.tombolWa('Ingatkan', m.hp, function () { return pengingatGym(m); })));
      };
      var baruHabis = new Date(Date.parse(d.hariIni + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10); // habis dalam 7 hari terakhir
      var belumMulai = d.member.filter(function (m) { return m.belumMulai; }).length;
      var aktif = d.member.filter(berlaku), segera = d.member.filter(function (m) { return m.aktif && m.sisa <= 3; }); // tab Aktif: termasuk yang belum mulai
      var tab = A.pilihTombol('member-tab', [['aktif', 'Aktif (' + aktif.length + ')'], ['segera', 'Hampir habis (' + segera.length + ')'], ['habis', 'Sudah habis (' + (d.member.length - aktif.length) + ')']],
        'aktif', function () { daftar.segarkan(); });
      tab.classList.add('pil');
      // Dibuka dari kode QR kartu member: langsung cari nomornya, pilih tab yang berisi member itu, dan buka detailnya
      var awal = A.cariMemberAwal || ''; A.cariMemberAwal = '';
      var dariKartu = awal && d.member.filter(function (m) { return m.nomor === awal; })[0];
      if (dariKartu) { tab.querySelector('input[value="' + (!berlaku(dariKartu) ? 'habis' : dariKartu.aktif && dariKartu.sisa <= 3 ? 'segera' : 'aktif') + '"]').checked = true; setTimeout(function () { detailMember(dariKartu, d); }, 0); }
      else if (awal) {
        // Kartu member lama (habis lebih dari setahun): dicari di server
        A.api('gymCariMember', { q: awal }).then(function (r) {
          var bersih = function (x) { return String(x || '').replace(/^0+/, ''); }, m = r.member.filter(function (x) { return bersih(x.nomor) === bersih(awal); })[0];
          if (m) detailMember(m, d); else A.pesan('Member No. ' + awal + ' tidak ditemukan.', true);
        }, function (e) { A.pesan(e.message, true); });
      }
      // Member lama tidak dikirim ke HP (daftar tetap ringan bertahun-tahun); dicari di server lewat nama, nomor, atau HP
      var kotakLama = null;
      if (d.memberLama > 0) {
        var qLama = h('input', { maxlength: 40, autocomplete: 'off', placeholder: 'Nama, nomor member, atau HP' }), hasilLama = h('div.hasil-lama', { 'aria-live': 'polite' });
        kotakLama = h('section.member-lama', h('h2.subjudul', 'Member lama'),
          h('p.redup', d.memberLama + ' member yang masa aktifnya habis lebih dari setahun tidak ditampilkan di atas. Cari di sini kalau mereka datang lagi.'),
          A.form([A.kolom('Cari member lama', qLama)], 'Cari', function () {
            return A.api('gymCariMember', { q: qLama.value }).then(function (r) {
              A.ganti(hasilLama, r.member.length ? h('ul.daftar.member-daftar', r.member.map(item)) : h('p.redup', 'Tidak ada member yang cocok dengan "' + qLama.value.trim() + '".'));
            });
          }), hasilLama);
      }
      var daftar = A.daftarCari({ data: d.member, per: 15, alat: tab, awal: awal, placeholder: 'Cari nama, nomor member, atau HP', cari: function (m) { return m.nama + ' ' + (m.nomor || '') + ' ' + (m.hp || '') + ' ' + (m.hp || '').replace(/\D/g, ''); },
        saring: function (m) { var t = tab.nilai(); return t === 'habis' ? !berlaku(m) : t === 'segera' ? m.aktif && m.sisa <= 3 : berlaku(m); },
        baris: item, kosong: 'Tidak ada member di sini.' });
      return h('div.sempit.halaman-member',
        h('div.member-atas', h('div.member-ringkas', h('b', String(aktif.length - belumMulai)), h('span', 'member aktif'), belumMulai > 0 && h('span.tanda', belumMulai + ' belum mulai'), segera.length > 0 && h('span.tanda.awas', segera.length + ' hampir habis')),
          h('div.member-tombol', h('button.scan-kartu', { type: 'button', onclick: function () { A.buka('gymScan'); } }, A.ikon('pindai'), 'Scan kartu'),
            h('button.utama', { type: 'button', onclick: function () { A.tunggu(function () { return A.api('gymHariIni').then(function (x) { formMember(x); }); }); } }, '+ Daftar member baru'))),
        daftar, kotakLama);
    });
  } };

  // ---------- Kasir minuman ----------
  P.gymMinuman = { nama: 'Kasir Minuman', label: 'Kasir minuman', grup: GRUP, urut: 21, role: GYM, isi: function () {
    return A.api('gymHariIni').then(function (d) {
      var keranjang = {}, isiKeranjang = h('div.keranjang'), tombol = {};
      // Di HP: bilah ringkas keranjang yang selalu terlihat di bawah layar
      var barJumlah = h('span'), barTotal = h('b'), kartuKasir = null;
      var bar = h('div.bar-keranjang', { hidden: true, role: 'status' }, h('div', barJumlah, barTotal),
        h('button.utama', { type: 'button', onclick: function () { if (kartuKasir) kartuKasir.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 'Lanjut bayar ›'));
      var bayar = A.pilihTombol('bayar-minuman', BAYAR.slice(0, 2), 'tunai');
      // Pilihan jual: satuan dasar, dan kemasan kalau ada (misalnya box isi 12). Stok bersama, dalam satuan dasar.
      var JUAL = [];
      d.barang.forEach(function (b) { JUAL.push({ kunci: b.id, b: b, k: null }); if (b.kemasan) JUAL.push({ kunci: b.id + '#k', b: b, k: b.kemasan }); });
      var isiDari = function (x) { return x.k ? Number(x.k.isi) : 1; };
      var terpakai = function (b) { return JUAL.reduce(function (a, x) { return x.b === b ? a + (keranjang[x.kunci] || 0) * isiDari(x) : a; }, 0); };
      var stokSisa = function (x) { return x.b.pakaiStok === false ? Infinity : Math.floor((x.b.stok - terpakai(x.b)) / isiDari(x)); };
      var namaJual = function (x) { return x.b.nama + (x.k ? ' (' + x.k.nama + ' isi ' + x.k.isi + ')' : ''); };
      var hargaNormal = function (x) { return x.k ? Number(x.k.harga) : Number(x.b.harga); };
      // Harga khusus per barang di keranjang (diskon, harga teman): diketuk di keranjang, satu alasan untuk satu penjualan
      var hargaKhusus = {}, alasanJual = h('input', { maxlength: 100, placeholder: 'Misalnya: teman pemilik, promo' }), kolomAlasanJual = A.kolom('Alasan harga khusus', alasanJual);
      var hargaJual = function (x) { return hargaKhusus[x.kunci] !== undefined ? hargaKhusus[x.kunci] : hargaNormal(x); };
      var ubahHarga = function (x) {
        var isian = A.isianHarga(hargaNormal(x), hargaJual(x), '', null, true);
        var dlg = A.dialog('Harga ' + namaJual(x), A.form([isian, h('p.redup', 'Harga per ' + (x.k ? x.k.nama : x.b.satuan || 'barang') + '. Alasannya ditulis sekali di keranjang.')], 'Pakai harga ini', function () {
          var n = isian.nilai();
          if (!n) throw new Error('Isi harga.');
          if (n === hargaNormal(x)) delete hargaKhusus[x.kunci]; else hargaKhusus[x.kunci] = n;
          dlg.close(); gambar();
        }));
      };
      function gambar() {
        var ids = JUAL.filter(function (x) { return keranjang[x.kunci] > 0; }), total = 0, n = 0;
        JUAL.forEach(function (x) {
          var el = tombol[x.kunci], j = keranjang[x.kunci] || 0, sisa = stokSisa(x);
          el.querySelector('.jumlah').textContent = j ? j : '';
          el.querySelector('.sisa').textContent = x.b.pakaiStok === false ? '' : 'stok ' + sisa + ' ' + (x.k ? x.k.nama : x.b.satuan || '');
          el.disabled = sisa <= 0;
          el.classList.toggle('dipilih', j > 0);
        });
        isiKeranjang.replaceChildren.apply(isiKeranjang, ids.length ? ids.map(function (x) {
          var j = keranjang[x.kunci], sub = hargaJual(x) * j, khusus = hargaKhusus[x.kunci] !== undefined; total += sub; n += j;
          return h('div.keranjang-baris' + (khusus ? '.khusus' : ''), h('span', namaJual(x),
            h('button.harga-satuan', { type: 'button', 'aria-label': 'Ubah harga ' + namaJual(x), onclick: function () { ubahHarga(x); } },
              '@ ' + A.rp(hargaJual(x)) + (khusus ? ' (khusus)' : ''))), h('div.jumlah-atur',
            h('button', { type: 'button', 'aria-label': 'Kurangi ' + namaJual(x), onclick: function () { keranjang[x.kunci]--; gambar(); } }, '−'),
            h('b', String(j)),
            h('button', { type: 'button', 'aria-label': 'Tambah ' + namaJual(x), disabled: stokSisa(x) <= 0, onclick: function () { keranjang[x.kunci]++; gambar(); } }, '+')),
            h('b.angka', A.rp(sub)));
        }).concat([h('div.keranjang-total', h('span', 'Total'), h('b', A.rp(total)))]) : [h('p.redup', 'Ketuk barang untuk menambah ke keranjang.')]);
        barJumlah.textContent = n + ' barang'; barTotal.textContent = A.rp(total); bar.hidden = !n;
        var adaKhusus = ids.some(function (x) { return hargaKhusus[x.kunci] !== undefined; });
        kolomAlasanJual.hidden = !adaKhusus; alasanJual.required = adaKhusus;
      }
      var tambahKe = function (x) { if (stokSisa(x) > 0) { keranjang[x.kunci] = (keranjang[x.kunci] || 0) + 1; gambar(); } };
      var grid = h('div.tombol-barang', JUAL.map(function (x) {
        return tombol[x.kunci] = h('button' + (x.k ? '.kemasan' : ''), { type: 'button', onclick: function () { tambahKe(x); } },
          h('span.jumlah'), h('b', x.b.nama), x.k ? h('span.label-kemasan', x.k.nama + ' isi ' + x.k.isi) : null,
          h('span.harga-barang', A.rp(hargaNormal(x)), !x.k && x.b.satuan && h('small.per-satuan', ' / ' + x.b.satuan)), h('small.sisa'));
      }));
      // Cari minuman: ketik sebagian nama; Enter menambahkan kalau hanya satu yang cocok
      var cari = h('input.cari', { type: 'search', placeholder: 'Cari minuman', 'aria-label': 'Cari minuman', autocomplete: 'off', enterkeyhint: 'done' });
      var kosong = h('p.redup', { hidden: true });
      var rata = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
      var saring = function () {
        var kata = rata(cari.value).trim().split(/\s+/).filter(Boolean), cocok = [];
        JUAL.forEach(function (x) {
          var ya = kata.every(function (k) { return rata(namaJual(x)).indexOf(k) !== -1; });
          tombol[x.kunci].hidden = !ya; if (ya) cocok.push(x);
        });
        kosong.textContent = 'Tidak ada minuman yang cocok dengan "' + cari.value.trim() + '".'; kosong.hidden = cocok.length > 0;
        return cocok;
      };
      cari.addEventListener('input', saring);
      cari.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var cocok = saring().filter(function (x) { return stokSisa(x) > 0; });
        if (cocok.length === 1) { tambahKe(cocok[0]); cari.select(); }
      });
      gambar();
      // Penjualan yang lupa dicatat di hari sebelumnya (kasir gym hari itu belum ditutup): dilipat supaya kasir harian tetap ringkas
      var tglJual = A.isianTanggal('gym');
      var lipatTgl = h('details.lipat-susulan', h('summary', 'Penjualan hari sebelumnya? Catat susulan'), tglJual);
      kartuKasir = h('section.kartu.kasir-kartu', h('h2', 'Keranjang'), isiKeranjang, A.form([kolomAlasanJual, A.kolom('Dibayar dengan', bayar), lipatTgl], 'Bayar', function () {
          var isi = JUAL.filter(function (x) { return keranjang[x.kunci] > 0; }).map(function (x) {
            return { id: x.b.id, jumlah: keranjang[x.kunci], kemasan: !!x.k, harga: hargaKhusus[x.kunci] !== undefined ? hargaKhusus[x.kunci] : undefined };
          });
          if (!isi.length) throw new Error('Keranjang masih kosong.');
          var tanggal = tglJual.nilai();
          return A.api('gymJual', { isi: isi, metode: bayar.nilai(), tanggal: tanggal, alasanHarga: kolomAlasanJual.hidden ? '' : alasanJual.value }).then(function (r) { A.pesan('Terjual ' + A.rp(r.total) + (tanggal ? ' (catatan susulan ' + A.tglPanjang(tanggal) + ')' : '') + '.'); segarkan(); });
        }));
      // Bilah disembunyikan saat kartu keranjang sudah terlihat
      // (batas bawah dikurangi tinggi menu bawah dan bilah ini, supaya kartu yang baru mengintip tidak dihitung)
      if (window.IntersectionObserver) new IntersectionObserver(function (e) { bar.classList.toggle('tertutup', e[0].isIntersecting); }, { rootMargin: '0px 0px -170px 0px' }).observe(kartuKasir);
      return h('div.minuman', h('div.minuman-kiri', h('div.dengan-ikon.cari-minuman', A.ikon('cari'), cari), kosong, grid), kartuKasir, bar,
        h('h2.subjudul', 'Penjualan hari ini (' + d.penjualan.length + ')'),
        A.daftarCari({ data: d.penjualan, kelas: 'ul.daftar.catatan-daftar', per: 10, cari: function (n) { return n.isi.join(' ') + ' ' + n.total + ' ' + n.olehNama; }, placeholder: 'Cari barang',
          kosong: 'Belum ada penjualan hari ini.', baris: function (n) {
          return h('li.catatan', h('div', h('b', n.isi.join(', ')), n.alasanHarga && h('span.tanda-harga', 'Harga khusus: ' + n.alasanHarga), h('span.redup', A.jam(n.dibuat) + ' · ' + n.olehNama)),
            h('div.kanan', h('b.nominal.plus', A.rp(n.total)), h('span.redup', n.metode === 'tf' ? 'Transfer / QRIS' : 'Tunai'),
              n.bolehUbah && h('div.aksi', h('button', { type: 'button', onclick: function () { formUbahJual(n); } }, 'Ubah'), h('button', { type: 'button', onclick: function () {
                A.yakin('Hapus penjualan?', n.isi.join(', ') + ' · ' + A.rp(n.total) + ' akan dihapus dan stoknya dikembalikan.', 'Hapus', true).then(function (ya) {
                  if (ya) A.api('gymHapusJual', { nota: n.nota }).then(function () { A.pesan('Dihapus.'); segarkan(); }, function (e) { A.pesan(e.message, true); });
                });
              } }, 'Hapus'))));
        } }));
    });
  } };

  /** Ubah penjualan minuman: kurangi jumlah (0 = tidak jadi dibeli) atau ganti cara bayar. Stok kembali otomatis. */
  function formUbahJual(n) {
    var isian = n.baris.map(function (b) {
      var inp = h('input', { type: 'number', min: 0, max: b.jumlah, step: 1, inputmode: 'numeric', value: b.jumlah, 'aria-label': 'Jumlah ' + b.nama });
      var kurang = h('button.langkah-jml', { type: 'button', 'aria-label': 'Kurangi ' + b.nama, onclick: function () { inp.value = Math.max(0, (Number(inp.value) || 0) - 1); hitung(); } }, '−');
      var tambah = h('button.langkah-jml', { type: 'button', 'aria-label': 'Tambah ' + b.nama, onclick: function () { inp.value = Math.min(b.jumlah, (Number(inp.value) || 0) + 1); hitung(); } }, '+');
      var sub = h('b.nominal');
      inp.addEventListener('input', hitung);
      return { b: b, inp: inp, sub: sub, el: h('div.ubah-jual-baris', h('div', h('b', b.nama), h('span.redup', A.rp(b.harga) + ' · dijual ' + b.jumlah)), h('div.atur-jml', kurang, inp, tambah), sub) };
    });
    var bayar = A.pilihTombol('ubah-bayar-minuman', [['tunai', 'Tunai'], ['tf', 'Transfer / QRIS']], n.metode), total = h('div.total-ubah');
    function hitung() {
      var t = 0;
      isian.forEach(function (x) {
        var v = Math.min(x.b.jumlah, Math.max(0, Math.floor(Number(x.inp.value) || 0)));
        x.sub.textContent = v ? A.rp(v * x.b.harga) : 'batal'; x.sub.classList.toggle('nol', !v); x.el.classList.toggle('batal', !v); t += v * x.b.harga;
      });
      A.ganti(total, h('div.baris-hasil', h('span', 'Total baru'), h('b', A.rp(t))), t !== n.total && h('p.redup.kecil', 'Sebelumnya ' + A.rp(n.total) + ', berkurang ' + A.rp(n.total - t) + '.'));
    }
    hitung();
    var dlg = A.dialog('Ubah penjualan', A.form([
      h('p.redup', A.jam(n.dibuat) + ' · ' + n.olehNama + '. Kurangi jumlah barang yang tidak jadi dibeli (segel belum dibuka); stoknya kembali otomatis. Untuk menambah barang, catat penjualan baru.'),
      h('div.ubah-jual', isian.map(function (x) { return x.el; })), total, A.kolom('Dibayar dengan', bayar)
    ], 'Simpan perubahan', function () {
      var jumlah = {}, berubah = false;
      isian.forEach(function (x) { var v = Math.min(x.b.jumlah, Math.max(0, Math.floor(Number(x.inp.value) || 0))); jumlah[x.b.id] = v; if (v !== x.b.jumlah) berubah = true; });
      if (!berubah && bayar.nilai() === n.metode) throw new Error('Belum ada yang diubah.');
      var semuaBatal = isian.every(function (x) { return !jumlah[x.b.id]; });
      var kirim = function () {
        return A.api('gymUbahJual', { nota: n.nota, jumlah: jumlah, metode: bayar.nilai() }).then(function (r) {
          dlg.close(); A.pesan(r.batal ? 'Penjualan dibatalkan; stok dikembalikan.' : 'Penjualan diubah. Total sekarang ' + A.rp(r.total) + '.'); segarkan();
        });
      };
      if (!semuaBatal) return kirim();
      return A.yakin('Batalkan seluruh penjualan?', 'Semua barang di penjualan ini dijadikan 0, jadi penjualannya dihapus dan stoknya dikembalikan.', 'Ya, batalkan', true).then(function (ya) { if (ya) return kirim(); });
    }));
    dlg.classList.add('lebar');
  }

  // ---------- Scan kartu member (kamera) ----------
  // Android: pembaca QR bawaan browser (BarcodeDetector). iPhone dan lainnya: jsQR yang dimuat dari aplikasi sendiri.
  // Tidak ada di menu: dibuka dari tombol "Scan kartu" di Daftar member (menu Daftar member tetap ditandai aktif)
  P.gymScan = { nama: 'Scan Kartu Member', label: 'Scan kartu member', grup: GRUP, urut: 22.5, role: GYM, sembunyi: true, induk: 'gymMember', isi: function () {
    var video = h('video.kamera-video', { autoplay: true, 'aria-label': 'Gambar kamera' });
    video.muted = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
    var bingkai = h('div.kamera-bingkai', { hidden: true }, video, h('span.kamera-bidik', { 'aria-hidden': 'true' }));
    var status = h('div.kamera-status', { role: 'status' }), hasil = h('div.hasil-scan', { 'aria-live': 'polite' });
    var kanvas = document.createElement('canvas'), gbr = kanvas.getContext('2d', { willReadFrequently: true });
    var stream = null, aktif = false, detektor = null, daftar = null, terakhirSalah = '';
    var nomorKetik = h('input', { inputmode: 'numeric', maxlength: 10, placeholder: 'Misalnya 0001', autocomplete: 'off' });
    var tulis = function (isi) { A.ganti(status, isi); };
    var tombolLagi = function () { return h('button', { type: 'button', onclick: mulai }, A.ikon('pindai'), 'Scan lagi'); };
    function berhenti() {
      aktif = false;
      if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
      video.srcObject = null;
    }
    // Isi QR kartu: "TCGYM:0001". Kartu lama (alamat aplikasi + "#member-0001") dan nomor yang diketik juga diterima.
    function nomorDari(teks) {
      var m = /^\s*TCGYM:(\w{1,10})\s*$/i.exec(teks || '') || /#member-(\w{1,10})\s*$/.exec(teks || '') || /^\s*(?:no\.?\s*)?(\d{1,10})\s*$/i.exec(teks || '');
      return m ? m[1] : '';
    }
    function tampilkan(nomor) {
      berhenti(); bingkai.hidden = true; tulis(null);
      A.ganti(hasil, A.tandaMuat('Mencari member No. ' + nomor + '…'));
      (daftar ? Promise.resolve(daftar) : A.api('gymMember').then(function (d) { daftar = d; return d; })).then(function (d) {
        var bersih = function (x) { return String(x || '').replace(/^0+/, ''); };
        var m = d.member.filter(function (x) { return x.nomor && bersih(x.nomor) === bersih(nomor); })[0];
        // Member lama (habis lebih dari setahun) tidak ada di daftar ringkas: tanya server
        if (!m) return A.api('gymCariMember', { q: String(nomor) }).then(function (r) { return r.member.filter(function (x) { return x.nomor && bersih(x.nomor) === bersih(nomor); })[0]; });
        return m;
      }).then(function (m) {
        if (!m) {
          A.ganti(hasil, h('div.kartu-scan.kurang', h('p.hasil-kas.kurang', 'TIDAK DITEMUKAN'), h('p', 'Tidak ada member dengan No. ' + nomor + '.')), h('div.aksi-member', tombolLagi()));
          return;
        }
        var kelas = m.belumMulai ? 'kurang' : m.aktif ? (m.sisa <= 3 ? 'lebih' : 'pas') : 'kurang';
        A.ganti(hasil,
          h('div.kartu-scan.' + kelas,
            h('p.hasil-kas.' + kelas, m.belumMulai ? 'BELUM MULAI · mulai ' + tglPendek(m.mulai) : m.aktif ? 'AKTIF · sisa ' + m.sisa + ' hari' : 'SUDAH HABIS'),
            h('b.nama-scan', m.nama),
            h('span', 'No. ' + m.nomor + ' · ' + m.kategoriNama),
            m.sampai && h('span', m.belumMulai ? 'Berlaku ' + A.tglPanjang(m.mulai) + ' sampai ' + A.tglPanjang(m.sampai) + ' (' + m.sisa + ' hari). Belum boleh masuk sebelum tanggal mulai.' : (m.aktif ? 'Berlaku sampai ' : 'Habis sejak ') + A.tglPanjang(m.sampai)),
            m.aktif && m.sisa <= 3 && h('span.redup', 'Masa aktif hampir habis. Tawarkan perpanjangan.')),
          h('div.aksi-member.dua',
            h('button.utama', { type: 'button', onclick: function () { A.cariMemberAwal = m.nomor; A.buka('gymMember'); } }, m.aktif ? 'Buka detail member' : 'Perpanjang / buka detail'),
            tombolLagi()));
      }, function (e) { A.ganti(hasil, h('p.galat', e.message), h('div.aksi-member', tombolLagi())); });
    }
    function lanjut() { if (aktif) setTimeout(pindai, 180); }
    function pindai() {
      if (!aktif) return;
      if (!video.isConnected) { berhenti(); return; } // halaman sudah ditinggalkan: matikan kamera
      if (video.readyState < 2 || !video.videoWidth) { lanjut(); return; }
      var baca = detektor ? detektor.detect(video).then(function (r) { return r.length ? r[0].rawValue : ''; }) : new Promise(function (ok) {
        var w = video.videoWidth, t = video.videoHeight, sk = Math.min(1, 720 / Math.max(w, t));
        kanvas.width = Math.round(w * sk); kanvas.height = Math.round(t * sk);
        gbr.drawImage(video, 0, 0, kanvas.width, kanvas.height);
        var img = gbr.getImageData(0, 0, kanvas.width, kanvas.height), k = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        ok(k ? k.data : '');
      });
      baca.then(function (teks) {
        if (!aktif) return;
        var n = nomorDari(teks);
        if (n) { if (navigator.vibrate) navigator.vibrate(60); tampilkan(n); return; }
        if (teks && teks !== terakhirSalah) { terakhirSalah = teks; tulis(h('p.galat', 'Kode QR ini bukan kartu member The Central Gym.')); }
        lanjut();
      }, lanjut);
    }
    function mulai() {
      berhenti(); A.ganti(hasil); terakhirSalah = '';
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { tulis(h('p.galat', 'Kamera tidak tersedia di browser ini. Ketik nomor member di bawah.')); return; }
      bingkai.hidden = false; tulis(A.tandaMuat('Membuka kamera…'));
      var siapPembaca = (window.BarcodeDetector && BarcodeDetector.getSupportedFormats ? BarcodeDetector.getSupportedFormats().catch(function () { return []; }) : Promise.resolve([]))
        .then(function (f) { detektor = f.indexOf('qr_code') !== -1 ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null; return detektor ? null : A.muatSkrip('js/jsqr.js'); });
      var kamera = navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      Promise.all([siapPembaca, kamera]).then(function (x) {
        stream = x[1];
        if (!video.isConnected) { berhenti(); return; }
        video.srcObject = stream;
        return video.play();
      }).then(function () {
        if (!stream) return;
        aktif = true; tulis(h('p.redup', 'Arahkan kamera ke kode QR di kartu member. Hasilnya muncul otomatis.')); pindai();
      }).catch(function (e) {
        berhenti(); bingkai.hidden = true;
        tulis(h('div.galat-muat', h('p.galat', e && e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Izinkan kamera untuk aplikasi ini di pengaturan browser, atau ketik nomor member di bawah.'
          : e && e.name === 'NotFoundError' ? 'Kamera tidak ditemukan di perangkat ini. Ketik nomor member di bawah.' : 'Kamera tidak bisa dibuka. ' + ((e && e.message) || '')), h('button', { type: 'button', onclick: mulai }, 'Coba lagi')));
      });
    }
    setTimeout(mulai, 60); // tunggu halaman tampil dulu
    return h('div.sempit.halaman-scan',
      h('button.polos.kembali-daftar', { type: 'button', onclick: function () { A.buka('gymMember'); } }, '‹ Daftar member'),
      bingkai, status, hasil,
      h('details.ketik-nomor', h('summary', 'Kartu tidak terbaca? Ketik nomor member'),
        A.form([A.kolom('Nomor member', nomorKetik)], 'Cari member', function () {
          var n = nomorDari(nomorKetik.value);
          if (!n) throw new Error('Isi nomor member, misalnya 0001.');
          tampilkan(n);
        })));
  } };

  P.gymStok = { nama: 'Stok Minuman', label: 'Stok minuman', grup: GRUP, urut: 24, role: GYM, isi: function () { return A.layarStok('gymStok', 'gymOpname'); } };

  // ---------- Riwayat (admin) ----------
  // ---------- Tutup kasir lokasi gym (gym + homestay dekat gym) ----------
  function hasilKas(s) {
    return s === 0 ? h('p.hasil-kas.pas', 'PAS') : h('p.hasil-kas.' + (s < 0 ? 'kurang' : 'lebih'), (s < 0 ? 'KURANG ' : 'LEBIH ') + A.rp(Math.abs(s)));
  }
  P.gymTutup = { nama: 'Tutup Kasir Gym', label: 'Tutup kasir', grup: GRUP, urut: 22, role: ADMIN, isi: function () {
    return A.api('gymKasir').then(function (d) {
      var jamKini = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', hour12: false }));
      var kemarin = geser(d.hariIni, -1), min = d.terakhir ? geser(d.terakhir, 1) : '', infoSusulan = h('div');
      if (min && min > d.hariIni) return h('div.sempit', h('p.sapaan', 'Hari ini sudah tutup kasir gym'), h('p', 'Tutup kasir terakhir: ' + A.tglPanjang(d.terakhir) + '. Catatan baru masuk ke tutup kasir berikutnya.'));
      var bawaan = jamKini < 6 && (!min || kemarin >= min) ? kemarin : d.hariIni;
      if (min && min < bawaan) bawaan = min; // hari yang terlewat ditutup satu per satu
      if (!min && d.tertua && d.tertua < bawaan) bawaan = d.tertua;
      bawaan = A.tanggalDibukaUlang(d.dibukaUlang, min, d.hariIni) || bawaan; // tanggal yang tadi dibuka ulang ditutup lagi lebih dulu
      var tanggal = h('input', { type: 'date', required: true, max: d.hariIni, min: min || undefined, value: bawaan });
      var fisik = A.uang({ required: true }), setor = A.uang({}, '0'), catatan = h('textarea', { maxlength: 300, rows: 3 }), labelCatatan = A.kolom('Catatan (boleh kosong)', catatan);
      var seharusnya = d.uangKemarin + d.masuk - d.keluar, hasil = h('div.kotak-hasil', { 'aria-live': 'polite' });
      var baris = function (k, n) { return h('tr', h('td', k), h('td.angka', A.rp(n))); };
      function hitung() {
        var s = fisik.nilai() - seharusnya;
        A.ganti(hasil, fisik.value ? hasilKas(s) : h('p.hasil-kas.menunggu', 'Isi uang fisik'),
          h('div.baris-hasil', h('span', 'Seharusnya'), h('b', A.rp(seharusnya))), h('div.baris-hasil', h('span', 'Uang fisik'), h('b', fisik.value ? A.rp(fisik.nilai()) : '-')),
          fisik.value && h('div.baris-hasil', h('span', 'Sisa di laci untuk besok'), h('b', A.rp(fisik.nilai() - setor.nilai()))));
        catatan.required = !!fisik.value && s !== 0;
        labelCatatan.firstChild.textContent = catatan.required ? 'Penjelasan selisih (wajib)' : 'Catatan (boleh kosong)';
      }
      [fisik, setor].forEach(function (i) { i.addEventListener('input', hitung); });
      var rincianWadah = h('div');
      var gambarRincian = function () {
        A.ganti(rincianWadah, h('table', h('caption', 'Masuk laci (tunai)'), h('tbody', baris('Uang kemarin', d.uangKemarin), Object.keys(d.rincian.masuk).map(function (k) { return baris(k, d.rincian.masuk[k]); }))),
          h('table', h('caption', 'Keluar dari laci'), h('tbody', Object.keys(d.rincian.keluar).length ? Object.keys(d.rincian.keluar).map(function (k) { return baris(k, d.rincian.keluar[k]); }) : h('tr', h('td.redup', 'Tidak ada')))));
      };
      // Selama data tanggal yang dipilih dimuat, isian dan tombol dikunci supaya tidak tertutup dengan angka tanggal lain
      var memuat = false, terkunci = [];
      var muatTanggal = function (ganti) {
        var t = tanggal.value;
        if (!t) return;
        if (ganti && (fisik.value || catatan.value)) { fisik.value = ''; setor.value = '0'; catatan.value = ''; A.pesan('Tanggal diganti: hitung lagi uang di laci untuk ' + A.tglPanjang(t) + '.'); hitung(); }
        memuat = true; A.kunciMuat(terkunci, true);
        A.ganti(infoSusulan, A.tandaMuat('Memuat catatan ' + A.tglPanjang(t) + '…'));
        A.api('gymKasir', t < d.hariIni ? { sampai: t } : {}).then(function (x) {
          if (tanggal.value !== t) return;
          d = x; seharusnya = d.uangKemarin + d.masuk - d.keluar; memuat = false; A.kunciMuat(terkunci, false); isiLama(); hitung(); gambarRincian();
          A.ganti(infoSusulan, infoLama, t < d.hariIni && h('p.catatan-susulan', 'Tutup susulan ' + A.tglPanjang(t) + ': hanya catatan hari itu (termasuk sebelum jam 06.00 besoknya). ' +
            (d.sesudahnya ? d.sesudahnya + ' catatan sesudahnya tetap terbuka. ' : '') + 'Isi uang fisik untuk tanggal itu.'));
        }, function (e) {
          if (tanggal.value !== t) return;
          A.ganti(infoSusulan, h('div.galat-muat', h('p.galat', 'Data ' + A.tglPanjang(t) + ' gagal dimuat: ' + e.message), h('button', { type: 'button', onclick: function () { muatTanggal(false); } }, 'Coba lagi')));
        });
      };
      tanggal.addEventListener('change', function () { muatTanggal(true); });
      // Tanggal yang tadi dibuka ulang: angka tutup kasir sebelumnya langsung terisi lagi
      var infoLama = null, isiLama = function () { infoLama = A.isiTutupLama(d.dibukaUlang, tanggal.value, { fisik: fisik, setor: setor, catatan: catatan }); };
      isiLama(); if (infoLama) A.ganti(infoSusulan, infoLama);
      hitung(); gambarRincian();
      var l1 = h('div.langkah', h('h3', h('span.no-langkah', '1'), 'Hitung uang di laci gym'), h('div.dua', A.kolom('Uang fisik di laci (hasil hitung)', fisik), A.kolom('Disetor ke bos', setor)));
      var form = A.form([A.kolom('Tanggal', tanggal, 'Catatan setelah tengah malam (sampai jam 06.00) masuk ke tanggal sebelumnya.'), infoSusulan, l1,
          hasil, labelCatatan], 'Tutup kasir gym', function () {
          if (memuat) throw new Error('Tunggu sebentar, catatan ' + A.tglPanjang(tanggal.value) + ' masih dimuat.');
          if (setor.nilai() > fisik.nilai()) throw new Error('Uang yang disetor tidak boleh lebih besar dari uang fisik.');
          var s = fisik.nilai() - seharusnya;
          return A.yakin('Tutup kasir gym ' + A.tglPanjang(tanggal.value) + '?', (s === 0 ? 'Hasilnya PAS. ' : 'Hasilnya ' + (s < 0 ? 'KURANG ' : 'LEBIH ') + A.rp(Math.abs(s)) + '. ') +
            'Setelah ditutup, catatan tunai yang sudah dihitung terkunci.', 'Ya, tutup kasir').then(function (ya) {
            if (!ya) return;
            return A.api('gymTutup', { tanggal: tanggal.value, fisik: fisik.nilai(), setor: setor.nilai(), catatan: catatan.value, seharusnya: seharusnya }).then(function (r) {
              var teks = function () {
                return ['*Tutup kasir The Central Gym*', A.tglPanjang(r.tanggal), 'Hasil: ' + (r.selisih === 0 ? 'PAS' : (r.selisih < 0 ? 'KURANG ' : 'LEBIH ') + A.rp(Math.abs(r.selisih))),
                  'Pemasukan tunai: ' + A.rp(r.masuk), 'Uang fisik: ' + A.rp(r.fisik), 'Disetor ke bos: ' + A.rp(r.setor), 'Sisa di laci: ' + A.rp(r.sisa), 'Ditutup oleh: ' + A.user.nama, '', 'Rincian lengkap ada di aplikasi Tri Putri.'].join('\n');
              };
              A.dialog('Kasir gym sudah ditutup', h('div', hasilKas(r.selisih), h('p', 'Sisa uang di laci untuk besok: ' + A.rp(r.sisa) + '.'),
                r.waBos ? A.tombolWa('Kabari bos lewat WhatsApp', r.waBos, teks) : h('p.redup', 'Nomor WhatsApp bos belum diisi. Admin bisa mengisinya di Pengaturan Toko.')));
              A.buka('gym');
            }, function (e) { if (e.kode === 'BERUBAH') { A.pesan(e.message, true); A.buka(A.kini); } throw e; });
          });
        });
      var kartuRincian = h('details.kartu.rincian-tutup', { open: window.matchMedia('(min-width: 1100px)').matches }, h('summary', 'Rincian untuk tanggal ini'), h('div.rincian', rincianWadah),
          h('p.redup', 'Transfer dan QRIS tidak dihitung karena uangnya langsung masuk rekening. Tamu yang belum bayar baru dihitung saat dilunasi tunai.'));
      terkunci = [l1, hasil, labelCatatan, form.querySelector('button[type=submit]'), kartuRincian];
      if (bawaan < d.hariIni) muatTanggal(false);
      return h('div.tutup', h('section.kartu.kartu-tutup', h('h2', 'Hitung laci gym'), form), kartuRincian);
    });
  } };

  P.gymRiwayat = { nama: 'Riwayat Gym', label: 'Riwayat gym', grup: 'Laporan', urut: 43, role: ADMIN, isi: function () {
    var wadah = h('div'), bulan = h('input', { type: 'month', onchange: function () { muat(bulan.value); } });
    function detail(x, kat) {
      var dlg = A.dialog(A.tglPanjang(x.tanggal), h('div',
        h('div.baris-hasil', h('span', 'Pendapatan'), h('b', A.rp(x.total))),
        x.belum > 0 && h('div.baris-hasil', h('span', 'Belum bayar'), h('b.minus', A.rp(x.belum))),
        h('h3', x.kunjungan.length + ' tamu dan member'), A.daftarCari({ data: x.kunjungan, kelas: 'ul.daftar.catatan-daftar', per: 10, cari: teksKunjungan, placeholder: 'Cari nama',
          kosong: 'Tidak ada tamu.', baris: function (t) { return barisKunjungan(t, null); } }),
        x.penjualan.length > 0 && h('h3', 'Minuman'),
        x.penjualan.length > 0 && A.daftarCari({ data: x.penjualan, kelas: 'ul.daftar.catatan-daftar', per: 10, baris: function (j) {
          return h('li.catatan', h('div', h('b', j.jumlah + ' ' + j.nama), h('span.redup', A.jam(j.dibuat) + ' · ' + j.olehNama)),
            h('div.kanan', h('b.nominal.plus', A.rp(j.total)), h('span.redup', j.metode === 'tf' ? 'Transfer / QRIS' : 'Tunai')));
        } })));
      dlg.classList.add('lebar');
    }
    var urutan = 0;
    function muat(b) {
      var giliran = ++urutan;
      A.ganti(wadah, A.tandaMuat('Memuat ' + (b ? A.namaBulan(b) : 'bulan ini') + '…'), A.memuat());
      A.api('gymRiwayat', b ? { bulan: b } : {}).then(function (r) {
        if (giliran !== urutan) return; // bulan sudah diganti lagi
        bulan.value = r.bulan;
        var x = r.rekap, n = function (k) { return Number(x[k]) || 0; };
        var baris = function (k, v, kelas) { return h('div.baris-ringkas' + (kelas ? '.' + kelas : ''), h('span', k), h('b', v)); };
        var unduhCsv = function () {
              var b = [['Tanggal', 'Jenis', 'Nama', 'Kategori/Barang', 'Paket/Jumlah', 'Harga', 'Bayar', 'Status', 'Dicatat']];
              r.hari.slice().reverse().forEach(function (x) {
                x.kunjungan.forEach(function (t) { b.push([t.tanggal, (t.memberId ? 'Member' : 'Tamu harian') + (t.mitra ? ' (' + t.mitraNama + ')' : ''), t.nama, t.kategoriNama, t.paketNama, t.harga, t.metode === 'tf' ? 'Transfer/QRIS' : t.metode ? 'Tunai' : '', t.status === 'mitra' ? 'ditagihkan ke mitra' : t.status, t.olehNama]); });
                x.penjualan.forEach(function (j) { b.push([x.tanggal, 'Minuman', '', j.nama, j.jumlah, j.total, j.metode === 'tf' ? 'Transfer/QRIS' : 'Tunai', 'lunas', j.olehNama]); });
              });
              A.unduhCsv('Riwayat-Gym-' + r.bulan + '.csv', b);
        };
        tombolCsv.onclick = unduhCsv;
        A.ganti(wadah,
          h('section.ringkas-kas.riwayat-hero', h('p', 'Pendapatan gym · ' + A.namaBulan(r.bulan)), h('p.besar', A.rp(n('total'))),
            h('div.kas-pecah', h('span', 'Paket ', h('b', A.rp(n('pendapatanTunai') + n('pendapatanTf')))), h('span', 'Minuman ', h('b', A.rp(n('minumanTunai') + n('minumanTf')))),
              n('belum') > 0 && h('span', 'Belum bayar ', h('b.minus-terang', A.rp(n('belum')))),
              n('tagihanMitra') > 0 && h('span', 'Tagihan mitra ', h('b', A.rp(n('tagihanMitra'))))),
            r.arsip && h('p.redup', 'Dibuka dari arsip.')),
          h('div.riwayat-grid',
            h('section.kartu-ringkas.gym', h('h3', 'Pengunjung'), baris('Tamu harian', String(n('tamu'))),
              Object.keys(r.kategori).map(function (k) { return baris('· ' + r.kategori[k], String(n('tamu_' + k)), 'anak'); }),
              baris('Paket member', String(n('paket'))), baris('Bonus hari diberikan', String(n('bonusHari')))),
            h('section.kartu-ringkas.gym', h('h3', 'Paket'), baris('Tunai', A.rp(n('pendapatanTunai'))), baris('Transfer / QRIS', A.rp(n('pendapatanTf'))),
              baris('Belum bayar', A.rp(n('belum')), n('belum') ? 'minus' : ''),
              n('dariMitra') > 0 && baris('· termasuk dibayar mitra', A.rp(n('dariMitra')), 'anak'),
              n('tagihanMitra') > 0 && baris('Tagihan mitra (belum dibayar mitra)', A.rp(n('tagihanMitra')) + ' · ' + n('tagihanMitraJumlah') + ' tamu'),
              n('bagianMitra') > 0 && baris('Bagian mitra (paket bersama)', '−' + A.rp(n('bagianMitra')))),
            h('section.kartu-ringkas.gym', h('h3', 'Minuman'), baris('Tunai', A.rp(n('minumanTunai'))), baris('Transfer / QRIS', A.rp(n('minumanTf'))),
              baris('Modal minuman terjual', '−' + A.rp(n('minumanModal'))), baris('Laba minuman', A.rp(n('minumanLaba')), n('minumanLaba') < 0 ? 'minus' : 'tebal'),
              x.minumanTanpaModal > 0 && h('p.galat.kecil', x.minumanTanpaModal + ' terjual belum punya harga modal, jadi laba terlihat lebih besar. Isi modalnya di Pengaturan Gym; penjualan itu ikut terhitung ulang.'))),
          (function () {
            var semua = [];
            r.hari.forEach(function (x) { x.kunjungan.forEach(function (t) { semua.push(t); }); });
            var perHari = A.daftarCari({ data: r.hari, per: 10, kosong: 'Belum ada catatan di bulan ini.', baris: function (x) {
              return h('li.klik.tamu-baris', { tabindex: 0, role: 'button', onclick: function () { detail(x); }, onkeydown: function (e) { if (e.key === 'Enter') detail(x); } },
                h('span.avatar.gy', { 'aria-hidden': 'true' }, String(Number(x.tanggal.slice(8, 10)))),
                h('div.tamu-info', h('b', A.tglPanjang(x.tanggal)), h('span.redup', x.tamu + ' tamu · ' + x.paket + ' member' + (x.penjualan.length ? ' · ' + x.penjualan.length + ' minuman' : ''))),
                h('div.kanan', h('b', A.rp(x.total)), x.belum > 0 && h('span.minus', 'belum ' + A.rp(x.belum))));
            } });
            var perTamu = A.daftarCari({ data: semua, kelas: 'ul.daftar.catatan-daftar', per: 15, cari: teksKunjungan, placeholder: 'Cari nama tamu atau member', cariMin: 1,
              kosong: 'Belum ada tamu di bulan ini.', baris: function (t) { return barisKunjungan(t, null, { tanggal: true }); } });
            var tab = A.pilihTombol('riwayat-gym-tab', [['hari', 'Per hari (' + r.hari.length + ')'], ['tamu', 'Cari tamu (' + semua.length + ')'], ['tutup', 'Tutup kasir']], 'hari', function (v) {
              perHari.hidden = v !== 'hari'; perTamu.hidden = v !== 'tamu'; tutupWadah.hidden = v !== 'tutup';
            });
            perTamu.hidden = true; tutupWadah.hidden = true; tab.classList.add('pil');
            return [tab, perHari, perTamu, tutupWadah];
          })());
      }, function (e) { if (giliran === urutan) A.ganti(wadah, h('p.galat', e.message)); });
      // Tutup kasir lokasi gym bulan ini
      A.api('gymRiwayatTutup', { bulan: b || undefined }).then(function (t) {
        A.ganti(tutupWadah, A.daftarCari({ data: t.tutup, per: 10, kosong: 'Belum ada tutup kasir gym di bulan ini.', baris: function (k) {
          return h('li', h('div', h('b', A.tglPanjang(k.tanggal)), h('span.redup', 'Masuk tunai ' + A.rp(k.masuk) + ' · keluar ' + A.rp(k.keluar) + ' · setor ' + A.rp(k.setor) + ' · ' + k.olehNama),
            k.catatan && h('span.redup', k.catatan)),
            h('div.kanan', h('span.tanda.' + (k.selisih === 0 ? 'baik' : 'awas'), k.selisih === 0 ? 'Pas' : (k.selisih < 0 ? 'Kurang ' : 'Lebih ') + A.rp(Math.abs(k.selisih))),
              k.terakhir && h('button', { type: 'button', onclick: function () {
                var alasan = h('input', { required: true, maxlength: 200 });
                var dlg = A.dialog('Buka ulang tutup kasir gym?', A.form([h('p', 'Catatan tunai yang sudah dihitung kembali menunggu tutup kasir. Setelah diperbaiki, tutup kasir tanggal ini lagi: uang fisik yang tadi sudah terisi otomatis.'), A.kolom('Alasan', alasan)], 'Buka ulang', function () {
                  return A.api('gymBukaUlang', { id: k.id, alasan: alasan.value }).then(function () { dlg.close(); A.pesan('Tutup kasir gym dibuka ulang.'); muat(bulan.value); });
                }, 'bahaya'));
              } }, 'Buka ulang')));
        } }));
      }, function () {});
    }
    var tutupWadah = h('div'), tombolCsv = h('button', { type: 'button' }, 'Unduh CSV bulan ini');
    muat();
    return h('div.riwayat-unit', h('div.alat-laporan', A.kolom('Bulan', bulan), h('div.alat-tombol', tombolCsv)), wadah);
  } };

  // ---------- Pengaturan (admin) ----------
  P.gymAtur = { nama: 'Pengaturan Gym', label: 'Gym', grup: 'Pengaturan', urut: 61, role: ADMIN, isi: function () {
    return A.api('gymAtur').then(function (d) {
      var kat = Object.keys(d.kategori);
      var simpan = function (data) { return A.api('gymSimpanAtur', data).then(function () { A.pesan('Pengaturan disimpan.'); segarkan(); }); };
      var batal = function (daftar, o) { return h('button.hapus-baris', { type: 'button', 'aria-label': 'Batalkan baris baru', title: 'Batalkan', onclick: function () { daftar.splice(daftar.indexOf(o), 1); o.el.remove(); } }, '×'); };

      // ---------- Paket: satu baris per paket (di laptop seperti tabel) ----------
      var paket = [];
      var barisPaket = function (p) {
        var baru = !p; p = p || { id: '', nama: '', jenis: 'hari', n: 1, harga: {} };
        var o = { id: p.id, nama: h('input', { required: true, maxlength: 40, value: p.nama, 'aria-label': 'Nama paket', placeholder: 'Nama paket' }),
          n: h('input', { type: 'number', required: true, min: 1, max: 366, inputmode: 'numeric', value: p.n, 'aria-label': 'Lama' }),
          jenis: A.pilihan({ 'aria-label': 'Satuan' }, [['hari', 'hari'], ['bulan', 'bulan']], p.jenis), harga: {} };
        kat.forEach(function (k) { o.harga[k] = A.uang({ required: true, 'aria-label': 'Harga ' + d.kategori[k] + (p.nama ? ' ' + p.nama : '') }, p.harga[k]); });
        o.el = h('div.galon-baris.paket-gym', A.kolom('Nama paket', o.nama), h('div.kolom.kolom-lama', h('span', 'Lama'), h('div.lama', o.n, o.jenis)),
          kat.map(function (k) { return A.kolom(d.kategori[k], o.harga[k]); }), baru ? batal(paket, o) : !satuHari(p) && hapusPaket(p, o));
        return o;
      };
      // Paket lama yang tidak dijual lagi: dihapus dari pilihan. Member yang masih aktif dengan paket itu tidak berubah.
      var hapusPaket = function (p, o) {
        return h('button.hapus-baris', { type: 'button', 'aria-label': 'Hapus paket ' + p.nama, title: 'Hapus paket', onclick: function () {
          var dipakai = (d.mitra || []).filter(function (m) { return (m.paket || []).some(function (b) { return b.paket === p.id; }); });
          if (dipakai.length) { A.pesan(p.nama + ' dipakai paket bersama ' + dipakai.map(function (m) { return m.nama; }).join(', ') + '. Ganti dulu di tab Mitra.', true); return; }
          A.yakin('Hapus ' + p.nama + '?', p.nama + ' tidak muncul lagi saat daftar/perpanjang member. Member yang masih aktif dengan paket ini tetap aktif sampai tanggal berakhirnya, dan riwayatnya tetap tersimpan. Perubahan tersimpan setelah Anda menekan Simpan paket.', 'Hapus', true)
            .then(function (ya) { if (ya) { paket.splice(paket.indexOf(o), 1); o.el.remove(); } });
        } }, '×');
      };
      paket = d.paket.map(barisPaket);
      var wadahPaket = h('div.galon-atur', paket.map(function (o) { return o.el; }));

      // ---------- Minuman dan barang ----------
      var barang = [];
      var barisBarang = function (b) {
        var baru = !b; b = b || { id: '', nama: '', harga: '', stok: 0 };
        var pakaiStok = b.pakaiStok !== false, label = b.nama || 'barang baru';
        var o = { id: b.id, pakaiStok: b.pakaiStok, stok: Number(b.stok) || 0, nama: h('input', { required: true, maxlength: 40, value: b.nama, 'aria-label': 'Nama barang', placeholder: 'Nama barang' }),
          harga: A.uang({ required: true, 'aria-label': 'Harga ' + label }, b.harga),
          modal: A.uang({ 'aria-label': 'Modal ' + label }, b.modal || ''),
          tambah: h('input', { type: 'number', min: 0, max: 9999, inputmode: 'numeric', placeholder: '0', 'aria-label': 'Tambah stok ' + label }),
          stokCek: h('input', { type: 'checkbox', 'aria-label': 'Pakai stok' }),
          satuan: h('input', { maxlength: 15, value: b.satuan || '', list: 'daftar-satuan', placeholder: 'botol', 'aria-label': 'Satuan ' + label }) };
        o.stokCek.checked = pakaiStok;
        // Kemasan besar opsional: misalnya box isi 12 sachet dengan harga sendiri; stok tetap dihitung dalam satuan dasar
        var k = b.kemasan || {};
        o.kNama = h('input', { maxlength: 15, value: k.nama || '', placeholder: 'box', list: 'daftar-satuan', 'aria-label': 'Nama kemasan ' + label });
        o.kIsi = h('input', { type: 'number', min: 2, max: 1000, inputmode: 'numeric', value: k.isi || '', placeholder: '12', 'aria-label': 'Isi kemasan ' + label });
        o.kHarga = A.uang({ 'aria-label': 'Harga kemasan ' + label }, k.harga || '');
        o.kModal = A.uang({ 'aria-label': 'Modal kemasan ' + label }, k.modal || '');
        o.kTambah = h('input', { type: 'number', min: 0, max: 999, inputmode: 'numeric', placeholder: '0', 'aria-label': 'Tambah stok per kemasan ' + label });
        var punyaK = function () { return !!(o.kNama.value && o.kIsi.value); };
        var ringkasK = function () { return punyaK() ? 'Kemasan: ' + o.kNama.value + ' isi ' + o.kIsi.value + (o.kHarga.nilai() ? ' · ' + A.rp(o.kHarga.nilai()) : '') : '+ Jual per kemasan juga (box, pack)'; };
        var judulK = h('summary', ringkasK());
        o.kemasanEl = h('details.kemasan-atur', judulK, h('div.kemasan-isi',
          A.kolom('Nama kemasan', o.kNama), A.kolom('Isi (' + (b.satuan || 'satuan') + ')', o.kIsi), A.kolom('Harga kemasan', o.kHarga),
          A.kolom('Modal kemasan (boleh kosong)', o.kModal, 'Kosong = modal satuan × isi.'),
          b.id && pakaiStok && A.kolom('Barang datang (kemasan)', o.kTambah, 'Ditambahkan ke stok sebanyak isinya.'),
          h('button', { type: 'button', onclick: function () { [o.kNama, o.kIsi, o.kHarga, o.kModal, o.kTambah].forEach(function (i) { i.value = ''; }); segarBaris(); } }, 'Hapus kemasan')));
        // Stok sekarang, dan stok setelah barang datang (satuan + kemasan × isi)
        var nilaiStok = h('b.stok-galon' + (b.id && pakaiStok && !o.stok ? '.habis' : '') + (b.id && !pakaiStok ? '.tanpa' : ''), 
          !b.id ? 'baru' : pakaiStok ? String(o.stok) + (b.satuan ? ' ' + b.satuan : '') : 'tanpa stok');
        var jadi = h('span.stok-jadi');
        var segarBaris = function () {
          judulK.textContent = ringkasK();
          var t = (Number(o.tambah.value) || 0) + (Number(o.kTambah.value) || 0) * (Number(o.kIsi.value) || 0);
          jadi.textContent = b.id && pakaiStok && t > 0 ? '→ ' + (o.stok + t) : '';
          o.modal.classList.toggle('kosong', !o.modal.nilai());
          saring();
        };
        [o.tambah, o.kTambah, o.kNama, o.kIsi, o.kHarga, o.modal, o.nama].forEach(function (i) { i.addEventListener('input', segarBaris); });
        // Barang lama boleh dihapus kalau stoknya 0 (atau tanpa stok): riwayat penjualannya tetap ada
        var hapus = baru ? batal(barang, o) : (!pakaiStok || !o.stok) && h('button.hapus-baris', { type: 'button', 'aria-label': 'Hapus ' + b.nama, title: 'Hapus dari daftar', onclick: function () {
          A.yakin('Hapus ' + b.nama + '?', b.nama + ' hilang dari kasir minuman setelah Anda menekan Simpan barang. Riwayat penjualannya tetap tersimpan.', 'Hapus', true).then(function (ya) {
            if (!ya) return; barang.splice(barang.indexOf(o), 1); o.el.remove(); hitungRingkas(); A.pesan(b.nama + ' dihapus dari daftar. Tekan Simpan barang untuk menyimpan.');
          });
        } }, '×');
        o.el = h('div.galon-baris.barang-gym', A.kolom('Nama', o.nama), A.kolom('Satuan', o.satuan), A.kolom('Harga jual', o.harga), A.kolom('Modal', o.modal),
          h('div.kolom.kolom-stok', h('span', 'Stok sekarang'), h('div.stok', baru ? h('label.centang', o.stokCek, 'Pakai stok') : nilaiStok, jadi, hapus)),
          (pakaiStok || baru) ? A.kolom('Barang datang', o.tambah) : h('div.kolom.kosong-kolom'), o.kemasanEl);
        o.cocok = function (q, f) {
          if (q && o.nama.value.toLowerCase().indexOf(q) === -1) return false;
          if (f === 'habis') return !!(o.id && o.pakaiStok !== false && !o.stok);
          if (f === 'modal') return !o.modal.nilai();
          if (f === 'kemasan') return punyaK();
          return true;
        };
        o.modal.classList.toggle('kosong', !o.modal.nilai());
        return o;
      };

      var cari = h('input', { type: 'search', placeholder: 'Cari barang', 'aria-label': 'Cari barang' }), filter = 'semua';
      var FILTER = [['semua', 'Semua'], ['habis', 'Stok habis'], ['modal', 'Belum ada modal'], ['kemasan', 'Per kemasan']];
      var tombolF = FILTER.map(function (f) {
        return h('button', { type: 'button', 'aria-pressed': f[0] === filter ? 'true' : 'false', onclick: function () { filter = f[0]; tombolF.forEach(function (t, i) { t.setAttribute('aria-pressed', FILTER[i][0] === filter ? 'true' : 'false'); }); saring(); } }, f[1], h('span.jml'));
      });
      var kosongCari = h('p.redup.kosong-cari', { hidden: true }, 'Tidak ada barang yang cocok.');
      function hitungRingkas() {
        FILTER.forEach(function (f, i) { tombolF[i].querySelector('.jml').textContent = ' ' + barang.filter(function (o) { return o.cocok('', f[0]); }).length; });
      }
      function saring() {
        var q = cari.value.trim().toLowerCase(), n = 0;
        barang.forEach(function (o) { var c = o.cocok(q, filter) || !o.id; o.el.hidden = !c; if (c) n++; });
        kosongCari.hidden = n > 0; hitungRingkas();
      }
      cari.addEventListener('input', saring);
      barang = d.barang.map(barisBarang);
      var wadahBarang = h('div.galon-atur', barang.map(function (o) { return o.el; }));
      saring();

      var tanpaModal = d.barang.filter(function (b) { return !b.modal; }).length, habis = d.barang.filter(function (b) { return b.pakaiStok !== false && !Number(b.stok); }).length;
      return h('div.unit.atur-gym',
        h('section.kartu', h('h2', 'Paket dan harga'),
          h('p.redup', 'Lama "bulan" dihitung sebulan kalender dikurangi satu hari, misalnya 5 Juni sampai 4 Juli. Paket 1 hari dipakai untuk tombol tamu harian.'),
          A.form([wadahPaket, h('button.tambah-jenis', { type: 'button', onclick: function () { var o = barisPaket(); paket.push(o); wadahPaket.append(o.el); o.nama.focus(); } }, '+ Tambah paket')], 'Simpan paket', function () {
            return simpan({ paket: paket.map(function (o) {
              var hg = {}; kat.forEach(function (k) { hg[k] = o.harga[k].nilai(); });
              return { id: o.id, nama: o.nama.value, jenis: o.jenis.value, n: Number(o.n.value), harga: hg };
            }) });
          })),
        (function () {
          var jt = h('input', { type: 'time', required: true, value: d.jamTutup || '22:00' });
          var t = d.terakhir || {}, awal = A.uang({}, String(t.sisa || 0));
          return h('section.kartu', h('h2', 'Jam closing'),
            A.form([A.kolom('Gym tutup jam', jt, 'Lonceng mengingatkan admin 30 menit sebelumnya untuk tutup kasir gym (dilewati kalau kasir hari itu sudah ditutup).')],
              'Simpan jam closing', function () { return simpan({ jamTutup: jt.value }); }),
            h('h3', 'Uang laci gym awal'),
            t.id ? h('div.info-awal', h('p', 'Sudah tidak bisa diubah karena tutup kasir gym pertama sudah dilakukan.'),
                h('div.baris-ringkas', h('span', 'Sisa di laci untuk besok'), h('b', A.rp(t.sisa))))
              : A.form([h('p.redup', 'Modal kembalian di laci gym sebelum aplikasi dipakai. Hanya bisa diisi sebelum tutup kasir gym pertama. Sekarang: ' + A.rp(t.sisa) + '.'),
                A.kolom('Uang di laci gym saat mulai memakai aplikasi', awal)], 'Simpan uang laci awal', function () { return simpan({ uangAwal: awal.nilai() }); }));
        })(),
        A.aturMitra && A.aturMitra(d, simpan),
        h('section.kartu', h('h2', 'Minuman dan barang'),
          h('p.redup', 'Harga jual dipakai otomatis di kasir minuman. Modal = harga scan di iPos toko (bukan harga supplier), supaya laba toko tidak terhitung dua kali. Stok dihitung dalam satuan; barang yang juga dijual per box atau pack diberi kemasan.'),
          (habis || tanpaModal) ? h('p.peringatan-stok', [habis && habis + ' barang stoknya habis', tanpaModal && tanpaModal + ' barang belum ada harga modal (laba minuman jadi kurang tepat)'].filter(Boolean).join('. ') + '.') : null,
          h('div.alat-barang', h('div.dengan-ikon', A.ikon('cari'), cari), h('div.saring-barang', { role: 'group', 'aria-label': 'Saring barang' }, tombolF)),
          h('datalist', { id: 'daftar-satuan' }, ['botol', 'kaleng', 'sachet', 'scoop', 'gelas', 'box', 'pack', 'jar', 'pcs'].map(function (x) { return h('option', { value: x }); })),
          A.form([wadahBarang, kosongCari, h('button.tambah-jenis', { type: 'button', onclick: function () {
            cari.value = ''; var o = barisBarang(); barang.push(o); wadahBarang.append(o.el); saring(); o.nama.focus();
          } }, '+ Tambah barang')], 'Simpan barang', function () {
            return simpan({ barang: barang.map(function (o) {
              var adaK = o.kNama.value.trim() || o.kIsi.value || o.kHarga.nilai();
              return { id: o.id, nama: o.nama.value, satuan: o.satuan.value, harga: o.harga.nilai(), modal: o.modal.nilai(), tambah: Number(o.tambah.value) || 0,
                kemasan: adaK ? { nama: o.kNama.value, isi: Number(o.kIsi.value) || 0, harga: o.kHarga.nilai(), modal: o.kModal.nilai() } : null, tambahKemasan: Number(o.kTambah.value) || 0,
                pakaiStok: o.id ? o.pakaiStok !== false : o.stokCek.checked };
            }) });
          })));
    });
  } };
})();
