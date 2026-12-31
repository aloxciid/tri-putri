// TRI PUTRI: dibuat otomatis oleh gabung.sh dari folder apps-script/. Jangan diedit di sini.

// ================= Config.gs =================
/**
 * TRI PUTRI: Toko Tri Putri, The Central Gym, Tri Putri Homestay
 * Konfigurasi dan skema database.
 * Repo ini publik: JANGAN menulis password, kode, atau ID file di sini.
 */

var APP = {
  NAMA: 'Tri Putri',
  VERSI: '2.30.0',             // samakan dengan VERSI di docs/js/app.js
  FOLDER: 'TRI PUTRI',
  DB_NAMA: 'DB_TriPutri',
  SIMPAN_BACKUP: 8,            // backup mingguan terbaru
  SIMPAN_BULANAN: 24,          // + backup pertama tiap bulan selama 24 bulan
  TANGGAL_ARSIP: 5,           // bulan lalu diarsip tiap tanggal 5
  MAKS_PERMINTAAN: 20000,     // ukuran permintaan biasa maksimal (karakter)
  MAKS_PERMINTAAN_FOTO: 450000, // permintaan yang membawa foto
  MAKS_FOTO: 160 * 1024,      // byte per foto setelah dikompres di HP
  MAKS_PER_MENIT: 120,        // permintaan per sesi per menit
  MAKS_SESI_AKUN: 3,          // jumlah perangkat per akun
  AKTIVASI_JAM: 48,
  KONFIRMASI_MENIT: 10
};

var UNIT = {
  toko: 'Toko Tri Putri',
  gym: 'The Central Gym',
  homestay: 'Tri Putri Homestay'
};

// diam: jam tanpa aktivitas sampai keluar otomatis. maks: umur sesi terlama (jam).
var ROLE = {
  superadmin:    { nama: 'Superadmin',     unit: ['toko', 'gym', 'homestay'], diam: 8,  maks: 24, umum: true },
  admin:         { nama: 'Admin',          unit: ['toko', 'gym', 'homestay'], diam: 8,  maks: 72, umum: true },
  staffgym:      { nama: 'Staff Gym',      unit: ['gym'],                     diam: 12, maks: 168 }, // homestay gym lewat akses tambahan Staff Homestay
  stafftoko:     { nama: 'Staff Toko',     unit: ['toko'],                    diam: 12, maks: 168 }, // homestay lokasi toko lewat akses tambahan Staff Homestay
  staffhomestay: { nama: 'Staff Homestay', unit: ['homestay'],                diam: 12, maks: 168 }
};

// Urutan kolom setiap sheet. Semua sel disimpan sebagai teks.
var SKEMA = {
  Users: ['id', 'username', 'nama', 'role', 'aktif', 'salt', 'hash', 'aktivasiHash', 'aktivasiSampai',
          'totp', 'totpAktif', 'totpLangkah', 'dibuat', 'loginAkhir', 'lokasi', 'akses', 'unit'],
  // lokasi: homestay yang dipegang Staff Homestay (toko/gym). akses: peran staff tambahan, dipisah koma (misalnya staffgym,staffhomestay)
  // unit: usaha yang dipegang admin (toko,gym,homestay dipisah koma); kosong = ketiganya
  Pengaturan: ['kunci', 'nilai'],
  Log: ['id', 'waktu', 'userId', 'username', 'aksi', 'rincian', 'sebelum', 'hash'],
  // Pemberitahuan di aplikasi untuk staff satu lokasi (dan admin), misalnya tamu pindah ke homestay lokasi lain
  Notif: ['id', 'waktu', 'lokasi', 'judul', 'isi', 'grup', 'oleh', 'olehNama'],
  Foto: ['id', 'unit', 'jenis', 'fileId', 'tipe', 'ukuran', 'oleh', 'dibuat'],

  // Toko. jenis: transfer, tarik, supplier, bon, bayarbon, rumah, breakfast, galon, nontunai, ambilbos, agen, masuk, keluar
  Toko_Transaksi: ['id', 'tanggal', 'jenis', 'nama', 'bank', 'nominal', 'admin', 'gratis', 'metode', 'cara', 'item', 'jumlah',
                   'foto1', 'foto2', 'catatan', 'tutupId', 'oleh', 'olehNama', 'dibuat', 'diubah'],
  Toko_Tutup: ['id', 'tanggal', 'uangKemarin', 'penjualan', 'laba', 'masuk', 'keluar', 'seharusnya', 'fisik', 'selisih',
               'setor', 'sisa', 'rincian', 'catatan', 'sebelum', 'oleh', 'olehNama', 'dibuat'],
  Toko_Pelanggan: ['id', 'nama', 'saldo', 'diubah', 'grup'], // grup = tamu homestay yang belanjanya ditagihkan ke kamar
  Toko_Supplier: ['nama', 'dibuat'],
  Toko_Opname: ['id', 'tanggal', 'item', 'nama', 'sistem', 'fisik', 'selisih', 'catatan', 'oleh', 'olehNama', 'dibuat'],

  // Gym. status: lunas / belum. metode: tunai / tf. Paket satu hari tidak membuat member.
  Gym_Kunjungan: ['id', 'tanggal', 'nama', 'kategori', 'paket', 'paketNama', 'harga', 'metode', 'status', 'dibayar', 'mulai', 'sampai',
                  'bonus', 'bonusAlasan', 'memberId', 'sebelum', 'catatan', 'oleh', 'olehNama', 'dibuat', 'diubah', 'tutup',
                  'hargaNormal', 'alasanHarga', // harga khusus: harga paket saat itu dan alasannya (kosong = harga normal)
                  'mitra', 'mitraNama', 'paketMitra', 'bagianMitra'], // mitra gym: tamu mitra (status 'mitra', dibayar mitra) atau paket bersama (bagian mitra)
  Gym_Member: ['id', 'nama', 'kategori', 'hp', 'sampai', 'catatan', 'dibuat', 'diubah', 'nomor', 'mulai'], // mulai: awal masa aktif yang sedang/akan berjalan (kosong = sudah mulai)
  // modal: harga modal per botol saat terjual ('' = modal belum diisi waktu itu; dihitung pakai modal sekarang)
  Gym_Penjualan: ['id', 'nota', 'tanggal', 'item', 'nama', 'jumlah', 'harga', 'total', 'metode', 'oleh', 'olehNama', 'dibuat', 'tutup', 'modal', 'isi',
                  'hargaNormal', 'alasanHarga'],
  Gym_Tutup: ['id', 'tanggal', 'uangKemarin', 'masuk', 'keluar', 'seharusnya', 'fisik', 'selisih', 'setor', 'sisa', 'rincian', 'catatan',
              'sebelum', 'oleh', 'olehNama', 'dibuat'],
  // Buku mitra gym (tidak diarsip): jenis bagian (utang kita dari paket bersama), bayar_masuk (mitra membayar tagihan tamunya), bayar_keluar
  Gym_Mitra: ['id', 'mitra', 'mitraNama', 'tanggal', 'jenis', 'jumlah', 'kunjungan', 'nama', 'metode', 'catatan', 'oleh', 'olehNama', 'dibuat'],
  Gym_Opname: ['id', 'tanggal', 'item', 'nama', 'sistem', 'fisik', 'selisih', 'catatan', 'oleh', 'olehNama', 'dibuat'],

  // Homestay. Satu tamu = satu grup; grup bisa punya beberapa reservasi (misalnya extend di kamar lain).
  // status: pesan, menginap, selesai, batal. checkout = tanggal keluar (malam = checkout - checkin).
  // arsip diisi tanggal saat grup selesai dan lunas; sebelum itu kosong sehingga tidak ikut diarsip.
  Hs_Reservasi: ['id', 'grup', 'kamar', 'kamarNama', 'tamu', 'hp', 'asal', 'orang', 'sumber', 'checkin', 'checkout', 'harga', 'alasanHarga', 'status',
                 'catatan', 'riwayat', 'arsip', 'oleh', 'olehNama', 'dibuat', 'diubah', 'identitas'], // identitas: No. KTP / paspor (hanya di detail tamu)
  Hs_Tambahan: ['id', 'grup', 'tanggal', 'jenis', 'nama', 'satuan', 'keterangan', 'jumlah', 'harga', 'total', 'arsip', 'oleh', 'olehNama', 'dibuat'],
  // Rental motor. grup: grup tamu homestay (ditagihkan ke kamar, diawali G) atau grup sendiri untuk penyewa luar (diawali M)
  Hs_Rental: ['id', 'grup', 'motor', 'motorNama', 'plat', 'lokasi', 'penyewa', 'hp', 'asal', 'jaminan', 'mulai', 'sampai', 'kembali', 'harga', 'hargaNormal',
              'alasanHarga', 'biayaLain', 'ketBiayaLain', 'total', 'status', 'catatan', 'riwayat', 'arsip', 'oleh', 'olehNama', 'dibuat', 'diubah',
              'tamu'], // tamu: grup tamu homestay yang menyewa dengan bayar langsung (hanya penanda; tagihannya tetap grup rental sendiri)
  Hs_Bayar: ['id', 'grup', 'tanggal', 'jumlah', 'metode', 'catatan', 'arsip', 'oleh', 'olehNama', 'dibuat', 'lokasi', 'tutup'],

  // Pengeluaran kas oleh staff dari laci lokasinya. lokasi: toko / gym. unit: gym / homestay.
  // Kolom tutup (di sini dan di Gym_*, Hs_Bayar): '' = uang tunai yang belum ikut tutup kasir, '-' = bukan tunai, lainnya = id tutup kasir.
  // item/qty: untuk kategori Stok minuman (gym membeli minuman sendiri; stok gym bertambah)
  Kas: ['id', 'tanggal', 'lokasi', 'unit', 'kategori', 'keterangan', 'jumlah', 'foto', 'tutup', 'oleh', 'olehNama', 'dibuat', 'item', 'qty'],

  // Biaya operasional (gaji, listrik, sewa, dll.). unit: toko, gym, homestay, umum. Dicatat admin.
  Biaya: ['id', 'tanggal', 'unit', 'kategori', 'keterangan', 'jumlah', 'metode', 'foto', 'oleh', 'olehNama', 'dibuat', 'diubah'],

  Rekap_Bulanan: ['bulan', 'unit', 'kunci', 'nilai', 'diubah'],
  Arsip_Index: ['bulan', 'fileId', 'jumlah', 'sidik', 'dibuat']
};

// Tabel yang dipindah ke arsip tiap bulan -> kolom tanggalnya.
var TABEL_BULANAN = {
  Log: { kolom: 'waktu' },
  Notif: { kolom: 'waktu' },
  // Transaksi toko yang belum ditutup kasir tidak ikut diarsip
  Toko_Transaksi: { kolom: 'tanggal', syarat: function (r) { return r.tutupId !== ''; } },
  Toko_Tutup: { kolom: 'tanggal' },
  Toko_Opname: { kolom: 'tanggal' },
  // Tamu yang belum bayar tetap di database utama sampai lunas
  Gym_Kunjungan: { kolom: 'tanggal', syarat: function (r) { return r.status === 'lunas' && (r.metode !== 'tunai' || r.tutup !== ''); } },
  Gym_Penjualan: { kolom: 'tanggal', syarat: function (r) { return r.metode !== 'tunai' || r.tutup !== ''; } },
  Gym_Tutup: { kolom: 'tanggal' },
  Kas: { kolom: 'tanggal', syarat: function (r) { return r.tutup !== ''; } },
  Gym_Opname: { kolom: 'tanggal' },
  Hs_Reservasi: { kolom: 'arsip' },
  Hs_Tambahan: { kolom: 'arsip' },
  Hs_Rental: { kolom: 'arsip' },
  Hs_Bayar: { kolom: 'arsip', syarat: function (r) { return r.metode !== 'tunai' || r.tutup !== ''; } },
  Biaya: { kolom: 'tanggal' },
  // Daftar foto nota/bukti ikut diarsip menurut bulan dibuat. Foto kamar tetap di database utama (selalu ditampilkan);
  // foto dengan nomor lama (tanpa bulan) juga tetap, karena hanya bisa dicari di database utama.
  Foto: { kolom: 'dibuat', syarat: function (r) { return r.jenis !== 'kamar' && /^F\d{6}-/.test(r.id); } }
};

// Dijalankan setelah satu bulan selesai diarsip: fn(bulan, ssArsip). Dipakai untuk menyimpan rekap.
var SETELAH_ARSIP = [];
/** Rekap satu unit dihitung ulang dari catatan asli bulan itu (arsip + utama): REKAP_ULANG[unit](bulan, ssArsip). Dipakai saat arsip dan Hitung ulang rekap. */
var REKAP_ULANG = {};

// ================= Db.gs =================
/** Lapisan database (Google Sheets). Semua nilai disimpan sebagai teks. */

var _ssCache = {};

function props_() { return PropertiesService.getScriptProperties(); }

function bukaSS_(id) {
  if (!_ssCache[id]) _ssCache[id] = SpreadsheetApp.openById(id);
  return _ssCache[id];
}

function adminRole_(sesi) { return sesi.r === 'superadmin' || sesi.r === 'admin'; }
/** Admin (atau superadmin) yang memegang usaha ini. */
function adminUnit_(sesi, unit) { return adminRole_(sesi) && unitSesi_(sesi).indexOf(unit) !== -1; }
/** Superadmin, atau admin yang memegang ketiga usaha (homestay di kedua lokasi): boleh melihat yang bersama (biaya umum, laba gabungan). */
function adminSemua_(sesi) { return adminRole_(sesi) && UNIT_SEMUA.every(function (u) { return unitLaporan_(sesi).indexOf(u) !== -1; }); }
/**
 * Admin yang hanya memegang SATU homestay (lokasi toko atau lokasi gym, diatur superadmin seperti Staff Homestay).
 * Halaman kerja homestay hanya lokasinya; rekap bulanan homestay (laporan, biaya) gabungan kedua lokasi, jadi tidak dibuka.
 */
function hsSebagian_(sesi) { return sesi.r === 'admin' && unitSesi_(sesi).indexOf('homestay') !== -1 && lokasiSesi_(sesi).length < 2; }
/** Usaha untuk laporan gabungan, beranda (rekap), dan biaya: tanpa homestay kalau admin hanya memegang satu homestay. */
function unitLaporan_(sesi) { var u = unitSesi_(sesi); return hsSebagian_(sesi) ? u.filter(function (x) { return x !== 'homestay'; }) : u; }
/** Usaha yang dipegang admin menurut baris Users (kosong = ketiganya). */
function unitAdmin_(u) {
  if (u.role !== 'admin' || !u.unit) return UNIT_SEMUA.slice();
  var x = String(u.unit).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return UNIT_SEMUA.indexOf(s) !== -1; });
  return x.length ? UNIT_SEMUA.filter(function (s) { return x.indexOf(s) !== -1; }) : UNIT_SEMUA.slice();
}

// Satu akun bisa memegang beberapa peran staff: peran utama + akses tambahan (diatur superadmin).
var PERAN_STAFF = ['stafftoko', 'staffgym', 'staffhomestay'];
function peranSesi_(sesi) { return sesi.a && sesi.a.length ? sesi.a : [sesi.r]; }
function punyaPeran_(sesi, peran) { return peranSesi_(sesi).indexOf(peran) !== -1; }
/** Gabungan unit dari semua peran akun ini. Admin bisa dibatasi superadmin ke sebagian usaha (sesi.x). */
var UNIT_SEMUA = ['toko', 'gym', 'homestay'];
function unitSesi_(sesi) {
  if (sesi.r === 'admin' && Array.isArray(sesi.x)) return sesi.x.filter(function (x) { return UNIT_SEMUA.indexOf(x) !== -1; });
  var u = [];
  peranSesi_(sesi).forEach(function (p) { (ROLE[p] ? ROLE[p].unit : []).forEach(function (x) { if (u.indexOf(x) === -1) u.push(x); }); });
  return u;
}
/** Peran dari baris Users: utama + tambahan (hanya peran staff, dan hanya kalau peran utama juga staff). */
function peranUser_(u) {
  var a = [u.role];
  if (PERAN_STAFF.indexOf(u.role) !== -1) String(u.akses || '').split(',').forEach(function (p) { p = p.trim(); if (PERAN_STAFF.indexOf(p) !== -1 && a.indexOf(p) === -1) a.push(p); });
  return a;
}

var _dbUji = null; // diisi hanya saat ujiBeban berjalan: semua baca/tulis diarahkan ke file uji

function dbUtama_() {
  var id = _dbUji || props_().getProperty('DB_ID');
  if (!id) throw new Error('Database belum dibuat. Jalankan fungsi setup.');
  return bukaSS_(id);
}

function tz_() { return Session.getScriptTimeZone() || 'Asia/Makassar'; }
function sekarangIso_() { return Utilities.formatDate(new Date(), tz_(), "yyyy-MM-dd'T'HH:mm:ss"); }
function bulanIni_() { return sekarangIso_().slice(0, 7); }
/**
 * Bulan bawaan daftar tutup kasir: jam 00.00-06.00 tanggal 1 masih hari usaha tanggal terakhir bulan lalu, jadi tutup kasir malam itu
 * (milik tanggal 31) harus tetap terlihat. Diambil yang paling akhir dari bulan hari usaha dan bulan tutup kasir terakhir.
 * Catatan gym, homestay, biaya, dan laporan tetap memakai bulan kalender.
 */
function bulanTutup_(terakhir) {
  var a = hariUsaha_(sekarangIso_()).slice(0, 7), b = String(terakhir || '').slice(0, 7);
  return b > a ? b : a;
}

/**
 * Hari usaha sebuah catatan: tanggal waktu dibuat, tapi yang dibuat sebelum jam 06.00 masuk hari sebelumnya
 * (shift malam lewat tengah malam). Dipakai tutup kasir susulan supaya tiap hari ditutup terpisah.
 */
