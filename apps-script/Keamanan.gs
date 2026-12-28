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
