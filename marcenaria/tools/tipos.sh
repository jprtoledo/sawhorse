#!/bin/sh
# Gera core/*.d.ts a partir dos JSDoc (o app em TypeScript importa o motor por eles).
set -e
cd "$(dirname "$0")/../core"
tmp=$(mktemp -d)
rm -f ./*.d.ts
../../node_modules/.bin/tsc --allowJs --declaration --emitDeclarationOnly \
  --target es2022 --module esnext --moduleResolution bundler --skipLibCheck --outDir "$tmp" \
  engine.js expr.js geom.js plano.js biblioteca.js zip.js colisoes.js xlsx.js compra.js cortecloud.js
cp "$tmp"/*.d.ts .
rm -rf "$tmp"
