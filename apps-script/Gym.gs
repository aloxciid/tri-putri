/**
 * THE CENTRAL GYM
 * Tamu harian (1 Time Pass), member berpaket, kasir minuman, dan stok.
 * Harga dikunci dari pengaturan paket. Paket bulan = sebulan kalender dikurangi satu hari (5 Jun s.d. 4 Jul).
 * Staff boleh mengubah atau menghapus catatannya sendiri pada hari yang sama; admin kapan saja.
 */

var GYM_KATEGORI = { foreigner: 'Foreigner', local: 'Local', kitas: 'KITAS/KITAB' };

var GYM_BAWAAN = {
  mitra: [], // kerja sama dengan usaha lain (Mitra.gs)
  paket: [
    { id: '1x', nama: '1 Time Pass', jenis: 'hari', n: 1, harga: { foreigner: 50000, local: 15000, kitas: 40000 } },
    { id: '1w', nama: '1 Week Pass', jenis: 'hari', n: 7, harga: { foreigner: 200000, local: 100000, kitas: 180000 } },
    { id: '2w', nama: '2 Weeks Pass', jenis: 'hari', n: 14, harga: { foreigner: 300000, local: 125000, kitas: 250000 } },
    { id: '3w', nama: '3 Weeks Pass', jenis: 'hari', n: 21, harga: { foreigner: 400000, local: 150000, kitas: 350000 } },
    { id: '1m', nama: '1 Month Pass', jenis: 'bulan', n: 1, harga: { foreigner: 500000, local: 200000, kitas: 400000 } }
  ],
  barang: [
    ['aqua', 'Aqua', 5000], ['cleo', 'Cleo', 5000], ['lee', 'Le Minerale', 5000], ['pucuk', 'Teh Pucuk', 5000],
    ['coca', 'Coca Cola', 10000], ['cocazero', 'Coca Cola Zero', 10000], ['sprite', 'Sprite', 10000], ['nescafe', 'Nescafe kaleng', 10000],
    ['lemon', 'Lemon Water', 10000], ['orange', 'Orange Water', 10000], ['pocari', 'Pocari Sweat', 10000], ['hydro', 'Hydro Coco', 10000],
    ['still', 'Still Water', 25000], ['sparkling', 'Sparkling Water', 25000], ['scoop', 'Protein 1 takar', 25000, false],
    ['whey1400', 'Master Whey 1400 gr', 400000], ['whey12', 'Whey sachet isi 12', 250000], ['whey1', 'Whey sachet', 25000], ['shaker', 'Shaker', 75000]
  ].map(function (b) {
    var o = { id: b[0], nama: b[1], harga: b[2], stok: 0 }; if (b[3] === false) o.pakaiStok = false;
    o.satuan = { coca: 'kaleng', cocazero: 'kaleng', sprite: 'kaleng', nescafe: 'kaleng', scoop: 'gelas', whey1400: 'jar', whey12: 'box', whey1: 'sachet', shaker: 'pcs' }[b[0]] || 'botol';
    return o;
  })
};

var OPNAME_GYM = { kunci: 'gym.barang', tabel: 'Gym_Opname', log: 'GYM_OPNAME' };

function aturGym_(k) { return ambilAtur_('gym.' + k, GYM_BAWAAN[k]); }

function sesiGym_(sesi) {
  if (unitSesi_(sesi).indexOf('gym') === -1) throw tolak_('Anda tidak punya akses ke gym.', 'AKSES');
}

// ---------- Tanggal ----------

function geserHari_(tgl, n) { return new Date(Date.parse(tgl + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

/** Tanggal terakhir paket (termasuk). Hari: mulai + n - 1. Bulan: sehari sebelum tanggal yang sama n bulan kemudian. */
function akhirPaket_(mulai, p) {
  if (p.jenis === 'hari') return geserHari_(mulai, Number(p.n) - 1);
  var y = Number(mulai.slice(0, 4)), m = Number(mulai.slice(5, 7)) - 1 + Number(p.n), d = Number(mulai.slice(8, 10));
  var y2 = y + Math.floor(m / 12), m2 = ((m % 12) + 12) % 12, hariBulan = new Date(Date.UTC(y2, m2 + 1, 0)).getUTCDate();
  if (d > hariBulan) return new Date(Date.UTC(y2, m2, hariBulan)).toISOString().slice(0, 10); // mis. 31 Jan > 28 Feb
  return geserHari_(new Date(Date.UTC(y2, m2, d)).toISOString().slice(0, 10), -1);
}

function satuHari_(p) { return p.jenis === 'hari' && Number(p.n) === 1; }

// ---------- Tampilan publik ----------

function publikKunjungan_(k, sesi, hariIni) {
  return {
    id: k.id, tanggal: k.tanggal, nama: k.nama, kategori: k.kategori, kategoriNama: GYM_KATEGORI[k.kategori] || k.kategori, paket: k.paket, paketNama: k.paketNama,
    harga: Number(k.harga), hargaNormal: Number(k.hargaNormal) || Number(k.harga), alasanHarga: k.alasanHarga || '', metode: k.metode, status: k.status, mulai: k.mulai, sampai: k.sampai, bonus: Number(k.bonus) || 0, bonusAlasan: k.bonusAlasan,
    memberId: k.memberId, catatan: k.catatan, olehNama: k.olehNama, dibuat: k.dibuat, susulan: susulan_(k),
    mitra: k.mitra || '', mitraNama: k.mitraNama || '', paketMitra: k.paketMitra || '', bagianMitra: Number(k.bagianMitra) || 0,
    bolehUbah: !!sesi && (!k.tutup || k.tutup === '-') && (adminRole_(sesi) || (k.oleh === sesi.u && k.tanggal === hariIni))
  };
}

/**
 * aktif: masa aktif sedang berjalan hari ini. belumMulai: paket sudah dibayar tapi tanggal mulainya nanti (misalnya mulai 28 Januari):
 * belum boleh masuk gym, dan sisa harinya = lama paket (dari tanggal mulai), bukan dihitung dari hari ini.
 */
function publikMember_(m, hariIni) {
  var hari = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1; };
  var belum = !!(m.mulai && m.sampai && m.mulai > hariIni && m.sampai >= m.mulai);
  var sisa = !m.sampai ? 0 : belum ? hari(m.mulai, m.sampai) : hari(hariIni, m.sampai);
  return { id: m.id, nomor: m.nomor || '', nama: m.nama, kategori: m.kategori, kategoriNama: GYM_KATEGORI[m.kategori] || m.kategori, hp: m.hp, sampai: m.sampai,
    mulai: belum ? m.mulai : '', belumMulai: belum, sisa: Math.max(0, sisa), aktif: !belum && sisa > 0, catatan: m.catatan };
}

/** Awal masa aktif member setelah paket k: menyambung dari masa aktif sebelumnya (k.sebelum) atau mulai baru kalau ada jeda. */
function mulaiMember_(m, k) {
  if (k.sebelum && geserHari_(k.sebelum, 1) >= k.mulai) return m.mulai || ''; // menyambung: awalnya tetap
  return k.mulai;
}

/**
 * Nomor member pendek untuk kartu (0001, 0002, ...): urut, tidak dipakai ulang. Nomor terakhir juga disimpan (GYM_NOMOR), karena member
 * lama bisa dihapus otomatis: tanpa itu, nomor member terbesar yang dihapus akan dipakai lagi dan kartu lamanya mengenai orang lain.
 */
function nomorMemberBaru_(daftar) {
  var maks = (daftar || bacaTabel_('Gym_Member')).reduce(function (a, m) { return Math.max(a, Number(m.nomor) || 0); }, Number(props_().getProperty('GYM_NOMOR')) || 0);
  props_().setProperty('GYM_NOMOR', String(maks + 1));
  return ('000' + (maks + 1)).slice(-Math.max(4, String(maks + 1).length));
}

// ---------- Hapus otomatis member yang tidak aktif 1.000 hari ----------
// Berjalan bersama arsip bulanan (tanggal 5). Yang dihapus: masa aktifnya habis (atau belum pernah punya paket dan didaftarkan) lebih dari
// 1.000 hari lalu, dan tidak punya catatan lagi di database utama (misalnya paket yang belum dibayar). Sebelum dihapus, datanya disalin ke
// sheet Gym_Member di file arsip bulan terbaru, jadi masih bisa dilihat pemilik di Google Drive. Nomor kartunya tidak dipakai ulang.
// Pelanggan bon yang lunas diperlakukan sama (sheet Toko_Pelanggan di file arsip).
var MEMBER_HAPUS_HARI = 1000;
function memberUntukDihapus_(hari) {
  var batas = geserHari_(hari, -MEMBER_HAPUS_HARI);
  var calon = bacaTabel_('Gym_Member').filter(function (m) {
    var akhir = m.sampai || String(m.dibuat).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(akhir) && akhir < batas && String(m.dibuat).slice(0, 10) < batas;
  });
  if (!calon.length) return [];
  var id = {}, dipakai = {};
  calon.forEach(function (m) { id[m.id] = true; });
  barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v !== '' && id[v]; }).forEach(function (k) { dipakai[k.memberId] = true; });
  return calon.filter(function (m) { return !dipakai[m.id]; });
}
/**
 * Pelanggan bon yang sudah lunas dan tidak ada catatan 1.000 hari (termasuk tagihan kamar tamu homestay yang sudah selesai). Kalau orang itu
 * berbelanja bon lagi, dibuat pelanggan baru dengan namanya.
 */
