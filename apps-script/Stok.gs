/**
 * Opname stok, dipakai toko (galon/gas) dan gym (minuman).
 * cfg: { kunci: kunci Pengaturan berisi daftar barang, tabel: sheet riwayat opname, log: nama kejadian di log }
 * Barang dengan pakaiStok === false (misalnya takaran protein) tidak dihitung.
 */

function lihatStok_(cfg, bawaan) {
  return {
    barang: ambilAtur_(cfg.kunci, bawaan),
    opname: bacaTabel_(cfg.tabel).slice(-60).reverse().map(function (o) {
      return { tanggal: o.tanggal, nama: o.nama, sistem: Number(o.sistem), fisik: Number(o.fisik), selisih: Number(o.selisih), catatan: o.catatan, olehNama: o.olehNama, dibuat: o.dibuat };
    })
  };
}

/** Stok di aplikasi disamakan dengan hasil hitung, dan selisihnya tercatat. */
function opnameStok_(cfg, bawaan, d, sesi) {
  if (!Array.isArray(d.hitung) || !d.hitung.length || d.hitung.length > 40) throw tolak_('Isi hasil hitung minimal satu jenis.');
  var daftar = ambilAtur_(cfg.kunci, bawaan), baris = [], beda = false, kini = sekarangIso_();
  d.hitung.forEach(function (x) {
    var g = daftar.filter(function (y) { return y.id === String(x.id) && y.pakaiStok !== false; })[0];
    if (!g) throw tolak_('Barang tidak ada.');
    if (Number(x.sistem) !== Number(g.stok)) throw tolak_('Stok ' + g.nama + ' berubah sejak layar dibuka (ada penjualan baru). Muat ulang lalu hitung lagi.', 'BERUBAH');
    var fisik = cekUang_(x.fisik, 'Hasil hitung ' + g.nama, true);
    if (fisik > 99999) throw tolak_('Hasil hitung ' + g.nama + ' terlalu besar.');
    if (fisik !== Number(g.stok)) beda = true;
    baris.push({ id: 'O' + Date.now().toString(36) + acakHex_().slice(0, 6), tanggal: hariIni_(), item: g.id, nama: g.nama, sistem: String(g.stok),
      fisik: String(fisik), selisih: String(fisik - Number(g.stok)), catatan: '', oleh: sesi.u, olehNama: sesi.n, dibuat: kini });
    g.stok = fisik;
  });
  var catatan = cekTeks_(d.catatan, 'Penjelasan selisih', 200, beda);
  baris.forEach(function (b) { b.catatan = catatan; });
  setAtur_(cfg.kunci, daftar);
  tambahBaris_(cfg.tabel, baris);
  catat_(sesi, cfg.log, baris.map(function (b) { return b.nama + ' ' + b.sistem + '>' + b.fisik; }).join(', ').slice(0, 280));
  return { beda: baris.filter(function (b) { return b.selisih !== '0'; }).length };
}

/** Daftar barang dari formulir pengaturan admin: nama, harga, tambah stok. Mengembalikan daftar baru dan catatan perubahan. */
function aturBarang_(lama, kiriman, label, ubah) {
  if (!Array.isArray(kiriman) || !kiriman.length || kiriman.length > 40) throw tolak_('Daftar ' + label + ' tidak valid.');
  return kiriman.map(function (g) {
    var nama = cekTeks_(g.nama, 'Nama ' + label, 40, true), harga = cekUang_(g.harga, 'Harga ' + nama);
    var ada = lama.filter(function (x) { return x.id === g.id; })[0];
    var stok = ada ? Number(ada.stok) : 0, tambah = cekUang_(g.tambah || 0, 'Tambah stok ' + nama, true);
    if (g.stokBaru !== undefined && g.stokBaru !== '' && g.stokBaru !== null) {
      var sb = cekUang_(g.stokBaru, 'Stok ' + nama, true);
      if (sb !== stok) ubah.push('stok ' + nama + ' ' + stok + ' > ' + sb);
      stok = sb;
    }
    if (tambah) { ubah.push('stok ' + nama + ' +' + tambah); stok += tambah; }
    if (ada && Number(ada.harga) !== harga) ubah.push('harga ' + nama + ' ' + rp_(Number(ada.harga)) + ' > ' + rp_(harga));
    if (!ada) ubah.push(label + ' baru ' + nama);
    var o = { id: ada ? ada.id : 'b' + acakHex_().slice(0, 8), nama: nama, harga: harga, stok: stok };
    // Harga modal (minuman gym): harga scan di iPos toko, supaya laba toko tidak terhitung dua kali
    if (g.modal !== undefined) {
      o.modal = cekUang_(g.modal || 0, 'Harga modal ' + nama, true);
      if (ada && Number(ada.modal || 0) !== o.modal) ubah.push('modal ' + nama + ' ' + rp_(Number(ada.modal || 0)) + ' > ' + rp_(o.modal));
    } else if (ada && ada.modal !== undefined) o.modal = Number(ada.modal);
    if (g.pakaiStok === false || (ada && ada.pakaiStok === false && g.pakaiStok === undefined)) o.pakaiStok = false;
    return o;
  });
}
