#!/usr/bin/env bash
# Ofis bilgisayarı için tek klasörlük Windows paketi üretir: release/IsTakip-Windows.zip
# Bilgisayarda yalnızca Node.js (22+) gerekir; veritabanı gömülüdür (PGlite).
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build -w @istakip/admin
npx --workspace @istakip/api tsup --config apps/api/tsup.bundle.config.ts
OUT=release/IsTakip
rm -rf release && mkdir -p "$OUT/app/node_modules/@electric-sql"
cp apps/api/dist-bundle/server.js "$OUT/app/"
cp -r apps/api/drizzle "$OUT/app/drizzle"
cp -r apps/admin/dist "$OUT/app/admin"
cp -r node_modules/@electric-sql/pglite "$OUT/app/node_modules/@electric-sql/"
echo '{"type":"module","private":true}' > "$OUT/app/package.json"
cp -r windows/. "$OUT/"
sed 's/$/\r/' docs/windows-kurulum.md > "$OUT/KURULUM.txt"
(cd release && zip -qr IsTakip-Windows.zip IsTakip)
ls -lh release/IsTakip-Windows.zip
