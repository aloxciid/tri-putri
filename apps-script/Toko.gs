/**
 * TOKO TRI PUTRI
 * Penjualan tetap di iPos. Di sini staff mencatat semua yang membuat uang kasir berbeda dari
 * penjualan iPos, lalu tutup kasir menghitung uang yang seharusnya ada dan mencocokkannya.
 *
 * Uang seharusnya = uang kemarin + penjualan iPos + jumlah efek semua transaksi (lihat efekKas_).
 * Transaksi tanpa tutupId masih "terbuka": boleh diubah. Setelah tutup kasir, terkunci.
 */

var TOKO_JENIS = {
  transfer:  'Transfer',
  tarik:     'Tarik tunai',
  supplier:  'Bayar supplier',
  bon:       'Bon pelanggan',
  bayarbon:  'Bayar bon',
  rumah:     'Rumah',
  breakfast: 'Breakfast',
  galon:     'Galon / gas',
  nontunai:  'Penjualan TF / QRIS',
  ambilbos:  'Ambil dari bos',
  agen:      'Isi saldo agen',
  masuk:     'Pemasukan lain',
  keluar:    'Pengeluaran lain'
};

var TOKO_BAWAAN = {
  bank: ['BRI', 'BNI', 'Mandiri', 'BCA', 'BSI', 'CIMB Niaga', 'DANA', 'Lainnya'],
  nontunai: ['Komputer', 'Rokok Dane'],
  galon: [
    { id: 'narmada', nama: 'Galon Narmada', harga: 70000, stok: 0 },
    { id: 'aqua', nama: 'Galon Aqua', harga: 70000, stok: 0 },
    { id: 'cleo', nama: 'Galon Cleo', harga: 70000, stok: 0 },
    { id: 'gas12', nama: 'Tabung gas 12 kg', harga: 620000, stok: 0 },
    { id: 'gas55', nama: 'Tabung gas 5,5 kg', harga: 395000, stok: 0 },
    { id: 'gas3', nama: 'Tabung gas 3 kg', harga: 180000, stok: 0 }
  ]
};

function aturToko_(k) { return ambilAtur_('toko.' + k, TOKO_BAWAAN[k]); }

/** Pengaruh satu transaksi pada uang tunai di kasir. */
function efekKas_(t) {
  var n = Number(t.nominal) || 0, a = Number(t.admin) || 0, tunai = t.metode !== 'tf';
  switch (t.jenis) {
    case 'transfer': return n + a;          // pelanggan menyerahkan uang + biaya admin
    case 'tarik': return a - n;             // kita menyerahkan uang, admin diterima
    case 'bayarbon': case 'masuk': return tunai ? n : 0;
    case 'ambilbos': case 'galon': return n;
    case 'supplier': case 'agen': return tunai ? -n : 0;
    case 'bon': case 'rumah': case 'breakfast': case 'nontunai': case 'keluar': return -n; // tercatat di iPos tapi uangnya tidak ada
  }
  return 0;
}

/** Rincian untuk layar tutup kasir. Yang tidak memengaruhi kas masuk ke "info". */
function ringkasToko_(rows) {
  var r = { masuk: {}, keluar: {}, info: {}, jumlah: rows.length, admin: 0, gratis: 0, kas: 0 };
  rows.forEach(function (t) { r.kas += efekKas_(t); });
  var tambah = function (grup, k, n) { if (n) r[grup][k] = (r[grup][k] || 0) + n; };
  rows.forEach(function (t) {
    var n = Number(t.nominal) || 0, tunai = t.metode !== 'tf';
    if (t.jenis === 'transfer' || t.jenis === 'tarik') {
      tambah(t.jenis === 'transfer' ? 'masuk' : 'keluar', TOKO_JENIS[t.jenis], n);
      tambah('masuk', 'Biaya admin', Number(t.admin) || 0);
      r.admin += Number(t.admin) || 0;
      if (t.gratis) r.gratis++;
    } else if (t.jenis === 'supplier' || t.jenis === 'agen' || t.jenis === 'bayarbon') {
      var nama = TOKO_JENIS[t.jenis] + (tunai ? ' (tunai)' : ' (TF)');
      tambah(!tunai ? 'info' : t.jenis === 'bayarbon' ? 'masuk' : 'keluar', nama, n);
    } else if (t.jenis === 'masuk' && !tunai) {
      tambah('info', 'Pemasukan lain (TF)', n);
    } else {
      tambah(efekKas_(t) >= 0 ? 'masuk' : 'keluar', TOKO_JENIS[t.jenis], n);
    }
  });
  return r;
}

