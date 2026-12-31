'use strict';
/* UJI AKHIR UMUR PANJANG: persis rencana pemakaian.
   1. Uji coba November-Desember 2026 dengan semua fitur (termasuk mitra gym, bon iPos, opname bon, arsip pertama 5 Desember).
   2. 31 Desember 2026 malam: rebootAplikasi dari editor (dua kali Run). Hanya akun yang tersisa; semua masuk dengan password lama dan kode 2FA lama.
   3. Pemakaian sungguhan 1 Januari 2027 - 10 Februari 2030 (3 tahun 1 bulan), setiap hari di semua usaha dan semua lokasi:
      toko (transfer, keluar, bon total iPos, pelunasan iPos, bon atas nama sales, pelunasan yang lupa dicatat -> lebih kas),
      opname bon tiap bulan, gym (tamu harian, harga khusus, tamu mitra hostel dibayar hostel tiap tanggal 10 untuk bulan lalu,
      paket bersama sasana, bayar bagian mitra, member baru dan langganan, paket mingguan dihapus Juni 2027), homestay dua lokasi
      (staff per lokasi, uang tunai lokasi gym masuk laci gym), pengeluaran kas, biaya bulanan, pengingat closing, tutup kasir toko dan gym,
      arsip tanggal 5, backup mingguan, hapus otomatis member tidak aktif 1.000 hari.
   4. Lalu diperiksa: laporan setiap bulan sama dengan yang dimasukkan (termasuk tamu mitra yang dibayar setelah bulannya diarsip),
      hitung ulang rekap tanpa selisih, saldo bon iPos = model, mitra tanpa sisa, nomor kartu member tidak pernah dipakai ulang,
      log utuh, Cek Keamanan aman, database utama kecil, backup tidak menumpuk, admin satu lokasi homestay hanya melihat lokasinya. */
const assert = require('assert');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2026-11-20T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); console.log(gas.logs.slice(-3).join('\n')); throw e; } };
const ok = (r, ket) => { assert.ok(r.ok, (ket ? ket + ': ' : '') + JSON.stringify(r).slice(0, 400)); return r.data; };
const tolak = (r, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const setJam = (tgl, jam) => gas.setSekarang(new Date(Date.parse(tgl + 'T' + jam + ':00+08:00')).toISOString());
const geser = (t, h) => ctx.geserHari_(t, h);

ctx.setup();
const bos = m.aktivasiLog(), SB = 'Melati7Gunung!', KB = kunci(SB, bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB, kuat: true }));
let sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
const RS = ok(api('mulai2fa', {}, sa)).rahasia; ok(api('aktifkan2fa', { kode: totp(RS) }, sa));
const masukSa = () => { sa = ok(api('masuk', { username: bos.user, kunci: KB, kode: totp(RS) })).token; ok(api('konfirmasi', { kunci: KB }, sa)); };
const AKUN = {
  admin: { role: 'admin' }, adminGymHs: { role: 'admin', unit: ['gym', 'homestay'], lokasi: 'gym' },
  toko: { role: 'stafftoko', lokasi: 'toko' }, gym: { role: 'staffgym', lokasi: 'gym' },
  hsToko: { role: 'staffhomestay', lokasi: 'toko' }, hsGym: { role: 'staffhomestay', lokasi: 'gym' }
};
const K = {}, T = {};
Object.keys(AKUN).forEach((k) => {
  const u = 'u.' + k.toLowerCase(), r = ok(api('buatAkun', Object.assign({ username: u, nama: 'U ' + k }, AKUN[k]), sa));
  K[k] = kunci('abc' + k.length + 'x', u); // password staff/admin pendek (minimal 6) sejak v2.29.1
  ok(api('aktivasi', { username: u, kode: r.kode, kunci: K[k], kuat: false }));
});
const masuk = () => Object.keys(AKUN).forEach((k) => { T[k] = ok(api('masuk', { username: 'u.' + k.toLowerCase(), kunci: K[k] })).token; });
masuk();
const aturUsaha = () => {
  ok(api('sistemSimpan', { emailTeknis: 'teknis@contoh.test' }, sa));
  ok(api('hsSimpanAtur', { kamar: [{ nama: 'T1', harga: 300000, lokasi: 'toko' }, { nama: 'G1', harga: 250000, lokasi: 'gym' }], motor: [] }, sa));
  ok(api('gymSimpanAtur', { mitra: [{ nama: 'Hostel Uji', kontak: '0812 1111 2222', tarifTamu: 40000 },
    { nama: 'Sasana Uji', paket: [{ nama: 'Gym + Tinju 1 bulan', paket: '1m', harga: 500000, bagian: 200000 }] }] }, sa));
  const at = ok(api('hsAtur', {}, sa)), km = {}; at.kamar.forEach((k) => { km[k.nama] = k.id; });
  const mt = ok(api('gymAtur', {}, sa)).mitra; return { km, hostel: mt[0].id, sasana: mt[1].id, bundel: mt[1].paket[0].id };
};
let U = aturUsaha();
// Pemicu otomatis seperti di Google (jam-an, harian, mingguan, bulanan), juga selama uji coba
const pemicu = (d) => {
  if (new Date(d + 'T00:00:00Z').getUTCDay() === 0) { setJam(d, '03:00'); ctx.backupMingguan(); }
  setJam(d, '06:55'); ctx.pengingatClosing(); ctx.pengingatCheckout(); // closing tiap 15 menit, check-out tiap jam (yang menjalankan cek kesehatan)
  setJam(d, '07:00'); ctx.pengingatTutupKasir(); // setiap hari jam 07.00
  if (d.slice(8) === '01') { setJam(d, '08:00'); ctx.laporanBulanan(); } // tanggal 1 jam 08.00
  setJam(d, '13:00'); ctx.pengingatClosing(); ctx.pengingatCheckout();
};