var JAM_GANTI_HARI = 6;
function hariUsaha_(iso) {
  iso = String(iso || '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  var tgl = iso.slice(0, 10), jam = Number(iso.slice(11, 13)) || 0;
  return jam < JAM_GANTI_HARI ? geserHari_(tgl, -1) : tgl;
}
/** Catatan yang ikut tutup kasir tanggal ini: hari usahanya sampai tanggal itu (tanpa tanggal: semua). */
/**
 * Hari kasir sebuah catatan: hari usaha saat dibuat (dibuat sebelum jam 06.00 = hari sebelumnya), KECUALI catatan susulan
 * (tanggal yang dipilih lebih awal dari hari usaha saat dibuat): ikut tutup kasir tanggal yang dipilih.
 */
function tanggalKas_(y) { return susulan_(y) ? y.tanggal : hariUsaha_(y.dibuat) || y.tanggal; }
function sampaiTanggal_(rows, sampai, fn) {
  if (!sampai) return rows;
  return rows.filter(function (x) { var t = (fn || tanggalKas_)(x); return !t || t <= sampai; });
}

// ---------- Catat susulan ----------
/** Tanggal tutup kasir terakhir sebuah laci (toko atau gym). */
function laciTerakhir_(laci) { return laci === 'gym' ? terakhirGym_().tanggal || '' : terakhirToko_().tanggal || ''; }
/** Untuk formulir: hari ini dan tutup kasir terakhir tiap laci (tanggal susulan paling awal = sehari sesudahnya). */
function infoSusulan_() { return { hariIni: hariIni_(), toko: laciTerakhir_('toko'), gym: laciTerakhir_('gym') }; }
/**
 * Tanggal catatan: hari ini (bawaan), atau tanggal lalu yang kasir lacinya belum ditutup (catat susulan, misalnya transfer kemarin
 * yang lupa dicatat). lama = tanggal catatan yang sedang diubah.
 */
function tanggalCatat_(d, laci, lama) {
  var hari = hariIni_(), awal = lama || hari;
  if (d.tanggal === undefined || d.tanggal === null || d.tanggal === '') return awal;
  var t = cekTanggal_(d.tanggal, 'Tanggal catatan');
  if (t === awal) return t;
  if (t > hari) throw tolak_('Tanggal catatan tidak boleh setelah hari ini.');
  var akhir = laciTerakhir_(laci), nama = laci === 'gym' ? 'gym' : 'toko';
  if (akhir && t <= akhir) throw tolak_('Kasir ' + nama + ' tanggal ' + tglPendek_(t) + ' sudah ditutup. Pilih tanggal sesudah ' + tglPendek_(akhir) + ', atau minta admin membuka ulang tutup kasir terakhir.');
  if (bulanDiarsip_(t)) throw tolak_('Bulan ' + t.slice(0, 7) + ' sudah diarsip, jadi tidak bisa dicatat susulan lagi.');
  return t;
}
/** Catatan susulan: tanggalnya lebih awal dari hari usaha saat dicatat. */
function susulan_(x) { return !!(x.tanggal && x.dibuat && x.tanggal < hariUsaha_(x.dibuat)); }

/**
 * Cegah "formula injection": teks yang diawali = + - @ diberi tanda petik,
 * sehingga Sheets menyimpannya sebagai teks biasa dan tidak menjalankannya.
 */
function amanSel_(v) {
  var s = v === undefined || v === null ? '' : String(v).replace(/^'+/, '');
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
}

function keBaris_(nama, o) {
  return SKEMA[nama].map(function (k) {
    var s = amanSel_(o[k]);
    // Satu sel Google Sheets maksimal 50.000 karakter; tanpa ini penyimpanan gagal dengan pesan yang tidak jelas
    if (s.length > 50000) throw tolak_('Isian terlalu panjang untuk disimpan (' + nama + ', ' + k + ': ' + s.length + ' karakter, maksimal 50.000).');
    return s;
  });
}

function sheet_(nama, ss) {
  var sh = (ss || dbUtama_()).getSheetByName(nama);
  if (!sh) throw new Error('Sheet ' + nama + ' tidak ada. Jalankan setup.');
  return sh;
}

/** Baca satu tabel menjadi array objek; _row = nomor baris di sheet. */
// Untuk layar yang hanya membaca (laporan, beranda): satu tabel cukup dibaca sekali per permintaan.
var _bacaCache = null;
function bacaSekali_(fn) {
  var lama = _bacaCache;
  _bacaCache = lama || {};
  try { return fn(); } finally { _bacaCache = lama; }
}

function bacaTabel_(nama, ss) {
  if (_bacaCache && !ss) {
    if (!_bacaCache[nama]) _bacaCache[nama] = bacaTabelLangsung_(nama);
    return _bacaCache[nama].slice();
  }
  return bacaTabelLangsung_(nama, ss);
}

/** Isi sel sebagai teks seperti yang ditulis aplikasi. */
function nilaiSel_(v) {
  if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
  // Tanda petik pengaman dari amanSel_ dibuang bila Sheets ikut menyimpannya
  return v === null || v === undefined ? '' : String(v).replace(/^'/, '');
}
/** Isi sheet apa adanya: judul kolom (baris 1) dan baris data sebagai teks. */
function bacaSheet_(sh) {
  var n = sh.getLastRow(), lebar = Math.min(sh.getMaxColumns(), Math.max(1, sh.getLastColumn()));
  if (n < 1) return { kepala: [], baris: [] };
  var semua = sh.getRange(1, 1, n, lebar).getValues();
  return { kepala: semua[0].map(function (k) { return String(k).trim(); }), baris: semua.slice(1).map(function (r) { return r.map(nilaiSel_); }) };
}
/**
 * Kolom dicari menurut JUDULNYA, bukan urutannya. Arsip yang dibuat versi lama (kolomnya lebih sedikit atau urutannya lain)
 * tetap terbaca oleh versi baru; kolom yang belum ada di file itu terbaca kosong.
 */
function bacaTabelLangsung_(nama, ss) {
  var sh = sheet_(nama, ss), kolom = SKEMA[nama], hasil = [];
  if (sh.getLastRow() < 2) return hasil;
  var isi = bacaSheet_(sh), kosong = !isi.kepala.join('');
  var posisi = kolom.map(function (k, j) { var p = isi.kepala.indexOf(k); return p !== -1 ? p : kosong ? j : -1; }); // tanpa judul: urutan SKEMA
  isi.baris.forEach(function (r, i) {
    var o = { _row: i + 2 }, ada = false;
    kolom.forEach(function (k, j) { o[k] = posisi[j] === -1 || posisi[j] >= r.length ? '' : r[posisi[j]]; if (o[k] !== '') ada = true; });
    if (ada) hasil.push(o);
  });
  return hasil;
}

function tulisBaris_(sh, baris, nama, objs) {
  var maks = sh.getMaxRows(), akhir = baris + objs.length - 1;
  if (akhir > maks) sh.insertRowsAfter(maks, akhir - maks);
  sh.getRange(baris, 1, objs.length, SKEMA[nama].length)
    .setNumberFormat('@')
    .setValues(objs.map(function (o) { return keBaris_(nama, o); }));
}

function tambahBaris_(nama, objs, ss) {
  if (!objs.length) return;
  var sh = sheet_(nama, ss);
  tulisBaris_(sh, sh.getLastRow() + 1, nama, objs);
}

/*
 * PENGAMAN BARIS
 * Mengubah atau menghapus selalu memastikan dulu bahwa baris di sheet itu memang milik data yang dimaksud
 * (dicocokkan lewat kolom kunci, biasanya id). Kalau nomor barisnya sudah bergeser, baris yang benar dicari
 * lewat kuncinya; kalau tidak ketemu (misalnya sudah pindah ke arsip), perubahan DITOLAK. Tidak pernah
 * menulis ke baris lain.
 */
var KUNCI_BARIS = { Rekap_Bulanan: 2 }; // jumlah kolom awal yang bersama-sama unik (selain itu kolom pertama)

function kunciDari_(nama, nilai) {
  return SKEMA[nama].slice(0, KUNCI_BARIS[nama] || 1).map(function (k, j) {
    var v = nilai[j];
    if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
    return v === null || v === undefined ? '' : String(v).replace(/^'/, '');
  }).join('|');
}
function kunciObjek_(nama, o) { return SKEMA[nama].slice(0, KUNCI_BARIS[nama] || 1).map(function (k) { return String(o[k] === undefined ? '' : o[k]); }).join('|'); }

/** Pastikan _row setiap objek menunjuk ke barisnya sendiri. Membetulkan _row yang bergeser, atau menolak. */
function pastikanBaris_(sh, nama, objs) {
  var n = sh.getLastRow(), lebar = KUNCI_BARIS[nama] || 1, semua = null;
  objs.forEach(function (o) {
    var kunci = kunciObjek_(nama, o);
    if (!kunci.replace(/\|/g, '')) throw tolak_('Data tanpa kunci tidak bisa diubah.');
    if (o._row >= 2 && o._row <= n && kunciDari_(nama, sh.getRange(o._row, 1, 1, lebar).getValues()[0]) === kunci) return;
    // Bergeser: cari ulang lewat kuncinya (sekali baca kolom kunci untuk semua objek yang bergeser)
    if (!semua) {
      semua = {};
      if (n >= 2) sh.getRange(2, 1, n - 1, lebar).getValues().forEach(function (v, i) { var k = kunciDari_(nama, v); if (!(k in semua)) semua[k] = i + 2; else semua[k] = -1; });
    }
    var baris = semua[kunci];
    if (baris === -1) throw tolak_('Ada dua data dengan kunci yang sama di ' + nama + '. Perubahan dibatalkan; lapor ke superadmin.', 'BERUBAH');
    if (!baris) throw tolak_('Data yang mau diubah sudah tidak ada di sini (mungkin sudah diarsip atau dihapus orang lain). Muat ulang halaman.', 'BERUBAH');
    o._row = baris;
  });
}

function ubahBaris_(nama, o, ss) {
  var sh = sheet_(nama, ss);
  pastikanBaris_(sh, nama, [o]);
  tulisBaris_(sh, o._row, nama, [o]);
}

/** Hapus baris milik objek-objek ini (bukan nomor baris mentah), setelah dipastikan lewat kuncinya. */
function hapusBaris_(nama, objs, ss) {
  if (!objs.length) return;
  if (objs.some(function (o) { return typeof o !== 'object'; })) throw new Error('hapusBaris_ butuh objek data, bukan nomor baris.');
  var sh = sheet_(nama, ss);
  pastikanBaris_(sh, nama, objs);
  var rows = objs.map(function (o) { return o._row; });
  // Sheets menolak menghapus semua baris yang tidak dibekukan
  if (sh.getMaxRows() - rows.length < 2) sh.insertRowsAfter(sh.getMaxRows(), 5);
  var urut = rows.slice().sort(function (a, b) { return b - a; });
  for (var i = 0; i < urut.length; i++) {
    var akhir = urut[i], awal = akhir;
    while (i + 1 < urut.length && urut[i + 1] === awal - 1) { awal--; i++; }
    sh.deleteRows(awal, akhir - awal + 1);
  }
}

/** Buat sheet bila belum ada. Kolom baru di versi berikutnya dipetakan menurut nama kolom. */
function siapkanSheet_(ss, nama) {
  var sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
  var kolom = SKEMA[nama], nBaris = sh.getLastRow(), nKolom = sh.getLastColumn();
  // Kolom baru di SKEMA butuh tempat di sheet yang kolomnya sudah dirampingkan
  if (sh.getMaxColumns() < kolom.length) sh.insertColumnsAfter(sh.getMaxColumns(), kolom.length - sh.getMaxColumns());
  if (nBaris >= 1 && nKolom >= 1) {
    var lama = sh.getRange(1, 1, 1, nKolom).getValues()[0].map(String);
    var hilang = lama.filter(function (k) { return k && kolom.indexOf(k) === -1; });
    if (hilang.length) throw new Error('Kolom ' + hilang.join(', ') + ' di sheet ' + nama + ' tidak dikenal. Setup dihentikan supaya data tidak hilang.');
    if (nBaris >= 2 && lama.join('|') !== kolom.join('|')) {
      var baru = sh.getRange(2, 1, nBaris - 1, nKolom).getValues().map(function (r) {
        return kolom.map(function (k) { var p = lama.indexOf(k); return p === -1 ? '' : amanSel_(r[p]); });
      });
      sh.getRange(2, 1, baru.length, kolom.length).setNumberFormat('@').setValues(baru);
    }
  }
  // Sheet baru berisi 26 kolom. Kolom kosong di kanan dibuang karena ikut dihitung dalam batas 10 juta sel per file.
  var lebih = sh.getMaxColumns() - kolom.length;
  if (lebih > 0 && sh.getLastColumn() <= kolom.length) sh.deleteColumns(kolom.length + 1, lebih);
  sh.getRange(1, 1, sh.getMaxRows(), kolom.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, kolom.length).setValues([kolom]).setFontWeight('bold').setBackground('#efe7ec');
  sh.setFrozenRows(1);
  return sh;
}

// ---------- Pengaturan (kunci -> nilai JSON) ----------

var _aturCache = null; // berlaku selama satu permintaan saja

function ambilAtur_(kunci, bawaan) {
  _aturCache = _aturCache || bacaTabel_('Pengaturan');
  var r = _aturCache.filter(function (x) { return x.kunci === kunci; })[0];
  if (!r || r.nilai === '') return bawaan;
  try { return JSON.parse(r.nilai); } catch (e) { return bawaan; }
}

function setAtur_(kunci, nilai) {
  _aturCache = null;
  var r = bacaTabel_('Pengaturan').filter(function (x) { return x.kunci === kunci; })[0];
  var isi = JSON.stringify(nilai), lama = null;
  if (r && PANTAU_STOK[kunci]) { try { lama = JSON.parse(r.nilai); } catch (e) { lama = null; } }
  if (r) { r.nilai = isi; ubahBaris_('Pengaturan', r); } else tambahBaris_('Pengaturan', [{ kunci: kunci, nilai: isi }]);
  if (lama) pantauStok_(kunci, lama, nilai); // stok yang baru habis -> lonceng
}

/** Tulis ulang angka rekap satu bulan untuk satu unit. */
function simpanRekap_(bulan, unit, angka) {
  var ada = bacaTabel_('Rekap_Bulanan').filter(function (r) { return r.bulan === bulan && r.unit === unit; });
  hapusBaris_('Rekap_Bulanan', ada);
  tambahBaris_('Rekap_Bulanan', Object.keys(angka).map(function (k) {
    return { bulan: bulan, unit: unit, kunci: k, nilai: String(angka[k]), diubah: sekarangIso_() };
  }));
}

function bacaRekap_(bulan, unit) {
  var o = {};
  bacaTabel_('Rekap_Bulanan').forEach(function (r) { if (r.bulan === bulan && r.unit === unit) o[r.kunci] = Number(r.nilai); });
  return o;
}

// ---------- Pemeriksa isian ----------

/** Bulan tanggal ini sudah diarsip (datanya terkunci)? */
function bulanDiarsip_(t) { return bacaTabel_('Arsip_Index').some(function (x) { return x.bulan === String(t).slice(0, 7); }); }
/** Tanggal (check-in, ambil motor, dll.) tidak boleh jatuh di bulan yang sudah diarsip, kecuali tidak diubah dari sebelumnya. */
function cekBukanArsip_(t, label, lama) {
  if (t !== lama && bulanDiarsip_(t)) throw tolak_(label + ' ' + tglPendek_(t) + ' ada di bulan yang sudah diarsip (' + t.slice(0, 7) + '). Data bulan itu terkunci.');
  return t;
}

function cekUang_(v, label, bolehNol) {
  var n = Number(v);
  if (!isFinite(n) || Math.floor(n) !== n || n < 0 || n > 10000000000 || (!bolehNol && n === 0)) {
    throw tolak_(label + (bolehNol ? ' tidak valid.' : ' harus diisi dengan angka lebih dari 0.'));
  }
  return n;
}

function cekTeks_(v, label, maks, wajib) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (wajib && !s) throw tolak_(label + ' harus diisi.');
  if (s.length > maks) throw tolak_(label + ' paling panjang ' + maks + ' karakter.');
  return s;
}

function cekPilihan_(v, daftar, label) {
  if (daftar.indexOf(String(v)) === -1) throw tolak_(label + ' tidak valid.');
  return String(v);
}

function cekTanggal_(v, label) {
  var s = String(v || '');
  // Tanggal yang tidak ada di kalender (30 Februari, 31 April) juga ditolak: dibandingkan dengan hasil bacanya kembali
  var t = Date.parse(s + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s) throw tolak_(label + ' tidak valid.');
  return s;
}

function hariIni_() { return sekarangIso_().slice(0, 10); }

/**
 * Admin yang mengubah atau menghapus catatan orang lain (atau catatan hari sebelumnya) wajib menulis alasan.
 * milikSendiriHariIni = catatan itu dibuat orang yang sama pada hari ini. Mengembalikan ' (alasan: ...)' untuk log.
 */
function alasanAdmin_(d, sesi, milikSendiriHariIni) {
  if (!adminRole_(sesi) || milikSendiriHariIni) return '';
  var a = cekTeks_(d.alasan, 'Alasan', 150);
  if (!a) throw tolak_('Catatan ini dibuat orang lain atau di hari sebelumnya. Tulis alasan perubahannya.', 'ALASAN');
  return ' (alasan: ' + a + ')';
}

// ---------- Baca hemat (supaya tetap cepat walau tabel berisi puluhan ribu baris) ----------

/**
 * Letak tiap kolom SKEMA di sheet menurut JUDUL baris 1 (bukan urutan), dan lebar yang aman dibaca. Pembaca cepat (ekor tabel,
 * cari id, cari per kolom) tetap benar walaupun kode baru menambah kolom sebelum setup dijalankan.
 */
function petaKolom_(sh, nama) {
  var kolom = SKEMA[nama], lebar = Math.max(1, Math.min(sh.getMaxColumns(), sh.getLastColumn() || kolom.length));
  var kepala = sh.getRange(1, 1, 1, lebar).getValues()[0].map(function (k) { return String(k).trim(); });
  if (!kepala.join('')) return { lebar: Math.min(sh.getMaxColumns(), kolom.length), pos: kolom.map(function (k, j) { return j; }) };
  return { lebar: lebar, pos: kolom.map(function (k) { return kepala.indexOf(k); }) };
}
function keObjek_(nama, r, baris, peta) {
  var o = { _row: baris }, isi = false;
  SKEMA[nama].forEach(function (k, j) {
    var p = peta ? peta.pos[j] : j, v = p === -1 ? '' : r[p];
    if (v instanceof Date) v = Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ss");
    o[k] = v === null || v === undefined ? '' : String(v).replace(/^'/, '');
    if (o[k] !== '') isi = true;
  });
  return isi ? o : null;
}

/**
 * Baca dari baris paling bawah ke atas, per potongan, sampai lewat(baris) bernilai true.
 * Baris selalu ditambah di bawah, jadi data hari ini dan catatan yang belum ditutup ada di ekor tabel.
 * maks: batas jumlah baris yang dibaca (opsional). Hasil urut dari atas ke bawah.
 */
function bacaEkor_(nama, lewat, ss, maks) {
  var sh = sheet_(nama, ss), n = sh.getLastRow(), hasil = [], potong = 400, selesai = false;
  var peta = n >= 2 ? petaKolom_(sh, nama) : null, kolom = peta ? peta.lebar : 1;
  // Dibaca per potongan dari bawah; potongan berikutnya dimulai tepat di atas potongan sebelumnya (dulu: ukuran potongan dinaikkan
  // sebelum mundur, sehingga sebagian baris terlewat begitu yang dibaca lebih dari 400 baris).
  for (var akhir = n; akhir >= 2 && !selesai;) {
    var awal = Math.max(2, akhir - potong + 1), nilai = sh.getRange(awal, 1, akhir - awal + 1, kolom).getValues();
    for (var i = nilai.length - 1; i >= 0; i--) {
      var o = keObjek_(nama, nilai[i], awal + i, peta);
      if (!o) continue;
      if (lewat(o) || (maks && hasil.length >= maks)) { selesai = true; break; }
      hasil.push(o);
    }
    akhir = awal - 1;
    potong = Math.min(potong * 2, 4000);
  }
  return hasil.reverse();
}

/** Cari satu baris lewat id (kolom pertama) dengan pencarian bawaan Sheets, tanpa membaca seluruh tabel. */
function cariId_(nama, id, ss) {
  id = String(id || '');
  if (!/^[A-Za-z0-9]{4,40}$/.test(id)) return null;
  var sh = sheet_(nama, ss), n = sh.getLastRow();
  if (n < 2) return null;
  var sel = sh.getRange(2, 1, n - 1, 1).createTextFinder(id).matchEntireCell(true).matchCase(true).findNext();
  if (!sel) return null;
  var peta = petaKolom_(sh, nama), baris = sel.getRow(), o = keObjek_(nama, sh.getRange(baris, 1, 1, peta.lebar).getValues()[0], baris, peta);
  return o && o.id === id ? o : null;
}

/** Baris yang kolom tertentunya cocok. Hanya satu kolom yang dibaca penuh, lalu baris yang cocok saja. */
function barisCocok_(nama, kolom, cocok, ss) {
  var sh = sheet_(nama, ss), n = sh.getLastRow();
  if (n < 2 || SKEMA[nama].indexOf(kolom) === -1) return [];
  var peta = petaKolom_(sh, nama), k = peta.pos[SKEMA[nama].indexOf(kolom)] + 1, lebar = peta.lebar;
  if (!k) return []; // kolom belum ada di sheet (setup belum dijalankan): tidak ada yang cocok
  var nomor = [];
  sh.getRange(2, k, n - 1, 1).getValues().forEach(function (r, i) { if (cocok(String(r[0]).replace(/^'/, ''))) nomor.push(i + 2); });
  if (nomor.length > 300) return bacaTabel_(nama, ss).filter(function (o) { return cocok(o[kolom]); }); // banyak: satu kali baca lebih cepat
  var hasil = [];
  for (var i = 0; i < nomor.length;) {
    var awal = nomor[i], j = i;
    while (j + 1 < nomor.length && nomor[j + 1] === nomor[j] + 1) j++;
    sh.getRange(awal, 1, nomor[j] - awal + 1, lebar).getValues().forEach(function (r, x) { var o = keObjek_(nama, r, awal + x, peta); if (o) hasil.push(o); });
    i = j + 1;
  }
  return hasil;
}

/** Tulis banyak baris yang sudah ada sekaligus (baris berurutan digabung jadi satu penulisan). */
function ubahBanyak_(nama, objs, ss) {
  if (!objs.length) return;
  var sh = sheet_(nama, ss);
  pastikanBaris_(sh, nama, objs);
  var urut = objs.slice().sort(function (a, b) { return a._row - b._row; });
  for (var i = 0; i < urut.length;) {
    var j = i;
    while (j + 1 < urut.length && urut[j + 1]._row === urut[j]._row + 1) j++;
    tulisBaris_(sh, urut[i]._row, nama, urut.slice(i, j + 1));
    i = j + 1;
  }
}

/** Tambahkan (arah 1) atau kurangi (arah -1) angka rekap bulanan, tanpa menghitung ulang seluruh bulan. */
function tambahRekap_(bulan, unit, delta, arah) {
  var lama = bacaRekap_(bulan, unit);
  Object.keys(delta).forEach(function (k) { lama[k] = (Number(lama[k]) || 0) + arah * (Number(delta[k]) || 0); });
  simpanRekap_(bulan, unit, lama);
}

// ================= Keamanan.gs =================
/**
 * Keamanan: hash, sesi, pembatasan percobaan, verifikasi 2 langkah, dan log berantai.
 *
 * SECRET (kunci rahasia acak) hanya ada di Script Properties, tidak di Sheets maupun GitHub.
 * Jadi salinan database saja tidak cukup untuk menebak password atau memalsukan sesi.
 */

/** Kesalahan yang aman ditampilkan ke pengguna. Kesalahan lain disamarkan oleh Code.gs. */
function tolak_(pesan, kode) {
  var e = new Error(pesan);
  e.aman = true;
  e.kode = kode || '';
  return e;
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function rahasia_() {
  var s = props_().getProperty('SECRET');
  if (!s) throw new Error('SECRET belum ada. Jalankan setup.');
  return s;
}

/** HMAC-SHA256 dengan kunci rahasia. "guna" memisahkan pemakaian supaya hasilnya tidak bisa ditukar. */
function hmac_(guna, teks) {
  return hex_(Utilities.computeHmacSha256Signature(guna + '|' + teks, rahasia_(), Utilities.Charset.UTF_8));
}

/** Bandingkan tanpa membocorkan posisi karakter yang berbeda lewat lama waktunya. */
function sama_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var beda = 0;
  for (var i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

function acakHex_() {
  return hmac_('acak', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
}

/** Kode acak tanpa huruf yang mirip (0/O, 1/I/L). */
function kodeAcak_(n) {
  var abjad = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', h = acakHex_(), s = ''; // 31 karakter
  for (var i = 0; s.length < n; i += 2) {
    if (i >= h.length) { h = acakHex_(); i = 0; }
    var b = parseInt(h.substr(i, 2), 16);
    if (b < 248) s += abjad.charAt(b % 31); // 248 = 8 x 31, supaya merata
  }
  return s;
}

// ---------- Pembatasan percobaan ----------

function bacaGagal_(username) {
  try { return JSON.parse(props_().getProperty('gagal_' + username) || '{"n":0,"s":0}'); } catch (e) { return { n: 0, s: 0 }; }
}

function cekTerkunci_(username) {
  var g = bacaGagal_(username);
  if (g.s > Date.now()) {
    throw tolak_('Terlalu banyak percobaan. Coba lagi ' + Math.ceil((g.s - Date.now()) / 60000) + ' menit lagi.', 'TERKUNCI');
  }
}

/** Kunci tiap kelipatan 5 kali gagal: 15 menit, 1 jam, lalu 6 jam. */
function catatGagal_(user, sebab) {
  var g = bacaGagal_(user.username);
  g.n++;
  if (g.n % 5 === 0) {
    var menit = g.n === 5 ? 15 : g.n === 10 ? 60 : 360;
    g.s = Date.now() + menit * 60000;
    catat_(user, 'AKUN_TERKUNCI', menit + ' menit, setelah ' + g.n + ' kali gagal');
  } else {
    catat_(user, 'GAGAL_MASUK', sebab);
  }
  props_().setProperty('gagal_' + user.username, JSON.stringify(g));
}

function hapusGagal_(username) { props_().deleteProperty('gagal_' + username); }

/** Batas permintaan per sesi, supaya satu perangkat tidak menghabiskan kuota Apps Script. */
function batasLaju_(kunci) {
  var c = CacheService.getScriptCache(), k = 'laju_' + kunci + '_' + Math.floor(Date.now() / 60000);
  var n = Number(c.get(k) || 0) + 1;
  if (n > APP.MAKS_PER_MENIT) throw tolak_('Terlalu banyak permintaan. Tunggu satu menit.', 'LAJU');
  c.put(k, String(n), 90);
}

// ---------- Sesi ----------
// Yang disimpan hanya HMAC token. Isi: u=user, r=role, n=nama, k=username, v=versi, b=dibuat,
// t=terakhir dipakai, p=perangkat, s=konfirmasi password sampai, w=wajib pasang 2 langkah.

function kunciSesi_(token) { return 'sesi_' + hmac_('sesi', token).slice(0, 48); }

function versiUser_(id) { return props_().getProperty('versi_' + id) || '0'; }

function sesiAkun_(userId) {
  var semua = props_().getProperties();
  return Object.keys(semua).filter(function (k) { return k.indexOf('sesi_') === 0; }).map(function (k) {
    var s; try { s = JSON.parse(semua[k]); } catch (e) { s = {}; }
    return { k: k, s: s };
  }).filter(function (x) { return x.s.u === userId; });
}

function sesiHidup_(s) {
  var r = ROLE[s.r], kini = Date.now();
  return !!r && s.v === versiUser_(s.u) && kini - s.t < r.diam * 3600000 && kini - s.b < r.maks * 3600000;
}

function buatSesi_(user, perangkat) {
  var token = acakHex_(), kini = Date.now();
  var lain = sesiAkun_(user.id).filter(function (x) {
    if (sesiHidup_(x.s)) return true;
    props_().deleteProperty(x.k);
    return false;
  }).sort(function (a, b) { return b.s.t - a.s.t; });
  lain.slice(APP.MAKS_SESI_AKUN - 1).forEach(function (x) { props_().deleteProperty(x.k); });
  props_().setProperty(kunciSesi_(token), JSON.stringify({
    u: user.id, r: user.role, a: peranUser_(user), x: user.role === 'admin' ? unitAdmin_(user) : undefined, n: user.nama, k: user.username, v: versiUser_(user.id), b: kini, t: kini, p: perangkat, s: 0,
    w: user.role === 'superadmin' && user.totpAktif !== 'TRUE' ? 1 : 0
  }));
  return token;
}

function simpanSesi_(sesi) {
  var isi = {};
  Object.keys(sesi).forEach(function (k) { if (k !== '_k') isi[k] = sesi[k]; });
  props_().setProperty(sesi._k, JSON.stringify(isi));
}

function cekSesi_(token) {
  var habis = function () { return tolak_('Sesi berakhir. Silakan masuk lagi.', 'SESI'); };
  if (!/^[0-9a-f]{64}$/.test(String(token || ''))) throw habis();
  var k = kunciSesi_(token), isi = props_().getProperty(k), s;
  if (!isi) throw habis();
  try { s = JSON.parse(isi); } catch (e) { throw habis(); }
  if (!sesiHidup_(s)) { props_().deleteProperty(k); throw habis(); }
  s._k = k;
  if (Date.now() - s.t > 600000) { s.t = Date.now(); simpanSesi_(s); }
  return s;
}

/** Naikkan versi akun: semua sesinya langsung mati, kecuali sesi yang disebut. */
function matikanSesi_(userId, kecuali) {
  var v = String(Number(versiUser_(userId)) + 1);
  props_().setProperty('versi_' + userId, v);
  sesiAkun_(userId).forEach(function (x) { if (!kecuali || x.k !== kecuali._k) props_().deleteProperty(x.k); });
  if (kecuali) { kecuali.v = v; simpanSesi_(kecuali); }
}

/** Bersihkan sesi kedaluwarsa (dipanggil oleh backup mingguan). */
function bersihkanSesi_() {
  var semua = props_().getProperties();
  Object.keys(semua).forEach(function (k) {
    if (k.indexOf('sesi_') !== 0) return;
    var s; try { s = JSON.parse(semua[k]); } catch (e) { s = null; }
    if (!s || !sesiHidup_(s)) props_().deleteProperty(k);
  });
}

// ---------- Verifikasi 2 langkah (TOTP, RFC 6238) ----------

var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function keBase32_(bytes) {
  var bit = 0, nilai = 0, s = '';
  bytes.forEach(function (b) {
    nilai = (nilai << 8) | (b & 255); bit += 8;
    while (bit >= 5) { s += B32.charAt((nilai >>> (bit - 5)) & 31); bit -= 5; nilai &= (1 << bit) - 1; }
  });
  return s;
}

function hexKeBytes_(h) {
  var a = [];
  for (var i = 0; i < h.length; i += 2) { var b = parseInt(h.substr(i, 2), 16); a.push(b > 127 ? b - 256 : b); }
  return a;
}

/** Rahasia TOTP disamarkan dengan aliran HMAC, jadi tidak terbaca di Sheets. */
function samarkan_(hex, userId, nonce) {
  var arus = hmac_('totp', userId + '|' + nonce), s = '';
  for (var i = 0; i < hex.length; i++) s += (parseInt(hex[i], 16) ^ parseInt(arus[i], 16)).toString(16);
  return s;
}

function rahasiaTotp_(user) {
  var p = String(user.totp).split(':');
  return p.length === 2 ? samarkan_(p[1], user.id, p[0]) : '';
}

function kodeTotp_(hex, langkah) {
  var pesan = [0, 0, 0, 0, 0, 0, 0, 0];
  for (var i = 7, n = langkah; i >= 0; i--) { var b = n % 256; pesan[i] = b > 127 ? b - 256 : b; n = Math.floor(n / 256); }
  var h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, pesan, hexKeBytes_(hex)).map(function (x) { return x & 255; });
  var o = h[19] & 15;
  var angka = ((h[o] & 127) * 16777216 + h[o + 1] * 65536 + h[o + 2] * 256 + h[o + 3]) % 1000000;
  return ('00000' + angka).slice(-6);
}

/** Mengembalikan langkah waktu yang cocok, atau 0. Kode yang sudah dipakai ditolak. */
function cekTotp_(user, kode) {
  kode = String(kode || '').replace(/\s/g, '');
  var hex = rahasiaTotp_(user);
  if (!hex || !/^\d{6}$/.test(kode)) return 0;
  var kini = Math.floor(Date.now() / 30000), cocok = 0;
  [-1, 0, 1].forEach(function (d) {
    if (sama_(kodeTotp_(hex, kini + d), kode) && kini + d > Number(user.totpLangkah || 0)) cocok = kini + d;
  });
  return cocok;
}

// ---------- Log berantai ----------
// Hash setiap baris mencakup hash baris sebelumnya: baris yang diubah, dihapus,
// atau disisipkan langsung di Sheets akan ketahuan saat Cek Keamanan.

function hashLog_(r) {
  return hmac_('log', JSON.stringify([r.id, r.waktu, r.userId, r.username, r.aksi, r.rincian, r.sebelum]));
}

/** Harus dipanggil saat kunci tulis sedang dipegang. */
function catat_(user, aksi, rincian) {
  var r = {
    id: 'L' + Date.now().toString(36) + acakHex_().slice(0, 8), waktu: sekarangIso_(),
    userId: user.id || user.u || '', username: user.username || user.k || '', aksi: aksi,
    rincian: String(rincian || '').slice(0, 300), sebelum: _dbUji ? _ujiLogAkhir : props_().getProperty('LOG_AKHIR') || ''
  };
  r.hash = hashLog_(r);
  tambahBaris_('Log', [r]);
  if (_dbUji) _ujiLogAkhir = r.hash; else props_().setProperty('LOG_AKHIR', r.hash); // uji beban tidak menyentuh rantai log asli
}

/** Periksa rantai log di database utama. Kembalikan pesan masalah, atau '' bila utuh. */
function periksaLog_() {
  var rows = bacaTabel_('Log'), akhir = props_().getProperty('LOG_AKHIR') || '';
  var awal = props_().getProperty('LOG_ARSIP') || '';
  for (var i = 0; i < rows.length; i++) {
    if (!sama_(rows[i].hash, hashLog_(rows[i]))) return 'Isi baris ' + rows[i]._row + ' pernah diubah.';
    if (rows[i].sebelum !== (i ? rows[i - 1].hash : awal)) return 'Ada baris hilang sebelum baris ' + rows[i]._row + '.';
  }
  if ((rows.length ? rows[rows.length - 1].hash : awal) !== akhir) return 'Baris terakhir hilang.';
  return '';
}

// ================= Auth.gs =================
/**
 * Masuk, aktivasi, password, dan verifikasi 2 langkah milik sendiri.
 *
 * Password asli tidak pernah dikirim. Browser mengubahnya dulu dengan PBKDF2 (300.000 putaran)
 * menjadi "kunci" 64 karakter hex, lalu server menyimpan HMAC-nya dengan salt per akun + SECRET.
 */

function cekKunci_(k) {
  if (typeof k !== 'string' || !/^[0-9a-f]{64}$/.test(k)) throw tolak_('Password tidak terbaca. Muat ulang aplikasi.');
  return k;
}

function rapikanUsername_(u) { return String(u || '').trim().toLowerCase(); }
function usernameSah_(u) { return /^[a-z][a-z0-9._]{3,23}$/.test(u); }

function hashKunci_(user, kunci) { return hmac_('password', user.id + '|' + user.salt + '|' + kunci); }

function cariUser_(pred) { return bacaTabel_('Users').filter(pred)[0] || null; }

function userSesi_(sesi) {
  var u = cariUser_(function (x) { return x.id === sesi.u; });
  if (!u || u.aktif !== 'TRUE') throw tolak_('Akun tidak aktif.', 'SESI');
  return u;
}

function profil_(sesi) {
  var peran = peranSesi_(sesi);
  return { id: sesi.u, nama: sesi.n, username: sesi.k, role: sesi.r, peran: peran, roleNama: peran.map(function (p) { return ROLE[p].nama; }).join(' + '),
    unit: unitSesi_(sesi), unitLaporan: unitLaporan_(sesi), wajib2fa: !!sesi.w, lokasi: lokasiSesi_(sesi), laci: lokasiLaciSesi_(sesi), batas: semuaBatas_(), susulan: infoSusulan_() };
}

function labelPerangkat_(p) { return String(p || 'Tidak dikenal').replace(/[^A-Za-z0-9 .,\/()-]/g, '').slice(0, 40); }

/** Dijalankan sebelum mengambil kunci tulis, supaya percobaan massal ditolak dengan murah. */
function saringMasuk_(d) {
  if (!usernameSah_(rapikanUsername_(d.username))) throw tolak_('Username atau password salah.');
  cekTerkunci_(rapikanUsername_(d.username));
}

function aksiMasuk_(d) {
  var username = rapikanUsername_(d.username), kunci = cekKunci_(d.kunci);
  cekTerkunci_(username);
  var salah = tolak_('Username atau password salah.');
  var u = cariUser_(function (x) { return x.username === username; });
  // Tetap menghitung hash walau akun tidak ada, supaya waktunya tidak membocorkan username
  var cocok = sama_(hashKunci_(u || { id: '-', salt: '-' }, kunci), u && u.hash ? u.hash : 'x');
  if (!u) throw salah;
  if (!cocok || u.aktif !== 'TRUE') { catatGagal_(u, 'password salah atau akun nonaktif'); throw salah; }
  if (u.totpAktif === 'TRUE') {
    if (!d.kode) return { perlu2fa: true };
    var langkah = cekTotp_(u, d.kode);
    if (!langkah) { catatGagal_(u, 'kode 2 langkah salah'); throw tolak_('Kode verifikasi salah atau sudah dipakai.', 'KODE'); }
    u.totpLangkah = String(langkah);
  }
  hapusGagal_(username);
  u.loginAkhir = sekarangIso_();
  ubahBaris_('Users', u);
  var token = buatSesi_(u, labelPerangkat_(d.perangkat));
  catat_(u, 'MASUK', labelPerangkat_(d.perangkat));
  return { token: token, user: profil_(cekSesi_(token)) };
}

function aksiKeluar_(d, sesi) {
  props_().deleteProperty(sesi._k);
  catat_(sesi, 'KELUAR', '');
  return {};
}

function aksiProfil_(d, sesi) { return { user: profil_(sesi), versi: APP.VERSI }; }

// ---------- Aktivasi ----------
// Akun baru dan reset password memakai kode sekali pakai. Pemilik akun membuat passwordnya sendiri,
// jadi superadmin pun tidak tahu password staff.

function buatAktivasi_(u) {
  var kode = kodeAcak_(12);
  u.salt = acakHex_().slice(0, 32);
  u.hash = '';
  u.aktivasiHash = hmac_('aktivasi', u.id + '|' + kode);
  u.aktivasiSampai = String(Date.now() + APP.AKTIVASI_JAM * 3600000);
  return kode.replace(/(.{4})(?=.)/g, '$1-');
}

/**
 * Password tidak pernah sampai ke server, jadi kekuatannya diperiksa aplikasi. Staff dan admin cukup 6 karakter; untuk superadmin aplikasi
 * mengirim kuat: false kalau passwordnya tidak memenuhi aturan ketat (10 karakter, huruf + angka/simbol), dan server menolaknya.
 */
function cekSandiSuperadmin_(u, d) {
  if (u.role === 'superadmin' && d.kuat === false) throw tolak_('Password superadmin minimal 10 karakter, gabungan huruf dan angka atau simbol, tidak memuat username, dan tidak mudah ditebak.');
}

function aksiAktivasi_(d) {
  var username = rapikanUsername_(d.username), kunci = cekKunci_(d.kunci);
  cekTerkunci_(username);
  var kode = String(d.kode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  var salah = tolak_('Username atau kode aktivasi salah, atau kodenya sudah kedaluwarsa.');
  var u = cariUser_(function (x) { return x.username === username; });
  var cocok = sama_(hmac_('aktivasi', (u ? u.id : '-') + '|' + kode), u && u.aktivasiHash ? u.aktivasiHash : 'x');
  if (!u) throw salah;
  if (!cocok || u.aktif !== 'TRUE' || Number(u.aktivasiSampai) < Date.now()) { catatGagal_(u, 'kode aktivasi salah'); throw salah; }
  cekSandiSuperadmin_(u, d);
  u.hash = hashKunci_(u, kunci);
  u.aktivasiHash = ''; u.aktivasiSampai = '';
  ubahBaris_('Users', u);
  hapusGagal_(username);
  matikanSesi_(u.id);
  catat_(u, 'AKTIVASI', 'Password dibuat');
  return {};
}

// ---------- Konfirmasi password untuk tindakan penting ----------

function pastikanPassword_(sesi, kunci) {
  cekTerkunci_(sesi.k);
  var u = userSesi_(sesi);
  if (!sama_(hashKunci_(u, cekKunci_(kunci)), u.hash)) { catatGagal_(u, 'konfirmasi password salah'); throw tolak_('Password salah.'); }
  hapusGagal_(sesi.k);
  return u;
}

function aksiKonfirmasi_(d, sesi) {
  pastikanPassword_(sesi, d.kunci);
  sesi.s = Date.now() + APP.KONFIRMASI_MENIT * 60000;
  simpanSesi_(sesi);
  return {};
}

function aksiGantiPassword_(d, sesi) {
  var u = pastikanPassword_(sesi, d.kunci);
  if (cekKunci_(d.kunciBaru) === d.kunci) throw tolak_('Password baru harus berbeda dari yang lama.');
  cekSandiSuperadmin_(u, d);
  u.salt = acakHex_().slice(0, 32);
  u.hash = hashKunci_(u, d.kunciBaru);
  ubahBaris_('Users', u);
  matikanSesi_(u.id, sesi);
  catat_(u, 'GANTI_PASSWORD', 'Perangkat lain dikeluarkan');
  return {};
}

// ---------- Verifikasi 2 langkah ----------

function aksiAkunSaya_(d, sesi) {
  var u = userSesi_(sesi);
  return {
    user: profil_(sesi), totpAktif: u.totpAktif === 'TRUE',
    sesi: sesiAkun_(sesi.u).filter(function (x) { return sesiHidup_(x.s); }).map(function (x) {
      return { id: idPerangkat_(x.k), perangkat: x.s.p, masuk: x.s.b, terakhir: x.s.t, ini: x.k === sesi._k };
    }).sort(function (a, b) { return b.terakhir - a.terakhir; })
  };
}

function aksiMulai2fa_(d, sesi) {
  var u = userSesi_(sesi);
  if (u.totpAktif === 'TRUE') throw tolak_('Verifikasi 2 langkah sudah aktif.');
  var hex = acakHex_().slice(0, 40), nonce = acakHex_().slice(0, 16);
  u.totp = nonce + ':' + samarkan_(hex, u.id, nonce);
  u.totpAktif = 'FALSE'; u.totpLangkah = '';
  ubahBaris_('Users', u);
  return { rahasia: keBase32_(hexKeBytes_(hex)) };
}

function aksiAktifkan2fa_(d, sesi) {
  var u = userSesi_(sesi);
  if (u.totpAktif === 'TRUE') throw tolak_('Verifikasi 2 langkah sudah aktif.');
  cekTerkunci_(u.username);
  var langkah = cekTotp_(u, d.kode);
  if (!langkah) { catatGagal_(u, 'kode 2 langkah salah'); throw tolak_('Kode salah. Pastikan jam HP disetel otomatis, lalu coba kode berikutnya.'); }
  u.totpAktif = 'TRUE'; u.totpLangkah = String(langkah);
  ubahBaris_('Users', u);
  sesi.w = 0;
  matikanSesi_(u.id, sesi);
  catat_(u, 'AKTIFKAN_2_LANGKAH', '');
  return { user: profil_(sesi) };
}

function aksiMatikan2fa_(d, sesi) {
  if (sesi.r === 'superadmin') throw tolak_('Superadmin wajib memakai verifikasi 2 langkah.');
  var u = userSesi_(sesi);
  u.totp = ''; u.totpAktif = 'FALSE'; u.totpLangkah = '';
  ubahBaris_('Users', u);
  catat_(u, 'MATIKAN_2_LANGKAH', '');
  return {};
}

/** Ganti nama tampilan sendiri. Username tidak berubah, jadi log tetap jelas. */
function aksiUbahNamaSaya_(d, sesi) {
  var u = userSesi_(sesi), nama = cekNama_(d.nama);
  if (nama === u.nama) return { user: profil_(sesi) };
  var lama = u.nama;
  u.nama = nama;
  ubahBaris_('Users', u);
  sesiAkun_(u.id).forEach(function (x) { x.s.n = nama; props_().setProperty(x.k, JSON.stringify(x.s)); });
  sesi.n = nama;
  catat_(sesi, 'GANTI_NAMA', lama + ' > ' + nama);
  return { user: profil_(sesi) };
}

/** Penanda perangkat untuk tombol Keluarkan (bukan kunci sesinya, jadi tidak bisa dipakai untuk masuk). */
function idPerangkat_(k) { return hmac_('perangkat', k).slice(0, 24); }

/** Keluarkan satu perangkat lain milik akun sendiri (seperti "keluar dari perangkat" di WhatsApp). Perangkat itu harus masuk lagi. */
function aksiKeluarkanPerangkat_(d, sesi) {
  var id = String(d.id || ''), x = sesiAkun_(sesi.u).filter(function (y) { return idPerangkat_(y.k) === id; })[0];
  if (!x) throw tolak_('Perangkat itu sudah keluar.');
  if (x.k === sesi._k) throw tolak_('Ini perangkat yang sedang Anda pakai. Untuk keluar, pakai tombol Keluar di menu.');
  props_().deleteProperty(x.k);
  catat_(sesi, 'KELUARKAN_PERANGKAT', String(x.s.p || 'perangkat') + ', terakhir dipakai ' + waktuTeks_(x.s.t));
  return {};
}

function aksiKeluarkanLain_(d, sesi) {
  matikanSesi_(sesi.u, sesi);
  catat_(sesi, 'KELUARKAN_PERANGKAT_LAIN', '');
  return {};
}

// ================= Akun.gs =================
/** Kelola akun (khusus superadmin). Akun tidak pernah dihapus, hanya dinonaktifkan, supaya riwayatnya utuh. */

function akunPublik_(u) {
  return {
    id: u.id, username: u.username, nama: u.nama, role: u.role, roleNama: (ROLE[u.role] || {}).nama || u.role,
    aktif: u.aktif === 'TRUE', totpAktif: u.totpAktif === 'TRUE', loginAkhir: u.loginAkhir, lokasi: u.lokasi || '',
    akses: peranUser_(u).slice(1), peranNama: peranUser_(u).map(function (p) { return (ROLE[p] || {}).nama || p; }).join(' + '),
    unit: u.role === 'admin' ? unitAdmin_(u) : [],
    status: u.hash ? 'siap' : Number(u.aktivasiSampai) > Date.now() ? 'menunggu' : 'kedaluwarsa',
    terkunci: bacaGagal_(u.username).s > Date.now()
  };
}

function cekNama_(n) {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 40 || /[<>"`\\=]/.test(n)) throw tolak_('Nama harus 2 sampai 40 karakter, tanpa simbol khusus.');
  return n;
}

/**
 * Staff Homestay wajib memegang satu lokasi. Admin yang memegang homestay boleh dibatasi ke satu lokasi (kosong = kedua lokasi).
 * Role lain tidak memakai kolom ini. unit = usaha admin seperti disimpan ('' = ketiganya).
 */
function cekLokasiAkun_(role, lokasi, akses, unit) {
  if (role === 'admin') {
    var pegangHs = !unit || String(unit).split(',').indexOf('homestay') !== -1;
    return pegangHs && lokasi ? cekPilihan_(lokasi, ['toko', 'gym'], 'Lokasi homestay') : '';
  }
  return role === 'staffhomestay' || (akses || []).indexOf('staffhomestay') !== -1 ? cekPilihan_(lokasi, ['toko', 'gym'], 'Lokasi homestay') : '';
}
/** Akses tambahan: hanya peran staff, selain peran utama, dan hanya untuk akun yang peran utamanya staff. */
function cekAkses_(role, akses) {
  if (akses === undefined || akses === null || akses === '') return [];
  if (!Array.isArray(akses) || akses.length > PERAN_STAFF.length) throw tolak_('Akses tambahan tidak valid.');
  var hasil = [];
  akses.forEach(function (p) {
    p = String(p);
    if (PERAN_STAFF.indexOf(p) === -1) throw tolak_('Akses tambahan hanya boleh peran staff.');
    if (p !== role && hasil.indexOf(p) === -1) hasil.push(p);
  });
  if (hasil.length && PERAN_STAFF.indexOf(role) === -1) throw tolak_('Admin dan superadmin sudah bisa membuka semua menu, jadi tidak perlu akses tambahan.');
  return hasil;
}

/** Usaha yang dipegang admin: sebagian atau semua dari toko, gym, homestay. Disimpan kosong kalau ketiganya. */
function cekUnitAdmin_(role, unit) {
  if (role !== 'admin' || unit === undefined || unit === null) return '';
  if (!Array.isArray(unit) || unit.length > UNIT_SEMUA.length) throw tolak_('Usaha yang dipegang admin tidak valid.');
  var x = UNIT_SEMUA.filter(function (u) { return unit.indexOf(u) !== -1; });
  if (unit.some(function (u) { return UNIT_SEMUA.indexOf(u) === -1; })) throw tolak_('Usaha yang dipegang admin tidak valid.');
  if (!x.length) throw tolak_('Pilih minimal satu usaha untuk admin ini.');
  return x.length === UNIT_SEMUA.length ? '' : x.join(',');
}

function cekRole_(r) {
  if (!Object.prototype.hasOwnProperty.call(ROLE, String(r))) throw tolak_('Role tidak dikenal.');
  return String(r);
}

function akunLain_(id, sesi) {
  if (id === sesi.u) throw tolak_('Akun sendiri diubah lewat menu Akun Saya.');
  var u = cariUser_(function (x) { return x.id === id; });
  if (!u) throw tolak_('Akun tidak ditemukan.');
  return u;
}

function aksiDaftarAkun_() { return { akun: bacaTabel_('Users').map(akunPublik_) }; }

function aksiBuatAkun_(d, sesi) {
  var username = rapikanUsername_(d.username), nama = cekNama_(d.nama), role = cekRole_(d.role);
  if (!usernameSah_(username)) throw tolak_('Username 4 sampai 24 karakter: huruf kecil, angka, titik, atau garis bawah, dan diawali huruf.');
  if (cariUser_(function (x) { return x.username === username; })) throw tolak_('Username sudah dipakai.');
  var akses = cekAkses_(role, d.akses), unitBaru = cekUnitAdmin_(role, d.unit);
  var u = { id: 'U' + acakHex_().slice(0, 12), username: username, nama: nama, role: role, aktif: 'TRUE', totpAktif: 'FALSE', dibuat: sekarangIso_(),
    lokasi: cekLokasiAkun_(role, d.lokasi, akses, unitBaru), akses: akses.join(','), unit: unitBaru };
  var kode = buatAktivasi_(u);
  tambahBaris_('Users', [u]);
  catat_(sesi, 'BUAT_AKUN', username + ' sebagai ' + role + (akses.length ? ' + ' + akses.join(' + ') : '') + (u.lokasi ? ' lokasi ' + u.lokasi : '') +
    (role === 'admin' ? ' (' + (u.unit ? u.unit.replace(/,/g, ' + ') : 'semua usaha') + (u.lokasi ? ', homestay lokasi ' + u.lokasi + ' saja' : '') + ')' : ''));
  return { username: username, kode: kode, jam: APP.AKTIVASI_JAM };
}

function aksiUbahAkun_(d, sesi) {
  var u = akunLain_(d.id, sesi), nama = cekNama_(d.nama), role = cekRole_(d.role), aktif = d.aktif === true ? 'TRUE' : 'FALSE';
  var akses = cekAkses_(role, d.akses), beda = [];
  // Unit admin tidak dikirim (layar lama): tetap seperti sebelumnya
  var unit = role === 'admin' ? (d.unit === undefined ? (u.role === 'admin' ? (u.unit || '') : '') : cekUnitAdmin_(role, d.unit)) : '';
  var lokasi = cekLokasiAkun_(role, d.lokasi, akses, unit);
  if ((u.unit || '') !== unit) beda.push('usaha admin ' + (u.unit || 'semua') + ' > ' + (unit || 'semua'));
  if ((u.lokasi || '') !== lokasi) beda.push('lokasi ' + (u.lokasi || '-') + ' > ' + (lokasi || '-'));
  if ((u.akses || '') !== akses.join(',')) beda.push('akses tambahan ' + (u.akses || '-') + ' > ' + (akses.join(',') || '-'));
  if (u.nama !== nama) beda.push('nama ' + u.nama + ' > ' + nama);
  if (u.role !== role) beda.push('role ' + u.role + ' > ' + role);
  if (u.aktif !== aktif) beda.push(aktif === 'TRUE' ? 'diaktifkan' : 'dinonaktifkan');
  if (!beda.length) return {};
  u.nama = nama; u.role = role; u.aktif = aktif; u.lokasi = lokasi; u.akses = akses.join(','); u.unit = unit;
  ubahBaris_('Users', u);
  matikanSesi_(u.id);
  catat_(sesi, 'UBAH_AKUN', u.username + ': ' + beda.join(', '));
  return {};
}

function aksiResetAkun_(d, sesi) {
  var u = akunLain_(d.id, sesi), kode = buatAktivasi_(u);
  u.totp = ''; u.totpAktif = 'FALSE'; u.totpLangkah = '';
  ubahBaris_('Users', u);
  matikanSesi_(u.id);
  hapusGagal_(u.username);
  catat_(sesi, 'RESET_AKUN', u.username);
  return { username: u.username, kode: kode, jam: APP.AKTIVASI_JAM };
}

// ================= Arsip.gs =================
/**
 * Arsip bulanan dan backup.
 * Tanggal 5: semua bulan yang sudah lewat dipindah ke satu file Arsip_YYYY-MM.
 * Aman diulang: baris yang sudah tersalin tidak disalin dua kali, dan data utama
 * baru dihapus setelah isi arsip terbukti sama persis.
 */

function folderUtama_() {
  var id = props_().getProperty('FOLDER_ID');
  if (!id) throw new Error('Folder belum dibuat. Jalankan setup.');
  return DriveApp.getFolderById(id);
}

function subfolder_(induk, nama) {
  var it = induk.getFoldersByName(nama);
  while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) return f; }
  return induk.createFolder(nama);
}

function denganKunci_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(120000);
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

var SISTEM = { id: 'SISTEM', username: 'sistem' };

function isiBaris_(nama, r) { return JSON.stringify(SKEMA[nama].map(function (k) { return r[k]; })); }

/**
 * Sidik arsip dihitung dari kolom yang ADA DI FILE ARSIP ITU (judul baris 1), dengan urutannya sendiri. Jadi kolom baru di versi
 * aplikasi berikutnya tidak membuat arsip lama dianggap berubah; angka yang diubah orang tetap ketahuan.
 * Hasilnya sama dengan cara lama (semua kolom SKEMA saat arsip dibuat), karena saat itu judul file = SKEMA.
 */
function isiSheetArsip_(sh) {
  var isi = bacaSheet_(sh), pakai = [];
  isi.kepala.forEach(function (k, j) { if (k) pakai.push(j); });
  return isi.baris.filter(function (r) { return pakai.some(function (j) { return (r[j] || '') !== ''; }); })
    .map(function (r) { return JSON.stringify(pakai.map(function (j) { return r[j] === undefined ? '' : r[j]; })); });
}
function sidikArsip_(ss) {
  // Foto baru ikut diarsip sejak v2.12: arsip lama tanpa sheet Foto tetap punya sidik yang sama
  return hmac_('arsip', Object.keys(TABEL_BULANAN).filter(function (t) { return t !== 'Foto' || ss.getSheetByName(t); }).map(function (t) {
    var sh = ss.getSheetByName(t);
    return sh ? t + (sh.getLastRow() < 2 ? '' : isiSheetArsip_(sh).join('\n')) : t;
  }).join('\n\n'));
}

function ikutArsip_(t, r) { return !TABEL_BULANAN[t].syarat || TABEL_BULANAN[t].syarat(r); }

function bulanSiapArsip_() {
  var ini = bulanIni_(), set = {};
  Object.keys(TABEL_BULANAN).forEach(function (t) {
    bacaTabel_(t).forEach(function (r) {
      var b = String(r[TABEL_BULANAN[t].kolom]).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(b) && b < ini && ikutArsip_(t, r)) set[b] = true;
    });
  });
  return Object.keys(set).sort();
}

function arsipkanBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss;
  if (idx) {
    ss = bukaSS_(idx.fileId);
  } else {
    ss = SpreadsheetApp.create('Arsip_' + bulan);
    DriveApp.getFileById(ss.getId()).moveTo(subfolder_(subfolder_(folderUtama_(), 'Arsip'), bulan.slice(0, 4)));
    _ssCache[ss.getId()] = ss;
    tambahBaris_('Arsip_Index', [{ bulan: bulan, fileId: ss.getId(), jumlah: '0', dibuat: sekarangIso_() }]);
    idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0];
  }

  var hapus = {};
  Object.keys(TABEL_BULANAN).forEach(function (t) {
    siapkanSheet_(ss, t);
    var pindah = bacaTabel_(t).filter(function (r) { return String(r[TABEL_BULANAN[t].kolom]).slice(0, 7) === bulan && ikutArsip_(t, r); });
    var ada = {};
    bacaTabel_(t, ss).forEach(function (r) { ada[r.id] = true; });
    tambahBaris_(t, pindah.filter(function (r) { return !ada[r.id]; }), ss);
    hapus[t] = pindah;
  });
  ss.getSheets().forEach(function (sh) {
    if (!TABEL_BULANAN[sh.getName()] && sh.getLastRow() === 0) ss.deleteSheet(sh);
  });
  SpreadsheetApp.flush();

  // Bandingkan isi, bukan hanya jumlah baris
  var total = 0;
  Object.keys(hapus).forEach(function (t) {
    var salinan = {};
    bacaTabel_(t, ss).forEach(function (r) { salinan[r.id] = isiBaris_(t, r); total++; });
    hapus[t].forEach(function (r) {
      if (salinan[r.id] !== isiBaris_(t, r)) throw new Error('Arsip ' + bulan + ' tidak sama dengan data utama. Data utama tidak dihapus.');
    });
  });

  idx.jumlah = String(total);
  SETELAH_ARSIP.forEach(function (fn) { fn(bulan, ss); });
  idx.sidik = sidikArsip_(ss);
  ubahBaris_('Arsip_Index', idx);
  if (hapus.Log && hapus.Log.length) props_().setProperty('LOG_ARSIP', hapus.Log[hapus.Log.length - 1].hash);
  Object.keys(hapus).forEach(function (t) { hapusBaris_(t, hapus[t]); });
  return { bulan: bulan, jumlah: total };
}

function arsipkanSemua_(user) {
  return bulanSiapArsip_().map(function (b) {
    var h = arsipkanBulan_(b);
    catat_(user, 'ARSIP', b + ': ' + h.jumlah + ' baris');
    return h;
  });
}

/** Pemicu tanggal 5. */
function arsipOtomatis() {
  return jalankanPemicu_('arsipOtomatis', function () {
    return denganKunci_(function () {
      var h = arsipkanSemua_(SISTEM);
      // Arsip sudah selesai; kalau penghapusan data lama gagal, cukup dilaporkan (dicoba lagi bulan depan)
      try { hapusDataLama_(SISTEM); } catch (e) {
        kirimEmailTeknis_('Hapus data lama gagal', ['Arsip bulanan sudah selesai, tapi penghapusan member gym dan pelanggan bon yang tidak aktif 1.000 hari gagal: ' + (e.message || e) + '.', 'Tidak ada data yang hilang. Akan dicoba lagi saat arsip bulan depan.'], 'hapus_lama');
      }
      return h;
    });
  });
}

/** Pemicu mingguan. */
function backupMingguan() {
  return jalankanPemicu_('backupMingguan', function () {
    var h = denganKunci_(function () { bersihkanSesi_(); return buatBackup_(SISTEM); });
    try { pengingatUnduhBackup_(); } catch (e) { console.error(e); }
    return h;
  });
}

function buatBackup_(user) {
  var folder = subfolder_(folderUtama_(), 'Backup');
  SpreadsheetApp.flush();
  var nama = 'Backup_' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd_HHmm');
  DriveApp.getFileById(props_().getProperty('DB_ID')).makeCopy(nama, folder);
  var semua = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/^Backup_\d{4}-/.test(f.getName())) semua.push(f); }
  semua.sort(function (a, b) { return b.getName() < a.getName() ? -1 : 1; }); // terbaru dulu
  // Disimpan: 8 terbaru, ditambah backup PERTAMA tiap bulan selama 24 bulan terakhir (untuk kerusakan yang baru ketahuan lama kemudian)
  var simpan = {}, bulanan = {}, batasBulan = geserBulan_(bulanIni_(), -(APP.SIMPAN_BULANAN - 1));
  semua.slice(0, APP.SIMPAN_BACKUP).forEach(function (f) { simpan[f.getName()] = true; });
  semua.slice().reverse().forEach(function (f) { var b = f.getName().slice(7, 14); if (b >= batasBulan && !bulanan[b]) { bulanan[b] = true; simpan[f.getName()] = true; } });
  semua.forEach(function (f) { if (!simpan[f.getName()]) f.setTrashed(true); });
  catat_(user, 'BACKUP', nama);
  return { nama: nama };
}

// ---------- Kosongkan data latihan ----------
// Dipakai sekali sebelum aplikasi dipakai sungguhan. Akun, pengaturan (harga, kamar, paket, layanan), foto, dan log tetap.
var TABEL_LATIHAN = ['Toko_Transaksi', 'Toko_Tutup', 'Toko_Pelanggan', 'Toko_Supplier', 'Toko_Opname', 'Gym_Kunjungan', 'Gym_Member', 'Gym_Mitra',
  'Gym_Penjualan', 'Gym_Opname', 'Gym_Tutup', 'Hs_Reservasi', 'Hs_Tambahan', 'Hs_Rental', 'Hs_Bayar', 'Kas', 'Biaya', 'Rekap_Bulanan', 'Notif'];

// Reboot (semua): semua kecuali akun. Pengaturan usaha (harga, kamar, motor, paket, minuman, galon, mitra, bank, kop, jam closing,
// kategori biaya), daftar foto, dan daftar arsip ikut dipindah; yang tetap: akun, log keamanan, dan pengaturan sistem (email teknis, batas angka).
// Reboot hanya dijalankan pemilik dari editor Apps Script (fungsi rebootAplikasi), tidak dari aplikasi.
var ATUR_SISTEM = /^(sistem|migrasi)\./;
function aksiKosongkanLatihan_(d, sesi) {
  if (String(d.konfirmasi || '').trim() !== 'KOSONGKAN') throw tolak_('Ketik KOSONGKAN (huruf besar) untuk melanjutkan.');
  if (bacaTabel_('Arsip_Index').length) {
    throw tolak_('Arsip bulanan sudah pernah berjalan, artinya aplikasi sudah dipakai sungguhan. Data tidak dikosongkan.');
  }
  return kosongkan_(false, sesi);
}

/**
 * REBOOT, dijalankan pemilik dari editor Apps Script: pilih fungsi rebootAplikasi lalu Run.
 * Run pertama hanya menampilkan apa yang akan dikosongkan (tidak menghapus apa pun). Run kedua dalam 10 menit menjalankan reboot.
 * Yang tetap: daftar akun (password, peran, perangkat), Log, email teknis, batas angka. Semua yang dipindah tersalin ke file LATIHAN di Drive
 * (TRI PUTRI/Arsip/Latihan), dan database dibackup dulu.
 */
function rebootAplikasi() {
  var siap = Number(props_().getProperty('REBOOT_SIAP') || 0);
  if (!siap || Date.now() - siap > 10 * 60000) {
    props_().setProperty('REBOOT_SIAP', String(Date.now()));
    var n = {};
    TABEL_LATIHAN.concat(['Foto', 'Arsip_Index']).forEach(function (t) { var j = bacaTabel_(t).length; if (j) n[t] = j; });
    var pesan = 'REBOOT BELUM DIJALANKAN. Ini pemeriksaan dulu.\n' +
      'Yang akan dipindah ke file LATIHAN di Drive: semua catatan toko, gym, homestay, member, bon, biaya, rekap, lonceng, daftar arsip, daftar foto, ' +
      'dan semua pengaturan usaha (harga, stok, paket gym, mitra, kamar, motor, layanan, kop, bank, jam closing, kategori biaya).\n' +
      'Jumlah baris sekarang: ' + (Object.keys(n).map(function (t) { return t + ' ' + n[t]; }).join(', ') || 'tidak ada data') + '.\n' +
      'Yang tetap: daftar akun (password, peran, perangkat), Log, email teknis, batas angka.\n' +
      'Kalau yakin, jalankan rebootAplikasi SEKALI LAGI dalam 10 menit.';
    console.log(pesan);
    return pesan;
  }
  props_().deleteProperty('REBOOT_SIAP');
  var hasil = denganKunci_(function () { return kosongkan_(true, { u: 'SISTEM', k: 'apps-script', n: 'Pemilik (Apps Script)' }); });
  var selesai = 'REBOOT SELESAI. ' + hasil.total + ' baris dipindah ke file ' + hasil.file + ' (TRI PUTRI/Arsip/Latihan). ' +
    'Akun tetap; semua orang masuk dengan password lama. Isi ulang Pengaturan Toko, Gym, dan Homestay dari aplikasi.';
  console.log(selesai);
  return selesai;
}

function kosongkan_(semua, sesi) {
  buatBackup_(sesi); // jaga-jaga: salinan lengkap sebelum dikosongkan
  var nama = 'LATIHAN Tri Putri ' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HHmm');
  var ss = SpreadsheetApp.create(nama);
  DriveApp.getFileById(ss.getId()).moveTo(subfolder_(subfolder_(folderUtama_(), 'Arsip'), 'Latihan'));
  _ssCache[ss.getId()] = ss;
  var data = {}, jumlah = {}, tabel = TABEL_LATIHAN.concat(semua ? ['Foto', 'Arsip_Index', 'Pengaturan'] : []);
  tabel.forEach(function (t) {
    data[t] = bacaTabel_(t);
    if (t === 'Pengaturan') data[t] = data[t].filter(function (x) { return !ATUR_SISTEM.test(x.kunci); });
    siapkanSheet_(ss, t);
    tambahBaris_(t, data[t], ss);
  });
  ss.getSheets().forEach(function (sh) { if (tabel.indexOf(sh.getName()) === -1 && sh.getLastRow() === 0) ss.deleteSheet(sh); });
  SpreadsheetApp.flush();
  // Hapus dari database utama hanya kalau salinannya lengkap
  tabel.forEach(function (t) {
    if (bacaTabel_(t, ss).length !== data[t].length) throw new Error('Salinan ' + t + ' tidak lengkap. Data utama tidak dikosongkan.');
  });
  tabel.forEach(function (t) {
    hapusBaris_(t, data[t]);
    if (data[t].length) jumlah[t] = data[t].length;
  });
  setAtur_('toko.terakhir', { tanggal: '', sisa: 0, id: '' });
  setAtur_('gym.terakhir', { tanggal: '', sisa: 0, id: '' });
  setAtur_('toko.dibukaUlang', null); setAtur_('gym.dibukaUlang', null);
  setAtur_('toko.bonIpos', null); // saldo bon iPos latihan ikut bersih; diisi lagi lewat Opname bon (saldo awal)
  props_().deleteProperty('NOTIF_MEMBER'); // lonceng latihan ikut bersih; member baru diingatkan dari awal
  props_().deleteProperty('GYM_NOMOR');    // nomor kartu member sungguhan mulai dari 0001
  var total = Object.keys(jumlah).reduce(function (a, t) { return a + jumlah[t]; }, 0);
  if (semua) _aturCache = null;
  catat_(sesi, semua ? 'REBOOT' : 'KOSONGKAN_LATIHAN', total + ' baris dipindah ke ' + nama + ': ' + Object.keys(jumlah).map(function (t) { return t + ' ' + jumlah[t]; }).join(', ').slice(0, 220));
  return { total: total, jumlah: jumlah, file: nama, semua: semua };
}

function aksiDaftarArsip_() {
  return {
    arsip: bacaTabel_('Arsip_Index').map(function (r) {
      return { bulan: r.bulan, jumlah: Number(r.jumlah), dibuat: r.dibuat };
    }).sort(function (a, b) { return a.bulan < b.bulan ? 1 : -1; }),
    siap: bulanSiapArsip_(), tanggal: APP.TANGGAL_ARSIP
  };
}

function aksiArsipkan_(d, sesi) {
  var h = arsipkanSemua_(sesi);
  if (h.length) hapusDataLama_(sesi);
  if (!h.length) throw tolak_('Belum ada bulan yang bisa diarsip.');
  return { hasil: h };
}

function aksiBackup_(d, sesi) { return buatBackup_(sesi); }

function aksiLihatLog_(d) {
  var bulan = String(d.bulan || bulanIni_()), ss = null;
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0];
  if (idx) ss = bukaSS_(idx.fileId);
  var rows = bacaTabel_('Log', ss).filter(function (r) { return r.waktu.slice(0, 7) === bulan; });
  return {
    bulan: bulan, arsip: !!idx, total: rows.length,
    log: rows.slice(-300).reverse().map(function (r) { return { waktu: r.waktu, username: r.username, aksi: r.aksi, rincian: r.rincian }; })
  };
}

// ---------- Cek keamanan ----------

function aksiCekKeamanan_() {
  var hasil = [], cek = function (judul, fn) {
    var masalah;
    try { masalah = fn(); } catch (e) { console.error(e); masalah = 'Pemeriksaan gagal dijalankan.'; }
    hasil.push({ judul: judul, ok: !masalah, pesan: masalah || '' });
  };
  var pribadi = function (f) {
    if (String(f.getSharingAccess()) !== String(DriveApp.Access.PRIVATE)) return 'Bisa dibuka lewat link. Ubah ke "Dibatasi" di Drive.';
    var n = f.getEditors().length + f.getViewers().length;
    return n ? 'Dibagikan ke ' + n + ' orang lain di Drive.' : '';
  };
  var users = bacaTabel_('Users').filter(function (u) { return u.aktif === 'TRUE'; });
  cek('Folder Drive tidak dibagikan', function () { return pribadi(folderUtama_()); });
  cek('Database tidak dibagikan', function () { return pribadi(DriveApp.getFileById(props_().getProperty('DB_ID'))); });
  cek('Log aktivitas utuh', periksaLog_);
  cek('Isi arsip tidak diubah', function () {
    // 12 arsip terbaru saja, supaya tetap cepat
    return bacaTabel_('Arsip_Index').slice(-12).filter(function (r) { return !sama_(r.sidik, sidikArsip_(bukaSS_(r.fileId))); })
      .map(function (r) { return r.bulan; }).join(', ');
  });
  cek('Superadmin memakai verifikasi 2 langkah', function () {
    return users.filter(function (u) { return u.role === 'superadmin' && u.totpAktif !== 'TRUE'; }).map(function (u) { return u.username; }).join(', ');
  });
  cek('Admin memakai verifikasi 2 langkah', function () {
    return users.filter(function (u) { return u.role === 'admin' && u.totpAktif !== 'TRUE'; }).map(function (u) { return u.username; }).join(', ');
  });
  cek('Jumlah superadmin wajar', function () {
    var n = users.filter(function (u) { return u.role === 'superadmin'; }).length;
    return n > 2 ? 'Ada ' + n + ' superadmin. Sebaiknya paling banyak 2.' : '';
  });
  // Masalah teknis yang sama dengan email teknis harian (pemicu, arsip, Drive)
  var teknis = null, tek = function (awal) {
    if (!teknis) teknis = masalahTeknis_(false);
    return teknis.filter(function (x) { return awal.some(function (a) { return x.kode.indexOf(a) === 0; }); }).map(function (x) { return x.isi; }).join(' ');
  };
  cek('Pemicu otomatis terpasang dan berjalan', function () { return tek(['pasang_', 'macet_', 'galat_']); });
  cek('Arsip bulanan tepat waktu', function () { return tek(['arsip_']); });
  cek('Ruang Google Drive cukup', function () { return tek(['drive_']); });
  cek('Setup sesuai versi kode', function () { return tek(['setup']); });
  cek('Email teknis bisa terkirim', function () {
    var x = emailTerakhir_();
    if (!emailTeknis_()) return 'Alamat email teknis belum diisi di Pengaturan Sistem.';
    return x && !x.ok ? 'Email "' + x.j + '" ke ' + x.ke + ' gagal dikirim (' + waktuTeks_(x.w) + '): ' + x.e + '. ' + saranEmail_(x.e) : '';
  });
  return { hasil: hasil };
}

// ================= Foto.gs =================
/**
 * Foto (nota, bukti transfer, kamar). Foto sudah dikecilkan di HP sebelum dikirim.
 * Server memeriksa lagi ukuran dan isi file, lalu menyimpannya privat di Drive: Foto/YYYY-MM.
 * Foto hanya bisa dilihat lewat aplikasi oleh role yang boleh membuka unitnya.
 */

/** b64 = isi foto dalam base64 (tanpa awalan data:). Mengembalikan id foto. Dipanggil saat kunci tulis dipegang. */
function simpanFoto_(b64, unit, jenis, sesi) {
  if (typeof b64 !== 'string' || b64.length > Math.ceil(APP.MAKS_FOTO / 3) * 4 + 4) throw tolak_('Foto terlalu besar. Pilih ulang fotonya.');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { throw tolak_('Foto rusak. Pilih ulang fotonya.'); }
  var u = function (i) { return bytes[i] & 255; }, tipe = '';
  if (bytes.length > 12 && u(0) === 0xff && u(1) === 0xd8 && u(2) === 0xff) tipe = 'image/jpeg';
  else if (bytes.length > 12 && String.fromCharCode(u(0), u(1), u(2), u(3)) === 'RIFF' &&
           String.fromCharCode(u(8), u(9), u(10), u(11)) === 'WEBP') tipe = 'image/webp';
  if (!tipe) throw tolak_('File ini bukan foto JPG atau WebP.');
  if (bytes.length > APP.MAKS_FOTO) throw tolak_('Foto terlalu besar. Pilih ulang fotonya.');

  // Nomor foto memuat bulannya (F202701-…), supaya foto yang sudah diarsip bisa dicari langsung di arsip bulan itu
  var bulan = bulanIni_(), id = 'F' + bulan.replace('-', '') + '-' + acakHex_().slice(0, 12);
  var folder = subfolder_(subfolder_(folderUtama_(), 'Foto'), bulan);
  var file = folder.createFile(Utilities.newBlob(bytes, tipe, bulan + '_' + jenis + '_' + id + (tipe === 'image/webp' ? '.webp' : '.jpg')));
  tambahBaris_('Foto', [{ id: id, unit: unit, jenis: jenis, fileId: file.getId(), tipe: tipe, ukuran: String(bytes.length), oleh: sesi.u, dibuat: sekarangIso_() }]);
  return id;
}

var FOTO_LAMA = /^F[0-9a-f]{16}$/, FOTO_BULAN = /^F(\d{4})(\d{2})-[0-9a-f]{12}$/;

/** Cari data foto: di database utama, lalu (foto nota/bukti yang sudah diarsip) di arsip bulan pembuatannya. */
function cariFoto_(id) {
  if (!FOTO_LAMA.test(id) && !FOTO_BULAN.test(id)) return null;
  var f = bacaTabel_('Foto').filter(function (x) { return x.id === id; })[0];
  var m = !f && FOTO_BULAN.exec(id);
  if (m) {
    var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === m[1] + '-' + m[2]; })[0];
    var ss = idx && bukaSS_(idx.fileId);
    if (ss && ss.getSheetByName('Foto')) f = bacaTabel_('Foto', ss).filter(function (x) { return x.id === id; })[0];
  }
  return f || null;
}

/** Foto bukti biaya lama tersimpan sebagai 'umum': admin yang dibatasi boleh membukanya kalau biayanya milik usaha yang dipegang. */
function fotoBiayaDipegang_(f, sesi) {
  if (!adminRole_(sesi) || f.jenis !== 'biaya') return false;
  var m = /^F(\d{4})(\d{2})-/.exec(f.id), rows = m ? dataBiayaBulan_(m[1] + '-' + m[2]) : bacaTabel_('Biaya');
  return rows.some(function (b) { return b.foto === f.id && b.unit !== 'umum' && unitSesi_(sesi).indexOf(b.unit) !== -1; });
}
function aksiLihatFoto_(d, sesi) {
  var id = String(d.id || ''), f = cariFoto_(id);
  if (!f) throw tolak_('Foto tidak ditemukan.');
  if (unitSesi_(sesi).indexOf(f.unit) === -1 && !(f.unit === 'umum' && (adminSemua_(sesi) || fotoBiayaDipegang_(f, sesi)))) throw tolak_('Anda tidak punya akses ke foto ini.', 'AKSES');
  return { tipe: f.tipe, isi: Utilities.base64Encode(DriveApp.getFileById(f.fileId).getBlob().getBytes()) };
}

// ================= Stok.gs =================
/**
 * Opname stok, dipakai toko (galon/gas) dan gym (minuman).
 * cfg: { kunci: kunci Pengaturan berisi daftar barang, tabel: sheet riwayat opname, log: nama kejadian di log }
 * Barang dengan pakaiStok === false (misalnya takaran protein) tidak dihitung.
 */

function lihatStok_(cfg, bawaan) {
  return {
    barang: ambilAtur_(cfg.kunci, bawaan),
    opname: bacaTabel_(cfg.tabel).filter(function (o) { return o.item !== 'bonipos'; }).slice(-60).reverse().map(function (o) { // opname bon iPos punya riwayat sendiri
      return { tanggal: o.tanggal, nama: o.nama, sistem: Number(o.sistem), fisik: Number(o.fisik), selisih: Number(o.selisih), catatan: o.catatan, olehNama: o.olehNama, dibuat: o.dibuat };
    })
  };
}

/** Stok di aplikasi disamakan dengan hasil hitung, dan selisihnya tercatat. */
function opnameStok_(cfg, bawaan, d, sesi) {
  if (!Array.isArray(d.hitung) || !d.hitung.length || d.hitung.length > 40) throw tolak_('Isi hasil hitung minimal satu jenis.');
  var daftar = ambilAtur_(cfg.kunci, bawaan), baris = [], beda = false, kini = sekarangIso_();
  d.hitung.forEach(function (x) {
    var g = daftar.filter(function (y) { return y.id === String(x.id) && y.pakaiStok !== false; })[0];
    if (!g) throw tolak_('Barang tidak ada.');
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
  setAtur_(cfg.kunci, daftar);
  tambahBaris_(cfg.tabel, baris);
  catat_(sesi, cfg.log, baris.map(function (b) { return b.nama + ' ' + b.sistem + '>' + b.fisik; }).join(', ').slice(0, 280));
  return { beda: baris.filter(function (b) { return b.selisih !== '0'; }).length };
}

/** Daftar barang dari formulir pengaturan admin: nama, harga, tambah stok. Mengembalikan daftar baru dan catatan perubahan. */
function aturBarang_(lama, kiriman, label, ubah) {
  if (!Array.isArray(kiriman) || !kiriman.length || kiriman.length > 40) throw tolak_('Daftar ' + label + ' tidak valid.');
  return kiriman.map(function (g) {
    var nama = cekTeks_(g.nama, 'Nama ' + label, 40, true), harga = cekUang_(g.harga, 'Harga ' + nama);
    var ada = lama.filter(function (x) { return x.id === g.id; })[0];
    var stok = ada ? Number(ada.stok) : 0, tambah = cekUang_(g.tambah || 0, 'Tambah stok ' + nama, true);
    // Barang datang per kemasan (misalnya 3 box): diubah ke satuan dasar
    var tambahK = cekUang_(g.tambahKemasan || 0, 'Tambah kemasan ' + nama, true);
    if (tambahK) { var isiK = Number((g.kemasan && g.kemasan.isi) || (ada && ada.kemasan && ada.kemasan.isi) || 0); if (!isiK) throw tolak_(nama + ' belum punya kemasan.'); tambah += tambahK * isiK; }
    if (g.stokBaru !== undefined && g.stokBaru !== '' && g.stokBaru !== null) {
      var sb = cekUang_(g.stokBaru, 'Stok ' + nama, true);
      if (sb !== stok) ubah.push('stok ' + nama + ' ' + stok + ' > ' + sb);
      stok = sb;
    }
    if (tambah) { ubah.push('stok ' + nama + ' +' + tambah); stok += tambah; }
    if (ada && Number(ada.harga) !== harga) ubah.push('harga ' + nama + ' ' + rp_(Number(ada.harga)) + ' > ' + rp_(harga));
    if (!ada) ubah.push(label + ' baru ' + nama);
    var o = { id: ada ? ada.id : 'b' + acakHex_().slice(0, 8), nama: nama, harga: harga, stok: stok };
    // Harga modal (minuman gym): harga scan di iPos toko, supaya laba toko tidak terhitung dua kali
    if (g.modal !== undefined) {
      o.modal = cekUang_(g.modal || 0, 'Harga modal ' + nama, true);
      if (ada && Number(ada.modal || 0) !== o.modal) ubah.push('modal ' + nama + ' ' + rp_(Number(ada.modal || 0)) + ' > ' + rp_(o.modal));
    } else if (ada && ada.modal !== undefined) o.modal = Number(ada.modal);
    if (g.pakaiStok === false || (ada && ada.pakaiStok === false && g.pakaiStok === undefined)) o.pakaiStok = false;
    // Satuan dasar (botol, sachet, ...) dan satu kemasan besar opsional (box isi 12 dengan harga sendiri). Stok selalu dalam satuan dasar.
    if (g.satuan !== undefined) { var sat = cekTeks_(g.satuan, 'Satuan ' + nama, 15); if (sat) o.satuan = sat; } else if (ada && ada.satuan) o.satuan = ada.satuan;
    if (g.kemasan !== undefined) {
      if (g.kemasan && (g.kemasan.nama || g.kemasan.isi || g.kemasan.harga)) {
        var kn = cekTeks_(g.kemasan.nama, 'Nama kemasan ' + nama, 15, true), ki = cekUang_(g.kemasan.isi, 'Isi kemasan ' + nama);
        if (ki < 2 || ki > 1000) throw tolak_('Isi kemasan ' + nama + ' harus 2 sampai 1000.');
        o.kemasan = { nama: kn, isi: ki, harga: cekUang_(g.kemasan.harga, 'Harga kemasan ' + nama), modal: cekUang_(g.kemasan.modal || 0, 'Modal kemasan ' + nama, true) };
      }
      if (JSON.stringify(o.kemasan || null) !== JSON.stringify((ada && ada.kemasan) || null)) ubah.push('kemasan ' + nama + ' ' + (o.kemasan ? o.kemasan.nama + ' isi ' + o.kemasan.isi + ' ' + rp_(o.kemasan.harga) : 'dihapus'));
    } else if (ada && ada.kemasan) o.kemasan = ada.kemasan;
    return o;
  });
}

// ================= Toko.gs =================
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

// ================= Gym.gs =================
/**
 * THE CENTRAL GYM
 * Tamu harian (1 Time Pass), member berpaket, kasir minuman, dan stok.
 * Harga dikunci dari pengaturan paket. Paket bulan = sebulan kalender dikurangi satu hari (5 Jun s.d. 4 Jul).
 * Staff boleh mengubah atau menghapus catatannya sendiri pada hari yang sama; admin kapan saja.
 */

var GYM_KATEGORI = { foreigner: 'Foreigner', local: 'Local', kitas: 'KITAS/KITAB' };

var GYM_BAWAAN = {
  mitra: [], // kerja sama dengan usaha lain (Mitra.gs)
  paket: [
    { id: '1x', nama: '1 Time Pass', jenis: 'hari', n: 1, harga: { foreigner: 50000, local: 15000, kitas: 40000 } },
    { id: '1w', nama: '1 Week Pass', jenis: 'hari', n: 7, harga: { foreigner: 200000, local: 100000, kitas: 180000 } },
    { id: '2w', nama: '2 Weeks Pass', jenis: 'hari', n: 14, harga: { foreigner: 300000, local: 125000, kitas: 250000 } },
    { id: '3w', nama: '3 Weeks Pass', jenis: 'hari', n: 21, harga: { foreigner: 400000, local: 150000, kitas: 350000 } },
    { id: '1m', nama: '1 Month Pass', jenis: 'bulan', n: 1, harga: { foreigner: 500000, local: 200000, kitas: 400000 } }
  ],
  barang: [
    ['aqua', 'Aqua', 5000], ['cleo', 'Cleo', 5000], ['lee', 'Le Minerale', 5000], ['pucuk', 'Teh Pucuk', 5000],
    ['coca', 'Coca Cola', 10000], ['cocazero', 'Coca Cola Zero', 10000], ['sprite', 'Sprite', 10000], ['nescafe', 'Nescafe kaleng', 10000],
    ['lemon', 'Lemon Water', 10000], ['orange', 'Orange Water', 10000], ['pocari', 'Pocari Sweat', 10000], ['hydro', 'Hydro Coco', 10000],
    ['still', 'Still Water', 25000], ['sparkling', 'Sparkling Water', 25000], ['scoop', 'Protein 1 takar', 25000, false],
    ['whey1400', 'Master Whey 1400 gr', 400000], ['whey12', 'Whey sachet isi 12', 250000], ['whey1', 'Whey sachet', 25000], ['shaker', 'Shaker', 75000]
  ].map(function (b) {
    var o = { id: b[0], nama: b[1], harga: b[2], stok: 0 }; if (b[3] === false) o.pakaiStok = false;
    o.satuan = { coca: 'kaleng', cocazero: 'kaleng', sprite: 'kaleng', nescafe: 'kaleng', scoop: 'gelas', whey1400: 'jar', whey12: 'box', whey1: 'sachet', shaker: 'pcs' }[b[0]] || 'botol';
    return o;
  })
};

var OPNAME_GYM = { kunci: 'gym.barang', tabel: 'Gym_Opname', log: 'GYM_OPNAME' };

function aturGym_(k) { return ambilAtur_('gym.' + k, GYM_BAWAAN[k]); }

function sesiGym_(sesi) {
  if (unitSesi_(sesi).indexOf('gym') === -1) throw tolak_('Anda tidak punya akses ke gym.', 'AKSES');
}

// ---------- Tanggal ----------

function geserHari_(tgl, n) { return new Date(Date.parse(tgl + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

/** Tanggal terakhir paket (termasuk). Hari: mulai + n - 1. Bulan: sehari sebelum tanggal yang sama n bulan kemudian. */
function akhirPaket_(mulai, p) {
  if (p.jenis === 'hari') return geserHari_(mulai, Number(p.n) - 1);
  var y = Number(mulai.slice(0, 4)), m = Number(mulai.slice(5, 7)) - 1 + Number(p.n), d = Number(mulai.slice(8, 10));
  var y2 = y + Math.floor(m / 12), m2 = ((m % 12) + 12) % 12, hariBulan = new Date(Date.UTC(y2, m2 + 1, 0)).getUTCDate();
  if (d > hariBulan) return new Date(Date.UTC(y2, m2, hariBulan)).toISOString().slice(0, 10); // mis. 31 Jan > 28 Feb
  return geserHari_(new Date(Date.UTC(y2, m2, d)).toISOString().slice(0, 10), -1);
}

function satuHari_(p) { return p.jenis === 'hari' && Number(p.n) === 1; }

// ---------- Tampilan publik ----------

function publikKunjungan_(k, sesi, hariIni) {
  return {
    id: k.id, tanggal: k.tanggal, nama: k.nama, kategori: k.kategori, kategoriNama: GYM_KATEGORI[k.kategori] || k.kategori, paket: k.paket, paketNama: k.paketNama,
    harga: Number(k.harga), hargaNormal: Number(k.hargaNormal) || Number(k.harga), alasanHarga: k.alasanHarga || '', metode: k.metode, status: k.status, mulai: k.mulai, sampai: k.sampai, bonus: Number(k.bonus) || 0, bonusAlasan: k.bonusAlasan,
    memberId: k.memberId, catatan: k.catatan, olehNama: k.olehNama, dibuat: k.dibuat, susulan: susulan_(k),
    mitra: k.mitra || '', mitraNama: k.mitraNama || '', paketMitra: k.paketMitra || '', bagianMitra: Number(k.bagianMitra) || 0,
    bolehUbah: !!sesi && (!k.tutup || k.tutup === '-') && (adminRole_(sesi) || (k.oleh === sesi.u && k.tanggal === hariIni))
  };
}

/**
 * aktif: masa aktif sedang berjalan hari ini. belumMulai: paket sudah dibayar tapi tanggal mulainya nanti (misalnya mulai 28 Januari):
 * belum boleh masuk gym, dan sisa harinya = lama paket (dari tanggal mulai), bukan dihitung dari hari ini.
 */
function publikMember_(m, hariIni) {
  var hari = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1; };
  var belum = !!(m.mulai && m.sampai && m.mulai > hariIni && m.sampai >= m.mulai);
  var sisa = !m.sampai ? 0 : belum ? hari(m.mulai, m.sampai) : hari(hariIni, m.sampai);
  return { id: m.id, nomor: m.nomor || '', nama: m.nama, kategori: m.kategori, kategoriNama: GYM_KATEGORI[m.kategori] || m.kategori, hp: m.hp, sampai: m.sampai,
    mulai: belum ? m.mulai : '', belumMulai: belum, sisa: Math.max(0, sisa), aktif: !belum && sisa > 0, catatan: m.catatan };
}

/** Awal masa aktif member setelah paket k: menyambung dari masa aktif sebelumnya (k.sebelum) atau mulai baru kalau ada jeda. */
function mulaiMember_(m, k) {
  if (k.sebelum && geserHari_(k.sebelum, 1) >= k.mulai) return m.mulai || ''; // menyambung: awalnya tetap
  return k.mulai;
}

/**
 * Nomor member pendek untuk kartu (0001, 0002, ...): urut, tidak dipakai ulang. Nomor terakhir juga disimpan (GYM_NOMOR), karena member
 * lama bisa dihapus otomatis: tanpa itu, nomor member terbesar yang dihapus akan dipakai lagi dan kartu lamanya mengenai orang lain.
 */
function nomorMemberBaru_(daftar) {
  var maks = (daftar || bacaTabel_('Gym_Member')).reduce(function (a, m) { return Math.max(a, Number(m.nomor) || 0); }, Number(props_().getProperty('GYM_NOMOR')) || 0);
  props_().setProperty('GYM_NOMOR', String(maks + 1));
  return ('000' + (maks + 1)).slice(-Math.max(4, String(maks + 1).length));
}

// ---------- Hapus otomatis member yang tidak aktif 1.000 hari ----------
// Berjalan bersama arsip bulanan (tanggal 5). Yang dihapus: masa aktifnya habis (atau belum pernah punya paket dan didaftarkan) lebih dari
// 1.000 hari lalu, dan tidak punya catatan lagi di database utama (misalnya paket yang belum dibayar). Sebelum dihapus, datanya disalin ke
// sheet Gym_Member di file arsip bulan terbaru, jadi masih bisa dilihat pemilik di Google Drive. Nomor kartunya tidak dipakai ulang.
// Pelanggan bon yang lunas diperlakukan sama (sheet Toko_Pelanggan di file arsip).
var MEMBER_HAPUS_HARI = 1000;
function memberUntukDihapus_(hari) {
  var batas = geserHari_(hari, -MEMBER_HAPUS_HARI);
  var calon = bacaTabel_('Gym_Member').filter(function (m) {
    var akhir = m.sampai || String(m.dibuat).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(akhir) && akhir < batas && String(m.dibuat).slice(0, 10) < batas;
  });
  if (!calon.length) return [];
  var id = {}, dipakai = {};
  calon.forEach(function (m) { id[m.id] = true; });
  barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v !== '' && id[v]; }).forEach(function (k) { dipakai[k.memberId] = true; });
  return calon.filter(function (m) { return !dipakai[m.id]; });
}
/**
 * Pelanggan bon yang sudah lunas dan tidak ada catatan 1.000 hari (termasuk tagihan kamar tamu homestay yang sudah selesai). Kalau orang itu
 * berbelanja bon lagi, dibuat pelanggan baru dengan namanya.
 */
function pelangganUntukDihapus_(hari) {
  var batas = geserHari_(hari, -MEMBER_HAPUS_HARI);
  var calon = bacaTabel_('Toko_Pelanggan').filter(function (p) { return Number(p.saldo) === 0 && /^\d{4}-\d{2}-\d{2}/.test(p.diubah) && String(p.diubah).slice(0, 10) < batas; });
  if (!calon.length) return [];
  var nama = {}, dipakai = {};
  calon.forEach(function (p) { nama[String(p.nama).toLowerCase()] = true; });
  barisCocok_('Toko_Transaksi', 'nama', function (v) { return nama[String(v).toLowerCase()]; }).forEach(function (t) { dipakai[String(t.nama).toLowerCase()] = true; });
  return calon.filter(function (p) { return !dipakai[String(p.nama).toLowerCase()]; });
}

/** Salin baris ke file arsip (sheet bernama sama), pastikan salinannya sama persis, baru hapus dari database utama. */
function pindahKeArsip_(tabel, rows, ss) {
  if (!rows.length) return 0;
  siapkanSheet_(ss, tabel);
  var ada = {};
  bacaTabel_(tabel, ss).forEach(function (x) { ada[x.id] = true; });
  tambahBaris_(tabel, rows.filter(function (x) { return !ada[x.id]; }), ss);
  SpreadsheetApp.flush();
  var salinan = {};
  bacaTabel_(tabel, ss).forEach(function (x) { salinan[x.id] = isiBaris_(tabel, x); });
  rows.forEach(function (x) { if (salinan[x.id] !== isiBaris_(tabel, x)) throw new Error('Salinan ' + tabel + ' ' + x.nama + ' di arsip tidak sama. Data tidak dihapus.'); });
  hapusBaris_(tabel, rows);
  return rows.length;
}

/** Bersama arsip bulanan: hapus member gym dan pelanggan bon lunas yang tidak aktif 1.000 hari (salinannya di file arsip bulan terbaru). */
function hapusDataLama_(user) {
  var hari = hariIni_(), member = memberUntukDihapus_(hari), pelanggan = pelangganUntukDihapus_(hari);
  if (!member.length && !pelanggan.length) return { member: 0, pelanggan: 0 };
  var idx = bacaTabel_('Arsip_Index').sort(function (a, b) { return a.bulan < b.bulan ? 1 : -1; })[0];
  if (!idx) return { member: 0, pelanggan: 0 }; // belum ada file arsip untuk menyimpan salinannya: tunggu arsip berikutnya
  var ss = bukaSS_(idx.fileId), h = { member: 0, pelanggan: 0 };
  if (member.length) {
    // Nomor kartu terbesar dicatat dulu supaya tidak dipakai ulang
    var maks = bacaTabel_('Gym_Member').reduce(function (a, m) { return Math.max(a, Number(m.nomor) || 0); }, Number(props_().getProperty('GYM_NOMOR')) || 0);
    props_().setProperty('GYM_NOMOR', String(maks));
    h.member = pindahKeArsip_('Gym_Member', member, ss);
  }
  h.pelanggan = pindahKeArsip_('Toko_Pelanggan', pelanggan, ss);
  catat_(user, 'HAPUS_DATA_LAMA', 'Tidak aktif lebih dari ' + MEMBER_HAPUS_HARI + ' hari: ' + h.member + ' member gym, ' + h.pelanggan + ' pelanggan bon lunas. Salinannya di Arsip_' + idx.bulan);
  return h;
}

/** Sekali (v2.11): member lama diberi nomor menurut urutan daftar. */
function migrasiNomorMember_() {
  var daftar = bacaTabel_('Gym_Member'), tanpa = daftar.filter(function (m) { return !m.nomor; });
  if (!tanpa.length) return 0;
  tanpa.sort(function (a, b) { return String(a.dibuat).localeCompare(String(b.dibuat)); }).forEach(function (m) { m.nomor = nomorMemberBaru_(daftar); });
  ubahBanyak_('Gym_Member', tanpa);
  return tanpa.length;
}

function aksiGymHariIni_(d, sesi) {
  sesiGym_(sesi);
  // Ekor tabel dibaca sampai baris yang DIBUAT sebelum hari ini (waktu dibuat selalu urut; tanggal catatan tidak, karena catat susulan)
  var hari = hariIni_(), sebelumHari = function (r) { return String(r.dibuat).slice(0, 10) < hari; };
  var ekorK = bacaEkor_('Gym_Kunjungan', sebelumHari), hariIniK = ekorK.filter(function (k) { return k.tanggal === hari; });
  var belum = barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'belum'; });
  var ekorJ = bacaEkor_('Gym_Penjualan', sebelumHari), jual = ekorJ.filter(function (j) { return j.tanggal === hari; });
  // Dicatat hari ini untuk tanggal sebelumnya (catat susulan): ditampilkan terpisah supaya staff tahu sudah tersimpan
  var susulanK = ekorK.filter(function (k) { return k.tanggal < hari; }), susulanJ = ekorJ.filter(function (j) { return j.tanggal < hari; });
  var nota = {};
  jual.forEach(function (j) {
    var n = nota[j.nota] = nota[j.nota] || { nota: j.nota, metode: j.metode, total: 0, isi: [], olehNama: j.olehNama, dibuat: j.dibuat,
      bolehUbah: (!j.tutup || j.tutup === '-') && (adminRole_(sesi) || j.oleh === sesi.u), baris: [] };
    n.total += Number(j.total); n.isi.push(j.jumlah + ' ' + j.nama);
    if (j.alasanHarga) n.alasanHarga = j.alasanHarga; // ada harga khusus di penjualan ini
    n.baris.push({ id: j.id, nama: j.nama, jumlah: Number(j.jumlah), harga: Number(j.harga), satuan: '' });
  });
  return {
    hariIni: hari, admin: adminRole_(sesi), kategori: GYM_KATEGORI, paket: aturGym_('paket'), mitra: mitraAktif_(), barang: aturGym_('barang'),
    kas: barisCocok_('Kas', 'tutup', function (v) { return v === ''; }).filter(function (k) { return k.lokasi === 'gym'; }).map(function (k) { return publikKas_(k, sesi); }),
    kategoriKas: KAS_KATEGORI,
    kunjungan: hariIniK.map(function (k) { return publikKunjungan_(k, sesi, hari); }).reverse(),
    belum: belum.map(function (k) { return publikKunjungan_(k, sesi, hari); }),
    penjualan: Object.keys(nota).map(function (k) { return nota[k]; }).reverse(),
    susulan: susulanK.map(function (k) { return { jenis: 'kunjungan', tanggal: k.tanggal, teks: k.nama + ' · ' + k.paketNama, jumlah: Number(k.harga), metode: k.metode, olehNama: k.olehNama, dibuat: k.dibuat }; })
      .concat(susulanJ.map(function (j) { return { jenis: 'minuman', tanggal: j.tanggal, teks: j.jumlah + ' ' + j.nama, jumlah: Number(j.total), metode: j.metode, olehNama: j.olehNama, dibuat: j.dibuat }; }))
      .sort(function (a, b) { return a.dibuat < b.dibuat ? 1 : -1; }),
    member: memberAktual_(bacaTabel_('Gym_Member'), hari).map(function (m) { return publikMember_(m, hari); }).sort(function (a, b) { return a.nama < b.nama ? -1 : 1; })
  };
}

// ---------- Simpan tamu / member ----------

function cariKunjungan_(id) {
  var k = cariId_('Gym_Kunjungan', id);
  if (!k) throw tolak_('Catatan tidak ditemukan.');
  return k;
}

function bolehUbahGym_(k, sesi) {
  if (k.tutup && k.tutup !== '-') throw tolak_('Catatan ini sudah ikut tutup kasir gym. Admin bisa membuka ulang tutup kasir terakhir.');
  if (adminRole_(sesi)) return;
  if (k.oleh !== sesi.u) throw tolak_('Anda hanya bisa mengubah catatan Anda sendiri.', 'AKSES');
  if (k.tanggal !== hariIni_()) throw tolak_('Catatan hari sebelumnya hanya bisa diubah admin.', 'AKSES');
}

/** Perpanjangan member hanya bisa diubah/dihapus kalau itu yang terakhir, supaya tanggal berakhir tetap benar. */
function pastikanTerakhir_(k) {
  if (!k.memberId) return;
  // Baris selalu ditambah di bawah: cukup baca kolom memberId
  var lebihBaru = barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v === k.memberId; }).some(function (x) { return x.id !== k.id && x._row > k._row; });
  if (lebihBaru) throw tolak_('Member ini sudah diperpanjang lagi setelah catatan ini. Ubah atau hapus dulu perpanjangan yang terbaru.');
}

// ---------- Member lama ----------
// Member tidak pernah dihapus, jadi daftarnya terus bertambah (6.000 member = ±1 MB). Yang dikirim ke HP hanya member aktif dan yang
// habis kurang dari setahun; member lama dicari di server (nama, nomor, atau HP) lewat gymCariMember.
var MEMBER_LAMA_HARI = 365;
function memberAktual_(daftar, hari) {
  var batas = geserHari_(hari, -MEMBER_LAMA_HARI);
  return daftar.filter(function (m) { return !m.sampai || m.sampai >= batas; });
}
function aksiGymCariMember_(d, sesi) {
  sesiGym_(sesi);
  var q = String(d.q || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (q.length < 2) throw tolak_('Ketik minimal 2 huruf atau angka.');
  if (q.length > 40) q = q.slice(0, 40);
  var hari = hariIni_(), angka = q.replace(/\D/g, ''), tanpaNol = angka.replace(/^0+/, '');
  // Urutan: nomor member yang persis sama, lalu nama yang cocok, lalu nomor HP yang memuat angkanya; di dalamnya yang terbaru dulu
  var nilai = function (m) {
    var nomor = String(m.nomor || '').replace(/^0+/, '');
    if (tanpaNol && nomor === tanpaNol) return 3;
    if (String(m.nama).toLowerCase().indexOf(q) !== -1) return 2;
    if (angka.length >= 4 && String(m.hp || '').replace(/\D/g, '').indexOf(angka) !== -1) return 1;
    return 0;
  };
  var cocok = bacaTabel_('Gym_Member').map(function (m) { return { m: m, n: nilai(m) }; }).filter(function (x) { return x.n > 0; })
    .sort(function (a, b) { return (b.n - a.n) || (b.m.sampai || '').localeCompare(a.m.sampai || ''); }).slice(0, 20).map(function (x) { return x.m; });
  var id = {}; cocok.forEach(function (m) { id[m.id] = true; });
  var riwayat = cocok.length ? barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v !== '' && id[v]; }) : [];
  return { member: cocok.map(function (m) {
    var o = publikMember_(m, hari);
    o.riwayat = riwayat.filter(function (k) { return k.memberId === m.id; }).reverse().map(function (k) { return publikKunjungan_(k, sesi, hari); });
    return o;
  }) };
}

