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
  untukgym:  'Barang pakai gym',
  stokgym:   'Minuman untuk gym',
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
    case 'bon': case 'rumah': case 'breakfast': case 'untukgym': case 'stokgym': case 'nontunai': case 'keluar': return -n; // tercatat di iPos tapi uangnya tidak ada
  }
  return 0;
}

/** Rincian untuk layar tutup kasir. Yang tidak memengaruhi kas masuk ke "info". */
/** Uang tunai homestay lokasi toko dan pengeluaran kas yang belum ikut tutup kasir (satu laci dengan toko). */
function ekstraLaci_(lokasi, sampai) {
  var tamu = sampaiTanggal_(barisCocok_('Hs_Bayar', 'tutup', function (v) { return v === ''; }).filter(function (b) { return b.metode === 'tunai' && (b.lokasi || 'toko') === lokasi; }), sampai);
  var kas = sampaiTanggal_(barisCocok_('Kas', 'tutup', function (v) { return v === ''; }).filter(function (k) { return k.lokasi === lokasi; }), sampai);
  var jml = function (a, k) { return a.reduce(function (s, x) { return s + Number(x[k]); }, 0); };
  // Pengembalian uang tamu (pembayaran minus) keluar dari laci, bukan mengurangi uang masuk
  var kembali = -tamu.filter(function (b) { return Number(b.jumlah) < 0; }).reduce(function (s, b) { return s + Number(b.jumlah); }, 0);
  var kasKeluar = jml(kas, 'jumlah');
  return { tamu: tamu, kas: kas, masuk: jml(tamu, 'jumlah') + kembali, keluar: kasKeluar + kembali, kasKeluar: kasKeluar, kembali: kembali };
}

function ringkasToko_(rows, ekstra) {
  var r = { masuk: {}, keluar: {}, info: {}, jumlah: rows.length, admin: 0, gratis: 0, kas: 0 };
  rows.forEach(function (t) { r.kas += efekKas_(t); });
  if (ekstra) {
    if (ekstra.masuk) r.masuk['Bayar tunai tamu homestay'] = ekstra.masuk;
    if (ekstra.kasKeluar) r.keluar['Pengeluaran kas'] = ekstra.kasKeluar;
    if (ekstra.kembali) r.keluar['Pengembalian uang tamu homestay'] = ekstra.kembali;
    r.kas += ekstra.masuk - ekstra.keluar;
  }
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
  if (unitSesi_(sesi).indexOf('toko') === -1) throw tolak_('Anda tidak punya akses ke toko.', 'AKSES');
}

function terakhirToko_() { return ambilAtur_('toko.terakhir', { tanggal: '', sisa: 0, id: '' }); }

/** Catatan yang belum ditutup selalu ada di ekor tabel (tutup kasir mengunci semua yang di atasnya). */
/**
 * Catatan yang belum ditutup kasir. Dengan catat susulan, catatan terbuka bisa berada di atas catatan yang sudah ditutup (misalnya
 * catatan hari ini, lalu susulan kemarin, lalu kasir kemarin ditutup), jadi ekor tabel tidak dipotong di catatan tertutup pertama.
 * Dipotong di catatan yang DIBUAT sebelum tutup kasir terakhir dilakukan DAN hari usahanya sudah ditutup: catatan seperti itu (dan
 * semua di atasnya, karena waktu dibuat selalu urut) pasti ikut tutup kasir itu. Catatan dini hari sesudah tutup kasir tetap terbaca.
 */
function transaksiTerbuka_() { return terbukaSejak_(terakhirToko_(), ''); }
function waktuTutup_(akhir) {
  if (!akhir || !akhir.id) return '';
  if (akhir.waktu) return akhir.waktu;
  var k = cariId_('Toko_Tutup', akhir.id); // data lama tanpa waktu; tutup yang sudah diarsip: baca seluruh ekor (aman, lebih lambat)
  return k ? k.dibuat : '';
}
function terbukaSejak_(akhir, tutupId) {
  var tgl = (akhir && akhir.tanggal) || '', waktu = waktuTutup_(akhir);
  return bacaEkor_('Toko_Transaksi', function (t) { return !!tgl && !!waktu && String(t.dibuat) < waktu && hariUsaha_(t.dibuat) <= tgl; })
    .filter(function (t) { return t.tutupId === tutupId; });
}