// ---------- 1. Uji coba ----------
cek('uji coba Nov-Des 2026 dengan semua fitur, termasuk arsip pertama 5 Desember', () => {
  for (let d = '2026-11-20'; d <= '2026-12-31'; d = geser(d, 1)) {
    if (d.slice(8) === '05') { setJam(d, '02:00'); ctx.arsipOtomatis(); }
    pemicu(d);
    setJam(d, '10:00'); masuk();
    ok(api('tokoSimpan', { jenis: 'bon', ipos: true, nominal: 25000 }, T.toko));
    ok(api('tokoSimpan', { jenis: 'bon', nama: 'Pak Latihan', nominal: 10000 }, T.toko));
    ok(api('gymSimpan', { mitra: U.hostel, paket: '1x', kategori: 'foreigner', nama: 'Tamu Hostel Latihan' }, T.gym));
    ok(api('gymSimpan', { nama: 'Member Latihan ' + d, kategori: 'local', paket: '1m', mulai: d, metode: 'tunai' }, T.gym));
    ok(api('hsSimpan', { kamar: U.km.G1, tamu: 'Tamu Latihan ' + d, checkin: d, checkout: geser(d, 1), langsungMasuk: true }, T.hsGym));
  }
  ok(api('tokoOpnameBon', { ipos: 999000, sistem: ctx.bonIpos_().saldo }, T.toko));
  assert.ok(tabel('Arsip_Index').length >= 1 && tabel('Gym_Member').length > 30 && ctx.bonIpos_().saldo === 999000);
});

