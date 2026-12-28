'use strict';
// Admin per usaha: superadmin memberi admin akses ke Toko, Gym, Homestay dalam kombinasi apa pun.
// Semua 7 kombinasi diuji terhadap SEMUA aksi server yang milik satu usaha, ditambah laporan, beranda, biaya, kas, lonceng, foto, dan akun.
const assert = require('assert');
const crypto = require('crypto');
const { muat } = require('./muat');
const m = muat(new Date(Date.parse('2027-06-10T09:00:00+08:00')).toISOString()), { ctx, gas, api, kunci, totp } = m;
let n = 0, nPeriksa = 0;
const cek = (nama, fn) => { try { fn(); n++; console.log('ok   ' + nama); } catch (e) { console.log('GAGAL ' + nama); throw e; } };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const tolak = (r, kode, pola) => { assert.strictEqual(r.ok, false, 'seharusnya ditolak: ' + JSON.stringify(r).slice(0, 300)); if (kode) assert.strictEqual(r.kode, kode, JSON.stringify(r)); if (pola) assert.match(r.error, pola); return r; };
const tabel = (t) => ctx.bacaTabel_(t);
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(900)]).toString('base64');
const SEMUA = ['toko', 'gym', 'homestay'];
const TOLAK_UNIT = /tidak memegang usaha ini/;
ctx.APP.MAKS_PER_MENIT = 1e6; // tes ini memanggil ratusan aksi per menit

ctx.setup();
const bos = m.aktivasiLog(), KB = kunci('rahasiaBesar77', bos.user);
ok(api('aktivasi', { username: bos.user, kode: bos.kode, kunci: KB }));
const sa = ok(api('masuk', { username: bos.user, kunci: KB })).token; ok(api('konfirmasi', { kunci: KB }, sa));
ok(api('aktifkan2fa', { kode: totp(ok(api('mulai2fa', {}, sa)).rahasia) }, sa));

// Ketujuh kombinasi usaha
const KOMBI = [];
for (let b = 1; b < 8; b++) KOMBI.push(SEMUA.filter((u, i) => b & (1 << i)));
const namaK = (u) => 'adm.' + u.map((x) => x[0]).join(''); // adm.t, adm.g, adm.tgh, ...
const sandi = (u) => 'Sandi' + u.replace(/\./g, '') + '!9';
const T = {}, ID = {};
const buat = (username, isi) => {
  const r = ok(api('buatAkun', Object.assign({ username, nama: 'Uji ' + username }, isi), sa));
  ok(api('aktivasi', { username, kode: r.kode, kunci: kunci(sandi(username), username) }));
  ID[username] = tabel('Users').find((x) => x.username === username).id;
};
const masuk = (username) => { T[username] = ok(api('masuk', { username, kunci: kunci(sandi(username), username) })).token; return T[username]; };
KOMBI.forEach((u) => { buat(namaK(u), { role: 'admin', unit: u }); masuk(namaK(u)); });
buat('adm.lama', { role: 'admin' }); masuk('adm.lama'); // admin lama: tanpa pilihan usaha = ketiganya
[['st.toko', 'stafftoko'], ['st.gym', 'staffgym'], ['st.hs', 'staffhomestay', 'toko']].forEach((x) => { buat(x[0], { role: x[1], lokasi: x[2] }); masuk(x[0]); });
const pegang = (u, unit) => u.indexOf(unit) !== -1;

cek('buat akun: usaha admin disimpan rapi; ketiganya atau tanpa pilihan disimpan kosong; staff tidak memakai kolom ini', () => {
  const baris = (u) => tabel('Users').find((x) => x.username === u);
  assert.strictEqual(baris('adm.t').unit, 'toko');
  assert.strictEqual(baris('adm.gh').unit, 'gym,homestay');
  assert.strictEqual(baris('adm.th').unit, 'toko,homestay');
  assert.strictEqual(baris('adm.tgh').unit, '');
  assert.strictEqual(baris('adm.lama').unit, '');
  assert.strictEqual(baris('st.toko').unit, '');
  // Urutan kiriman tidak berpengaruh
  buat('adm.urut', { role: 'admin', unit: ['homestay', 'toko'] }); assert.strictEqual(baris('adm.urut').unit, 'toko,homestay');
  // Staff yang dikirimi unit: diabaikan
  buat('st.unit', { role: 'stafftoko', unit: ['gym'] }); assert.strictEqual(baris('st.unit').unit, '');
  const daftar = ok(api('daftarAkun', {}, sa)).akun, cari = (u) => daftar.find((x) => x.username === u);
  assert.deepStrictEqual(cari('adm.th').unit, ['toko', 'homestay']);
  assert.deepStrictEqual(cari('adm.lama').unit, SEMUA);
  assert.deepStrictEqual(cari('st.toko').unit, []);
  assert.ok(tabel('Log').some((x) => x.aksi === 'BUAT_AKUN' && /adm\.gh sebagai admin \(gym \+ homestay\)/.test(x.rincian)));
  assert.ok(tabel('Log').some((x) => x.aksi === 'BUAT_AKUN' && /adm\.lama sebagai admin \(semua usaha\)/.test(x.rincian)));
});