function pelangganUntukDihapus_(hari) {
  var batas = geserHari_(hari, -MEMBER_HAPUS_HARI);
  var calon = bacaTabel_('Toko_Pelanggan').filter(function (p) { return Number(p.saldo) === 0 && /^\d{4}-\d{2}-\d{2}/.test(p.diubah) && String(p.diubah).slice(0, 10) < batas; });
  if (!calon.length) return [];
  var nama = {}, dipakai = {};
  calon.forEach(function (p) { nama[String(p.nama).toLowerCase()] = true; });
  barisCocok_('Toko_Transaksi', 'nama', function (v) { return nama[String(v).toLowerCase()]; }).forEach(function (t) { dipakai[String(t.nama).toLowerCase()] = true; });
  return calon.filter(function (p) { return !dipakai[String(p.nama).toLowerCase()]; });
}

/** Salin baris ke file arsip (sheet bernama sama), pastikan salinannya sama persis, baru hapus dari database utama. */
function pindahKeArsip_(tabel, rows, ss) {
  if (!rows.length) return 0;
  siapkanSheet_(ss, tabel);
  var ada = {};
  bacaTabel_(tabel, ss).forEach(function (x) { ada[x.id] = true; });
  tambahBaris_(tabel, rows.filter(function (x) { return !ada[x.id]; }), ss);
  SpreadsheetApp.flush();
  var salinan = {};
  bacaTabel_(tabel, ss).forEach(function (x) { salinan[x.id] = isiBaris_(tabel, x); });
  rows.forEach(function (x) { if (salinan[x.id] !== isiBaris_(tabel, x)) throw new Error('Salinan ' + tabel + ' ' + x.nama + ' di arsip tidak sama. Data tidak dihapus.'); });
  hapusBaris_(tabel, rows);
  return rows.length;
}

/** Bersama arsip bulanan: hapus member gym dan pelanggan bon lunas yang tidak aktif 1.000 hari (salinannya di file arsip bulan terbaru). */
function hapusDataLama_(user) {
  var hari = hariIni_(), member = memberUntukDihapus_(hari), pelanggan = pelangganUntukDihapus_(hari);
  if (!member.length && !pelanggan.length) return { member: 0, pelanggan: 0 };
  var idx = bacaTabel_('Arsip_Index').sort(function (a, b) { return a.bulan < b.bulan ? 1 : -1; })[0];
  if (!idx) return { member: 0, pelanggan: 0 }; // belum ada file arsip untuk menyimpan salinannya: tunggu arsip berikutnya
  var ss = bukaSS_(idx.fileId), h = { member: 0, pelanggan: 0 };
  if (member.length) {
    // Nomor kartu terbesar dicatat dulu supaya tidak dipakai ulang
    var maks = bacaTabel_('Gym_Member').reduce(function (a, m) { return Math.max(a, Number(m.nomor) || 0); }, Number(props_().getProperty('GYM_NOMOR')) || 0);
    props_().setProperty('GYM_NOMOR', String(maks));
    h.member = pindahKeArsip_('Gym_Member', member, ss);
  }
  h.pelanggan = pindahKeArsip_('Toko_Pelanggan', pelanggan, ss);
  catat_(user, 'HAPUS_DATA_LAMA', 'Tidak aktif lebih dari ' + MEMBER_HAPUS_HARI + ' hari: ' + h.member + ' member gym, ' + h.pelanggan + ' pelanggan bon lunas. Salinannya di Arsip_' + idx.bulan);
  return h;
}

/** Sekali (v2.11): member lama diberi nomor menurut urutan daftar. */
function migrasiNomorMember_() {
  var daftar = bacaTabel_('Gym_Member'), tanpa = daftar.filter(function (m) { return !m.nomor; });
  if (!tanpa.length) return 0;
  tanpa.sort(function (a, b) { return String(a.dibuat).localeCompare(String(b.dibuat)); }).forEach(function (m) { m.nomor = nomorMemberBaru_(daftar); });
  ubahBanyak_('Gym_Member', tanpa);
  return tanpa.length;
}