function sesiToko_(sesi) {
  if (ROLE[sesi.r].unit.indexOf('toko') === -1) throw tolak_('Anda tidak punya akses ke toko.', 'AKSES');
}
var adminRole_ = function (sesi) { return sesi.r === 'superadmin' || sesi.r === 'admin'; };

function terakhirToko_() { return ambilAtur_('toko.terakhir', { tanggal: '', sisa: 0, id: '' }); }

function transaksiTerbuka_() { return bacaTabel_('Toko_Transaksi').filter(function (t) { return t.tutupId === ''; }); }

function publikTransaksi_(t, sesi) {
  return {
    id: t.id, jenis: t.jenis, jenisNama: TOKO_JENIS[t.jenis], nama: t.nama, bank: t.bank, nominal: Number(t.nominal),
    admin: Number(t.admin) || 0, gratis: t.gratis, metode: t.metode, cara: t.cara, item: t.item, jumlah: Number(t.jumlah) || 0,
    foto1: t.foto1, foto2: t.foto2, catatan: t.catatan, olehNama: t.olehNama, dibuat: t.dibuat, efek: efekKas_(t),
    bolehUbah: !!sesi && t.tutupId === '' && (adminRole_(sesi) || t.oleh === sesi.u)
  };
}

function aksiTokoHariIni_(d, sesi) {
  sesiToko_(sesi);
  var rows = transaksiTerbuka_(), akhir = terakhirToko_();
  return {
    transaksi: rows.map(function (t) { return publikTransaksi_(t, sesi); }).reverse(),
    ringkasan: ringkasToko_(rows), uangKemarin: akhir.sisa, terakhir: akhir.tanggal, hariIni: hariIni_(),
    bank: aturToko_('bank'), nontunai: aturToko_('nontunai'), galon: aturToko_('galon'),
    pelanggan: bacaTabel_('Toko_Pelanggan').map(function (p) { return { id: p.id, nama: p.nama, saldo: Number(p.saldo) }; })
      .sort(function (a, b) { return a.nama < b.nama ? -1 : 1; }),
    supplier: bacaTabel_('Toko_Supplier').map(function (s) { return s.nama; }).sort(),
    admin: adminRole_(sesi)
  };
}

// ---------- Simpan dan hapus ----------

function cariPelanggan_(nama) {
  var k = nama.toLowerCase();
  return bacaTabel_('Toko_Pelanggan').filter(function (p) { return p.nama.toLowerCase() === k; })[0] || null;
}

/**
 * Ubah saldo bon dan stok galon dari keadaan "lama" (transaksi sebelum diubah, atau null)
 * ke "baru" (atau null bila dihapus). Semua diperiksa dulu, baru ditulis, supaya tidak setengah jadi.
 */
