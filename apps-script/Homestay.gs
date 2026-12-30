/**
 * TRI PUTRI HOMESTAY
 * Papan kamar, reservasi (tanggal bentrok ditolak), check-in/out, extend (bisa pindah kamar),
 * layanan tambahan (sewa motor per cc, mobil, laundry, dll. diatur admin), pembayaran, dan foto kamar.
 *
 * Satu tamu = satu "grup". Extend di kamar lain membuat reservasi baru di grup yang sama,
 * jadi tagihannya tetap satu. Tagihan = jumlah (malam x harga) semua reservasi yang tidak batal + tambahan.
 */

var HS_BAWAAN = {
  kamar: [],
  // Layanan tambahan. harga 0 = staff mengisi harganya sendiri. satuan: hari, jam, kg, kali. Rental motor punya menu sendiri.
  layanan: [
    { id: 'laundry', nama: 'Laundry', satuan: 'kg', harga: 15000 }
  ],
  motor: [], // rental motor: { id, nama, plat, harga, aktif }
  kop: { alamat: '', kontak: '', kertas: 'F4' }, // kop dan ukuran kertas formulir/kwitansi yang dicetak
  jamCheckout: '11:00',            // batas jam check-out
  sumber: ['Langsung', 'Booking.com', 'Traveloka', 'Agoda', 'Airbnb', 'Lainnya']
};
var HS_SATUAN = ['hari', 'jam', 'kg', 'kali'];
var HS_STATUS = { pesan: 'Dipesan', menginap: 'Menginap', selesai: 'Selesai', batal: 'Batal' };
var MAKS_FOTO_KAMAR = 5;

function aturHs_(k) { return ambilAtur_('homestay.' + k, HS_BAWAAN[k]); }

// ---------- Lokasi ----------
// Homestay ada di dua lokasi: dekat toko (dikelola staff toko) dan dekat gym (dikelola staff gym).
var HS_LOKASI = { toko: 'Homestay lokasi toko', gym: 'Homestay lokasi gym' };
var _lokasiHs = null; // lokasi yang boleh dibuka sesi ini; diisi sesiHs_

/**
 * Lokasi yang dipegang akun ini, gabungan dari semua perannya.
 * Homestay: staff toko (homestay dekat toko) dan Staff Homestay (lokasi akunnya). Staff Gym tidak memegang homestay.
 * Laci (uang tunai, pengeluaran kas): staff toko -> toko, Staff Gym -> gym, Staff Homestay -> lokasi akunnya.
 */
function lokasiPegang_(sesi, laci) {
  if (adminRole_(sesi)) {
    // Admin yang tidak memegang homestay: tidak memegang kamar; laci hanya untuk usaha yang dipegang.
    // Admin yang memegang homestay: kedua lokasi, kecuali superadmin membatasinya ke satu lokasi (kolom lokasi akunnya).
    var un = unitSesi_(sesi), hsLok = un.indexOf('homestay') !== -1 ? lokasiAdminHs_(sesi) : [];
    if (!laci) return hsLok;
    return ['toko', 'gym'].filter(function (x) { return hsLok.indexOf(x) !== -1 || un.indexOf(x) !== -1; });
  }
  var l = [];
  var tambah = function (x) { if (x && l.indexOf(x) === -1) l.push(x); };
  // Staff toko dan staff gym hanya memegang laci lokasinya; homestay hanya lewat peran (akses tambahan) Staff Homestay
  if (laci && punyaPeran_(sesi, 'stafftoko')) tambah('toko');
  if (laci && punyaPeran_(sesi, 'staffgym')) tambah('gym');
  if (punyaPeran_(sesi, 'staffhomestay')) {
    // Lokasi Staff Homestay dibaca dari akunnya; yang belum diatur superadmin tidak menambah lokasi
    var u = cariId_('Users', sesi.u);
    if (u && (u.lokasi === 'toko' || u.lokasi === 'gym')) tambah(u.lokasi);
  }
  return l.sort().reverse(); // toko dulu, lalu gym
}
function lokasiSesi_(sesi) { return lokasiPegang_(sesi, false); } // homestay
/** Lokasi homestay admin: kosong = kedua lokasi; 'toko'/'gym' = hanya homestay lokasi itu. Superadmin selalu keduanya. */
function lokasiAdminHs_(sesi) {
  if (sesi.r !== 'admin') return ['toko', 'gym'];
  var u = cariId_('Users', sesi.u), l = u ? u.lokasi : '';
  return l === 'toko' || l === 'gym' ? [l] : ['toko', 'gym'];
}
/** Pengaturan homestay (kamar, motor, layanan, kop) dipakai kedua homestay: hanya admin yang memegang keduanya. */
function pengaturanHsPenuh_(sesi) {
  if (hsSebagian_(sesi)) throw tolak_('Pengaturan homestay dipakai bersama kedua homestay, jadi hanya bisa dibuka admin yang memegang keduanya.', 'AKSES');
}
function lokasiLaciSesi_(sesi) { return lokasiPegang_(sesi, true); }
function lokasiKamar_(k) { return k && k.lokasi === 'gym' ? 'gym' : 'toko'; }
function kamarHs_(lokasi, semuaLokasi) {
  var izin = semuaLokasi ? ['toko', 'gym'] : (_lokasiHs || ['toko', 'gym']);
  return aturHs_('kamar').filter(function (k) { var l = lokasiKamar_(k); return izin.indexOf(l) !== -1 && (!lokasi || l === lokasi); });
}
function lokasiKamarId_(id) { return lokasiKamar_(aturHs_('kamar').filter(function (k) { return k.id === id; })[0]); }
function pastikanLokasi_(kamarId) {
  if (_lokasiHs && _lokasiHs.indexOf(lokasiKamarId_(kamarId)) === -1) throw tolak_('Tamu ini ada di homestay lokasi lain.', 'AKSES');
}

function sesiHs_(sesi) {
  if (unitSesi_(sesi).indexOf('homestay') === -1) throw tolak_('Anda tidak punya akses ke homestay.', 'AKSES');
  _lokasiHs = lokasiSesi_(sesi);
}

function malam_(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }

/** Kesalahan yang membawa data tambahan untuk layar (misalnya daftar kamar kosong). */
function tolakData_(pesan, kode, data) { var e = tolak_(pesan, kode); e.data = data; return e; }

// ---------- Ketersediaan kamar ----------

function bentrok_(semua, kamar, checkin, checkout, kecuali) {
  return semua.filter(function (r) {
    return r.kamar === kamar && r.status !== 'batal' && r.id !== kecuali && r.checkin < checkout && checkin < r.checkout;
  });
}

function kamarKosong_(semua, checkin, checkout, kecuali, lokasi, semuaLokasi) {
  return kamarHs_(lokasi, semuaLokasi).filter(function (k) { return k.aktif !== false && !bentrok_(semua, k.id, checkin, checkout, kecuali).length; })
    .map(function (k) { return { id: k.id, nama: k.nama, tipe: k.tipe, harga: k.harga, lokasi: lokasiKamar_(k) }; });
}

function pesanBentrok_(b) {
  return 'Kamar sudah dipesan ' + b.map(function (r) { return r.tamu + ' (' + r.checkin + ' s.d. ' + r.checkout + ')'; }).join(', ') + '.';
}

// ---------- Tagihan grup ----------

function infoGrup_(grup, res, tambah, bayar, rental) {
  if (!rental) rental = bacaTabel_('Hs_Rental');
  var seg = res.filter(function (r) { return r.grup === grup; }), t = tambah.filter(function (x) { return x.grup === grup; });
  var b = bayar.filter(function (x) { return x.grup === grup; }), v = rental.filter(function (x) { return x.grup === grup; });
  var kamar = seg.filter(function (r) { return r.status !== 'batal'; }).reduce(function (a, r) { return a + malam_(r.checkin, r.checkout) * Number(r.harga); }, 0);
  var tambahan = t.reduce(function (a, x) { return a + Number(x.total); }, 0), dibayar = b.reduce(function (a, x) { return a + Number(x.jumlah); }, 0);
  var sewa = v.reduce(function (a, x) { return a + totalRental_(x); }, 0), tagihan = kamar + tambahan + sewa;
  // Selesai: semua menginap/rental sudah berakhir (grup rental penyewa luar tidak punya reservasi)
  var selesai = (seg.length > 0 || v.length > 0) && seg.every(function (r) { return r.status === 'selesai' || r.status === 'batal'; }) &&
    v.every(function (x) { return x.status !== 'sewa'; });
  return { seg: seg, tambah: t, bayar: b, rental: v, kamar: kamar, tambahan: tambahan, sewaMotor: sewa, tagihan: tagihan, dibayar: dibayar, sisa: tagihan - dibayar, selesai: selesai };
}