cek('buat akun: usaha admin kosong, tidak dikenal, atau bukan daftar ditolak', () => {
  tolak(api('buatAkun', { username: 'adm.kosong', nama: 'Kosong', role: 'admin', unit: [] }, sa), null, /minimal satu usaha/);
  tolak(api('buatAkun', { username: 'adm.aneh', nama: 'Aneh', role: 'admin', unit: ['toko', 'kafe'] }, sa), null, /tidak valid/);
  tolak(api('buatAkun', { username: 'adm.teks', nama: 'Teks', role: 'admin', unit: 'toko' }, sa), null, /tidak valid/);
  tolak(api('buatAkun', { username: 'adm.banyak', nama: 'Banyak', role: 'admin', unit: ['toko', 'gym', 'homestay', 'toko'] }, sa), null, /tidak valid/);
  assert.ok(!tabel('Users').some((x) => /^adm\.(kosong|aneh|teks|banyak)$/.test(x.username)));
  // Hanya superadmin yang bisa memberi akses
  tolak(api('buatAkun', { username: 'adm.liar', nama: 'Liar', role: 'admin', unit: ['toko'] }, T['adm.tgh']), 'AKSES');
  tolak(api('ubahAkun', { id: ID['adm.t'], nama: 'Uji adm.t', role: 'admin', aktif: true, unit: SEMUA }, T['adm.tgh']), 'AKSES');
});

cek('profil tiap kombinasi: usaha, lokasi homestay, dan laci sesuai yang dipegang', () => {
  KOMBI.forEach((u) => {
    const p = ok(api('profil', {}, T[namaK(u)])).user;
    assert.deepStrictEqual(p.unit, u, namaK(u));
    assert.deepStrictEqual(p.lokasi, pegang(u, 'homestay') ? ['toko', 'gym'] : [], namaK(u) + ' lokasi');
    const laci = pegang(u, 'homestay') ? ['toko', 'gym'] : ['toko', 'gym'].filter((x) => pegang(u, x));
    assert.deepStrictEqual(p.laci, laci, namaK(u) + ' laci');
  });
  assert.deepStrictEqual(ok(api('profil', {}, T['adm.lama'])).user.unit, SEMUA);
  assert.deepStrictEqual(ok(api('profil', {}, sa)).user.unit, SEMUA);
});

// Semua aksi yang milik satu usaha, diambil langsung dari daftar rute server
const RUTE = ctx.rute_(), RUTE_UNIT = Object.keys(RUTE).filter((k) => RUTE[k].unit);
cek('setiap aksi toko, gym, homestay, dan rental punya tanda usaha yang benar', () => {
  Object.keys(RUTE).forEach((k) => {
    const harap = /^toko/.test(k) ? 'toko' : /^gym/.test(k) ? 'gym' : /^(hs|rental)/.test(k) ? 'homestay' : undefined;
    assert.strictEqual(RUTE[k].unit, harap, k);
  });
  assert.ok(RUTE_UNIT.length >= 50, 'jumlah aksi per usaha: ' + RUTE_UNIT.length);
});