function aksiGymHariIni_(d, sesi) {
  sesiGym_(sesi);
  // Ekor tabel dibaca sampai baris yang DIBUAT sebelum hari ini (waktu dibuat selalu urut; tanggal catatan tidak, karena catat susulan)
  var hari = hariIni_(), sebelumHari = function (r) { return String(r.dibuat).slice(0, 10) < hari; };
  var ekorK = bacaEkor_('Gym_Kunjungan', sebelumHari), hariIniK = ekorK.filter(function (k) { return k.tanggal === hari; });
  var belum = barisCocok_('Gym_Kunjungan', 'status', function (v) { return v === 'belum'; });
  var ekorJ = bacaEkor_('Gym_Penjualan', sebelumHari), jual = ekorJ.filter(function (j) { return j.tanggal === hari; });
  // Dicatat hari ini untuk tanggal sebelumnya (catat susulan): ditampilkan terpisah supaya staff tahu sudah tersimpan
  var susulanK = ekorK.filter(function (k) { return k.tanggal < hari; }), susulanJ = ekorJ.filter(function (j) { return j.tanggal < hari; });
  var nota = {};
  jual.forEach(function (j) {
    var n = nota[j.nota] = nota[j.nota] || { nota: j.nota, metode: j.metode, total: 0, isi: [], olehNama: j.olehNama, dibuat: j.dibuat,
      bolehUbah: (!j.tutup || j.tutup === '-') && (adminRole_(sesi) || j.oleh === sesi.u), baris: [] };
    n.total += Number(j.total); n.isi.push(j.jumlah + ' ' + j.nama);
    if (j.alasanHarga) n.alasanHarga = j.alasanHarga; // ada harga khusus di penjualan ini
    n.baris.push({ id: j.id, nama: j.nama, jumlah: Number(j.jumlah), harga: Number(j.harga), satuan: '' });
  });
  return {
    hariIni: hari, admin: adminRole_(sesi), kategori: GYM_KATEGORI, paket: aturGym_('paket'), mitra: mitraAktif_(), barang: aturGym_('barang'),
    kas: barisCocok_('Kas', 'tutup', function (v) { return v === ''; }).filter(function (k) { return k.lokasi === 'gym'; }).map(function (k) { return publikKas_(k, sesi); }),
    kategoriKas: KAS_KATEGORI,
    kunjungan: hariIniK.map(function (k) { return publikKunjungan_(k, sesi, hari); }).reverse(),
    belum: belum.map(function (k) { return publikKunjungan_(k, sesi, hari); }),
    penjualan: Object.keys(nota).map(function (k) { return nota[k]; }).reverse(),
    susulan: susulanK.map(function (k) { return { jenis: 'kunjungan', tanggal: k.tanggal, teks: k.nama + ' · ' + k.paketNama, jumlah: Number(k.harga), metode: k.metode, olehNama: k.olehNama, dibuat: k.dibuat }; })
      .concat(susulanJ.map(function (j) { return { jenis: 'minuman', tanggal: j.tanggal, teks: j.jumlah + ' ' + j.nama, jumlah: Number(j.total), metode: j.metode, olehNama: j.olehNama, dibuat: j.dibuat }; }))
      .sort(function (a, b) { return a.dibuat < b.dibuat ? 1 : -1; }),
    member: memberAktual_(bacaTabel_('Gym_Member'), hari).map(function (m) { return publikMember_(m, hari); }).sort(function (a, b) { return a.nama < b.nama ? -1 : 1; })
  };
}

// ---------- Simpan tamu / member ----------

function cariKunjungan_(id) {
  var k = cariId_('Gym_Kunjungan', id);
  if (!k) throw tolak_('Catatan tidak ditemukan.');
  return k;
}

function bolehUbahGym_(k, sesi) {
  if (k.tutup && k.tutup !== '-') throw tolak_('Catatan ini sudah ikut tutup kasir gym. Admin bisa membuka ulang tutup kasir terakhir.');
  if (adminRole_(sesi)) return;
  if (k.oleh !== sesi.u) throw tolak_('Anda hanya bisa mengubah catatan Anda sendiri.', 'AKSES');
  if (k.tanggal !== hariIni_()) throw tolak_('Catatan hari sebelumnya hanya bisa diubah admin.', 'AKSES');
}

/** Perpanjangan member hanya bisa diubah/dihapus kalau itu yang terakhir, supaya tanggal berakhir tetap benar. */
function pastikanTerakhir_(k) {
  if (!k.memberId) return;
  // Baris selalu ditambah di bawah: cukup baca kolom memberId
  var lebihBaru = barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v === k.memberId; }).some(function (x) { return x.id !== k.id && x._row > k._row; });
  if (lebihBaru) throw tolak_('Member ini sudah diperpanjang lagi setelah catatan ini. Ubah atau hapus dulu perpanjangan yang terbaru.');
}

// ---------- Member lama ----------
// Member tidak pernah dihapus, jadi daftarnya terus bertambah (6.000 member = ±1 MB). Yang dikirim ke HP hanya member aktif dan yang
// habis kurang dari setahun; member lama dicari di server (nama, nomor, atau HP) lewat gymCariMember.
var MEMBER_LAMA_HARI = 365;
function memberAktual_(daftar, hari) {
  var batas = geserHari_(hari, -MEMBER_LAMA_HARI);
  return daftar.filter(function (m) { return !m.sampai || m.sampai >= batas; });
}
function aksiGymCariMember_(d, sesi) {
  sesiGym_(sesi);
  var q = String(d.q || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (q.length < 2) throw tolak_('Ketik minimal 2 huruf atau angka.');
  if (q.length > 40) q = q.slice(0, 40);
  var hari = hariIni_(), angka = q.replace(/\D/g, ''), tanpaNol = angka.replace(/^0+/, '');
  // Urutan: nomor member yang persis sama, lalu nama yang cocok, lalu nomor HP yang memuat angkanya; di dalamnya yang terbaru dulu
  var nilai = function (m) {
    var nomor = String(m.nomor || '').replace(/^0+/, '');
    if (tanpaNol && nomor === tanpaNol) return 3;
    if (String(m.nama).toLowerCase().indexOf(q) !== -1) return 2;
    if (angka.length >= 4 && String(m.hp || '').replace(/\D/g, '').indexOf(angka) !== -1) return 1;
    return 0;
  };
  var cocok = bacaTabel_('Gym_Member').map(function (m) { return { m: m, n: nilai(m) }; }).filter(function (x) { return x.n > 0; })
    .sort(function (a, b) { return (b.n - a.n) || (b.m.sampai || '').localeCompare(a.m.sampai || ''); }).slice(0, 20).map(function (x) { return x.m; });
  var id = {}; cocok.forEach(function (m) { id[m.id] = true; });
  var riwayat = cocok.length ? barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v !== '' && id[v]; }) : [];
  return { member: cocok.map(function (m) {
    var o = publikMember_(m, hari);
    o.riwayat = riwayat.filter(function (k) { return k.memberId === m.id; }).reverse().map(function (k) { return publikKunjungan_(k, sesi, hari); });
    return o;
  }) };
}