/** Grup yang sudah selesai dan lunas diberi tanggal arsip; kalau dibuka lagi atau ada sisa, tanggalnya dikosongkan. */
function perbaruiArsip_(grup) {
  var res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), bayar = bacaTabel_('Hs_Bayar'), g = infoGrup_(grup, res, tambah, bayar);
  var tanggal = g.selesai && g.sisa <= 0 ? (g.seg.concat(g.rental).filter(function (r) { return r.arsip; })[0] || {}).arsip || hariIni_() : '';
  [['Hs_Reservasi', g.seg], ['Hs_Tambahan', g.tambah], ['Hs_Rental', g.rental], ['Hs_Bayar', g.bayar]].forEach(function (x) {
    x[1].forEach(function (r) { if (r.arsip !== tanggal) { r.arsip = tanggal; ubahBaris_(x[0], r); } });
  });
}

function publikRes_(r) {
  return { id: r.id, grup: r.grup, kamar: r.kamar, kamarNama: r.kamarNama, tamu: r.tamu, hp: r.hp, asal: r.asal, orang: Number(r.orang) || 1, sumber: r.sumber,
    checkin: r.checkin, checkout: r.checkout, malam: malam_(r.checkin, r.checkout), harga: Number(r.harga), alasanHarga: r.alasanHarga, status: r.status, statusNama: HS_STATUS[r.status],
    catatan: r.catatan, olehNama: r.olehNama, dibuat: r.dibuat };
}

// ---------- Papan kamar ----------

function aksiHsPapan_(d, sesi) {
  sesiHs_(sesi);
  var hari = hariIni_(), res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), bayar = bacaTabel_('Hs_Bayar'), sisa = {};
  var rental = bacaTabel_('Hs_Rental');
  res.forEach(function (r) { if (sisa[r.grup] === undefined) sisa[r.grup] = infoGrup_(r.grup, res, tambah, bayar, rental).sisa; });
  var akhir = geserHari_(hari, 45), awal = geserHari_(hari, -7);
  return {
    hariIni: hari, admin: adminRole_(sesi), sumber: aturHs_('sumber'), layanan: aturHs_('layanan'),
    lokasi: _lokasiHs, namaLokasi: HS_LOKASI, jamCheckout: aturHs_('jamCheckout'), jam: sekarangIso_().slice(11, 16),
    kamar: kamarHs_().filter(function (k) { return k.aktif !== false; }).map(function (k) { return { id: k.id, nama: k.nama, tipe: k.tipe, harga: k.harga, foto: k.foto || [], lokasi: lokasiKamar_(k) }; }),
    reservasi: res.filter(function (r) { return r.status !== 'batal' && (r.status === 'menginap' || (r.checkout > awal && r.checkin < akhir)) && (_lokasiHs || []).indexOf(lokasiKamarId_(r.kamar)) !== -1; })
      .map(function (r) { var o = publikRes_(r); o.sisa = sisa[r.grup]; return o; })
  };
}

// ---------- Reservasi ----------

function cariRes_(id) {
  var r = bacaTabel_('Hs_Reservasi').filter(function (x) { return x.id === String(id); })[0];
  if (!r) throw tolak_('Reservasi tidak ditemukan.');
  pastikanLokasi_(r.kamar);
  return r;
}

function catatRiwayat_(r, aksi, sesi) {
  var a = []; try { a = JSON.parse(r.riwayat || '[]'); } catch (e) { a = []; }
  a.push({ w: sekarangIso_(), a: aksi, o: sesi.n });
  r.riwayat = JSON.stringify(a.slice(-30));
}

// ---------- Kelebihan bayar (check-out lebih awal, batal setelah bayar) ----------
// Uang yang dikembalikan dicatat sebagai pembayaran minus (Hs_Bayar), jadi sisa tagihan, tutup kasir (tunai keluar dari laci),
// dan laporan (uang diterima) otomatis benar. Bagian yang tidak dikembalikan dicatat sebagai baris tagihan, jadi tidak ada lebih bayar.

/** Kelebihan bayar grup kalau reservasi r diganti dengan keadaan barunya (belum disimpan). tambahBaru: baris tagihan yang akan ditambahkan. */
function lebihSetelah_(r, tambahBaru) {
  var res = bacaTabel_('Hs_Reservasi').map(function (x) { return x.id === r.id ? r : x; });
  var g = infoGrup_(r.grup, res, bacaTabel_('Hs_Tambahan').concat(tambahBaru || []), bacaTabel_('Hs_Bayar'));
  return Math.max(0, -g.sisa);
}
function tolakLebih_(lebih) {
  var e = tolak_('Uang tamu lebih ' + rp_(lebih) + '. Pilih: dikembalikan atau tidak dikembalikan.', 'LEBIH');
  e.data = { lebih: lebih };
  return e;
}
/**
 * Selesaikan kelebihan bayar: k = { jumlah (dikembalikan, 0..lebih), metode (tunai/tf), catatan, alasan (wajib kalau ada yang tidak dikembalikan) }.
 * Mengembalikan baris yang akan ditulis dan keterangan untuk riwayat. sebab: 'checkout' | 'batal' | 'lain'.
 */
function siapkanLebih_(grup, lebih, k, lokasi, sebab, sesi) {
  k = k && typeof k === 'object' ? k : {};
  var jumlah = cekUang_(k.jumlah || 0, 'Jumlah dikembalikan', true), tahan = lebih - jumlah, o = { bayar: [], tambah: [], ket: [] };
  if (jumlah > lebih) throw tolak_('Jumlah dikembalikan paling banyak ' + rp_(lebih) + '.');
  if (jumlah > 0) {
    var metode = cekPilihan_(k.metode, ['tunai', 'tf'], 'Cara pengembalian'), cat = cekTeks_(k.catatan, 'Catatan pengembalian', 100);
    o.bayar.push(buatBayarHs_(grup, -jumlah, metode, 'Pengembalian uang' + (cat ? ': ' + cat : ''), lokasi, sesi));
    o.ket.push('dikembalikan ' + rp_(jumlah) + (metode === 'tunai' ? ' tunai' : ' transfer'));
  }
  if (tahan > 0) {
    var alasan = cekTeks_(k.alasan, 'Alasan tidak dikembalikan', 120, true);
    o.tambah.push({ id: 'A' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: grup, tanggal: hariIni_(), jenis: 'lain',
      nama: sebab === 'batal' ? 'Uang muka tidak dikembalikan' : sebab === 'checkout' ? 'Sisa malam tidak dikembalikan' : 'Kelebihan bayar tidak dikembalikan',
      satuan: 'kali', keterangan: alasan, jumlah: '1', harga: String(tahan), total: String(tahan), arsip: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() });
    o.ket.push('tidak dikembalikan ' + rp_(tahan) + ' (' + alasan + ')');
  }
  return o;
}
function tulisLebih_(o) {
  if (o.bayar.length) tambahBaris_('Hs_Bayar', o.bayar);
  if (o.tambah.length) tambahBaris_('Hs_Tambahan', o.tambah);
}