function terapkanToko_(lama, baru) {
  var bon = {}, galon = {};
  [[lama, -1], [baru, 1]].forEach(function (x) {
    var t = x[0], arah = x[1];
    if (!t) return;
    if (t.jenis === 'bon' || t.jenis === 'bayarbon') {
      var k = t.nama.toLowerCase();
      bon[k] = bon[k] || { nama: t.nama, n: 0, bayar: false, kembali: 0 };
      var d = Number(t.nominal) * arah * (t.jenis === 'bon' ? 1 : -1);
      bon[k].n += d;
      if (arah < 0) bon[k].kembali += d;
      if (t.jenis === 'bayarbon' && arah > 0) bon[k].bayar = true;
    }
    if (t.jenis === 'galon') galon[t.item] = (galon[t.item] || 0) - Number(t.jumlah) * arah;
  });

  var tulisPelanggan = [];
  Object.keys(bon).forEach(function (k) {
    var b = bon[k], p = cariPelanggan_(b.nama);
    if (!b.n) return;
    if (!p && b.bayar) throw tolak_(b.nama + ' tidak punya bon.');
    var saldo = (p ? Number(p.saldo) : 0) + b.n;
    if (saldo < 0 && !b.bayar) throw tolak_('Bon ' + p.nama + ' sudah dibayar. Ubah atau hapus dulu catatan pembayarannya.');
    if (saldo < 0) throw tolak_('Sisa bon ' + (p ? p.nama : b.nama) + ' tinggal ' + rp_((p ? Number(p.saldo) : 0) + b.kembali) + '. Pembayaran tidak boleh melebihi sisa bon.');
    tulisPelanggan.push([p, b.nama, saldo]);
  });
  var daftar = null, ubahGalon = false;
  Object.keys(galon).forEach(function (id) {
    if (!galon[id]) return;
    daftar = daftar || aturToko_('galon');
    var g = daftar.filter(function (x) { return x.id === id; })[0];
    if (!g) throw tolak_('Jenis galon/gas tidak ada.');
    var stok = Number(g.stok) + galon[id];
    if (stok < 0) throw tolak_('Stok ' + g.nama + ' tinggal ' + (stok - galon[id] + (lama && lama.item === id ? Number(lama.jumlah) : 0)) + '. Minta admin memperbarui stok.');
    g.stok = stok; ubahGalon = true;
  });

  tulisPelanggan.forEach(function (x) {
    if (x[0]) { x[0].saldo = String(x[2]); x[0].diubah = sekarangIso_(); ubahBaris_('Toko_Pelanggan', x[0]); }
    else tambahBaris_('Toko_Pelanggan', [{ id: 'P' + acakHex_().slice(0, 10), nama: x[1], saldo: String(x[2]), diubah: sekarangIso_() }]);
  });
  if (ubahGalon) setAtur_('toko.galon', daftar);
}