function publikTransaksi_(t, sesi) {
  return {
    id: t.id, jenis: t.jenis, jenisNama: TOKO_JENIS[t.jenis], nama: t.nama, bank: t.bank, nominal: Number(t.nominal),
    admin: Number(t.admin) || 0, gratis: t.gratis, metode: t.metode, cara: t.cara, item: t.item, jumlah: Number(t.jumlah) || 0,
    foto1: t.foto1, foto2: t.foto2, catatan: t.catatan, olehNama: t.olehNama, dibuat: t.dibuat, efek: efekKas_(t), tanggal: t.tanggal, susulan: susulan_(t),
    bolehUbah: !!sesi && t.tutupId === '' && (adminRole_(sesi) || t.oleh === sesi.u)
  };
}

function aksiTokoHariIni_(d, sesi) {
  sesiToko_(sesi);
  // d.sampai: pratinjau tutup susulan (hanya catatan sampai hari usaha itu)
  var sampai = d.sampai ? cekTanggal_(d.sampai, 'Tanggal') : '', semua = transaksiTerbuka_(), rows = sampaiTanggal_(semua, sampai);
  var akhir = terakhirToko_(), ekstra = ekstraLaci_('toko', sampai), hari = hariIni_();
  var kamarToko = {};
  aturHs_('kamar').forEach(function (k) { if (lokasiKamar_(k) === 'toko') kamarToko[k.id] = k.nama; });
  return {
    transaksi: rows.map(function (t) { return publikTransaksi_(t, sesi); }).reverse(),
    kas: ekstra.kas.map(function (k) { return publikKas_(k, sesi); }), tamuBayar: ekstra.tamu.map(function (b) { return { jumlah: Number(b.jumlah), olehNama: b.olehNama, dibuat: b.dibuat }; }),
    barangGym: daftarMinumanGym_(),
    tamuHomestay: bacaTabel_('Hs_Reservasi').filter(function (r) { return kamarToko[r.kamar] && (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= hari)); })
      .map(function (r) { return { grup: r.grup, tamu: r.tamu, kamar: kamarToko[r.kamar] }; }),
    ringkasan: ringkasToko_(rows, ekstra), uangKemarin: akhir.sisa, terakhir: akhir.tanggal, hariIni: hariIni_(), sampai: sampai,
    tertua: semua.map(function (t) { return hariUsaha_(t.dibuat); }).filter(Boolean).sort()[0] || '', // hari usaha catatan terbuka paling lama
    sesudahnya: semua.length - rows.length + (sampai ? ekstraLaci_('toko').tamu.length + ekstraLaci_('toko').kas.length - ekstra.tamu.length - ekstra.kas.length : 0),
    bank: aturToko_('bank'), nontunai: aturToko_('nontunai'), galon: aturToko_('galon'),
    pelanggan: pelangganAktual_(bacaTabel_('Toko_Pelanggan')).map(function (p) { return { id: p.id, nama: p.nama, saldo: Number(p.saldo) }; })
      .sort(function (a, b) { return a.nama < b.nama ? -1 : 1; }),
    supplier: bacaTabel_('Toko_Supplier').map(function (s) { return s.nama; }).sort(),
    admin: adminRole_(sesi), dibukaUlang: adminRole_(sesi) ? ambilAtur_('toko.dibukaUlang', null) : null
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
  var bon = {}, galon = {}, stokGym = {}, ipos = 0;
  [[lama, -1], [baru, 1]].forEach(function (x) {
    var t = x[0], arah = x[1];
    if (!t) return;
    if ((t.jenis === 'bon' || t.jenis === 'bayarbon') && t.cara === 'ipos') {
      ipos += Number(t.nominal) * arah * (t.jenis === 'bon' ? 1 : -1); // saldo bon iPos berjalan
    } else if (t.jenis === 'bon' || t.jenis === 'bayarbon') {
      var k = t.nama.toLowerCase();
      bon[k] = bon[k] || { nama: t.nama, n: 0, bayar: false, kembali: 0 };
      var d = Number(t.nominal) * arah * (t.jenis === 'bon' ? 1 : -1);
      bon[k].n += d;
      if (arah < 0) bon[k].kembali += d;
      if (t.jenis === 'bayarbon' && arah > 0) bon[k].bayar = true;
    }
    if (t.jenis === 'galon') galon[t.item] = (galon[t.item] || 0) - Number(t.jumlah) * arah;
    if (t.jenis === 'stokgym') stokGym[t.item] = (stokGym[t.item] || 0) + Number(t.jumlah) * arah;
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
  ubahStokGym_(stokGym);
  if (ipos) { var bi = bonIpos_(); bi.saldo = Number(bi.saldo) + ipos; setAtur_('toko.bonIpos', bi); }
}

// ---------- Bon pelanggan lewat iPos (total tanpa nama) dan opname bon ----------
// Siapa berutang berapa dicatat di iPos (piutang per pelanggan). Aplikasi menyimpan saldo bon iPos berjalan:
// saldo terakhir opname + bon baru (total iPos) - pelunasan (total iPos). Opname bon mencocokkannya dengan total sisa piutang di laporan iPos.
function bonIpos_() { return ambilAtur_('toko.bonIpos', null) || { saldo: 0, tanggal: '', oleh: '' }; }

function aksiTokoOpnameBon_(d, sesi) {
  sesiToko_(sesi);
  var b = bonIpos_(), sistem = Number(b.saldo) || 0, ipos = cekUang_(d.ipos, 'Total sisa bon (piutang) di iPos', true);
  if (d.sistem !== undefined && Number(d.sistem) !== sistem) throw tolak_('Saldo bon berubah sejak layar dibuka (ada catatan bon baru). Muat ulang lalu ulangi.', 'BERUBAH');
  var selisih = ipos - sistem, pertama = !b.tanggal;
  var catatan = cekTeks_(d.catatan, 'Penjelasan selisih', 200, selisih !== 0 && !pertama);
  tambahBaris_('Toko_Opname', [{ id: 'O' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: hariIni_(), item: 'bonipos', nama: 'Bon pelanggan (iPos)',
    sistem: String(sistem), fisik: String(ipos), selisih: String(selisih), catatan: catatan || (pertama ? 'Saldo awal' : ''), oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() }]);
  setAtur_('toko.bonIpos', { saldo: ipos, tanggal: hariIni_(), oleh: sesi.n });
  catat_(sesi, 'TOKO_OPNAME_BON', 'Sisa bon di iPos ' + rp_(ipos) + ', di aplikasi ' + rp_(sistem) + (selisih ? ', selisih ' + (selisih > 0 ? '+' : '-') + rp_(Math.abs(selisih)) + ': ' + catatan : ' (cocok)') + (pertama ? ' (saldo awal)' : ''));
  return { selisih: selisih, pertama: pertama };
}

function pelangganGrup_(grup) { return bacaTabel_('Toko_Pelanggan').filter(function (p) { return p.grup && p.grup === grup; })[0] || null; }

/** Bayar bon dicatat sebagai catatan toko (dipakai juga saat homestay melunasi bon toko tamunya). */
function catatBayarBon_(p, nominal, metode, sesi, catatan) {
  var t = { id: 'T' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: hariIni_(), jenis: 'bayarbon', nama: p.nama, bank: '', nominal: String(nominal),
    admin: '0', gratis: '', metode: metode, cara: '', item: '', jumlah: '', foto1: '', foto2: '', catatan: catatan || '', tutupId: '',
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
  terapkanToko_(null, t);
  tambahBaris_('Toko_Transaksi', [t]);
  catat_(sesi, 'TOKO_CATAT', 'Bayar bon ' + rp_(nominal) + ' ' + p.nama + (catatan ? ' (' + catatan + ')' : ''));
  return t;
}

function rp_(n) { return 'Rp' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

function aksiTokoSimpan_(d, sesi) {
  sesiToko_(sesi);
  var jenis = cekPilihan_(d.jenis, Object.keys(TOKO_JENIS), 'Jenis catatan'), lama = null;
  if (d.id) {
    lama = cariId_('Toko_Transaksi', d.id);
    if (!lama) throw tolak_('Catatan tidak ditemukan.');
    if (lama.tutupId) throw tolak_('Catatan ini sudah ditutup kasir. Minta admin membuka ulang tutup kasirnya.');
    if (!adminRole_(sesi) && lama.oleh !== sesi.u) throw tolak_('Anda hanya bisa mengubah catatan Anda sendiri.', 'AKSES');
    var alasan = alasanAdmin_(d, sesi, lama.oleh === sesi.u);
    if (lama.jenis !== jenis) throw tolak_('Jenis catatan tidak bisa diubah. Hapus lalu buat baru.');
  }
  var t = {
    id: lama ? lama.id : 'T' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggalCatat_(d, 'toko', lama ? lama.tanggal : ''), jenis: jenis,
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
  } else if ((jenis === 'bon' || jenis === 'bayarbon') && (d.ipos || (lama && lama.cara === 'ipos'))) {
    // Total dari iPos (tanpa nama): siapa berutang berapa dicatat di iPos; di sini hanya totalnya untuk uang laci dan saldo bon iPos
    if (!d.ipos || (lama && lama.cara !== 'ipos')) throw tolak_('Jenis bon tidak bisa diubah. Hapus lalu buat baru.');
    t.cara = 'ipos'; t.nama = jenis === 'bon' ? 'Bon baru (total iPos)' : 'Pelunasan bon (total iPos)';
    t.nominal = String(cekUang_(d.nominal, 'Jumlah'));
    if (jenis === 'bayarbon') t.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
  } else if ((jenis === 'bon' || jenis === 'bayarbon') && d.grup) {
    // Belanja tamu homestay yang ditagihkan ke kamarnya
    var seg = bacaTabel_('Hs_Reservasi').filter(function (r) { return r.grup === String(d.grup); });
    if (!seg.length) throw tolak_('Tamu homestay tidak ditemukan.');
    var p0 = pelangganGrup_(seg[0].grup);
    if (!p0) {
      p0 = { id: 'P' + acakHex_().slice(0, 10), nama: cekTeks_(seg[0].tamu + ' (kamar ' + seg[0].kamarNama + ')', 'Nama', 40), saldo: '0', diubah: sekarangIso_(), grup: seg[0].grup };
      if (cariPelanggan_(p0.nama)) p0.nama = cekTeks_(p0.nama.slice(0, 33) + ' #' + acakHex_().slice(0, 4), 'Nama', 40);
      tambahBaris_('Toko_Pelanggan', [p0]);
    }
    t.nama = p0.nama;
    t.nominal = String(cekUang_(d.nominal, 'Jumlah'));
    if (jenis === 'bayarbon') t.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
  } else if (jenis === 'bon' || jenis === 'bayarbon') {
    if (lama && lama.cara === 'ipos') throw tolak_('Jenis bon tidak bisa diubah. Hapus lalu buat baru.');
    t.nama = cekTeks_(d.nama, 'Nama pelanggan', 40, true);
    t.nominal = String(cekUang_(d.nominal, 'Jumlah'));
    if (jenis === 'bayarbon') t.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
    var ada = cariPelanggan_(t.nama);
    if (ada) t.nama = ada.nama; // ejaan nama mengikuti yang sudah ada
  } else if (jenis === 'rumah' || jenis === 'breakfast' || jenis === 'untukgym') {
    t.nama = cekTeks_(d.nama, 'Nama barang', 80, true);
    t.jumlah = d.jumlah ? String(cekUang_(d.jumlah, 'Jumlah barang')) : '';
    t.nominal = String(cekUang_(d.nominal, 'Harga'));
  } else if (jenis === 'stokgym') {
    // Minuman toko yang di-scan di iPos untuk stok gym: stok gym bertambah, biayanya dihitung saat terjual di gym
    var mg = minumanGym_(d.item);
    t.item = mg.id; t.nama = mg.nama;
    t.jumlah = String(cekUang_(d.jumlah, 'Jumlah'));
    if (Number(t.jumlah) > 500) throw tolak_('Jumlah terlalu banyak.');
    t.nominal = String(cekUang_(d.nominal, 'Total harga scan iPos'));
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
    (lama ? ' (sebelumnya ' + rp_(Number(lama.nominal)) + ', dicatat ' + lama.olehNama + ')' + alasan : ''));
  return { id: t.id };
}

function aksiTokoHapus_(d, sesi) {
  sesiToko_(sesi);
  var t = cariId_('Toko_Transaksi', d.id);
  if (!t) throw tolak_('Catatan tidak ditemukan.');
  if (t.tutupId) throw tolak_('Catatan ini sudah ditutup kasir.');
  if (!adminRole_(sesi) && t.oleh !== sesi.u) throw tolak_('Anda hanya bisa menghapus catatan Anda sendiri.', 'AKSES');
  var alasan = alasanAdmin_(d, sesi, t.oleh === sesi.u);
  terapkanToko_(t, null);
  hapusBaris_('Toko_Transaksi', [t]);
  catat_(sesi, 'TOKO_HAPUS', TOKO_JENIS[t.jenis] + ' ' + rp_(Number(t.nominal)) + (t.nama ? ' ' + t.nama : '') + ', dicatat ' + t.olehNama + alasan);
  return {};
}

// ---------- Tutup kasir ----------

function hitungTutup_(rows, uangKemarin, penjualan, ekstra) {
  var masuk = ekstra ? ekstra.masuk : 0, keluar = ekstra ? ekstra.keluar : 0;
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
  // Tutup susulan: hanya catatan sampai hari usaha tanggal ini; yang sesudahnya tetap terbuka untuk tutup kasir berikutnya
  var rows = sampaiTanggal_(transaksiTerbuka_(), tanggal), ekstra = ekstraLaci_('toko', tanggal), h = hitungTutup_(rows, Number(akhir.sisa) || 0, penjualan, ekstra), selisih = fisik - h.seharusnya;
  if (Number(d.seharusnya) !== h.seharusnya) throw tolak_('Ada catatan yang berubah sejak layar ini dibuka. Periksa lagi angkanya.', 'BERUBAH');
  var catatan = cekTeks_(d.catatan, 'Catatan', 300, selisih !== 0);
  var tutup = {
    id: 'K' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggal, uangKemarin: String(Number(akhir.sisa) || 0),
    penjualan: String(penjualan), laba: String(laba), masuk: String(h.masuk), keluar: String(h.keluar), seharusnya: String(h.seharusnya),
    fisik: String(fisik), selisih: String(selisih), setor: String(setor), sisa: String(fisik - setor),
    rincian: JSON.stringify(ringkasToko_(rows, ekstra)), catatan: catatan, sebelum: JSON.stringify(akhir),
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_()
  };
  rows.forEach(function (t) { t.tutupId = tutup.id; t.tanggal = tanggal; });
  ubahBanyak_('Toko_Transaksi', rows);
  stempelTutup_(ekstra, tutup.id);
  tambahBaris_('Toko_Tutup', [tutup]);
  setAtur_('toko.terakhir', { tanggal: tanggal, sisa: fisik - setor, id: tutup.id, waktu: tutup.dibuat });
  selesaiDibukaUlang_('toko', tanggal);
  tambahRekap_(tanggal.slice(0, 7), 'toko', deltaRekapToko_(tutup, rows), 1);
  catat_(sesi, 'TOKO_TUTUP_KASIR', tanggal + ': seharusnya ' + rp_(h.seharusnya) + ', fisik ' + rp_(fisik) + ', selisih ' + rp_(selisih));
  return { selisih: selisih, sisa: fisik - setor, tanggal: tanggal, seharusnya: h.seharusnya, fisik: fisik, setor: setor, penjualan: penjualan, waBos: ambilAtur_('toko.waBos', '') };
}

/**
 * Rekap toko dijumlahkan sedikit demi sedikit setiap tutup kasir. Saat bulan diarsip, rekap itu dihitung ulang dari tutup kasir dan
 * catatan aslinya; kalau berbeda (misalnya tutup kasir pernah terputus di tengah jalan), angka dari catatan asli yang dipakai
 * dan email teknis dikirim.
 */
SETELAH_ARSIP.push(function (bulan, ss) {
  var baru = rekapTokoDariData_(bulan, ss), lama = bacaRekap_(bulan, 'toko'), b = bedaRekap_(lama, baru);
  if (!b.length || !Object.keys(baru).length) return;
  simpanRekap_(bulan, 'toko', baru);
  catat_(SISTEM, 'REKAP_ULANG', bulan + ' toko diperbaiki saat arsip: ' + b.slice(0, 6).map(function (x) { return x.kunci + ' ' + x.lama + ' > ' + x.baru; }).join(', '));
  kirimEmailTeknis_('Rekap toko ' + bulan + ' diperbaiki saat arsip', ['Saat bulan ' + bulan + ' diarsip, rekap toko dihitung ulang dari tutup kasir dan catatan aslinya, dan ada angka yang berbeda. Angka dari catatan asli sekarang dipakai di laporan.',
    b.map(function (x) { return x.kunci + ': ' + rp_(x.lama) + ' menjadi ' + rp_(x.baru); }).join('; ') + '.',
    'Biasanya karena satu tutup kasir pernah terputus di tengah jalan. Tidak ada yang perlu dilakukan.'], 'rekap_toko_' + bulan);
});

/** Admin membuka ulang tutup kasir terakhir supaya catatannya bisa diperbaiki. */
function aksiTokoBukaUlang_(d, sesi) {
  var alasan = cekTeks_(d.alasan, 'Alasan', 200, true), akhir = terakhirToko_();
  var k = bacaTabel_('Toko_Tutup').filter(function (x) { return x.id === akhir.id; })[0];
  if (!k || k.id !== String(d.id)) throw tolak_('Hanya tutup kasir terakhir yang bisa dibuka ulang.');
  // Catatan yang masih terbuka (hari ini, atau tanggal sesudahnya yang tadi dibuka ulang) tidak ikut: tutup kasir hanya mengambil catatan
  // sampai tanggal yang ditutup, dan yang dilepas di sini hanya catatan milik tutup kasir ini. Jadi buka ulang berurutan (27, lalu 26) bisa.
  var rows = terbukaSejak_(JSON.parse(k.sebelum || '{}') || {}, k.id); // catatan tutup ini: sesudah tutup kasir sebelumnya
  tambahRekap_(k.tanggal.slice(0, 7), 'toko', deltaRekapToko_(k, rows), -1);
  rows.forEach(function (t) { t.tutupId = ''; });
  ubahBanyak_('Toko_Transaksi', rows);
  simpanDibukaUlang_('toko', k, sesi);
  lepasTutup_(k.id);
  hapusBaris_('Toko_Tutup', [k]);
  setAtur_('toko.terakhir', JSON.parse(k.sebelum || '{}'));
  catat_(sesi, 'TOKO_BUKA_ULANG', k.tanggal + ', dulu ditutup ' + k.olehNama + '. Alasan: ' + alasan);
  return {};
}

/** Angka rekap dari satu tutup kasir dan catatannya. Rekap bulanan ditambah/dikurangi, tidak dihitung ulang. */
function deltaRekapToko_(k, rows) {
  var s = Number(k.selisih), a = { hari: 1, penjualan: Number(k.penjualan), laba: Number(k.laba), setor: Number(k.setor), selisih: s,
    kurang: s < 0 ? -s : 0, lebih: s > 0 ? s : 0, admin: 0, transfer: 0, tarik: 0, supplier: 0, rumah: 0, breakfast: 0, untukgym: 0, stokgym: 0, bon: 0, galon: 0 };
  rows.forEach(function (t) {
    var n = Number(t.nominal);
    if (t.jenis === 'transfer' || t.jenis === 'tarik') { a[t.jenis] += n; a.admin += Number(t.admin) || 0; }
    else if (a[t.jenis] !== undefined && ['hari', 'penjualan', 'laba', 'setor', 'selisih', 'kurang', 'lebih', 'admin'].indexOf(t.jenis) === -1) a[t.jenis] += n;
  });
  return a;
}

function aksiTokoRiwayat_(d, sesi) {
  sesiToko_(sesi);
  var bulan = String(d.bulan || bulanTutup_(terakhirToko_().tanggal));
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
  var rows = !ss ? barisCocok_('Toko_Transaksi', 'tutupId', function (v) { return v === k.id; })
    : ada('Toko_Transaksi') ? bacaTabel_('Toko_Transaksi', ss).filter(function (t) { return t.tutupId === k.id; }) : [];
  var o = {};
  ['tanggal', 'catatan', 'olehNama', 'dibuat'].forEach(function (x) { o[x] = k[x]; });
  ['uangKemarin', 'penjualan', 'laba', 'masuk', 'keluar', 'seharusnya', 'fisik', 'selisih', 'setor', 'sisa'].forEach(function (x) { o[x] = Number(k[x]); });
  o.rincian = JSON.parse(k.rincian || '{}');
  o.transaksi = rows.map(function (t) { return publikTransaksi_(t, null); });
  o.bisaBuka = adminRole_(sesi) && !ss && terakhirToko_().id === k.id;
  o.id = k.id;
  return o;
}

/** Cari catatan toko dalam satu bulan (admin). q kosong + semua = untuk unduh CSV. */
function aksiTokoCari_(d) {
  var bulan = String(d.bulan || bulanTutup_(terakhirToko_().tanggal));
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var q = cekTeks_(d.q, 'Kata kunci', 60).toLowerCase(), idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0];
  var rows = (idx ? bacaTabel_('Toko_Transaksi', bukaSS_(idx.fileId)) : []).concat(bacaTabel_('Toko_Transaksi')).filter(function (t) {
    return t.tanggal.slice(0, 7) === bulan && (!q || [TOKO_JENIS[t.jenis], t.nama, t.bank, t.catatan, t.olehNama, t.nominal, t.gratis].join(' ').toLowerCase().indexOf(q) !== -1);
  });
  var batas = d.semua ? 50000 : 300;
  return { bulan: bulan, jumlah: rows.length, terpotong: rows.length > batas,
    transaksi: rows.slice(-batas).reverse().map(function (t) { var o = publikTransaksi_(t, null); o.tanggal = t.tanggal; o.ditutup = t.tutupId !== ''; return o; }) };
}

// ---------- Bon pelanggan ----------

/**
 * Pelanggan bon yang ditampilkan: yang masih punya bon, atau ada catatan dalam 2 tahun terakhir. Pelanggan lama yang sudah lunas
 * tetap tersimpan dan dikenali server lewat namanya kalau berbelanja bon lagi.
 */
function pelangganAktual_(daftar) {
  var batas = geserHari_(hariIni_(), -730);
  return daftar.filter(function (p) { return Number(p.saldo) > 0 || !p.diubah || String(p.diubah).slice(0, 10) >= batas; });
}

function aksiTokoBon_(d, sesi) {
  sesiToko_(sesi);
  var semua = bacaEkor_('Toko_Transaksi', function () { return false; }, null, 4000); // riwayat terbaru saja
  // Riwayat dikelompokkan per nama sekali jalan (dulu: setiap pelanggan menyaring 4.000 catatan, makin lambat seiring pelanggan bertambah)
  var perNama = {};
  semua.forEach(function (t) { if ((t.jenis === 'bon' || t.jenis === 'bayarbon') && t.cara !== 'ipos') { var k = String(t.nama).toLowerCase(); (perNama[k] = perNama[k] || []).push(t); } });
  var semuaP = bacaTabel_('Toko_Pelanggan'), tampil = pelangganAktual_(semuaP), bi = bonIpos_(), bulan = bulanIni_();
  var iposBulan = { bon: 0, bayar: 0 };
  semua.forEach(function (t) { if (t.cara === 'ipos' && t.tanggal.slice(0, 7) === bulan) iposBulan[t.jenis === 'bon' ? 'bon' : 'bayar'] += Number(t.nominal); });
  return {
    admin: adminRole_(sesi), pelangganLama: semuaP.length - tampil.length, hariIni: hariIni_(),
    bonIpos: { saldo: Number(bi.saldo) || 0, tanggal: bi.tanggal, oleh: bi.oleh, bulanIni: iposBulan,
      opname: bacaTabel_('Toko_Opname').filter(function (o) { return o.item === 'bonipos'; }).slice(-6).reverse().map(function (o) {
        return { tanggal: o.tanggal, sistem: Number(o.sistem), ipos: Number(o.fisik), selisih: Number(o.selisih), catatan: o.catatan, olehNama: o.olehNama };
      }) },
    pelanggan: tampil.map(function (p) {
      var riwayat = (perNama[String(p.nama).toLowerCase()] || []).slice(-20).reverse()
        .map(function (t) { return { tanggal: t.tanggal, jenis: t.jenis, nominal: Number(t.nominal), metode: t.metode, olehNama: t.olehNama }; });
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

var OPNAME_TOKO = { kunci: 'toko.galon', tabel: 'Toko_Opname', log: 'TOKO_OPNAME' };

function aksiTokoStok_(d, sesi) {
  sesiToko_(sesi);
  var h = lihatStok_(OPNAME_TOKO, TOKO_BAWAAN.galon);
  return { galon: h.barang, barang: h.barang, opname: h.opname };
}

function aksiTokoOpname_(d, sesi) { sesiToko_(sesi); return opnameStok_(OPNAME_TOKO, TOKO_BAWAAN.galon, d, sesi); }

// ---------- Pengaturan toko (admin) ----------

function aksiTokoAtur_() {
  return { bank: aturToko_('bank'), nontunai: aturToko_('nontunai'), galon: aturToko_('galon'), terakhir: terakhirToko_(), waBos: ambilAtur_('toko.waBos', ''), jamTutup: jamTutup_('toko') };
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
  if (d.jamTutup !== undefined) simpanJamTutup_('toko', d.jamTutup, ubah);
  if (d.waBos !== undefined) {
    var wa = cekTeks_(d.waBos, 'Nomor WhatsApp bos', 20);
    if (wa && !/^[0-9+ ()-]{8,20}$/.test(wa)) throw tolak_('Nomor WhatsApp bos tidak valid.');
    setAtur_('toko.waBos', wa); ubah.push('nomor WhatsApp bos');
  }
  if (d.galon) setAtur_('toko.galon', aturBarang_(aturToko_('galon'), d.galon, 'galon/gas', ubah));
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