function cariMember_(id) { return bacaTabel_('Gym_Member').filter(function (m) { return m.id === String(id); })[0] || null; }

function aksiGymSimpan_(d, sesi) {
  sesiGym_(sesi);
  var hari = hariIni_(), lama = d.id ? cariKunjungan_(d.id) : null;
  if (lama) { bolehUbahGym_(lama, sesi); pastikanTerakhir_(lama); }
  if (lama && lama.mitra && lama.status === 'lunas' && !Number(lama.bagianMitra)) throw tolak_('Tagihan tamu mitra ini sudah dibayar ' + lama.mitraNama + ', jadi tidak bisa diubah.');
  var alasan = lama ? alasanAdmin_(d, sesi, lama.oleh === sesi.u && lama.tanggal === hari) : '';
  var kategori = cekPilihan_(d.kategori, Object.keys(GYM_KATEGORI), 'Kategori tamu');
  var p = aturGym_('paket').filter(function (x) { return x.id === String(d.paket); })[0];
  if (!p) throw tolak_(lama && lama.paket === String(d.paket) ? 'Paket ' + lama.paketNama + ' sudah dihapus dari Pengaturan Gym, jadi catatan ini tidak bisa diubah. Hapus lalu catat ulang dengan paket yang ada.' : 'Pilih paket.');
  // Mitra: tamu mitra (pola 1, dibayar mitra per kunjungan) atau paket bersama (pola 2, bagian mitra)
  var mitra = null, paketMitra = null;
  if (d.mitra) {
    mitra = cariMitra_(d.mitra, !lama || lama.mitra !== String(d.mitra));
    if (d.paketMitra) {
      paketMitra = (mitra.paket || []).filter(function (b) { return b.id === String(d.paketMitra); })[0];
      if (!paketMitra || paketMitra.paket !== p.id) throw tolak_('Paket bersama tidak ditemukan. Muat ulang halaman.');
    } else {
      if (!satuHari_(p) || d.memberId) throw tolak_('Tamu mitra hanya untuk kunjungan harian. Untuk member, pilih paket bersama mitra.');
      if (!(Number(mitra.tarifTamu) > 0)) throw tolak_(mitra.nama + ' tidak punya kerja sama tamu harian.');
    }
  }
  var tamuMitra = !!mitra && !paketMitra;
  var status = tamuMitra ? 'mitra' : cekPilihan_(d.status || 'lunas', ['lunas', 'belum'], 'Status bayar');
  // Harga paket dipakai sebagai patokan; boleh diubah (diskon atau harga khusus) asal alasannya ditulis, seperti harga kamar homestay.
  // Tamu mitra: tarif sesuai perjanjian (tidak diubah di kasir). Paket bersama: harga paket bersama.
  var patokan = tamuMitra ? Number(mitra.tarifTamu) : paketMitra ? Number(paketMitra.harga) : Number(p.harga[kategori]) || 0;
  var harga = !tamuMitra && d.harga !== undefined && d.harga !== null && d.harga !== '' ? cekUang_(d.harga, 'Harga') : patokan;
  var alasanHarga = harga !== patokan ? cekTeks_(d.alasanHarga, 'Alasan harga khusus', 100, true) : '';
  var k = {
    id: lama ? lama.id : 'K' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: lama ? lama.tanggal : tanggalCatat_(d, 'gym'), kategori: kategori,
    paket: p.id, paketNama: paketMitra ? paketMitra.nama : p.nama, harga: String(harga), hargaNormal: String(patokan), alasanHarga: alasanHarga, status: status,
    mitra: mitra ? mitra.id : '', mitraNama: mitra ? mitra.nama : '', paketMitra: paketMitra ? paketMitra.id : '', bagianMitra: paketMitra ? String(paketMitra.bagian) : '',
    metode: status === 'lunas' ? cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar') : '',
    dibayar: '', bonus: '0', bonusAlasan: '', memberId: '', sebelum: '',
    catatan: cekTeks_(d.catatan, 'Catatan', 200), oleh: lama ? lama.oleh : sesi.u, olehNama: lama ? lama.olehNama : sesi.n,
    dibuat: lama ? lama.dibuat : sekarangIso_(), diubah: lama ? sekarangIso_() : ''
  };
  // Lunas: dibayar pada tanggal catatannya (catat susulan ikut tutup kasir tanggal itu)
  k.dibayar = status === 'lunas' ? (lama && lama.dibayar ? lama.dibayar : k.tanggal) : '';
  k.tutup = status === 'lunas' && k.metode === 'tunai' ? '' : '-'; // '' = uang tunai yang menunggu tutup kasir gym
  if (!Number(k.harga)) throw tolak_('Harga paket ini untuk ' + GYM_KATEGORI[kategori] + ' belum diatur.');
  var member = null, memberBaru = null;

  if (satuHari_(p) && !d.memberId) {
    k.nama = tamuMitra ? cekTeks_(d.nama, 'Nama tamu', 40, true) : cekTeks_(d.nama, 'Nama', 40) || 'Tamu'; // tamu mitra: nama wajib (untuk tagihan)
    k.mulai = k.sampai = k.tanggal;
  } else {
    if (lama && lama.memberId && String(d.memberId || '') !== lama.memberId) throw tolak_('Member tidak bisa diganti. Hapus lalu buat baru.');
    if (d.memberId) {
      member = cariMember_(d.memberId);
      if (!member) throw tolak_('Member tidak ditemukan.');
    } else {
      memberBaru = member = { id: 'M' + acakHex_().slice(0, 10), nama: cekTeks_(d.nama, 'Nama member', 40, true), kategori: kategori, hp: '', sampai: '', catatan: '', dibuat: sekarangIso_(), diubah: '', nomor: nomorMemberBaru_() };
    }
    if (d.hp !== undefined && String(d.hp).trim() !== '') {
      member.hp = cekTeks_(d.hp, 'Nomor HP', 20);
      if (!/^[0-9+ ()-]{6,20}$/.test(member.hp)) throw tolak_('Nomor HP tidak valid.');
    }
    member.kategori = kategori;
    k.nama = member.nama; k.memberId = member.id;
    k.sebelum = lama ? lama.sebelum : member.sampai;
    k.mulai = cekTanggal_(d.mulai, 'Tanggal mulai');
    if (!adminRole_(sesi) && (k.mulai < geserHari_(hari, -3) || k.mulai > geserHari_(hari, 60))) throw tolak_('Tanggal mulai paling lama 3 hari lalu dan paling jauh 60 hari lagi.');
    var bonus = cekUang_(d.bonus || 0, 'Bonus hari', true), maks = batas_(adminRole_(sesi) ? 'bonusAdmin' : 'bonusStaff');
    if (bonus > maks) throw tolak_(adminRole_(sesi) ? 'Bonus paling banyak ' + maks + ' hari.' : 'Staff bisa memberi bonus paling banyak ' + maks + ' hari. Lebih dari itu minta admin.');
    k.bonus = String(bonus);
    k.bonusAlasan = cekTeks_(d.bonusAlasan, 'Alasan bonus', 100, bonus > 0);
    k.sampai = geserHari_(akhirPaket_(k.mulai, p), bonus);
    member.sampai = !k.sebelum || k.sampai > k.sebelum ? k.sampai : k.sebelum;
    member.mulai = mulaiMember_(member, k);
    member.diubah = sekarangIso_();
  }

  if (memberBaru) tambahBaris_('Gym_Member', [memberBaru]); else if (member) ubahBaris_('Gym_Member', member);
  if (lama) { k._row = lama._row; ubahBaris_('Gym_Kunjungan', k); } else tambahBaris_('Gym_Kunjungan', [k]);
  if (paketMitra || (lama && Number(lama.bagianMitra))) sinkronBagianMitra_(k, sesi);
  catat_(sesi, lama ? 'GYM_UBAH' : 'GYM_CATAT', k.paketNama + ' ' + GYM_KATEGORI[kategori] + ' ' + k.nama + ' ' + rp_(Number(k.harga)) +
    (alasanHarga ? ' (harga normal ' + rp_(patokan) + ': ' + alasanHarga + ')' : '') +
    (status === 'belum' ? ' (belum bayar)' : '') + (tamuMitra ? ' (tamu ' + mitra.nama + ', ditagihkan ke mitra)' : paketMitra ? ' (paket bersama ' + mitra.nama + ', bagian mitra ' + rp_(Number(paketMitra.bagian)) + ')' : '') + (Number(k.bonus) ? ', bonus ' + k.bonus + ' hari: ' + k.bonusAlasan : '') + (k.memberId ? ', s.d. ' + k.sampai : '') + (lama && lama.oleh !== sesi.u ? ', dicatat ' + lama.olehNama : '') + alasan);
  return { id: k.id, sampai: k.sampai, kartu: member ? { nama: member.nama, nomor: member.nomor || '', kategoriNama: GYM_KATEGORI[member.kategori] || member.kategori,
    paket: k.paketNama, mulai: k.mulai, sampai: member.sampai, hp: member.hp || '' } : null };
}

