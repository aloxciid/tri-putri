/**
 * TRI PUTRI: Toko Tri Putri, The Central Gym, Tri Putri Homestay
 * Konfigurasi dan skema database.
 * Repo ini publik: JANGAN menulis password, kode, atau ID file di sini.
 */

var APP = {
  NAMA: 'Tri Putri',
  VERSI: '1.0.0',             // samakan dengan VERSI di docs/js/app.js
  FOLDER: 'TRI PUTRI',
  DB_NAMA: 'DB_TriPutri',
  SIMPAN_BACKUP: 8,
  TANGGAL_ARSIP: 5,           // bulan lalu diarsip tiap tanggal 5
  MAKS_PERMINTAAN: 20000,     // ukuran permintaan maksimal (karakter)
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
  superadmin:    { nama: 'Superadmin',     unit: ['toko', 'gym', 'homestay'], diam: 4,  maks: 24 },
  admin:         { nama: 'Admin',          unit: ['toko', 'gym', 'homestay'], diam: 8,  maks: 72 },
  staffgym:      { nama: 'Staff Gym',      unit: ['gym'],                     diam: 12, maks: 168 },
  stafftoko:     { nama: 'Staff Toko',     unit: ['toko'],                    diam: 12, maks: 168 },
  staffhomestay: { nama: 'Staff Homestay', unit: ['homestay'],                diam: 12, maks: 168 }
};

// Urutan kolom setiap sheet. Semua sel disimpan sebagai teks.
var SKEMA = {
  Users: ['id', 'username', 'nama', 'role', 'aktif', 'salt', 'hash', 'aktivasiHash', 'aktivasiSampai',
          'totp', 'totpAktif', 'totpLangkah', 'dibuat', 'loginAkhir'],
  Pengaturan: ['kunci', 'nilai'],
  Log: ['id', 'waktu', 'userId', 'username', 'aksi', 'rincian', 'sebelum', 'hash'],
  Rekap_Bulanan: ['bulan', 'unit', 'kunci', 'nilai', 'diubah'],
  Arsip_Index: ['bulan', 'fileId', 'jumlah', 'sidik', 'dibuat']
};

// Tabel yang dipindah ke arsip tiap bulan -> kolom tanggalnya.
// Tabel toko, gym, dan homestay ditambahkan di tahap berikutnya.
var TABEL_BULANAN = { Log: 'waktu' };