cek('7 kombinasi x semua aksi per usaha: usaha yang tidak dipegang selalu ditolak, yang dipegang tidak pernah ditolak karena usaha', () => {
  const coba = (token, aksi) => api(aksi, {}, token);
  KOMBI.forEach((u) => {
    RUTE_UNIT.forEach((aksi) => {
      const r = coba(T[namaK(u)], aksi), unit = RUTE[aksi].unit;
      if (pegang(u, unit)) assert.ok(r.ok || !TOLAK_UNIT.test(r.error), namaK(u) + ' ' + aksi + ' seharusnya boleh: ' + r.error);
      else { tolak(r, 'AKSES', TOLAK_UNIT); }
      nPeriksa++;
    });
  });
  // Admin lama, superadmin: tidak pernah ditolak karena usaha
  [T['adm.lama'], sa].forEach((tk) => RUTE_UNIT.forEach((aksi) => { const r = coba(tk, aksi); assert.ok(r.ok || !TOLAK_UNIT.test(r.error), aksi + ': ' + r.error); nPeriksa++; }));
  // Staff tetap seperti dulu: aksi usahanya boleh, usaha lain ditolak karena peran (bukan karena tanda usaha admin)
  ['tokoHariIni', 'gymHariIni', 'hsPapan'].forEach((aksi, i) => {
    const tk = [T['st.toko'], T['st.gym'], T['st.hs']][i];
    ok(coba(tk, aksi));
    RUTE_UNIT.filter((a) => RUTE[a].unit !== RUTE[aksi].unit && RUTE[a].role.indexOf('staffhomestay') === -1 && RUTE[a].role.length < 5).forEach((a) => {
      const r = coba(tk, a); if (!r.ok) assert.ok(!TOLAK_UNIT.test(r.error), a);
    });
  });
});

// ---------- Data nyata di ketiga usaha ----------
ok(api('hsSimpanAtur', { kamar: [{ nama: '101', harga: 300000, lokasi: 'toko' }, { nama: '201', harga: 400000, lokasi: 'gym' }],
  motor: [{ nama: 'Vario', plat: 'DR 1 A', harga: 100000 }] }, sa));
const K = {}; ok(api('hsAtur', {}, sa)).kamar.forEach((k) => { K[k.nama] = k.id; });

cek('kerja nyata: tiap admin bisa bekerja penuh di usaha yang dipegang', () => {
  // Toko: catat transfer dan tutup kasir
  ok(api('tokoSimpan', { jenis: 'transfer', nominal: 200000, bank: 'BRI', admin: 5000 }, T['adm.t']));
  const h = ok(api('tokoHariIni', {}, T['adm.t']));
  assert.ok(h.transaksi.length >= 1);
  // Gym: tamu harian dan jual minuman
  ok(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T['adm.g']));
  ok(api('gymHariIni', {}, T['adm.g']));
  // Homestay: reservasi langsung masuk dan bayar, di kedua lokasi
  const g1 = ok(api('hsSimpan', { kamar: K['101'], tamu: 'Tamu Toko', checkin: '2027-06-10', checkout: '2027-06-11', langsungMasuk: true, bayar: { jumlah: 300000, metode: 'tunai' } }, T['adm.h'])).grup;
  const g2 = ok(api('hsSimpan', { kamar: K['201'], tamu: 'Tamu Gym', checkin: '2027-06-10', checkout: '2027-06-11', langsungMasuk: true, bayar: { jumlah: 100000, metode: 'tf' } }, T['adm.h'])).grup;
  assert.strictEqual(ok(api('hsDetail', { grup: g1 }, T['adm.h'])).sisa, 0);
  assert.strictEqual(ok(api('hsDetail', { grup: g2 }, T['adm.h'])).sisa, 300000);
  assert.ok(ok(api('hsPapan', {}, T['adm.h'])).kamar.length === 2);
  // Rental motor ikut homestay
  ok(api('rentalPapan', {}, T['adm.h']));
  // Tutup kasir toko oleh admin toko saja: bayar tunai tamu homestay di laci toko tetap ikut dihitung
  const ht = ok(api('tokoHariIni', {}, T['adm.t'])), uang = ht.uangKemarin + 1000000 + ht.ringkasan.kas;
  assert.ok((ht.tamuBayar || []).some((b) => b.jumlah === 300000), 'bayar tunai homestay ikut di laci toko');
  ok(api('tokoTutup', { tanggal: '2027-06-10', penjualan: 1000000, laba: 150000, fisik: uang, setor: 0, seharusnya: uang }, T['adm.t']));
  // Admin yang tidak memegang: ditolak walaupun membawa data yang benar
  tolak(api('tokoSimpan', { jenis: 'transfer', nominal: 1000, bank: 'BRI', admin: 0 }, T['adm.gh']), 'AKSES', TOLAK_UNIT);
  tolak(api('gymSimpan', { kategori: 'local', paket: '1x', metode: 'tunai' }, T['adm.th']), 'AKSES', TOLAK_UNIT);
  tolak(api('hsDetail', { grup: g1 }, T['adm.tg']), 'AKSES', TOLAK_UNIT);
  tolak(api('hsBayar', { grup: g2, jumlah: 1000, metode: 'tunai' }, T['adm.tg']), 'AKSES', TOLAK_UNIT);
});