function cariMember_(id) { return bacaTabel_('Gym_Member').filter(function (m) { return m.id === String(id); })[0] || null; }

function aksiGymSimpan_(d, sesi) {
  sesiGym_(sesi);
  var hari = hariIni_(), lama = d.id ? cariKunjungan_(d.id) : null;
  if (lama) { bolehUbahGym_(lama, sesi); pastikanTerakhir_(lama); }
  if (lama && lama.mitra && lama.status === 'lunas' && !Number(lama.bagianMitra)) throw tolak_('Tagihan tamu mitra ini sudah dibayar ' + lama.mitraNama + ', jadi tidak bisa diubah.');
  var alasan = lama ? alasanAdmin_(d, sesi, lama.oleh === sesi.u && lama.tanggal === hari) : '';
  var kategori = cekPilihan_(d.kategori, Object.keys(GYM_KATEGORI), 'Kategori tamu');
  var p = aturGym_('paket').filter(function (x) { return x.id === String(d.paket); })[0];
  if (!p) throw tolak_(lama && lama.paket === String(d.paket) ? 'Paket ' + lama.paketNama + ' sudah dihapus dari Pengaturan Gym, jadi catatan ini tidak bisa diubah. Hapus lalu catat ulang dengan paket yang ada.' : 'Pilih paket.');
  // Mitra: tamu mitra (pola 1, dibayar mitra per kunjungan) atau paket bersama (pola 2, bagian mitra)
  var mitra = null, paketMitra = null;
  if (d.mitra) {
    mitra = cariMitra_(d.mitra, !lama || lama.mitra !== String(d.mitra));
    if (d.paketMitra) {
      paketMitra = (mitra.paket || []).filter(function (b) { return b.id === String(d.paketMitra); })[0];
      if (!paketMitra || paketMitra.paket !== p.id) throw tolak_('Paket bersama tidak ditemukan. Muat ulang halaman.');
    } else {
      if (!satuHari_(p) || d.memberId) throw tolak_('Tamu mitra hanya untuk kunjungan harian. Untuk member, pilih paket bersama mitra.');
      if (!(Number(mitra.tarifTamu) > 0)) throw tolak_(mitra.nama + ' tidak punya kerja sama tamu harian.');
    }
  }
  var tamuMitra = !!mitra && !paketMitra;
  var status = tamuMitra ? 'mitra' : cekPilihan_(d.status || 'lunas', ['lunas', 'belum'], 'Status bayar');
  // Harga paket dipakai sebagai patokan; boleh diubah (diskon atau harga khusus) asal alasannya ditulis, seperti harga kamar homestay.
  // Tamu mitra: tarif sesuai perjanjian (tidak diubah di kasir). Paket bersama: harga paket bersama.
  var patokan = tamuMitra ? Number(mitra.tarifTamu) : paketMitra ? Number(paketMitra.harga) : Number(p.harga[kategori]) || 0;
  var harga = !tamuMitra && d.harga !== undefined && d.harga !== null && d.harga !== '' ? cekUang_(d.harga, 'Harga') : patokan;
  var alasanHarga = harga !== patokan ? cekTeks_(d.alasanHarga, 'Alasan harga khusus', 100, true) : '';
  var k = {
    id: lama ? lama.id : 'K' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: lama ? lama.tanggal : tanggalCatat_(d, 'gym'), kategori: kategori,
    paket: p.id, paketNama: paketMitra ? paketMitra.nama : p.nama, harga: String(harga), hargaNormal: String(patokan), alasanHarga: alasanHarga, status: status,
    mitra: mitra ? mitra.id : '', mitraNama: mitra ? mitra.nama : '', paketMitra: paketMitra ? paketMitra.id : '', bagianMitra: paketMitra ? String(paketMitra.bagian) : '',
    metode: status === 'lunas' ? cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar') : '',
    dibayar: '', bonus: '0', bonusAlasan: '', memberId: '', sebelum: '',
    catatan: cekTeks_(d.catatan, 'Catatan', 200), oleh: lama ? lama.oleh : sesi.u, olehNama: lama ? lama.olehNama : sesi.n,
    dibuat: lama ? lama.dibuat : sekarangIso_(), diubah: lama ? sekarangIso_() : ''
  };
  // Lunas: dibayar pada tanggal catatannya (catat susulan ikut tutup kasir tanggal itu)
  k.dibayar = status === 'lunas' ? (lama && lama.dibayar ? lama.dibayar : k.tanggal) : '';
  k.tutup = status === 'lunas' && k.metode === 'tunai' ? '' : '-'; // '' = uang tunai yang menunggu tutup kasir gym
  if (!Number(k.harga)) throw tolak_('Harga paket ini untuk ' + GYM_KATEGORI[kategori] + ' belum diatur.');
  var member = null, memberBaru = null;

  if (satuHari_(p) && !d.memberId) {
    k.nama = tamuMitra ? cekTeks_(d.nama, 'Nama tamu', 40, true) : cekTeks_(d.nama, 'Nama', 40) || 'Tamu'; // tamu mitra: nama wajib (untuk tagihan)
    k.mulai = k.sampai = k.tanggal;
  } else {
    if (lama && lama.memberId && String(d.memberId || '') !== lama.memberId) throw tolak_('Member tidak bisa diganti. Hapus lalu buat baru.');
    if (d.memberId) {
      member = cariMember_(d.memberId);
      if (!member) throw tolak_('Member tidak ditemukan.');
    } else {
      memberBaru = member = { id: 'M' + acakHex_().slice(0, 10), nama: cekTeks_(d.nama, 'Nama member', 40, true), kategori: kategori, hp: '', sampai: '', catatan: '', dibuat: sekarangIso_(), diubah: '', nomor: nomorMemberBaru_() };
    }
    if (d.hp !== undefined && String(d.hp).trim() !== '') {
      member.hp = cekTeks_(d.hp, 'Nomor HP', 20);
      if (!/^[0-9+ ()-]{6,20}$/.test(member.hp)) throw tolak_('Nomor HP tidak valid.');
    }
    member.kategori = kategori;
    k.nama = member.nama; k.memberId = member.id;
    k.sebelum = lama ? lama.sebelum : member.sampai;
    k.mulai = cekTanggal_(d.mulai, 'Tanggal mulai');
    if (!adminRole_(sesi) && (k.mulai < geserHari_(hari, -3) || k.mulai > geserHari_(hari, 60))) throw tolak_('Tanggal mulai paling lama 3 hari lalu dan paling jauh 60 hari lagi.');
    var bonus = cekUang_(d.bonus || 0, 'Bonus hari', true), maks = batas_(adminRole_(sesi) ? 'bonusAdmin' : 'bonusStaff');
    if (bonus > maks) throw tolak_(adminRole_(sesi) ? 'Bonus paling banyak ' + maks + ' hari.' : 'Staff bisa memberi bonus paling banyak ' + maks + ' hari. Lebih dari itu minta admin.');
    k.bonus = String(bonus);
    k.bonusAlasan = cekTeks_(d.bonusAlasan, 'Alasan bonus', 100, bonus > 0);
    k.sampai = geserHari_(akhirPaket_(k.mulai, p), bonus);
    member.sampai = !k.sebelum || k.sampai > k.sebelum ? k.sampai : k.sebelum;
    member.mulai = mulaiMember_(member, k);
    member.diubah = sekarangIso_();
  }

  if (memberBaru) tambahBaris_('Gym_Member', [memberBaru]); else if (member) ubahBaris_('Gym_Member', member);
  if (lama) { k._row = lama._row; ubahBaris_('Gym_Kunjungan', k); } else tambahBaris_('Gym_Kunjungan', [k]);
  if (paketMitra || (lama && Number(lama.bagianMitra))) sinkronBagianMitra_(k, sesi);
  catat_(sesi, lama ? 'GYM_UBAH' : 'GYM_CATAT', k.paketNama + ' ' + GYM_KATEGORI[kategori] + ' ' + k.nama + ' ' + rp_(Number(k.harga)) +
    (alasanHarga ? ' (harga normal ' + rp_(patokan) + ': ' + alasanHarga + ')' : '') +
    (status === 'belum' ? ' (belum bayar)' : '') + (tamuMitra ? ' (tamu ' + mitra.nama + ', ditagihkan ke mitra)' : paketMitra ? ' (paket bersama ' + mitra.nama + ', bagian mitra ' + rp_(Number(paketMitra.bagian)) + ')' : '') + (Number(k.bonus) ? ', bonus ' + k.bonus + ' hari: ' + k.bonusAlasan : '') + (k.memberId ? ', s.d. ' + k.sampai : '') + (lama && lama.oleh !== sesi.u ? ', dicatat ' + lama.olehNama : '') + alasan);
  return { id: k.id, sampai: k.sampai, kartu: member ? { nama: member.nama, nomor: member.nomor || '', kategoriNama: GYM_KATEGORI[member.kategori] || member.kategori,
    paket: k.paketNama, mulai: k.mulai, sampai: member.sampai, hp: member.hp || '' } : null };
}