function aksiGymHapus_(d, sesi) {
  sesiGym_(sesi);
  var k = cariKunjungan_(d.id);
  bolehUbahGym_(k, sesi); pastikanTerakhir_(k);
  if (k.mitra && k.status === 'lunas' && !Number(k.bagianMitra)) throw tolak_('Tagihan tamu mitra ini sudah dibayar ' + k.mitraNama + ', jadi tidak bisa dihapus.');
  var alasan = alasanAdmin_(d, sesi, k.oleh === sesi.u && k.tanggal === hariIni_());
  if (Number(k.bagianMitra)) sinkronBagianMitra_(k, sesi, true);
  if (k.memberId) {
    var m = cariMember_(k.memberId);
    if (m) {
      m.sampai = k.sebelum;
      // Paket yang dihapus adalah awal masa aktif: masa aktif sebelumnya (kalau masih ada) dianggap sudah mulai
      if (m.mulai === k.mulai) m.mulai = '';
      m.diubah = sekarangIso_(); ubahBaris_('Gym_Member', m);
    }
  }
  hapusBaris_('Gym_Kunjungan', [k]);
  catat_(sesi, 'GYM_HAPUS', k.paketNama + ' ' + k.nama + ' ' + rp_(Number(k.harga)) + ', dicatat ' + k.olehNama + ' ' + k.tanggal + alasan);
  return {};
}

function aksiGymLunas_(d, sesi) {
  sesiGym_(sesi);
  var k = cariKunjungan_(d.id);
  if (k.status === 'lunas') throw tolak_('Catatan ini sudah lunas.');
  if (k.status === 'mitra') throw tolak_('Tamu ini dibayar oleh ' + k.mitraNama + '. Catat pembayarannya di halaman Mitra Gym.');
  k.status = 'lunas'; k.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'); k.dibayar = hariIni_(); k.diubah = sekarangIso_();
  k.tutup = k.metode === 'tunai' ? '' : '-'; // uang tunainya masuk tutup kasir gym hari ini
  ubahBaris_('Gym_Kunjungan', k);
  segarkanRekapGymArsip_([k]);
  catat_(sesi, 'GYM_LUNAS', k.paketNama + ' ' + k.nama + ' ' + rp_(Number(k.harga)) + ' (' + (k.metode === 'tf' ? 'transfer' : 'tunai') + '), dicatat ' + k.tanggal);
  return {};
}

// ---------- Member ----------

function aksiGymMember_(d, sesi) {
  sesiGym_(sesi);
  var hari = hariIni_(), semuaMember = bacaTabel_('Gym_Member'), daftar = memberAktual_(semuaMember, hari), id = {};
  daftar.forEach(function (m) { id[m.id] = true; });
  // Riwayat paket hanya dicari kalau ada member
  var semua = daftar.length ? barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v !== '' && id[v]; }) : [];
  return {
    hariIni: hari, memberLama: semuaMember.length - daftar.length, // habis lebih dari setahun: dicari lewat gymCariMember
    member: daftar.map(function (m) {
      var o = publikMember_(m, hari);
      o.riwayat = semua.filter(function (k) { return k.memberId === m.id; }).reverse().map(function (k) { return publikKunjungan_(k, sesi, hari); });
      return o;
    }).sort(function (a, b) { return (b.aktif - a.aktif) || (a.aktif ? a.sampai.localeCompare(b.sampai) : b.sampai.localeCompare(a.sampai)); })
  };
}

function aksiGymUbahMember_(d, sesi) {
  sesiGym_(sesi);
  var m = cariMember_(d.id);
  if (!m) throw tolak_('Member tidak ditemukan.');
  var nama = cekTeks_(d.nama, 'Nama member', 40, true), hp = cekTeks_(d.hp, 'Nomor HP', 20);
  if (hp && !/^[0-9+ ()-]{6,20}$/.test(hp)) throw tolak_('Nomor HP tidak valid.');
  var lama = m.nama;
  m.nama = nama; m.hp = hp; m.catatan = cekTeks_(d.catatan, 'Catatan', 200); m.diubah = sekarangIso_();
  ubahBaris_('Gym_Member', m);
  catat_(sesi, 'GYM_UBAH_MEMBER', lama + (lama !== nama ? ' > ' + nama : ''));
  return {};
}

// ---------- Kasir minuman ----------

function aksiGymJual_(d, sesi) {
  sesiGym_(sesi);
  if (!Array.isArray(d.isi) || !d.isi.length || d.isi.length > 30) throw tolak_('Keranjang kosong.');
  var metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'), daftar = aturGym_('barang'), nota = 'N' + Date.now().toString(36) + acakHex_().slice(0, 6);
  var kini = sekarangIso_(), hari = tanggalCatat_(d, 'gym'), baris = [], kurang = {}; // hari = tanggal catatan (bisa susulan)
  // Harga khusus per barang (diskon, harga teman, dll.): satu alasan untuk satu penjualan, wajib kalau ada harga yang diubah
  var alasanJual = cekTeks_(d.alasanHarga, 'Alasan harga khusus', 100), adaKhusus = false;
  d.isi.forEach(function (x) {
    var b = daftar.filter(function (y) { return y.id === String(x.id); })[0];
    if (!b) throw tolak_('Barang tidak ada.');
    var n = cekUang_(x.jumlah, 'Jumlah ' + b.nama);
    if (n > 200) throw tolak_('Jumlah ' + b.nama + ' terlalu banyak.');
    // Dijual per kemasan (misalnya box isi 12): harga kemasan, stok berkurang sebanyak isinya
    var k = x.kemasan ? b.kemasan : null;
    if (x.kemasan && !k) throw tolak_(b.nama + ' tidak dijual per kemasan.');
    var isi = k ? Number(k.isi) : 1, normal = k ? Number(k.harga) : Number(b.harga), harga = normal;
    if (x.harga !== undefined && x.harga !== null && x.harga !== '') harga = cekUang_(x.harga, 'Harga ' + b.nama);
    var khusus = harga !== normal; if (khusus) adaKhusus = true;
    var modal = k ? (Number(k.modal) > 0 ? Number(k.modal) : (Number(b.modal) || 0) * isi) : Number(b.modal) || 0;
    kurang[b.id] = (kurang[b.id] || 0) + n * isi;
    baris.push({ id: 'J' + Date.now().toString(36) + acakHex_().slice(0, 6), nota: nota, tanggal: hari, item: b.id, nama: b.nama + (k ? ' (' + k.nama + ' isi ' + isi + ')' : ''), jumlah: String(n),
      harga: String(harga), total: String(harga * n), metode: metode, oleh: sesi.u, olehNama: sesi.n, dibuat: kini, tutup: metode === 'tunai' ? '' : '-',
      modal: modal > 0 ? String(modal) : '', isi: k ? String(isi) : '', hargaNormal: String(normal), alasanHarga: khusus ? alasanJual : '' });
  });
  if (adaKhusus && !alasanJual) throw tolak_('Ada harga yang diubah. Tulis alasan harga khusus.');
  daftar.forEach(function (b) {
    if (!kurang[b.id] || b.pakaiStok === false) return;
    if (Number(b.stok) < kurang[b.id]) throw tolak_('Stok ' + b.nama + ' tinggal ' + b.stok + (b.satuan ? ' ' + b.satuan : '') + '. Minta admin memperbarui stok, atau lakukan opname.');
    b.stok = Number(b.stok) - kurang[b.id];
  });
  setAtur_('gym.barang', daftar);
  tambahBaris_('Gym_Penjualan', baris);
  var total = baris.reduce(function (a, b) { return a + Number(b.total); }, 0);
  catat_(sesi, 'GYM_JUAL', baris.map(function (b) { return b.jumlah + ' ' + b.nama + (b.alasanHarga ? ' @' + rp_(Number(b.harga)) + ' (normal ' + rp_(Number(b.hargaNormal)) + ')' : ''); }).join(', ').slice(0, 220) +
    ' = ' + rp_(total) + (metode === 'tf' ? ' (transfer)' : '') + (adaKhusus ? '. Harga khusus: ' + alasanJual : ''));
  return { nota: nota, total: total };
}

/**
 * Ubah penjualan minuman: kurangi jumlah (sampai 0 = barang itu batal dibeli) dan/atau ganti cara bayar.
 * Stok dikembalikan sebanyak yang dikurangi (per kemasan: dikali isinya). Harga dan modal tetap seperti saat dijual;
 * menambah barang dicatat sebagai penjualan baru. Aturan sama dengan hapus: belum ikut tutup kasir, staff hanya
 * penjualannya sendiri hari ini, admin menulis alasan untuk penjualan orang lain atau hari sebelumnya.
 */
function aksiGymUbahJual_(d, sesi) {
  sesiGym_(sesi);
  var rows = barisCocok_('Gym_Penjualan', 'nota', function (v) { return v === String(d.nota); });
  if (!rows.length) throw tolak_('Penjualan tidak ditemukan. Muat ulang halaman.');
  if (rows.some(function (j) { return j.tutup && j.tutup !== '-'; })) throw tolak_('Penjualan ini sudah ikut tutup kasir gym. Admin bisa membuka ulang tutup kasir terakhir.');
  var sendiri = rows[0].oleh === sesi.u && rows[0].tanggal === hariIni_();
  if (!adminRole_(sesi) && !sendiri) throw tolak_('Penjualan ini hanya bisa diubah admin.', 'AKSES');
  var metode = cekPilihan_(d.metode || rows[0].metode, ['tunai', 'tf'], 'Cara bayar');
  var baru = d.jumlah && typeof d.jumlah === 'object' ? d.jumlah : {}, daftar = aturGym_('barang');
  var tetap = [], batal = [], ket = [], kembali = {};
  rows.forEach(function (j) {
    var lama = Number(j.jumlah), n = baru[j.id] === undefined ? lama : cekUang_(baru[j.id], 'Jumlah ' + j.nama, true);
    if (n > lama) throw tolak_('Jumlah ' + j.nama + ' hanya bisa dikurangi. Kalau pembeli menambah, catat sebagai penjualan baru.');
    if (n < lama) { kembali[j.item] = (kembali[j.item] || 0) + (lama - n) * (Number(j.isi) || 1); ket.push(j.nama + ' ' + lama + ' > ' + n); }
    if (n === 0) { batal.push(j); return; }
    j.jumlah = String(n); j.total = String(Number(j.harga) * n);
    tetap.push(j);
  });
  var gantiBayar = metode !== rows[0].metode;
  if (!ket.length && !gantiBayar) throw tolak_('Tidak ada yang diubah.');
  var alasan = alasanAdmin_(d, sesi, sendiri);
  tetap.forEach(function (j) { j.metode = metode; j.tutup = metode === 'tunai' ? '' : '-'; }); // tunai menunggu tutup kasir gym
  daftar.forEach(function (b) { if (kembali[b.id] && b.pakaiStok !== false) b.stok = Number(b.stok) + kembali[b.id]; });
  if (Object.keys(kembali).length) setAtur_('gym.barang', daftar);
  if (tetap.length) ubahBanyak_('Gym_Penjualan', tetap);
  if (batal.length) hapusBaris_('Gym_Penjualan', batal);
  var total = tetap.reduce(function (a, j) { return a + Number(j.total); }, 0);
  catat_(sesi, 'GYM_UBAH_JUAL', (ket.join(', ') + (gantiBayar ? (ket.length ? '; ' : '') + 'cara bayar ' + (metode === 'tf' ? 'transfer' : 'tunai') : '')).slice(0, 200) +
    ', total jadi ' + rp_(total) + ', dicatat ' + rows[0].olehNama + ' ' + rows[0].tanggal + alasan);
  return { nota: d.nota, total: total, batal: !tetap.length };
}

function aksiGymHapusJual_(d, sesi) {
  sesiGym_(sesi);
  var rows = barisCocok_('Gym_Penjualan', 'nota', function (v) { return v === String(d.nota); });
  if (!rows.length) throw tolak_('Penjualan tidak ditemukan.');
  if (rows[0].tutup && rows[0].tutup !== '-') throw tolak_('Penjualan ini sudah ikut tutup kasir gym. Admin bisa membuka ulang tutup kasir terakhir.');
  if (!adminRole_(sesi) && (rows[0].oleh !== sesi.u || rows[0].tanggal !== hariIni_())) throw tolak_('Penjualan ini hanya bisa dihapus admin.', 'AKSES');
  var alasan = alasanAdmin_(d, sesi, rows[0].oleh === sesi.u && rows[0].tanggal === hariIni_());
  var daftar = aturGym_('barang');
  rows.forEach(function (j) {
    var b = daftar.filter(function (y) { return y.id === j.item; })[0];
    if (b && b.pakaiStok !== false) b.stok = Number(b.stok) + Number(j.jumlah) * (Number(j.isi) || 1);
  });
  setAtur_('gym.barang', daftar);
  hapusBaris_('Gym_Penjualan', rows);
  catat_(sesi, 'GYM_HAPUS_JUAL', rows.map(function (j) { return j.jumlah + ' ' + j.nama; }).join(', ').slice(0, 200) + ', dicatat ' + rows[0].olehNama + ' ' + rows[0].tanggal + alasan);
  return {};
}

function aksiGymStok_(d, sesi) {
  sesiGym_(sesi);
  var h = lihatStok_(OPNAME_GYM, GYM_BAWAAN.barang);
  return { barang: h.barang, opname: h.opname };
}

function aksiGymOpname_(d, sesi) { sesiGym_(sesi); return opnameStok_(OPNAME_GYM, GYM_BAWAAN.barang, d, sesi); }

// ---------- Rekap dan riwayat ----------

function rekapGym_(kunjungan, jual) {
  var a = { tamu: 0, paket: 0, pendapatanTunai: 0, pendapatanTf: 0, minumanTunai: 0, minumanTf: 0, belum: 0, belumJumlah: 0, bonusHari: 0 };
  Object.keys(GYM_KATEGORI).forEach(function (k) { a['tamu_' + k] = 0; });
  kunjungan.forEach(function (k) {
    if (k.memberId) a.paket++; else { a.tamu++; a['tamu_' + k.kategori] = (a['tamu_' + k.kategori] || 0) + 1; }
    a.bonusHari += Number(k.bonus) || 0;
    if (k.status === 'mitra') { a.tagihanMitra = (a.tagihanMitra || 0) + Number(k.harga); a.tagihanMitraJumlah = (a.tagihanMitraJumlah || 0) + 1; return; } // menunggu dibayar mitra
    if (k.status !== 'lunas') { a.belum += Number(k.harga); a.belumJumlah++; return; }
    if (k.metode === 'tf') a.pendapatanTf += Number(k.harga); else a.pendapatanTunai += Number(k.harga);
    if (Number(k.bagianMitra)) a.bagianMitra = (a.bagianMitra || 0) + Number(k.bagianMitra); // paket bersama: bagian mitra (utang kita)
    if (k.mitra && !Number(k.bagianMitra)) a.dariMitra = (a.dariMitra || 0) + Number(k.harga); // tamu mitra yang sudah dibayar mitra
  });
  // Modal minuman: yang tersimpan saat terjual; kalau waktu itu belum diisi, pakai modal sekarang
  var modalKini = {};
  if (jual.length) aturGym_('barang').forEach(function (b) { modalKini[b.id] = Number(b.modal) || 0; });
  a.minumanModal = 0; a.minumanTanpaModal = 0;
  jual.forEach(function (j) {
    if (j.metode === 'tf') a.minumanTf += Number(j.total); else a.minumanTunai += Number(j.total);
    var m = j.modal !== '' && j.modal !== undefined ? Number(j.modal) : (modalKini[j.item] || 0) * (Number(j.isi) || 1);
    if (!m) a.minumanTanpaModal += Number(j.jumlah);
    a.minumanModal += m * Number(j.jumlah);
  });
  a.minumanLaba = a.minumanTunai + a.minumanTf - a.minumanModal;
  a.total = a.pendapatanTunai + a.pendapatanTf + a.minumanTunai + a.minumanTf;
  return a;
}

REKAP_ULANG.gym = function (bulan, ss) {
  // Arsip + baris bulan itu yang masih di database utama (belum bayar, atau tunai yang belum ikut tutup kasir).
  // Saat diarsip, baris yang baru diarsip masih ada di keduanya, jadi disaring per id.
  var gabung = function (t) {
    var ada = {};
    return bacaTabel_(t, ss).concat(bacaTabel_(t)).filter(function (r) { if (r.tanggal.slice(0, 7) !== bulan || ada[r.id]) return false; ada[r.id] = true; return true; });
  };
  return rekapGym_(gabung('Gym_Kunjungan'), gabung('Gym_Penjualan'));
};
SETELAH_ARSIP.push(function (bulan, ss) { simpanRekap_(bulan, 'gym', REKAP_ULANG.gym(bulan, ss)); });

/**
 * Pelunasan belakangan (tamu belum bayar, atau tamu mitra yang dibayar mitra) untuk kunjungan di bulan yang sudah diarsip:
 * rekap gym bulan itu dihitung ulang saat itu juga (arsip + database utama), supaya grafik dan rekap tahunan langsung benar,
 * tidak menunggu arsip bulan berikutnya.
 */
function segarkanRekapGymArsip_(kunjungan) {
  var bulan = {};
  kunjungan.forEach(function (k) { bulan[String(k.tanggal).slice(0, 7)] = true; });
  var idx = bacaTabel_('Arsip_Index');
  Object.keys(bulan).forEach(function (b) {
    var x = idx.filter(function (r) { return r.bulan === b; })[0];
    if (x) simpanRekap_(b, 'gym', REKAP_ULANG.gym(b, bukaSS_(x.fileId)));
  });
}

/** Kunjungan dan penjualan satu bulan: arsip bulan itu (kalau ada) + database utama. */
function dataGymBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null;
  var ambil = function (t) {
    var dariArsip = ss && ss.getSheetByName(t) ? bacaTabel_(t, ss) : [];
    return dariArsip.concat(bacaTabel_(t)).filter(function (r) { return r.tanggal.slice(0, 7) === bulan; });
  };
  return { k: ambil('Gym_Kunjungan'), j: ambil('Gym_Penjualan'), arsip: !!idx };
}

function aksiGymRiwayat_(d, sesi) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var data = dataGymBulan_(bulan), k = data.k, j = data.j, idx = data.arsip, hari = {}, kini = hariIni_();
  var hariKe = function (t) { return hari[t] = hari[t] || { tanggal: t, tamu: 0, paket: 0, total: 0, belum: 0, kunjungan: [], penjualan: [] }; };
  k.forEach(function (x) {
    var h = hariKe(x.tanggal);
    if (x.memberId) h.paket++; else h.tamu++;
    if (x.status === 'lunas') h.total += Number(x.harga); else if (x.status === 'mitra') h.mitra = (h.mitra || 0) + Number(x.harga); else h.belum += Number(x.harga);
    h.kunjungan.push(publikKunjungan_(x, sesi, kini));
  });
  j.forEach(function (x) {
    var h = hariKe(x.tanggal);
    h.total += Number(x.total);
    h.penjualan.push({ nama: x.nama, jumlah: Number(x.jumlah), total: Number(x.total), metode: x.metode, olehNama: x.olehNama, dibuat: x.dibuat });
  });
  return { bulan: bulan, arsip: !!idx, kategori: GYM_KATEGORI, rekap: rekapGym_(k, j),
    hari: Object.keys(hari).sort().reverse().map(function (t) { return hari[t]; }) };
}

// ---------- Pengaturan (admin) ----------

function aksiGymAtur_() { return { paket: aturGym_('paket'), barang: aturGym_('barang'), kategori: GYM_KATEGORI, jamTutup: jamTutup_('gym'), terakhir: terakhirGym_(), mitra: mitraGym_() }; }

/** Stok minuman gym bertambah/berkurang dari luar kasir minuman (minuman dari toko, atau dibeli dengan kas gym). */
function ubahStokGym_(perubahan) {
  var ids = Object.keys(perubahan).filter(function (id) { return perubahan[id]; });
  if (!ids.length) return;
  var daftar = aturGym_('barang');
  ids.forEach(function (id) {
    var b = daftar.filter(function (x) { return x.id === id; })[0];
    if (!b) throw tolak_('Minuman gym tidak ada.');
    if (b.pakaiStok === false) return;
    var stok = Number(b.stok) + perubahan[id];
    if (stok < 0) throw tolak_('Stok ' + b.nama + ' di gym tinggal ' + b.stok + ', jadi catatan ini tidak bisa dikurangi atau dihapus. Lakukan opname stok gym dulu.');
    b.stok = stok;
  });
  setAtur_('gym.barang', daftar);
}
function minumanGym_(id) {
  var b = aturGym_('barang').filter(function (x) { return x.id === String(id) && x.pakaiStok !== false; })[0];
  if (!b) throw tolak_('Pilih minuman gym.');
  return b;
}
function daftarMinumanGym_() {
  return aturGym_('barang').filter(function (b) { return b.pakaiStok !== false; }).map(function (b) { return { id: b.id, nama: b.nama, modal: Number(b.modal) || 0, stok: Number(b.stok), satuan: b.satuan || '' }; });
}

function aksiGymSimpanAtur_(d, sesi) {
  var ubah = [];
  if (d.jamTutup !== undefined) simpanJamTutup_('gym', d.jamTutup, ubah);
  // Modal kembalian di laci gym saat mulai memakai aplikasi (sama seperti uang kasir awal toko): hanya sebelum tutup kasir gym pertama
  if (d.uangAwal !== undefined && d.uangAwal !== '' && d.uangAwal !== null) {
    var akhir = terakhirGym_();
    if (akhir.id) throw tolak_('Uang laci awal hanya bisa diisi sebelum tutup kasir gym pertama.');
    akhir.sisa = cekUang_(d.uangAwal, 'Uang laci awal', true);
    setAtur_('gym.terakhir', akhir);
    ubah.push('uang laci gym awal ' + rp_(akhir.sisa));
  }
  if (d.paket) {
    if (!Array.isArray(d.paket) || !d.paket.length || d.paket.length > 20) throw tolak_('Daftar paket tidak valid.');
    var lama = aturGym_('paket');
    var baru = d.paket.map(function (x) {
      var nama = cekTeks_(x.nama, 'Nama paket', 40, true), jenis = cekPilihan_(x.jenis, ['hari', 'bulan'], 'Satuan lama ' + nama);
      var n = cekUang_(x.n, 'Lama ' + nama);
      if (n > (jenis === 'hari' ? 366 : 12)) throw tolak_('Lama ' + nama + ' terlalu panjang.');
      var harga = {};
      Object.keys(GYM_KATEGORI).forEach(function (kt) { harga[kt] = cekUang_(x.harga && x.harga[kt], 'Harga ' + nama + ' ' + GYM_KATEGORI[kt]); });
      var ada = lama.filter(function (y) { return y.id === x.id; })[0];
      if (!ada) ubah.push('paket baru ' + nama);
      else if (JSON.stringify([ada.nama, ada.jenis, ada.n, ada.harga]) !== JSON.stringify([nama, jenis, n, harga])) ubah.push('paket ' + nama);
      return { id: ada ? ada.id : 'p' + acakHex_().slice(0, 8), nama: nama, jenis: jenis, n: n, harga: harga };
    });
    if (!baru.some(satuHari_)) throw tolak_('Harus ada satu paket 1 hari untuk tamu harian.');
    if (!baru.some(function (x) { return !satuHari_(x); })) throw tolak_('Harus ada minimal satu paket member.');
    // Paket yang dihapus: tidak boleh masih dipakai paket bersama mitra
    lama.forEach(function (x) {
      if (baru.some(function (y) { return y.id === x.id; })) return;
      ubah.push('hapus paket ' + x.nama);
      var m = mitraGym_().filter(function (mt) { return (mt.paket || []).some(function (b) { return b.paket === x.id; }); });
      if (m.length) throw tolak_(x.nama + ' dipakai paket bersama ' + m.map(function (mt) { return mt.nama; }).join(', ') + '. Ganti dulu di tab Mitra.');
    });
    setAtur_('gym.paket', baru);
  }
  if (d.barang) setAtur_('gym.barang', aturBarang_(aturGym_('barang'), d.barang, 'barang', ubah));
  if (d.mitra) setAtur_('gym.mitra', cekDaftarMitra_(d.mitra, ubah));
  catat_(sesi, 'GYM_PENGATURAN', ubah.join(', ').slice(0, 300) || 'tanpa perubahan');
  return {};
}

