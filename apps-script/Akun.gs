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