cek('pengeluaran kas: admin hanya mencatat dan menghapus untuk usaha dan laci yang dipegang', () => {
  // Toko saja: tidak memegang gym maupun homestay, jadi tidak ada pengeluaran kas
  tolak(api('kasSimpan', { lokasi: 'toko', unit: 'homestay', kategori: 'Perlengkapan', jumlah: 10000 }, T['adm.t']), 'AKSES');
  // Gym saja: hanya laci gym untuk gym
  const kg = ok(api('kasSimpan', { lokasi: 'gym', unit: 'homestay', kategori: 'Perlengkapan', jumlah: 20000 }, T['adm.g'])).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === kg).unit, 'gym'); // unit homestay tidak boleh, jadi pasti gym
  // Satu laci saja: selalu laci gym walaupun dikirim lokasi lain
  const kg2 = ok(api('kasSimpan', { lokasi: 'toko', unit: 'gym', kategori: 'Perlengkapan', jumlah: 20000 }, T['adm.g'])).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === kg2).lokasi, 'gym');
  ok(api('kasHapus', { id: kg2 }, T['adm.g']));
  // Homestay saja: kedua laci, hanya untuk homestay
  const kh = ok(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Perlengkapan', jumlah: 30000 }, T['adm.h'])).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === kh).unit, 'homestay');
  ok(api('kasSimpan', { lokasi: 'toko', kategori: 'Perlengkapan', jumlah: 15000 }, T['adm.h']));
  // Gym + homestay: di laci gym boleh memilih
  const kgh = ok(api('kasSimpan', { lokasi: 'gym', unit: 'gym', kategori: 'Perlengkapan', jumlah: 5000 }, T['adm.gh'])).id;
  assert.strictEqual(tabel('Kas').find((x) => x.id === kgh).unit, 'gym');
  // Hapus: hanya catatan usaha yang dipegang
  tolak(api('kasHapus', { id: kg, alasan: 'salah' }, T['adm.h']), 'AKSES', /usaha yang tidak Anda pegang/);
  tolak(api('kasHapus', { id: kh, alasan: 'salah' }, T['adm.g']), 'AKSES', /usaha yang tidak Anda pegang/);
  tolak(api('kasHapus', { id: kh, alasan: 'salah' }, T['adm.t']), 'AKSES');
  ok(api('kasHapus', { id: kgh, alasan: 'tes' }, T['adm.g']));
  ok(api('kasHapus', { id: kh, alasan: 'tes' }, T['adm.lama']));
});

// ---------- Biaya operasional ----------
const BIAYA = {};
SEMUA.concat(['umum']).forEach((u, i) => { BIAYA[u] = ok(api('biayaSimpan', { tanggal: '2027-06-05', unit: u, kategori: 'Listrik', jumlah: (i + 1) * 100000, foto: jpg() }, sa)).id; });