// ================= Mitra.gs =================
/**
 * MITRA GYM (kerja sama dengan usaha lain, tidak terikat ke satu perusahaan)
 * Daftar mitra diatur admin di Pengaturan Gym. Setiap mitra boleh punya:
 *  - Pola 1, TAMU MITRA: mitra membayar kita per kunjungan tamunya (misalnya hostel Rp40.000/orang/hari). Kunjungan dicatat dengan
 *    status 'mitra': tidak masuk laci dan belum pendapatan; menjadi lunas saat mitra membayar (Terima pembayaran di halaman Mitra Gym).
 *  - Pola 2, PAKET BERSAMA: kita menjual paket gym + layanan mitra (misalnya + akses sasana tinju) dengan harga sendiri; pelanggan
 *    membayar kita seperti biasa, dan BAGIAN MITRA menjadi utang kita ke mitra (mengurangi laba gym) sampai dibayarkan.
 * Buku mitra (Gym_Mitra, tidak diarsip): bagian mitra per penjualan paket bersama, pembayaran dari mitra, dan pembayaran ke mitra.
 */

function mitraGym_() { return aturGym_('mitra') || []; }
function cariMitra_(id, harusAktif) {
  var m = mitraGym_().filter(function (x) { return x.id === String(id || ''); })[0];
  if (!m) throw tolak_('Mitra tidak ditemukan. Muat ulang halaman.');
  if (harusAktif && m.aktif === false) throw tolak_('Kerja sama dengan ' + m.nama + ' sedang tidak aktif.');
  return m;
}
/** Mitra yang aktif, untuk Kasir Gym dan formulir member. */
function mitraAktif_() {
  return mitraGym_().filter(function (m) { return m.aktif !== false; }).map(function (m) {
    return { id: m.id, nama: m.nama, tarifTamu: Number(m.tarifTamu) || 0, paket: (m.paket || []).map(function (b) { return { id: b.id, nama: b.nama, paket: b.paket, harga: Number(b.harga), bagian: Number(b.bagian) }; }) };
  });
}

/** Periksa daftar mitra dari Pengaturan Gym. Mitra yang sudah punya catatan tidak boleh dihapus (nonaktifkan saja). */
function cekDaftarMitra_(daftar, ubah) {
  if (!Array.isArray(daftar) || daftar.length > 30) throw tolak_('Daftar mitra tidak valid (paling banyak 30).');
  var lama = mitraGym_(), paketGym = aturGym_('paket'), nama = {};
  var baru = daftar.map(function (x) {
    var n = cekTeks_(x.nama, 'Nama mitra', 40, true), k = n.toLowerCase();
    if (nama[k]) throw tolak_('Nama mitra ' + n + ' dobel.');
    nama[k] = true;
    var ada = lama.filter(function (y) { return y.id === x.id; })[0];
    if (!Array.isArray(x.paket || []) || (x.paket || []).length > 10) throw tolak_('Paket bersama ' + n + ' paling banyak 10.');
    var namaB = {};
    var paket = (x.paket || []).map(function (b) {
      var nb = cekTeks_(b.nama, 'Nama paket bersama', 50, true);
      if (namaB[nb.toLowerCase()]) throw tolak_('Paket bersama ' + nb + ' dobel.');
      namaB[nb.toLowerCase()] = true;
      var p = paketGym.filter(function (q) { return q.id === String(b.paket); })[0];
      if (!p || satuHari_(p)) throw tolak_('Pilih paket member untuk ' + nb + '.');
      var harga = cekUang_(b.harga, 'Harga ' + nb), bagian = cekUang_(b.bagian || 0, 'Bagian mitra ' + nb, true);
      if (bagian > harga) throw tolak_('Bagian mitra ' + nb + ' tidak boleh lebih dari harganya.');
      var lamaB = ada && (ada.paket || []).filter(function (y) { return y.id === b.id; })[0];
      return { id: lamaB ? lamaB.id : 'b' + acakHex_().slice(0, 8), nama: nb, paket: p.id, harga: harga, bagian: bagian };
    });
    var m = { id: ada ? ada.id : 'm' + acakHex_().slice(0, 8), nama: n, kontak: cekTeks_(x.kontak, 'Kontak ' + n, 60), perjanjian: cekTeks_(x.perjanjian, 'Isi perjanjian ' + n, 300),
      aktif: x.aktif !== false, tarifTamu: cekUang_(x.tarifTamu || 0, 'Tarif tamu ' + n, true), paket: paket };
    if (!ada) ubah.push('mitra baru ' + n);
    else if (JSON.stringify([ada.nama, ada.kontak, ada.perjanjian, ada.aktif, ada.tarifTamu, ada.paket]) !== JSON.stringify([m.nama, m.kontak, m.perjanjian, m.aktif, m.tarifTamu, m.paket])) ubah.push('mitra ' + n);
    return m;
  });
  // Mitra yang hilang dari daftar: hanya kalau belum pernah dipakai
  var dipakai = {};
  bacaTabel_('Gym_Mitra').forEach(function (r) { dipakai[r.mitra] = true; });
  barisCocok_('Gym_Kunjungan', 'mitra', function (v) { return v !== ''; }).forEach(function (r) { dipakai[r.mitra] = true; });
  lama.forEach(function (m) {
    if (!baru.some(function (b) { return b.id === m.id; }) && dipakai[m.id]) throw tolak_(m.nama + ' sudah punya catatan, jadi tidak bisa dihapus. Matikan "Aktif" saja.');
  });
  return baru;
}

/** Baris "bagian mitra" di buku mitra mengikuti penjualan paket bersama (dibuat, diubah, atau dihapus bersama catatannya). */
function sinkronBagianMitra_(k, sesi, hapus) {
  var ada = barisCocok_('Gym_Mitra', 'kunjungan', function (v) { return v === k.id; }).filter(function (x) { return x.jenis === 'bagian'; })[0];
  var n = hapus ? 0 : Number(k.bagianMitra) || 0;
  if (!n) { if (ada) hapusBaris_('Gym_Mitra', [ada]); return; }
  var r = ada || { id: 'Q' + Date.now().toString(36) + acakHex_().slice(0, 6), jenis: 'bagian', kunjungan: k.id, metode: '', catatan: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  r.mitra = k.mitra; r.mitraNama = k.mitraNama; r.tanggal = k.tanggal; r.jumlah = String(n); r.nama = k.nama + ' · ' + k.paketNama;
  if (ada) ubahBaris_('Gym_Mitra', r); else tambahBaris_('Gym_Mitra', [r]);
}

function publikBukuMitra_(r) {
  return { id: r.id, tanggal: r.tanggal, jenis: r.jenis, jumlah: Number(r.jumlah), nama: r.nama, metode: r.metode, catatan: r.catatan, olehNama: r.olehNama };
}

/** Halaman Mitra Gym (admin): tagihan tamu mitra, bagian mitra yang belum dibayar, dan riwayat buku mitra. */
function aksiGymMitra_(d, sesi) {
  sesiGym_(sesi);
  var buku = bacaTabel_('Gym_Mitra'), tamu = barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'mitra'; });
  var jml = function (a, jenis) { return a.filter(function (x) { return x.jenis === jenis; }).reduce(function (s, x) { return s + Number(x.jumlah); }, 0); };
  return {
    hariIni: hariIni_(), paketGym: aturGym_('paket').filter(function (p) { return !satuHari_(p); }).map(function (p) { return { id: p.id, nama: p.nama }; }),
    mitra: mitraGym_().map(function (m) {
      var t = tamu.filter(function (k) { return k.mitra === m.id; }).sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : 1; });
      var bk = buku.filter(function (x) { return x.mitra === m.id; });
      var bagian = jml(bk, 'bagian'), keluar = jml(bk, 'bayar_keluar');
      return { id: m.id, nama: m.nama, kontak: m.kontak, perjanjian: m.perjanjian, aktif: m.aktif !== false, tarifTamu: Number(m.tarifTamu) || 0, paket: m.paket || [],
        tagihan: t.map(function (k) { return { id: k.id, tanggal: k.tanggal, nama: k.nama, kategoriNama: GYM_KATEGORI[k.kategori] || k.kategori, harga: Number(k.harga), catatan: k.catatan }; }),
        totalTagihan: t.reduce(function (s, k) { return s + Number(k.harga); }, 0), diterima: jml(bk, 'bayar_masuk'),
        bagian: bagian, dibayarKeMitra: keluar, utang: bagian - keluar,
        riwayat: bk.slice(-40).reverse().map(publikBukuMitra_) };
    })
  };
}

/** Mitra membayar tagihan tamunya (semua kunjungan sampai tanggal tertentu). Kunjungan menjadi lunas; tunai masuk tutup kasir gym hari ini. */
function aksiGymMitraTerima_(d, sesi) {
  sesiGym_(sesi);
  var m = cariMitra_(d.mitra), hari = hariIni_(), sampai = cekTanggal_(d.sampai || hari, 'Sampai tanggal');
  var rows = barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'mitra'; }).filter(function (k) { return k.mitra === m.id && k.tanggal <= sampai; });
  if (!rows.length) throw tolak_('Tidak ada tagihan ' + m.nama + ' sampai tanggal itu.');
  var total = rows.reduce(function (s, k) { return s + Number(k.harga); }, 0);
  if (Number(d.jumlah) !== total) throw tolak_('Tagihan ' + m.nama + ' berubah: sekarang ' + rp_(total) + ' (' + rows.length + ' kunjungan). Periksa lagi.', 'BERUBAH');
  var metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'), kini = sekarangIso_();
  rows.forEach(function (k) { k.status = 'lunas'; k.metode = metode; k.dibayar = hari; k.tutup = metode === 'tunai' ? '' : '-'; k.diubah = kini; });
  ubahBanyak_('Gym_Kunjungan', rows);
  segarkanRekapGymArsip_(rows); // kunjungan bulan yang sudah diarsip: rekapnya langsung benar
  tambahBaris_('Gym_Mitra', [{ id: 'Q' + Date.now().toString(36) + acakHex_().slice(0, 6), mitra: m.id, mitraNama: m.nama, tanggal: hari, jenis: 'bayar_masuk', jumlah: String(total),
    kunjungan: '', nama: rows.length + ' kunjungan s.d. ' + sampai, metode: metode, catatan: cekTeks_(d.catatan, 'Catatan', 200), oleh: sesi.u, olehNama: sesi.n, dibuat: kini }]);
  catat_(sesi, 'GYM_MITRA_TERIMA', m.nama + ': ' + rows.length + ' kunjungan s.d. ' + sampai + ' = ' + rp_(total) + (metode === 'tf' ? ' (transfer)' : ' (tunai, masuk laci gym)'));
  return { jumlah: total, kunjungan: rows.length };
}

/** Kita membayar bagian mitra dari paket bersama (di luar laci: transfer atau tunai oleh pemilik). */
function aksiGymMitraBayar_(d, sesi) {
  sesiGym_(sesi);
  var m = cariMitra_(d.mitra), buku = bacaTabel_('Gym_Mitra').filter(function (x) { return x.mitra === m.id; });
  var jml = function (jenis) { return buku.filter(function (x) { return x.jenis === jenis; }).reduce(function (s, x) { return s + Number(x.jumlah); }, 0); };
  var utang = jml('bagian') - jml('bayar_keluar'), n = cekUang_(d.jumlah, 'Jumlah');
  if (n > utang) throw tolak_('Lebih besar dari bagian ' + m.nama + ' yang belum dibayar (' + rp_(utang) + ').');
  var metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
  tambahBaris_('Gym_Mitra', [{ id: 'Q' + Date.now().toString(36) + acakHex_().slice(0, 6), mitra: m.id, mitraNama: m.nama, tanggal: hariIni_(), jenis: 'bayar_keluar', jumlah: String(n),
    kunjungan: '', nama: 'Pembayaran bagian mitra', metode: metode, catatan: cekTeks_(d.catatan, 'Catatan', 200), oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() }]);
  catat_(sesi, 'GYM_MITRA_BAYAR', m.nama + ': ' + rp_(n) + (metode === 'tf' ? ' (transfer)' : ' (tunai)') + ', sisa ' + rp_(utang - n));
  return { sisa: utang - n };
}

// ================= Homestay.gs =================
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

// ================= Rental.gs =================
/**
 * RENTAL MOTOR (bagian homestay, menu sendiri)
 * Daftar motor diatur admin di Pengaturan Homestay: nama, plat, harga per hari. Motor dipakai bersama:
 * bisa disewa tamu homestay lokasi toko maupun gym, dan diurus staff homestay mana pun.
 * Penyewa tamu homestay: biasanya bayar langsung (grup rental sendiri 'M...', kolom tamu = grup tamunya, uang masuk laci saat dibayar);
 * bisa juga ditagihkan ke kamar (grup tamu: biaya masuk tagihan menginapnya).
 * Penyewa luar: rental punya grup sendiri ('M...'); pembayarannya masuk Hs_Bayar dan ikut tutup kasir lokasi itu.
 */

var RENTAL_STATUS = { sewa: 'Disewa', selesai: 'Sudah kembali', batal: 'Batal' };

function motorSemua_() { return aturHs_('motor'); }
function motorHs_() { return motorSemua_(); }
/** Rental hanya untuk yang memegang homestay (lokasi mana pun). */
function sesiRental_(sesi) {
  sesiHs_(sesi);
  if (!_lokasiHs.length) throw tolak_('Lokasi homestay akun Anda belum diatur. Minta superadmin mengaturnya di Kelola Akun.', 'AKSES');
}
/** Laci tempat uang rental diterima: laci lokasi staff yang menerima (kalau memegang dua, lokasi rentalnya). */
function laciTerima_(sesi, r) {
  var l = lokasiLaciSesi_(sesi).filter(function (x) { return _lokasiHs.indexOf(x) !== -1; });
  if (!l.length) l = _lokasiHs;
  return l.indexOf(r.lokasi) !== -1 ? r.lokasi : l[0];
}
function hariSewa_(mulai, sampai) { return Math.max(1, malam_(mulai, sampai)); }
function totalRental_(r) {
  if (r.status === 'batal') return 0;
  return hariSewa_(r.mulai, r.kembali || r.sampai) * Number(r.harga) + (Number(r.biayaLain) || 0);
}
function cariRental_(id) {
  var r = cariId_('Hs_Rental', id);
  if (!r) throw tolak_('Data rental tidak ditemukan. Mungkin sudah diarsip.');
  return r;
}
var tamuRental_ = function (r) { return r.grup && r.grup.charAt(0) === 'G'; }; // ditagihkan ke kamar tamu homestay

function publikRental_(r, bayar, hari, semua) {
  // Penyewa luar: satu grup bisa berisi beberapa motor (setelah ganti motor); sisa dihitung per grup
  var luar = !tamuRental_(r), dibayar = luar ? bayar.filter(function (b) { return b.grup === r.grup; }).reduce(function (a, b) { return a + Number(b.jumlah); }, 0) : 0;
  var total = totalRental_(r), grup = (semua || [r]).filter(function (x) { return x.grup === r.grup; });
  var totalGrup = grup.reduce(function (a, x) { return a + totalRental_(x); }, 0);
  return { id: r.id, grup: r.grup, motor: r.motor, motorNama: r.motorNama, plat: r.plat, lokasi: r.lokasi, penyewa: r.penyewa, hp: r.hp, asal: r.asal,
    jaminan: r.jaminan, mulai: r.mulai, sampai: r.sampai, kembali: r.kembali, harga: Number(r.harga), hargaNormal: Number(r.hargaNormal), alasanHarga: r.alasanHarga,
    biayaLain: Number(r.biayaLain) || 0, ketBiayaLain: r.ketBiayaLain, hari: hariSewa_(r.mulai, r.kembali || r.sampai), total: total, status: r.status, catatan: r.catatan,
    ditagihkanKamar: !luar, tamuGrup: r.tamu || '', dibayar: dibayar, totalGrup: totalGrup, jumlahMotor: grup.length, sisa: luar ? totalGrup - dibayar : 0, telat: r.status === 'sewa' && r.sampai < hari, jatuhTempo: r.status === 'sewa' && r.sampai === hari,
    riwayat: (function () { try { return JSON.parse(r.riwayat || '[]'); } catch (e) { return []; } })(), olehNama: r.olehNama, dibuat: r.dibuat };
}

function aksiRentalPapan_(d, sesi) {
  sesiRental_(sesi);
  var hari = hariIni_(), batas = geserHari_(hari, -30), semua = bacaTabel_('Hs_Rental'), bayar = bacaTabel_('Hs_Bayar');
  var rows = semua.filter(function (r) { return r.status === 'sewa' || (r.kembali || r.mulai) >= batas; });
  // Motor dipakai bersama: tamu homestay kedua lokasi bisa menyewa (hanya nama dan kamar yang ditampilkan)
  var kamar = {};
  aturHs_('kamar').forEach(function (k) { kamar[k.id] = { nama: k.nama, lokasi: lokasiKamar_(k) }; });
  return {
    hariIni: hari, lokasi: _lokasiHs, namaLokasi: HS_LOKASI,
    motor: motorHs_().map(function (m) { return { id: m.id, nama: m.nama, plat: m.plat, harga: Number(m.harga), aktif: m.aktif !== false }; }),
    rental: (function () {
      // Rental tamu homestay ditagihkan ke kamar: sertakan sisa tagihan kamarnya (bukan "lunas" palsu)
      var res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), sisa = {};
      return rows.map(function (r) {
        var p = publikRental_(r, bayar, hari, semua);
        if (p.ditagihkanKamar) {
          if (sisa[r.grup] === undefined) sisa[r.grup] = infoGrup_(r.grup, res, tambah, bayar, semua).sisa;
          p.sisaKamar = sisa[r.grup];
        }
        return p;
      }).reverse();
    })(),
    tamu: bacaTabel_('Hs_Reservasi').filter(function (r) { return kamar[r.kamar] && (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= hari)); })
      .map(function (r) { return { grup: r.grup, tamu: r.tamu, asal: r.asal, kamar: kamar[r.kamar].nama, lokasi: kamar[r.kamar].lokasi }; })
  };
}

function aksiRentalSimpan_(d, sesi) {
  sesiRental_(sesi);
  var hari = hariIni_(), lama = d.id ? cariRental_(d.id) : null, semua = bacaTabel_('Hs_Rental');
  if (lama && lama.status !== 'sewa') throw tolak_('Rental yang sudah selesai atau batal tidak bisa diubah.');
  var m = motorHs_().filter(function (x) { return x.id === String(d.motor) && x.aktif !== false; })[0];
  if (!m) throw tolak_('Pilih motor.');
  if (semua.some(function (r) { return r.motor === m.id && r.status === 'sewa' && (!lama || r.id !== lama.id); })) throw tolak_(m.nama + ' ' + m.plat + ' sedang disewa. Pilih motor lain.');
  var mulai = cekTanggal_(d.mulai || hari, 'Tanggal ambil'), sampai = cekTanggal_(d.sampai, 'Rencana kembali');
  if (sampai <= mulai) throw tolak_('Rencana kembali harus setelah tanggal ambil.');
  cekBukanArsip_(mulai, 'Tanggal ambil', lama ? lama.mulai : null);
  if (malam_(mulai, sampai) > 90) throw tolak_('Paling lama 90 hari dalam satu rental.');
  if (!lama && !adminRole_(sesi) && (mulai < geserHari_(hari, -1) || mulai > geserHari_(hari, 30))) throw tolak_('Tanggal ambil paling lama kemarin dan paling jauh 30 hari lagi.');
  // Harga motor dipakai sebagai patokan; boleh didiskon (atau dinaikkan) asal alasannya ditulis
  var patokan = Number(m.harga), harga = d.harga !== undefined && d.harga !== '' ? cekUang_(d.harga, 'Harga per hari') : patokan;
  if (!harga) throw tolak_('Isi harga per hari. Harga ' + m.nama + ' belum diatur.');
  var alasanHarga = harga !== patokan ? cekTeks_(d.alasanHarga, 'Alasan diskon / harga khusus', 100, true) : '';
  var r = lama || { id: 'V' + Date.now().toString(36) + acakHex_().slice(0, 6), status: 'sewa', kembali: '', biayaLain: '0', ketBiayaLain: '', riwayat: '', arsip: '',
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
  var sebelum = lama ? [lama.motorNama, lama.plat, lama.mulai, lama.sampai, lama.harga].join(' ') : '';
  r.motor = m.id; r.motorNama = m.nama; r.plat = m.plat;
  r.mulai = mulai; r.sampai = sampai; r.harga = String(harga); r.hargaNormal = String(patokan); r.alasanHarga = alasanHarga;
  r.jaminan = cekTeks_(d.jaminan, 'Jaminan', 60); r.catatan = cekTeks_(d.catatan, 'Catatan', 200);
  if (!lama) {
    if (d.grup) {
      // Tamu homestay (lokasi mana pun); rental tercatat di lokasi tamu
      var seg = bacaTabel_('Hs_Reservasi').filter(function (x) { return x.grup === String(d.grup) && (x.status === 'menginap' || x.status === 'pesan'); });
      if (!seg.length) throw tolak_('Tamu tidak ditemukan atau sudah check-out.');
      r.penyewa = seg[0].tamu; r.hp = seg[0].hp; r.asal = seg[0].asal; r.lokasi = lokasiGrup_(seg);
      // tagihan 'kamar': masuk tagihan menginap. 'langsung': dibayar sendiri seperti penyewa luar, tetap ditandai milik tamu ini
      var tagihan = cekPilihan_(d.tagihan || 'kamar', ['kamar', 'langsung'], 'Cara bayar rental');
      if (tagihan === 'kamar') r.grup = seg[0].grup;
      else { r.grup = 'M' + acakHex_().slice(0, 12); r.tamu = seg[0].grup; }
    } else {
      r.grup = 'M' + acakHex_().slice(0, 12);
      r.lokasi = _lokasiHs.length === 1 ? _lokasiHs[0] : cekPilihan_(d.lokasi || _lokasiHs[0], _lokasiHs, 'Lokasi');
      r.penyewa = cekTeks_(d.penyewa, 'Nama penyewa', 60, true); r.hp = cekTeks_(d.hp, 'Nomor HP', 25); r.asal = cekTeks_(d.asal, 'Asal / negara', 40);
      if (r.hp && !/^[0-9+ ()-]{6,25}$/.test(r.hp)) throw tolak_('Nomor HP tidak valid.');
    }
  } else if (!tamuRental_(r)) {
    r.penyewa = cekTeks_(d.penyewa, 'Nama penyewa', 60, true); r.hp = cekTeks_(d.hp, 'Nomor HP', 25); r.asal = cekTeks_(d.asal, 'Asal / negara', 40);
  }
  r.total = String(totalRental_(r));
  var bayarAwal = null;
  if (!lama && !tamuRental_(r) && d.bayar && Number(d.bayar.jumlah) > 0) {
    var jb = cekUang_(d.bayar.jumlah, 'Jumlah yang sudah dibayar');
    if (jb > Number(r.total)) throw tolak_('Jumlah yang sudah dibayar lebih besar dari total sewa (' + rp_(Number(r.total)) + ').');
    bayarAwal = buatBayarHs_(r.grup, jb, cekPilihan_(d.bayar.metode, ['tunai', 'tf'], 'Cara bayar'), 'Rental ' + r.motorNama + ' ' + r.plat, laciTerima_(sesi, r), sesi);
  }
  if (lama) { r.diubah = sekarangIso_(); catatRiwayat_(r, 'Diubah dari ' + sebelum, sesi); ubahBaris_('Hs_Rental', r); }
  else { catatRiwayat_(r, 'Disewa', sesi); tambahBaris_('Hs_Rental', [r]); }
  if (bayarAwal) tambahBaris_('Hs_Bayar', [bayarAwal]);
  perbaruiArsip_(r.grup);
  catat_(sesi, lama ? 'RENTAL_UBAH' : 'RENTAL_SEWA', r.penyewa + ': ' + r.motorNama + ' ' + r.plat + ' ' + mulai + ' s.d. ' + sampai + ' @' + rp_(harga) +
    (alasanHarga ? ' (patokan ' + rp_(patokan) + ': ' + alasanHarga + ')' : '') + (tamuRental_(r) ? ' (ditagihkan ke kamar)' : r.tamu ? ' (tamu homestay, bayar langsung)' : '') + (lama ? ' (sebelumnya ' + sebelum + ')' : '') +
    (bayarAwal ? ', dibayar ' + rp_(Number(bayarAwal.jumlah)) : ''));
  return { id: r.id, grup: r.grup };
}

function aksiRentalPerpanjang_(d, sesi) {
  sesiRental_(sesi);
  var r = cariRental_(d.id);
  if (r.status !== 'sewa') throw tolak_('Hanya rental yang sedang berjalan yang bisa diperpanjang.');
  var sampai = cekTanggal_(d.sampai, 'Rencana kembali baru');
  if (sampai <= r.sampai) throw tolak_('Tanggal baru harus setelah ' + r.sampai + '.');
  if (malam_(r.mulai, sampai) > 90) throw tolak_('Paling lama 90 hari dalam satu rental.');
  var dulu = r.sampai;
  r.sampai = sampai; r.total = String(totalRental_(r)); r.diubah = sekarangIso_();
  catatRiwayat_(r, 'Diperpanjang dari ' + dulu + ' ke ' + sampai, sesi);
  ubahBaris_('Hs_Rental', r);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'RENTAL_PERPANJANG', r.penyewa + ': ' + r.motorNama + ' ' + r.plat + ' sampai ' + sampai + ' (dulu ' + dulu + ')');
  return { total: Number(r.total) };
}

function aksiRentalKembali_(d, sesi) {
  sesiRental_(sesi);
  var r = cariRental_(d.id);
  if (r.status !== 'sewa') throw tolak_('Motor ini sudah dikembalikan.');
  var kembali = cekTanggal_(d.kembali || hariIni_(), 'Tanggal kembali');
  if (kembali < r.mulai) throw tolak_('Tanggal kembali tidak boleh sebelum tanggal ambil.');
  if (kembali > hariIni_()) throw tolak_('Tanggal kembali tidak boleh setelah hari ini.');
  var lain = cekUang_(d.biayaLain || 0, 'Biaya lain', true);
  r.kembali = kembali; r.biayaLain = String(lain); r.ketBiayaLain = cekTeks_(d.ketBiayaLain, 'Keterangan biaya lain', 100, lain > 0);
  r.status = 'selesai'; r.total = String(totalRental_(r)); r.diubah = sekarangIso_();
  catatRiwayat_(r, 'Kembali ' + kembali + (lain ? ', biaya lain ' + rp_(lain) + ' (' + r.ketBiayaLain + ')' : ''), sesi);
  ubahBaris_('Hs_Rental', r);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'RENTAL_KEMBALI', r.penyewa + ': ' + r.motorNama + ' ' + r.plat + ' kembali ' + kembali + ', ' + hariSewa_(r.mulai, kembali) + ' hari, total ' + rp_(Number(r.total)) +
    (lain ? ' (termasuk ' + r.ketBiayaLain + ' ' + rp_(lain) + ')' : ''));
  return publikRental_(r, bacaTabel_('Hs_Bayar'), hariIni_(), bacaTabel_('Hs_Rental'));
}

function aksiRentalBatal_(d, sesi) {
  sesiRental_(sesi);
  var r = cariRental_(d.id);
  if (r.status !== 'sewa') throw tolak_('Hanya rental yang sedang berjalan yang bisa dibatalkan.');
  if (!adminRole_(sesi) && (r.oleh !== sesi.u || r.dibuat.slice(0, 10) !== hariIni_())) throw tolak_('Rental ini hanya bisa dibatalkan admin.', 'AKSES');
  var dibayar = !tamuRental_(r) && bacaTabel_('Hs_Bayar').some(function (b) { return b.grup === r.grup; }) &&
    !bacaTabel_('Hs_Rental').some(function (x) { return x.grup === r.grup && x.id !== r.id && x.status !== 'batal'; });
  if (dibayar) throw tolak_('Rental ini sudah ada pembayarannya. Hapus dulu pembayarannya, atau catat sebagai sudah kembali.');
  var alasan = cekTeks_(d.alasan, 'Alasan batal', 100, true);
  r.status = 'batal'; r.total = '0'; r.diubah = sekarangIso_();
  catatRiwayat_(r, 'Batal: ' + alasan, sesi);
  ubahBaris_('Hs_Rental', r);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'RENTAL_BATAL', r.penyewa + ': ' + r.motorNama + ' ' + r.plat + '. Alasan: ' + alasan);
  return {};
}

/**
 * Ganti motor di tengah sewa (misalnya penyewa tidak nyaman). Hari sebelum tanggal ganti tetap dihitung di motor lama;
 * kalau gantinya di hari pertama, motornya saja yang diganti. Pembayaran dan tagihan tetap satu grup.
 */
