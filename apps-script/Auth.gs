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