function aksiHsSimpan_(d, sesi) {
  sesiHs_(sesi);
  var hari = hariIni_(), lama = d.id ? cariRes_(d.id) : null, semua = bacaTabel_('Hs_Reservasi');
  if (lama && (lama.status === 'selesai' || lama.status === 'batal')) throw tolak_('Reservasi yang sudah ' + HS_STATUS[lama.status].toLowerCase() + ' tidak bisa diubah.');
  var kamar = kamarHs_().filter(function (k) { return k.id === String(d.kamar); })[0];
  if (!kamar || kamar.aktif === false) throw tolak_('Pilih kamar.');
  var checkin = cekTanggal_(d.checkin, 'Tanggal check-in'), checkout = cekTanggal_(d.checkout, 'Tanggal check-out');
  if (checkout <= checkin) throw tolak_('Tanggal check-out harus setelah check-in.');
  cekBukanArsip_(checkin, 'Tanggal check-in', lama ? lama.checkin : null);
  if (malam_(checkin, checkout) > 120) throw tolak_('Paling lama 120 malam dalam satu reservasi.');
  if (lama && lama.status === 'menginap' && (kamar.id !== lama.kamar || checkin !== lama.checkin)) {
    throw tolak_('Tamu sudah menginap: kamar dan tanggal check-in tidak bisa diubah. Pakai Extend untuk menambah malam atau pindah kamar.');
  }
  if (!lama && !adminRole_(sesi) && checkin < geserHari_(hari, -1)) throw tolak_('Tanggal check-in paling lama kemarin. Untuk tanggal lebih lama, minta admin.');
  var sumber = cekPilihan_(d.sumber || 'Langsung', aturHs_('sumber'), 'Sumber pemesanan');
  // Staff hanya membuat reservasi langsung (tamu datang/menghubungi sendiri); booking aplikasi (Traveloka, dll.) dimasukkan admin
  if (!adminRole_(sesi) && (lama ? sumber !== lama.sumber : sumber !== 'Langsung')) throw tolak_('Staff hanya membuat reservasi langsung. Booking dari aplikasi dimasukkan admin.', 'AKSES');
  // Harga kamar dipakai sebagai patokan; siapa pun boleh memakai harga khusus, asal alasannya ditulis
  var patokan = Number(kamar.harga), harga = d.harga !== undefined && d.harga !== '' ? cekUang_(d.harga, 'Harga per malam') : (lama && lama.kamar === kamar.id ? Number(lama.harga) : patokan);
  if (!harga) throw tolak_('Isi harga per malam. Harga kamar ' + kamar.nama + ' belum diatur di Pengaturan Homestay.');
  var alasanHarga = '';
  if (harga !== patokan) {
    var sama = lama && lama.kamar === kamar.id && Number(lama.harga) === harga;
    alasanHarga = cekTeks_(d.alasanHarga !== undefined ? d.alasanHarga : (sama ? lama.alasanHarga : ''), 'Alasan harga khusus', 100, !sama || !lama.alasanHarga);
  }
  var b = bentrok_(semua, kamar.id, checkin, checkout, lama ? lama.id : '');
  if (b.length) throw tolakData_(pesanBentrok_(b), 'BENTROK', { kosong: kamarKosong_(semua, checkin, checkout, lama ? lama.id : '', lokasiKamar_(kamar)) });

  var r = lama || { id: 'R' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: 'G' + acakHex_().slice(0, 12), status: 'pesan', riwayat: '', arsip: '',
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
  var sebelum = lama ? [lama.kamarNama, lama.checkin, lama.checkout, lama.harga].join(' ') : '';
  r.kamar = kamar.id; r.kamarNama = kamar.nama; r.checkin = checkin; r.checkout = checkout; r.harga = String(harga); r.alasanHarga = alasanHarga; r.sumber = sumber;
  r.tamu = cekTeks_(d.tamu, 'Nama tamu', 60, true); r.hp = cekTeks_(d.hp, 'Nomor HP', 25); r.asal = cekTeks_(d.asal, 'Asal / negara', 40);
  if (d.identitas !== undefined) r.identitas = cekIdentitas_(d.identitas);
  r.orang = String(Math.min(20, Math.max(1, Math.floor(Number(d.orang) || 1)))); r.catatan = cekTeks_(d.catatan, 'Catatan', 200);
  if (r.hp && !/^[0-9+ ()-]{6,25}$/.test(r.hp)) throw tolak_('Nomor HP tidak valid.');
  if (!lama && d.langsungMasuk) {
    if (checkin > hari) throw tolak_('Tanggal check-in belum tiba, jadi tamu belum bisa langsung masuk.');
    r.status = 'menginap';
  }
  if (lama) { r.diubah = sekarangIso_(); catatRiwayat_(r, 'Diubah dari ' + sebelum, sesi); } else catatRiwayat_(r, r.status === 'menginap' ? 'Dipesan dan langsung check-in' : 'Dipesan', sesi);
  // Pembayaran yang sudah diterima saat pesan (DP atau lunas), termasuk yang dibayar lewat aplikasi
  var bayarAwal = null;
  if (!lama && d.bayar && Number(d.bayar.jumlah) > 0) {
    var total = malam_(checkin, checkout) * harga, jb = cekUang_(d.bayar.jumlah, 'Jumlah yang sudah dibayar');
    if (jb > total) throw tolak_('Jumlah yang sudah dibayar lebih besar dari tagihan kamar (' + rp_(total) + ').');
    bayarAwal = buatBayarHs_(r.grup, jb, cekPilihan_(d.bayar.metode, ['tunai', 'tf', 'ota'], 'Cara bayar'), cekTeks_(d.bayar.catatan, 'Catatan pembayaran', 120) || 'Dibayar saat pesan', lokasiKamar_(kamar), sesi);
  }
  if (lama) ubahBaris_('Hs_Reservasi', r); else tambahBaris_('Hs_Reservasi', [r]);
  if (bayarAwal) { tambahBaris_('Hs_Bayar', [bayarAwal]); perbaruiArsip_(r.grup); }
  if (!lama && adminRole_(sesi)) {
    var tot = malam_(checkin, checkout) * harga, dibayar = bayarAwal ? Number(bayarAwal.jumlah) : 0;
    kirimNotif_(lokasiKamar_(kamar), 'Reservasi baru dari ' + sumber, r.tamu + ', kamar ' + kamar.nama + ', ' + tglPendek_(checkin) + ' – ' + tglPendek_(checkout) + '. ' +
      (dibayar >= tot ? 'Sudah lunas' + (bayarAwal.metode === 'ota' ? ' lewat ' + sumber : '') + ', tidak perlu ditagih.' : dibayar ? 'Sudah dibayar ' + rp_(dibayar) + ', sisa ' + rp_(tot - dibayar) + '.' : 'Belum dibayar, tagih ' + rp_(tot) + '.'), r.grup, sesi);
  }
  catat_(sesi, lama ? 'HS_UBAH' : 'HS_PESAN', r.tamu + ', ' + r.kamarNama + ' ' + checkin + ' s.d. ' + checkout + ' @' + rp_(harga) +
    (alasanHarga ? ' (harga khusus, patokan ' + rp_(patokan) + ': ' + alasanHarga + ')' : '') + (lama ? ' (sebelumnya ' + sebelum + ')' : '') +
    (bayarAwal ? ', dibayar ' + rp_(Number(bayarAwal.jumlah)) + ' (' + bayarAwal.metode + ')' : ''));
  return { id: r.id, grup: r.grup };
}

/** No. KTP / paspor: huruf besar, angka, spasi, dan tanda hubung saja. */
function cekIdentitas_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');
  if (s && !/^[A-Z0-9 -]{4,30}$/.test(s)) throw tolak_('No. KTP / paspor hanya boleh huruf, angka, spasi, dan tanda hubung (4 sampai 30 karakter).');
  return s;
}

function aksiHsCheckin_(d, sesi) {
  sesiHs_(sesi);
  var r = cariRes_(d.id), hari = hariIni_();
  if (r.status !== 'pesan') throw tolak_('Hanya reservasi berstatus dipesan yang bisa check-in.');
  if (r.checkin > hari) throw tolak_('Tanggal check-in ' + r.checkin + ' belum tiba. Ubah tanggalnya dulu kalau tamu datang lebih awal.');
  if (d.identitas) r.identitas = cekIdentitas_(d.identitas); // boleh diisi saat check-in
  r.status = 'menginap'; r.diubah = sekarangIso_(); catatRiwayat_(r, 'Check-in', sesi);
  ubahBaris_('Hs_Reservasi', r);
  catat_(sesi, 'HS_CHECKIN', r.tamu + ', ' + r.kamarNama);
  return {};
}