function aksiRentalGanti_(d, sesi) {
  sesiRental_(sesi);
  var r = cariRental_(d.id), semua = bacaTabel_('Hs_Rental'), hari = hariIni_();
  if (r.status !== 'sewa') throw tolak_('Hanya rental yang sedang berjalan yang bisa ganti motor.');
  var mulai = cekBukanArsip_(cekTanggal_(d.mulai || hari, 'Tanggal ganti'), 'Tanggal ganti');
  if (mulai < r.mulai || mulai >= r.sampai) throw tolak_('Tanggal ganti harus di antara ' + r.mulai + ' dan sehari sebelum ' + r.sampai + '.');
  var m = motorHs_().filter(function (x) { return x.id === String(d.motor) && x.aktif !== false; })[0];
  if (!m || m.id === r.motor) throw tolak_('Pilih motor pengganti.');
  if (semua.some(function (x) { return x.motor === m.id && x.status === 'sewa'; })) throw tolak_(m.nama + ' ' + m.plat + ' sedang disewa. Pilih motor lain.');
  var alasan = cekTeks_(d.alasan, 'Alasan ganti motor', 100, true), dari = r.motorNama + ' ' + r.plat;
  var harga = d.hargaBaru ? Number(m.harga) : Number(r.harga);
  var alasanHarga = harga !== Number(m.harga) ? (d.hargaBaru ? '' : 'Ganti motor, harga tetap seperti ' + r.motorNama) : '';
  if (mulai === r.mulai) {
    r.motor = m.id; r.motorNama = m.nama; r.plat = m.plat; r.harga = String(harga); r.hargaNormal = String(m.harga); r.alasanHarga = alasanHarga || r.alasanHarga;
    r.total = String(totalRental_(r)); r.diubah = sekarangIso_();
    catatRiwayat_(r, 'Ganti motor dari ' + dari + ' ke ' + m.nama + ' ' + m.plat + ': ' + alasan, sesi);
    ubahBaris_('Hs_Rental', r);
  } else {
    var baru = { id: 'V' + Date.now().toString(36) + acakHex_().slice(0, 6), grup: r.grup, motor: m.id, motorNama: m.nama, plat: m.plat, lokasi: r.lokasi,
      penyewa: r.penyewa, hp: r.hp, asal: r.asal, jaminan: r.jaminan, mulai: mulai, sampai: r.sampai, kembali: '', harga: String(harga), hargaNormal: String(m.harga),
      alasanHarga: alasanHarga, biayaLain: '0', ketBiayaLain: '', total: '', status: 'sewa', catatan: 'Ganti dari ' + dari, riwayat: '', arsip: '',
      oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
    baru.total = String(totalRental_(baru));
    catatRiwayat_(baru, 'Ganti dari ' + dari + ': ' + alasan, sesi);
    r.kembali = mulai; r.status = 'selesai'; r.total = String(totalRental_(r)); r.diubah = sekarangIso_();
    catatRiwayat_(r, 'Diganti ke ' + m.nama + ' ' + m.plat + ' mulai ' + mulai + ': ' + alasan, sesi);
    ubahBaris_('Hs_Rental', r);
    tambahBaris_('Hs_Rental', [baru]);
  }
  perbaruiArsip_(r.grup);
  catat_(sesi, 'RENTAL_GANTI', r.penyewa + ': ' + dari + ' > ' + m.nama + ' ' + m.plat + ' mulai ' + mulai + (d.hargaBaru ? ' (harga motor baru ' + rp_(harga) + ')' : '') + '. Alasan: ' + alasan);
  return { motor: m.nama + ' ' + m.plat, mulai: mulai, id: mulai === r.mulai ? r.id : baru.id };
}

/** Pembayaran rental penyewa luar. Rental tamu homestay dibayar lewat tagihan kamarnya. */
function aksiRentalBayar_(d, sesi) {
  sesiRental_(sesi);
  var r = cariRental_(d.id);
  if (tamuRental_(r)) throw tolak_('Rental ini ditagihkan ke kamar tamu. Terima pembayarannya dari detail tamu homestay.');
  if (r.status === 'batal') throw tolak_('Rental ini sudah batal.');
  // Pembayaran tidak boleh melebihi sisa sewa grup ini (tidak ada lebih bayar)
  var semua = bacaTabel_('Hs_Rental'), p = publikRental_(Object.assign({}, r), bacaTabel_('Hs_Bayar'), hariIni_(), semua), jml = cekUang_(d.jumlah, 'Jumlah dibayar');
  if (p.sisa <= 0) throw tolak_('Sewa ' + r.penyewa + ' sudah lunas. Tidak perlu menerima pembayaran lagi.');
  if (jml > p.sisa) throw tolak_('Pembayaran ' + rp_(jml) + ' melebihi sisa sewa ' + rp_(p.sisa) + '.');
  var laci = laciTerima_(sesi, r);
  var b = buatBayarHs_(r.grup, jml, cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'), cekTeks_(d.catatan, 'Catatan', 120), laci, sesi, tanggalCatat_(d, laci));
  tambahBaris_('Hs_Bayar', [b]);
  perbaruiArsip_(r.grup);
  catat_(sesi, 'RENTAL_BAYAR', r.penyewa + ' ' + rp_(Number(b.jumlah)) + ' (' + (b.metode === 'tf' ? 'transfer' : 'tunai') + ')');
  return {};
}

function aksiRentalDetail_(d, sesi) {
  sesiRental_(sesi);
  var r = cariRental_(d.id), bayar = bacaTabel_('Hs_Bayar'), hari = hariIni_(), semua = bacaTabel_('Hs_Rental'), p = publikRental_(r, bayar, hari, semua);
  if (p.ditagihkanKamar) p.sisaKamar = infoGrup_(r.grup, bacaTabel_('Hs_Reservasi'), bacaTabel_('Hs_Tambahan'), bayar, semua).sisa;
  // Motor lain di grup yang sama (setelah ganti motor)
  p.grupMotor = semua.filter(function (x) { return x.grup === r.grup && x.id !== r.id && x.status !== 'batal'; }).map(function (x) {
    return { id: x.id, motorNama: x.motorNama, plat: x.plat, mulai: x.mulai, sampai: x.kembali || x.sampai, total: totalRental_(x), status: x.status };
  });
  p.bayar = tamuRental_(r) ? [] : bayar.filter(function (b) { return b.grup === r.grup; }).map(function (b) {
    return { id: b.id, tanggal: b.tanggal, jumlah: Number(b.jumlah), metode: b.metode, catatan: b.catatan, olehNama: b.olehNama,
      bolehHapus: (!b.tutup || b.tutup === '-') && (adminRole_(sesi) || (b.oleh === sesi.u && b.tanggal === hari)) };
  });
  if (tamuRental_(r)) {
    var seg = bacaTabel_('Hs_Reservasi').filter(function (x) { return x.grup === r.grup && x.status !== 'batal'; });
    p.kamar = seg.map(function (x) { return x.kamarNama; }).join(' → ');
  }
  p.admin = adminRole_(sesi); p.hariIni = hari;
  return p;
}

/** Pengaturan daftar motor (admin, lewat Pengaturan Homestay). */
function aturMotor_(kiriman, ubah) {
  if (!Array.isArray(kiriman) || kiriman.length > 80) throw tolak_('Daftar motor tidak valid.');
  var lama = motorSemua_(), plat = {}, sewa = bacaTabel_('Hs_Rental').filter(function (r) { return r.status === 'sewa'; });
  var disewa = function (id) { return sewa.some(function (r) { return r.motor === id; }); };
  var baru = kiriman.map(function (x) {
    var nama = cekTeks_(x.nama, 'Nama motor', 40, true), p = cekTeks_(String(x.plat || '').toUpperCase().replace(/\s+/g, ' '), 'Plat ' + nama, 15, true);
    if (plat[p]) throw tolak_('Plat ' + p + ' dobel.');
    plat[p] = true;
    var ada = lama.filter(function (y) { return y.id === x.id; })[0];
    var o = { id: ada ? ada.id : 'm' + acakHex_().slice(0, 8), nama: nama, plat: p, harga: cekUang_(x.harga, 'Harga ' + nama), aktif: x.aktif !== false };
    if (ada && disewa(ada.id) && !o.aktif) throw tolak_(nama + ' ' + p + ' sedang disewa, jadi belum bisa dinonaktifkan.');
    if (!ada) ubah.push('motor baru ' + nama + ' ' + p);
    else if (ada.nama !== o.nama || ada.plat !== o.plat || Number(ada.harga) !== o.harga || (ada.aktif !== false) !== o.aktif) ubah.push('motor ' + nama + ' ' + p);
    return o;
  });
  lama.forEach(function (m) {
    if (baru.some(function (x) { return x.id === m.id; })) return;
    if (disewa(m.id)) throw tolak_(m.nama + ' ' + m.plat + ' sedang disewa, jadi belum bisa dihapus.');
    ubah.push('motor dihapus ' + m.nama + ' ' + m.plat);
  });
  return baru;
}

// ================= Kas.gs =================
/**
 * PENGELUARAN KAS dan TUTUP KASIR PER LOKASI
 * Satu laci per lokasi: lokasi toko (toko + homestay dekat toko) dan lokasi gym (gym + homestay dekat gym).
 * Kolom tutup: '' = uang tunai yang belum ikut tutup kasir, '-' = bukan tunai, lainnya = id tutup kasir.
 */

var KAS_KATEGORI = ['Kebersihan', 'Es batu / galon', 'Perlengkapan', 'Perbaikan kecil', 'Bensin / transport', 'Stok minuman', 'Lainnya'];
var KAS_STOK = 'Stok minuman'; // gym membeli minuman sendiri: stok gym bertambah, bukan biaya (biayanya dihitung saat terjual)

function publikKas_(k, sesi) {
  return { id: k.id, tanggal: k.tanggal, lokasi: k.lokasi, unit: k.unit, kategori: k.kategori, keterangan: k.keterangan, jumlah: Number(k.jumlah),
    foto: k.foto, olehNama: k.olehNama, dibuat: k.dibuat, qty: Number(k.qty) || 0, susulan: susulan_(k), bolehUbah: !!sesi && k.tutup === '' && (adminRole_(sesi) || (k.oleh === sesi.u && k.tanggal === hariIni_())) };
}

function stempelTutup_(ekstra, id) {
  ekstra.tamu.forEach(function (b) { b.tutup = id; });
  ekstra.kas.forEach(function (k) { k.tutup = id; });
  if (ekstra.tamu.length) ubahBanyak_('Hs_Bayar', ekstra.tamu);
  if (ekstra.kas.length) ubahBanyak_('Kas', ekstra.kas);
  if (ekstra.kunjungan) { ekstra.kunjungan.forEach(function (x) { x.tutup = id; }); if (ekstra.kunjungan.length) ubahBanyak_('Gym_Kunjungan', ekstra.kunjungan); }
  if (ekstra.jual) { ekstra.jual.forEach(function (x) { x.tutup = id; }); if (ekstra.jual.length) ubahBanyak_('Gym_Penjualan', ekstra.jual); }
}

/** Buka ulang tutup kasir: semua yang distempel id itu kembali menunggu tutup kasir. */
function lepasTutup_(id) {
  ['Hs_Bayar', 'Kas', 'Gym_Kunjungan', 'Gym_Penjualan'].forEach(function (t) {
    var rows = barisCocok_(t, 'tutup', function (v) { return v === id; });
    rows.forEach(function (x) { x.tutup = ''; });
    if (rows.length) ubahBanyak_(t, rows);
  });
}

function lokasiStaff_(sesi, d) {
  var l = lokasiLaciSesi_(sesi);
  if (!l.length) throw tolak_('Lokasi homestay akun Anda belum diatur. Minta superadmin mengaturnya di Kelola Akun.');
  if (l.length === 1) return l[0];
  return cekPilihan_(d.lokasi, l, 'Lokasi'); // admin, atau staff yang memegang dua lokasi
}

function aksiKasSimpan_(d, sesi) {
  var lokasi = lokasiStaff_(sesi, d);
  // Lokasi toko: pengeluaran toko sendiri tetap lewat "Pengeluaran lain" di Catatan Toko; di sini untuk homestay
  // Untuk gym hanya oleh yang memegang gym; untuk homestay hanya oleh yang memegang homestay lokasi itu
  var bolehUnit = [];
  if (lokasi === 'gym' && (adminUnit_(sesi, 'gym') || punyaPeran_(sesi, 'staffgym'))) bolehUnit.push('gym');
  if (lokasiSesi_(sesi).indexOf(lokasi) !== -1) bolehUnit.push('homestay');
  if (!bolehUnit.length) throw tolak_('Anda tidak memegang laci ini.', 'AKSES');
  var unit = bolehUnit.length === 1 ? bolehUnit[0] : cekPilihan_(d.unit, bolehUnit, 'Untuk');
  var k = { id: 'X' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggalCatat_(d, lokasi), lokasi: lokasi, unit: unit,
    kategori: cekPilihan_(d.kategori, KAS_KATEGORI, 'Jenis pengeluaran'), keterangan: '', jumlah: String(cekUang_(d.jumlah, 'Jumlah')),
    foto: '', tutup: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  k.keterangan = cekTeks_(d.keterangan, 'Keterangan', 100, k.kategori === 'Lainnya');
  if (k.kategori === KAS_STOK) {
    if (lokasi !== 'gym' || unit !== 'gym') throw tolak_('Stok minuman hanya untuk gym. Minuman dari toko dicatat di Catatan Toko (Minuman untuk gym).');
    var mg = minumanGym_(d.item);
    k.item = mg.id; k.qty = String(cekUang_(d.qty, 'Jumlah botol'));
    if (Number(k.qty) > 500) throw tolak_('Jumlah botol terlalu banyak.');
    if (!k.keterangan) k.keterangan = k.qty + ' ' + mg.nama;
  }
  if (Number(k.jumlah) > batas_('kasMaks')) throw tolak_('Pengeluaran kas paling banyak ' + rp_(batas_('kasMaks')) + '. Yang lebih besar dicatat admin di Biaya Operasional.');
  if (d.foto) k.foto = simpanFoto_(d.foto, unit, 'kas', sesi);
  if (k.item) { var ps = {}; ps[k.item] = Number(k.qty); ubahStokGym_(ps); }
  tambahBaris_('Kas', [k]);
  catat_(sesi, 'KAS_KELUAR', 'lokasi ' + lokasi + ' (' + unit + '): ' + k.kategori + (k.keterangan ? ' ' + k.keterangan : '') + ' ' + rp_(Number(k.jumlah)));
  return { id: k.id };
}

function aksiKasHapus_(d, sesi) {
  var k = cariId_('Kas', d.id);
  if (!k) throw tolak_('Catatan tidak ditemukan.');
  if (k.tutup !== '') throw tolak_('Pengeluaran ini sudah ikut tutup kasir. Admin bisa membuka ulang tutup kasir terakhir.');
  if (!adminRole_(sesi) && lokasiLaciSesi_(sesi).indexOf(k.lokasi) === -1) throw tolak_('Catatan ini di lokasi lain.', 'AKSES');
  if (adminRole_(sesi) && !adminUnit_(sesi, k.unit)) throw tolak_('Catatan ini milik usaha yang tidak Anda pegang.', 'AKSES');
  if (adminRole_(sesi) && k.unit === 'homestay' && lokasiSesi_(sesi).indexOf(k.lokasi) === -1) throw tolak_('Catatan ini milik homestay lokasi lain.', 'AKSES');
  if (!adminRole_(sesi) && (k.oleh !== sesi.u || k.tanggal !== hariIni_())) throw tolak_('Catatan ini hanya bisa dihapus admin.', 'AKSES');
  var alasan = alasanAdmin_(d, sesi, k.oleh === sesi.u && k.tanggal === hariIni_());
  if (k.item) { var ps = {}; ps[k.item] = -Number(k.qty); ubahStokGym_(ps); }
  hapusBaris_('Kas', [k]);
  catat_(sesi, 'KAS_HAPUS', k.lokasi + ': ' + k.kategori + ' ' + rp_(Number(k.jumlah)) + ', dicatat ' + k.olehNama + alasan);
  return {};
}

/** Pengeluaran kas sebulan per unit: arsip bulan itu + database utama. */
function dataKasBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null, ada = {};
  return (ss && ss.getSheetByName('Kas') ? bacaTabel_('Kas', ss) : []).concat(bacaTabel_('Kas')).filter(function (r) {
    if (r.tanggal.slice(0, 7) !== bulan || ada[r.id]) return false; ada[r.id] = true; return true;
  });
}
function rekapKas_(rows) {
  var a = { gym: 0, homestay: 0, homestay_toko: 0, homestay_gym: 0, stokgym: 0 };
  rows.forEach(function (k) {
    var n = Number(k.jumlah);
    if (k.kategori === KAS_STOK) { a.stokgym += n; return; } // bukan biaya: modalnya dihitung saat minuman terjual
    a[k.unit] += n; if (k.unit === 'homestay') a['homestay_' + k.lokasi] += n;
  });
  return a;
}
REKAP_ULANG.kas = function (bulan) { return rekapKas_(dataKasBulan_(bulan)); };
SETELAH_ARSIP.push(function (bulan) { simpanRekap_(bulan, 'kas', REKAP_ULANG.kas(bulan)); });

// ---------- Tutup kasir lokasi gym (gym + homestay dekat gym) ----------

function terakhirGym_() { return ambilAtur_('gym.terakhir', { tanggal: '', sisa: 0, id: '' }); }

function ekstraGym_(sampai) {
  var e = ekstraLaci_('gym', sampai);
  // Dilunasi belakangan: uangnya masuk pada hari pelunasan
  e.kunjungan = sampaiTanggal_(barisCocok_('Gym_Kunjungan', 'tutup', function (v) { return v === ''; }).filter(function (k) { return k.status === 'lunas' && k.metode === 'tunai'; }), sampai,
    function (k) { return k.dibayar && k.dibayar > k.tanggal ? k.dibayar : tanggalKas_(k); });
  e.jual = sampaiTanggal_(barisCocok_('Gym_Penjualan', 'tutup', function (v) { return v === ''; }).filter(function (j) { return j.metode === 'tunai'; }), sampai);
  var jml = function (a, k) { return a.reduce(function (s, x) { return s + Number(x[k]); }, 0); };
  e.paket = jml(e.kunjungan, 'harga'); e.minuman = jml(e.jual, 'total');
  e.rincian = { masuk: {}, keluar: {} };
  if (e.paket) e.rincian.masuk['Tamu dan member (tunai)'] = e.paket;
  if (e.minuman) e.rincian.masuk['Minuman (tunai)'] = e.minuman;
  if (e.masuk) e.rincian.masuk['Bayar tunai tamu homestay'] = e.masuk;
  if (e.kasKeluar) e.rincian.keluar['Pengeluaran kas'] = e.kasKeluar;
  if (e.kembali) e.rincian.keluar['Pengembalian uang tamu homestay'] = e.kembali;
  e.totalMasuk = e.paket + e.minuman + e.masuk;
  return e;
}

function aksiGymKasir_(d, sesi) {
  sesiGym_(sesi);
  var sampai = d.sampai ? cekTanggal_(d.sampai, 'Tanggal') : '', e = ekstraGym_(sampai), akhir = terakhirGym_();
  var semua = sampai ? ekstraGym_('') : e, hitungBaris = function (x) { return x.kunjungan.length + x.jual.length + x.tamu.length + x.kas.length; };
  return { hariIni: hariIni_(), uangKemarin: Number(akhir.sisa) || 0, terakhir: akhir.tanggal, rincian: e.rincian, masuk: e.totalMasuk, keluar: e.keluar,
    sampai: sampai, sesudahnya: hitungBaris(semua) - hitungBaris(e),
    tertua: semua.kunjungan.concat(semua.jual).map(function (x) { return hariUsaha_(x.dibuat); }).filter(Boolean).sort()[0] || '',
    kas: e.kas.map(function (k) { return publikKas_(k, sesi); }), kategoriKas: KAS_KATEGORI, barangGym: daftarMinumanGym_(), dibukaUlang: ambilAtur_('gym.dibukaUlang', null) };
}

function aksiGymTutup_(d, sesi) {
  sesiGym_(sesi);
  var akhir = terakhirGym_(), tanggal = cekTanggal_(d.tanggal, 'Tanggal');
  if (tanggal > hariIni_()) throw tolak_('Tanggal tutup kasir tidak boleh setelah hari ini.');
  if (akhir.tanggal && tanggal <= akhir.tanggal) throw tolak_('Tanggal ' + tanggal + ' sudah ditutup. Tutup kasir terakhir: ' + akhir.tanggal + '.');
  var fisik = cekUang_(d.fisik, 'Uang fisik', true), setor = cekUang_(d.setor, 'Setor ke bos', true);
  if (setor > fisik) throw tolak_('Uang yang disetor tidak boleh lebih besar dari uang fisik.');
  var e = ekstraGym_(tanggal), kemarin = Number(akhir.sisa) || 0, seharusnya = kemarin + e.totalMasuk - e.keluar, selisih = fisik - seharusnya;
  if (Number(d.seharusnya) !== seharusnya) throw tolak_('Ada catatan yang berubah sejak layar ini dibuka. Periksa lagi angkanya.', 'BERUBAH');
  var k = { id: 'G' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: tanggal, uangKemarin: String(kemarin), masuk: String(e.totalMasuk), keluar: String(e.keluar),
    seharusnya: String(seharusnya), fisik: String(fisik), selisih: String(selisih), setor: String(setor), sisa: String(fisik - setor),
    rincian: JSON.stringify(e.rincian), catatan: cekTeks_(d.catatan, 'Catatan', 300, selisih !== 0), sebelum: JSON.stringify(akhir),
    oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  stempelTutup_(e, k.id);
  tambahBaris_('Gym_Tutup', [k]);
  setAtur_('gym.terakhir', { tanggal: tanggal, sisa: fisik - setor, id: k.id });
  selesaiDibukaUlang_('gym', tanggal);
  catat_(sesi, 'GYM_TUTUP_KASIR', tanggal + ': seharusnya ' + rp_(seharusnya) + ', fisik ' + rp_(fisik) + ', selisih ' + rp_(selisih));
  return { selisih: selisih, sisa: fisik - setor, tanggal: tanggal, seharusnya: seharusnya, fisik: fisik, setor: setor, masuk: e.totalMasuk, waBos: ambilAtur_('toko.waBos', '') };
}

// ---------- Pengingat tutup kasir ----------

/** Keadaan tutup kasir: tanggal terakhir, dan berapa hari yang sudah lewat tapi belum ditutup (hari ini belum dihitung). */
function keadaanTutup_() {
  var kemarin = geserHari_(hariIni_(), -1);
  var hitung = function (terakhir, adaTerbuka, tertua) {
    if (terakhir) return { terakhir: terakhir, telat: terakhir < kemarin ? malam_(terakhir, kemarin) : 0 };
    // Belum pernah tutup kasir: baru dihitung telat kalau sudah ada catatan dari hari yang sudah lewat
    return { terakhir: '', telat: adaTerbuka && tertua && tertua <= kemarin ? malam_(tertua, kemarin) + 1 : 0 };
  };
  var toko = transaksiTerbuka_(), tTua = toko.map(tanggalKas_).sort()[0];
  var g = ekstraGym_(''), gTua = g.kunjungan.concat(g.jual).map(tanggalKas_).sort()[0];
  return { toko: hitung(terakhirToko_().tanggal, toko.length > 0, tTua), gym: hitung(terakhirGym_().tanggal, g.kunjungan.length + g.jual.length > 0, gTua) };
}

/** Pemicu harian jam 07.00 WITA: beri tahu admin kalau kasir kemarin belum ditutup. */
function pengingatTutupKasir() { return jalankanPemicu_('pengingatTutupKasir', pengingatTutupKasirIsi_); }
function pengingatTutupKasirIsi_() {
  denganKunci_(function () {
    var k = keadaanTutup_(), hari = hariIni_(), sistem = { u: 'SISTEM', n: 'Pengingat otomatis' };
    var sudah = bacaEkor_('Notif', function (x) { return x.waktu.slice(0, 10) < hari; }).filter(function (x) { return /^admin/.test(x.lokasi); }).map(function (x) { return x.judul; });
    // Dikirim hanya ke admin yang memegang usaha itu (saluran admin:toko / admin:gym)
    [['toko', 'Kasir toko'], ['gym', 'Kasir gym']].forEach(function (x) {
      var s = k[x[0]], judul = x[1] + ' belum ditutup';
      if (!s.telat || sudah.indexOf(judul) !== -1) return;
      kirimNotif_('admin:' + x[0], judul, (s.terakhir ? 'Tutup kasir terakhir ' + tglPendek_(s.terakhir) + '. ' : 'Belum pernah tutup kasir. ') + s.telat + ' hari belum ditutup, termasuk kemarin (' +
        tglPendek_(geserHari_(hari, -1)) + '). Buka menu Tutup Kasir: tanggal yang terlewat bisa ditutup satu per satu.', '', sistem);
    });
  });
}

function aksiGymRiwayatTutup_(d) {
  var akhir = terakhirGym_(), bulan = String(d.bulan || bulanTutup_(akhir.tanggal));
  return { tutup: bacaTabel_('Gym_Tutup').filter(function (k) { return k.tanggal.slice(0, 7) === bulan; }).map(function (k) {
    return { id: k.id, tanggal: k.tanggal, seharusnya: Number(k.seharusnya), fisik: Number(k.fisik), selisih: Number(k.selisih), setor: Number(k.setor),
      masuk: Number(k.masuk), keluar: Number(k.keluar), rincian: JSON.parse(k.rincian || '{}'), catatan: k.catatan, olehNama: k.olehNama, terakhir: k.id === akhir.id };
  }).reverse() };
}

// ---------- Angka tutup kasir yang dibuka ulang ----------
// Saat tutup kasir dibuka ulang, angkanya (penjualan & laba iPos, uang fisik, setor, catatan) disimpan per tanggal, supaya formulir tutup kasir
// tanggal itu langsung terisi lagi dan admin cukup mengubah yang perlu. Dihapus begitu tanggal itu ditutup lagi.
function simpanDibukaUlang_(laci, k, sesi) {
  var kunci = laci + '.dibukaUlang', semua = ambilAtur_(kunci, null) || {};
  semua[k.tanggal] = { penjualan: Number(k.penjualan) || 0, laba: Number(k.laba) || 0, fisik: Number(k.fisik) || 0, setor: Number(k.setor) || 0,
    catatan: String(k.catatan || ''), ditutup: k.olehNama, dibuka: sesi.n, waktu: sekarangIso_() };
  setAtur_(kunci, semua);
}
function selesaiDibukaUlang_(laci, tanggal) {
  var kunci = laci + '.dibukaUlang', semua = ambilAtur_(kunci, null);
  if (!semua) return;
  var sisa = {};
  Object.keys(semua).forEach(function (t) { if (t > tanggal) sisa[t] = semua[t]; }); // tanggal ini (dan yang lebih lama) sudah ditutup
  setAtur_(kunci, Object.keys(sisa).length ? sisa : null);
}

function aksiGymBukaUlang_(d, sesi) {
  var alasan = cekTeks_(d.alasan, 'Alasan', 200, true), akhir = terakhirGym_();
  var k = bacaTabel_('Gym_Tutup').filter(function (x) { return x.id === akhir.id; })[0];
  if (!k || k.id !== String(d.id)) throw tolak_('Hanya tutup kasir terakhir yang bisa dibuka ulang.');
  simpanDibukaUlang_('gym', k, sesi);
  lepasTutup_(k.id);
  hapusBaris_('Gym_Tutup', [k]);
  setAtur_('gym.terakhir', JSON.parse(k.sebelum || '{}'));
  catat_(sesi, 'GYM_BUKA_ULANG', k.tanggal + ', dulu ditutup ' + k.olehNama + '. Alasan: ' + alasan);
  return {};
}

// ---------- Jam closing dan pengingat 30 menit sebelumnya ----------
// Toko 21.00, gym 22.00, homestay 00.00 (bisa diubah di Pengaturan masing-masing). Admin yang memegang usaha itu mendapat lonceng
// 30 menit sebelum jam closing; dilewati kalau kasir hari itu sudah ditutup (homestay: kalau tidak ada tamu yang menunggu dicatat).
var JAM_TUTUP_BAWAAN = { toko: '21:00', gym: '22:00', homestay: '00:00' };
function cekJam_(v, label) {
  var j = String(v || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(j)) throw tolak_(label + ' tidak valid (contoh 21:00).');
  return j;
}
function jamTutup_(unit) {
  var j = String(ambilAtur_(unit + '.jamTutup', JAM_TUTUP_BAWAAN[unit]) || '');
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(j) ? j : JAM_TUTUP_BAWAAN[unit];
}
function simpanJamTutup_(unit, v, ubah) {
  var j = cekJam_(v, 'Jam closing');
  if (j !== jamTutup_(unit)) { setAtur_(unit + '.jamTutup', j); ubah.push('jam closing ' + j); }
}
function menitJam_(j) { return Number(j.slice(0, 2)) * 60 + Number(j.slice(3, 5)); }
function jamTitik_(j) { return j.replace(':', '.'); }

function pengingatClosing() { return jalankanPemicu_('pengingatClosing', function () { return denganKunci_(pengingatClosingIsi_); }); }
function pengingatClosingIsi_() {
  var kini = sekarangIso_(), m = menitJam_(kini.slice(11, 16)), hari = hariIni_(), sudah = {}, terkirim = [];
  try { sudah = JSON.parse(props_().getProperty('PENGINGAT_CLOSING') || '{}'); } catch (e) { sudah = {}; }
  var sistem = { u: 'SISTEM', n: 'Pengingat otomatis' };
  ['toko', 'gym', 'homestay'].forEach(function (u) {
    var jt = jamTutup_(u), tutup = menitJam_(jt) || 24 * 60; // 00:00 = tengah malam di akhir hari
    // Hari yang ditutup: closing dini hari (sebelum jam ganti hari) masih termasuk hari kemarin
    var hariIt = tutup <= JAM_GANTI_HARI * 60 ? geserHari_(hari, -1) : hari;
    if (m < tutup - 30 || m >= tutup || sudah[u] === hariIt) return;
    sudah[u] = hariIt;
    if (u === 'homestay') {
      // Per lokasi homestay: admin yang memegang satu homestay hanya menerima lokasinya
      var ada = false;
      ['toko', 'gym'].forEach(function (l) {
        var q = isiPengingatClosing_(u, hariIt, jt, l);
        if (q) { kirimNotif_('admin:homestay:' + l, q.judul, q.isi, '', sistem); ada = true; }
      });
      if (ada) terkirim.push(u);
      return;
    }
    var p = isiPengingatClosing_(u, hariIt, jt);
    if (p) { kirimNotif_('admin:' + u, p.judul, p.isi, '', sistem); terkirim.push(u); }
  });
  props_().setProperty('PENGINGAT_CLOSING', JSON.stringify(sudah));
  return terkirim;
}
function isiPengingatClosing_(u, hari, jt, lokasi) {
  var jam = jamTitik_(jt), susul = ' Yang lupa dicatat (juga dari hari sebelumnya yang belum ditutup) bisa ditambahkan dengan memilih tanggalnya di formulir.';
  if (u === 'toko') {
    if ((terakhirToko_().tanggal || '') >= hari) return null;
    return { judul: 'Toko tutup jam ' + jam + ': tutup kasir toko', isi: '30 menit lagi toko tutup. Sebelum tutup kasir, pastikan transfer, tarik tunai, bon, dan pengeluaran hari ini sudah dicatat.' + susul };
  }
  if (u === 'gym') {
    if ((terakhirGym_().tanggal || '') >= hari) return null;
    return { judul: 'Gym tutup jam ' + jam + ': tutup kasir gym', isi: '30 menit lagi gym tutup. Sebelum tutup kasir gym, pastikan tamu harian, member, dan penjualan minuman hari ini sudah dicatat.' + susul };
  }
  // Homestay: tidak punya kasir sendiri (uang tunainya masuk laci toko atau gym); diingatkan kalau ada tamu yang menunggu dicatat
  var kamar = {};
  aturHs_('kamar').forEach(function (k) { kamar[k.id] = lokasiKamar_(k); });
  var res = bacaTabel_('Hs_Reservasi').filter(function (r) { return kamar[r.kamar] === lokasi; });
  var datang = res.filter(function (r) { return r.status === 'pesan' && r.checkin <= hari; }).length;
  var pulang = res.filter(function (r) { return r.status === 'menginap' && r.checkout <= hari; }).length;
  if (!datang && !pulang) return null;
  var isi = [];
  if (datang) isi.push(datang + ' tamu dijadwalkan datang tapi belum check-in');
  if (pulang) isi.push(pulang + ' tamu dijadwalkan pulang tapi belum check-out');
  return { judul: 'Homestay lokasi ' + lokasi + ' tutup jam ' + jam + ': cek tamu hari ini', isi: isi.join(', ') + '. Catat check-in, check-out, dan pembayarannya sebelum hari berganti, atau ubah tanggalnya kalau rencananya berubah.' };
}

// ================= Notif.gs =================
/**
 * PEMBERITAHUAN DI APLIKASI
 * Untuk staff satu lokasi (toko/gym) dan semua admin. Dibaca aplikasi setiap beberapa menit selama terbuka.
 * Kolom lokasi: 'toko' / 'gym' = homestay lokasi itu, 'admin' = khusus admin,
 * 'unit:toko' / 'unit:gym' = semua yang memegang usaha itu (stok habis, member hampir habis).
 */

var SISTEM_NOTIF = { u: 'SISTEM', n: 'Pengingat otomatis' };

// Stok yang dipantau: begitu stok sebuah barang turun dari lebih dari 0 menjadi 0, staff usaha itu dan admin diberi tahu.
var PANTAU_STOK = {
  'toko.galon': { unit: 'toko', atur: 'Pengaturan Toko' },
  'gym.barang': { unit: 'gym', atur: 'Pengaturan Gym' }
};

/** Dipanggil setAtur_ setelah daftar barang disimpan. lama/baru = daftar barang sebelum/sesudah. */
function pantauStok_(kunci, lama, baru) {
  var p = PANTAU_STOK[kunci];
  if (!p || !Array.isArray(lama) || !Array.isArray(baru)) return;
  var habis = baru.filter(function (b) {
    var a = lama.filter(function (x) { return x.id === b.id; })[0];
    return b.pakaiStok !== false && a && Number(a.stok) > 0 && Number(b.stok) <= 0;
  });
  if (!habis.length) return;
  var nama = habis.map(function (b) { return b.nama; });
  kirimNotif_('unit:' + p.unit, 'Stok habis: ' + (nama.length === 1 ? nama[0] : nama.length + ' barang'),
    nama.join(', ') + ' habis (stok 0). Kabari admin kalau perlu belanja. Saat barang datang, admin mengisinya di ' + p.atur + ' (Barang datang).', '', SISTEM_NOTIF);
}

/**
 * Member gym yang masa aktifnya berakhir dalam 3 hari (sama dengan tombol Ingatkan di Daftar Member).
 * Setiap member diberitahukan sekali per masa aktif; kalau diperpanjang lalu hampir habis lagi, diberitahukan lagi.
 */
function pengingatMember_() {
  var hari = hariIni_(), akhir = geserHari_(hari, 2), sudah = {};
  try { sudah = JSON.parse(props_().getProperty('NOTIF_MEMBER') || '{}'); } catch (e) { sudah = {}; }
  var dekat = bacaTabel_('Gym_Member').filter(function (m) { return m.sampai && m.sampai >= hari && m.sampai <= akhir; });
  var baru = dekat.filter(function (m) { return sudah[m.id] !== m.sampai; });
  var simpan = {};
  dekat.forEach(function (m) { simpan[m.id] = m.sampai; });
  props_().setProperty('NOTIF_MEMBER', JSON.stringify(simpan));
  if (!baru.length) return;
  baru.sort(function (a, b) { return a.sampai < b.sampai ? -1 : a.sampai > b.sampai ? 1 : a.nama < b.nama ? -1 : 1; });
  var kapan = function (t) { return t === hari ? 'hari ini terakhir' : t === geserHari_(hari, 1) ? 'berakhir besok' : 'berakhir ' + tglPendek_(t); };
  kirimNotif_('unit:gym', 'Member hampir habis: ' + (baru.length === 1 ? baru[0].nama : baru.length + ' member'),
    baru.map(function (m) { return m.nama + (m.nomor ? ' (#' + m.nomor + ')' : '') + ' ' + kapan(m.sampai); }).join(', ') +
    '. Tekan Ingatkan di Daftar Member untuk mengirim pesan WhatsApp.', '', SISTEM_NOTIF);
}

/** 2027-01-05 -> 5 Jan 2027 */
function tglPendek_(t) {
  var b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return Number(t.slice(8, 10)) + ' ' + b[Number(t.slice(5, 7)) - 1] + ' ' + t.slice(0, 4);
}

function kirimNotif_(lokasi, judul, isi, grup, sesi) {
  tambahBaris_('Notif', [{ id: 'N' + Date.now().toString(36) + acakHex_().slice(0, 6), waktu: sekarangIso_(), lokasi: lokasi,
    judul: String(judul).slice(0, 80), isi: String(isi).slice(0, 400), grup: grup || '', oleh: sesi.u, olehNama: sesi.n }]);
}

/**
 * Pemicu tiap jam: setengah jam lewat dari jam check-out, beri tahu staff homestay lokasi itu
 * tentang tamu yang tanggal keluarnya hari ini (atau lewat) tapi belum di-check-out. Sekali sehari per lokasi.
 */
function pengingatCheckout() {
  var h = jalankanPemicu_('pengingatCheckout', pengingatCheckoutIsi_);
  // Pemicu jam-an ini juga menjalankan pemeriksaan kesehatan teknis sekali sehari (email teknis kalau ada masalah).
  // Sesudah keberhasilannya sendiri tercatat, supaya tidak melaporkan dirinya macet.
  try { cekKesehatanHarian_('pemicu'); } catch (e) { console.error(e); }
  return h;
}
function pengingatCheckoutIsi_() {
  denganKunci_(function () {
    var kini = sekarangIso_(), hari = kini.slice(0, 10), jam = kini.slice(11, 16), batas = aturHs_('jamCheckout') || '11:00';
    // Pemicu yang sama juga mengirim pengingat member hampir habis, sekali sehari mulai jam 08.00
    if (jam >= '08:00') pengingatMember_();
    var m = Number(batas.slice(0, 2)) * 60 + Number(batas.slice(3)) + 30, mulai = ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2);
    if (jam < mulai) return;
    var kamar = {};
    aturHs_('kamar').forEach(function (k) { kamar[k.id] = { nama: k.nama, lokasi: lokasiKamar_(k) }; });
    var telat = bacaTabel_('Hs_Reservasi').filter(function (r) { return r.status === 'menginap' && r.checkout <= hari && kamar[r.kamar]; });
    var sudah = bacaEkor_('Notif', function (x) { return x.waktu.slice(0, 10) < hari; }).filter(function (x) { return /^Belum check-out/.test(x.judul); }).map(function (x) { return x.lokasi; });
    ['toko', 'gym'].forEach(function (l) {
      var t = telat.filter(function (r) { return kamar[r.kamar].lokasi === l; });
      if (!t.length || sudah.indexOf(l) !== -1) return;
      kirimNotif_(l, 'Belum check-out lewat jam ' + batas, t.map(function (r) { return r.tamu + ' (kamar ' + kamar[r.kamar].nama + ')'; }).join(', ') +
        '. Tanyakan apakah sudah keluar, mau extend, atau late check-out, lalu tekan Check-out di detail tamu.', t.length === 1 ? t[0].grup : '', SISTEM_NOTIF);
    });
  });
}

/** Pemberitahuan 14 hari terakhir untuk lokasi akun ini (admin: semua lokasi), terbaru dulu. */
function aksiNotif_(d, sesi) {
  var lokasi = lokasiSesi_(sesi), batas = new Date(Date.now() - 14 * 864e5).toISOString();
  if (adminRole_(sesi) || peranSesi_(sesi).some(function (p) { return PERAN_STAFF.indexOf(p) !== -1; })) {
    var rows = bacaEkor_('Notif', function (x) { return x.waktu < batas; }, null, 200);
    // Pemberitahuan khusus admin (misalnya pengingat tutup kasir) per usaha; 'admin' tanpa usaha = data lama, untuk admin ketiga usaha
    if (adminRole_(sesi)) {
      lokasi = lokasi.concat(unitSesi_(sesi).map(function (u) { return 'admin:' + u; }), adminSemua_(sesi) ? ['admin'] : []);
      // Pengingat closing homestay per lokasi: hanya lokasi homestay yang dipegang admin ini
      if (unitSesi_(sesi).indexOf('homestay') !== -1) lokasi = lokasi.concat(lokasiSesi_(sesi).map(function (l) { return 'admin:homestay:' + l; }));
    }
    lokasi = lokasi.concat(unitSesi_(sesi).map(function (u) { return 'unit:' + u; })); // stok habis, member hampir habis
    return { notif: rows.filter(function (x) { return lokasi.indexOf(x.lokasi) !== -1 && x.oleh !== sesi.u; }).reverse().slice(0, 50).map(function (x) {
      return { id: x.id, waktu: x.waktu, lokasi: x.lokasi, judul: x.judul, isi: x.isi, grup: x.grup, olehNama: x.olehNama };
    }) };
  }
  return { notif: [] };
}

// ================= Biaya.gs =================
/**
 * BIAYA OPERASIONAL (admin dan superadmin)
 * Gaji, listrik, air, internet, sewa, perbaikan, dan biaya lain per unit, supaya laporan bisa menampilkan laba bersih.
 * Biaya yang dibayar dari uang kasir toko tetap dicatat juga di Catatan Toko (Pengeluaran lain) supaya kasir cocok;
 * laporan laba hanya mengambil biaya dari menu ini, jadi tidak terhitung dua kali.
 */

var BIAYA_UNIT = { toko: 'Toko Tri Putri', gym: 'The Central Gym', homestay: 'Tri Putri Homestay', umum: 'Umum (bersama)' };
var BIAYA_KATEGORI = ['Gaji', 'Listrik', 'Air', 'Internet', 'Sewa', 'Perawatan & perbaikan', 'Belanja operasional', 'Pajak & retribusi', 'Lainnya'];

function kategoriBiaya_() { return ambilAtur_('biaya.kategori', BIAYA_KATEGORI); }

/** Biaya satu bulan: arsip bulan itu (kalau ada) + database utama. */
function dataBiayaBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null;
  var dariArsip = ss && ss.getSheetByName('Biaya') ? bacaTabel_('Biaya', ss) : [], ada = {};
  return dariArsip.concat(bacaTabel_('Biaya')).filter(function (r) {
    if (r.tanggal.slice(0, 7) !== bulan || ada[r.id]) return false;
    ada[r.id] = true; return true;
  });
}

function rekapBiaya_(rows) {
  var a = { total: 0 };
  Object.keys(BIAYA_UNIT).forEach(function (u) { a[u] = 0; });
  rows.forEach(function (r) { var n = Number(r.jumlah) || 0; a[r.unit] = (a[r.unit] || 0) + n; a.total += n; a['kat_' + r.kategori] = (a['kat_' + r.kategori] || 0) + n; });
  return a;
}

REKAP_ULANG.biaya = function (bulan) { return rekapBiaya_(dataBiayaBulan_(bulan)); };
SETELAH_ARSIP.push(function (bulan) { simpanRekap_(bulan, 'biaya', REKAP_ULANG.biaya(bulan)); });

/** Unit biaya yang boleh dibuka akun ini: usaha yang dipegang, ditambah Umum (bersama) hanya untuk yang memegang ketiganya. */
function unitBiaya_(sesi) {
  var u = unitLaporan_(sesi), hasil = {}; // biaya homestay dipakai bersama kedua homestay: tidak untuk admin yang memegang satu homestay
  Object.keys(BIAYA_UNIT).forEach(function (k) { if (k === 'umum' ? adminSemua_(sesi) : u.indexOf(k) !== -1) hasil[k] = BIAYA_UNIT[k]; });
  return hasil;
}
function cekUnitBiaya_(sesi, unit) {
  if (!unitBiaya_(sesi)[unit]) throw tolak_('Biaya ini milik usaha yang tidak Anda pegang.', 'AKSES');
}

function aksiBiaya_(d, sesi) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var boleh = unitBiaya_(sesi);
  var rows = dataBiayaBulan_(bulan).filter(function (r) { return boleh[r.unit]; }), arsip = bacaTabel_('Arsip_Index').some(function (r) { return r.bulan === bulan; });
  return {
    bulan: bulan, arsip: arsip, hariIni: hariIni_(), unit: boleh, semua: adminSemua_(sesi), kategori: kategoriBiaya_(), rekap: rekapBiaya_(rows),
    biaya: rows.map(function (r) {
      return { id: r.id, tanggal: r.tanggal, unit: r.unit, unitNama: BIAYA_UNIT[r.unit] || r.unit, kategori: r.kategori, keterangan: r.keterangan,
        jumlah: Number(r.jumlah), metode: r.metode, foto: r.foto, olehNama: r.olehNama, bisaUbah: !arsip };
    }).sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; })
  };
}

function aksiBiayaSimpan_(d, sesi) {
  var lama = d.id ? cariId_('Biaya', d.id) : null;
  if (d.id && !lama) throw tolak_('Biaya tidak ditemukan. Mungkin bulannya sudah diarsip.');
  if (lama) cekUnitBiaya_(sesi, lama.unit);
  var tanggal = cekTanggal_(d.tanggal, 'Tanggal');
  if (tanggal > hariIni_()) throw tolak_('Tanggal biaya tidak boleh setelah hari ini.');
  if (bacaTabel_('Arsip_Index').some(function (r) { return r.bulan === tanggal.slice(0, 7); })) throw tolak_('Bulan ' + tanggal.slice(0, 7) + ' sudah diarsip, jadi biayanya tidak bisa ditambah atau diubah lagi.');
  var b = lama || { id: 'Y' + Date.now().toString(36) + acakHex_().slice(0, 6), foto: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_(), diubah: '' };
  var sebelum = lama ? rp_(Number(lama.jumlah)) + ' ' + lama.kategori : '';
  b.tanggal = tanggal;
  b.unit = cekPilihan_(d.unit, Object.keys(BIAYA_UNIT), 'Unit');
  cekUnitBiaya_(sesi, b.unit);
  b.kategori = cekPilihan_(d.kategori, kategoriBiaya_(), 'Kategori');
  b.keterangan = cekTeks_(d.keterangan, 'Keterangan', 120, b.kategori === 'Lainnya');
  b.jumlah = String(cekUang_(d.jumlah, 'Jumlah'));
  b.metode = cekPilihan_(d.metode || 'tf', ['tf', 'tunai'], 'Cara bayar');
  if (d.foto) b.foto = simpanFoto_(d.foto, b.unit, 'biaya', sesi); // foto bukti ikut unit biayanya
  if (lama) { b.diubah = sekarangIso_(); ubahBaris_('Biaya', b); } else tambahBaris_('Biaya', [b]);
  catat_(sesi, lama ? 'BIAYA_UBAH' : 'BIAYA_CATAT', BIAYA_UNIT[b.unit] + ': ' + b.kategori + (b.keterangan ? ' ' + b.keterangan : '') + ' ' + rp_(Number(b.jumlah)) +
    ' (' + tanggal + ')' + (lama ? ', sebelumnya ' + sebelum : ''));
  return { id: b.id };
}

function aksiBiayaHapus_(d, sesi) {
  var b = cariId_('Biaya', d.id);
  if (!b) throw tolak_('Biaya tidak ditemukan.');
  cekUnitBiaya_(sesi, b.unit);
  var alasan = cekTeks_(d.alasan, 'Alasan', 150, true);
  hapusBaris_('Biaya', [b]);
  catat_(sesi, 'BIAYA_HAPUS', BIAYA_UNIT[b.unit] + ': ' + b.kategori + ' ' + rp_(Number(b.jumlah)) + ' (' + b.tanggal + '), dicatat ' + b.olehNama + '. Alasan: ' + alasan);
  return {};
}

function aksiBiayaKategori_(d, sesi) {
  if (!adminSemua_(sesi)) throw tolak_('Kategori biaya dipakai bersama ketiga usaha, jadi hanya bisa diubah admin yang memegang ketiganya.', 'AKSES');
  setAtur_('biaya.kategori', cekDaftar_(d.kategori, 'kategori biaya'));
  catat_(sesi, 'BIAYA_PENGATURAN', 'daftar kategori biaya');
  return {};
}

// ================= Laporan.gs =================
/**
 * LAPORAN GABUNGAN (admin dan superadmin)
 * Menggabungkan rekap toko, gym, dan homestay per bulan dan per tahun.
 *
 * "Laba kotor" di sini perkiraan: toko = laba iPos + biaya admin transfer - margin barang rumah; gym = pendapatan;
 * homestay = uang diterima dikurangi breakfast yang diambil dari toko.
 * Belum termasuk gaji, listrik, sewa, dan biaya operasional lain.
 */

