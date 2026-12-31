# Tri Putri

Satu aplikasi untuk **Toko Tri Putri**, **The Central Gym**, dan **Tri Putri Homestay**.
Tampilan di GitHub Pages (`docs/`), server di Google Apps Script (`apps-script/`), data di Google Sheets dan Drive.

| Tahap | Isi | Status |
|---|---|---|
| 1 | Login, 5 role, kelola akun, keamanan, arsip dan backup, mesin kompres foto | Selesai |
| 2 | Toko: catatan harian, bayar supplier dengan foto nota, bon, galon/gas, tutup kasir, riwayat | Selesai |
| 3 | Gym: tamu harian, member dan perpanjangan, bonus hari, belum bayar, kasir minuman, stok dan opname, riwayat | Selesai |
| 4 | Homestay: papan kamar, kalender, reservasi tanpa bentrok, extend/pindah kamar, sewa motor, laundry, pembayaran, foto kamar, riwayat | Selesai |
| 5 | Laporan gabungan: ringkasan bulanan dan tahunan ketiga unit, keadaan hari ini, grafik, unduh CSV, cetak/PDF | Selesai |

Panduan pemakaian untuk semua peran (staff, admin, superadmin): [`PANDUAN-PENGGUNA.txt`](PANDUAN-PENGGUNA.txt).

## Cara pasang

Lebih mudah lewat laptop. Pakai akun Google yang akan menyimpan semua data, dan aktifkan verifikasi 2 langkah di akun Google itu.

