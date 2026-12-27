'use strict';
// Membuka halaman lewat menu samping berdasarkan nama halamannya (judul di kepala layar), apa pun susunan menunya.
const ALIAS = { 'Tutup Kasir': 'tokoTutup', 'Member': 'gymMember', 'Tamu': 'hsTamu' };
exports.bukaHalaman = async (p, nama) => {
  const kunci = ALIAS[nama] || await p.evaluate((n) => Object.keys(A.halaman).find((k) => A.halaman[k].nama === n), nama);
  if (!kunci) throw new Error('Halaman tidak ada: ' + nama);
  if (await p.locator('nav.bawah button[aria-label="Buka semua menu"]').isVisible() && !(await p.evaluate(() => document.body.classList.contains('menu')))) await p.click('nav.bawah button[aria-label="Buka semua menu"]');
  await p.waitForTimeout(250); // tunggu menu samping selesai bergeser
  const b = p.locator(`nav.samping button[data-ke="${kunci}"]`);
  if (!(await b.isVisible())) await p.locator('nav.samping .grup').filter({ has: p.locator(`button[data-ke="${kunci}"]`) }).locator('.grup-kepala').click();
  await b.click();
};
// Halaman pengaturan bertab: buka tab berdasarkan judulnya (judul kartu atau label pendeknya)
exports.bukaTab = async (p, judul) => { await p.locator('.tab-bar button').filter({ hasText: judul }).first().click(); };
