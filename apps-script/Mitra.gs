/**
 * MITRA GYM (kerja sama dengan usaha lain, tidak terikat ke satu perusahaan)
 * Daftar mitra diatur admin di Pengaturan Gym. Setiap mitra boleh punya:
 *  - Pola 1, TAMU MITRA: mitra membayar kita per kunjungan tamunya (misalnya hostel Rp40.000/orang/hari). Kunjungan dicatat dengan
 *    status 'mitra': tidak masuk laci dan belum pendapatan; menjadi lunas saat mitra membayar (Terima pembayaran di halaman Mitra Gym).
 *  - Pola 2, PAKET BERSAMA: kita menjual paket gym + layanan mitra (misalnya + akses sasana tinju) dengan harga sendiri; pelanggan
 *    membayar kita seperti biasa, dan BAGIAN MITRA menjadi utang kita ke mitra (mengurangi laba gym) sampai dibayarkan.
 * Buku mitra (Gym_Mitra, tidak diarsip): bagian mitra per penjualan paket bersama, pembayaran dari mitra, dan pembayaran ke mitra.
 */

function mitraGym_() { return aturGym_('mitra') || []; }
function cariMitra_(id, harusAktif) {
  var m = mitraGym_().filter(function (x) { return x.id === String(id || ''); })[0];
  if (!m) throw tolak_('Mitra tidak ditemukan. Muat ulang halaman.');
  if (harusAktif && m.aktif === false) throw tolak_('Kerja sama dengan ' + m.nama + ' sedang tidak aktif.');
  return m;
}
/** Mitra yang aktif, untuk Kasir Gym dan formulir member. */
function mitraAktif_() {
  return mitraGym_().filter(function (m) { return m.aktif !== false; }).map(function (m) {
    return { id: m.id, nama: m.nama, tarifTamu: Number(m.tarifTamu) || 0, paket: (m.paket || []).map(function (b) { return { id: b.id, nama: b.nama, paket: b.paket, harga: Number(b.harga), bagian: Number(b.bagian) }; }) };
  });
}

/** Periksa daftar mitra dari Pengaturan Gym. Mitra yang sudah punya catatan tidak boleh dihapus (nonaktifkan saja). */
function cekDaftarMitra_(daftar, ubah) {
  if (!Array.isArray(daftar) || daftar.length > 30) throw tolak_('Daftar mitra tidak valid (paling banyak 30).');
  var lama = mitraGym_(), paketGym = aturGym_('paket'), nama = {};
  var baru = daftar.map(function (x) {
    var n = cekTeks_(x.nama, 'Nama mitra', 40, true), k = n.toLowerCase();
    if (nama[k]) throw tolak_('Nama mitra ' + n + ' dobel.');
    nama[k] = true;
    var ada = lama.filter(function (y) { return y.id === x.id; })[0];
    if (!Array.isArray(x.paket || []) || (x.paket || []).length > 10) throw tolak_('Paket bersama ' + n + ' paling banyak 10.');
    var namaB = {};
    var paket = (x.paket || []).map(function (b) {
      var nb = cekTeks_(b.nama, 'Nama paket bersama', 50, true);
      if (namaB[nb.toLowerCase()]) throw tolak_('Paket bersama ' + nb + ' dobel.');
      namaB[nb.toLowerCase()] = true;
      var p = paketGym.filter(function (q) { return q.id === String(b.paket); })[0];
      if (!p || satuHari_(p)) throw tolak_('Pilih paket member untuk ' + nb + '.');
      var harga = cekUang_(b.harga, 'Harga ' + nb), bagian = cekUang_(b.bagian || 0, 'Bagian mitra ' + nb, true);
      if (bagian > harga) throw tolak_('Bagian mitra ' + nb + ' tidak boleh lebih dari harganya.');
      var lamaB = ada && (ada.paket || []).filter(function (y) { return y.id === b.id; })[0];
      return { id: lamaB ? lamaB.id : 'b' + acakHex_().slice(0, 8), nama: nb, paket: p.id, harga: harga, bagian: bagian };
    });
    var m = { id: ada ? ada.id : 'm' + acakHex_().slice(0, 8), nama: n, kontak: cekTeks_(x.kontak, 'Kontak ' + n, 60), perjanjian: cekTeks_(x.perjanjian, 'Isi perjanjian ' + n, 300),
      aktif: x.aktif !== false, tarifTamu: cekUang_(x.tarifTamu || 0, 'Tarif tamu ' + n, true), paket: paket };
    if (!ada) ubah.push('mitra baru ' + n);
    else if (JSON.stringify([ada.nama, ada.kontak, ada.perjanjian, ada.aktif, ada.tarifTamu, ada.paket]) !== JSON.stringify([m.nama, m.kontak, m.perjanjian, m.aktif, m.tarifTamu, m.paket])) ubah.push('mitra ' + n);
    return m;
  });
  // Mitra yang hilang dari daftar: hanya kalau belum pernah dipakai
  var dipakai = {};
  bacaTabel_('Gym_Mitra').forEach(function (r) { dipakai[r.mitra] = true; });
  barisCocok_('Gym_Kunjungan', 'mitra', function (v) { return v !== ''; }).forEach(function (r) { dipakai[r.mitra] = true; });
  lama.forEach(function (m) {
    if (!baru.some(function (b) { return b.id === m.id; }) && dipakai[m.id]) throw tolak_(m.nama + ' sudah punya catatan, jadi tidak bisa dihapus. Matikan "Aktif" saja.');
  });
  return baru;
}