function aksiGymHapus_(d, sesi) {
  sesiGym_(sesi);
  var k = cariKunjungan_(d.id);
  bolehUbahGym_(k, sesi); pastikanTerakhir_(k);
  if (k.mitra && k.status === 'lunas' && !Number(k.bagianMitra)) throw tolak_('Tagihan tamu mitra ini sudah dibayar ' + k.mitraNama + ', jadi tidak bisa dihapus.');
  var alasan = alasanAdmin_(d, sesi, k.oleh === sesi.u && k.tanggal === hariIni_());
  if (Number(k.bagianMitra)) sinkronBagianMitra_(k, sesi, true);
  if (k.memberId) {
    var m = cariMember_(k.memberId);
    if (m) {
      m.sampai = k.sebelum;
      // Paket yang dihapus adalah awal masa aktif: masa aktif sebelumnya (kalau masih ada) dianggap sudah mulai
      if (m.mulai === k.mulai) m.mulai = '';
      m.diubah = sekarangIso_(); ubahBaris_('Gym_Member', m);
    }
  }
  hapusBaris_('Gym_Kunjungan', [k]);
  catat_(sesi, 'GYM_HAPUS', k.paketNama + ' ' + k.nama + ' ' + rp_(Number(k.harga)) + ', dicatat ' + k.olehNama + ' ' + k.tanggal + alasan);
  return {};
}

function aksiGymLunas_(d, sesi) {
  sesiGym_(sesi);
  var k = cariKunjungan_(d.id);
  if (k.status === 'lunas') throw tolak_('Catatan ini sudah lunas.');
  if (k.status === 'mitra') throw tolak_('Tamu ini dibayar oleh ' + k.mitraNama + '. Catat pembayarannya di halaman Mitra Gym.');
  k.status = 'lunas'; k.metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'); k.dibayar = hariIni_(); k.diubah = sekarangIso_();
  k.tutup = k.metode === 'tunai' ? '' : '-'; // uang tunainya masuk tutup kasir gym hari ini
  ubahBaris_('Gym_Kunjungan', k);
  segarkanRekapGymArsip_([k]);
  catat_(sesi, 'GYM_LUNAS', k.paketNama + ' ' + k.nama + ' ' + rp_(Number(k.harga)) + ' (' + (k.metode === 'tf' ? 'transfer' : 'tunai') + '), dicatat ' + k.tanggal);
  return {};
}

// ---------- Member ----------

function aksiGymMember_(d, sesi) {
  sesiGym_(sesi);
  var hari = hariIni_(), semuaMember = bacaTabel_('Gym_Member'), daftar = memberAktual_(semuaMember, hari), id = {};
  daftar.forEach(function (m) { id[m.id] = true; });
  // Riwayat paket hanya dicari kalau ada member
  var semua = daftar.length ? barisCocok_('Gym_Kunjungan', 'memberId', function (v) { return v !== '' && id[v]; }) : [];
  return {
    hariIni: hari, memberLama: semuaMember.length - daftar.length, // habis lebih dari setahun: dicari lewat gymCariMember
    member: daftar.map(function (m) {
      var o = publikMember_(m, hari);
      o.riwayat = semua.filter(function (k) { return k.memberId === m.id; }).reverse().map(function (k) { return publikKunjungan_(k, sesi, hari); });
      return o;
    }).sort(function (a, b) { return (b.aktif - a.aktif) || (a.aktif ? a.sampai.localeCompare(b.sampai) : b.sampai.localeCompare(a.sampai)); })
  };
}

function aksiGymUbahMember_(d, sesi) {
  sesiGym_(sesi);
  var m = cariMember_(d.id);
  if (!m) throw tolak_('Member tidak ditemukan.');
  var nama = cekTeks_(d.nama, 'Nama member', 40, true), hp = cekTeks_(d.hp, 'Nomor HP', 20);
  if (hp && !/^[0-9+ ()-]{6,20}$/.test(hp)) throw tolak_('Nomor HP tidak valid.');
  var lama = m.nama;
  m.nama = nama; m.hp = hp; m.catatan = cekTeks_(d.catatan, 'Catatan', 200); m.diubah = sekarangIso_();
  ubahBaris_('Gym_Member', m);
  catat_(sesi, 'GYM_UBAH_MEMBER', lama + (lama !== nama ? ' > ' + nama : ''));
  return {};
}

// ---------- Kasir minuman ----------