function rp_(n) { return 'Rp' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

function aksiTokoSimpan_(d, sesi) {
  sesiToko_(sesi);
  var jenis = cekPilihan_(d.jenis, Object.keys(TOKO_JENIS), 'Jenis catatan'), lama = null;
  if (d.id) {
    lama = bacaTabel_('Toko_Transaksi').filter(function (t) { return t.id === String(d.id); })[0];
    if (!lama) throw tolak_('Catatan tidak ditemukan.');
    if (lama.tutupId) throw tolak_('Catatan ini sudah ditutup kasir. Minta admin membuka ulang tutup kasirnya.');
    if (!adminRole_(sesi) && lama.oleh !== sesi.u) throw tolak_('Anda hanya bisa mengubah catatan Anda sendiri.', 'AKSES');
    if (lama.jenis !== jenis) throw tolak_('Jenis catatan tidak bisa diubah. Hapus lalu buat baru.');
  }
  var t = {
    id: lama ? lama.id : 'T' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: lama ? lama.tanggal : hariIni_(), jenis: jenis,
    nama: '', bank: '', nominal: '0', admin: '0', gratis: '', metode: 'tunai', cara: '', item: '', jumlah: '', foto1: lama ? lama.foto1 : '',
    foto2: lama ? lama.foto2 : '', catatan: cekTeks_(d.catatan, 'Catatan', 200), tutupId: '',
    oleh: lama ? lama.oleh : sesi.u, olehNama: lama ? lama.olehNama : sesi.n, dibuat: lama ? lama.dibuat : sekarangIso_(), diubah: lama ? sekarangIso_() : ''
  };
  var foto = d.foto && typeof d.foto === 'object' ? d.foto : {};

  if (jenis === 'transfer' || jenis === 'tarik') {
    t.nominal = String(cekUang_(d.nominal, 'Nominal'));
    t.bank = cekPilihan_(d.bank, aturToko_('bank'), 'Bank');
    t.nama = cekTeks_(d.nama, 'Nama pelanggan', 40);
    if (d.gratis) {
      t.gratis = cekTeks_(d.gratis, 'Yang menggratiskan', 40, true);
    } else {
      t.admin = String(cekUang_(d.admin || 0, 'Biaya admin', true));
      if (t.admin === '0') throw tolak_('Isi biaya admin, atau centang "Gratis" dan tulis siapa yang menggratiskan.');
    }
  } else if (jenis === 'supplier') {
    t.nama = cekTeks_(d.nama, 'Nama supplier', 60, true);
    t.nominal = String(cekUang_(d.nominal, 'Jumlah dibayar'));
    t.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
    t.cara = cekPilihan_(d.cara, ['langsung', 'tagihan'], 'Jenis pembayaran');
    if (foto.nota) t.foto1 = simpanFoto_(foto.nota, 'toko', 'nota', sesi);
    if (t.metode === 'tf' && foto.bukti) t.foto2 = simpanFoto_(foto.bukti, 'toko', 'buktitf', sesi);
    if (t.metode === 'tunai') t.foto2 = '';
    if (!t.foto1) throw tolak_('Foto nota wajib dilampirkan.');
    if (t.metode === 'tf' && !t.foto2) throw tolak_('Foto bukti transfer wajib dilampirkan.');
  } else if (jenis === 'bon' || jenis === 'bayarbon') {
    t.nama = cekTeks_(d.nama, 'Nama pelanggan', 40, true);
    t.nominal = String(cekUang_(d.nominal, 'Jumlah'));
    if (jenis === 'bayarbon') t.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
    var ada = cariPelanggan_(t.nama);
    if (ada) t.nama = ada.nama; // ejaan nama mengikuti yang sudah ada
  } else if (jenis === 'rumah' || jenis === 'breakfast') {
    t.nama = cekTeks_(d.nama, 'Nama barang', 80, true);
    t.jumlah = d.jumlah ? String(cekUang_(d.jumlah, 'Jumlah barang')) : '';
    t.nominal = String(cekUang_(d.nominal, 'Harga'));
  } else if (jenis === 'galon') {
    var g = aturToko_('galon').filter(function (x) { return x.id === String(d.item); })[0];
    if (!g) throw tolak_('Pilih jenis galon/gas.');
    t.item = g.id; t.nama = g.nama;
    t.jumlah = String(cekUang_(d.jumlah, 'Jumlah'));
    if (Number(t.jumlah) > 100) throw tolak_('Jumlah terlalu banyak.');
    t.nominal = String(Number(g.harga) * Number(t.jumlah)); // harga dikunci dari pengaturan
    if (lama && lama.item === g.id && lama.jumlah === t.jumlah) t.nominal = lama.nominal;
  } else if (jenis === 'nontunai') {
    t.nama = cekPilihan_(d.nama, aturToko_('nontunai'), 'Jenis penjualan');
    t.nominal = String(cekUang_(d.nominal, 'Nominal'));
  } else if (jenis === 'agen') {
    t.nama = 'CIMB Niaga';
    t.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Sumber uang');
    t.nominal = String(cekUang_(d.nominal, 'Nominal'));
  } else if (jenis === 'masuk' || jenis === 'keluar') {
    t.nama = cekTeks_(d.nama, 'Keterangan', 80, true);
    t.nominal = String(cekUang_(d.nominal, 'Nominal'));
    if (jenis === 'masuk') t.metode = cekPilihan_(d.metode || 'tunai', ['tunai', 'tf'], 'Cara terima');
  } else { // ambilbos
    t.nominal = String(cekUang_(d.nominal, 'Nominal'));
    t.nama = cekTeks_(d.nama, 'Keterangan', 80);
  }

  terapkanToko_(lama, t);
  if (lama) { t._row = lama._row; ubahBaris_('Toko_Transaksi', t); } else tambahBaris_('Toko_Transaksi', [t]);
  if (t.jenis === 'supplier' && !bacaTabel_('Toko_Supplier').some(function (s) { return s.nama.toLowerCase() === t.nama.toLowerCase(); })) {
    tambahBaris_('Toko_Supplier', [{ nama: t.nama, dibuat: sekarangIso_() }]);
  }
  catat_(sesi, lama ? 'TOKO_UBAH' : 'TOKO_CATAT', TOKO_JENIS[jenis] + ' ' + rp_(Number(t.nominal)) + (t.nama ? ' ' + t.nama : '') +
    (lama ? ' (sebelumnya ' + rp_(Number(lama.nominal)) + ')' : ''));
  return { id: t.id };
}

function aksiTokoHapus_(d, sesi) {
  sesiToko_(sesi);
  var t = bacaTabel_('Toko_Transaksi').filter(function (x) { return x.id === String(d.id); })[0];
  if (!t) throw tolak_('Catatan tidak ditemukan.');
  if (t.tutupId) throw tolak_('Catatan ini sudah ditutup kasir.');
  if (!adminRole_(sesi) && t.oleh !== sesi.u) throw tolak_('Anda hanya bisa menghapus catatan Anda sendiri.', 'AKSES');
  terapkanToko_(t, null);
  hapusBaris_('Toko_Transaksi', [t._row]);
  catat_(sesi, 'TOKO_HAPUS', TOKO_JENIS[t.jenis] + ' ' + rp_(Number(t.nominal)) + (t.nama ? ' ' + t.nama : '') + ', dicatat ' + t.olehNama);
  return {};
}

// ---------- Tutup kasir ----------

function hitungTutup_(rows, uangKemarin, penjualan) {
  var masuk = 0, keluar = 0;
  rows.forEach(function (t) {
    // Seperti buku harian lama: biaya admin tarik tunai dihitung uang masuk, tarik tunainya uang keluar
    if (t.jenis === 'tarik') { masuk += Number(t.admin) || 0; keluar += Number(t.nominal); return; }
    var e = efekKas_(t); if (e > 0) masuk += e; else keluar -= e;
  });
  return { masuk: masuk + uangKemarin + penjualan, keluar: keluar, seharusnya: uangKemarin + penjualan + masuk - keluar };
}

function aksiTokoTutup_(d, sesi) {
  sesiToko_(sesi);
  var akhir = terakhirToko_(), tanggal = cekTanggal_(d.tanggal, 'Tanggal');
  if (tanggal > hariIni_()) throw tolak_('Tanggal tutup kasir tidak boleh setelah hari ini.');
  if (akhir.tanggal && tanggal <= akhir.tanggal) throw tolak_('Tanggal ' + tanggal + ' sudah ditutup. Tutup kasir terakhir: ' + akhir.tanggal + '.');
  var penjualan = cekUang_(d.penjualan, 'Penjualan iPos', true), laba = cekUang_(d.laba, 'Laba iPos', true);
  var fisik = cekUang_(d.fisik, 'Uang fisik', true), setor = cekUang_(d.setor, 'Setor ke bos', true);
  if (setor > fisik) throw tolak_('Uang yang disetor tidak boleh lebih besar dari uang fisik.');
  var rows = transaksiTerbuka_(), h = hitungTutup_(rows, Number(akhir.sisa) || 0, penjualan), selisih = fisik - h.seharusnya;
  if (Number(d.seharusnya) !== h.seharusnya) throw tolak_('Ada catatan yang berubah sejak layar ini dibuka. Periksa lagi angkanya.', 'BERUBAH');
  var catatan = cekTeks_(d.catatan, 'Catatan', 300, selisih !== 0);
  var tutup = {
    id: 'K' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggal, uangKemarin: String(Number(akhir.sisa) || 0),
    penjualan: String(penjualan), laba: String(laba), masuk: String(h.masuk), keluar: String(h.keluar), seharusnya: String(h.seharusnya),
    fisik: String(fisik), selisih: String(selisih), setor: String(setor), sisa: String(fisik - setor),
    rincian: JSON.stringify(ringkasToko_(rows)), catatan: catatan, sebelum: JSON.stringify(akhir),
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_()
  };
  rows.forEach(function (t) { t.tutupId = tutup.id; t.tanggal = tanggal; ubahBaris_('Toko_Transaksi', t); });
  tambahBaris_('Toko_Tutup', [tutup]);
  setAtur_('toko.terakhir', { tanggal: tanggal, sisa: fisik - setor, id: tutup.id });
  hitungRekapToko_(tanggal.slice(0, 7));
  catat_(sesi, 'TOKO_TUTUP_KASIR', tanggal + ': seharusnya ' + rp_(h.seharusnya) + ', fisik ' + rp_(fisik) + ', selisih ' + rp_(selisih));
  return { selisih: selisih, sisa: fisik - setor };
}

/** Admin membuka ulang tutup kasir terakhir supaya catatannya bisa diperbaiki. */
function aksiTokoBukaUlang_(d, sesi) {
  var alasan = cekTeks_(d.alasan, 'Alasan', 200, true), akhir = terakhirToko_();
  var k = bacaTabel_('Toko_Tutup').filter(function (x) { return x.id === akhir.id; })[0];
  if (!k || k.id !== String(d.id)) throw tolak_('Hanya tutup kasir terakhir yang bisa dibuka ulang.');
  if (transaksiTerbuka_().length) throw tolak_('Masih ada catatan hari berjalan. Tutup kasir dulu, atau hapus catatan itu, sebelum membuka ulang.');
  bacaTabel_('Toko_Transaksi').forEach(function (t) { if (t.tutupId === k.id) { t.tutupId = ''; ubahBaris_('Toko_Transaksi', t); } });
  hapusBaris_('Toko_Tutup', [k._row]);
  setAtur_('toko.terakhir', JSON.parse(k.sebelum || '{}'));
  hitungRekapToko_(k.tanggal.slice(0, 7));
  catat_(sesi, 'TOKO_BUKA_ULANG', k.tanggal + ', dulu ditutup ' + k.olehNama + '. Alasan: ' + alasan);
  return {};
}

function hitungRekapToko_(bulan) {
  var a = { hari: 0, penjualan: 0, laba: 0, admin: 0, transfer: 0, tarik: 0, supplier: 0, rumah: 0, breakfast: 0, bon: 0, galon: 0, setor: 0, selisih: 0, kurang: 0, lebih: 0 };
  var tutup = {};
  bacaTabel_('Toko_Tutup').forEach(function (k) {
    if (k.tanggal.slice(0, 7) !== bulan) return;
    tutup[k.id] = true;
    a.hari++; a.penjualan += Number(k.penjualan); a.laba += Number(k.laba); a.setor += Number(k.setor);
    var s = Number(k.selisih); a.selisih += s; if (s < 0) a.kurang += -s; if (s > 0) a.lebih += s;
  });
  bacaTabel_('Toko_Transaksi').forEach(function (t) {
    if (!tutup[t.tutupId]) return;
    var n = Number(t.nominal);
    if (t.jenis === 'transfer' || t.jenis === 'tarik') { a[t.jenis] += n; a.admin += Number(t.admin) || 0; }
    if (a[t.jenis] !== undefined && t.jenis !== 'transfer' && t.jenis !== 'tarik') a[t.jenis] += n;
  });
  simpanRekap_(bulan, 'toko', a);
}

function aksiTokoRiwayat_(d, sesi) {
  sesiToko_(sesi);
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0];
  var ss = idx ? bukaSS_(idx.fileId) : null, akhir = terakhirToko_();
  var daftar = ss && !ss.getSheetByName('Toko_Tutup') ? [] : bacaTabel_('Toko_Tutup', ss);
  return {
    bulan: bulan, arsip: !!idx, rekap: bacaRekap_(bulan, 'toko'),
    tutup: daftar.filter(function (k) { return k.tanggal.slice(0, 7) === bulan; }).map(function (k) {
      return { id: k.id, tanggal: k.tanggal, seharusnya: Number(k.seharusnya), fisik: Number(k.fisik), selisih: Number(k.selisih),
        penjualan: Number(k.penjualan), laba: Number(k.laba), olehNama: k.olehNama, terakhir: k.id === akhir.id };
    }).sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; })
  };
}