/** Baris "bagian mitra" di buku mitra mengikuti penjualan paket bersama (dibuat, diubah, atau dihapus bersama catatannya). */
function sinkronBagianMitra_(k, sesi, hapus) {
  var ada = barisCocok_('Gym_Mitra', 'kunjungan', function (v) { return v === k.id; }).filter(function (x) { return x.jenis === 'bagian'; })[0];
  var n = hapus ? 0 : Number(k.bagianMitra) || 0;
  if (!n) { if (ada) hapusBaris_('Gym_Mitra', [ada]); return; }
  var r = ada || { id: 'Q' + Date.now().toString(36) + acakHex_().slice(0, 6), jenis: 'bagian', kunjungan: k.id, metode: '', catatan: '', oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() };
  r.mitra = k.mitra; r.mitraNama = k.mitraNama; r.tanggal = k.tanggal; r.jumlah = String(n); r.nama = k.nama + ' · ' + k.paketNama;
  if (ada) ubahBaris_('Gym_Mitra', r); else tambahBaris_('Gym_Mitra', [r]);
}

function publikBukuMitra_(r) {
  return { id: r.id, tanggal: r.tanggal, jenis: r.jenis, jumlah: Number(r.jumlah), nama: r.nama, metode: r.metode, catatan: r.catatan, olehNama: r.olehNama };
}

/** Halaman Mitra Gym (admin): tagihan tamu mitra, bagian mitra yang belum dibayar, dan riwayat buku mitra. */
function aksiGymMitra_(d, sesi) {
  sesiGym_(sesi);
  var buku = bacaTabel_('Gym_Mitra'), tamu = barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'mitra'; });
  var jml = function (a, jenis) { return a.filter(function (x) { return x.jenis === jenis; }).reduce(function (s, x) { return s + Number(x.jumlah); }, 0); };
  return {
    hariIni: hariIni_(), paketGym: aturGym_('paket').filter(function (p) { return !satuHari_(p); }).map(function (p) { return { id: p.id, nama: p.nama }; }),
    mitra: mitraGym_().map(function (m) {
      var t = tamu.filter(function (k) { return k.mitra === m.id; }).sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : 1; });
      var bk = buku.filter(function (x) { return x.mitra === m.id; });
      var bagian = jml(bk, 'bagian'), keluar = jml(bk, 'bayar_keluar');
      return { id: m.id, nama: m.nama, kontak: m.kontak, perjanjian: m.perjanjian, aktif: m.aktif !== false, tarifTamu: Number(m.tarifTamu) || 0, paket: m.paket || [],
        tagihan: t.map(function (k) { return { id: k.id, tanggal: k.tanggal, nama: k.nama, kategoriNama: GYM_KATEGORI[k.kategori] || k.kategori, harga: Number(k.harga), catatan: k.catatan }; }),
        totalTagihan: t.reduce(function (s, k) { return s + Number(k.harga); }, 0), diterima: jml(bk, 'bayar_masuk'),
        bagian: bagian, dibayarKeMitra: keluar, utang: bagian - keluar,
        riwayat: bk.slice(-40).reverse().map(publikBukuMitra_) };
    })
  };
}

