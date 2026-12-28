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
  var H = ['superadmin', 'admin', 'staffhomestay', 'stafftoko', 'staffgym']; // homestay: staff toko dan gym di lokasinya masing-masing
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

    tokoHariIni:   { f: aksiTokoHariIni_, role: T },
    tokoSimpan:    { f: aksiTokoSimpan_, role: T, tulis: true, besar: true },
    tokoHapus:     { f: aksiTokoHapus_, role: T, tulis: true },
    tokoTutup:     { f: aksiTokoTutup_, role: A, tulis: true }, // tutup kasir hanya admin dan superadmin
    tokoStok:      { f: aksiTokoStok_, role: T },
    tokoOpname:    { f: aksiTokoOpname_, role: T, tulis: true },
    tokoBon:       { f: aksiTokoBon_, role: T },
    tokoRiwayat:   { f: aksiTokoRiwayat_, role: A },
    tokoDetail:    { f: aksiTokoDetail_, role: A },
    tokoBukaUlang: { f: aksiTokoBukaUlang_, role: A, tulis: true, ulang: true },
    tokoBonAwal:   { f: aksiTokoBonAwal_, role: A, tulis: true, ulang: true },
    tokoAtur:      { f: aksiTokoAtur_, role: A },
    tokoSimpanAtur:{ f: aksiTokoSimpanAtur_, role: A, tulis: true },

    gymHariIni:    { f: aksiGymHariIni_, role: G },
    gymSimpan:     { f: aksiGymSimpan_, role: G, tulis: true },
    gymHapus:      { f: aksiGymHapus_, role: G, tulis: true },
    gymLunas:      { f: aksiGymLunas_, role: G, tulis: true },
    gymMember:     { f: aksiGymMember_, role: G },
    gymUbahMember: { f: aksiGymUbahMember_, role: G, tulis: true },
    gymJual:       { f: aksiGymJual_, role: G, tulis: true },
    gymHapusJual:  { f: aksiGymHapusJual_, role: G, tulis: true },
    gymUbahJual:   { f: aksiGymUbahJual_, role: G, tulis: true },
    gymStok:       { f: aksiGymStok_, role: G },
    gymOpname:     { f: aksiGymOpname_, role: G, tulis: true },
    gymRiwayat:    { f: aksiGymRiwayat_, role: A },
    gymAtur:       { f: aksiGymAtur_, role: A },
    gymSimpanAtur: { f: aksiGymSimpanAtur_, role: A, tulis: true },
    gymKasir:      { f: aksiGymKasir_, role: A },
    gymTutup:      { f: aksiGymTutup_, role: A, tulis: true },
    gymRiwayatTutup: { f: aksiGymRiwayatTutup_, role: A },
    gymBukaUlang:  { f: aksiGymBukaUlang_, role: A, tulis: true, ulang: true },
    kasSimpan:     { f: aksiKasSimpan_, role: H, tulis: true, besar: true },
    notif:         { f: aksiNotif_, role: H },
    kasHapus:      { f: aksiKasHapus_, role: H, tulis: true },

    hsPapan:       { f: aksiHsPapan_, role: H },
    hsSimpan:      { f: aksiHsSimpan_, role: H, tulis: true },
    hsCheckin:     { f: aksiHsCheckin_, role: H, tulis: true },
    hsCheckout:    { f: aksiHsCheckout_, role: H, tulis: true },
    hsBatal:       { f: aksiHsBatal_, role: H, tulis: true },
    hsExtend:      { f: aksiHsExtend_, role: H, tulis: true },
    hsPindah:      { f: aksiHsPindah_, role: H, tulis: true },
    hsTambahan:    { f: aksiHsTambahan_, role: H, tulis: true },
    hsBayar:       { f: aksiHsBayar_, role: H, tulis: true },
    hsHapusItem:   { f: aksiHsHapusItem_, role: H, tulis: true },
    hsDetail:      { f: aksiHsDetail_, role: H },
    hsRiwayat:     { f: aksiHsRiwayat_, role: A },
    hsAtur:        { f: aksiHsAtur_, role: A },
    rentalPapan:   { f: aksiRentalPapan_, role: H },
    rentalDetail:  { f: aksiRentalDetail_, role: H },
    rentalSimpan:  { f: aksiRentalSimpan_, role: H, tulis: true },
    rentalPerpanjang: { f: aksiRentalPerpanjang_, role: H, tulis: true },
    rentalKembali: { f: aksiRentalKembali_, role: H, tulis: true },
    rentalBatal:   { f: aksiRentalBatal_, role: H, tulis: true },
    rentalBayar:   { f: aksiRentalBayar_, role: H, tulis: true },
    rentalGanti:   { f: aksiRentalGanti_, role: H, tulis: true },
    hsSimpanAtur:  { f: aksiHsSimpanAtur_, role: A, tulis: true },
    hsFoto:        { f: aksiHsFoto_, role: A, tulis: true, besar: true },

    laporan:       { f: aksiLaporan_, role: A },
    beranda:       { f: aksiBeranda_, role: A },
    tokoCari:      { f: aksiTokoCari_, role: A },
    biaya:         { f: aksiBiaya_, role: A },
    biayaSimpan:   { f: aksiBiayaSimpan_, role: A, tulis: true, besar: true },
    biayaHapus:    { f: aksiBiayaHapus_, role: A, tulis: true },
    biayaKategori: { f: aksiBiayaKategori_, role: A, tulis: true }
  };
}

function doGet() { return json_({ ok: true }); }

function doPost(e) {
  var isi = (e && e.postData && e.postData.contents) || '', req;
  if (isi.length > APP.MAKS_PERMINTAAN_FOTO) return json_({ ok: false, error: 'Permintaan terlalu besar.' });
  try { req = JSON.parse(isi); } catch (err) { req = null; }
  if (!req || typeof req !== 'object' || Array.isArray(req)) return json_({ ok: false, error: 'Permintaan tidak valid.' });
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