function aksiTokoDetail_(d, sesi) {
  sesiToko_(sesi);
  var tgl = cekTanggal_(d.tanggal, 'Tanggal');
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === tgl.slice(0, 7); })[0], ss = idx ? bukaSS_(idx.fileId) : null;
  var ada = function (n) { return !ss || ss.getSheetByName(n); };
  var k = ada('Toko_Tutup') && bacaTabel_('Toko_Tutup', ss).filter(function (x) { return x.id === String(d.id); })[0];
  if (!k) throw tolak_('Tutup kasir tidak ditemukan.');
  var rows = ada('Toko_Transaksi') ? bacaTabel_('Toko_Transaksi', ss).filter(function (t) { return t.tutupId === k.id; }) : [];
  var o = {};
  ['tanggal', 'catatan', 'olehNama', 'dibuat'].forEach(function (x) { o[x] = k[x]; });
  ['uangKemarin', 'penjualan', 'laba', 'masuk', 'keluar', 'seharusnya', 'fisik', 'selisih', 'setor', 'sisa'].forEach(function (x) { o[x] = Number(k[x]); });
  o.rincian = JSON.parse(k.rincian || '{}');
  o.transaksi = rows.map(function (t) { return publikTransaksi_(t, null); });
  o.bisaBuka = adminRole_(sesi) && !ss && terakhirToko_().id === k.id;
  o.id = k.id;
  return o;
}