function aksiHsCheckout_(d, sesi) {
  sesiHs_(sesi);
  var r = cariRes_(d.id), hari = hariIni_(), ket = 'Check-out';
  if (r.status !== 'menginap') throw tolak_('Hanya tamu yang sedang menginap yang bisa check-out.');
  if (hari < r.checkout) {
    var baru = hari > r.checkin ? hari : geserHari_(r.checkin, 1);
    ket = 'Check-out lebih awal (rencana ' + r.checkout + ')';
    r.checkout = baru;
  }
  // Late check-out (jarang): biaya boleh ditambahkan bersamaan dengan check-out
  var telat = cekUang_(d.biayaTelat || 0, 'Biaya late check-out', true), tambahan = null;
  if (telat) {
    tambahan = { id: 'A' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: r.grup, tanggal: hari, jenis: 'lain', nama: 'Late check-out', satuan: 'kali',
      keterangan: cekTeks_(d.ketTelat, 'Keterangan late check-out', 80), jumlah: '1', harga: String(telat), total: String(telat), arsip: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
    ket += ', late check-out ' + rp_(telat);
  }
  r.status = 'selesai'; r.diubah = sekarangIso_();
  // Uang sudah dibayar lebih dari tagihan yang baru (pulang lebih awal): wajib dipilih dikembalikan atau tidak
  var lebih = lebihSetelah_(r, tambahan ? [tambahan] : []), atasi = null;
  if (lebih > 0) {
    if (!d.kembali) throw tolakLebih_(lebih);
    atasi = siapkanLebih_(r.grup, lebih, d.kembali, lokasiKamarId_(r.kamar), 'checkout', sesi);
    ket += '. Uang lebih ' + rp_(lebih) + ': ' + atasi.ket.join(', ');
  }
  catatRiwayat_(r, ket, sesi);
  ubahBaris_('Hs_Reservasi', r);
  if (tambahan) tambahBaris_('Hs_Tambahan', [tambahan]);
  if (atasi) tulisLebih_(atasi);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'HS_CHECKOUT', r.tamu + ', ' + r.kamarNama + '. ' + ket);
  return {};
}

function aksiHsBatal_(d, sesi) {
  sesiHs_(sesi);
  var r = cariRes_(d.id), alasan = cekTeks_(d.alasan, 'Alasan', 200, true);
  if (r.status === 'menginap' && !adminRole_(sesi)) throw tolak_('Tamu sudah menginap. Hanya admin yang bisa membatalkan.', 'AKSES');
  if (r.status !== 'pesan' && r.status !== 'menginap') throw tolak_('Reservasi ini tidak bisa dibatalkan.');
  r.status = 'batal'; r.diubah = sekarangIso_();
  // Sudah membayar (DP atau lunas) lebih dari sisa tagihan setelah batal: wajib dipilih dikembalikan atau tidak
  var lebih = lebihSetelah_(r), atasi = null, ket = 'Dibatalkan: ' + alasan;
  if (lebih > 0) {
    if (!d.kembali) throw tolakLebih_(lebih);
    atasi = siapkanLebih_(r.grup, lebih, d.kembali, lokasiKamarId_(r.kamar), 'batal', sesi);
    ket += '. Uang lebih ' + rp_(lebih) + ': ' + atasi.ket.join(', ');
  }
  catatRiwayat_(r, ket, sesi);
  ubahBaris_('Hs_Reservasi', r);
  if (atasi) tulisLebih_(atasi);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'HS_BATAL', r.tamu + ', ' + r.kamarNama + ' ' + r.checkin + '. ' + ket.replace(/^Dibatalkan: /, 'Alasan: '));
  return {};
}

/** Tambah malam. Kalau kamarnya sudah dipesan orang lain, kirim daftar kamar kosong; tamu bisa pindah untuk malam tambahan. */
function aksiHsExtend_(d, sesi) {
  sesiHs_(sesi);
  var r = cariRes_(d.id), semua = bacaTabel_('Hs_Reservasi'), malam = cekUang_(d.malam, 'Jumlah malam');
  if (r.status !== 'menginap' && r.status !== 'pesan') throw tolak_('Reservasi ini tidak bisa di-extend.');
  if (malam > batas_('extendMaks')) throw tolak_('Paling banyak ' + batas_('extendMaks') + ' malam sekali extend.');
  var lanjut = semua.filter(function (x) { return x.grup === r.grup && x.status !== 'batal' && x.checkin >= r.checkout; });
  if (lanjut.length) throw tolak_('Tamu ini sudah punya reservasi lanjutan mulai ' + lanjut[0].checkin + '. Extend dari reservasi yang terakhir.');
  var dari = r.checkout, sampai = geserHari_(r.checkout, malam);
  if (!d.pindahKe) {
    var b = bentrok_(semua, r.kamar, dari, sampai, r.id);
    if (b.length) throw tolakData_(pesanBentrok_(b) + ' Pilih kamar lain untuk malam tambahan.', 'BENTROK', { kosong: kamarKosong_(semua, dari, sampai, '', lokasiKamarId_(r.kamar)), dari: dari, sampai: sampai });
    r.checkout = sampai; r.diubah = sekarangIso_(); catatRiwayat_(r, 'Extend ' + malam + ' malam (' + dari + ' > ' + sampai + ')', sesi);
    ubahBaris_('Hs_Reservasi', r);
    perbaruiArsip_(r.grup);
    catat_(sesi, 'HS_EXTEND', r.tamu + ', ' + r.kamarNama + ' +' + malam + ' malam s.d. ' + sampai);
    return { checkout: sampai };
  }
  var k = kamarHs_(lokasiKamarId_(r.kamar)).filter(function (x) { return x.id === String(d.pindahKe) && x.aktif !== false; })[0];
  if (!k) throw tolak_('Kamar tujuan tidak ada.');
  if (bentrok_(semua, k.id, dari, sampai, '').length) throw tolak_('Kamar ' + k.nama + ' juga sudah terisi. Muat ulang lalu pilih lagi.');
  var baru = { id: 'R' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: r.grup, kamar: k.id, kamarNama: k.nama, tamu: r.tamu, hp: r.hp, asal: r.asal, identitas: r.identitas || '',
    orang: r.orang, sumber: r.sumber, checkin: dari, checkout: sampai, harga: r.harga, status: 'pesan', catatan: 'Lanjutan dari ' + r.kamarNama, riwayat: '', arsip: '',
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
  catatRiwayat_(baru, 'Extend ' + malam + ' malam, pindah dari ' + r.kamarNama, sesi);
  catatRiwayat_(r, 'Extend ' + malam + ' malam di ' + k.nama, sesi);
  ubahBaris_('Hs_Reservasi', r);
  tambahBaris_('Hs_Reservasi', [baru]);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'HS_EXTEND', r.tamu + ' +' + malam + ' malam, pindah ' + r.kamarNama + ' > ' + k.nama + ' (' + dari + ' s.d. ' + sampai + ')');
  return { checkout: sampai, pindah: k.nama };
}

/**
 * Pindah kamar di tengah menginap (misalnya AC rusak). Reservasi dipecah: kamar lama sampai tanggal pindah,
 * kamar baru dari tanggal pindah sampai check-out. Tagihan tetap satu karena grupnya sama.
 * d.cek = true: hanya kirim daftar kamar kosong untuk tanggal itu.
 */