1. Buka [script.google.com](https://script.google.com), buat **Project baru**, beri nama `Tri Putri`.
2. Hapus isi `Code.gs`, lalu tempel seluruh isi [`apps-script-gabungan/Code.gs`](apps-script-gabungan/Code.gs).
3. **Project Settings** (ikon gerigi) > centang **Show "appsscript.json"**. Kembali ke Editor, buka `appsscript.json`, ganti isinya dengan [`apps-script-gabungan/appsscript.json`](apps-script-gabungan/appsscript.json). Simpan.
4. Pilih fungsi **setup** di atas, tekan **Run**, lalu beri izin. Google menampilkan peringatan "belum diverifikasi" karena ini script buatan sendiri: **Advanced** > **Go to Tri Putri**.
5. Di **Execution log** muncul username dan kode aktivasi superadmin. Catat, jangan dibagikan.
6. **Deploy** > **New deployment** > jenis **Web app**. Execute as: **Me**. Who has access: **Anyone**. Salin URL yang berakhiran `/exec`.
7. Di GitHub, buka `docs/js/config.js`, tempel URL tadi di `API_URL`, lalu Commit.
8. Di GitHub: **Settings** > **Pages** > Source **Deploy from a branch** > `main` dan folder `/docs` > Save.
9. Beberapa menit kemudian buka alamat Pages, pilih **Aktivasi akun baru**, dan masukkan data dari langkah 5.
10. Buka menu **Cek Keamanan**. Semuanya harus "Aman".

### Memperbarui

Tempel ulang `Code.gs`, jalankan **setup** lagi (data tidak dihapus), lalu **Deploy > Manage deployments > Edit > Version: New version**. Jangan membuat deployment baru, karena URL-nya akan berubah.

**Email tidak terkirim ("Specified permissions are not sufficient")**: isi `appsscript.json` di proyek Apps Script belum memuat izin kirim email. Ganti seluruh isinya dengan [`apps-script-gabungan/appsscript.json`](apps-script-gabungan/appsscript.json) (Project Settings > Show "appsscript.json"), simpan, jalankan **setup** dan setujui izin "Kirim email atas nama Anda", lalu New version. Setup juga menulis peringatan di Execution log kalau izin ini belum ada.

**Email tidak terkirim ("You do not have permission to call MailApp")**: izin ada di `appsscript.json`, tetapi di layar izin Google (yang sekarang bercentang) kotak "Kirim email atas nama Anda" tidak dicentang. Jalankan **setup** lagi: setup meminta semua izin (`ScriptApp.requireAllScopes`), lalu centang **Pilih semua**. Kalau layar izin tidak muncul, hapus akses Tri Putri di myaccount.google.com/connections lalu jalankan setup lagi. Setelah itu New version.

### Superadmin lupa password atau HP hilang

Jalankan fungsi **pulihkanSuperadmin** dari editor. Kode aktivasi baru muncul di Execution log.

## Toko

Penjualan tetap di iPos. Aplikasi mencatat semua yang membuat uang kasir berbeda dari penjualan iPos, lalu tutup kasir mencocokkannya.

**Uang seharusnya** = uang kemarin + penjualan iPos + transfer + biaya admin + bayar bon tunai + ambil dari bos + galon/gas + pemasukan lain
− tarik tunai − bon − rumah − breakfast − penjualan TF/QRIS − supplier tunai − agen tunai − pengeluaran lain

- Yang dibayar lewat transfer (supplier TF, bayar bon TF, isi saldo agen lewat m-banking) dicatat, tapi tidak mengubah uang kasir.
- Uang kemarin terisi otomatis dari tutup kasir sebelumnya: uang fisik dikurangi yang disetor ke bos.
- Kalau hasilnya kurang atau lebih, penjelasannya wajib diisi.
- Riwayat Toko dan tab Tutup kasir di Riwayat Gym membuka bulan hari usaha (jam 00.00-06.00 tanggal 1 masih bulan lalu) atau bulan tutup kasir terakhir, mana yang lebih akhir, jadi tutup kasir tanggal 31 yang dilakukan lewat tengah malam tetap terlihat.
- Setelah tutup kasir, catatan hari itu terkunci. Hanya admin yang bisa membuka ulang tutup kasir terakhir, dengan password dan alasan yang tercatat di log.
- Foto nota dan bukti transfer dikecilkan otomatis di HP (target 80 KB), lalu disimpan privat di Drive `TRI PUTRI/Foto/YYYY-MM`.
- Harga galon/gas dikunci dari Pengaturan Toko, dan stoknya berkurang sendiri.
- Stok galon/gas bisa diopname di menu Stok Galon. Stok disamakan dengan hasil hitung, selisihnya wajib dijelaskan dan tercatat.
- Riwayat dan rekap bulanan hanya untuk admin dan superadmin.

### Bon pelanggan lewat iPos dan opname bon
- Siapa berutang berapa dicatat di **iPos** (penjualan kredit dengan nama pelanggan, laporan piutang per pelanggan). Di aplikasi, bon baru dan pelunasan dicatat sebagai **total dari iPos** tanpa nama (pilihan bawaan di formulir Bon pelanggan dan Bayar bon). Uang laci tetap benar karena yang dibutuhkan hanya totalnya. Penjualan iPos yang diisi di tutup kasir termasuk kredit; pelunasan bon tidak.
- Aplikasi menyimpan **saldo bon iPos berjalan**: saldo opname terakhir + bon baru − pelunasan.
- **Opname bon** (halaman Bon Pelanggan, staff toko dan admin): isi total sisa piutang semua pelanggan dari laporan iPos. Opname pertama menjadi saldo awal. Berikutnya, selisih wajib dijelaskan dan tercatat (Toko_Opname, Log `TOKO_OPNAME_BON`), lalu saldo disamakan dengan iPos. Uang kasir tidak berubah. Beranda mengingatkan kalau belum pernah atau terakhir lebih dari 31 hari lalu.
- Tutup Kasir menampilkan bon dan pelunasan iPos yang sudah dicatat hari itu, dengan tombol untuk menambahkannya.
- Bon **atas nama** tetap tersedia (bon lama, sales yang setor belakangan) dan bon **tamu homestay** tetap ditagihkan ke kamar; keduanya tidak memengaruhi saldo bon iPos.
- Kosongkan data latihan dan reboot (`rebootAplikasi`) mengosongkan saldo bon iPos.

## Gym

- **Tamu harian:** satu tombol per kategori (Foreigner, Local, KITAS/KITAB), harga otomatis dari paket 1 hari.
- **Member:** daftar baru atau perpanjang. Paket bulan berlaku sebulan kalender dikurangi satu hari (5 Juni s.d. 4 Juli), paket minggu 7/14/21 hari. Perpanjangan otomatis menyambung setelah tanggal berakhir.
- **Bonus hari:** staff paling banyak 2 hari, admin sampai 31 hari. Alasannya wajib dan tercatat di log.
- **Belum bayar:** tetap tercatat dan muncul di Kasir Gym sampai ditandai lunas. Tidak ikut diarsip sebelum lunas.
- **Kasir minuman:** ketuk barang, keranjang, bayar tunai atau transfer/QRIS. Harga dikunci, stok berkurang otomatis. Opname sama dengan toko.
- Staff bisa mengubah atau menghapus catatannya sendiri pada hari yang sama. Setelah itu hanya admin.
- Riwayat, rekap bulanan, dan pengaturan paket/harga hanya untuk admin dan superadmin.

## Homestay

- **Papan kamar:** warna per keadaan: kosong, terisi, check-in hari ini, check-out hari ini/terlambat. Ketuk kamar untuk melihat foto, tamu, dan pesanan berikutnya. Kamar yang tamunya check-out hari ini tapi sudah ada tamu berikutnya hari itu (pindah masuk atau pesanan yang datang) menampilkan keduanya ("Masuk hari ini: …"), dan pencarian nama menemukan kamar itu.
- **Pindah kamar** ke kamar yang tamunya check-out di tanggal pindah tapi belum di-check-out: boleh, bertanda "… check-out dulu" dan meminta konfirmasi.
- **Reservasi:** tanggal bentrok ditolak dan kamar yang kosong langsung ditawarkan. Tanggal check-out boleh sama dengan check-in tamu berikutnya.
- **Harga:** terisi otomatis dari harga kamar, tapi siapa pun boleh memakai harga khusus. Kalau harganya berbeda, alasannya wajib diisi dan tercatat di log.
- **Extend:** kalau kamar sudah dipesan orang lain, aplikasi menawarkan kamar kosong. Tamu bisa pindah kamar untuk malam tambahan, dan tagihannya tetap satu.
- **Check-out lebih awal** otomatis mengurangi malam yang ditagih.
- **Layanan tambahan:** daftar diatur admin (misalnya sewa motor 110cc Rp80.000/hari, 150cc Rp150.000/hari, mobil, laundry per kg), harga bisa disesuaikan saat mencatat.
- **Tagihan:** kamar + layanan tambahan, dikurangi pembayaran (bisa beberapa kali: DP, pelunasan).
- **Foto kamar:** maksimal 5 per kamar, dikecilkan otomatis (target 40 KB), hanya admin yang bisa menambah atau menghapus.
- Tamu baru diarsip setelah semua kamarnya check-out atau batal dan tagihannya lunas.

## Laporan gabungan (admin dan superadmin)

- **Hari ini:** uang kasir toko di luar iPos, pendapatan gym, kamar terisi, sisa tagihan tamu, dan tamu gym yang belum bayar.
- **Bulanan:** perkiraan laba kotor gabungan dan rincian per unit.
  - Toko: laba iPos + biaya admin transfer − margin barang rumah. Barang rumah ikut di-scan di iPos sehingga labanya ikut terhitung; karena iPos tidak menunjukkan laba per barang, marginnya diperkirakan dengan persentase laba rata-rata iPos bulan itu (laba ÷ penjualan dari tutup kasir).
  - Gym: pendapatan paket + minuman.
  - Homestay: uang diterima dikurangi breakfast yang diambil dari toko.
  - Barang toko untuk rumah dicatat sebagai pengambilan bos, bukan biaya.
- **Tahunan:** grafik per unit dan tabel per bulan. Ketuk batang untuk membuka bulan itu.
- **Unduh CSV** (bisa dibuka di Excel) dan **Cetak / simpan PDF**.
- Angkanya perkiraan: belum termasuk gaji, listrik, sewa, dan biaya operasional lain.

## Tambahan setelah tahap 5

- **Alasan wajib untuk admin:** admin yang mengubah atau menghapus catatan staff lain (atau catatan hari sebelumnya) di toko, gym, atau homestay wajib menulis alasan; alasannya tercatat di Log.
- **Biaya Operasional** (menu Laporan): gaji, listrik, sewa, dll. per unit atau umum, dengan foto bukti. Laporan menampilkan laba bersih = laba kotor − biaya.
- **Email tanggal 1 pukul 08.00** ke akun Google pemilik: rekap bulan lalu dan hasil Cek Keamanan. Beranda admin juga menampilkan rekap bulan lalu dan keadaan hari ini.
- **WhatsApp** (gratis, lewat link wa.me): kwitansi tamu homestay dan member gym (bahasa Inggris untuk tamu asing), pengingat member gym yang habis dalam 3 hari atau baru habis, dan ringkasan tutup kasir ke nomor bos (diisi di Pengaturan Toko).
- **Pindah kamar kapan saja:** malam sebelum tanggal pindah tetap di kamar lama, tagihan tetap satu, harga lama dipertahankan kecuali dipilih harga kamar baru.
- **Cari dan unduh CSV** di Riwayat Toko, Riwayat Gym, dan Riwayat Homestay.
- **Kosongkan data latihan** (Arsip & Backup, superadmin): setelah staff mencoba dengan data pura-pura, semua catatan transaksi, member, tamu, bon, biaya, dan rekap dipindah ke file `LATIHAN` di Drive. Lonceng ikut dibersihkan. Akun, pengaturan, stok, foto, dan log tetap. Database dibackup dulu, perlu password dan mengetik `KOSONGKAN`, dan hanya bisa dipakai sebelum arsip bulanan pertama.
- **Reboot** (semua kecuali akun) **hanya dari editor Apps Script**, tidak ada di aplikasi: pilih fungsi `rebootAplikasi` lalu Run. Run pertama hanya menampilkan (di Execution log) apa yang akan dikosongkan dan jumlah barisnya; tidak ada yang berubah. Run kedua **dalam 10 menit** menjalankan reboot. Selain data latihan, daftar arsip bulanan, daftar foto, dan semua pengaturan usaha (harga, stok, paket gym, mitra, kamar, motor, layanan, kop, bank, jam closing, kategori biaya) ikut dipindah ke file `LATIHAN`, lalu pengaturan kembali ke bawaan. Yang tetap: akun (password, peran, perangkat), Log, email teknis, dan batas angka. Database dibackup dulu; Log mencatat `REBOOT` oleh `apps-script`. Bisa juga setelah arsip bulanan berjalan. Nomor kartu member mulai lagi dari 0001.

Setelah memperbarui ke versi ini, jalankan **setup** sekali: Google akan meminta izin baru (mengirim email atas nama Anda dan melihat alamat email akun) untuk email laporan bulanan.

## Admin per usaha

- Di Kelola Akun, superadmin memilih usaha yang dipegang setiap admin: Toko, Gym, Homestay, atau kombinasinya (minimal satu). Bawaannya ketiga usaha, jadi admin yang sudah ada tidak berubah.
- Di usaha yang dipegang, menu dan fiturnya sama seperti admin biasa. Halaman usaha lain tidak muncul, dan server menolak aksinya walaupun alamatnya dibuka langsung.
- Rental motor ikut Homestay. Pengeluaran kas hanya untuk laci dan usaha yang dipegang.
- Beranda, Laporan Gabungan, dan Biaya Operasional hanya berisi usaha yang dipegang. Laba dihitung ulang dari usaha itu saja.
- Biaya umum (bersama), laba gabungan, kartu Antar unit, dan pengaturan kategori biaya hanya untuk admin yang memegang ketiga usaha.
- Pengingat tutup kasir di lonceng hanya dikirim ke admin yang memegang toko atau gym tersebut.
- **Homestay per lokasi** (seperti Staff Homestay): di Kelola Akun, homestay dipilih per lokasi, yaitu *Tri Putri Homestay lokasi toko* dan/atau *lokasi gym*. Admin yang memegang satu homestay hanya mengurus kamar, tamu, pembayaran, dan pengeluaran kas homestay lokasi itu; Riwayat Homestay dan kartu Homestay di Beranda hanya lokasinya. Rekap homestay di Laporan Gabungan dan Biaya Operasional (gabungan kedua lokasi) serta Pengaturan Homestay (kamar, motor, layanan, kop) hanya untuk admin yang memegang kedua homestay. Admin seperti ini juga tidak dihitung "memegang semua usaha".
- Mengubah usaha seorang admin membuatnya keluar dari semua perangkat, lalu masuk lagi dengan akses baru.
- Setelah memasang versi ini, jalankan **setup** sekali supaya kolom `unit` ditambahkan ke tabel Users.

## Dua lokasi, satu laci per lokasi

| | Lokasi toko | Lokasi gym |
|---|---|---|
| Usaha | Toko + homestay dekat toko | Gym + homestay dekat gym |
| Dikelola | Staff toko (toko) + Staff Homestay lokasi toko | Staff gym (gym) + Staff Homestay lokasi gym |
| Tutup kasir (admin/superadmin) | Tutup Kasir (toko) ikut menghitung bayar tunai tamu homestay lokasi ini dan pengeluaran kas | Tutup Kasir Gym: tamu dan member tunai, minuman tunai, bayar tunai tamu homestay lokasi ini, dikurangi pengeluaran kas |

- Setiap kamar punya lokasi (Pengaturan Homestay). Staff hanya melihat kamar dan tamu di lokasinya; admin yang memegang Homestay melihat semua.
- **Pengeluaran kas**: staff mencatat belanja kecil dari laci (sabun, es batu, galon, perbaikan kecil). Mengurangi tutup kasir dan masuk laporan sebagai biaya unitnya.
- **Barang pakai gym** (Catatan Toko): barang toko yang habis dipakai gym (tisu, sabun); di laporan langsung menjadi biaya gym, seperti Breakfast untuk homestay.
- **Minuman untuk gym** (Catatan Toko): minuman toko yang di-scan di iPos untuk dijual lagi di gym. Stok gym bertambah otomatis dan **tidak** langsung menjadi biaya.
- **Harga modal minuman gym** = harga scan di iPos toko (bukan harga supplier), diatur di Pengaturan Gym. Biaya minuman dihitung sekali, saat terjual: laba minuman = harga jual − modal. Dengan begitu laba toko (dari iPos) dan laba gym tidak terhitung dua kali.
- **Stok minuman** (Pengeluaran kas gym): gym membeli minuman sendiri; stok bertambah, uang laci berkurang, tapi tidak dihitung sebagai biaya (modalnya dihitung saat terjual). Kalau minuman dibayar langsung oleh bos, admin cukup menambah stok di Pengaturan Gym; jangan dicatat lagi di Biaya Operasional.
- Penjualan minuman sebelum modalnya diisi memakai modal yang diisi belakangan.
- **Bon toko ditagihkan ke kamar**: di tombol Bon pelanggan, pilih "Tamu homestay". Di detail tamu, bon toko tampil dan bisa dilunasi sekaligus saat Terima pembayaran; uangnya masuk ke toko.
- **Staff Toko hanya mengurus toko** (sejak v2.18). Kalau dia juga melayani homestay dekat toko, centang Akses tambahan → Staff Homestay dengan lokasi toko di Kelola Akun. Tutup kasir toko tetap menghitung bayar tunai tamu homestay yang masuk laci toko.
- **Staff Gym hanya mengurus gym.** Homestay gym diurus Staff Homestay (lokasi gym). Saat setup v2.6, akun Staff Gym yang sudah ada otomatis diberi akses tambahan Staff Homestay lokasi gym supaya kerja hari itu tidak berubah; superadmin bisa mencabutnya kalau divisinya sudah dipisah.
- **Akses tambahan**: satu akun bisa memegang beberapa peran staff (Kelola Akun → Akses tambahan), misalnya Staff Homestay yang juga Staff Gym. Menu, data, dan lokasi mengikuti gabungan perannya. Hanya peran staff yang bisa ditambahkan; hak admin tidak.
- **Staff Homestay** juga memegang satu lokasi (diatur superadmin di Kelola Akun). Akun Staff Homestay tanpa lokasi tidak melihat tamu mana pun.
- **Reservasi**: staff hanya membuat reservasi **Langsung** (tombol Reservasi baru di Papan kamar); booking aplikasi (Traveloka, Booking.com) dimasukkan admin. Saat pesan bisa dicatat pembayarannya: belum bayar, lunas, atau sebagian, tunai/transfer/lewat aplikasi. Pembayaran lewat aplikasi tidak masuk laci.
- **Pindah kamar lintas homestay**: tamu boleh dipindah ke kamar kosong di homestay lokasi lain; setelah itu tamu dan sisa tagihannya diurus staff lokasi tujuan.
- **Pemberitahuan di aplikasi** (lonceng di kepala layar): tamu pindah ke lokasi lain, reservasi baru yang dimasukkan admin, dan tamu belum check-out. Dibaca saat aplikasi terbuka (setiap 2 menit); bukan push saat aplikasi tertutup.
  - **Stok habis**: begitu stok galon/gas atau minuman gym turun menjadi 0 (karena penjualan atau opname), staff usaha itu dan admin diberi tahu sekali. Diketuk membuka halaman stok.
  - **Member hampir habis**: setiap hari mulai jam 08.00 WITA (pemicu tiap jam yang sama dengan pengingat check-out), member yang masa aktifnya berakhir dalam 3 hari diberitahukan ke staff gym dan admin, sekali per masa aktif. Diketuk membuka Daftar Member.
- **Lupa tutup kasir**: Beranda admin menampilkan kartu merah "Kasir toko/gym belum ditutup", dan setiap pagi jam 07.00 WITA admin mendapat pemberitahuan di lonceng. Halaman Tutup Kasir langsung membuka hari pertama yang terlewat; **tutup susulan** hanya memuat catatan hari itu (catatan sebelum jam 06.00 masuk hari sebelumnya, pelunasan gym belakangan masuk hari pelunasannya), sehingga tiap hari tetap ditutup terpisah. Memilih tanggal hari ini tetap memuat semua yang belum ditutup.
- Uang transfer/QRIS tidak dihitung di tutup kasir. Setelah tutup kasir, catatan tunai yang sudah dihitung terkunci; admin bisa membuka ulang tutup kasir terakhir.

## Garis memuat dan cegah klik dobel

- Ketukan pada tombol yang langsung mengirim ke server (misalnya pilih kamar saat pindah kamar, Lunas, check-in) menampilkan garis memuat tipis di atas layar, dan ketukan lain ditahan sampai jawaban datang. Ketukan ganda tidak terkirim dua kali.
- Tombol yang diketuk ikut redup dengan putaran kecil sampai jawabannya datang, jadi tanda memuat terlihat juga di dalam popup (misalnya pilihan kamar di Pindah kamar). Garis tipisnya ikut masuk ke popup yang paling atas.
- Membuka halaman (kerangka memuat dengan logo) dan menyimpan formulir (tombol "Memproses…") sudah punya tanda memuat sendiri, jadi garis tipis tidak ikut muncul (tidak ada dua tanda memuat sekaligus).
- Pemeriksaan lonceng di latar (tiap 2 menit) tidak menampilkan garis dan tidak menahan apa pun. Saat server meminta password atau alasan, penahan dilepas dulu. Kalau menunggu lebih dari 20 detik, ketukan tidak ditahan lagi (garis tetap tampil).

## Akun Saya: perangkat yang masuk

- Daftar semua perangkat yang sedang masuk dengan akun ini (jenis browser dan perangkat, terakhir dipakai). Perangkat yang sedang dipakai bertanda "Perangkat ini".
- Tombol **Keluarkan** di samping tiap perangkat lain (seperti keluar dari WhatsApp Web lewat HP): perangkat itu langsung keluar dan harus masuk lagi dengan password. Kalau ada lebih dari satu perangkat lain, ada juga **Keluarkan semua perangkat lain**. Tercatat di Log Aktivitas.

## Uang laci awal

- **Toko**: Pengaturan Toko → Kasir & WhatsApp → Uang kasir awal. **Gym**: Pengaturan Gym → Jam closing → Uang laci gym awal.
- Isi modal kembalian yang sudah ada di laci saat mulai memakai aplikasi (atau setelah Kosongkan data latihan). Hanya bisa sebelum tutup kasir pertama laci itu, supaya tutup kasir pertama tidak tercatat "lebih".

## Buka ulang tutup kasir

- Admin membuka ulang tutup kasir **terakhir** dari Riwayat (toko: ketuk tutup kasirnya; gym: tab Tutup kasir), dengan alasan dan password.
- Bisa berurutan ke belakang: buka ulang 27, lalu 26. Catatan yang masih terbuka (hari ini, atau tanggal yang tadi dibuka ulang) tidak ikut tercampur: tutup kasir hanya mengambil catatan sampai tanggal yang ditutup.
- **Angka sebelumnya terisi otomatis**: saat menutup lagi tanggal itu, penjualan dan laba iPos, uang fisik, setoran, dan catatan sudah terisi dari tutup kasir sebelumnya (keterangan kuning di atas formulir). Cukup ubah yang perlu. Angka itu dibuang begitu tanggal itu ditutup lagi.

## Catat susulan dan jam closing

- **Catat susulan**: setiap formulir catat (Catatan Toko, Kasir Gym, member, Kasir Minuman, bayar tamu homestay, bayar rental, Pengeluaran kas) punya **Tanggal catatan**. Bawaannya hari ini. Pilih hari sebelumnya untuk yang lupa dicatat, misalnya transfer kemarin.
- Boleh tanggal mana pun yang **kasir lacinya belum ditutup** (laci toko atau laci gym, sesuai lokasinya) dan bulannya belum diarsip. Tanggal yang sudah tutup kasir ditolak; admin bisa membuka ulang tutup kasir terakhir dulu.
- Catatan susulan masuk **tutup kasir tanggal yang dipilih**, bukan hari ini, dan diberi tanda **Susulan** (tanggalnya) di daftar. Kasir Gym menampilkan "Dicatat susulan hari ini". Di Kasir Minuman, tanggal ada di lipatan "Penjualan hari sebelumnya?".
- Catatan biasa tetap seperti sebelumnya: yang dicatat sebelum jam 06.00 masuk hari usaha kemarin.
- **Jam closing** (Pengaturan Toko → Kasir & WhatsApp, Pengaturan Gym → Jam closing, Pengaturan Homestay → Reservasi dan cetak): bawaan toko 21.00, gym 22.00, homestay 00.00.
- **30 menit sebelum jam closing**, admin yang memegang usaha itu mendapat lonceng: toko dan gym "tutup kasir" (dilewati kalau kasir hari itu sudah ditutup), homestay kalau masih ada tamu yang belum check-in atau belum check-out (per lokasi: "Homestay lokasi toko/gym"; admin yang memegang satu homestay hanya menerima lokasinya). Lonceng membuka halaman Tutup Kasir atau Daftar Tamu.

## Check-out lebih awal dan batal setelah bayar

- Saat tamu pulang lebih awal, tagihan dihitung ulang sesuai malam yang dipakai dan kamarnya langsung kosong.
- Kalau uang yang sudah dibayar lebih dari tagihan baru, jendela check-out (atau batal) menanyakan **Kembalikan semua**, **Sebagian**, atau **Tidak dikembalikan**.
- Uang yang dikembalikan dicatat sebagai pembayaran minus. Kalau tunai, uangnya keluar dari laci lokasi itu dan ikut dihitung di tutup kasir ("Pengembalian uang tamu homestay"). Laporan homestay hanya menghitung uang yang benar-benar diterima.
- Bagian yang tidak dikembalikan wajib diberi alasan, lalu dicatat sebagai tagihan "Sisa malam tidak dikembalikan" (atau "Uang muka tidak dikembalikan" saat batal). Tagihan jadi pas, tidak ada lebih bayar.
- Kalau uang lebih muncul belakangan (misalnya admin menghapus layanan yang sudah dibayar), detail tamu menampilkan tombol **Selesaikan uang lebih**.
- Kwitansi menampilkan uang yang diterima, yang dikembalikan, dan yang dibayar bersih.

## Data dan formulir tamu

- **No. KTP / paspor** dicatat saat reservasi atau saat check-in (cukup nomornya, tidak perlu foto). Hanya tampil di detail tamu, tidak di papan kamar, dan ikut tersalin saat pindah kamar atau extend.
- **Cetak formulir tamu** (detail tamu): formulir seperti formulir kertas homestay, terisi otomatis (nama, kewarganegaraan, No. ID/paspor, harga kamar, nomor kamar, check-in/out, rental motor), dengan tempat tanda tangan tamu. Alamat dan kontak di kopnya diatur di Pengaturan Homestay → Kop formulir tamu (tidak ditulis di kode).

- **Jam check-out** (awal 11:00, diatur di Pengaturan Homestay): papan kamar menampilkan "Check-out hari ini, jam 11.00" lalu merah "Lewat jam check-out"; setengah jam sesudahnya staff homestay lokasi itu mendapat pemberitahuan kalau masih ada tamu yang belum di-check-out. Saat check-out lewat jam, biaya **late check-out** boleh diisi (tidak otomatis). Jam check-in tidak dicatat.
- **Cetak kwitansi** (detail tamu): kwitansi tertulis untuk kertas F4, bahasa Inggris untuk tamu asing dan Indonesia untuk tamu lokal: rincian kamar, biaya tambahan, rental motor, pembayaran, sisa/lunas, terbilang, tanda tangan tamu dan penerima.

- **Ukuran kertas cetak**: F4, A4, atau A5, dipilih setiap kali mencetak formulir atau kwitansi (pilihan awal diatur di Pengaturan Homestay). Di A5 tulisan dibuat lebih kecil supaya muat satu lembar.

- **Bagikan PDF**: formulir tamu dan kwitansi bisa dijadikan PDF (F4/A4/A5) langsung di HP lalu dibagikan lewat menu bagikan (WhatsApp, email); di komputer PDF diunduh. PDF disusun di perangkat sendiri tanpa pustaka luar (docs/js/pdf.js), berisi teks asli, sehingga aturan keamanan halaman (CSP, Trusted Types) tetap ketat.

- **Sales yang setor belakangan (misalnya sales rokok):** catat **Bon pelanggan** atas namanya senilai barang yang di-scan saat dia mengambil barang, lalu **Bayar bon** (tunai dan/atau TF) saat dia menyetor. Jangan dicatat lagi sebagai Penjualan TF/QRIS.

## Gym: paket yang mulainya nanti

- Member boleh didaftarkan atau diperpanjang dengan tanggal mulai di masa depan (misalnya daftar 1 Januari, mulai 28 Januari). Gym_Member menyimpan `mulai` (awal masa aktif yang sedang atau akan berjalan; kosong = sudah mulai).
- Sebelum tanggal mulai: Daftar member, detail, dan scan kartu menampilkan **Belum mulai, mulai 28 Jan, 7 hari** (sisa = lama paket, bukan dihitung dari hari ini); scan menyatakan belum boleh masuk; tidak dihitung "member aktif" di Beranda. Perpanjangan menyambung setelah tanggal berakhirnya.
- Detail member (Daftar member) punya tombol Ubah dan Hapus di riwayat paket, dengan aturan yang sama seperti di Kasir Gym (staff: catatannya sendiri di hari yang sama; admin dengan alasan).
- Formulir member tidak lagi mengembalikan tanggal mulai ke hari ini ketika pencarian member lama di latar selesai belakangan.
- Setup (v2.30.0) mengisi `mulai` untuk member yang paketnya sudah tercatat dan mulainya nanti.

## Gym: menghapus paket

- Paket member yang tidak dijual lagi (misalnya 1/2/3 Week Pass) dihapus dengan tombol × di Pengaturan Gym > Paket & harga, lalu Simpan paket.
- Member yang masih aktif dengan paket itu tetap aktif sampai tanggal berakhirnya; riwayat dan laporan tetap menulis nama paket lamanya. Saat perpanjang, pilih paket yang masih ada.
- Paket 1 hari (tamu harian) dan paket member terakhir tidak bisa dihapus; paket yang dipakai paket bersama mitra harus diganti dulu di tab Mitra.
- Catatan lama dengan paket yang sudah dihapus tidak berganti paket diam-diam: mengubahnya ditolak dengan penjelasan (hapus lalu catat ulang kalau perlu).

## Gym: harga khusus

- **Tamu harian dan member**: kolom Harga terisi harga paket menurut kategori. Boleh diubah (diskon, pelajar, keluarga, promo); kalau berbeda dari harga normal, **alasan wajib** dan tercatat di Log beserta harga normalnya. Masa aktif member tidak berubah.
- **Kasir minuman**: ketuk harga barang di keranjang ("@ Rp5.000") untuk mengubahnya; satu **alasan** ditulis sekali di keranjang untuk penjualan itu. Stok berkurang seperti biasa.
- Uang laci, tutup kasir, dan laporan memakai harga yang benar-benar dibayar. Daftar catatan menandai "Harga khusus" dengan alasannya.
- Kolom baru (hargaNormal, alasanHarga): jalankan setup setelah memasang.

## Gym: mitra kerja sama

Kerja sama dengan usaha lain (hostel, sasana, perusahaan, dll.), tidak terikat ke satu mitra. Diatur admin di **Pengaturan Gym > Mitra**; setiap mitra punya nama, kontak, ringkasan isi perjanjian, status aktif, dan salah satu atau kedua pola berikut.

- **Tamu mitra** (contoh: hostel membayar Rp40.000 per tamunya per hari): di Kasir Gym muncul tombol per mitra. Staff mengisi nama tamu (wajib) dan catatan bukti (nomor kamar/voucher). Tarif mengikuti perjanjian, tidak masuk laci, tidak dihitung pendapatan, dan tidak muncul di "Belum bayar". Di halaman **Mitra Gym** (admin) admin melihat daftar tagihannya, mengirim tagihan lewat WhatsApp atau mengunduh daftarnya, lalu **Terima pembayaran** (sampai tanggal tertentu, tunai/transfer). Saat itu kunjungannya menjadi lunas: tunai ikut tutup kasir gym hari itu, transfer tidak masuk laci. Kunjungan yang sudah dibayar mitra terkunci (tidak bisa diubah/dihapus).
- **Paket bersama** (contoh: gym + akses sasana tinju): muncul di pilihan paket saat daftar/perpanjang member, dengan harga paket bersama (boleh harga khusus dengan alasan) dan masa aktif dari paket member yang dipilih. Pelanggan membayar kita seperti biasa; **bagian mitra** dicatat sebagai utang kita ke mitra dan mengurangi laba gym di Laporan Gabungan. Di halaman Mitra Gym admin mencatat **Bayar ke mitra** (di luar laci).
- Tagihan hostel yang dibayar setelah bulannya diarsip (misalnya tanggal 10 untuk bulan lalu): rekap bulan itu langsung dihitung ulang saat pembayaran dicatat (grafik setahun langsung benar), dan kunjungannya ikut ke file arsip bulannya pada arsip berikutnya. Sama untuk tamu gym yang dilunasi belakangan. Ini tidak dianggap "arsip terlambat" oleh pemantau.
- Rekap: Riwayat Gym dan Laporan Gabungan menampilkan tagihan mitra yang belum dibayar, pendapatan yang dibayar mitra, dan bagian mitra. Beranda admin menampilkan "Tagihan mitra gym".
- Mitra yang sudah punya catatan tidak bisa dihapus, cukup dimatikan "Aktif". Tagihan mitra yang belum dibayar tidak ikut diarsip; buku mitra (Gym_Mitra) tidak diarsip.
- Kolom/tabel baru (Gym_Kunjungan: mitra, mitraNama, paketMitra, bagianMitra; tabel Gym_Mitra): jalankan setup setelah memasang.

## Gym: satuan, kemasan, dan kartu member

- **Scan kartu member** (tombol Scan kartu di Daftar Member): kamera HP membaca QR di kartu dan langsung menampilkan status member (aktif/sisa hari atau sudah habis). Android memakai pembaca QR bawaan browser; iPhone memakai jsQR (Apache-2.0, `docs/js/jsqr.js`) yang dimuat dari aplikasi sendiri hanya saat halaman ini dibuka. Kalau kamera tidak diizinkan, nomor member bisa diketik.
- Isi QR kartu adalah kode `TCGYM:0001`, bukan alamat aplikasi. Google Lens atau pemindai lain hanya menampilkan teks itu, jadi alamat aplikasi tidak tersebar lewat kartu. Kode ini hanya dibaca halaman Scan kartu. Kartu lama yang masih berisi alamat aplikasi tetap terbaca; kirim ulang kartunya supaya alamatnya tidak ikut tersebar.
- Kartu digital dan pesan kirim kartu berbahasa Inggris untuk Foreigner dan KITAS/KITAB, bahasa Indonesia untuk Local.

- **Satuan dan kemasan** (Pengaturan Gym → Minuman & barang): setiap barang punya satuan dasar (botol, kaleng, sachet, gelas, ...) dan boleh punya satu kemasan besar dengan isi dan harga sendiri (misalnya box isi 12 sachet Rp250.000). Stok selalu dalam satuan dasar; menjual 1 box mengurangi 12 sachet, menghapus penjualannya mengembalikan 12. Barang datang bisa diisi per kemasan. Modal kemasan kosong = modal satuan × isi. Protein ready to drink dicatat sebagai barang tanpa stok dengan satuan gelas.
- **Nomor member** urut (0001, 0002, ...) untuk kartu; member lama diberi nomor saat setup dijalankan.
- **Kartu member**: dari detail member atau tombol "Kartu" di catatan paket. Kartu digital (gambar berisi paket, tanggal mulai, masa berlaku, dan kode QR) dikirim lewat menu bagikan HP, jadi tidak perlu mencetak kartu baru setiap perpanjang. Kartu permanen (tanpa tanggal) dicetak sekali, ukuran kartu 85,6 × 54 mm. Kode QR membuka data member itu di aplikasi (#member-0001) bagi staff yang sudah masuk.

## Arsip bulanan dan umur database

- Tanggal 5 setiap bulan, bulan yang sudah lewat dipindah ke file `Arsip_YYYY-MM` (tanggal 1–5 bulan berjalan tetap di database utama). Database utama hanya berisi data yang masih berjalan, jadi tidak membesar dari tahun ke tahun.
- Sejak v2.12, daftar foto nota/bukti ikut diarsip. Nomor foto memuat bulannya (`F202701-…`), jadi foto yang sudah diarsip tetap dibuka langsung dari arsip bulan itu. Foto kamar dan foto bernomor lama tetap di database utama.
- Tabel yang sengaja tidak diarsip karena harus selalu ada: akun, pengaturan, pelanggan bon, supplier, member gym, rekap bulanan, indeks arsip.

## Pemantau teknis dan umur panjang aplikasi

- **Email pemberitahuan teknis** (Sistem → Pengaturan Sistem, superadmin): hal teknis dikirim ke email ini, bukan ke lonceng. Kosong = email pemilik akun Google. Ada tombol **Kirim email uji**.
- Setiap pemicu otomatis (arsip, backup, email rekap, pengingat tutup kasir, pengingat check-out) mencatat kapan terakhir berhasil atau gagal. Kalau gagal, email teknis langsung dikirim (sekali per hari untuk galat yang sama).
- **Pemeriksaan harian** (dari pemicu jam-an; kalau pemicu itu sendiri mati, dari pemakaian aplikasi oleh staff): pemicu tidak terpasang atau macet, backup lebih dari 9 hari, arsip bulan lalu belum jalan setelah tanggal 6, Google Drive terisi 85% atau 95%, log aktivitas atau isi arsip diubah. Email dikirim saat masalah muncul atau berubah, diulang 3 hari sekali selama belum beres, dan sekali saat normal kembali.
- Pengaturan Sistem juga menampilkan keadaan tiap pemicu dan ruang Drive. Cek Keamanan memuat pemeriksaan yang sama.
- **Backup**: 8 backup mingguan terbaru ditambah backup pertama tiap bulan selama 24 bulan. Setiap Januari, April, Juli, dan Oktober, email teknis mengingatkan untuk mengunduh salinan backup ke luar akun Google.
- **Rekap toko** dihitung ulang dari tutup kasir dan catatan aslinya saat bulan diarsip. Kalau berbeda, angka dari catatan asli dipakai dan email teknis dikirim. **Hitung ulang rekap** (Arsip & Backup) menghitung ulang satu atau semua bulan dari catatan asli, misalnya setelah pembaruan yang mengubah cara menghitung.
- **Batas angka** yang dulu tertanam di kode bisa diubah superadmin di Pengaturan Sistem: pengeluaran kas maksimal (bawaan Rp5.000.000), jumlah kamar (80), jumlah layanan homestay (40), extend per kali (60 malam), bonus member oleh admin (31 hari) dan staff (2 hari).
- **Kosongkan data latihan** ikut membersihkan lonceng.
- **Data yang terus bertambah tetap ringan**: Kasir Gym dan Daftar Member hanya memuat member aktif dan yang habis kurang dari setahun (6.000 member: 141 KB, sebelumnya 1 MB). Member lama dicari di server lewat nama, nomor, atau HP (kotak "Member lama", formulir daftar member, Scan kartu, tautan kartu). Daftar member baru dengan nama member lama memakai data lamanya, jadi tidak terdaftar dua kali. Halaman Bon hanya memuat pelanggan yang masih punya bon atau aktif dalam 2 tahun terakhir.
- **Penjaga setup**: kalau kode baru menambah kolom tapi setup belum dijalankan, penyimpanan dan pemicu otomatis ditolak (membaca tetap bisa) dan email teknis dikirim, supaya data tidak masuk ke kolom yang salah. Semua pembaca membaca kolom menurut judulnya.
- **Hapus otomatis data tidak aktif 1.000 hari** (bersama arsip bulanan tanggal 5): member gym yang masa aktifnya habis (atau yang didaftarkan tanpa paket) lebih dari 1.000 hari lalu, dan pelanggan bon yang sudah lunas dan tidak ada catatan lebih dari 1.000 hari. Yang masih punya catatan di database utama (paket belum dibayar, catatan toko yang belum diarsip) tidak dihapus. Sebelum dihapus, datanya disalin ke sheet `Gym_Member` / `Toko_Pelanggan` di file arsip bulan terbaru dan dicocokkan dulu; kalau salinannya tidak sama, tidak ada yang dihapus. Nomor kartu member yang dihapus tidak dipakai lagi. Tercatat di Log Aktivitas (`HAPUS_DATA_LAMA`).
- Tanggal check-in tamu dan tanggal ambil motor tidak boleh jatuh di bulan yang sudah diarsip (tamu yang sudah menginap sejak bulan itu tetap bisa diperpanjang dan check-out).
- **Email teknis yang gagal terkirim tetap kelihatan**: tombol Kirim email uji menampilkan pesan Google dan cara memperbaikinya (izin belum diberikan, kuota harian habis, alamat salah), dan bisa menguji alamat yang baru diketik. Hasil email teknis terakhir tampil di Pengaturan Sistem dan Cek Keamanan ("Email teknis bisa terkirim"). Email otomatis yang gagal dicoba lagi pada pemeriksaan berikutnya.
- Isian yang lebih dari 50.000 karakter (batas satu sel Google Sheets) ditolak dengan pesan yang jelas.
- Batas jumlah kamar paling banyak 150, karena daftar kamar disimpan di satu sel Google Sheets (maksimal 50.000 karakter).
- Aturan untuk versi berikutnya: jangan mengubah arti kunci rekap yang sudah ada (tambah kunci baru), lalu jalankan Hitung ulang rekap kalau rumus laporan berubah.

## Arsip lintas versi dan tahun

- Tabel dibaca menurut **judul kolomnya**, bukan urutan kolom. Arsip yang dibuat versi lama tetap terbaca oleh versi baru walaupun tabelnya sudah bertambah kolom (di akhir maupun di tengah); kolom yang belum ada di arsip lama terbaca kosong.
- Sidik pengaman arsip (Cek Keamanan: "Isi arsip tidak diubah") dihitung dari kolom yang ada di file arsip itu sendiri, jadi pembaruan aplikasi tidak menimbulkan alarm palsu. Angka yang diubah orang di file arsip tetap ketahuan.
- Arsip disimpan per tahun (`TRI PUTRI/Arsip/2027/Arsip_2027-12`). Desember diarsip 5 Januari ke folder tahunnya; tamu yang menginap melewati pergantian tahun tetap terbaca di riwayat bulan check-in-nya.
- Aturan untuk versi berikutnya: kolom boleh ditambah di mana saja, tapi **jangan mengganti nama atau menghapus kolom** yang sudah ada. Tes `tests/arsip-tahun.test.js` meniru pembaruan seperti itu.

## Rental motor

Menu sendiri (Homestay → Rental motor). Motor dipakai bersama: bisa disewa tamu homestay lokasi toko maupun gym, dan diurus staff homestay mana pun.

- **Daftar motor** (admin, Pengaturan Homestay → Rental motor): nama, plat, harga per hari, aktif. Motor yang sedang disewa tidak bisa dihapus atau dinonaktifkan.
- **Ganti motor** di tengah sewa: di hari pertama motornya saja yang diganti; setelah itu sewa dipecah (hari sebelumnya di motor lama), tagihan dan pembayaran tetap satu. Harga lama dipakai kecuali dipilih harga motor baru.
- Uang rental masuk laci staff yang menerimanya.
- **Sewa**: penyewa tamu homestay atau orang luar. Tamu homestay biasanya **bayar langsung** (pilihan bawaan): tagihan sendiri seperti orang luar, nama/HP/asal diambil dari data tamu, bisa DP/lunas saat sewa, uang tunai masuk laci; motornya tampil di detail tamu ("Rental motor (bayar langsung, terpisah)") dan diingatkan saat check-out kalau belum kembali atau belum lunas. Bisa juga **Tagihkan ke kamar**: biaya masuk tagihan menginap. Harga bisa didiskon dengan alasan. Jaminan dicatat jenisnya.
- **Papan motor**: tersedia, disewa, kembali hari ini/terlambat (merah). Perpanjang, ubah, batal (sebelum ada pembayaran).
- **Motor kembali**: hari dihitung dari tanggal ambil sampai tanggal kembali (minimal 1 hari; terlambat otomatis bertambah), plus biaya lain (denda, kerusakan) dengan keterangan.
- Uang tunai masuk laci lokasi motor dan ikut tutup kasir; pendapatan rental termasuk uang homestay dan tampil terpisah di Riwayat Homestay dan Laporan.
- Laundry dan layanan lain tetap di **Tambah biaya** pada detail tamu.

## Integritas data

Setiap ubah dan hapus memastikan dulu bahwa baris di sheet memang milik data yang dimaksud (dicocokkan lewat id, atau bulan + unit untuk rekap). Kalau nomor barisnya bergeser, baris yang benar dicari lewat id-nya; kalau datanya sudah tidak ada (misalnya sudah diarsip), perubahan ditolak. Aplikasi tidak pernah menulis ke baris lain. Data bulan yang sudah diarsip tidak bisa diubah dari aplikasi. Lihat `tests/integritas.test.js`.

## Kapasitas dan uji beban

Dirancang untuk sampai sekitar 45.000 baris per bulan. Database utama hanya menyimpan bulan berjalan (dan sampai tanggal 5 bulan berikutnya); sisanya pindah ke file arsip bulanan.

- Layar harian (Catatan Toko, Tutup Kasir, Kasir Gym) hanya membaca **bagian bawah tabel**, karena catatan baru selalu ditambah di bawah. Kecepatannya sama di tanggal 1 maupun tanggal 31.
- Mengubah atau menghapus satu catatan mencarinya langsung lewat ID, tanpa membaca seluruh tabel.
- Rekap toko ditambah saat tutup kasir, tidak dihitung ulang sebulan penuh.
- Halaman bulanan untuk admin (riwayat, laporan) tetap membaca data sebulan, jadi wajar kalau lebih lama.
- **Log aktivitas** ikut arsip bulanan: database utama hanya menyimpan log bulan berjalan, log bulan lalu pindah ke file arsip bulannya. Menulis log tidak membaca tabel log, halaman Log hanya mengirim 300 baris terakhir sebulan, dan Cek Keamanan memeriksa rantai log bulan berjalan. Diuji dengan 300.000 baris log dalam sebulan (`tests/log-besar.test.js`). Batas Google: 10 juta sel per file, jadi satu file arsip bulanan muat sekitar 1 juta baris log (8 kolom) ditambah data bulan itu.

**Mengukur di Google asli:** di editor Apps Script, pilih fungsi `ujiBeban` lalu Run. Fungsi ini membuat file terpisah berisi 45.000 baris data palsu, mengukur lama setiap aksi, lalu membuang file itu ke sampah Drive. Database asli, log, dan sesi tidak disentuh. Hasilnya ada di Execution log (sekitar 2 sampai 5 menit).

## Keamanan

- Tidak ada password bawaan. Akun baru memakai kode sekali pakai (48 jam), dan pemiliknya membuat password sendiri.
- Aturan password: staff dan admin bebas, minimal 6 karakter. Superadmin tetap ketat: minimal 10 karakter, gabungan huruf dan angka/simbol, tidak memuat username, dan tidak mudah ditebak. Karena password tidak pernah sampai ke server, aplikasi memeriksanya dan mengirim tanda `kuat`; server menolak password superadmin yang ditandai tidak kuat saat aktivasi dan ganti password.
- Password tidak pernah dikirim. Browser mengolahnya dengan PBKDF2 300.000 putaran, lalu server menyimpan HMAC dengan salt per akun dan kunci rahasia yang terpisah dari database.
- Verifikasi 2 langkah wajib untuk superadmin dan tersedia untuk semua role.
- Salah 5 kali: terkunci 15 menit, lalu 1 jam, lalu 6 jam.
- Sesi berakhir sendiri, paling banyak 3 perangkat per akun, dan langsung mati saat role diubah, akun dinonaktifkan, atau password direset.
- Setiap aksi diperiksa di server. Aksi yang tidak terdaftar ditolak. Tindakan penting meminta password lagi.
- Log aktivitas berantai: baris yang diubah atau dihapus langsung di Sheets ketahuan di menu Cek Keamanan.
- Arsip baru menggantikan data utama setelah isinya terbukti sama.

### Batas yang perlu diketahui

- **Akun Google pemilik adalah kunci utama.** Siapa pun yang menguasainya bisa membuka semua data. Jangan bagikan folder `TRI PUTRI` ke siapa pun.
- Apps Script tidak memberi tahu alamat IP pengunjung, jadi pemblokiran dilakukan per akun, bukan per IP.
- Orang yang tahu username seseorang bisa sengaja membuat akun itu terkunci sementara. Jangan menyebarkan username.
- Alamat server bisa dilihat siapa saja. Orang iseng tidak bisa membaca data, tapi bisa menghabiskan kuota harian Google dengan permintaan massal.
- Kekuatan password diperiksa di browser, karena server memang tidak pernah melihat password aslinya.
- Semua situs GitHub Pages dari pemilik yang sama berbagi satu alamat (`namapemilik.github.io`), jadi browser menganggapnya satu situs. Bila salah satunya disusupi, sesi aplikasi ini ikut berisiko. Domain sendiri menghilangkan risiko ini.
- HP yang tidak dikunci tetap berisiko. Pakai kunci layar, dan keluarkan perangkat yang hilang lewat Reset di Kelola Akun.

## Pengembangan

```sh
./gabung.sh                  # setelah mengubah apps-script/*.gs
node tests/backend.test.js   # server, di atas tiruan layanan Google
node tests/e2e.js            # browser (perlu Playwright)
node tests/skenario.test.js         # skenario tes per kode (S-, A-, T-, G-, H-, L-, AR-) di server tiruan
node tests/skenario-tampilan.js     # skenario tampilan (V-) di browser; hasil di tests/out/skenario-*.json
node tests/e2e-scan.js              # scan kartu member dengan kamera palsu (QR) dan pesan kartu dua bahasa
node tests/admin-unit.test.js       # admin per usaha: 7 kombinasi x semua aksi, laporan, biaya, kas, lonceng, foto
node tests/e2e-admin-unit.js        # admin per usaha di browser: menu, beranda, laporan, biaya, Kelola Akun
node tests/e2e-foto-geser.js        # foto kamar: satu foto besar, geser kiri/kanan, tombol dan panah keyboard
node tests/kembali.test.js          # uang tamu lebih: dikembalikan semua/sebagian/tidak, batal setelah DP, tutup kasir, laporan
node tests/e2e-kembali.js           # uang tamu lebih di browser: jendela check-out, batal, detail tamu, kwitansi
node tests/arsip-tahun.test.js      # arsip versi lama dibaca versi baru (kolom bertambah), sidik tetap, pergantian tahun
node tests/pemantau.test.js         # email teknis, pemicu macet/gagal, Drive, arsip terlambat, backup bulanan, batas angka, hitung ulang rekap
node tests/e2e-sistem.js            # Pengaturan Sistem, Hitung ulang rekap, dan Cek Keamanan di browser
node tests/susulan.test.js          # catat susulan semua jenis catatan, batas tanggal, urutan campur, dini hari, pengingat jam closing
node tests/e2e-susulan.js           # catat susulan dan jam closing di HP
node tests/umur2.test.js            # data 10 tahun (member, pelanggan), toko ramai lupa tutup kasir, batas sel kamar, penjaga setup
node tests/e2e-member-lama.js       # member lama dicari di Daftar Member, formulir daftar, Scan kartu, tautan kartu
node tests/umur3.test.js            # member gym di Beranda, hapus otomatis 1.000 hari, nomor kartu tidak dipakai ulang, batas sel
node tests/e2e-beranda-member.js    # kartu Member gym di Beranda (HP)
node tests/admin-hs-lokasi.test.js   # admin homestay satu lokasi: papan, tamu, kas, pengaturan, riwayat, beranda, laporan, lonceng
node tests/e2e-admin-hs-lokasi.js    # admin Gym + Homestay lokasi gym di HP
node tests/mitra.test.js             # mitra gym: tamu mitra, paket bersama, tagihan, bayar, arsip
node tests/e2e-mitra.js              # mitra gym di HP
node tests/e2e-papan-pindah.js       # pindah ke kamar yang tamunya check-out hari ini: kedua tamu tampil di papan
node tests/paket-hapus.test.js       # hapus paket gym: member aktif tetap, penjagaan paket 1 hari/mitra
node tests/reboot.test.js            # rebootAplikasi (editor): dua kali Run, hanya akun yang tersisa, aplikasi dipakai dari nol
node tests/e2e-kosongkan.js          # kosongkan data latihan di HP (tanpa pilihan reboot)
node tests/log-besar.test.js         # 300.000 baris log sebulan: catat, rantai, halaman Log, Cek Keamanan, arsip
node tests/bon-ipos.test.js          # bon total iPos, saldo berjalan, opname bon, tutup kasir
node tests/e2e-bon-ipos.js           # bon iPos dan opname bon di HP
node tests/umur-akhir.test.js        # UJI AKHIR: uji coba -> rebootAplikasi -> 3 tahun 1 bulan semua usaha + semua pemicu; laporan, rekap, bon iPos, mitra, member, email
node tests/member-mulai.test.js      # member yang paketnya mulai nanti: belum mulai, sisa = lama paket, perpanjang, hapus, setup
node tests/e2e-member-mulai.js       # member mulai nanti di HP (daftar, detail, scan)
node tests/bulan-usaha.test.js       # tengah malam tanggal 1: riwayat tutup kasir membuka bulan hari usaha
node tests/e2e-sibuk.js             # server diperlambat, tombol diketuk dua kali: satu permintaan; lonceng latar tidak menahan
node tests/harga-gym.test.js        # harga khusus tamu harian, member, minuman: alasan wajib, uang laci dan laporan
node tests/e2e-harga-gym.js         # harga khusus gym di HP (formulir tamu, member, keranjang minuman)
node tests/perangkat.test.js        # keluarkan satu perangkat: hanya milik akun sendiri, perangkat lain tetap masuk
node tests/e2e-perangkat.js         # HP mengeluarkan komputer dari Akun Saya; komputer kembali ke layar masuk
node tests/e2e-rental-tamu.js       # rental tamu homestay: Bayar langsung (bawaan) atau Tagihkan ke kamar, tampil di detail tamu
node tests/e2e-cetak.js             # cetak kwitansi dan formulir tamu F4/A4/A5: 1 halaman, tanpa halaman kosong di depan
node tests/hari-pertama.test.js     # uji coba semua fitur -> Kosongkan data latihan -> hari pertama sungguhan -> arsip pertama
node tests/bukaulang.test.js        # buka ulang tutup kasir berurutan, angka lama terisi, catatan hari ini tidak tercampur
node tests/e2e-bukaulang.js         # buka ulang tutup kasir toko dan gym di HP, formulir terisi otomatis

# Uji rilis (jalankan sebelum memasang versi baru)
node tests/smoke.js                 # SMOKE: semua halaman dan tab x 10 jenis akun x HP dan komputer, tanpa galat, halaman terlarang ditolak
node tests/rilis.test.js            # SANITY/REGRESSION: simulasi 13 bulan (lewat pergantian tahun), laporan = input, kunci arsip semua jalur, file arsip diubah ketahuan
node tests/server.js         # coba di http://localhost:8080
```

Repo ini publik. Jangan menaruh password, kode aktivasi, atau data transaksi di sini.