cek('biaya: tiap kombinasi hanya melihat, mencatat, mengubah, dan menghapus biaya usaha yang dipegang; umum hanya untuk ketiganya', () => {
  KOMBI.concat([['lama']]).forEach((u) => {
    const tk = u[0] === 'lama' ? T['adm.lama'] : T[namaK(u)], semua = u[0] === 'lama' || u.length === 3, pegangB = semua ? SEMUA.concat(['umum']) : u;
    const d = ok(api('biaya', { bulan: '2027-06' }, tk));
    assert.deepStrictEqual(Object.keys(d.unit).sort(), pegangB.slice().sort(), JSON.stringify(u));
    assert.deepStrictEqual(d.biaya.map((b) => b.unit).sort(), pegangB.slice().sort());
    assert.strictEqual(d.rekap.total, pegangB.reduce((a, x) => a + (SEMUA.concat(['umum']).indexOf(x) + 1) * 100000, 0));
    assert.strictEqual(d.semua, semua);
    SEMUA.concat(['umum']).forEach((x) => {
      const boleh = pegangB.indexOf(x) !== -1;
      const baru = api('biayaSimpan', { tanggal: '2027-06-06', unit: x, kategori: 'Air', jumlah: 1000 }, tk);
      const ubah = api('biayaSimpan', { id: BIAYA[x], tanggal: '2027-06-05', unit: x, kategori: 'Listrik', jumlah: (SEMUA.concat(['umum']).indexOf(x) + 1) * 100000 }, tk);
      const hapusLain = boleh ? null : api('biayaHapus', { id: BIAYA[x], alasan: 'coba' }, tk);
      if (boleh) { const id = ok(baru).id; ok(ubah); ok(api('biayaHapus', { id, alasan: 'tes' }, tk)); }
      else { tolak(baru, 'AKSES'); tolak(ubah, 'AKSES'); tolak(hapusLain, 'AKSES'); }
      nPeriksa += 3;
    });
    // Memindahkan biaya milik sendiri ke usaha yang tidak dipegang juga ditolak
    if (!semua) {
      const lain = SEMUA.concat(['umum']).find((x) => pegangB.indexOf(x) === -1);
      tolak(api('biayaSimpan', { id: BIAYA[u[0]], tanggal: '2027-06-05', unit: lain, kategori: 'Listrik', jumlah: 1 }, tk), 'AKSES');
    }
    // Kategori biaya dipakai bersama: hanya admin ketiga usaha
    const kat = api('biayaKategori', { kategori: ['Gaji', 'Listrik', 'Air', 'Internet', 'Sewa', 'Perawatan & perbaikan', 'Belanja operasional', 'Pajak & retribusi', 'Lainnya'] }, tk);
    if (semua) ok(kat); else tolak(kat, 'AKSES', /ketiganya/);
  });
  // Semua biaya awal masih utuh
  assert.deepStrictEqual(SEMUA.concat(['umum']).map((u) => Number(tabel('Biaya').find((b) => b.id === BIAYA[u]).jumlah)), [100000, 200000, 300000, 400000]);
});

cek('foto bukti biaya ikut usahanya; foto biaya umum hanya untuk ketiganya; foto biaya lama (umum) terbuka untuk usaha biayanya', () => {
  const fotoB = (u) => tabel('Biaya').find((b) => b.id === BIAYA[u]).foto;
  assert.strictEqual(tabel('Foto').find((f) => f.id === fotoB('gym')).unit, 'gym');
  assert.strictEqual(tabel('Foto').find((f) => f.id === fotoB('umum')).unit, 'umum');
  // Foto biaya lama: tersimpan 'umum' tapi biayanya milik homestay
  const lama = tabel('Foto').find((f) => f.id === fotoB('homestay')); lama.unit = 'umum'; ctx.ubahBaris_('Foto', lama);
  KOMBI.forEach((u) => {
    const tk = T[namaK(u)];
    SEMUA.concat(['umum']).forEach((x) => {
      const boleh = x === 'umum' ? u.length === 3 : pegang(u, x), r = api('lihatFoto', { id: fotoB(x) }, tk);
      if (boleh) assert.strictEqual(ok(r).tipe, 'image/jpeg'); else tolak(r, 'AKSES');
      nPeriksa++;
    });
  });
  ok(api('lihatFoto', { id: fotoB('umum') }, T['adm.lama']));
  // Staff toko tidak bisa membuka foto biaya lama homestay walaupun aturannya untuk admin
  tolak(api('lihatFoto', { id: fotoB('homestay') }, T['st.toko']), 'AKSES');
});

// ---------- Laporan dan beranda ----------
const RINGKAS = { toko: ['omzetToko', 'labaToko', 'rumah', 'marginRumah', 'persenLaba', 'stokGymToko', 'biayaToko'],
  gym: ['gym', 'gymBersih', 'modalMinuman', 'labaMinuman', 'omzetMinuman', 'kasGym', 'stokGymKas', 'untukGym', 'biayaGym'],
  homestay: ['homestay', 'homestayBersih', 'breakfast', 'kasHomestay', 'homestayToko', 'homestayGym', 'biayaHomestay'] };
const penuh = ok(api('laporan', { bulan: '2027-06' }, sa));