/** Mitra membayar tagihan tamunya (semua kunjungan sampai tanggal tertentu). Kunjungan menjadi lunas; tunai masuk tutup kasir gym hari ini. */
function aksiGymMitraTerima_(d, sesi) {
  sesiGym_(sesi);
  var m = cariMitra_(d.mitra), hari = hariIni_(), sampai = cekTanggal_(d.sampai || hari, 'Sampai tanggal');
  var rows = barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'mitra'; }).filter(function (k) { return k.mitra === m.id && k.tanggal <= sampai; });
  if (!rows.length) throw tolak_('Tidak ada tagihan ' + m.nama + ' sampai tanggal itu.');
  var total = rows.reduce(function (s, k) { return s + Number(k.harga); }, 0);
  if (Number(d.jumlah) !== total) throw tolak_('Tagihan ' + m.nama + ' berubah: sekarang ' + rp_(total) + ' (' + rows.length + ' kunjungan). Periksa lagi.', 'BERUBAH');
  var metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'), kini = sekarangIso_();
  rows.forEach(function (k) { k.status = 'lunas'; k.metode = metode; k.dibayar = hari; k.tutup = metode === 'tunai' ? '' : '-'; k.diubah = kini; });
  ubahBanyak_('Gym_Kunjungan', rows);
  segarkanRekapGymArsip_(rows); // kunjungan bulan yang sudah diarsip: rekapnya langsung benar
  tambahBaris_('Gym_Mitra', [{ id: 'Q' + Date.now().toString(36) + acakHex_().slice(0, 6), mitra: m.id, mitraNama: m.nama, tanggal: hari, jenis: 'bayar_masuk', jumlah: String(total),
    kunjungan: '', nama: rows.length + ' kunjungan s.d. ' + sampai, metode: metode, catatan: cekTeks_(d.catatan, 'Catatan', 200), oleh: sesi.u, olehNama: sesi.n, dibuat: kini }]);
  catat_(sesi, 'GYM_MITRA_TERIMA', m.nama + ': ' + rows.length + ' kunjungan s.d. ' + sampai + ' = ' + rp_(total) + (metode === 'tf' ? ' (transfer)' : ' (tunai, masuk laci gym)'));
  return { jumlah: total, kunjungan: rows.length };
}

/** Kita membayar bagian mitra dari paket bersama (di luar laci: transfer atau tunai oleh pemilik). */
function aksiGymMitraBayar_(d, sesi) {
  sesiGym_(sesi);
  var m = cariMitra_(d.mitra), buku = bacaTabel_('Gym_Mitra').filter(function (x) { return x.mitra === m.id; });
  var jml = function (jenis) { return buku.filter(function (x) { return x.jenis === jenis; }).reduce(function (s, x) { return s + Number(x.jumlah); }, 0); };
  var utang = jml('bagian') - jml('bayar_keluar'), n = cekUang_(d.jumlah, 'Jumlah');
  if (n > utang) throw tolak_('Lebih besar dari bagian ' + m.nama + ' yang belum dibayar (' + rp_(utang) + ').');
  var metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar');
  tambahBaris_('Gym_Mitra', [{ id: 'Q' + Date.now().toString(36) + acakHex_().slice(0, 6), mitra: m.id, mitraNama: m.nama, tanggal: hariIni_(), jenis: 'bayar_keluar', jumlah: String(n),
    kunjungan: '', nama: 'Pembayaran bagian mitra', metode: metode, catatan: cekTeks_(d.catatan, 'Catatan', 200), oleh: sesi.u, olehNama: sesi.n, dibuat: sekarangIso_() }]);
  catat_(sesi, 'GYM_MITRA_BAYAR', m.nama + ': ' + rp_(n) + (metode === 'tf' ? ' (transfer)' : ' (tunai)') + ', sisa ' + rp_(utang - n));
  return { sisa: utang - n };
}
