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