// ---------- 2. Reboot ----------
cek('31 Des 21.00: rebootAplikasi (Run 1 = pemeriksaan, Run 2 = reboot); akun dan 2FA tetap, data dan pengaturan kosong', () => {
  setJam('2026-12-31', '21:00');
  const users = JSON.stringify(tabel('Users').map((u) => [u.username, u.role, u.unit, u.lokasi, u.hash, u.totp, u.totpAktif]));
  assert.match(ctx.rebootAplikasi(), /REBOOT BELUM DIJALANKAN/);
  setJam('2026-12-31', '21:03'); assert.match(ctx.rebootAplikasi(), /^REBOOT SELESAI/);
  assert.strictEqual(JSON.stringify(tabel('Users').map((u) => [u.username, u.role, u.unit, u.lokasi, u.hash, u.totp, u.totpAktif])), users);
  ctx.TABEL_LATIHAN.concat(['Foto', 'Arsip_Index']).forEach((t) => assert.strictEqual(tabel(t).length, 0, t));
  assert.strictEqual(ctx.bonIpos_().saldo, 0); assert.strictEqual(ctx.aturGym_('mitra').length, 0);
  masuk(); masukSa(); // password lama dan kode Google Authenticator lama
  assert.strictEqual(ctx.periksaLog_(), '');
});

// ---------- 3. Pemakaian sungguhan ----------
cek('pengaturan awal 1 Januari 2027: kamar, mitra, uang awal, opname bon saldo awal dari iPos', () => {
  setJam('2027-01-01', '07:30'); masuk(); masukSa();
  U = aturUsaha();
  ok(api('tokoSimpanAtur', { uangAwal: 300000 }, T.admin));
  ok(api('gymSimpanAtur', { uangAwal: 200000 }, T.admin));
  const r = ok(api('tokoOpnameBon', { ipos: 1500000, sistem: 0 }, T.toko)); assert.ok(r.pertama);
});

const harap = {}, tambah = (b, k, v) => { harap[b] = harap[b] || { toko: 0, gym: 0, homestay: 0, biaya: 0, bagian: 0, dariMitra: 0 }; harap[b][k] += v; };
let bonIpos = { app: 1500000, ipos: 1500000 }, lupa = 0, lebihKas = 0, hari = 0, panggilan = 0, selisihOpname = [];
const mitraBelum = []; // tamu mitra yang belum dibayar hostel: { tanggal }
let tamuToko = null, tamuGym = null, langganan = null;
const nomorPernah = new Set(), semuaSurat = [];
const AWAL = '2027-01-01', AKHIR = '2030-02-10', mulaiMs = Date.now();

