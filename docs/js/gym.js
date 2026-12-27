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
  function labelBayar(t) { return t.status === 'belum' ? 'Belum bayar' : t.metode === 'tf' ? 'Transfer / QRIS' : 'Tunai'; }

  // ---------- Tamu harian ----------
  function formTamu(d, kategori, t) {
    t = t || {};
    var p = d.paket.filter(satuHari)[0];
    var kat = A.pilihTombol('kategori', Object.keys(d.kategori).map(function (k) { return [k, d.kategori[k]]; }), t.kategori || kategori, hitung);
    var bayar = A.pilihTombol('bayar', BAYAR, t.id ? bayarDari(t) : 'tunai');
    var nama = h('input', { maxlength: 40, value: t.nama && t.nama !== 'Tamu' ? t.nama : '', autocomplete: 'off' });
    var catatan = h('input', { maxlength: 200, value: t.catatan || '' });
    var harga = h('p.total');
    function hitung() { harga.textContent = p.nama + ' · ' + A.rp(p.harga[kat ? kat.nilai() : kategori]); }
    hitung();
    var dlg = A.dialog(t.id ? 'Ubah tamu harian' : 'Tamu harian', A.form([harga, A.kolom('Kategori', kat), A.kolom('Pembayaran', bayar),
      A.kolom('Nama (boleh kosong)', nama), A.kolom('Catatan (boleh kosong)', catatan)], 'Simpan', function () {
      return A.api('gymSimpan', Object.assign({ id: t.id, paket: p.id, kategori: kat.nilai(), nama: nama.value, catatan: catatan.value }, kirimBayar(bayar.nilai())))
        .then(function () { dlg.close(); A.pesan('Tersimpan.'); segarkan(); });
    }));
  }

  // ---------- Member: daftar atau perpanjang ----------
  function formMember(d, opsi) {
    opsi = opsi || {};
    var t = opsi.ubah || {}, hari = d.hariIni;
    var member = opsi.member || (t.memberId ? d.member.filter(function (m) { return m.id === t.memberId; })[0] : null);
    var paketMember = d.paket.filter(function (p) { return !satuHari(p); });
    var label = function (m) { return m.nama + (m.hp ? ' · ' + m.hp : '') + (m.aktif ? ' (aktif s.d. ' + tglPendek(m.sampai) + ')' : ''); };
    var cari = h('input', { list: 'daftar-member', autocomplete: 'off', maxlength: 80, placeholder: 'Ketik nama member lama, atau nama baru' });
    var hp = h('input', { type: 'tel', maxlength: 20, autocomplete: 'off', value: member ? member.hp : '' });
    var kat = A.pilihTombol('kategori', Object.keys(d.kategori).map(function (k) { return [k, d.kategori[k]]; }), t.kategori || (member && member.kategori) || 'local', hitung);
    var paket = A.pilihan({ required: true }, paketMember.map(function (p) { return [p.id, p.nama + ' (' + lamaPaket(p) + ')']; }), t.paket || (paketMember[paketMember.length - 1] || {}).id);
    var mulai = h('input', { type: 'date', required: true });
    var bonus = h('input', { type: 'number', min: 0, max: ADMIN_ROLE() ? 31 : 2, inputmode: 'numeric', value: t.bonus || 0 });
    var alasan = h('input', { maxlength: 100, value: t.bonusAlasan || '' }), kolomAlasan = A.kolom('Alasan bonus', alasan);
    var bayar = A.pilihTombol('bayar', BAYAR, t.id ? bayarDari(t) : 'tunai');
    var catatan = h('input', { maxlength: 200, value: t.catatan || '' });
    var ringkas = h('div.kotak-hasil', { 'aria-live': 'polite' }), infoMember = h('p.redup');
    var kolomBaru = h('div.kolom-grup', A.kolom('Nomor HP (boleh kosong)', hp));

    function pilihMember() {
      member = d.member.filter(function (m) { return label(m) === cari.value || m.nama.toLowerCase() === cari.value.trim().toLowerCase(); })[0] || null;
      if (member) {
        infoMember.textContent = member.aktif ? 'Member lama, masih aktif ' + member.sisa + ' hari lagi. Paket baru menyambung setelah ' + tglPendek(member.sampai) + '.' : 'Member lama, paketnya sudah habis.';
        hp.value = member.hp || ''; kat.querySelector('input[value="' + member.kategori + '"]').checked = true;
      } else infoMember.textContent = cari.value.trim() ? 'Member baru.' : '';
      mulai.value = member && member.aktif ? geser(member.sampai, 1) : hari;
      hitung();
    }
    function hitung() {
      var p = paketMember.filter(function (x) { return x.id === paket.value; })[0];
      if (!p || !mulai.value) return;
      var b = Math.max(0, Number(bonus.value) || 0), akhir = geser(akhirPaket(mulai.value, p), b);
      kolomAlasan.hidden = !b; alasan.required = b > 0;
      A.ganti(ringkas, h('div.baris-hasil', h('span', 'Harga'), h('b', A.rp(p.harga[kat.nilai()]))),
        h('div.baris-hasil', h('span', 'Berlaku'), h('b', tglPendek(mulai.value) + ' – ' + tglPendek(akhir))),
        h('div.baris-hasil', h('span', 'Lama'), h('b', lamaHari(mulai.value, akhir) + ' hari' + (b ? ' (termasuk bonus ' + b + ')' : ''))));
    }
    cari.addEventListener('change', pilihMember); cari.addEventListener('input', pilihMember);
    [paket, mulai].forEach(function (x) { x.addEventListener('change', hitung); }); bonus.addEventListener('input', hitung);

    var isian = [];
    if (member || t.id) {
      isian.push(h('div.member-pilih', h('b', member ? member.nama : t.nama), member && member.hp && h('span.redup', member.hp)));
      mulai.value = t.mulai || (member && member.aktif ? geser(member.sampai, 1) : hari);
    } else {
      isian.push(A.kolom('Nama member', cari), h('datalist', { id: 'daftar-member' }, d.member.map(function (m) { return h('option', { value: label(m) }); })), infoMember, kolomBaru);
      mulai.value = hari;
    }
    if (member && !t.id && member.aktif) isian.push(h('p.redup', 'Masih aktif ' + member.sisa + ' hari lagi. Paket baru menyambung setelah ' + tglPendek(member.sampai) + '.'));
    isian.push(A.kolom('Kategori', kat), A.kolom('Paket', paket), A.kolom('Tanggal mulai', mulai),
      A.kolom('Bonus hari', bonus, ADMIN_ROLE() ? 'Admin bisa memberi sampai 31 hari.' : 'Staff paling banyak 2 hari. Lebih dari itu minta admin.'), kolomAlasan,
      ringkas, A.kolom('Pembayaran', bayar), A.kolom('Catatan (boleh kosong)', catatan));
    hitung();

    var dlg = A.dialog(t.id ? 'Ubah paket member' : member ? 'Perpanjang: ' + member.nama : 'Daftar member', A.form(isian, 'Simpan', function () {
      if (!member && !t.id && !cari.value.trim()) throw new Error('Isi nama member.');
      var kirim = Object.assign({ id: t.id, memberId: member ? member.id : '', nama: member ? '' : cari.value.trim(), hp: hp.value, kategori: kat.nilai(), paket: paket.value,
        mulai: mulai.value, bonus: Number(bonus.value) || 0, bonusAlasan: alasan.value, catatan: catatan.value }, kirimBayar(bayar.nilai()));
      return A.api('gymSimpan', kirim).then(function (r) {
        dlg.close(); A.pesan('Tersimpan. Berlaku sampai ' + tglPendek(r.sampai) + '.'); segarkan();
      });
    }));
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
  function pengingatGym(m) {
    var en = m.kategori === 'foreigner';
    if (en) return 'Hi ' + m.nama + ', this is The Central Gym. ' + (m.aktif ? 'Your membership ends on ' + tglPendek(m.sampai) + ' (' + m.sisa + ' day/s left).' : 'Your membership ended on ' + tglPendek(m.sampai) + '.') + ' Would you like to renew? We would love to see you again!';
    return 'Halo ' + m.nama + ', dari The Central Gym. ' + (m.aktif ? 'Masa aktif member Anda berakhir ' + tglPendek(m.sampai) + ' (sisa ' + m.sisa + ' hari).' : 'Masa aktif member Anda sudah berakhir ' + tglPendek(m.sampai) + '.') + ' Mau diperpanjang? Kami tunggu kedatangannya.';
  }

  function barisKunjungan(t, d, opsi) {
    opsi = opsi || {};
    var hp = opsi.hp || (d && t.memberId ? ((d.member || []).filter(function (m) { return m.id === t.memberId; })[0] || {}).hp : '');
    return h('li.catatan',
      h('div', h('b', t.nama + (t.memberId ? '' : '')), h('span', t.paketNama + ' · ' + t.kategoriNama),
        t.memberId && h('span', tglPendek(t.mulai) + ' – ' + tglPendek(t.sampai) + (t.bonus ? ' · bonus ' + t.bonus + ' hari (' + t.bonusAlasan + ')' : '')),
        t.catatan && h('span.redup', t.catatan),
        h('span.redup', (opsi.tanggal ? A.tglPanjang(t.tanggal) + ' · ' : A.jam(t.dibuat) + ' · ') + t.olehNama)),
      h('div.kanan', h('b.nominal.' + (t.status === 'belum' ? 'minus' : 'plus'), A.rp(t.harga)), h('span.redup', labelBayar(t)),
        h('div.aksi',
          t.status === 'belum' && h('button.utama', { type: 'button', onclick: function () { lunaskan(t); } }, 'Lunas'),
          t.status === 'lunas' && A.tombolWa('Kwitansi', hp, function () { return kwitansiGym(t); }),
          d && t.bolehUbah && h('button', { type: 'button', onclick: function () { if (t.memberId) formMember(d, { ubah: t }); else formTamu(d, t.kategori, t); } }, 'Ubah'),
          d && t.bolehUbah && h('button', { type: 'button', onclick: function () { hapusKunjungan(t); } }, 'Hapus'))));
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
      var tamu = d.kunjungan.filter(function (k) { return !k.memberId; }).length;
      return h('div.gym',
        h('section.ringkas-kas',
          h('div.ringkas-kas-isi', h('p', 'Pendapatan hari ini'), h('p.besar', A.rp(tunai + tf)),
            h('div.kas-pecah', h('span', 'Tunai ', h('b', A.rp(tunai))), h('span', 'Transfer/QRIS ', h('b', A.rp(tf)))),
            h('p.redup', tamu + ' tamu harian · ' + (d.kunjungan.length - tamu) + ' paket member' + (d.belum.length ? ' · ' + d.belum.length + ' belum bayar' : ''))),
          d.admin && h('button.tutup-di-kas', { type: 'button', onclick: function () { A.buka('gymTutup'); } }, A.ikon('kunci'), 'Tutup kasir gym')),
        h('div.gym-masuk',
          h('section.kartu-kasir', h('h2', A.ikon('kasir'), 'Tamu harian', p1 && h('small', p1.nama)),
            p1 ? h('div.tombol-tamu', Object.keys(d.kategori).map(function (k) {
              return h('button', { type: 'button', onclick: function () { formTamu(d, k); } }, h('span', d.kategori[k]), h('b', A.rp(p1.harga[k])));
            })) : h('p.galat', 'Paket 1 hari belum diatur.')),
          h('section.kartu-kasir', h('h2', A.ikon('orang'), 'Member'),
            h('button.utama.lebar', { type: 'button', onclick: function () { formMember(d); } }, 'Daftar / perpanjang member'),
            h('button.polos', { type: 'button', onclick: function () { A.buka('gymMember'); } }, 'Lihat daftar member ›'))),
        d.belum.length > 0 && h('section.belum-bayar', h('h2.subjudul', 'Belum bayar (' + d.belum.length + ')'), A.daftarCari({ data: d.belum, kelas: 'ul.daftar.catatan-daftar', per: 5,
          cari: teksKunjungan, placeholder: 'Cari nama', baris: function (t) { return barisKunjungan(t, d, { tanggal: true }); } })),
        d.kas.length > 0 && h('section', h('h2.subjudul', 'Pengeluaran kas (belum tutup kasir)'), A.daftarKas(d.kas)),
        h('div.judul-dengan-aksi', h('h2.subjudul', 'Catatan hari ini (' + d.kunjungan.length + ')'),
          h('button', { type: 'button', onclick: function () { A.formKas({ lokasi: 'gym', unit: 'gym', barangGym: d.barang.filter(function (b) { return b.pakaiStok !== false; }) }); } }, 'Pengeluaran kas')),
        A.daftarCari({ data: d.kunjungan, kelas: 'ul.daftar.catatan-daftar', per: 15, cari: teksKunjungan, placeholder: 'Cari nama, paket, nominal',
          kosong: 'Belum ada tamu hari ini.', baris: function (t) { return barisKunjungan(t, d); } }));
    });
  } };

  // ---------- Member ----------
  function detailMember(m, d) {
    var nama = h('input', { required: true, maxlength: 40, value: m.nama }), hp = h('input', { type: 'tel', maxlength: 20, value: m.hp || '' });
    var catatan = h('input', { maxlength: 200, value: m.catatan || '' });
    var dlg = A.dialog(m.nama, h('div',
      h('p.hasil-kas.' + (m.aktif ? (m.sisa <= 3 ? 'lebih' : 'pas') : 'kurang'), m.aktif ? 'Aktif, sisa ' + m.sisa + ' hari' : 'Sudah habis'),
      m.sampai && h('div.baris-hasil', h('span', 'Berlaku sampai'), h('b', A.tglPanjang(m.sampai))),
      h('div.baris-hasil', h('span', 'Kategori'), h('b', m.kategoriNama)),
      h('button.utama.lebar', { type: 'button', onclick: function () { dlg.close(); A.api('gymHariIni').then(function (x) { formMember(x, { member: x.member.filter(function (y) { return y.id === m.id; })[0] }); }); } }, 'Perpanjang'),
      h('h3', 'Riwayat paket'),
      A.daftarCari({ data: m.riwayat, kelas: 'ul.daftar.catatan-daftar', per: 5, kosong: 'Riwayat lama sudah diarsip.', baris: function (t) { return barisKunjungan(t, null, { tanggal: true, hp: m.hp }); } }),
      h('details', h('summary', 'Ubah data member'), A.form([A.kolom('Nama', nama), A.kolom('Nomor HP', hp), A.kolom('Catatan', catatan)], 'Simpan', function () {
        return A.api('gymUbahMember', { id: m.id, nama: nama.value, hp: hp.value, catatan: catatan.value }).then(function () { dlg.close(); A.pesan('Tersimpan.'); segarkan(); });
      }))));
    dlg.classList.add('lebar');
  }

  P.gymMember = { nama: 'Member Gym', label: 'Daftar member', grup: GRUP, urut: 23, role: GYM, isi: function () {
    return A.api('gymMember').then(function (d) {
      var item = function (m) {
        return h('li.klik', { tabindex: 0, role: 'button', onclick: function () { detailMember(m, d); }, onkeydown: function (e) { if (e.key === 'Enter') detailMember(m, d); } },
          h('div', h('b', m.nama), h('span.redup', m.kategoriNama + (m.hp ? ' · ' + m.hp : '') + (m.sampai ? ' · s.d. ' + tglPendek(m.sampai) : ''))),
          h('div.kanan', h('span.tanda.' + (!m.aktif ? '' : m.sisa <= 3 ? 'awas' : 'baik'), m.aktif ? m.sisa + ' hari' : 'Habis'),
            m.hp && ((m.aktif && m.sisa <= 3) || (!m.aktif && m.sampai && m.sampai >= baruHabis)) && A.tombolWa('Ingatkan', m.hp, function () { return pengingatGym(m); })));
      };
      var baruHabis = new Date(Date.parse(d.hariIni + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10); // habis dalam 7 hari terakhir
      var aktif = d.member.filter(function (m) { return m.aktif; }), segera = aktif.filter(function (m) { return m.sisa <= 3; });
      var tab = A.pilihTombol('member-tab', [['aktif', 'Aktif (' + aktif.length + ')'], ['segera', 'Hampir habis (' + segera.length + ')'], ['habis', 'Sudah habis (' + (d.member.length - aktif.length) + ')']],
        'aktif', function () { daftar.segarkan(); });
      tab.classList.add('pil');
      var daftar = A.daftarCari({ data: d.member, per: 15, alat: tab, placeholder: 'Cari nama atau nomor HP', cari: function (m) { return m.nama + ' ' + (m.hp || '') + ' ' + (m.hp || '').replace(/\D/g, ''); },
        saring: function (m) { var t = tab.nilai(); return t === 'habis' ? !m.aktif : t === 'segera' ? m.aktif && m.sisa <= 3 : m.aktif; },
        baris: item, kosong: 'Tidak ada member di sini.' });
      return h('div.sempit', h('button.utama.lebar', { type: 'button', onclick: function () { A.api('gymHariIni').then(function (x) { formMember(x); }); } }, 'Daftar member baru'), daftar);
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
      var stokSisa = function (b) { return b.pakaiStok === false ? Infinity : b.stok - (keranjang[b.id] || 0); };
      function gambar() {
        var ids = Object.keys(keranjang).filter(function (k) { return keranjang[k] > 0; }), total = 0;
        d.barang.forEach(function (b) {
          var el = tombol[b.id], n = keranjang[b.id] || 0;
          el.querySelector('.jumlah').textContent = n ? n : '';
          el.querySelector('.sisa').textContent = b.pakaiStok === false ? '' : 'stok ' + stokSisa(b);
          el.disabled = stokSisa(b) <= 0;
          el.classList.toggle('dipilih', n > 0);
        });
        isiKeranjang.replaceChildren.apply(isiKeranjang, ids.length ? ids.map(function (k) {
          var b = d.barang.filter(function (x) { return x.id === k; })[0], sub = b.harga * keranjang[k]; total += sub;
          return h('div.keranjang-baris', h('span', b.nama), h('div.jumlah-atur',
            h('button', { type: 'button', 'aria-label': 'Kurangi ' + b.nama, onclick: function () { keranjang[k]--; gambar(); } }, '−'),
            h('b', String(keranjang[k])),
            h('button', { type: 'button', 'aria-label': 'Tambah ' + b.nama, disabled: stokSisa(b) <= 0, onclick: function () { keranjang[k]++; gambar(); } }, '+')),
            h('b.angka', A.rp(sub)));
        }).concat([h('div.keranjang-total', h('span', 'Total'), h('b', A.rp(total)))]) : [h('p.redup', 'Ketuk barang untuk menambah ke keranjang.')]);
        var n = ids.reduce(function (a, k) { return a + keranjang[k]; }, 0);
        barJumlah.textContent = n + ' barang'; barTotal.textContent = A.rp(total); bar.hidden = !n;
      }
      var grid = h('div.tombol-barang', d.barang.map(function (b) {
        return tombol[b.id] = h('button', { type: 'button', onclick: function () { if (stokSisa(b) > 0) { keranjang[b.id] = (keranjang[b.id] || 0) + 1; gambar(); } } },
          h('span.jumlah'), h('b', b.nama), h('span.harga-barang', A.rp(b.harga)), h('small.sisa'));
      }));
      // Cari minuman: ketik sebagian nama; Enter menambahkan kalau hanya satu yang cocok
      var cari = h('input.cari', { type: 'search', placeholder: 'Cari minuman', 'aria-label': 'Cari minuman', autocomplete: 'off', enterkeyhint: 'done' });
      var kosong = h('p.redup', { hidden: true });
      var rata = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
      var saring = function () {
        var kata = rata(cari.value).trim().split(/\s+/).filter(Boolean), cocok = [];
        d.barang.forEach(function (b) {
          var ya = kata.every(function (k) { return rata(b.nama).indexOf(k) !== -1; });
          tombol[b.id].hidden = !ya; if (ya) cocok.push(b);
        });
        kosong.textContent = 'Tidak ada minuman yang cocok dengan "' + cari.value.trim() + '".'; kosong.hidden = cocok.length > 0;
        return cocok;
      };
      cari.addEventListener('input', saring);
      cari.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var cocok = saring().filter(function (b) { return stokSisa(b) > 0; });
        if (cocok.length === 1) { keranjang[cocok[0].id] = (keranjang[cocok[0].id] || 0) + 1; gambar(); cari.select(); }
      });
      gambar();
      kartuKasir = h('section.kartu.kasir-kartu', h('h2', 'Keranjang'), isiKeranjang, A.form([A.kolom('Dibayar dengan', bayar)], 'Bayar', function () {
          var isi = Object.keys(keranjang).filter(function (k) { return keranjang[k] > 0; }).map(function (k) { return { id: k, jumlah: keranjang[k] }; });
          if (!isi.length) throw new Error('Keranjang masih kosong.');
          return A.api('gymJual', { isi: isi, metode: bayar.nilai() }).then(function (r) { A.pesan('Terjual ' + A.rp(r.total) + '.'); segarkan(); });
        }));
      // Bilah disembunyikan saat kartu keranjang sudah terlihat
      // (batas bawah dikurangi tinggi menu bawah dan bilah ini, supaya kartu yang baru mengintip tidak dihitung)
      if (window.IntersectionObserver) new IntersectionObserver(function (e) { bar.classList.toggle('tertutup', e[0].isIntersecting); }, { rootMargin: '0px 0px -170px 0px' }).observe(kartuKasir);
      return h('div.minuman', h('div.minuman-kiri', h('div.dengan-ikon.cari-minuman', A.ikon('cari'), cari), kosong, grid), kartuKasir, bar,
        h('h2.subjudul', 'Penjualan hari ini (' + d.penjualan.length + ')'),
        A.daftarCari({ data: d.penjualan, kelas: 'ul.daftar.catatan-daftar', per: 10, cari: function (n) { return n.isi.join(' ') + ' ' + n.total + ' ' + n.olehNama; }, placeholder: 'Cari barang',
          kosong: 'Belum ada penjualan hari ini.', baris: function (n) {
          return h('li.catatan', h('div', h('b', n.isi.join(', ')), h('span.redup', A.jam(n.dibuat) + ' · ' + n.olehNama)),
            h('div.kanan', h('b.nominal.plus', A.rp(n.total)), h('span.redup', n.metode === 'tf' ? 'Transfer / QRIS' : 'Tunai'),
              n.bolehUbah && h('div.aksi', h('button', { type: 'button', onclick: function () {
                A.yakin('Hapus penjualan?', n.isi.join(', ') + ' · ' + A.rp(n.total) + ' akan dihapus dan stoknya dikembalikan.', 'Hapus', true).then(function (ya) {
                  if (ya) A.api('gymHapusJual', { nota: n.nota }).then(function () { A.pesan('Dihapus.'); segarkan(); }, function (e) { A.pesan(e.message, true); });
                });
              } }, 'Hapus'))));
        } }));
    });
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
      var tanggal = h('input', { type: 'date', required: true, max: d.hariIni, min: min || undefined, value: bawaan });
      var fisik = A.uang({ required: true }), setor = A.uang({}, '0'), catatan = h('textarea', { maxlength: 300, rows: 3 }), labelCatatan = A.kolom('Catatan (boleh kosong)', catatan);
      var seharusnya = d.uangKemarin + d.masuk - d.keluar, hasil = h('div.kotak-hasil', { 'aria-live': 'polite' });
      var baris = function (k, n) { return h('tr', h('td', k), h('td.angka', A.rp(n))); };
      function hitung() {
        var s = fisik.nilai() - seharusnya;
        A.ganti(hasil, h('div.baris-hasil', h('span', 'Seharusnya'), h('b', A.rp(seharusnya))), h('div.baris-hasil', h('span', 'Uang fisik'), h('b', fisik.value ? A.rp(fisik.nilai()) : '-')),
          fisik.value ? hasilKas(s) : h('p.redup', 'Isi uang fisik untuk melihat hasilnya.'),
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
      var muatTanggal = function () {
        var t = tanggal.value;
        if (!t) return;
        A.api('gymKasir', t < d.hariIni ? { sampai: t } : {}).then(function (x) {
          if (tanggal.value !== t) return;
          d = x; seharusnya = d.uangKemarin + d.masuk - d.keluar; hitung(); gambarRincian();
          A.ganti(infoSusulan, t < d.hariIni && h('p.catatan-susulan', 'Tutup susulan ' + A.tglPanjang(t) + ': hanya catatan hari itu (termasuk sebelum jam 06.00 besoknya). ' +
            (d.sesudahnya ? d.sesudahnya + ' catatan sesudahnya tetap terbuka. ' : '') + 'Isi uang fisik untuk tanggal itu.'));
        }, function (e) { A.pesan(e.message, true); });
      };
      tanggal.addEventListener('change', muatTanggal);
      hitung(); gambarRincian();
      if (bawaan < d.hariIni) muatTanggal();
      return h('div.tutup',
        h('section.kartu', h('h2', 'Hitung laci gym'), A.form([A.kolom('Tanggal', tanggal, 'Catatan setelah tengah malam (sampai jam 06.00) masuk ke tanggal sebelumnya.'), infoSusulan, A.kolom('Uang fisik di laci (hasil hitung)', fisik), A.kolom('Disetor ke bos', setor), hasil, labelCatatan], 'Tutup kasir gym', function () {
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
        })),
        h('section.kartu', h('h2', 'Rincian untuk tanggal ini'), h('div.rincian', rincianWadah),
          h('p.redup', 'Transfer dan QRIS tidak dihitung karena uangnya langsung masuk rekening. Tamu yang belum bayar baru dihitung saat dilunasi tunai.')));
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
    function muat(b) {
      A.ganti(wadah, A.memuat());
      A.api('gymRiwayat', b ? { bulan: b } : {}).then(function (r) {
        bulan.value = r.bulan;
        var x = r.rekap, angka = function (k, n, uang, kelas) { return h('div.angka-kartu' + (kelas ? '.' + kelas : ''), h('span', k), h('b', uang === false ? String(n || 0) : A.rp(n || 0))); };
        A.ganti(wadah, 
          h('div.angka-grid', angka('Total pendapatan', x.total), angka('Paket tunai', x.pendapatanTunai), angka('Paket transfer/QRIS', x.pendapatanTf),
            angka('Minuman tunai', x.minumanTunai), angka('Minuman transfer/QRIS', x.minumanTf),
            angka('Modal minuman terjual', x.minumanModal), angka('Laba minuman', x.minumanLaba, true, x.minumanLaba < 0 ? 'minus' : ''),
            angka('Belum bayar', x.belum, true, x.belum ? 'minus' : ''), angka('Tamu harian', x.tamu, false), angka('Paket member', x.paket, false),
            Object.keys(r.kategori).map(function (k) { return angka('Tamu ' + r.kategori[k], x['tamu_' + k], false); }), angka('Bonus hari diberikan', x.bonusHari, false)),
          h('div.alat-cari', (function () {
            return [h('button', { type: 'button', onclick: function () {
              var b = [['Tanggal', 'Jenis', 'Nama', 'Kategori/Barang', 'Paket/Jumlah', 'Harga', 'Bayar', 'Status', 'Dicatat']];
              r.hari.slice().reverse().forEach(function (x) {
                x.kunjungan.forEach(function (t) { b.push([t.tanggal, t.memberId ? 'Member' : 'Tamu harian', t.nama, t.kategoriNama, t.paketNama, t.harga, t.metode === 'tf' ? 'Transfer/QRIS' : t.metode ? 'Tunai' : '', t.status, t.olehNama]); });
                x.penjualan.forEach(function (j) { b.push([x.tanggal, 'Minuman', '', j.nama, j.jumlah, j.total, j.metode === 'tf' ? 'Transfer/QRIS' : 'Tunai', 'lunas', j.olehNama]); });
              });
              A.unduhCsv('Riwayat-Gym-' + r.bulan + '.csv', b);
            } }, 'Unduh CSV bulan ini')];
          })()),
          r.arsip && h('p.redup', 'Dibuka dari arsip.'),
          x.minumanTanpaModal > 0 && h('p.galat', x.minumanTanpaModal + ' botol terjual belum punya harga modal, jadi laba minuman terlihat lebih besar. Isi modalnya di Pengaturan Gym; penjualan itu ikut terhitung ulang.'),
          (function () {
            var semua = [];
            r.hari.forEach(function (x) { x.kunjungan.forEach(function (t) { semua.push(t); }); });
            var perHari = A.daftarCari({ data: r.hari, per: 10, kosong: 'Belum ada catatan di bulan ini.', baris: function (x) {
              return h('li.klik', { tabindex: 0, role: 'button', onclick: function () { detail(x); }, onkeydown: function (e) { if (e.key === 'Enter') detail(x); } },
                h('div', h('b', A.tglPanjang(x.tanggal)), h('span.redup', x.tamu + ' tamu · ' + x.paket + ' member' + (x.penjualan.length ? ' · ' + x.penjualan.length + ' minuman' : ''))),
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
      }, function (e) { A.ganti(wadah, h('p.galat', e.message)); });
      // Tutup kasir lokasi gym bulan ini
      A.api('gymRiwayatTutup', { bulan: b || undefined }).then(function (t) {
        A.ganti(tutupWadah, A.daftarCari({ data: t.tutup, per: 10, kosong: 'Belum ada tutup kasir gym di bulan ini.', baris: function (k) {
          return h('li', h('div', h('b', A.tglPanjang(k.tanggal)), h('span.redup', 'Masuk tunai ' + A.rp(k.masuk) + ' · keluar ' + A.rp(k.keluar) + ' · setor ' + A.rp(k.setor) + ' · ' + k.olehNama),
            k.catatan && h('span.redup', k.catatan)),
            h('div.kanan', h('span.tanda.' + (k.selisih === 0 ? 'baik' : 'awas'), k.selisih === 0 ? 'Pas' : (k.selisih < 0 ? 'Kurang ' : 'Lebih ') + A.rp(Math.abs(k.selisih))),
              k.terakhir && h('button', { type: 'button', onclick: function () {
                var alasan = h('input', { required: true, maxlength: 200 });
                var dlg = A.dialog('Buka ulang tutup kasir gym?', A.form([h('p', 'Catatan tunai yang sudah dihitung kembali menunggu tutup kasir berikutnya.'), A.kolom('Alasan', alasan)], 'Buka ulang', function () {
                  return A.api('gymBukaUlang', { id: k.id, alasan: alasan.value }).then(function () { dlg.close(); A.pesan('Tutup kasir gym dibuka ulang.'); muat(bulan.value); });
                }, 'bahaya'));
              } }, 'Buka ulang')));
        } }));
      }, function () {});
    }
    var tutupWadah = h('div');
    muat();
    return h('div', A.kolom('Bulan', bulan), wadah);
  } };

  // ---------- Pengaturan (admin) ----------
  P.gymAtur = { nama: 'Pengaturan Gym', label: 'Gym', grup: 'Pengaturan', urut: 61, role: ADMIN, isi: function () {
    return A.api('gymAtur').then(function (d) {
      var kat = Object.keys(d.kategori);
      var barisPaket = function (p) {
        p = p || { id: '', nama: '', jenis: 'hari', n: 1, harga: {} };
        var o = { id: p.id, nama: h('input', { required: true, maxlength: 40, value: p.nama, 'aria-label': 'Nama paket' }),
          n: h('input', { type: 'number', required: true, min: 1, max: 366, inputmode: 'numeric', value: p.n, 'aria-label': 'Lama' }),
          jenis: A.pilihan({ 'aria-label': 'Satuan' }, [['hari', 'hari'], ['bulan', 'bulan']], p.jenis), harga: {} };
        kat.forEach(function (k) { o.harga[k] = A.uang({ required: true, 'aria-label': 'Harga ' + d.kategori[k] }, p.harga[k]); });
        o.el = h('div.galon-baris.paket-baris', A.kolom('Nama paket', o.nama), h('div.kolom', h('span', 'Lama'), h('div.lama', o.n, o.jenis)),
          kat.map(function (k) { return A.kolom(d.kategori[k], o.harga[k]); }));
        return o;
      };
      var paket = d.paket.map(barisPaket), wadahPaket = h('div.galon-atur', paket.map(function (o) { return o.el; }));
      var barisBarang = function (b) {
        b = b || { id: '', nama: '', harga: '', stok: 0 };
        var o = { id: b.id, pakaiStok: b.pakaiStok, nama: h('input', { required: true, maxlength: 40, value: b.nama, 'aria-label': 'Nama barang' }),
          harga: A.uang({ required: true, 'aria-label': 'Harga ' + b.nama }, b.harga),
          modal: A.uang({ 'aria-label': 'Modal ' + b.nama }, b.modal || ''),
          tambah: h('input', { type: 'number', min: 0, max: 9999, inputmode: 'numeric', placeholder: '0', 'aria-label': 'Tambah stok ' + b.nama }),
          stokCek: h('input', { type: 'checkbox' }) };
        o.stokCek.checked = b.pakaiStok !== false;
        o.el = h('div.galon-baris.barang-gym', A.kolom('Nama', o.nama), A.kolom('Harga jual', o.harga), A.kolom('Modal', o.modal),
          b.id ? h('div.kolom', h('span', 'Stok sekarang'), h('b.stok', b.pakaiStok === false ? '-' : String(b.stok))) : h('label.centang', o.stokCek, 'Pakai stok'),
          (b.pakaiStok !== false || !b.id) ? A.kolom('Tambah stok', o.tambah) : h('span'));
        return o;
      };
      var barang = d.barang.map(barisBarang), wadahBarang = h('div.galon-atur', barang.map(function (o) { return o.el; }));
      var simpan = function (data) { return A.api('gymSimpanAtur', data).then(function () { A.pesan('Pengaturan disimpan.'); segarkan(); }); };
      return h('div.unit',
        h('section.kartu', h('h2', 'Paket dan harga'), h('p.redup', 'Lama "bulan" dihitung sebulan kalender dikurangi satu hari, misalnya 5 Juni sampai 4 Juli. Paket 1 hari dipakai untuk tombol tamu harian.'),
          A.form([wadahPaket, h('button', { type: 'button', onclick: function () { var o = barisPaket(); paket.push(o); wadahPaket.append(o.el); } }, 'Tambah paket')], 'Simpan paket', function () {
            return simpan({ paket: paket.map(function (o) {
              var hg = {}; kat.forEach(function (k) { hg[k] = o.harga[k].nilai(); });
              return { id: o.id, nama: o.nama.value, jenis: o.jenis.value, n: Number(o.n.value), harga: hg };
            }) });
          })),
        h('section.kartu', h('h2', 'Minuman dan barang'), h('p.redup', 'Harga jual dipakai otomatis di kasir minuman. Modal = harga scan di iPos toko (bukan harga supplier), supaya laba toko tidak terhitung dua kali. Barang tanpa stok (misalnya takaran protein) tidak ikut opname.'),
          A.form([wadahBarang, h('button', { type: 'button', onclick: function () { var o = barisBarang(); barang.push(o); wadahBarang.append(o.el); } }, 'Tambah barang')], 'Simpan barang', function () {
            return simpan({ barang: barang.map(function (o) {
              return { id: o.id, nama: o.nama.value, harga: o.harga.nilai(), modal: o.modal.nilai(), tambah: Number(o.tambah.value) || 0, pakaiStok: o.id ? o.pakaiStok !== false : o.stokCek.checked };
            }) });
          })));
    });
  } };
})();