/** ringan = untuk bulan yang sudah diarsip pakai rekap tersimpan, supaya tidak membuka banyak file arsip. */
function laporanBulan_(bulan, ringan, arsipSet) {
  var arsip = !!arsipSet[bulan];
  var toko = bacaRekap_(bulan, 'toko');
  var gym = ringan && arsip ? bacaRekap_(bulan, 'gym') : (function () { var x = dataGymBulan_(bulan); return rekapGym_(x.k, x.j); })();
  var hs = ringan && arsip ? bacaRekap_(bulan, 'homestay') : rekapHs_(bulan, dataHsBulan_(bulan));
  var n = function (o, k) { return Number(o[k]) || 0; };
  var biaya = ringan && arsip ? bacaRekap_(bulan, 'biaya') : rekapBiaya_(dataBiayaBulan_(bulan));
  var kas = ringan && arsip ? bacaRekap_(bulan, 'kas') : rekapKas_(dataKasBulan_(bulan));
  // Barang rumah ikut di-scan di iPos, jadi labanya ikut terhitung padahal tidak dijual. iPos tidak menunjukkan laba per barang,
  // maka marginnya diperkirakan dengan persentase laba rata-rata iPos bulan itu (laba / penjualan dari tutup kasir).
  var persenLaba = n(toko, 'penjualan') > 0 ? n(toko, 'laba') / n(toko, 'penjualan') : 0, marginRumah = Math.round(n(toko, 'rumah') * persenLaba);
  var labaToko = n(toko, 'laba') + n(toko, 'admin') - marginRumah, breakfast = n(toko, 'breakfast'), untukGym = n(toko, 'untukgym');
  // Gym bersih: modal minuman yang terjual dihitung sekali (minuman dari toko/kas untuk stok tidak dipotong lagi)
  var gymBersih = n(gym, 'total') - n(gym, 'minumanModal') - untukGym - n(kas, 'gym') - n(gym, 'bagianMitra'), hsBersih = n(hs, 'uang') - breakfast - n(kas, 'homestay');
  var laba = labaToko + gymBersih + hsBersih;
  return {
    bulan: bulan, arsip: arsip, toko: toko, gym: gym, homestay: hs, biaya: biaya, kas: kas,
    ringkas: {
      omzetToko: n(toko, 'penjualan'), labaToko: labaToko, gym: n(gym, 'total'), homestay: n(hs, 'uang'), breakfast: breakfast,
      untukGym: untukGym, kasGym: n(kas, 'gym'), kasHomestay: n(kas, 'homestay'), gymBersih: gymBersih,
      bagianMitra: n(gym, 'bagianMitra'), tagihanMitra: n(gym, 'tagihanMitra'), dariMitra: n(gym, 'dariMitra'),
      modalMinuman: n(gym, 'minumanModal'), labaMinuman: n(gym, 'minumanLaba'), omzetMinuman: n(gym, 'minumanTunai') + n(gym, 'minumanTf'),
      stokGymToko: n(toko, 'stokgym'), stokGymKas: n(kas, 'stokgym'),
      homestayToko: n(hs, 'uang_toko'), homestayGym: n(hs, 'uang_gym'),
      homestayBersih: hsBersih, rumah: n(toko, 'rumah'), marginRumah: marginRumah, persenLaba: Math.round(persenLaba * 1000) / 10,
      laba: laba, biaya: n(biaya, 'total'), biayaToko: n(biaya, 'toko'), biayaGym: n(biaya, 'gym'), biayaHomestay: n(biaya, 'homestay'), biayaUmum: n(biaya, 'umum'),
      labaBersih: laba - n(biaya, 'total'),
      uangMasuk: n(toko, 'penjualan') + n(toko, 'admin') + n(gym, 'total') + n(hs, 'uang')
    }
  };
}

// ---------- Admin yang memegang sebagian usaha: laporan hanya berisi usahanya ----------
var RINGKAS_UNIT = {
  toko: ['omzetToko', 'labaToko', 'rumah', 'marginRumah', 'persenLaba', 'stokGymToko', 'biayaToko'],
  gym: ['gym', 'gymBersih', 'bagianMitra', 'tagihanMitra', 'dariMitra', 'modalMinuman', 'labaMinuman', 'omzetMinuman', 'kasGym', 'stokGymKas', 'untukGym', 'biayaGym'],
  homestay: ['homestay', 'homestayBersih', 'breakfast', 'kasHomestay', 'homestayToko', 'homestayGym', 'biayaHomestay']
};
/** Ringkasan bulan untuk usaha yang dipegang saja; laba, biaya, dan uang masuk dihitung ulang dari usaha itu. */
function saringRingkas_(r, unit) {
  if (UNIT_SEMUA.every(function (u) { return unit.indexOf(u) !== -1; })) return r;
  var x = {}, n = function (k) { return Number(r[k]) || 0; };
  Object.keys(r).forEach(function (k) { x[k] = 0; });
  unit.forEach(function (u) { RINGKAS_UNIT[u].forEach(function (k) { x[k] = r[k]; }); });
  var ada = function (u) { return unit.indexOf(u) !== -1; };
  x.biayaUmum = 0;
  x.laba = (ada('toko') ? n('labaToko') : 0) + (ada('gym') ? n('gymBersih') : 0) + (ada('homestay') ? n('homestayBersih') : 0);
  x.biaya = (ada('toko') ? n('biayaToko') : 0) + (ada('gym') ? n('biayaGym') : 0) + (ada('homestay') ? n('biayaHomestay') : 0);
  x.labaBersih = x.laba - x.biaya;
  x.uangMasuk = (ada('toko') ? n('omzetToko') + (Number(r.uangMasuk) - n('omzetToko') - n('gym') - n('homestay')) : 0) + (ada('gym') ? n('gym') : 0) + (ada('homestay') ? n('homestay') : 0);
  return x;
}
function saringBulan_(L, unit) {
  if (UNIT_SEMUA.every(function (u) { return unit.indexOf(u) !== -1; })) return L;
  var x = {}; Object.keys(L).forEach(function (k) { x[k] = L[k]; });
  if (unit.indexOf('toko') === -1) x.toko = {};
  if (unit.indexOf('gym') === -1) x.gym = {};
  if (unit.indexOf('homestay') === -1) x.homestay = {};
  // Biaya dan kas hanya bagian usaha yang dipegang
  var b = {}; Object.keys(L.biaya || {}).forEach(function (k) { if (k === 'total' || k.indexOf('kat_') === 0 || k === 'umum') return; if (unit.indexOf(k) !== -1) b[k] = L.biaya[k]; });
  b.total = Object.keys(b).reduce(function (a, k) { return a + (Number(b[k]) || 0); }, 0); x.biaya = b;
  var kas = {}; Object.keys(L.kas || {}).forEach(function (k) { if (unit.indexOf(k) !== -1) kas[k] = L.kas[k]; }); x.kas = kas;
  x.ringkas = saringRingkas_(L.ringkas, unit);
  return x;
}
function saringHariIni_(H, unit) {
  if (!H) return H;
  var x = { tanggal: H.tanggal, tutup: {} };
  unit.forEach(function (u) { x[u] = H[u]; if (H.tutup && H.tutup[u]) x.tutup[u] = H.tutup[u]; });
  return x;
}

/** Beranda: jumlah member gym aktif dan yang masa aktifnya paling cepat berakhir (5 teratas). */
function ringkasMember_(hari) {
  var aktif = bacaTabel_('Gym_Member').map(function (m) { return publikMember_(m, hari); }).filter(function (m) { return m.aktif; })
    .sort(function (a, b) { return a.sampai.localeCompare(b.sampai) || (a.nama < b.nama ? -1 : 1); });
  return {
    aktif: aktif.length, segera: aktif.filter(function (m) { return m.sisa <= 7; }).length,
    terdekat: aktif.slice(0, 5).map(function (m) { return { nomor: m.nomor, nama: m.nama, kategoriNama: m.kategoriNama, sampai: m.sampai, sisa: m.sisa, hp: m.hp }; })
  };
}

/** Keadaan hari ini di ketiga unit. */
function laporanHariIni_() {
  var hari = hariIni_(), akhir = terakhirToko_(), buka = transaksiTerbuka_();
  var lewat = function (x) { return String(x.dibuat).slice(0, 10) < hari; }; // waktu dibuat urut; tanggal catatan tidak (catat susulan)
  var k = bacaEkor_('Gym_Kunjungan', lewat).filter(function (x) { return x.tanggal === hari; }), j = bacaEkor_('Gym_Penjualan', lewat).filter(function (x) { return x.tanggal === hari; });
  // Belum bayar dan tagihan mitra: satu kali baca kolom status
  var jumlahStatus = { belum: 0, mitra: 0 };
  barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'belum' || v === 'mitra'; }).forEach(function (x) { jumlahStatus[x.status] += Number(x.harga); });
  var g = rekapGym_(k, j), res = bacaTabel_('Hs_Reservasi'), tambah = bacaTabel_('Hs_Tambahan'), bayar = bacaTabel_('Hs_Bayar'), rental = bacaTabel_('Hs_Rental');
  return {
    tanggal: hari, tutup: keadaanTutup_(),
    toko: { terakhir: akhir.tanggal, catatan: buka.length, bonIpos: (function () { var b = bonIpos_(); return { saldo: Number(b.saldo) || 0, tanggal: b.tanggal }; })(), kas: (Number(akhir.sisa) || 0) + buka.reduce(function (a, t) { return a + efekKas_(t); }, 0) },
    gym: { pendapatan: g.total, tamu: g.tamu, paket: g.paket, belum: jumlahStatus.belum, tagihanMitra: jumlahStatus.mitra, member: ringkasMember_(hari) },
    homestay: hsHariIni_(hari, null, res, tambah, bayar, rental)
  };
}

/** Homestay hari ini: kamar terisi, sisa tagihan, uang masuk. izin = lokasi (admin yang memegang satu homestay), kosong = keduanya. */
function hsHariIni_(hari, izin, res, tambah, bayar, rental) {
  res = res || bacaTabel_('Hs_Reservasi'); tambah = tambah || bacaTabel_('Hs_Tambahan'); bayar = bayar || bacaTabel_('Hs_Bayar'); rental = rental || bacaTabel_('Hs_Rental');
  var boleh = function (kamarId) { return !izin || izin.indexOf(lokasiKamarId_(kamarId)) !== -1; };
  var kamar = aturHs_('kamar').filter(function (x) { return x.aktif !== false && (!izin || izin.indexOf(lokasiKamar_(x)) !== -1); }), terisi = {}, sisa = 0, grup = {}, milik = {};
  res.forEach(function (r) {
    if (!boleh(r.kamar)) return;
    milik[r.grup] = true;
    if (r.status === 'menginap' || (r.status === 'pesan' && r.checkin <= hari && hari < r.checkout)) terisi[r.kamar] = true;
    if ((r.status === 'menginap' || r.status === 'selesai') && !grup[r.grup]) { grup[r.grup] = true; var s = infoGrup_(r.grup, res, tambah, bayar, rental).sisa; if (s > 0) sisa += s; }
  });
  if (izin) rental.forEach(function (v) { if (izin.indexOf(v.lokasi) !== -1) milik[v.grup] = true; });
  return { terisi: Object.keys(terisi).length, kamar: kamar.length, sisa: sisa,
    uang: bayar.filter(function (b) { return b.tanggal === hari && (!izin || milik[b.grup]); }).reduce(function (a, b) { return a + Number(b.jumlah); }, 0) };
}

function aksiLaporan_(d, sesi) {
  return bacaSekali_(function () {
    var L = laporanLengkap_(d), u = unitLaporan_(sesi); // admin yang memegang satu homestay: rekap homestay (gabungan kedua lokasi) tidak ikut
    L.unit = u; L.semua = adminSemua_(sesi);
    if (L.semua) return L;
    L.bulan = saringBulan_(L.bulan, u); L.hariIni = saringHariIni_(L.hariIni, u);
    L.tahun = L.tahun.map(function (t) { return { bulan: t.bulan, ringkas: saringRingkas_(t.ringkas, u) }; });
    if (u.indexOf('homestay') === -1) L.sumber = [];
    return L;
  });
}
function laporanLengkap_(d) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var arsipSet = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { arsipSet[r.bulan] = true; });
  var kini = bulanIni_(), tahun = bulan.slice(0, 4), daftar = [];
  for (var m = 1; m <= 12; m++) {
    var b = tahun + '-' + ('0' + m).slice(-2);
    if (b > kini) break;
    daftar.push(b === bulan ? null : b);
  }
  var utama = laporanBulan_(bulan, false, arsipSet);
  return {
    bulan: utama, hariIni: bulan === kini ? laporanHariIni_() : null, sumber: aturHs_('sumber'),
    tahun: daftar.map(function (b) { var x = b ? laporanBulan_(b, true, arsipSet) : utama; return { bulan: x.bulan, ringkas: x.ringkas }; })
  };
}

function bulanLalu_() { return geserBulan_(bulanIni_(), -1); }

/** Kartu beranda admin: rekap bulan lalu dan keadaan hari ini. */
function aksiBeranda_(d, sesi) {
  return bacaSekali_(function () {
    var B = berandaIsi_(), u = unitLaporan_(sesi), uKerja = unitSesi_(sesi);
    B.unit = uKerja; B.unitLaporan = u; B.semua = adminSemua_(sesi);
    if (B.semua) return B;
    B.lalu.ringkas = saringRingkas_(B.lalu.ringkas, u); B.hariIni = saringHariIni_(B.hariIni, uKerja);
    // Admin yang memegang satu homestay: kartu Homestay hari ini hanya lokasinya
    if (hsSebagian_(sesi)) B.hariIni.homestay = hsHariIni_(B.hariIni.tanggal, lokasiSesi_(sesi));
    B.pengunjung = B.pengunjung.map(function (p) {
      return { bulan: p.bulan, hsOrang: u.indexOf('homestay') !== -1 ? p.hsOrang : 0, hsTamu: u.indexOf('homestay') !== -1 ? p.hsTamu : 0, hsMalam: u.indexOf('homestay') !== -1 ? p.hsMalam : 0,
        gymTamu: u.indexOf('gym') !== -1 ? p.gymTamu : 0, gymMember: u.indexOf('gym') !== -1 ? p.gymMember : 0 };
    });
    return B;
  });
}
function berandaIsi_() {
  var arsipSet = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { arsipSet[r.bulan] = true; });
  var lalu = laporanBulan_(bulanLalu_(), true, arsipSet);
  // Pengunjung 12 bulan terakhir: tamu homestay (orang, malam) dan pengunjung gym (tamu harian, paket member)
  var kini = bulanIni_(), pengunjung = [];
  for (var i = 11; i >= 0; i--) {
    var b = geserBulan_(kini, -i), x = b === lalu.bulan ? lalu : laporanBulan_(b, true, arsipSet), n = function (o, k) { return Number(o[k]) || 0; };
    pengunjung.push({ bulan: b, hsOrang: n(x.homestay, 'orang') || n(x.homestay, 'tamu'), hsTamu: n(x.homestay, 'tamu'), hsMalam: n(x.homestay, 'malam'),
      gymTamu: n(x.gym, 'tamu'), gymMember: n(x.gym, 'paket') });
  }
  return { lalu: { bulan: lalu.bulan, ringkas: lalu.ringkas, arsip: lalu.arsip }, hariIni: laporanHariIni_(), pengunjung: pengunjung };
}

function escHtml_(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/** Pemicu tanggal 1 pukul 08.00: email rekap bulan lalu dan hasil Cek Keamanan ke pemilik akun Google. */
function laporanBulanan() { return jalankanPemicu_('laporanBulanan', laporanBulananIsi_); }
function laporanBulananIsi_() {
  var arsipSet = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { arsipSet[r.bulan] = true; });
  var bulan = bulanLalu_(), L = laporanBulan_(bulan, false, arsipSet), r = L.ringkas, cek = aksiCekKeamanan_().hasil;
  var baris = function (k, v) { return '<tr><td style="padding:4px 12px 4px 0">' + escHtml_(k) + '</td><td style="padding:4px 0;text-align:right"><b>' + escHtml_(v) + '</b></td></tr>'; };
  var masalah = cek.filter(function (x) { return !x.ok; });
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c1a15">' +
    '<h2 style="margin:0 0 4px">Rekap Tri Putri, ' + escHtml_(bulan) + '</h2>' +
    '<p style="margin:0 0 16px;color:#67625a">Dikirim otomatis setiap tanggal 1. Arsip bulan lalu berjalan otomatis tanggal ' + APP.TANGGAL_ARSIP + '.</p>' +
    '<table>' + baris('Laba bersih gabungan', rp_(r.labaBersih)) + baris('Laba kotor gabungan', rp_(r.laba)) + baris('Biaya operasional', rp_(r.biaya)) +
    baris('Toko: laba iPos + admin - margin barang rumah', rp_(r.labaToko)) + baris('Gym: pendapatan - modal minuman - barang pakai - kas', rp_(r.gymBersih)) + baris('Homestay: uang diterima - breakfast - kas', rp_(r.homestayBersih)) +
    baris('Barang toko untuk rumah', rp_(r.rumah)) + baris('Margin barang rumah (dipotong dari laba toko, ' + r.persenLaba + '%)', rp_(r.marginRumah)) + '</table>' +
    '<h3 style="margin:20px 0 6px">Cek Keamanan</h3>' +
    (masalah.length ? '<ul>' + masalah.map(function (x) { return '<li><b>' + escHtml_(x.judul) + '</b>: ' + escHtml_(x.pesan) + '</li>'; }).join('') + '</ul>'
      : '<p>Semua pemeriksaan aman.</p>') +
    '<p style="color:#67625a;font-size:13px">Rincian lengkap ada di menu Laporan Gabungan.</p></div>';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: 'Rekap Tri Putri ' + bulan + (masalah.length ? ' (' + masalah.length + ' hal perlu dicek)' : ''), htmlBody: html });
  denganKunci_(function () { catat_(SISTEM, 'EMAIL_LAPORAN', bulan + (masalah.length ? ', ' + masalah.length + ' hal perlu dicek' : '')); });
  return { bulan: bulan, masalah: masalah.length };
}

// ================= Pemantau.gs =================
/**
 * PEMANTAU TEKNIS (umur panjang aplikasi)
 * - Setiap pemicu otomatis mencatat kapan terakhir berhasil / gagal.
 * - Sekali sehari kesehatan aplikasi diperiksa: pemicu macet, backup / arsip terlambat, Drive hampir penuh, keutuhan log dan arsip.
 *   Diperiksa dari pemicu jam-an; kalau pemicu itu sendiri mati, dari pemakaian aplikasi (permintaan staff).
 * - Masalah teknis dikirim ke EMAIL TEKNIS (diatur superadmin di Pengaturan Sistem; kosong = pemilik akun Google), bukan ke lonceng.
 * - Pengaturan sistem: email teknis dan batas angka yang dulu tertanam di kode (pengeluaran kas, jumlah kamar, dll.).
 * - Hitung ulang rekap bulanan dari catatan asli (database utama + arsip).
 */

// ---------- Pengaturan sistem ----------
var BATAS_BAWAAN = { kasMaks: 5000000, kamarMaks: 80, layananMaks: 40, extendMaks: 60, bonusAdmin: 31, bonusStaff: 2 };
var BATAS_RENTANG = {
  kasMaks: [100000, 1000000000, 'Pengeluaran kas paling banyak'], kamarMaks: [1, 150, 'Jumlah kamar paling banyak'], // daftar kamar disimpan di satu sel Sheets (maks 50.000 karakter, ±200 kamar)
  layananMaks: [1, 200, 'Jumlah layanan homestay paling banyak'], extendMaks: [1, 365, 'Extend paling banyak (malam)'],
  bonusAdmin: [0, 365, 'Bonus member oleh admin paling banyak (hari)'], bonusStaff: [0, 365, 'Bonus member oleh staff paling banyak (hari)']
};
function batas_(k) {
  var b = ambilAtur_('sistem.batas', {}) || {};
  var v = Number(b[k]);
  return isFinite(v) && v >= BATAS_RENTANG[k][0] && v <= BATAS_RENTANG[k][1] ? v : BATAS_BAWAAN[k];
}
function semuaBatas_() { var o = {}; Object.keys(BATAS_BAWAAN).forEach(function (k) { o[k] = batas_(k); }); return o; }

function emailPemilik_() { try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; } }
/** Alamat email teknis: yang diatur superadmin, atau pemilik akun Google kalau kosong. */
function emailTeknis_() { return String(ambilAtur_('sistem.emailTeknis', '') || '') || emailPemilik_(); }
function cekEmail_(v) {
  v = String(v || '').trim().toLowerCase();
  if (v && (v.length > 120 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(v))) throw tolak_('Alamat email tidak valid.');
  return v;
}

function aksiSistemAtur_() {
  return { emailTeknis: String(ambilAtur_('sistem.emailTeknis', '') || ''), emailPemilik: emailPemilik_(), emailTerakhir: emailTerakhir_(), batas: semuaBatas_(), bawaan: BATAS_BAWAAN,
    rentang: BATAS_RENTANG, kesehatan: ringkasPemicu_(), drive: infoDrive_() };
}
function aksiSistemSimpan_(d, sesi) {
  var beda = [];
  if (d.emailTeknis !== undefined) {
    var e = cekEmail_(d.emailTeknis), lama = String(ambilAtur_('sistem.emailTeknis', '') || '');
    if (e !== lama) { setAtur_('sistem.emailTeknis', e); beda.push('email teknis ' + (lama || '(pemilik akun)') + ' > ' + (e || '(pemilik akun)')); }
  }
  if (d.batas !== undefined) {
    if (!d.batas || typeof d.batas !== 'object' || Array.isArray(d.batas)) throw tolak_('Batas tidak valid.');
    var baru = {}, kini = semuaBatas_();
    Object.keys(BATAS_BAWAAN).forEach(function (k) {
      var v = d.batas[k] === undefined || d.batas[k] === '' ? kini[k] : Number(d.batas[k]), r = BATAS_RENTANG[k];
      if (!isFinite(v) || Math.floor(v) !== v || v < r[0] || v > r[1]) throw tolak_(r[2] + ' harus ' + r[0].toLocaleString('id-ID') + ' sampai ' + r[1].toLocaleString('id-ID') + '.');
      baru[k] = v;
    });
    if (baru.bonusStaff > baru.bonusAdmin) throw tolak_('Bonus oleh staff tidak boleh lebih besar dari bonus oleh admin.');
    var kamar = aturHs_('kamar').length, layanan = aturHs_('layanan').length;
    if (baru.kamarMaks < kamar) throw tolak_('Sudah ada ' + kamar + ' kamar, jadi batasnya tidak boleh kurang dari itu.');
    if (baru.layananMaks < layanan) throw tolak_('Sudah ada ' + layanan + ' layanan, jadi batasnya tidak boleh kurang dari itu.');
    var ubah = Object.keys(baru).filter(function (k) { return baru[k] !== kini[k]; });
    if (ubah.length) { setAtur_('sistem.batas', baru); beda.push('batas ' + ubah.map(function (k) { return k + ' ' + kini[k] + ' > ' + baru[k]; }).join(', ')); }
  }
  if (beda.length) catat_(sesi, 'SISTEM_PENGATURAN', beda.join('; '));
  return aksiSistemAtur_();
}
function aksiSistemUjiEmail_(d, sesi) {
  // Alamat yang sedang diketik (belum disimpan) boleh diuji; kalau kosong, alamat yang tersimpan (atau pemilik akun)
  var ke = cekEmail_(d.ke) || emailTeknis_();
  if (!ke) throw tolak_('Alamat email teknis belum diisi.');
  try {
    kirimEmail_(ke, 'Uji email teknis', ['Ini email uji dari aplikasi Tri Putri. Kalau email ini sampai, pemberitahuan teknis (Drive hampir penuh, backup atau arsip tidak jalan, dan sebagainya) akan dikirim ke alamat ini.']);
  } catch (e) {
    catatEmail_(ke, 'Uji email teknis', e);
    catat_(sesi, 'SISTEM_UJI_EMAIL', ke + ' GAGAL: ' + String(e.message || e).slice(0, 150));
    throw tolak_('Google menolak mengirim email: ' + String(e.message || e).slice(0, 200) + '. ' + saranEmail_(e));
  }
  catatEmail_(ke, 'Uji email teknis', null);
  catat_(sesi, 'SISTEM_UJI_EMAIL', ke);
  return { ke: ke, sisaKuota: sisaKuotaEmail_() };
}

// ---------- Email teknis ----------
/** Kirim email teknis. baris = daftar paragraf (teks biasa). kunci = cegah dobel: email dengan kunci sama tidak dikirim lagi selama 20 jam. */
function kirimEmailTeknis_(judul, baris, kunci, paksa) {
  var ke = emailTeknis_();
  if (!ke) return false;
  var catat = {};
  if (kunci && !paksa) {
    try { catat = JSON.parse(props_().getProperty('EMAIL_TEKNIS') || '{}'); } catch (e) { catat = {}; }
    if (catat[kunci] && Date.now() - catat[kunci] < 20 * 3600000) return false;
  }
  try { kirimEmail_(ke, judul, baris); catatEmail_(ke, judul, null); }
  catch (e) { console.error(e); catatEmail_(ke, judul, e); return false; } // tidak bisa diemail: tampil di Pengaturan Sistem dan Cek Keamanan; dicoba lagi nanti
  if (kunci && !paksa) {
    // Baru dicatat setelah benar-benar terkirim. Simpan paling banyak 30 kunci terbaru (properti punya batas ukuran)
    catat[kunci] = Date.now();
    var urut = Object.keys(catat).sort(function (a, b) { return catat[b] - catat[a]; }).slice(0, 30), kecil = {};
    urut.forEach(function (k) { kecil[k] = catat[k]; });
    props_().setProperty('EMAIL_TEKNIS', JSON.stringify(kecil));
  }
  return true;
}

/** Kirim satu email teknis. Galat dari Google diteruskan (tidak ditelan). */
function kirimEmail_(ke, judul, baris) {
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c1a15;max-width:640px">' +
    '<h2 style="margin:0 0 12px">' + escHtml_(judul) + '</h2>' +
    baris.map(function (p) { return '<p style="margin:0 0 10px">' + escHtml_(p) + '</p>'; }).join('') +
    '<p style="color:#67625a;font-size:13px;margin-top:18px">Email teknis otomatis dari aplikasi Tri Putri (' + waktuTeks_(Date.now()) + ' WITA). ' +
    'Alamat penerima diatur superadmin di menu Sistem, Pengaturan Sistem.</p></div>';
  MailApp.sendEmail({ to: ke, subject: '[Tri Putri teknis] ' + judul, htmlBody: html, body: judul + '\n\n' + baris.join('\n\n') });
}
/** Hasil email teknis terakhir (berhasil/gagal) disimpan, supaya kegagalan mengirim email tetap kelihatan di aplikasi. */
function catatEmail_(ke, judul, galat) {
  var x = { w: Date.now(), ke: ke, j: String(judul).slice(0, 80), ok: !galat };
  if (galat) x.e = String(galat.message || galat).slice(0, 200);
  props_().setProperty('EMAIL_TERAKHIR', JSON.stringify(x));
}
function emailTerakhir_() { try { return JSON.parse(props_().getProperty('EMAIL_TERAKHIR') || 'null'); } catch (e) { return null; } }
function sisaKuotaEmail_() { try { return MailApp.getRemainingDailyQuota(); } catch (e) { return null; } }
var MANIFEST_EMAIL = 'File appsscript.json di proyek Apps Script belum memuat izin kirim email. Buka editor Apps Script > Project Settings (ikon gerigi) > centang Show "appsscript.json". ' +
  'Kembali ke Editor, buka appsscript.json, ganti seluruh isinya dengan file apps-script-gabungan/appsscript.json dari GitHub, lalu Simpan. ' +
  'Setelah itu pilih fungsi setup, klik Jalankan, setujui izin "Kirim email atas nama Anda", lalu Deploy > Manage deployments > New version.';
/** Saran perbaikan menurut pesan galat Google. */
function saranEmail_(e) {
  var m = String((e && e.message) || e);
  // Daftar izin di appsscript.json tidak memuat izin kirim email: setup saja tidak cukup, file appsscript.json harus diganti dulu
  if (/specified permissions are not sufficient|izin yang ditentukan tidak cukup/i.test(m)) return MANIFEST_EMAIL;
  if (/permission|izin|authori[sz]|otorisasi|scope/i.test(m)) return 'Izin kirim email belum disetujui (di layar izin Google, kotak "Kirim email atas nama Anda" tidak dicentang). Buka editor Apps Script, pilih fungsi setup, klik Jalankan; saat layar izin muncul, centang Pilih semua, lalu Lanjutkan. Kalau layar izin tidak muncul: buka myaccount.google.com/connections, pilih Tri Putri, hapus aksesnya, lalu jalankan setup lagi. Setelah itu Deploy > Manage deployments > New version.';
  if (/quota|kuota|too many|limit/i.test(m)) return 'Kuota email harian Google habis (akun Gmail biasa: 100 email per hari). Coba lagi besok.';
  if (/invalid|tidak valid|recipient/i.test(m)) return 'Periksa lagi alamat emailnya.';
  return 'Coba lagi beberapa menit lagi. Kalau tetap gagal, buka editor Apps Script > Executions untuk melihat rinciannya.';
}

// ---------- Catatan pemicu ----------
var PEMICU = [
  ['arsipOtomatis', 'Arsip bulanan', 0],
  ['backupMingguan', 'Backup mingguan', 9 * 24],
  ['laporanBulanan', 'Email rekap bulanan', 33 * 24],
  ['pengingatTutupKasir', 'Pengingat tutup kasir', 50],
  ['pengingatCheckout', 'Pengingat check-out dan member', 4],
  ['pengingatClosing', 'Pengingat jam closing', 3]
];
function bacaJalan_(fn) { try { return JSON.parse(props_().getProperty('JALAN_' + fn) || '{}'); } catch (e) { return {}; } }
function catatJalan_(fn, ok, pesan) {
  var j = bacaJalan_(fn);
  if (ok) { j.o = Date.now(); j.z = 'o'; } else { j.g = Date.now(); j.e = String(pesan || '').slice(0, 300); j.z = 'g'; } // z = hasil terakhir
  props_().setProperty('JALAN_' + fn, JSON.stringify(j));
}
/** Jalankan isi pemicu: catat berhasil/gagal; kalau gagal, email teknis langsung dan galatnya diteruskan (Google juga mencatatnya). */
function jalankanPemicu_(fn, kerja) {
  try {
    // Pemicu juga menulis data: tunggu setup dijalankan kalau kode baru menambah kolom (email teknis dikirim)
    if (!skemaSiap_()) cekSkemaSiap_();
    var h = kerja();
    catatJalan_(fn, true);
    return h;
  } catch (e) {
    try {
      catatJalan_(fn, false, e && e.message);
      var nama = (PEMICU.filter(function (p) { return p[0] === fn; })[0] || [fn, fn])[1];
      kirimEmailTeknis_(nama + ' gagal berjalan', [nama + ' baru saja gagal dengan pesan: ' + (e && e.message ? e.message : String(e)),
        'Biasanya karena Google sedang bermasalah dan akan berhasil di jadwal berikutnya. Kalau email ini datang lagi, buka Apps Script, menu Eksekusi, untuk melihat rinciannya.'], 'gagal_' + fn);
    } catch (x) { console.error(x); }
    throw e;
  }
}

function ringkasPemicu_() {
  var pasang = Number(props_().getProperty('PASANG_PEMICU') || 0), ada = {};
  try { ScriptApp.getProjectTriggers().forEach(function (t) { ada[t.getHandlerFunction()] = true; }); } catch (e) { /* tanpa izin */ }
  return PEMICU.map(function (p) {
    var j = bacaJalan_(p[0]);
    return { fn: p[0], nama: p[1], terpasang: !!ada[p[0]], terakhirOk: j.o || 0, terakhirGagal: j.g || 0, galat: j.z === 'g' || (!j.z && j.g && (!j.o || j.g > j.o)) ? j.e || '' : '', batasJam: p[2], dipasang: pasang };
  });
}

function infoDrive_() {
  try {
    var pakai = Number(DriveApp.getStorageUsed()), batas = Number(DriveApp.getStorageLimit());
    if (!(batas > 0)) return { pakai: pakai, batas: 0, persen: 0 };
    return { pakai: pakai, batas: batas, persen: Math.round(pakai * 1000 / batas) / 10 };
  } catch (e) { return null; }
}
function gb_(n) { return (Math.round(n / 1e8) / 10).toString().replace('.', ',') + ' GB'; }
function lamaJam_(ms) { var j = Math.floor((Date.now() - ms) / 3600000); return j < 48 ? j + ' jam lalu' : Math.floor(j / 24) + ' hari lalu'; }
function waktuTeks_(ms) { var d = new Date(ms); return tglPendek_(Utilities.formatDate(d, tz_(), 'yyyy-MM-dd')) + ' ' + Utilities.formatDate(d, tz_(), 'HH:mm'); }

/**
 * Daftar masalah teknis: [{ kode, judul, isi }]. lengkap = ikut periksa keutuhan log dan isi arsip (lebih lambat; dari pemicu).
 */
function masalahTeknis_(lengkap) {
  var m = [], kini = Date.now(), pasang = Number(props_().getProperty('PASANG_PEMICU') || 0);
  ringkasPemicu_().forEach(function (p) {
    if (!p.terpasang) { m.push({ kode: 'pasang_' + p.fn, judul: p.nama + ' tidak terpasang', isi: 'Pemicu ' + p.nama + ' tidak ada di Apps Script. Buka editor Apps Script lalu jalankan fungsi setup sekali.' }); return; }
    if (!p.batasJam) return;
    var acuan = Math.max(p.terakhirOk || 0, pasang || 0);
    if (acuan && kini - acuan > p.batasJam * 3600000) {
      m.push({ kode: 'macet_' + p.fn, judul: p.nama + ' tidak berjalan',
        isi: p.nama + (p.terakhirOk ? ' terakhir berhasil ' + waktuTeks_(p.terakhirOk) + ' (' + lamaJam_(p.terakhirOk) + ').' : ' belum pernah berhasil sejak dipasang ' + waktuTeks_(pasang) + '.') +
          (p.galat ? ' Pesan galat terakhir: ' + p.galat : '') + ' Kemungkinan izin akun Google pemilik perlu disetujui ulang: buka editor Apps Script, jalankan setup, lalu setujui izinnya.' });
    } else if (p.galat) {
      m.push({ kode: 'galat_' + p.fn, judul: p.nama + ' gagal pada percobaan terakhir', isi: 'Percobaan ' + waktuTeks_(p.terakhirGagal) + ' gagal: ' + p.galat + '. Akan dicoba lagi di jadwal berikutnya.' });
    }
  });
  // Arsip: bulan yang sudah lewat (sebelum bulan lalu) belum diarsip, atau bulan lalu belum diarsip setelah tanggal arsip + 1.
  // Bulan yang SUDAH diarsip tapi punya catatan susulan (misalnya tamu mitra yang dibayar hostel tanggal 10, atau tamu yang dilunasi
  // belakangan) bukan terlambat: catatan itu ikut ke file arsip bulannya pada arsip berikutnya.
  try {
    var sudah = {}; bacaTabel_('Arsip_Index').forEach(function (r) { sudah[r.bulan] = true; });
    var siap = bulanSiapArsip_(), lalu = geserBulan_(bulanIni_(), -1), tgl = Number(hariIni_().slice(8, 10));
    var telat = siap.filter(function (b) { return !sudah[b] && (b < lalu || (b === lalu && tgl > APP.TANGGAL_ARSIP + 1)); });
    if (telat.length) m.push({ kode: 'arsip_' + telat.join('_'), judul: 'Arsip bulanan terlambat',
      isi: 'Bulan ' + telat.join(', ') + ' seharusnya sudah diarsip tanggal ' + APP.TANGGAL_ARSIP + '. Buka aplikasi, menu Arsip & Backup, lalu tekan Arsipkan sekarang. Kalau gagal, lihat menu Eksekusi di Apps Script.' });
  } catch (e) { m.push({ kode: 'arsip_cek', judul: 'Arsip tidak bisa diperiksa', isi: String(e && e.message || e) }); }
  if (!skemaSiap_()) m.push({ kode: 'setup', judul: 'Setup belum dijalankan setelah pembaruan', isi: 'Kode baru menambah kolom data tapi setup belum dijalankan, jadi penyimpanan ditolak. Buka editor Apps Script lalu jalankan fungsi setup.' });
  var dr = infoDrive_();
  if (dr && dr.batas && dr.persen >= 85) {
    m.push({ kode: dr.persen >= 95 ? 'drive_95' : 'drive_85', judul: dr.persen >= 95 ? 'Google Drive hampir penuh' : 'Google Drive mulai penuh',
      isi: 'Drive akun pemilik terisi ' + String(dr.persen).replace('.', ',') + '% (' + gb_(dr.pakai) + ' dari ' + gb_(dr.batas) + '). Kalau penuh, foto nota, backup, dan arsip gagal tersimpan. ' +
        'Kosongkan sampah Drive dan Gmail, hapus file yang tidak dipakai, atau tambah penyimpanan Google One.' });
  }
  if (lengkap) {
    try { var log = periksaLog_(); if (log) m.push({ kode: 'log', judul: 'Log aktivitas tidak utuh', isi: log + ' Ada yang mengubah sheet Log langsung di Google Sheets.' }); } catch (e) { /* diabaikan */ }
    try {
      var ubah = bacaTabel_('Arsip_Index').slice(-12).filter(function (r) { return !sama_(r.sidik, sidikArsip_(bukaSS_(r.fileId))); }).map(function (r) { return r.bulan; });
      if (ubah.length) m.push({ kode: 'sidik_' + ubah.join('_'), judul: 'Isi file arsip berubah', isi: 'File arsip ' + ubah.join(', ') + ' tidak sama lagi dengan saat diarsip. Periksa riwayat versi file itu di Drive.' });
    } catch (e) { /* diabaikan */ }
  }
  return m;
}

/**
 * Pemeriksaan harian. sumber 'pemicu' (jam-an, lengkap) atau 'pakai' (dari permintaan staff, ringan; hanya kalau pemicu jam-an
 * sudah lebih dari 26 jam tidak memeriksa, artinya pemicunya sendiri mati).
 * Email dikirim saat masalah berubah, diulang 3 hari sekali selama belum beres, dan sekali saat semuanya normal kembali.
 */
