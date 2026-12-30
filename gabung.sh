#!/bin/sh
# Gabungkan apps-script/*.gs menjadi satu file yang tinggal disalin ke Apps Script.
set -e
cd "$(dirname "$0")"
mkdir -p apps-script-gabungan
{
  echo "// TRI PUTRI: dibuat otomatis oleh gabung.sh dari folder apps-script/. Jangan diedit di sini."
  for f in Config Db Keamanan Auth Akun Arsip Foto Stok Toko Gym Mitra Homestay Rental Kas Notif Biaya Laporan Pemantau UjiBeban Setup Code; do
    printf '\n// ================= %s.gs =================\n' "$f"
    cat "apps-script/$f.gs"
  done
} > apps-script-gabungan/Code.gs
cp apps-script/appsscript.json apps-script-gabungan/