cek('3 tahun 1 bulan pemakaian harian semua usaha berjalan tanpa galat', () => {
  for (let d = AWAL; d <= AKHIR; d = geser(d, 1), hari++) {
    const b = d.slice(0, 7), i = hari, tgl = Number(d.slice(8));
    if (tgl === 5) { setJam(d, '02:00'); ctx.arsipOtomatis(); }
    pemicu(d); setJam(d, '09:00'); masuk(); panggilan += 6;
    if (tgl === 1) { ok(api('biayaSimpan', { tanggal: d, unit: 'umum', kategori: 'Listrik', jumlah: 500000 + i, metode: 'tf' }, T.admin)); tambah(b, 'biaya', 500000 + i); }
    if (d === '2027-06-01') { // paket mingguan tidak dijual lagi
      ok(api('gymSimpanAtur', { paket: ok(api('gymAtur', {}, T.admin)).paket.filter((p) => !(p.jenis === 'hari' && p.n > 1)) }, T.admin));
    }

    // ----- Toko -----
    ok(api('tokoSimpan', { jenis: 'transfer', nominal: 100000 + (i % 7) * 10000, bank: 'BRI', admin: 5000 }, T.toko));
    if (i % 4 === 0) ok(api('tokoSimpan', { jenis: 'keluar', nama: 'es batu', nominal: 15000 }, T.toko));
    if (i % 2 === 0) { const v = 20000 + (i % 5) * 5000; ok(api('tokoSimpan', { jenis: 'bon', ipos: true, nominal: v }, T.toko)); bonIpos.app += v; bonIpos.ipos += v; }
    let lebihHariIni = 0;
    if (i % 3 === 0 && bonIpos.ipos >= 30000) {
      bonIpos.ipos -= 30000;
      if (i % 57 === 0) { lupa++; lebihHariIni = 30000; } // pelunasan tunai lupa dicatat: uangnya ada di laci (lebih kas), saldo app tidak turun
      else { ok(api('tokoSimpan', { jenis: 'bayarbon', ipos: true, nominal: 30000, metode: 'tunai' }, T.toko)); bonIpos.app -= 30000; }
    }
    if (i % 5 === 1 && bonIpos.ipos >= 50000) { ok(api('tokoSimpan', { jenis: 'bayarbon', ipos: true, nominal: 50000, metode: 'tf' }, T.toko)); bonIpos.app -= 50000; bonIpos.ipos -= 50000; }
    if (i % 7 === 0) ok(api('tokoSimpan', { jenis: 'bon', nama: 'Sales Rokok', nominal: 100000 }, T.toko));
    if (i % 7 === 1 && i > 0) ok(api('tokoSimpan', { jenis: 'bayarbon', nama: 'Sales Rokok', nominal: 100000, metode: 'tunai' }, T.toko));
    if (tgl === 28) { // opname bon bulanan dari laporan piutang iPos
      const s = ok(api('tokoBon', {}, T.toko)).bonIpos.saldo; assert.strictEqual(s, bonIpos.app, d + ' saldo bon di aplikasi');
      const r = ok(api('tokoOpnameBon', { ipos: bonIpos.ipos, sistem: s, catatan: bonIpos.ipos !== s ? 'pelunasan lupa dicatat' : '' }, T.toko));
      if (r.selisih) selisihOpname.push(r.selisih); bonIpos.app = bonIpos.ipos;
    }

    // ----- Gym -----
    const khusus = i % 13 === 0, hg = khusus ? 10000 : 15000;
    ok(api('gymSimpan', Object.assign({ kategori: 'local', paket: '1x', metode: 'tunai' }, khusus ? { harga: hg, alasanHarga: 'pelajar' } : {}), T.gym)); tambah(b, 'gym', hg);
    if (i % 2 === 0) { ok(api('gymSimpan', { mitra: U.hostel, paket: '1x', kategori: 'foreigner', nama: 'Tamu Hostel ' + i, catatan: 'kamar ' + (i % 20) }, T.gym)); mitraBelum.push(d); }
    if (i % 15 === 0) { ok(api('gymSimpan', { mitra: U.sasana, paketMitra: U.bundel, paket: '1m', kategori: 'local', nama: 'Petinju ' + i, mulai: d, metode: 'tf' }, T.gym)); tambah(b, 'gym', 500000); tambah(b, 'bagian', 200000); }
    if (i % 10 === 0) { const r = ok(api('gymSimpan', { nama: 'Member ' + i, kategori: 'local', paket: '1m', mulai: d, metode: 'tf' }, T.gym)); tambah(b, 'gym', 200000); nomorPernah.add(r.kartu.nomor); }
    if (i % 20 === 5 && d < '2027-06-01') { ok(api('gymSimpan', { nama: 'Mingguan ' + i, kategori: 'local', paket: '1w', mulai: d, metode: 'tunai' }, T.gym)); tambah(b, 'gym', 100000); }
    if (i % 30 === 0) { // langganan diperpanjang tiap bulan: nomor kartu tetap
      const r = ok(api('gymSimpan', Object.assign({ kategori: 'local', paket: '1m', mulai: d, metode: 'tunai' }, langganan ? { memberId: langganan.id } : { nama: 'Langganan Setia' }), T.gym));
      tambah(b, 'gym', 200000);
      if (!langganan) langganan = { id: tabel('Gym_Member').find((x) => x.nama === 'Langganan Setia').id, nomor: r.kartu.nomor }; else assert.strictEqual(r.kartu.nomor, langganan.nomor);
    }
    if (i % 7 === 3) ok(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Perlengkapan', jumlah: 20000 }, T.gym));
    if (tgl === 10) { // hostel membayar tagihan sampai akhir bulan lalu; kita membayar bagian sasana
      const sampai = geser(d, -tgl), bayar = mitraBelum.filter((t) => t <= sampai);
      if (bayar.length) {
        ok(api('gymMitraTerima', { mitra: U.hostel, sampai, jumlah: bayar.length * 40000, metode: i % 2 ? 'tunai' : 'tf' }, T.admin), d + ' mitra terima');
        bayar.forEach((t) => { tambah(t.slice(0, 7), 'gym', 40000); tambah(t.slice(0, 7), 'dariMitra', 40000); });
        mitraBelum.splice(0, bayar.length);
      }
      const s = ok(api('gymMitra', {}, T.admin)).mitra.find((x) => x.id === U.sasana);
      if (s.utang > 0) ok(api('gymMitraBayar', { mitra: U.sasana, jumlah: s.utang, metode: 'tf' }, T.admin));
    }

    // ----- Homestay dua lokasi -----
    if (tamuToko) { ok(api('hsCheckout', { id: tamuToko }, T.hsToko)); tamuToko = null; }
    if (tamuGym) { ok(api('hsCheckout', { id: tamuGym }, T.hsGym)); tamuGym = null; }
    if (i % 3 === 0) { tamuToko = ok(api('hsSimpan', { kamar: U.km.T1, tamu: 'Tamu ' + i, checkin: d, checkout: geser(d, 1), langsungMasuk: true, bayar: { jumlah: 300000, metode: 'tf' } }, T.hsToko)).id; tambah(b, 'homestay', 300000); }
    if (i % 4 === 1) { tamuGym = ok(api('hsSimpan', { kamar: U.km.G1, tamu: 'Tamu Gym ' + i, checkin: d, checkout: geser(d, 1), langsungMasuk: true, bayar: { jumlah: 250000, metode: 'tunai' } }, T.hsGym)).id; tambah(b, 'homestay', 250000); }

    // ----- Tutup kasir -----
    setJam(d, '20:35'); ctx.pengingatClosing(); masuk();
    const h = ok(api('tokoHariIni', {}, T.admin)), P = 500000 + (i % 5) * 100000, s = h.uangKemarin + P + h.ringkasan.kas;
    const fisik = s + lebihHariIni;
    const rt = ok(api('tokoTutup', { tanggal: d, penjualan: P, laba: P / 10, fisik, setor: fisik, seharusnya: s, catatan: lebihHariIni ? 'Lebih: pelunasan bon tidak dicatat' : '' }, T.admin), d + ' tutup toko');
    assert.strictEqual(rt.selisih, lebihHariIni, d + ' selisih toko'); lebihKas += rt.selisih; tambah(b, 'toko', P);
    setJam(d, '21:35');
    const kx = ok(api('gymKasir', {}, T.admin)), sg = kx.uangKemarin + kx.masuk - kx.keluar;
    const rg = ok(api('gymTutup', { tanggal: d, fisik: sg, setor: Math.max(0, sg - 200000), seharusnya: sg }, T.admin), d + ' tutup gym');
    assert.strictEqual(rg.selisih, 0, d + ' selisih gym');
    setJam(d, '22:30'); ctx.pengingatClosing(); ctx.pengingatCheckout();
    semuaSurat.push.apply(semuaSurat, gas.surat.splice(0).map((x) => Object.assign({ tanggal: d }, x))); // kuota email Google diisi ulang tiap hari
    panggilan += 26;
  }
  console.log('     ' + hari + ' hari, ±' + panggilan + ' permintaan, ' + Math.round((Date.now() - mulaiMs) / 1000) + ' detik; ' +
    lupa + ' pelunasan bon lupa dicatat, opname bon menemukan selisih ' + selisihOpname.length + ' kali');
});

const BULAN = []; for (let b = '2027-01'; b <= '2030-02'; b = ctx.geserBulan_(b, 1)) BULAN.push(b);

cek('arsip setiap bulan tepat waktu (37 bulan); database utama tetap kecil; backup tidak menumpuk', () => {
  setJam(AKHIR, '22:00'); masuk(); masukSa();
  // Desember 2026: hanya log malam reboot (log sengaja tidak dihapus saat reboot), diarsip 5 Januari
  assert.deepStrictEqual([...tabel('Arsip_Index').map((x) => x.bulan)].sort(), ['2026-12'].concat(BULAN.slice(0, 37)));
  const des = ctx.bukaSS_(tabel('Arsip_Index').find((x) => x.bulan === '2026-12').fileId);
  Object.keys(ctx.TABEL_BULANAN).filter((t) => t !== 'Log' && t !== 'Rekap_Bulanan').forEach((t) => assert.strictEqual(ctx.bacaTabel_(t, des).length, 0, 'arsip Des 2026 berisi ' + t));
  assert.ok(ctx.bacaTabel_('Log', des).some((l) => l.aksi === 'REBOOT'));
  const besar = {}; ['Toko_Transaksi', 'Gym_Kunjungan', 'Gym_Penjualan', 'Hs_Reservasi', 'Kas', 'Log', 'Notif', 'Gym_Mitra', 'Toko_Opname', 'Gym_Member', 'Toko_Pelanggan'].forEach((t) => { besar[t] = tabel(t).length; });
  console.log('     baris di database utama: ' + JSON.stringify(besar));
  assert.ok(besar.Toko_Transaksi < 80 && besar.Gym_Kunjungan < 120 && besar.Log < 1500 && besar.Hs_Reservasi < 40, 'data lama tertinggal');
  // Sisa tamu mitra di database utama hanya yang belum dibayar (bulan berjalan)
  assert.strictEqual(tabel('Gym_Kunjungan').filter((k) => k.status === 'mitra').length, mitraBelum.length);
  assert.ok(mitraBelum.every((t) => t >= '2030-02-01'), 'yang belum dibayar hanya bulan berjalan');
  const backup = gas.files ? Object.values(gas.files).filter((f) => !f.trashed && /^Backup_/.test(f.name)).length : 0;
  console.log('     file backup di Drive: ' + backup); assert.ok(backup > 0 && backup <= 40, 'backup menumpuk: ' + backup);
});

cek('laporan setiap bulan (37 bulan + berjalan) sama persis dengan yang dimasukkan, termasuk tamu mitra yang dibayar setelah bulannya diarsip', () => {
  BULAN.forEach((b) => {
    const L = ok(api('laporan', { bulan: b }, T.admin)).bulan.ringkas, e = harap[b];
    assert.strictEqual(L.omzetToko, e.toko, b + ' omzet toko'); assert.strictEqual(L.gym, e.gym, b + ' gym');
    assert.strictEqual(L.homestay, e.homestay, b + ' homestay'); assert.strictEqual(L.biaya, e.biaya, b + ' biaya');
    assert.strictEqual(L.bagianMitra, e.bagian, b + ' bagian mitra'); assert.strictEqual(L.dariMitra, e.dariMitra, b + ' dibayar mitra');
  });
  const total = BULAN.reduce((a, b) => a + harap[b].toko + harap[b].gym + harap[b].homestay, 0);
  console.log('     total uang usaha 37 bulan dicocokkan: Rp' + total.toLocaleString('id-ID'));
});

cek('grafik setahun (rekap tersimpan) = laporan bulanan, juga untuk bulan yang tagihan mitranya dibayar setelah diarsip', () => {
  const L = ok(api('laporan', { bulan: '2030-02' }, T.admin));
  L.tahun.forEach((x) => { if (harap[x.bulan]) assert.strictEqual(x.ringkas.gym, harap[x.bulan].gym, x.bulan + ' grafik gym'); });
  assert.ok(L.tahun.some((x) => x.bulan === '2030-01'));
});

cek('hitung ulang rekap dari catatan asli (arsip + database utama): tidak ada satu angka pun yang berbeda di 37 bulan', () => {
  BULAN.slice(0, 37).forEach((b) => { const h = ctx.hitungUlangRekap_(b); assert.strictEqual(h.berubah.length, 0, b + ': ' + JSON.stringify(h.berubah).slice(0, 300)); });
});

cek('bon iPos: saldo aplikasi = model iPos; setiap pelunasan yang lupa dicatat ketahuan sebagai lebih kas DAN selisih opname', () => {
  assert.strictEqual(ctx.bonIpos_().saldo, bonIpos.app);
  assert.ok(lupa > 0 && lebihKas === lupa * 30000, 'lebih kas ' + lebihKas);
  assert.strictEqual(-selisihOpname.reduce((a, x) => a + x, 0), lupa * 30000 - (bonIpos.ipos - bonIpos.app), 'total selisih opname');
  // Bon atas nama sales: lunas, tidak tercampur saldo iPos
  const p = tabel('Toko_Pelanggan').find((x) => x.nama === 'Sales Rokok'); assert.ok(!p || Number(p.saldo) <= 100000);
});

cek('mitra: tagihan hostel hanya bulan berjalan; bagian sasana lunas; buku mitra wajar', () => {
  const d = ok(api('gymMitra', {}, T.admin)), h = d.mitra.find((x) => x.id === U.hostel), s = d.mitra.find((x) => x.id === U.sasana);
  assert.strictEqual(h.totalTagihan, mitraBelum.length * 40000);
  const totalDari = BULAN.reduce((a, b) => a + harap[b].dariMitra, 0); assert.strictEqual(h.diterima, totalDari);
  const totalBagian = BULAN.reduce((a, b) => a + harap[b].bagian, 0); assert.strictEqual(s.bagian, totalBagian);
  assert.strictEqual(s.utang, totalBagian - s.dibayarKeMitra); assert.ok(s.utang <= 400000, 'utang ke sasana hanya sejak tanggal 10');
  console.log('     buku mitra: ' + tabel('Gym_Mitra').length + ' baris; dibayar hostel Rp' + totalDari.toLocaleString('id-ID') + ', bagian sasana Rp' + totalBagian.toLocaleString('id-ID'));
});

cek('member gym: yang tidak aktif 1.000 hari terhapus otomatis, nomor kartu tidak pernah dipakai ulang, langganan tetap', () => {
  const mb = tabel('Gym_Member'), nomor = mb.map((x) => x.nomor);
  assert.strictEqual(new Set(nomor).size, nomor.length, 'nomor kartu dobel');
  const terhapus = [...nomorPernah].filter((x) => !nomor.includes(x));
  assert.ok(terhapus.length > 10, 'member lama terhapus: ' + terhapus.length);
  const maks = Math.max(...[...nomorPernah].map(Number)); assert.ok(Number(ctx.props_().getProperty('GYM_NOMOR')) >= maks);
  assert.ok(mb.some((x) => x.id === langganan.id && x.nomor === langganan.nomor), 'langganan tetap ada dengan nomor yang sama');
  assert.ok(!mb.some((x) => /^Mingguan /.test(x.nama) && x.sampai > '2027-07-01'), 'paket mingguan tidak dijual lagi setelah Juni 2027');
  console.log('     member: ' + mb.length + ' tersimpan, ' + terhapus.length + ' terhapus otomatis (data tersalin ke arsip)');
});

cek('admin Gym + Homestay lokasi gym: hanya kamar dan riwayat lokasi gym; laporan tanpa homestay', () => {
  const p = ok(api('hsPapan', {}, T.adminGymHs)); assert.deepStrictEqual([...p.kamar.map((k) => k.nama)], ['G1']);
  const rw = ok(api('hsRiwayat', { bulan: '2029-12' }, T.adminGymHs)); assert.ok(rw.tamu.length > 0 && rw.tamu.every((x) => /^Tamu Gym /.test(x.tamu)));
  assert.strictEqual(ok(api('laporan', { bulan: '2029-12' }, T.adminGymHs)).bulan.ringkas.homestay, 0);
  tolak(api('hsAtur', {}, T.adminGymHs));
});

cek('email selama 3 tahun: hanya rekap bulanan ke pemilik, TIDAK ada email teknis peringatan (tidak ada alarm palsu)', () => {
  const judul = {}; semuaSurat.forEach((x) => { const j = String(x.subject).replace(/\d{4}|Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember/g, '…'); judul[j] = (judul[j] || 0) + 1; });
  console.log('     email terkirim: ' + JSON.stringify(judul));
  // Yang boleh: rekap bulanan, dan pengingat tiga bulanan untuk menyimpan salinan backup di luar akun Google
  const teknis = semuaSurat.filter((x) => !/^Rekap Tri Putri/.test(x.subject) && !/simpan salinan backup di luar akun Google/.test(x.subject));
  // Rekap bulanan hanya boleh menyebut rekomendasi 2FA admin (akun uji tanpa 2FA), bukan pemicu/arsip/Drive
  semuaSurat.filter((x) => /^Rekap Tri Putri 20(2[7-9]|30)/.test(x.subject)).forEach((x) => {
    const t = String(x.htmlBody || x.body).replace(/<[^>]+>/g, ' ');
    assert.ok(!/Pemicu otomatis|Arsip bulanan|Drive|Setup|Log aktivitas|Isi arsip/.test(t.slice(t.indexOf('Cek Keamanan'))), x.subject + ': ' + t.slice(t.indexOf('Cek Keamanan'), t.indexOf('Cek Keamanan') + 400));
  });
  if (process.env.LACAK) semuaSurat.filter((x) => /^Rekap Tri Putri 2029-0[1-3]/.test(x.subject)).forEach((x) => { const t = String(x.htmlBody || x.body).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); const i = t.indexOf('perlu dicek', 60); console.log('  ## ' + x.subject + ' :: ' + t.slice(Math.max(0, t.length - 900))); });
  if (process.env.LACAK) teknis.concat(semuaSurat.filter((x) => /^Rekap Tri Putri/.test(x.subject)).slice(0, 2)).forEach((x) => console.log('  >> ' + x.tanggal + ' | ' + x.subject + ' | ' + String(x.body || x.htmlBody || '').replace(/\s+/g, ' ').slice(0, 700)));
  assert.deepStrictEqual(teknis.map((x) => x.tanggal + ' ' + x.subject), [], 'email teknis selama pemakaian normal');
  assert.ok(semuaSurat.filter((x) => /^Rekap Tri Putri/.test(x.subject)).length >= 38, 'email rekap bulanan');
});