function aksiHsPindah_(d, sesi) {
  sesiHs_(sesi);
  var r = cariRes_(d.id), semua = bacaTabel_('Hs_Reservasi'), hari = hariIni_();
  if (r.status !== 'menginap' && r.status !== 'pesan') throw tolak_('Hanya reservasi yang dipesan atau sedang menginap yang bisa pindah kamar.');
  var mulai = r.status === 'pesan' ? r.checkin : cekTanggal_(d.mulai || hari, 'Tanggal pindah');
  if (mulai < r.checkin || mulai >= r.checkout) throw tolak_('Tanggal pindah harus di antara ' + r.checkin + ' dan sehari sebelum ' + r.checkout + '.');
  // Pindah boleh ke homestay lokasi lain (misalnya homestay gym penuh, tamu ditawari kamar di homestay toko)
  var asal = lokasiKamarId_(r.kamar);
  var kosong = kamarKosong_(semua, mulai, r.checkout, r.id, '', true).filter(function (k) { return k.id !== r.kamar; })
    .sort(function (a, b) { return (a.lokasi !== asal) - (b.lokasi !== asal); });
  // Kamar yang tamunya check-out tepat di tanggal pindah tapi belum di-check-out: boleh dipilih, dengan keterangan
  kosong.forEach(function (k) {
    var lama = semua.filter(function (x) { return x.kamar === k.id && x.status === 'menginap' && x.checkout <= mulai; })[0];
    if (lama) k.keluar = lama.tamu;
  });
  if (d.cek) return { kosong: kosong, mulai: mulai, sampai: r.checkout, lokasi: asal, namaLokasi: HS_LOKASI };
  var k = kamarHs_('', true).filter(function (x) { return x.id === String(d.kamar) && x.aktif !== false; })[0];
  if (!k || k.id === r.kamar) throw tolak_('Pilih kamar tujuan.');
  if (bentrok_(semua, k.id, mulai, r.checkout, r.id).length) throw tolak_('Kamar ' + k.nama + ' sudah terisi di tanggal itu. Muat ulang lalu pilih lagi.');
  var alasan = cekTeks_(d.alasan, 'Alasan pindah', 100, true), harga = d.hargaBaru ? Number(k.harga) : Number(r.harga), dari = r.kamarNama;
  if (!harga) throw tolak_('Harga kamar ' + k.nama + ' belum diatur.');
  if (mulai === r.checkin) {
    // Belum ada malam yang dilewati di kamar lama: cukup ganti kamarnya
    r.kamar = k.id; r.kamarNama = k.nama; r.harga = String(harga); r.diubah = sekarangIso_();
    catatRiwayat_(r, 'Pindah dari ' + dari + ' ke ' + k.nama + ': ' + alasan, sesi);
    ubahBaris_('Hs_Reservasi', r);
  } else {
    var baru = { id: 'R' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: r.grup, kamar: k.id, kamarNama: k.nama, tamu: r.tamu, hp: r.hp, asal: r.asal, identitas: r.identitas || '',
      orang: r.orang, sumber: r.sumber, checkin: mulai, checkout: r.checkout, harga: String(harga), alasanHarga: d.hargaBaru ? '' : r.alasanHarga,
      status: mulai <= hari ? 'menginap' : 'pesan', catatan: 'Pindah dari ' + dari, riwayat: '', arsip: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
    catatRiwayat_(baru, 'Pindah dari ' + dari + ': ' + alasan, sesi);
    r.checkout = mulai; r.diubah = sekarangIso_();
    if (mulai <= hari) r.status = 'selesai';
    catatRiwayat_(r, 'Pindah ke ' + k.nama + ' mulai ' + mulai + ': ' + alasan, sesi);
    ubahBaris_('Hs_Reservasi', r);
    tambahBaris_('Hs_Reservasi', [baru]);
  }
  perbaruiArsip_(r.grup);
  var tujuan = lokasiKamar_(k), lintas = tujuan !== asal;
  catat_(sesi, 'HS_PINDAH', r.tamu + ': ' + dari + ' > ' + k.nama + (lintas ? ' (' + HS_LOKASI[tujuan].toLowerCase() + ')' : '') + ' mulai ' + mulai +
    (d.hargaBaru ? ' (harga kamar baru ' + rp_(harga) + ')' : '') + '. Alasan: ' + alasan);
  if (lintas) {
    var g = infoGrup_(r.grup, bacaTabel_('Hs_Reservasi'), bacaTabel_('Hs_Tambahan'), bacaTabel_('Hs_Bayar'));
    kirimNotif_(tujuan, 'Tamu pindah ke ' + HS_LOKASI[tujuan].toLowerCase(), r.tamu + ' pindah dari kamar ' + dari + ' (' + HS_LOKASI[asal].toLowerCase() + ') ke kamar ' + k.nama +
      ' mulai ' + tglPendek_(mulai) + ' sampai ' + tglPendek_(r.checkout) + '. ' + (g.sisa > 0 ? 'Sisa tagihan ' + rp_(g.sisa) + '.' : 'Tagihan sudah lunas.') + ' Alasan: ' + alasan, r.grup, sesi);
  }
  return { kamar: k.nama, mulai: mulai, lintas: lintas, lokasi: tujuan, masihBoleh: !_lokasiHs || _lokasiHs.indexOf(tujuan) !== -1 };
}

// ---------- Tambahan dan pembayaran ----------

function grupAda_(grup) {
  var seg = bacaTabel_('Hs_Reservasi').filter(function (r) { return r.grup === String(grup); });
  if (!seg.length) throw tolak_('Tamu tidak ditemukan.');
  if (_lokasiHs && _lokasiHs.indexOf(lokasiGrup_(seg)) === -1) throw tolak_('Tamu ini ada di homestay lokasi lain.', 'AKSES');
  return seg;
}

/** Lokasi tamu = lokasi kamar reservasinya yang terakhir dan tidak batal. */
function lokasiGrup_(seg) {
  var hidup = seg.filter(function (r) { return r.status !== 'batal'; }).sort(function (a, b) { return a.checkin < b.checkin ? -1 : 1; });
  return lokasiKamarId_((hidup[hidup.length - 1] || seg[0]).kamar);
}

function aksiHsTambahan_(d, sesi) {
  sesiHs_(sesi);
  var seg = grupAda_(d.grup), lain = String(d.layanan) === 'lain';
  var l = lain ? null : aturHs_('layanan').filter(function (x) { return x.id === String(d.layanan); })[0];
  if (!lain && !l) throw tolak_('Pilih layanan.');
  var jumlah = cekUang_(d.jumlah, 'Jumlah'), harga = cekUang_(d.harga, 'Harga');
  if (jumlah > 999) throw tolak_('Jumlah terlalu banyak.');
  var ket = cekTeks_(d.keterangan, lain ? 'Nama biaya' : 'Keterangan', 80, lain);
  // Nama dan satuan disalin, supaya riwayat tidak berubah kalau daftar layanan diubah nanti
  var t = { id: 'A' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: seg[0].grup, tanggal: hariIni_(), jenis: lain ? 'lain' : l.id,
    nama: lain ? ket : l.nama, satuan: lain ? 'kali' : l.satuan, keterangan: lain ? '' : ket, jumlah: String(jumlah), harga: String(harga), total: String(jumlah * harga), arsip: '',
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  tambahBaris_('Hs_Tambahan', [t]);
  perbaruiArsip_(t.grup);
  catat_(sesi, 'HS_TAMBAHAN', seg[0].tamu + ': ' + t.nama + (t.keterangan ? ' (' + t.keterangan + ')' : '') + ' ' + jumlah + ' ' + t.satuan + ' x ' + rp_(harga));
  return {};
}

/** Satu pembayaran tamu. Uang tunai masuk laci lokasi tamu dan ikut tutup kasirnya; transfer dan lewat aplikasi tidak. */
function buatBayarHs_(grup, jumlah, metode, catatan, lokasi, sesi, tanggal) {
  return { id: 'B' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: grup, tanggal: tanggal || hariIni_(), jumlah: String(jumlah), metode: metode, catatan: catatan || '',
    arsip: '', lokasi: lokasi, tutup: metode === 'tunai' ? '' : '-', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
}

function aksiHsBayar_(d, sesi) {
  sesiHs_(sesi);
  var seg = grupAda_(d.grup), lokasi = lokasiGrup_(seg), metode = cekPilihan_(d.metode, ['tunai', 'tf', 'ota'], 'Cara bayar');
  var jumlah = cekUang_(d.jumlah, 'Jumlah dibayar', !!d.lunasiBon), bon = null;
  if (d.lunasiBon) {
    bon = pelangganGrup_(seg[0].grup);
    if (!bon || Number(bon.saldo) <= 0) throw tolak_('Tamu ini tidak punya bon toko.');
    if (lokasi !== 'toko') throw tolak_('Bon toko tamu lokasi gym dilunasi langsung di toko.');
  }
  if (!jumlah && !bon) throw tolak_('Jumlah dibayar harus diisi dengan angka lebih dari 0.');
  if (jumlah) {
    // Pembayaran tidak boleh melebihi sisa tagihan (tidak ada lebih bayar)
    var info = infoGrup_(seg[0].grup, bacaTabel_('Hs_Reservasi'), bacaTabel_('Hs_Tambahan'), bacaTabel_('Hs_Bayar'));
    if (info.sisa <= 0) throw tolak_('Tagihan ' + seg[0].tamu + ' sudah lunas. Tidak perlu menerima pembayaran lagi.');
    if (jumlah > info.sisa) throw tolak_('Pembayaran ' + rp_(jumlah) + ' melebihi sisa tagihan ' + rp_(info.sisa) + '.');
  }
  if (bon && metode === 'ota') throw tolak_('Bon toko tidak bisa dilunasi lewat aplikasi pemesanan.');
  if (bon) catatBayarBon_(bon, Number(bon.saldo), metode, sesi, 'Dilunasi bersama tagihan homestay');
  if (jumlah) {
    // Uang tunai masuk laci lokasi tamu ini, jadi ikut tutup kasir lokasi itu
    // Catat susulan: bayaran yang lupa dicatat masuk tanggal (dan tutup kasir laci) yang dipilih
    tambahBaris_('Hs_Bayar', [buatBayarHs_(seg[0].grup, jumlah, metode, cekTeks_(d.catatan, 'Catatan', 120), lokasi, sesi, tanggalCatat_(d, lokasi))]);
    catat_(sesi, 'HS_BAYAR', seg[0].tamu + ' ' + rp_(jumlah) + ' (' + ({ tunai: 'tunai', tf: 'transfer', ota: 'lewat aplikasi' })[metode] + ')');
  }
  perbaruiArsip_(seg[0].grup);
  return {};
}

/** Lebih bayar yang tersisa di grup (misalnya data lama, atau setelah tagihan dikurangi): dikembalikan atau tidak. */
function aksiHsKembali_(d, sesi) {
  sesiHs_(sesi);
  var seg = grupAda_(d.grup), info = infoGrup_(seg[0].grup, bacaTabel_('Hs_Reservasi'), bacaTabel_('Hs_Tambahan'), bacaTabel_('Hs_Bayar')), lebih = Math.max(0, -info.sisa);
  if (!lebih) throw tolak_('Tidak ada kelebihan bayar.');
  if (Number(d.lebih) !== lebih) throw tolak_('Tagihan berubah: kelebihan bayar sekarang ' + rp_(lebih) + '. Muat ulang lalu coba lagi.');
  var o = siapkanLebih_(seg[0].grup, lebih, d.kembali, lokasiGrup_(seg), 'lain', sesi), r = seg[seg.length - 1];
  catatRiwayat_(r, 'Uang lebih ' + rp_(lebih) + ': ' + o.ket.join(', '), sesi); r.diubah = sekarangIso_();
  ubahBaris_('Hs_Reservasi', r);
  tulisLebih_(o);
  perbaruiArsip_(seg[0].grup);
  catat_(sesi, 'HS_KEMBALI', seg[0].tamu + ': uang lebih ' + rp_(lebih) + ', ' + o.ket.join(', '));
  return {};
}

function aksiHsHapusItem_(d, sesi) {
  sesiHs_(sesi);
  var tabel = d.jenis === 'bayar' ? 'Hs_Bayar' : d.jenis === 'tambahan' ? 'Hs_Tambahan' : '';
  if (!tabel) throw tolak_('Jenis tidak valid.');
  var x = bacaTabel_(tabel).filter(function (r) { return r.id === String(d.id); })[0];
  if (!x) throw tolak_('Catatan tidak ditemukan.');
  if (x.grup.charAt(0) === 'M') {
    // Pembayaran rental penyewa luar
    var v = bacaTabel_('Hs_Rental').filter(function (r) { return r.grup === x.grup; })[0];
    if (!v || !_lokasiHs.length) throw tolak_('Catatan ini tidak bisa Anda ubah.', 'AKSES');
  } else grupAda_(x.grup);
  if (tabel === 'Hs_Bayar' && x.tutup && x.tutup !== '-') throw tolak_('Pembayaran ini sudah ikut tutup kasir. Admin bisa membuka ulang tutup kasir terakhir.');
  if (!adminRole_(sesi) && (x.oleh !== sesi.u || x.tanggal !== hariIni_())) throw tolak_('Catatan ini hanya bisa dihapus admin.', 'AKSES');
  var alasan = alasanAdmin_(d, sesi, x.oleh === sesi.u && x.tanggal === hariIni_());
  hapusBaris_(tabel, [x]);
  perbaruiArsip_(x.grup);
  catat_(sesi, 'HS_HAPUS_' + (tabel === 'Hs_Bayar' ? 'BAYAR' : 'TAMBAHAN'), rp_(Number(x.jumlah && tabel === 'Hs_Bayar' ? x.jumlah : x.total)) + ', dicatat ' + x.olehNama + ' ' + x.tanggal + alasan);
  return {};
}

function aksiHsDetail_(d, sesi) {
  sesiHs_(sesi);
  var hari = hariIni_(), g = infoGrup_(String(d.grup), bacaTabel_('Hs_Reservasi'), bacaTabel_('Hs_Tambahan'), bacaTabel_('Hs_Bayar'));
  if (!g.seg.length) throw tolak_('Tamu tidak ditemukan. Mungkin sudah diarsip.');
  if (_lokasiHs.indexOf(lokasiGrup_(g.seg)) === -1) throw tolak_('Tamu ini ada di homestay lokasi lain.', 'AKSES');
  var bon = pelangganGrup_(String(d.grup)), lokasi = lokasiGrup_(g.seg);
  var boleh = function (x) { return adminRole_(sesi) || (x.oleh === sesi.u && x.tanggal === hari); };
  return {
    hariIni: hari, admin: adminRole_(sesi), layanan: aturHs_('layanan'),
    reservasi: g.seg.map(function (r) {
      var o = publikRes_(r); o.identitas = r.identitas || ''; try { o.riwayat = JSON.parse(r.riwayat || '[]'); } catch (e) { o.riwayat = []; }
      // Perkiraan uang lebih kalau check-out hari ini / dibatalkan sekarang (dipakai jendela check-out dan batal)
      if (r.status === 'menginap') { var x = {}; Object.keys(r).forEach(function (k) { x[k] = r[k]; }); if (hari < x.checkout) x.checkout = hari > x.checkin ? hari : geserHari_(x.checkin, 1); x.status = 'selesai'; o.lebihKeluar = lebihSetelah_(x); }
      if (r.status === 'menginap' || r.status === 'pesan') { var y = {}; Object.keys(r).forEach(function (k) { y[k] = r[k]; }); y.status = 'batal'; o.lebihBatal = lebihSetelah_(y); }
      return o;
    }),
    identitas: (g.seg.filter(function (r) { return r.identitas; }).pop() || {}).identitas || '', kop: aturHs_('kop'), jamCheckout: aturHs_('jamCheckout'),
    tambahan: g.tambah.map(function (x) { return { id: x.id, tanggal: x.tanggal, jenis: x.jenis, nama: x.nama || x.jenis, satuan: x.satuan || '', keterangan: x.keterangan,
      jumlah: Number(x.jumlah), harga: Number(x.harga), total: Number(x.total), olehNama: x.olehNama, bolehHapus: boleh(x) }; }),
    bayar: g.bayar.map(function (x) { return { id: x.id, tanggal: x.tanggal, jumlah: Number(x.jumlah), metode: x.metode, catatan: x.catatan, olehNama: x.olehNama, bolehHapus: boleh(x), kembali: Number(x.jumlah) < 0, susulan: susulan_(x), dibuat: x.dibuat }; }),
    rental: g.rental.map(function (v) { return publikRental_(v, [], hari, g.rental); }), sewaMotor: g.sewaMotor,
    // Motor yang disewa tamu ini dengan bayar langsung: bukan bagian tagihan kamar, tapi diingatkan saat check-out
    rentalLangsung: (function () {
      var semuaR = bacaTabel_('Hs_Rental'), milik = semuaR.filter(function (v) { return v.tamu === String(d.grup) && v.status !== 'batal'; });
      if (!milik.length) return [];
      var byr = bacaTabel_('Hs_Bayar');
      return milik.map(function (v) { return publikRental_(v, byr, hari, semuaR); });
    })(),
    kamar: g.kamar, tambahanTotal: g.tambahan, tagihan: g.tagihan, dibayar: g.dibayar, sisa: g.sisa, selesai: g.selesai, lokasi: lokasi,
    bonToko: bon ? { nama: bon.nama, saldo: Number(bon.saldo), riwayat: barisCocok_('Toko_Transaksi', 'nama', function (v) { return v === bon.nama; }).map(function (t) {
      return { tanggal: t.tanggal, jenis: t.jenis, nominal: Number(t.nominal), metode: t.metode, catatan: t.catatan };
    }) } : null
  };
}

// ---------- Riwayat (admin) ----------

function geserBulan_(b, n) { var y = Number(b.slice(0, 4)), m = Number(b.slice(5, 7)) - 1 + n; return (y + Math.floor(m / 12)) + '-' + ('0' + (((m % 12) + 12) % 12 + 1)).slice(-2); }

/** Data satu bulan: database utama + arsip bulan itu dan bulan berikutnya (tamu yang selesai bulan depan ikut arsip bulan depan). */
function dataHsBulan_(bulan) {
  var o = { res: bacaTabel_('Hs_Reservasi'), tambah: bacaTabel_('Hs_Tambahan'), bayar: bacaTabel_('Hs_Bayar'), rental: bacaTabel_('Hs_Rental'), arsip: false };
  bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan || r.bulan === geserBulan_(bulan, 1); }).forEach(function (idx) {
    var ss = bukaSS_(idx.fileId);
    if (idx.bulan === bulan) o.arsip = true;
    if (!ss.getSheetByName('Hs_Reservasi')) return;
    o.res = o.res.concat(bacaTabel_('Hs_Reservasi', ss)); o.tambah = o.tambah.concat(bacaTabel_('Hs_Tambahan', ss)); o.bayar = o.bayar.concat(bacaTabel_('Hs_Bayar', ss));
    if (ss.getSheetByName('Hs_Rental')) o.rental = o.rental.concat(bacaTabel_('Hs_Rental', ss));
  });
  // Saat pengarsipan berjalan, baris sempat ada di database utama dan di arsip sekaligus
  var unik = function (a) { var ada = {}; return a.filter(function (r) { if (ada[r.id]) return false; ada[r.id] = true; return true; }); };
  o.res = unik(o.res); o.tambah = unik(o.tambah); o.bayar = unik(o.bayar); o.rental = unik(o.rental);
  return o;
}

function rekapHs_(bulan, data, izin) {
  var awal = bulan + '-01', akhir = geserHari_(geserBulan_(bulan, 1) + '-01', 0), hariBulan = malam_(awal, akhir);
  var a = { malam: 0, tamu: 0, orang: 0, uangTunai: 0, uangTf: 0, layanan: 0,
    kamarAktif: aturHs_('kamar').filter(function (k) { return k.aktif !== false && (!izin || izin.indexOf(lokasiKamar_(k)) !== -1); }).length };
  var grupMasuk = {};
  data.res.forEach(function (r) {
    if (r.status === 'batal') return;
    var mulai = r.checkin > awal ? r.checkin : awal, selesai = r.checkout < akhir ? r.checkout : akhir;
    if (selesai > mulai) a.malam += malam_(mulai, selesai);
    // Tamu dihitung pada bulan check-in, sekali per grup; orang = jumlah orang yang menginap (reservasi batal tidak dihitung)
    if (r.checkin.slice(0, 7) === bulan && !grupMasuk[r.grup]) {
      grupMasuk[r.grup] = true; a.tamu++; a.orang += Math.max(1, Number(r.orang) || 1); a['sumber_' + r.sumber] = (a['sumber_' + r.sumber] || 0) + 1;
    }
  });
  data.bayar.forEach(function (b) {
    if (b.tanggal.slice(0, 7) !== bulan) return;
    if (b.metode === 'tunai') a.uangTunai += Number(b.jumlah); else a.uangTf += Number(b.jumlah); // transfer dan lewat aplikasi (pengembalian = minus)
    if (Number(b.jumlah) < 0) a.dikembalikan = (a.dikembalikan || 0) - Number(b.jumlah);
    if (b.metode === 'ota') a.uangOta = (a.uangOta || 0) + Number(b.jumlah);
    var l = 'uang_' + (b.lokasi === 'gym' ? 'gym' : 'toko'); a[l] = (a[l] || 0) + Number(b.jumlah);
  });
  data.tambah.forEach(function (t) {
    if (t.tanggal.slice(0, 7) !== bulan) return;
    var k = 'layanan_' + (t.nama || t.jenis);
    a[k] = (a[k] || 0) + Number(t.total); a.layanan += Number(t.total);
  });
  // Rental motor: dihitung pada bulan motornya kembali
  a.rental = 0; a.rentalJumlah = 0; a.rentalHari = 0;
  (data.rental || []).forEach(function (v) {
    if (v.status !== 'selesai' || v.kembali.slice(0, 7) !== bulan) return;
    a.rental += totalRental_(v); a.rentalJumlah++; a.rentalHari += hariSewa_(v.mulai, v.kembali);
  });
  a.uang = a.uangTunai + a.uangTf;
  a.okupansi = a.kamarAktif ? Math.round(a.malam / (a.kamarAktif * hariBulan) * 1000) / 10 : 0;
  return a;
}

REKAP_ULANG.homestay = function (bulan) { return rekapHs_(bulan, dataHsBulan_(bulan)); };
SETELAH_ARSIP.push(function (bulan) { simpanRekap_(bulan, 'homestay', REKAP_ULANG.homestay(bulan)); });

/**
 * Data satu bulan hanya untuk homestay lokasi tertentu (admin yang memegang satu homestay): malam dihitung dari kamar lokasi itu;
 * tamu, pembayaran, dan tagihan tambahan ikut kalau tamunya pernah menempati kamar lokasi itu; rental menurut lokasinya.
 */
function saringHsLokasi_(data, izin) {
  var grup = {};
  data.res.forEach(function (r) { if (r.status !== 'batal' && izin.indexOf(lokasiKamarId_(r.kamar)) !== -1) grup[r.grup] = true; });
  data.rental.forEach(function (v) { if (izin.indexOf(v.lokasi) !== -1 && !/^G/.test(v.grup)) grup[v.grup] = true; }); // penyewa luar / bayar langsung
  return { arsip: data.arsip,
    res: data.res.filter(function (r) { return grup[r.grup] && izin.indexOf(lokasiKamarId_(r.kamar)) !== -1; }),
    semuaRes: data.res.filter(function (r) { return grup[r.grup]; }),
    tambah: data.tambah.filter(function (t) { return grup[t.grup]; }),
    bayar: data.bayar.filter(function (b) { return grup[b.grup]; }),
    rental: data.rental.filter(function (v) { return izin.indexOf(v.lokasi) !== -1; }) };
}

function aksiHsRiwayat_(d, sesi) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var izin = hsSebagian_(sesi) ? lokasiSesi_(sesi) : null, semua = dataHsBulan_(bulan), data = izin ? saringHsLokasi_(semua, izin) : semua;
  var awal = bulan + '-01', akhir = geserBulan_(bulan, 1) + '-01', grup = {};
  data.res.forEach(function (r) { if (r.checkin < akhir && r.checkout > awal) grup[r.grup] = true; });
  return {
    bulan: bulan, arsip: data.arsip, rekap: rekapHs_(bulan, data, izin), sumber: aturHs_('sumber'), lokasi: izin,
    tamu: Object.keys(grup).map(function (g) {
      var i = infoGrup_(g, data.semuaRes || data.res, data.tambah, data.bayar, data.rental), seg = i.seg.slice().sort(function (a, b) { return a.checkin < b.checkin ? -1 : 1; });
      var hidup = seg.filter(function (r) { return r.status !== 'batal'; });
      return { grup: g, tamu: seg[0].tamu, sumber: seg[0].sumber, kamar: hidup.map(function (r) { return r.kamarNama; }).join(' > ') || seg[0].kamarNama,
        checkin: (hidup[0] || seg[0]).checkin, checkout: (hidup[hidup.length - 1] || seg[0]).checkout, batal: !hidup.length,
        status: hidup.some(function (r) { return r.status === 'menginap'; }) ? 'menginap' : hidup.some(function (r) { return r.status === 'pesan'; }) ? 'pesan' : hidup.length ? 'selesai' : 'batal',
        tagihan: i.tagihan, dibayar: i.dibayar, sisa: i.sisa };
    }).sort(function (a, b) { return a.checkin < b.checkin ? 1 : -1; })
  };
}

