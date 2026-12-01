#!/usr/bin/env bash
# Bukti redirect 308 lama->baru dan status route baru.
# Dijalankan terhadap `npm run start -p 3211` (build produksi).
set -u
B=http://127.0.0.1:3211

tanya() { # label metode path [data]
  local label="$1" metode="$2" path="$3" data="${4:-}"
  if [ -n "$data" ]; then
    out=$(curl -s -o /dev/null -D - -X "$metode" -H 'content-type: application/json' -d "$data" "$B$path")
  else
    out=$(curl -s -o /dev/null -D - -X "$metode" "$B$path")
  fi
  status=$(printf '%s' "$out" | awk 'NR==1{print $2}')
  loc=$(printf '%s' "$out" | grep -i '^location:' | tr -d '\r' | sed 's/^[Ll]ocation: //')
  printf '%-28s %-5s %-26s -> %s %s\n' "$label" "$metode" "$path" "$status" "$loc"
}

echo "=== PATH LAMA (harus 308 + Location path baru) ==="
tanya lama-masuk   GET /masuk
tanya lama-masuk-q GET "/masuk?kode=ABCD1234"
tanya lama-akun    GET /akun
tanya lama-privasi GET /privasi
tanya lama-harga   GET /harga
tanya lama-harga-id GET /harga/bulanan
tanya lama-bayar   GET /harga/bayar
tanya lama-unduh   GET /unduh
tanya lama-fitur   GET /fitur
tanya lama-format  GET /format
tanya lama-panduan GET /panduan
tanya lama-tentang GET /tentang
tanya lama-keluar  GET /keluar
tanya html-index   GET /index.html
tanya html-format  GET /format.html
tanya html-panduan GET /panduan.html
tanya html-tentang GET /tentang.html
tanya html-unduh   GET /unduh.html

echo
echo "=== PATH BARU ==="
tanya baru-login    GET /login
tanya baru-login-q  GET "/login?kode=ABCD1234&galat=x"
tanya baru-account  GET /account
tanya baru-logout   GET /logout
tanya baru-privacy  GET /privacy
tanya baru-pricing  GET /pricing
tanya baru-pricing-id GET /pricing/bulanan
tanya baru-checkout GET /checkout
tanya baru-download GET /download
tanya baru-features GET /features
tanya baru-formats  GET /formats
tanya baru-guide    GET /guide
tanya baru-about    GET /about
tanya baru-admin    GET /admin
tanya baru-admin-akun GET /admin/accounts
tanya baru-admin-perangkat GET /admin/devices
tanya baru-admin-pesanan GET /admin/orders
tanya baru-admin-kuota GET /admin/quota

echo
echo "=== ASET STATIS (tidak boleh ikut pindah) ==="
tanya exe-unduh     HEAD /unduh/NaoVert_1.0.0_x64-setup.exe
tanya page-unduh    GET /download

echo
echo "=== API TANPA SESI ==="
tanya api-kuota     GET /api/kuota
tanya api-buat-kosong POST /api/pair/buat '{}'
tanya api-buat-kode   POST /api/pair/buat '{"kode":"ABCD1234"}'
tanya api-buat-panjang POST /api/pair/buat "{\"kode\":\"$(printf 'x%.0s' $(seq 1 40))\"}"
tanya api-pair      POST /api/pair '{"kode":"ABCD1234"}'

echo
echo "=== ROBOTS / SITEMAP ==="
curl -s "$B/robots.txt" | tr -d '\r' | sed -n '1,12p'
echo "--- sitemap ---"
curl -s "$B/sitemap.xml" | tr -d '\r' | grep -o '<loc>[^<]*</loc>' | sed 's/<[^>]*>//g'
