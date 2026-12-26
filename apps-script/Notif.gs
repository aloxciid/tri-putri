/**
 * PEMBERITAHUAN DI APLIKASI
 * Untuk staff satu lokasi (toko/gym) dan semua admin. Dibaca aplikasi setiap beberapa menit selama terbuka.
 */

/** 2027-01-05 -> 5 Jan 2027 */
function tglPendek_(t) {
  var b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return Number(t.slice(8, 10)) + ' ' + b[Number(t.slice(5, 7)) - 1] + ' ' + t.slice(0, 4);
}

function kirimNotif_(lokasi, judul, isi, grup, sesi) {
  tambahBaris_('Notif', [{ id: 'N' + Date.now().toString(36) + acakHex_().slice(0, 6), waktu: sekarangIso_(), lokasi: lokasi,
    judul: String(judul).slice(0, 80), isi: String(isi).slice(0, 400), grup: grup || '', oleh: sesi.u, olehNama: sesi.n }]);
}

/** Pemberitahuan 14 hari terakhir untuk lokasi akun ini (admin: semua lokasi), terbaru dulu. */
function aksiNotif_(d, sesi) {
  var lokasi = lokasiSesi_(sesi), batas = new Date(Date.now() - 14 * 864e5).toISOString();
  if (adminRole_(sesi) || peranSesi_(sesi).some(function (p) { return PERAN_STAFF.indexOf(p) !== -1; })) {
    var rows = bacaEkor_('Notif', function (x) { return x.waktu < batas; }, null, 200);
    if (adminRole_(sesi)) lokasi = lokasi.concat(['admin']); // pemberitahuan khusus admin (misalnya pengingat tutup kasir)
    return { notif: rows.filter(function (x) { return lokasi.indexOf(x.lokasi) !== -1 && x.oleh !== sesi.u; }).reverse().slice(0, 50).map(function (x) {
      return { id: x.id, waktu: x.waktu, lokasi: x.lokasi, judul: x.judul, isi: x.isi, grup: x.grup, olehNama: x.olehNama };
    }) };
  }
  return { notif: [] };
}