// ---------- Pengaturan dan foto kamar (admin) ----------

function aksiHsAtur_(d, sesi) { if (sesi) pengaturanHsPenuh_(sesi); return { jamTutup: jamTutup_('homestay'), jamCheckout: aturHs_('jamCheckout'), kop: aturHs_('kop'), motor: motorSemua_(), lokasi: HS_LOKASI, kamar: aturHs_('kamar').map(function (k) { k.lokasi = lokasiKamar_(k); return k; }), layanan: aturHs_('layanan'), satuan: HS_SATUAN, sumber: aturHs_('sumber') }; }

function aksiHsSimpanAtur_(d, sesi) {
  pengaturanHsPenuh_(sesi);
  var ubah = [];
  if (d.kamar) {
    if (!Array.isArray(d.kamar)) throw tolak_('Daftar kamar tidak valid.');
    if (d.kamar.length > batas_('kamarMaks')) throw tolak_('Paling banyak ' + batas_('kamarMaks') + ' kamar. Superadmin bisa menaikkan batasnya di Pengaturan Sistem.');
    var lama = aturHs_('kamar'), nama = {}, semua = bacaTabel_('Hs_Reservasi');
    var baru = d.kamar.map(function (k) {
      var n = cekTeks_(k.nama, 'Nama kamar', 30, true), ada = lama.filter(function (x) { return x.id === k.id; })[0];
      if (nama[n.toLowerCase()]) throw tolak_('Nama kamar ' + n + ' dobel.');
      nama[n.toLowerCase()] = true;
      var o = { id: ada ? ada.id : 'k' + acakHex_().slice(0, 8), nama: n, tipe: cekTeks_(k.tipe, 'Tipe kamar ' + n, 30), harga: cekUang_(k.harga, 'Harga ' + n),
        aktif: k.aktif !== false, foto: ada ? ada.foto || [] : [], lokasi: cekPilihan_(k.lokasi || 'toko', ['toko', 'gym'], 'Lokasi kamar ' + n) };
      if (ada && lokasiKamar_(ada) !== o.lokasi && semua.some(function (r) { return r.kamar === ada.id && (r.status === 'pesan' || r.status === 'menginap'); })) {
        throw tolak_('Kamar ' + n + ' masih punya tamu atau pesanan, jadi lokasinya belum bisa dipindah.');
      }
      if (!ada) ubah.push('kamar baru ' + n);
      else if (ada.nama !== o.nama || Number(ada.harga) !== o.harga || ada.tipe !== o.tipe || (ada.aktif !== false) !== o.aktif || lokasiKamar_(ada) !== o.lokasi) ubah.push('kamar ' + n);
      return o;
    });
    lama.forEach(function (k) {
      var dipakai = semua.some(function (r) { return r.kamar === k.id && (r.status === 'pesan' || r.status === 'menginap'); });
      var nonaktif = baru.filter(function (x) { return x.id === k.id; })[0];
      if (dipakai && (!nonaktif || !nonaktif.aktif)) throw tolak_('Kamar ' + k.nama + ' masih punya tamu atau pesanan. Selesaikan dulu sebelum menghapus atau menonaktifkan.');
      if (!nonaktif) ubah.push('kamar dihapus ' + k.nama);
    });
    setAtur_('homestay.kamar', baru);
  }
  if (d.layanan) {
    if (!Array.isArray(d.layanan)) throw tolak_('Daftar layanan tidak valid.');
    if (d.layanan.length > batas_('layananMaks')) throw tolak_('Paling banyak ' + batas_('layananMaks') + ' layanan. Superadmin bisa menaikkan batasnya di Pengaturan Sistem.');
    var lamaL = aturHs_('layanan'), namaL = {};
    setAtur_('homestay.layanan', d.layanan.map(function (x) {
      var n = cekTeks_(x.nama, 'Nama layanan', 40, true), ada = lamaL.filter(function (y) { return y.id === x.id; })[0];
      if (namaL[n.toLowerCase()]) throw tolak_('Layanan ' + n + ' dobel.');
      namaL[n.toLowerCase()] = true;
      return { id: ada ? ada.id : 'l' + acakHex_().slice(0, 8), nama: n, satuan: cekPilihan_(x.satuan, HS_SATUAN, 'Satuan ' + n), harga: cekUang_(x.harga || 0, 'Harga ' + n, true) };
    }));
    ubah.push('daftar layanan');
  }
  if (d.sumber) { setAtur_('homestay.sumber', cekDaftar_(d.sumber, 'sumber')); ubah.push('daftar sumber'); }
  if (d.jamTutup !== undefined) simpanJamTutup_('homestay', d.jamTutup, ubah);
  if (d.jamCheckout !== undefined) {
    var j = String(d.jamCheckout);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(j)) throw tolak_('Jam check-out tidak valid (contoh 11:00).');
    setAtur_('homestay.jamCheckout', j); ubah.push('jam check-out ' + j);
  }
  if (d.kop) {
    // Kop formulir tamu yang dicetak (alamat dan kontak homestay)
    setAtur_('homestay.kop', { alamat: cekTeks_(d.kop.alamat, 'Alamat', 100), kontak: cekTeks_(d.kop.kontak, 'Kontak', 100),
      kertas: cekPilihan_(d.kop.kertas || 'F4', ['F4', 'A4', 'A5'], 'Ukuran kertas') });
    ubah.push('kop formulir tamu');
  }
  if (d.motor) setAtur_('homestay.motor', aturMotor_(d.motor, ubah));
  catat_(sesi, 'HS_PENGATURAN', ubah.join(', ').slice(0, 300) || 'tanpa perubahan');
  return {};
}