cek('data uji laporan tidak nol di ketiga usaha (supaya penyaringan benar-benar teruji)', () => {
  const r = penuh.bulan.ringkas;
  assert.ok(r.omzetToko > 0 && r.labaToko > 0, 'toko: ' + r.labaToko);
  assert.ok(r.gym > 0, 'gym'); assert.ok(r.homestay > 0, 'homestay');
  assert.ok(r.biayaToko > 0 && r.biayaGym > 0 && r.biayaHomestay > 0 && r.biayaUmum > 0);
  assert.ok(r.kasGym > 0 && r.kasHomestay > 0);
});

const cekRingkas = (x, u, asli, label) => {
  SEMUA.forEach((unit) => RINGKAS[unit].forEach((k) => {
    assert.strictEqual(x[k], pegang(u, unit) ? asli[k] : 0, label + ' ' + k);
  }));
  const s = (unit, k) => (pegang(u, unit) ? asli[k] : 0);
  assert.strictEqual(x.laba, s('toko', 'labaToko') + s('gym', 'gymBersih') + s('homestay', 'homestayBersih'), label + ' laba');
  assert.strictEqual(x.biaya, s('toko', 'biayaToko') + s('gym', 'biayaGym') + s('homestay', 'biayaHomestay'), label + ' biaya');
  assert.strictEqual(x.biayaUmum, 0, label + ' biaya umum');
  assert.strictEqual(x.labaBersih, x.laba - x.biaya, label + ' laba bersih');
  const adminTf = asli.uangMasuk - asli.omzetToko - asli.gym - asli.homestay;
  assert.strictEqual(x.uangMasuk, (pegang(u, 'toko') ? asli.omzetToko + adminTf : 0) + s('gym', 'gym') + s('homestay', 'homestay'), label + ' uang masuk');
};

cek('laporan gabungan tiap kombinasi: hanya angka usaha yang dipegang, laba dan biaya dihitung ulang, umum tidak ikut', () => {
  KOMBI.forEach((u) => {
    const L = ok(api('laporan', { bulan: '2027-06' }, T[namaK(u)])), lbl = namaK(u);
    assert.deepStrictEqual(L.unit, u); assert.strictEqual(L.semua, u.length === 3);
    if (u.length === 3) { assert.deepStrictEqual(L.bulan, penuh.bulan); assert.deepStrictEqual(L.tahun, penuh.tahun); return; }
    cekRingkas(L.bulan.ringkas, u, penuh.bulan.ringkas, lbl);
    SEMUA.forEach((unit) => assert.deepStrictEqual(L.bulan[unit], pegang(u, unit) ? penuh.bulan[unit] : {}, lbl + ' rincian ' + unit));
    assert.ok(!('umum' in L.bulan.biaya), lbl + ' biaya umum');
    Object.keys(L.bulan.biaya).filter((k) => k !== 'total').forEach((k) => assert.ok(pegang(u, k), lbl + ' biaya ' + k));
    Object.keys(L.bulan.kas).forEach((k) => assert.ok(pegang(u, k), lbl + ' kas ' + k));
    assert.deepStrictEqual(Object.keys(L.hariIni).filter((k) => SEMUA.indexOf(k) !== -1).sort(), u.slice().sort(), lbl + ' hari ini');
    Object.keys(L.hariIni.tutup).forEach((k) => assert.ok(pegang(u, k), lbl + ' tutup ' + k));
    L.tahun.forEach((t, i) => cekRingkas(t.ringkas, u, penuh.tahun[i].ringkas, lbl + ' ' + t.bulan));
    assert.deepStrictEqual(L.sumber, pegang(u, 'homestay') ? penuh.sumber : []);
    nPeriksa++;
  });
  assert.deepStrictEqual(ok(api('laporan', { bulan: '2027-06' }, T['adm.lama'])).bulan, penuh.bulan);
});