// ---------- Bon pelanggan ----------

function aksiTokoBon_(d, sesi) {
  sesiToko_(sesi);
  var semua = bacaTabel_('Toko_Transaksi');
  return {
    admin: adminRole_(sesi),
    pelanggan: bacaTabel_('Toko_Pelanggan').map(function (p) {
      var riwayat = semua.filter(function (t) { return (t.jenis === 'bon' || t.jenis === 'bayarbon') && t.nama.toLowerCase() === p.nama.toLowerCase(); })
        .slice(-20).reverse().map(function (t) { return { tanggal: t.tanggal, jenis: t.jenis, nominal: Number(t.nominal), metode: t.metode, olehNama: t.olehNama }; });
      return { id: p.id, nama: p.nama, saldo: Number(p.saldo), diubah: p.diubah, riwayat: riwayat };
    }).sort(function (a, b) { return b.saldo - a.saldo || (a.nama < b.nama ? -1 : 1); })
  };
}

/** Bon yang sudah ada sebelum aplikasi dipakai. Tidak memengaruhi kas. */
function aksiTokoBonAwal_(d, sesi) {
  var nama = cekTeks_(d.nama, 'Nama pelanggan', 40, true), n = cekUang_(d.nominal, 'Jumlah bon');
  var p = cariPelanggan_(nama);
  if (p) { p.saldo = String(Number(p.saldo) + n); p.diubah = sekarangIso_(); ubahBaris_('Toko_Pelanggan', p); }
  else tambahBaris_('Toko_Pelanggan', [{ id: 'P' + acakHex_().slice(0, 10), nama: nama, saldo: String(n), diubah: sekarangIso_() }]);
  catat_(sesi, 'TOKO_BON_AWAL', nama + ' ' + rp_(n));
  return {};
}