function aksiHsFoto_(d, sesi) {
  pengaturanHsPenuh_(sesi);
  var daftar = aturHs_('kamar'), k = daftar.filter(function (x) { return x.id === String(d.kamar); })[0];
  if (!k) throw tolak_('Kamar tidak ditemukan.');
  k.foto = k.foto || [];
  if (d.hapus) {
    if (k.foto.indexOf(String(d.hapus)) === -1) throw tolak_('Foto tidak ditemukan.');
    k.foto = k.foto.filter(function (f) { return f !== String(d.hapus); });
    var f = bacaTabel_('Foto').filter(function (x) { return x.id === String(d.hapus); })[0];
    if (f) { try { DriveApp.getFileById(f.fileId).setTrashed(true); } catch (e) { console.error(e); } }
    catat_(sesi, 'HS_HAPUS_FOTO', k.nama);
  } else {
    if (k.foto.length >= MAKS_FOTO_KAMAR) throw tolak_('Paling banyak ' + MAKS_FOTO_KAMAR + ' foto per kamar. Hapus satu dulu.');
    k.foto.push(simpanFoto_(d.foto, 'homestay', 'kamar', sesi));
    catat_(sesi, 'HS_TAMBAH_FOTO', k.nama);
  }
  setAtur_('homestay.kamar', daftar);
  return { foto: k.foto };
}
