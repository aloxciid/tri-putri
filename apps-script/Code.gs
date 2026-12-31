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