cek('beranda tiap kombinasi: rekap bulan lalu, keadaan hari ini, dan grafik pengunjung hanya usaha yang dipegang', () => {
  const B0 = ok(api('beranda', {}, sa));
  KOMBI.forEach((u) => {
    const B = ok(api('beranda', {}, T[namaK(u)])), lbl = namaK(u);
    assert.deepStrictEqual(B.unit, u); assert.strictEqual(B.semua, u.length === 3);
    if (u.length === 3) { assert.deepStrictEqual(B.lalu, B0.lalu); assert.deepStrictEqual(B.hariIni, B0.hariIni); return; }
    cekRingkas(B.lalu.ringkas, u, B0.lalu.ringkas, lbl);
    SEMUA.forEach((unit) => assert.deepStrictEqual(B.hariIni[unit], pegang(u, unit) ? B0.hariIni[unit] : undefined, lbl + ' ' + unit));
    B.pengunjung.forEach((p, i) => {
      const q = B0.pengunjung[i];
      ['hsOrang', 'hsTamu', 'hsMalam'].forEach((k) => assert.strictEqual(p[k], pegang(u, 'homestay') ? q[k] : 0));
      ['gymTamu', 'gymMember'].forEach((k) => assert.strictEqual(p[k], pegang(u, 'gym') ? q[k] : 0));
    });
  });
  // Keadaan hari ini memang berisi data (homestay terisi, gym ada pendapatan)
  assert.ok(B0.hariIni.homestay.terisi === 2 && B0.hariIni.gym.pendapatan > 0);
});

// ---------- Lonceng ----------
cek('lonceng: pengingat tutup kasir, stok habis, dan kabar homestay hanya ke admin yang memegang usahanya', () => {
  const sistem = { u: 'SISTEM', n: 'Uji' };
  ctx.kirimNotif_('admin:toko', 'Kasir toko belum ditutup', 'uji', '', sistem);
  ctx.kirimNotif_('admin:gym', 'Kasir gym belum ditutup', 'uji', '', sistem);
  ctx.kirimNotif_('admin', 'Pemberitahuan admin lama', 'uji', '', sistem);
  ctx.kirimNotif_('unit:toko', 'Stok galon habis', 'uji', '', sistem);
  ctx.kirimNotif_('unit:gym', 'Member hampir habis', 'uji', '', sistem);
  ctx.kirimNotif_('toko', 'Tamu baru homestay lokasi toko', 'uji', '', sistem);
  ctx.kirimNotif_('gym', 'Tamu baru homestay lokasi gym', 'uji', '', sistem);
  const judul = (tk) => ok(api('notif', {}, tk)).notif.map((x) => x.judul).filter((j) => /belum ditutup|admin lama|Stok galon|hampir habis|Tamu baru/.test(j)).sort();
  KOMBI.forEach((u) => {
    const harap = [];
    if (pegang(u, 'toko')) harap.push('Kasir toko belum ditutup', 'Stok galon habis');
    if (pegang(u, 'gym')) harap.push('Kasir gym belum ditutup', 'Member hampir habis');
    if (pegang(u, 'homestay')) harap.push('Tamu baru homestay lokasi toko', 'Tamu baru homestay lokasi gym');
    if (u.length === 3) harap.push('Pemberitahuan admin lama');
    assert.deepStrictEqual(judul(T[namaK(u)]), harap.sort(), namaK(u));
    nPeriksa++;
  });
  assert.strictEqual(judul(T['adm.lama']).length, 7);
  assert.strictEqual(judul(sa).length, 7);
  // Pengingat otomatis memakai saluran per usaha
  const jalan = gas.setSekarang; jalan(new Date(Date.parse('2027-06-12T07:00:00+08:00')).toISOString());
  ctx.pengingatTutupKasir();
  const baru = tabel('Notif').filter((x) => /belum ditutup/.test(x.judul) && x.oleh === 'SISTEM' && x.olehNama === 'Pengingat otomatis');
  assert.ok(baru.length >= 1); baru.forEach((x) => assert.ok(/^admin:(toko|gym)$/.test(x.lokasi), x.lokasi));
  jalan(new Date(Date.parse('2027-06-10T10:00:00+08:00')).toISOString());
});