function cekKesehatanHarian_(sumber) {
  var p = props_(), akhir = Number(p.getProperty('KESEHATAN_TERAKHIR') || 0), kini = Date.now();
  if (sumber === 'pakai' ? kini - akhir < 26 * 3600000 : kini - akhir < 20 * 3600000) return null;
  p.setProperty('KESEHATAN_TERAKHIR', String(kini)); // dicatat dulu supaya permintaan bersamaan tidak ikut memeriksa
  var m = masalahTeknis_(sumber === 'pemicu');
  var lalu = {}; try { lalu = JSON.parse(p.getProperty('KESEHATAN_EMAIL') || '{}'); } catch (e) { lalu = {}; }
  var tanda = m.map(function (x) { return x.kode; }).sort().join('|');
  var kirim = false, judul;
  if (m.length && (tanda !== lalu.h || kini - (lalu.t || 0) > 3 * 24 * 3600000)) {
    kirim = true; judul = m.length === 1 ? m[0].judul : m.length + ' hal teknis perlu dicek';
  } else if (!m.length && lalu.h) {
    kirim = true; judul = 'Semua kembali normal';
  }
  if (kirim) {
    var baris = m.length ? m.map(function (x) { return x.judul + ': ' + x.isi; }) : ['Masalah teknis yang dilaporkan sebelumnya sudah beres. Pemicu otomatis, arsip, dan ruang Drive normal.'];
    if (sumber === 'pakai') baris.push('Pemeriksaan ini berjalan dari pemakaian aplikasi karena pemeriksaan otomatis jam-an tidak berjalan lebih dari sehari.');
    if (kirimEmailTeknis_(judul, baris)) p.setProperty('KESEHATAN_EMAIL', JSON.stringify({ h: tanda, t: kini }));
  }
  return m;
}

/** Pengingat tiap 3 bulan (Januari, April, Juli, Oktober): unduh salinan backup ke luar akun Google. Dipanggil backup mingguan. */
function pengingatUnduhBackup_() {
  var bulan = bulanIni_(), m = Number(bulan.slice(5, 7));
  if ([1, 4, 7, 10].indexOf(m) === -1 || props_().getProperty('PENGINGAT_UNDUH') === bulan) return false;
  var folder = subfolder_(folderUtama_(), 'Backup');
  var ok = kirimEmailTeknis_('Pengingat: simpan salinan backup di luar akun Google', [
    'Semua data dan backup aplikasi tersimpan di satu akun Google. Kalau akun itu hilang atau ditangguhkan, backup-nya ikut hilang.',
    'Tiga bulan sekali, unduh backup terbaru: buka folder Backup di Drive (' + folder.getUrl() + '), klik kanan file Backup terbaru, Unduh, lalu simpan di laptop atau flashdisk yang aman.',
    'File itu berisi data usaha dan data tamu. Simpan di tempat yang tidak dibagikan.']);
  if (ok) props_().setProperty('PENGINGAT_UNDUH', bulan);
  return ok;
}

// ---------- Hitung ulang rekap dari catatan asli ----------
/** Rekap toko satu bulan dihitung dari tutup kasir bulan itu + catatannya (database utama + arsip bulan itu dan 2 bulan sebelumnya). */
function rekapTokoDariData_(bulan, ssBulan) {
  var sumber = [null], idx = {};
  bacaTabel_('Arsip_Index').forEach(function (r) { idx[r.bulan] = r.fileId; });
  [geserBulan_(bulan, -2), geserBulan_(bulan, -1), bulan].forEach(function (b) { if (idx[b]) sumber.push(b === bulan && ssBulan ? ssBulan : bukaSS_(idx[b])); });
  if (ssBulan && sumber.indexOf(ssBulan) === -1) sumber.push(ssBulan);
  var gabung = function (t, saring) {
    var ada = {}, hasil = [];
    sumber.forEach(function (ss) {
      if (ss && !ss.getSheetByName(t)) return;
      bacaTabel_(t, ss || undefined).forEach(function (r) { if (!ada[r.id] && saring(r)) { ada[r.id] = true; hasil.push(r); } });
    });
    return hasil;
  };
  var tutup = gabung('Toko_Tutup', function (r) { return String(r.tanggal).slice(0, 7) === bulan; }), ids = {};
  tutup.forEach(function (k) { ids[k.id] = true; });
  var rows = tutup.length ? gabung('Toko_Transaksi', function (r) { return ids[r.tutupId]; }) : [];
  var total = {};
  tutup.forEach(function (k) {
    var d = deltaRekapToko_(k, rows.filter(function (r) { return r.tutupId === k.id; }));
    Object.keys(d).forEach(function (x) { total[x] = (total[x] || 0) + d[x]; });
  });
  return total;
}
/** Bandingkan dua rekap: [{ kunci, lama, baru }] yang berbeda. */
function bedaRekap_(lama, baru) {
  var k = {}; Object.keys(lama).concat(Object.keys(baru)).forEach(function (x) { k[x] = true; });
  return Object.keys(k).sort().filter(function (x) { return (Number(lama[x]) || 0) !== (Number(baru[x]) || 0); })
    .map(function (x) { return { kunci: x, lama: Number(lama[x]) || 0, baru: Number(baru[x]) || 0 }; });
}

/**
 * Hitung ulang rekap satu bulan. Toko: dari tutup kasir dan catatannya (berlaku juga untuk bulan berjalan).
 * Gym, homestay, kas, biaya: hanya untuk bulan yang sudah diarsip (bulan berjalan memang dihitung langsung).
 */
function hitungUlangRekap_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null, berubah = [];
  var unit = { toko: function () { return rekapTokoDariData_(bulan, ss); } };
  if (ss) Object.keys(REKAP_ULANG).forEach(function (u) { unit[u] = function () { return REKAP_ULANG[u](bulan, ss); }; });
  Object.keys(unit).forEach(function (u) {
    var baru = unit[u](), lama = bacaRekap_(bulan, u), b = bedaRekap_(lama, baru);
    if (!Object.keys(baru).length && !Object.keys(lama).length) return;
    if (b.length) { simpanRekap_(bulan, u, baru); b.forEach(function (x) { x.unit = u; berubah.push(x); }); }
  });
  if (ss && berubah.length) { idx.sidik = sidikArsip_(ss); ubahBaris_('Arsip_Index', idx); }
  return { bulan: bulan, arsip: !!ss, berubah: berubah };
}
function aksiHitungUlangRekap_(d, sesi) {
  var bulan = String(d.bulan || '');
  if (!/^\d{4}-\d{2}$/.test(bulan) || bulan > bulanIni_()) throw tolak_('Bulan tidak valid.');
  var h = hitungUlangRekap_(bulan);
  catat_(sesi, 'REKAP_ULANG', bulan + ': ' + (h.berubah.length ? h.berubah.length + ' angka diperbaiki (' + h.berubah.slice(0, 6).map(function (x) { return x.unit + '.' + x.kunci + ' ' + x.lama + ' > ' + x.baru; }).join(', ') + ')' : 'sudah cocok'));
  return h;
}
function aksiDaftarRekap_() {
  var b = bacaTabel_('Arsip_Index').map(function (r) { return r.bulan; }), kini = bulanIni_();
  if (b.indexOf(kini) === -1) b.push(kini);
  return { bulan: b.sort() };
}

// ---------- Penjaga setup setelah pembaruan ----------
// Kode baru yang menambah kolom butuh setup supaya kolom di Sheets ikut bertambah. Kalau setup lupa dijalankan, data yang disimpan bisa
// masuk ke kolom yang salah. Setup mencatat sidik susunan kolom (SKEMA); selama sidiknya berbeda, penyimpanan ditolak dan email teknis dikirim.
function sidikSkema_() {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(SKEMA))).slice(0, 16);
}
function skemaSiap_() { return props_().getProperty('SETUP_SKEMA') === sidikSkema_(); }
function cekSkemaSiap_() {
  if (skemaSiap_()) return;
  kirimEmailTeknis_('Setup belum dijalankan setelah pembaruan', ['Kode aplikasi baru sudah dipasang dan menambah kolom data, tapi fungsi setup belum dijalankan. Sampai setup dijalankan, staff tidak bisa menyimpan catatan (melihat data tetap bisa).',
    'Buka editor Apps Script, pilih fungsi setup, lalu klik Jalankan. Data tidak dihapus.'], 'setup_skema');
  throw tolak_('Aplikasi baru diperbarui dan setup belum dijalankan pemiliknya, jadi data belum bisa disimpan. Kabari admin, lalu coba lagi setelah setup dijalankan.', 'SETUP');
}

// ================= UjiBeban.gs =================
/**
 * UJI BEBAN. Jalankan ujiBeban dari editor Apps Script.
 * Membuat file TERPISAH berisi data palsu (bawaan 45.000 baris sebulan), mengukur lama setiap aksi,
 * lalu membuang file itu ke sampah. Database asli, log, dan sesi tidak disentuh.
 * Hasilnya muncul di Execution log.
 */
var _ujiLogAkhir = '';

function ujiBeban() { return ujiBebanJumlah_(45000); }

function ujiBebanJumlah_(jumlah) {
  if (_dbUji) throw new Error('Uji beban sedang berjalan.');
  var hasil = [], hari = hariIni_(), bulan = hari.slice(0, 7), file = null;
  var ukur = function (nama, fn) {
    var t = Date.now(), ket = '';
    try { var r = fn(); ket = r && r.ket ? r.ket : ''; } catch (e) { ket = 'GAGAL: ' + e.message; }
    hasil.push({ aksi: nama, detik: (Date.now() - t) / 1000, ket: ket });
  };
  var sesi = { u: 'UJI', r: 'superadmin', n: 'Uji beban', k: 'ujibeban', _k: 'uji' };
  try {
    var ss = SpreadsheetApp.create('UJI BEBAN Tri Putri (boleh dihapus)');
    file = DriveApp.getFileById(ss.getId());
    file.moveTo(folderUtama_());
    _ssCache[ss.getId()] = ss;
    _dbUji = ss.getId(); _aturCache = null; _ujiLogAkhir = '';
    Object.keys(SKEMA).forEach(function (n) { siapkanSheet_(ss, n); });

    // ---------- Isi data palsu: 55% toko, 30% kunjungan gym, 10% minuman, sisanya log ----------
    var nToko = Math.round(jumlah * 0.55), nGym = Math.round(jumlah * 0.3), nJual = Math.round(jumlah * 0.1), nLog = jumlah - nToko - nGym - nJual;
    var tglKe = function (i, n) { return geserHari_(bulan + '-01', Math.min(27, Math.floor(i / n * 28))); };
    var isi = function (nama, n, buat) {
      for (var a = 0; a < n; a += 5000) {
        var blok = [];
        for (var i = a; i < Math.min(n, a + 5000); i++) blok.push(buat(i));
        tambahBaris_(nama, blok, ss);
      }
    };
    var jenis = ['transfer', 'tarik', 'rumah', 'breakfast', 'nontunai', 'bon', 'galon', 'supplier'];
    ukur('Isi ' + nToko + ' baris toko', function () {
      isi('Toko_Transaksi', nToko, function (i) {
        var buka = i >= nToko - 60, tgl = buka ? hari : tglKe(i, nToko);
        return { id: 'T' + i.toString(36) + 'u', tanggal: tgl, jenis: jenis[i % jenis.length], nama: 'Uji ' + (i % 50), bank: 'BRI', nominal: String(10000 + (i % 90) * 1000),
          admin: '5000', metode: 'tunai', tutupId: buka ? '' : 'K' + tgl.replace(/-/g, ''), oleh: 'UJI', olehNama: 'Uji', dibuat: tgl + 'T10:00:00' };
      });
      tambahBaris_('Toko_Tutup', [{ id: 'K' + geserHari_(hari, -1).replace(/-/g, ''), tanggal: geserHari_(hari, -1), sisa: '1000000', seharusnya: '0', rincian: '{}', sebelum: '{}' }], ss);
      setAtur_('toko.terakhir', { tanggal: geserHari_(hari, -1), sisa: 1000000, id: 'K' + geserHari_(hari, -1).replace(/-/g, '') });
    });
    ukur('Isi ' + nGym + ' kunjungan + ' + nJual + ' minuman gym', function () {
      isi('Gym_Kunjungan', nGym, function (i) {
        var tgl = i >= nGym - 80 ? hari : tglKe(i, nGym);
        return { id: 'K' + i.toString(36) + 'u', tanggal: tgl, nama: 'Tamu', kategori: 'local', paket: '1x', paketNama: '1 Time Pass', harga: '15000',
          metode: 'tunai', status: i % 997 === 0 ? 'belum' : 'lunas', mulai: tgl, sampai: tgl, memberId: i % 40 === 0 ? 'M' + (i % 200) + 'uji' : '', oleh: 'UJI', olehNama: 'Uji', dibuat: tgl + 'T10:00:00' };
      });
      isi('Gym_Penjualan', nJual, function (i) {
        var tgl = i >= nJual - 30 ? hari : tglKe(i, nJual);
        return { id: 'J' + i.toString(36) + 'u', nota: 'N' + Math.floor(i / 2).toString(36) + 'u', tanggal: tgl, item: 'aqua', nama: 'Aqua', jumlah: '1', harga: '5000', total: '5000', metode: 'tunai', oleh: 'UJI', olehNama: 'Uji', dibuat: tgl + 'T10:00:00' };
      });
      setAtur_('gym.barang', [{ id: 'aqua', nama: 'Aqua', harga: 5000, stok: 100000 }]);
    });
    ukur('Isi ' + nLog + ' baris log', function () {
      isi('Log', nLog, function (i) { return { id: 'L' + i.toString(36) + 'u', waktu: hari + 'T10:00:00', userId: 'UJI', username: 'uji', aksi: 'UJI', rincian: 'data uji' }; });
    });
    SpreadsheetApp.flush();

    // ---------- Ukur aksi yang dipakai staff sehari-hari ----------
    ukur('Buka Catatan Toko', function () { return { ket: aksiTokoHariIni_({}, sesi).transaksi.length + ' catatan terbuka' }; });
    var idBaru;
    ukur('Simpan transfer baru', function () { idBaru = aksiTokoSimpan_({ jenis: 'transfer', nominal: 500000, bank: 'BRI', admin: 5000 }, sesi).id; });
    ukur('Ubah catatan toko', function () { aksiTokoSimpan_({ id: idBaru, jenis: 'transfer', nominal: 600000, bank: 'BRI', admin: 5000 }, sesi); });
    ukur('Hapus catatan toko', function () { aksiTokoHapus_({ id: idBaru }, sesi); });
    ukur('Tutup kasir', function () {
      var rows = transaksiTerbuka_(), s = hitungTutup_(rows, 1000000, 2000000).seharusnya;
      aksiTokoTutup_({ tanggal: hari, penjualan: 2000000, laba: 200000, fisik: s, setor: 0, seharusnya: s }, sesi);
      return { ket: rows.length + ' catatan ditutup' };
    });
    ukur('Buka Kasir Gym', function () { var g = aksiGymHariIni_({}, sesi); return { ket: g.kunjungan.length + ' tamu hari ini, ' + g.belum.length + ' belum bayar' }; });
    var idGym;
    ukur('Simpan tamu harian', function () { idGym = aksiGymSimpan_({ kategori: 'local', paket: '1x', metode: 'tunai' }, sesi).id; });
    ukur('Ubah tamu harian', function () { aksiGymSimpan_({ id: idGym, kategori: 'foreigner', paket: '1x', metode: 'tunai' }, sesi); });
    ukur('Jual minuman', function () { aksiGymJual_({ isi: [{ id: 'aqua', jumlah: 2 }], metode: 'tunai' }, sesi); });
    ukur('Buka Member', function () { return { ket: aksiGymMember_({}, sesi).member.length + ' member' }; });
    ukur('Laporan gabungan bulan ini', function () { aksiLaporan_({ bulan: bulan }, sesi); });
    ukur('Riwayat gym sebulan (admin)', function () { aksiGymRiwayat_({ bulan: bulan }, sesi); });
    ukur('Baca seluruh tabel toko (pembanding)', function () { return { ket: bacaTabel_('Toko_Transaksi').length + ' baris' }; });
  } finally {
    _dbUji = null; _aturCache = null; _ujiLogAkhir = '';
    if (file) { try { file.setTrashed(true); } catch (e) { console.error(e); } }
  }
  var teks = hasil.map(function (h) { return ('     ' + h.detik.toFixed(2)).slice(-7) + ' dtk  ' + h.aksi + (h.ket ? '  (' + h.ket + ')' : ''); }).join('\n');
  console.log('HASIL UJI BEBAN (' + jumlah + ' baris)\n' + teks + '\nFile uji sudah dibuang ke sampah Drive.');
  return hasil;
}

// ================= Setup.gs =================
/**
 * Dijalankan dari editor Apps Script.
 *   setup              : pertama kali, dan setelah kode diperbarui. Data tidak dihapus.
 *   pulihkanSuperadmin : bila superadmin lupa password atau kehilangan HP.
 * Kode aktivasi hanya muncul di Execution log milik pemilik script.
 */
/** Member yang masa aktifnya belum selesai dan belum punya tanggal mulai: dihitung dari rantai paketnya (yang masih ada di database utama). */
function migrasiMulaiMember_() {
  var hari = hariIni_(), per = {}, n = 0;
  bacaTabel_('Gym_Kunjungan').forEach(function (k) { if (k.memberId && k.mulai && k.sampai) (per[k.memberId] = per[k.memberId] || []).push(k); });
  bacaTabel_('Gym_Member').forEach(function (m) {
    if (m.mulai || !m.sampai || m.sampai < hari || !per[m.id]) return;
    var awal = '', akhir = '';
    per[m.id].sort(function (a, b) { return a.mulai < b.mulai ? -1 : 1; }).forEach(function (k) {
      if (!akhir || geserHari_(akhir, 1) < k.mulai) awal = k.mulai;
      if (k.sampai > akhir) akhir = k.sampai;
    });
    if (akhir === m.sampai && awal > hari) { m.mulai = awal; ubahBaris_('Gym_Member', m); n++; }
  });
  return n;
}

function setup() {
  // Layar izin Google bercentang (sejak 2025): izin yang tidak dicentang (misalnya "Kirim email atas nama Anda") membuat fitur itu gagal.
  // Perintah ini menghentikan setup dan menampilkan lagi layar izin sampai SEMUA izin di appsscript.json disetujui.
  if (typeof ScriptApp.requireAllScopes === 'function') ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  denganKunci_(function () {
    var p = props_();
    if (!p.getProperty('SECRET')) {
      if (p.getProperty('DB_ID')) throw new Error('SECRET hilang padahal database sudah ada. Jangan lanjut, periksa Script Properties.');
      p.setProperty('SECRET', [1, 2, 3, 4].map(function () { return Utilities.getUuid().replace(/-/g, ''); }).join(''));
    }

    // Sengaja tidak mencari folder bernama sama, supaya tidak memakai folder yang sudah dibagikan
    var folder;
    if (p.getProperty('FOLDER_ID')) {
      folder = folderUtama_();
    } else {
      folder = DriveApp.getRootFolder().createFolder(APP.FOLDER);
      p.setProperty('FOLDER_ID', folder.getId());
    }
    ['Arsip', 'Backup', 'Foto'].forEach(function (n) { subfolder_(folder, n); });

    var ss;
    if (p.getProperty('DB_ID')) {
      ss = dbUtama_();
    } else {
      ss = SpreadsheetApp.create(APP.DB_NAMA);
      DriveApp.getFileById(ss.getId()).moveTo(folder);
      p.setProperty('DB_ID', ss.getId());
      _ssCache[ss.getId()] = ss;
    }
    Object.keys(SKEMA).forEach(function (n) { siapkanSheet_(ss, n); });
    ss.getSheets().forEach(function (sh) { if (!SKEMA[sh.getName()] && sh.getLastRow() === 0) ss.deleteSheet(sh); });

    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (['arsipOtomatis', 'backupMingguan', 'laporanBulanan', 'pengingatTutupKasir', 'pengingatCheckout', 'pengingatClosing'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('arsipOtomatis').timeBased().onMonthDay(APP.TANGGAL_ARSIP).atHour(2).create();
    ScriptApp.newTrigger('backupMingguan').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
    ScriptApp.newTrigger('laporanBulanan').timeBased().onMonthDay(1).atHour(8).create();
    ScriptApp.newTrigger('pengingatTutupKasir').timeBased().everyDays(1).atHour(7).create();
    ScriptApp.newTrigger('pengingatCheckout').timeBased().everyHours(1).create();
    ScriptApp.newTrigger('pengingatClosing').timeBased().everyMinutes(15).create(); // lonceng 30 menit sebelum jam closing
    p.setProperty('PASANG_PEMICU', String(Date.now())); // acuan pemantau: pemicu yang belum pernah jalan sejak dipasang

    // Sekali saja (v2.6): Staff Gym tidak lagi otomatis memegang homestay gym. Supaya kerja hari ini tidak berubah,
    // akun Staff Gym yang sudah ada diberi akses tambahan Staff Homestay lokasi gym. Superadmin bisa mencabutnya nanti.
    if (!ambilAtur_('migrasi.staffGymHomestay', false)) {
      var dipindah = [];
      bacaTabel_('Users').forEach(function (x) {
        if (x.role !== 'staffgym') return;
        var a = String(x.akses || '').split(',').filter(Boolean);
        if (a.indexOf('staffhomestay') === -1) a.push('staffhomestay');
        x.akses = a.join(','); if (!x.lokasi) x.lokasi = 'gym';
        ubahBaris_('Users', x); matikanSesi_(x.id); dipindah.push(x.username);
      });
      setAtur_('migrasi.staffGymHomestay', true);
      if (dipindah.length) catat_(SISTEM, 'MIGRASI', 'Staff Gym diberi akses tambahan Staff Homestay lokasi gym: ' + dipindah.join(', '));
    }

    // v2.30: tanggal mulai masa aktif member (paket yang mulainya nanti). Diisi dari catatan paket di database utama.
    var diisi = migrasiMulaiMember_();
    if (diisi) catat_(SISTEM, 'MIGRASI', diisi + ' member diberi tanggal mulai masa aktif.');

    // Sekali (v2.11): nomor member untuk kartu
    var bernomor = migrasiNomorMember_();
    if (bernomor) catat_(SISTEM, 'MIGRASI', bernomor + ' member lama diberi nomor kartu.');

    if (!bacaTabel_('Users').length) {
      // Username dibuat acak supaya tidak bisa ditebak ("admin")
      var u = {
        id: 'U' + acakHex_().slice(0, 12), username: 'bos' + kodeAcak_(5).toLowerCase(), nama: 'Superadmin',
        role: 'superadmin', aktif: 'TRUE', totpAktif: 'FALSE', dibuat: sekarangIso_()
      };
      var kode = buatAktivasi_(u);
      tambahBaris_('Users', [u]);
      catat_(SISTEM, 'SETUP', 'Superadmin pertama dibuat');
      tampilkanAktivasi_(u, kode);
    }
    p.setProperty('SETUP_SKEMA', sidikSkema_()); // susunan kolom di Sheets sudah sesuai kode ini
    // Izin kirim email (email teknis dan rekap bulanan) harus tercantum di appsscript.json
    try { MailApp.getRemainingDailyQuota(); } catch (e) { console.log('PERHATIAN: email belum bisa dikirim. ' + saranEmail_(e) + ' (' + (e.message || e) + ')'); }
    console.log('Setup selesai. Folder Drive: ' + folder.getUrl());
  });
}

function tampilkanAktivasi_(u, kode) {
  console.log('AKTIVASI SUPERADMIN\nUsername : ' + u.username + '\nKode     : ' + kode +
    '\nBuka aplikasi > Aktivasi akun. Berlaku ' + APP.AKTIVASI_JAM + ' jam dan hanya sekali pakai.');
}

function pulihkanSuperadmin() {
  denganKunci_(function () {
    var u = cariUser_(function (x) { return x.role === 'superadmin'; });
    if (!u) throw new Error('Tidak ada akun superadmin.');
    var kode = buatAktivasi_(u);
    u.aktif = 'TRUE'; u.totp = ''; u.totpAktif = 'FALSE'; u.totpLangkah = '';
    ubahBaris_('Users', u);
    matikanSesi_(u.id);
    hapusGagal_(u.username);
    catat_(SISTEM, 'PULIHKAN_SUPERADMIN', u.username);
    tampilkanAktivasi_(u, kode);
  });
}

// ================= Code.gs =================
/**
 * Pintu masuk API. Browser mengirim POST { aksi, token, data, reqId } sebagai text/plain.
 * Semua aksi ditolak kecuali terdaftar di rute_, dan hak akses selalu diperiksa di sini.
 *
 *   role   : daftar role yang boleh. '*' = semua yang sudah masuk. Tanpa role = tanpa login.
 *   tulis  : memakai kunci supaya dua penyimpanan tidak bertabrakan, dan anti-dobel lewat reqId
 *   ulang  : harus mengetik password lagi (berlaku 10 menit)
 *   dasar  : tetap boleh walau superadmin belum memasang verifikasi 2 langkah
 *   rahasia: hasilnya tidak disimpan di cache
 *   besar  : boleh membawa foto
 */
function rute_() {
  var S = ['superadmin'], A = ['superadmin', 'admin'], T = ['superadmin', 'admin', 'stafftoko'], G = ['superadmin', 'admin', 'staffgym'];
  var H = ['superadmin', 'admin', 'staffhomestay', 'stafftoko', 'staffgym']; // pengeluaran kas dan lonceng: semua staff (laci lokasinya)
  var HS = ['superadmin', 'admin', 'staffhomestay']; // homestay dan rental: staff lain hanya lewat akses tambahan Staff Homestay
  return {
    masuk:         { f: aksiMasuk_, tulis: true, saring: saringMasuk_ },
    aktivasi:      { f: aksiAktivasi_, tulis: true, saring: saringMasuk_ },

    profil:        { f: aksiProfil_, role: '*', dasar: true },
    keluar:        { f: aksiKeluar_, role: '*', dasar: true, tulis: true },
    akunSaya:      { f: aksiAkunSaya_, role: '*', dasar: true },
    konfirmasi:    { f: aksiKonfirmasi_, role: '*', dasar: true, tulis: true },
    gantiPassword: { f: aksiGantiPassword_, role: '*', dasar: true, tulis: true },
    ubahNama:      { f: aksiUbahNamaSaya_, role: '*', dasar: true, tulis: true },
    keluarkanLain: { f: aksiKeluarkanLain_, role: '*', dasar: true, tulis: true },
    keluarkanPerangkat: { f: aksiKeluarkanPerangkat_, role: '*', dasar: true, tulis: true },
    mulai2fa:      { f: aksiMulai2fa_, role: '*', dasar: true, tulis: true, ulang: true, rahasia: true },
    aktifkan2fa:   { f: aksiAktifkan2fa_, role: '*', dasar: true, tulis: true, ulang: true },
    matikan2fa:    { f: aksiMatikan2fa_, role: '*', tulis: true, ulang: true },

    daftarAkun:    { f: aksiDaftarAkun_, role: S },
    buatAkun:      { f: aksiBuatAkun_, role: S, tulis: true, ulang: true, rahasia: true },
    ubahAkun:      { f: aksiUbahAkun_, role: S, tulis: true, ulang: true },
    resetAkun:     { f: aksiResetAkun_, role: S, tulis: true, ulang: true, rahasia: true },

    lihatLog:      { f: aksiLihatLog_, role: S },
    cekKeamanan:   { f: aksiCekKeamanan_, role: S },
    daftarArsip:   { f: aksiDaftarArsip_, role: S },
    arsipkan:      { f: aksiArsipkan_, role: S, tulis: true, ulang: true },
    backup:        { f: aksiBackup_, role: S, tulis: true, ulang: true },
    kosongkanLatihan: { f: aksiKosongkanLatihan_, role: S, tulis: true, ulang: true },

    lihatFoto:     { f: aksiLihatFoto_, role: '*' }, // akses per unit diperiksa di dalam

    tokoHariIni:   { f: aksiTokoHariIni_, role: T, unit: 'toko' },
    tokoSimpan:    { f: aksiTokoSimpan_, role: T, tulis: true, besar: true, unit: 'toko' },
    tokoHapus:     { f: aksiTokoHapus_, role: T, tulis: true, unit: 'toko' },
    tokoTutup:     { f: aksiTokoTutup_, role: A, tulis: true, unit: 'toko' }, // tutup kasir hanya admin dan superadmin
    tokoStok:      { f: aksiTokoStok_, role: T, unit: 'toko' },
    tokoOpname:    { f: aksiTokoOpname_, role: T, tulis: true, unit: 'toko' },
    tokoBon:       { f: aksiTokoBon_, role: T, unit: 'toko' },
    tokoOpnameBon: { f: aksiTokoOpnameBon_, role: T, tulis: true, unit: 'toko' },
    tokoRiwayat:   { f: aksiTokoRiwayat_, role: A, unit: 'toko' },
    tokoDetail:    { f: aksiTokoDetail_, role: A, unit: 'toko' },
    tokoBukaUlang: { f: aksiTokoBukaUlang_, role: A, tulis: true, ulang: true, unit: 'toko' },
    tokoBonAwal:   { f: aksiTokoBonAwal_, role: A, tulis: true, ulang: true, unit: 'toko' },
    tokoAtur:      { f: aksiTokoAtur_, role: A, unit: 'toko' },
    tokoSimpanAtur:{ f: aksiTokoSimpanAtur_, role: A, tulis: true, unit: 'toko' },

    gymHariIni:    { f: aksiGymHariIni_, role: G, unit: 'gym' },
    gymSimpan:     { f: aksiGymSimpan_, role: G, tulis: true, unit: 'gym' },
    gymHapus:      { f: aksiGymHapus_, role: G, tulis: true, unit: 'gym' },
    gymLunas:      { f: aksiGymLunas_, role: G, tulis: true, unit: 'gym' },
    gymMitra:      { f: aksiGymMitra_, role: A, unit: 'gym' },
    gymMitraTerima: { f: aksiGymMitraTerima_, role: A, tulis: true, unit: 'gym' },
    gymMitraBayar: { f: aksiGymMitraBayar_, role: A, tulis: true, unit: 'gym' },
    gymMember:     { f: aksiGymMember_, role: G, unit: 'gym' },
    gymCariMember: { f: aksiGymCariMember_, role: G, unit: 'gym' },
    gymUbahMember: { f: aksiGymUbahMember_, role: G, tulis: true, unit: 'gym' },
    gymJual:       { f: aksiGymJual_, role: G, tulis: true, unit: 'gym' },
    gymHapusJual:  { f: aksiGymHapusJual_, role: G, tulis: true, unit: 'gym' },
    gymUbahJual:   { f: aksiGymUbahJual_, role: G, tulis: true, unit: 'gym' },
    gymStok:       { f: aksiGymStok_, role: G, unit: 'gym' },
    gymOpname:     { f: aksiGymOpname_, role: G, tulis: true, unit: 'gym' },
    gymRiwayat:    { f: aksiGymRiwayat_, role: A, unit: 'gym' },
    gymAtur:       { f: aksiGymAtur_, role: A, unit: 'gym' },
    gymSimpanAtur: { f: aksiGymSimpanAtur_, role: A, tulis: true, unit: 'gym' },
    gymKasir:      { f: aksiGymKasir_, role: A, unit: 'gym' },
    gymTutup:      { f: aksiGymTutup_, role: A, tulis: true, unit: 'gym' },
    gymRiwayatTutup: { f: aksiGymRiwayatTutup_, role: A, unit: 'gym' },
    gymBukaUlang:  { f: aksiGymBukaUlang_, role: A, tulis: true, ulang: true, unit: 'gym' },
    kasSimpan:     { f: aksiKasSimpan_, role: H, tulis: true, besar: true },
    notif:         { f: aksiNotif_, role: H },
    kasHapus:      { f: aksiKasHapus_, role: H, tulis: true },

    hsPapan:       { f: aksiHsPapan_, role: HS, unit: 'homestay' },
    hsSimpan:      { f: aksiHsSimpan_, role: HS, tulis: true, unit: 'homestay' },
    hsCheckin:     { f: aksiHsCheckin_, role: HS, tulis: true, unit: 'homestay' },
    hsCheckout:    { f: aksiHsCheckout_, role: HS, tulis: true, unit: 'homestay' },
    hsBatal:       { f: aksiHsBatal_, role: HS, tulis: true, unit: 'homestay' },
    hsExtend:      { f: aksiHsExtend_, role: HS, tulis: true, unit: 'homestay' },
    hsPindah:      { f: aksiHsPindah_, role: HS, tulis: true, unit: 'homestay' },
    hsTambahan:    { f: aksiHsTambahan_, role: HS, tulis: true, unit: 'homestay' },
    hsKembali:     { f: aksiHsKembali_, role: HS, tulis: true, unit: 'homestay' },
    hsBayar:       { f: aksiHsBayar_, role: HS, tulis: true, unit: 'homestay' },
    hsHapusItem:   { f: aksiHsHapusItem_, role: HS, tulis: true, unit: 'homestay' },
    hsDetail:      { f: aksiHsDetail_, role: HS, unit: 'homestay' },
    hsRiwayat:     { f: aksiHsRiwayat_, role: A, unit: 'homestay' },
    hsAtur:        { f: aksiHsAtur_, role: A, unit: 'homestay' },
    rentalPapan:   { f: aksiRentalPapan_, role: HS, unit: 'homestay' },
    rentalDetail:  { f: aksiRentalDetail_, role: HS, unit: 'homestay' },
    rentalSimpan:  { f: aksiRentalSimpan_, role: HS, tulis: true, unit: 'homestay' },
    rentalPerpanjang: { f: aksiRentalPerpanjang_, role: HS, tulis: true, unit: 'homestay' },
    rentalKembali: { f: aksiRentalKembali_, role: HS, tulis: true, unit: 'homestay' },
    rentalBatal:   { f: aksiRentalBatal_, role: HS, tulis: true, unit: 'homestay' },
    rentalBayar:   { f: aksiRentalBayar_, role: HS, tulis: true, unit: 'homestay' },
    rentalGanti:   { f: aksiRentalGanti_, role: HS, tulis: true, unit: 'homestay' },
    hsSimpanAtur:  { f: aksiHsSimpanAtur_, role: A, tulis: true, unit: 'homestay' },
    hsFoto:        { f: aksiHsFoto_, role: A, tulis: true, besar: true, unit: 'homestay' },

    laporan:       { f: aksiLaporan_, role: A },
    beranda:       { f: aksiBeranda_, role: A },
    tokoCari:      { f: aksiTokoCari_, role: A, unit: 'toko' },
    biaya:         { f: aksiBiaya_, role: A },
    biayaSimpan:   { f: aksiBiayaSimpan_, role: A, tulis: true, besar: true },
    biayaHapus:    { f: aksiBiayaHapus_, role: A, tulis: true },
    sistemAtur:    { f: aksiSistemAtur_, role: S },
    sistemSimpan:  { f: aksiSistemSimpan_, role: S, tulis: true, ulang: true },
    sistemUjiEmail: { f: aksiSistemUjiEmail_, role: S, tulis: true },
    daftarRekap:   { f: aksiDaftarRekap_, role: S },
    hitungUlangRekap: { f: aksiHitungUlangRekap_, role: S, tulis: true, ulang: true },
    biayaKategori: { f: aksiBiayaKategori_, role: A, tulis: true }
  };
}

function doGet() { return json_({ ok: true }); }

function doPost(e) {
  var isi = (e && e.postData && e.postData.contents) || '', req;
  if (isi.length > APP.MAKS_PERMINTAAN_FOTO) return json_({ ok: false, error: 'Permintaan terlalu besar.' });
  try { req = JSON.parse(isi); } catch (err) { req = null; }
  if (!req || typeof req !== 'object' || Array.isArray(req)) return json_({ ok: false, error: 'Permintaan tidak valid.' });
  // Cadangan pemantau teknis: kalau pemeriksaan jam-an sudah lebih dari sehari tidak berjalan (pemicunya mati), periksa dari sini
  try { cekKesehatanHarian_('pakai'); } catch (x) { console.error(x); }
  return json_(jalankan_(req, isi.length));
}

function jalankan_(req, panjang) {
  var lock = null;
  try {
    var semua = rute_(), aksi = String(req.aksi);
    if (!Object.prototype.hasOwnProperty.call(semua, aksi)) throw tolak_('Aksi tidak dikenal.');
    var r = semua[aksi];
    if (!r.besar && panjang > APP.MAKS_PERMINTAAN) throw tolak_('Permintaan terlalu besar.');
    var sesi = null, kunciReq = null, cache = CacheService.getScriptCache();
    var data = req.data && typeof req.data === 'object' && !Array.isArray(req.data) ? req.data : {};

    if (r.role) {
      sesi = cekSesi_(req.token);
      if (r.role !== '*' && !peranSesi_(sesi).some(function (p) { return r.role.indexOf(p) !== -1; })) throw tolak_('Anda tidak punya akses ke fitur ini.', 'AKSES');
      if (sesi.w && !r.dasar) throw tolak_('Pasang verifikasi 2 langkah dulu.', 'WAJIB_2FA');
      // Kode baru menambah kolom tapi setup belum dijalankan: simpan ditolak supaya data tidak masuk kolom yang salah
      if (r.tulis && !r.dasar) cekSkemaSiap_();
      // Admin yang dibatasi superadmin hanya membuka fitur usaha yang dipegangnya
      if (r.unit && sesi.r === 'admin' && unitSesi_(sesi).indexOf(r.unit) === -1) throw tolak_('Akun admin Anda tidak memegang usaha ini.', 'AKSES');
      batasLaju_(sesi._k);
    }
    if (r.saring) r.saring(data);

    if (r.tulis) {
      if (sesi) {
        if (!/^[a-z0-9]{12,40}$/.test(String(req.reqId || ''))) throw tolak_('Permintaan tidak lengkap. Muat ulang aplikasi.');
        kunciReq = 'req_' + sesi.u + '_' + aksi + '_' + req.reqId;
      }
      lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) { lock = null; throw tolak_('Server sedang sibuk. Coba lagi sebentar.', 'SIBUK'); }
      if (sesi) {
        var lama = cache.get(kunciReq);
        if (lama) return JSON.parse(lama);
        sesi = cekSesi_(req.token); // bisa saja dicabut selama menunggu kunci
      }
    }
    if (r.ulang && !(sesi.s > Date.now())) throw tolak_('Masukkan password untuk melanjutkan.', 'KONFIRMASI');

    var hasil = { ok: true, data: r.f(data, sesi) };
    // Halaman usaha membawa tanggal tutup kasir terakhir tiap laci, untuk isian tanggal catat susulan
    if (r.unit && !r.tulis && hasil.data && typeof hasil.data === 'object' && !Array.isArray(hasil.data) && !hasil.data.susulan) hasil.data.susulan = infoSusulan_();
    if (kunciReq) {
      cache.put(kunciReq, JSON.stringify(r.rahasia ? { ok: false, error: 'Permintaan ini sudah diproses.' } : hasil), 900);
    }
    return hasil;
  } catch (err) {
    if (err && err.aman) return { ok: false, error: err.message, kode: err.kode, data: err.data };
    // Rincian kesalahan hanya masuk ke log pemilik script, tidak dikirim ke browser
    console.error(err && err.stack ? err.stack : err);
    return { ok: false, error: 'Terjadi kesalahan di server.', kode: 'SERVER' };
  } finally {
    if (lock) { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