function aksiGymJual_(d, sesi) {
  sesiGym_(sesi);
  if (!Array.isArray(d.isi) || !d.isi.length || d.isi.length > 30) throw tolak_('Keranjang kosong.');
  var metode = cekPilihan_(d.metode, ['tunai', 'tf'], 'Cara bayar'), daftar = aturGym_('barang'), nota = 'N' + Date.now().toString(36) + acakHex_().slice(0, 6);
  var kini = sekarangIso_(), hari = tanggalCatat_(d, 'gym'), baris = [], kurang = {}; // hari = tanggal catatan (bisa susulan)
  // Harga khusus per barang (diskon, harga teman, dll.): satu alasan untuk satu penjualan, wajib kalau ada harga yang diubah
  var alasanJual = cekTeks_(d.alasanHarga, 'Alasan harga khusus', 100), adaKhusus = false;
  d.isi.forEach(function (x) {
    var b = daftar.filter(function (y) { return y.id === String(x.id); })[0];
    if (!b) throw tolak_('Barang tidak ada.');
    var n = cekUang_(x.jumlah, 'Jumlah ' + b.nama);
    if (n > 200) throw tolak_('Jumlah ' + b.nama + ' terlalu banyak.');
    // Dijual per kemasan (misalnya box isi 12): harga kemasan, stok berkurang sebanyak isinya
    var k = x.kemasan ? b.kemasan : null;
    if (x.kemasan && !k) throw tolak_(b.nama + ' tidak dijual per kemasan.');
    var isi = k ? Number(k.isi) : 1, normal = k ? Number(k.harga) : Number(b.harga), harga = normal;
    if (x.harga !== undefined && x.harga !== null && x.harga !== '') harga = cekUang_(x.harga, 'Harga ' + b.nama);
    var khusus = harga !== normal; if (khusus) adaKhusus = true;
    var modal = k ? (Number(k.modal) > 0 ? Number(k.modal) : (Number(b.modal) || 0) * isi) : Number(b.modal) || 0;
    kurang[b.id] = (kurang[b.id] || 0) + n * isi;
    baris.push({ id: 'J' + Date.now().toString(36) + acakHex_().slice(0, 6), nota: nota, tanggal: hari, item: b.id, nama: b.nama + (k ? ' (' + k.nama + ' isi ' + isi + ')' : ''), jumlah: String(n),
      harga: String(harga), total: String(harga * n), metode: metode, oleh: sesi.u, olehNama: sesi.n, dibuat: kini, tutup: metode === 'tunai' ? '' : '-',
      modal: modal > 0 ? String(modal) : '', isi: k ? String(isi) : '', hargaNormal: String(normal), alasanHarga: khusus ? alasanJual : '' });
  });
  if (adaKhusus && !alasanJual) throw tolak_('Ada harga yang diubah. Tulis alasan harga khusus.');
  daftar.forEach(function (b) {
    if (!kurang[b.id] || b.pakaiStok === false) return;
    if (Number(b.stok) < kurang[b.id]) throw tolak_('Stok ' + b.nama + ' tinggal ' + b.stok + (b.satuan ? ' ' + b.satuan : '') + '. Minta admin memperbarui stok, atau lakukan opname.');
    b.stok = Number(b.stok) - kurang[b.id];
  });
  setAtur_('gym.barang', daftar);
  tambahBaris_('Gym_Penjualan', baris);
  var total = baris.reduce(function (a, b) { return a + Number(b.total); }, 0);
  catat_(sesi, 'GYM_JUAL', baris.map(function (b) { return b.jumlah + ' ' + b.nama + (b.alasanHarga ? ' @' + rp_(Number(b.harga)) + ' (normal ' + rp_(Number(b.hargaNormal)) + ')' : ''); }).join(', ').slice(0, 220) +
    ' = ' + rp_(total) + (metode === 'tf' ? ' (transfer)' : '') + (adaKhusus ? '. Harga khusus: ' + alasanJual : ''));
  return { nota: nota, total: total };
}

/**
 * Ubah penjualan minuman: kurangi jumlah (sampai 0 = barang itu batal dibeli) dan/atau ganti cara bayar.
 * Stok dikembalikan sebanyak yang dikurangi (per kemasan: dikali isinya). Harga dan modal tetap seperti saat dijual;
 * menambah barang dicatat sebagai penjualan baru. Aturan sama dengan hapus: belum ikut tutup kasir, staff hanya
 * penjualannya sendiri hari ini, admin menulis alasan untuk penjualan orang lain atau hari sebelumnya.
 */
function aksiGymUbahJual_(d, sesi) {
  sesiGym_(sesi);
  var rows = barisCocok_('Gym_Penjualan', 'nota', function (v) { return v === String(d.nota); });
  if (!rows.length) throw tolak_('Penjualan tidak ditemukan. Muat ulang halaman.');
  if (rows.some(function (j) { return j.tutup && j.tutup !== '-'; })) throw tolak_('Penjualan ini sudah ikut tutup kasir gym. Admin bisa membuka ulang tutup kasir terakhir.');
  var sendiri = rows[0].oleh === sesi.u && rows[0].tanggal === hariIni_();
  if (!adminRole_(sesi) && !sendiri) throw tolak_('Penjualan ini hanya bisa diubah admin.', 'AKSES');
  var metode = cekPilihan_(d.metode || rows[0].metode, ['tunai', 'tf'], 'Cara bayar');
  var baru = d.jumlah && typeof d.jumlah === 'object' ? d.jumlah : {}, daftar = aturGym_('barang');
  var tetap = [], batal = [], ket = [], kembali = {};
  rows.forEach(function (j) {
    var lama = Number(j.jumlah), n = baru[j.id] === undefined ? lama : cekUang_(baru[j.id], 'Jumlah ' + j.nama, true);
    if (n > lama) throw tolak_('Jumlah ' + j.nama + ' hanya bisa dikurangi. Kalau pembeli menambah, catat sebagai penjualan baru.');
    if (n < lama) { kembali[j.item] = (kembali[j.item] || 0) + (lama - n) * (Number(j.isi) || 1); ket.push(j.nama + ' ' + lama + ' > ' + n); }
    if (n === 0) { batal.push(j); return; }
    j.jumlah = String(n); j.total = String(Number(j.harga) * n);
    tetap.push(j);
  });
  var gantiBayar = metode !== rows[0].metode;
  if (!ket.length && !gantiBayar) throw tolak_('Tidak ada yang diubah.');
  var alasan = alasanAdmin_(d, sesi, sendiri);
  tetap.forEach(function (j) { j.metode = metode; j.tutup = metode === 'tunai' ? '' : '-'; }); // tunai menunggu tutup kasir gym
  daftar.forEach(function (b) { if (kembali[b.id] && b.pakaiStok !== false) b.stok = Number(b.stok) + kembali[b.id]; });
  if (Object.keys(kembali).length) setAtur_('gym.barang', daftar);
  if (tetap.length) ubahBanyak_('Gym_Penjualan', tetap);
  if (batal.length) hapusBaris_('Gym_Penjualan', batal);
  var total = tetap.reduce(function (a, j) { return a + Number(j.total); }, 0);
  catat_(sesi, 'GYM_UBAH_JUAL', (ket.join(', ') + (gantiBayar ? (ket.length ? '; ' : '') + 'cara bayar ' + (metode === 'tf' ? 'transfer' : 'tunai') : '')).slice(0, 200) +
    ', total jadi ' + rp_(total) + ', dicatat ' + rows[0].olehNama + ' ' + rows[0].tanggal + alasan);
  return { nota: d.nota, total: total, batal: !tetap.length };
}