// ---------- Ubah akun ----------
cek('ubah usaha admin: sesi lamanya berakhir, masuk lagi dengan usaha baru; tanpa kiriman usaha tetap seperti semula', () => {
  ok(api('konfirmasi', { kunci: KB }, sa)); // kelola akun meminta password superadmin lagi
  ok(api('ubahAkun', { id: ID['adm.t'], nama: 'Uji adm.t', role: 'admin', aktif: true, unit: ['gym'] }, sa));
  tolak(api('profil', {}, T['adm.t']), 'SESI');
  masuk('adm.t');
  assert.deepStrictEqual(ok(api('profil', {}, T['adm.t'])).user.unit, ['gym']);
  ok(api('gymHariIni', {}, T['adm.t'])); tolak(api('tokoHariIni', {}, T['adm.t']), 'AKSES', TOLAK_UNIT);
  assert.ok(tabel('Log').some((x) => x.aksi === 'UBAH_AKUN' && /usaha admin toko > gym/.test(x.rincian)));
  // Layar lama yang tidak mengirim usaha: tidak mengubah apa pun (tidak ada perubahan = sesi tetap hidup)
  ok(api('ubahAkun', { id: ID['adm.t'], nama: 'Uji adm.t', role: 'admin', aktif: true }, sa));
  ok(api('profil', {}, T['adm.t']));
  assert.strictEqual(tabel('Users').find((x) => x.id === ID['adm.t']).unit, 'gym');
  // Diberi ketiganya: disimpan kosong
  ok(api('ubahAkun', { id: ID['adm.t'], nama: 'Uji adm.t', role: 'admin', aktif: true, unit: ['homestay', 'gym', 'toko'] }, sa));
  assert.strictEqual(tabel('Users').find((x) => x.id === ID['adm.t']).unit, '');
  masuk('adm.t'); assert.deepStrictEqual(ok(api('profil', {}, T['adm.t'])).user.unit, SEMUA);
  // Ubah ke usaha kosong ditolak, data tidak berubah
  tolak(api('ubahAkun', { id: ID['adm.t'], nama: 'Uji adm.t', role: 'admin', aktif: true, unit: [] }, sa), null, /minimal satu usaha/);
  assert.strictEqual(tabel('Users').find((x) => x.id === ID['adm.t']).unit, '');
});

cek('ganti peran: admin terbatas jadi staff (usaha dihapus), staff jadi admin (bawaan ketiganya atau sesuai pilihan)', () => {
  ok(api('ubahAkun', { id: ID['adm.g'], nama: 'Uji adm.g', role: 'stafftoko', aktif: true }, sa));
  assert.strictEqual(tabel('Users').find((x) => x.id === ID['adm.g']).unit, '');
  masuk('adm.g'); assert.deepStrictEqual(ok(api('profil', {}, T['adm.g'])).user.unit, ['toko']); // staff toko hanya toko (homestay lewat akses tambahan)
  ok(api('ubahAkun', { id: ID['adm.g'], nama: 'Uji adm.g', role: 'admin', aktif: true }, sa));
  masuk('adm.g'); assert.deepStrictEqual(ok(api('profil', {}, T['adm.g'])).user.unit, SEMUA);
  ok(api('ubahAkun', { id: ID['st.gym'], nama: 'Uji st.gym', role: 'admin', aktif: true, unit: ['gym', 'homestay'] }, sa));
  masuk('st.gym'); assert.deepStrictEqual(ok(api('profil', {}, T['st.gym'])).user.unit, ['gym', 'homestay']);
  tolak(api('tokoHariIni', {}, T['st.gym']), 'AKSES', TOLAK_UNIT);
});

cek('data akun lama tanpa kolom usaha (sebelum setup terbaru) tetap memegang ketiganya', () => {
  const u = tabel('Users').find((x) => x.username === 'adm.lama');
  delete u.unit; // seperti baris yang dibuat sebelum kolom ini ada
  assert.deepStrictEqual(Array.from(ctx.unitAdmin_(u)), SEMUA);
  assert.deepStrictEqual(Array.from(ctx.unitAdmin_({ role: 'admin', unit: 'kafe' })), SEMUA); // isi rusak: tidak mengunci admin keluar
  assert.deepStrictEqual(Array.from(ctx.unitAdmin_({ role: 'admin', unit: 'homestay, toko' })), ['toko', 'homestay']);
  // Sesi yang dibuat sebelum versi ini (tanpa daftar usaha) tetap memegang ketiganya
  assert.deepStrictEqual(Array.from(ctx.unitSesi_({ r: 'admin' })), SEMUA);
  assert.ok(ctx.adminSemua_({ r: 'admin' }));
  assert.ok(!ctx.adminSemua_({ r: 'admin', x: ['toko', 'gym'] }));
  assert.ok(ctx.adminSemua_({ r: 'superadmin', x: ['toko'] })); // superadmin tidak bisa dibatasi
});

console.log(n + ' pengujian admin per usaha lulus (' + nPeriksa + ' pemeriksaan kombinasi)');