// ---------- Stok dan opname galon / gas ----------

function aksiTokoStok_(d, sesi) {
  sesiToko_(sesi);
  return {
    galon: aturToko_('galon'),
    opname: bacaTabel_('Toko_Opname').slice(-60).reverse().map(function (o) {
      return { tanggal: o.tanggal, nama: o.nama, sistem: Number(o.sistem), fisik: Number(o.fisik), selisih: Number(o.selisih), catatan: o.catatan, olehNama: o.olehNama, dibuat: o.dibuat };
    })
  };
}

/** Hitung fisik stok. Stok di aplikasi disamakan dengan hasil hitung, dan selisihnya tercatat. */
function aksiTokoOpname_(d, sesi) {
  sesiToko_(sesi);
  if (!Array.isArray(d.hitung) || !d.hitung.length || d.hitung.length > 20) throw tolak_('Isi hasil hitung minimal satu jenis.');
  var daftar = aturToko_('galon'), baris = [], beda = false, kini = sekarangIso_();
  d.hitung.forEach(function (x) {
    var g = daftar.filter(function (y) { return y.id === String(x.id); })[0];
    if (!g) throw tolak_('Jenis galon/gas tidak ada.');
    if (Number(x.sistem) !== Number(g.stok)) throw tolak_('Stok ' + g.nama + ' berubah sejak layar dibuka (ada penjualan baru). Muat ulang lalu hitung lagi.', 'BERUBAH');
    var fisik = cekUang_(x.fisik, 'Hasil hitung ' + g.nama, true);
    if (fisik > 99999) throw tolak_('Hasil hitung ' + g.nama + ' terlalu besar.');
    if (fisik !== Number(g.stok)) beda = true;
    baris.push({ id: 'O' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: hariIni_(), item: g.id, nama: g.nama, sistem: String(g.stok),
      fisik: String(fisik), selisih: String(fisik - Number(g.stok)), catatan: '', oleh: sesi.u, olehNama: sesi.n, dibuat: kini });
    g.stok = fisik;
  });
  var catatan = cekTeks_(d.catatan, 'Penjelasan selisih', 200, beda);
  baris.forEach(function (b) { b.catatan = catatan; });
  setAtur_('toko.galon', daftar);
  tambahBaris_('Toko_Opname', baris);
  catat_(sesi, 'TOKO_OPNAME', baris.map(function (b) { return b.nama + ' ' + b.sistem + '>' + b.fisik; }).join(', ').slice(0, 280));
  return { beda: baris.filter(function (b) { return b.selisih !== '0'; }).length };
}