function aksiGymHapusJual_(d, sesi) {
  sesiGym_(sesi);
  var rows = barisCocok_('Gym_Penjualan', 'nota', function (v) { return v === String(d.nota); });
  if (!rows.length) throw tolak_('Penjualan tidak ditemukan.');
  if (rows[0].tutup && rows[0].tutup !== '-') throw tolak_('Penjualan ini sudah ikut tutup kasir gym. Admin bisa membuka ulang tutup kasir terakhir.');
  if (!adminRole_(sesi) && (rows[0].oleh !== sesi.u || rows[0].tanggal !== hariIni_())) throw tolak_('Penjualan ini hanya bisa dihapus admin.', 'AKSES');
  var alasan = alasanAdmin_(d, sesi, rows[0].oleh === sesi.u && rows[0].tanggal === hariIni_());
  var daftar = aturGym_('barang');
  rows.forEach(function (j) {
    var b = daftar.filter(function (y) { return y.id === j.item; })[0];
    if (b && b.pakaiStok !== false) b.stok = Number(b.stok) + Number(j.jumlah) * (Number(j.isi) || 1);
  });
  setAtur_('gym.barang', daftar);
  hapusBaris_('Gym_Penjualan', rows);
  catat_(sesi, 'GYM_HAPUS_JUAL', rows.map(function (j) { return j.jumlah + ' ' + j.nama; }).join(', ').slice(0, 200) + ', dicatat ' + rows[0].olehNama + ' ' + rows[0].tanggal + alasan);
  return {};
}

function aksiGymStok_(d, sesi) {
  sesiGym_(sesi);
  var h = lihatStok_(OPNAME_GYM, GYM_BAWAAN.barang);
  return { barang: h.barang, opname: h.opname };
}

function aksiGymOpname_(d, sesi) { sesiGym_(sesi); return opnameStok_(OPNAME_GYM, GYM_BAWAAN.barang, d, sesi); }

// ---------- Rekap dan riwayat ----------

function rekapGym_(kunjungan, jual) {
  var a = { tamu: 0, paket: 0, pendapatanTunai: 0, pendapatanTf: 0, minumanTunai: 0, minumanTf: 0, belum: 0, belumJumlah: 0, bonusHari: 0 };
  Object.keys(GYM_KATEGORI).forEach(function (k) { a['tamu_' + k] = 0; });
  kunjungan.forEach(function (k) {
    if (k.memberId) a.paket++; else { a.tamu++; a['tamu_' + k.kategori] = (a['tamu_' + k.kategori] || 0) + 1; }
    a.bonusHari += Number(k.bonus) || 0;
    if (k.status === 'mitra') { a.tagihanMitra = (a.tagihanMitra || 0) + Number(k.harga); a.tagihanMitraJumlah = (a.tagihanMitraJumlah || 0) + 1; return; } // menunggu dibayar mitra
    if (k.status !== 'lunas') { a.belum += Number(k.harga); a.belumJumlah++; return; }
    if (k.metode === 'tf') a.pendapatanTf += Number(k.harga); else a.pendapatanTunai += Number(k.harga);
    if (Number(k.bagianMitra)) a.bagianMitra = (a.bagianMitra || 0) + Number(k.bagianMitra); // paket bersama: bagian mitra (utang kita)
    if (k.mitra && !Number(k.bagianMitra)) a.dariMitra = (a.dariMitra || 0) + Number(k.harga); // tamu mitra yang sudah dibayar mitra
  });
  // Modal minuman: yang tersimpan saat terjual; kalau waktu itu belum diisi, pakai modal sekarang
  var modalKini = {};
  if (jual.length) aturGym_('barang').forEach(function (b) { modalKini[b.id] = Number(b.modal) || 0; });
  a.minumanModal = 0; a.minumanTanpaModal = 0;
  jual.forEach(function (j) {
    if (j.metode === 'tf') a.minumanTf += Number(j.total); else a.minumanTunai += Number(j.total);
    var m = j.modal !== '' && j.modal !== undefined ? Number(j.modal) : (modalKini[j.item] || 0) * (Number(j.isi) || 1);
    if (!m) a.minumanTanpaModal += Number(j.jumlah);
    a.minumanModal += m * Number(j.jumlah);
  });
  a.minumanLaba = a.minumanTunai + a.minumanTf - a.minumanModal;
  a.total = a.pendapatanTunai + a.pendapatanTf + a.minumanTunai + a.minumanTf;
  return a;
}

REKAP_ULANG.gym = function (bulan, ss) {
  // Arsip + baris bulan itu yang masih di database utama (belum bayar, atau tunai yang belum ikut tutup kasir).
  // Saat diarsip, baris yang baru diarsip masih ada di keduanya, jadi disaring per id.
  var gabung = function (t) {
    var ada = {};
    return bacaTabel_(t, ss).concat(bacaTabel_(t)).filter(function (r) { if (r.tanggal.slice(0, 7) !== bulan || ada[r.id]) return false; ada[r.id] = true; return true; });
  };
  return rekapGym_(gabung('Gym_Kunjungan'), gabung('Gym_Penjualan'));
};
SETELAH_ARSIP.push(function (bulan, ss) { simpanRekap_(bulan, 'gym', REKAP_ULANG.gym(bulan, ss)); });

/**
 * Pelunasan belakangan (tamu belum bayar, atau tamu mitra yang dibayar mitra) untuk kunjungan di bulan yang sudah diarsip:
 * rekap gym bulan itu dihitung ulang saat itu juga (arsip + database utama), supaya grafik dan rekap tahunan langsung benar,
 * tidak menunggu arsip bulan berikutnya.
 */
function segarkanRekapGymArsip_(kunjungan) {
  var bulan = {};
  kunjungan.forEach(function (k) { bulan[String(k.tanggal).slice(0, 7)] = true; });
  var idx = bacaTabel_('Arsip_Index');
  Object.keys(bulan).forEach(function (b) {
    var x = idx.filter(function (r) { return r.bulan === b; })[0];
    if (x) simpanRekap_(b, 'gym', REKAP_ULANG.gym(b, bukaSS_(x.fileId)));
  });
}

/** Kunjungan dan penjualan satu bulan: arsip bulan itu (kalau ada) + database utama. */
function dataGymBulan_(bulan) {
  var idx = bacaTabel_('Arsip_Index').filter(function (r) { return r.bulan === bulan; })[0], ss = idx ? bukaSS_(idx.fileId) : null;
  var ambil = function (t) {
    var dariArsip = ss && ss.getSheetByName(t) ? bacaTabel_(t, ss) : [];
    return dariArsip.concat(bacaTabel_(t)).filter(function (r) { return r.tanggal.slice(0, 7) === bulan; });
  };
  return { k: ambil('Gym_Kunjungan'), j: ambil('Gym_Penjualan'), arsip: !!idx };
}

