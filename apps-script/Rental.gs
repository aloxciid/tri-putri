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
