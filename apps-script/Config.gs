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