function aksiGymRiwayat_(d, sesi) {
  var bulan = String(d.bulan || bulanIni_());
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw tolak_('Bulan tidak valid.');
  var data = dataGymBulan_(bulan), k = data.k, j = data.j, idx = data.arsip, hari = {}, kini = hariIni_();
  var hariKe = function (t) { return hari[t] = hari[t] || { tanggal: t, tamu: 0, paket: 0, total: 0, belum: 0, kunjungan: [], penjualan: [] }; };
  k.forEach(function (x) {
    var h = hariKe(x.tanggal);
    if (x.memberId) h.paket++; else h.tamu++;
    if (x.status === 'lunas') h.total += Number(x.harga); else if (x.status === 'mitra') h.mitra = (h.mitra || 0) + Number(x.harga); else h.belum += Number(x.harga);
    h.kunjungan.push(publikKunjungan_(x, sesi, kini));
  });
  j.forEach(function (x) {
    var h = hariKe(x.tanggal);
    h.total += Number(x.total);
    h.penjualan.push({ nama: x.nama, jumlah: Number(x.jumlah), total: Number(x.total), metode: x.metode, olehNama: x.olehNama, dibuat: x.dibuat });
  });
  return { bulan: bulan, arsip: !!idx, kategori: GYM_KATEGORI, rekap: rekapGym_(k, j),
    hari: Object.keys(hari).sort().reverse().map(function (t) { return hari[t]; }) };
}

// ---------- Pengaturan (admin) ----------

function aksiGymAtur_() { return { paket: aturGym_('paket'), barang: aturGym_('barang'), kategori: GYM_KATEGORI, jamTutup: jamTutup_('gym'), terakhir: terakhirGym_(), mitra: mitraGym_() }; }

/** Stok minuman gym bertambah/berkurang dari luar kasir minuman (minuman dari toko, atau dibeli dengan kas gym). */
function ubahStokGym_(perubahan) {
  var ids = Object.keys(perubahan).filter(function (id) { return perubahan[id]; });
  if (!ids.length) return;
  var daftar = aturGym_('barang');
  ids.forEach(function (id) {
    var b = daftar.filter(function (x) { return x.id === id; })[0];
    if (!b) throw tolak_('Minuman gym tidak ada.');
    if (b.pakaiStok === false) return;
    var stok = Number(b.stok) + perubahan[id];
    if (stok < 0) throw tolak_('Stok ' + b.nama + ' di gym tinggal ' + b.stok + ', jadi catatan ini tidak bisa dikurangi atau dihapus. Lakukan opname stok gym dulu.');
    b.stok = stok;
  });
  setAtur_('gym.barang', daftar);
}
function minumanGym_(id) {
  var b = aturGym_('barang').filter(function (x) { return x.id === String(id) && x.pakaiStok !== false; })[0];
  if (!b) throw tolak_('Pilih minuman gym.');
  return b;
}
function daftarMinumanGym_() {
  return aturGym_('barang').filter(function (b) { return b.pakaiStok !== false; }).map(function (b) { return { id: b.id, nama: b.nama, modal: Number(b.modal) || 0, stok: Number(b.stok), satuan: b.satuan || '' }; });
}

function aksiGymSimpanAtur_(d, sesi) {
  var ubah = [];
  if (d.jamTutup !== undefined) simpanJamTutup_('gym', d.jamTutup, ubah);
  // Modal kembalian di laci gym saat mulai memakai aplikasi (sama seperti uang kasir awal toko): hanya sebelum tutup kasir gym pertama
  if (d.uangAwal !== undefined && d.uangAwal !== '' && d.uangAwal !== null) {
    var akhir = terakhirGym_();
    if (akhir.id) throw tolak_('Uang laci awal hanya bisa diisi sebelum tutup kasir gym pertama.');
    akhir.sisa = cekUang_(d.uangAwal, 'Uang laci awal', true);
    setAtur_('gym.terakhir', akhir);
    ubah.push('uang laci gym awal ' + rp_(akhir.sisa));
  }
  if (d.paket) {
    if (!Array.isArray(d.paket) || !d.paket.length || d.paket.length > 20) throw tolak_('Daftar paket tidak valid.');
    var lama = aturGym_('paket');
    var baru = d.paket.map(function (x) {
      var nama = cekTeks_(x.nama, 'Nama paket', 40, true), jenis = cekPilihan_(x.jenis, ['hari', 'bulan'], 'Satuan lama ' + nama);
      var n = cekUang_(x.n, 'Lama ' + nama);
      if (n > (jenis === 'hari' ? 366 : 12)) throw tolak_('Lama ' + nama + ' terlalu panjang.');
      var harga = {};
      Object.keys(GYM_KATEGORI).forEach(function (kt) { harga[kt] = cekUang_(x.harga && x.harga[kt], 'Harga ' + nama + ' ' + GYM_KATEGORI[kt]); });
      var ada = lama.filter(function (y) { return y.id === x.id; })[0];
      if (!ada) ubah.push('paket baru ' + nama);
      else if (JSON.stringify([ada.nama, ada.jenis, ada.n, ada.harga]) !== JSON.stringify([nama, jenis, n, harga])) ubah.push('paket ' + nama);
      return { id: ada ? ada.id : 'p' + acakHex_().slice(0, 8), nama: nama, jenis: jenis, n: n, harga: harga };
    });
    if (!baru.some(satuHari_)) throw tolak_('Harus ada satu paket 1 hari untuk tamu harian.');
    if (!baru.some(function (x) { return !satuHari_(x); })) throw tolak_('Harus ada minimal satu paket member.');
    // Paket yang dihapus: tidak boleh masih dipakai paket bersama mitra
    lama.forEach(function (x) {
      if (baru.some(function (y) { return y.id === x.id; })) return;
      ubah.push('hapus paket ' + x.nama);
      var m = mitraGym_().filter(function (mt) { return (mt.paket || []).some(function (b) { return b.paket === x.id; }); });
      if (m.length) throw tolak_(x.nama + ' dipakai paket bersama ' + m.map(function (mt) { return mt.nama; }).join(', ') + '. Ganti dulu di tab Mitra.');
    });
    setAtur_('gym.paket', baru);
  }
  if (d.barang) setAtur_('gym.barang', aturBarang_(aturGym_('barang'), d.barang, 'barang', ubah));
  if (d.mitra) setAtur_('gym.mitra', cekDaftarMitra_(d.mitra, ubah));
  catat_(sesi, 'GYM_PENGATURAN', ubah.join(', ').slice(0, 300) || 'tanpa perubahan');
  return {};
}