cek('log aktivitas utuh dari reboot sampai akhir; Cek Keamanan: semua pemeriksaan aman', () => {
  setJam(AKHIR, '22:40'); ctx.pengingatCheckout(); ctx.pengingatClosing();
  assert.strictEqual(ctx.periksaLog_(), '');
  const c = ctx.aksiCekKeamanan_().hasil, gagal = c.filter((x) => !x.ok).map((x) => x.judul + ': ' + x.pesan);
  // Yang boleh tersisa: rekomendasi 2FA untuk akun admin uji (tidak memasang 2FA)
  assert.strictEqual(JSON.stringify(gagal.filter((x) => !/^Admin memakai verifikasi 2 langkah/.test(x))), '[]', gagal.join(' | '));
});

cek('kecepatan setelah 3 tahun: layar harian tidak makin lambat', () => {
  const ukur = (a, d, t) => { const s = Date.now(); ok(api(a, d, t)); return Date.now() - s; };
  const w = { tokoHariIni: ukur('tokoHariIni', {}, T.admin), gymHariIni: ukur('gymHariIni', {}, T.gym), hsPapan: ukur('hsPapan', {}, T.hsToko), beranda: ukur('beranda', {}, T.admin), tokoBon: ukur('tokoBon', {}, T.toko), gymMitra: ukur('gymMitra', {}, T.admin), gymMember: ukur('gymMember', {}, T.gym) };
  console.log('     waktu (server tiruan, ms): ' + JSON.stringify(w));
  Object.keys(w).forEach((k) => assert.ok(w[k] < 3000, k + ' ' + w[k] + ' ms'));
});

console.log(n + ' pengujian umur panjang akhir lulus');