// ---------- Pengaturan toko (admin) ----------

function aksiTokoAtur_() {
  return { bank: aturToko_('bank'), nontunai: aturToko_('nontunai'), galon: aturToko_('galon'), terakhir: terakhirToko_() };
}

function cekDaftar_(v, label) {
  if (!Array.isArray(v) || !v.length || v.length > 30) throw tolak_('Daftar ' + label + ' harus berisi 1 sampai 30 pilihan.');
  var hasil = [];
  v.forEach(function (x) {
    var s = cekTeks_(x, label, 40);
    if (s && hasil.map(function (y) { return y.toLowerCase(); }).indexOf(s.toLowerCase()) === -1) hasil.push(s);
  });
  if (!hasil.length) throw tolak_('Daftar ' + label + ' tidak boleh kosong.');
  return hasil;
}

function aksiTokoSimpanAtur_(d, sesi) {
  var ubah = [];
  if (d.bank) { setAtur_('toko.bank', cekDaftar_(d.bank, 'bank')); ubah.push('daftar bank'); }
  if (d.nontunai) { setAtur_('toko.nontunai', cekDaftar_(d.nontunai, 'penjualan TF')); ubah.push('daftar penjualan TF'); }
  if (d.galon) {
    var lama = aturToko_('galon'), baru = [];
    if (!Array.isArray(d.galon) || d.galon.length > 20) throw tolak_('Daftar galon/gas tidak valid.');
    d.galon.forEach(function (g) {
      var nama = cekTeks_(g.nama, 'Nama galon/gas', 40, true), harga = cekUang_(g.harga, 'Harga ' + nama);
      var ada = lama.filter(function (x) { return x.id === g.id; })[0];
      var stok = ada ? Number(ada.stok) : 0, tambah = cekUang_(g.tambah || 0, 'Tambah stok ' + nama, true);
      if (g.stokBaru !== undefined && g.stokBaru !== '' && g.stokBaru !== null) {
        var sb = cekUang_(g.stokBaru, 'Stok ' + nama, true);
        if (sb !== stok) ubah.push('stok ' + nama + ' ' + stok + ' > ' + sb);
        stok = sb;
      }
      if (tambah) { ubah.push('stok ' + nama + ' +' + tambah); stok += tambah; }
      if (ada && Number(ada.harga) !== harga) ubah.push('harga ' + nama + ' ' + rp_(Number(ada.harga)) + ' > ' + rp_(harga));
      baru.push({ id: ada ? ada.id : 'g' + acakHex_().slice(0, 8), nama: nama, harga: harga, stok: stok });
    });
    setAtur_('toko.galon', baru);
  }
  if (d.uangAwal !== undefined && d.uangAwal !== '' && d.uangAwal !== null) {
    var akhir = terakhirToko_();
    if (akhir.id) throw tolak_('Uang kemarin awal hanya bisa diisi sebelum tutup kasir pertama.');
    akhir.sisa = cekUang_(d.uangAwal, 'Uang kemarin awal', true);
    setAtur_('toko.terakhir', akhir);
    ubah.push('uang kemarin awal ' + rp_(akhir.sisa));
  }
  catat_(sesi, 'TOKO_PENGATURAN', ubah.join(', ').slice(0, 300) || 'tanpa perubahan');
  return {};
}
