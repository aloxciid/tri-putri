/** Kelola akun (khusus superadmin). Akun tidak pernah dihapus, hanya dinonaktifkan, supaya riwayatnya utuh. */

function akunPublik_(u) {
  return {
    id: u.id, username: u.username, nama: u.nama, role: u.role, roleNama: (ROLE[u.role] || {}).nama || u.role,
    aktif: u.aktif === 'TRUE', totpAktif: u.totpAktif === 'TRUE', loginAkhir: u.loginAkhir, lokasi: u.lokasi || '',
    status: u.hash ? 'siap' : Number(u.aktivasiSampai) > Date.now() ? 'menunggu' : 'kedaluwarsa',
    terkunci: bacaGagal_(u.username).s > Date.now()
  };
}

function cekNama_(n) {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 40 || /[<>"`\\=]/.test(n)) throw tolak_('Nama harus 2 sampai 40 karakter, tanpa simbol khusus.');
  return n;
}

/** Staff Homestay wajib memegang satu lokasi; role lain tidak memakai kolom ini. */
function cekLokasiAkun_(role, lokasi) {
  return role === 'staffhomestay' ? cekPilihan_(lokasi, ['toko', 'gym'], 'Lokasi homestay') : '';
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
  var u = { id: 'U' + acakHex_().slice(0, 12), username: username, nama: nama, role: role, aktif: 'TRUE', totpAktif: 'FALSE', dibuat: sekarangIso_(),
    lokasi: cekLokasiAkun_(role, d.lokasi) };
  var kode = buatAktivasi_(u);
  tambahBaris_('Users', [u]);
  catat_(sesi, 'BUAT_AKUN', username + ' sebagai ' + role + (u.lokasi ? ' lokasi ' + u.lokasi : ''));
  return { username: username, kode: kode, jam: APP.AKTIVASI_JAM };
}

function aksiUbahAkun_(d, sesi) {
  var u = akunLain_(d.id, sesi), nama = cekNama_(d.nama), role = cekRole_(d.role), aktif = d.aktif === true ? 'TRUE' : 'FALSE';
  var lokasi = cekLokasiAkun_(role, d.lokasi), beda = [];
  if ((u.lokasi || '') !== lokasi) beda.push('lokasi ' + (u.lokasi || '-') + ' > ' + (lokasi || '-'));
  if (u.nama !== nama) beda.push('nama ' + u.nama + ' > ' + nama);
  if (u.role !== role) beda.push('role ' + u.role + ' > ' + role);
  if (u.aktif !== aktif) beda.push(aktif === 'TRUE' ? 'diaktifkan' : 'dinonaktifkan');
  if (!beda.length) return {};
  u.nama = nama; u.role = role; u.aktif = aktif; u.lokasi = lokasi;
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
