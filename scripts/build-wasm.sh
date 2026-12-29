#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BLOOD_BIN=""
if [[ -n "${BLOOD:-}" ]] && command -v "$BLOOD" >/dev/null 2>&1; then
  BLOOD_BIN="$BLOOD"
elif command -v blood >/dev/null 2>&1; then
  BLOOD_BIN="$(command -v blood)"
elif [[ -x "$HOME/.blood/bin/blood" ]]; then
  BLOOD_BIN="$HOME/.blood/bin/blood"
elif [[ -x "/home/juan/.local/bin/blood" ]]; then
  BLOOD_BIN="/home/juan/.local/bin/blood"
else
  echo "Error: could not locate 'blood' compiler (checked \$BLOOD, PATH, \$HOME/.blood/bin/blood, /home/juan/.local/bin/blood)" >&2
  exit 1
fi

mkdir -p web

SCB_SRC_DIR="/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework/public/sanctuaries"
if [[ ! -f "web/sanctuaries/origins.bin" ]] && [[ -d "$SCB_SRC_DIR" ]] && command -v node >/dev/null 2>&1; then
  echo "Packing PISB1 sanctuary binaries into web/sanctuaries/..."
  node scripts/pack-sanctuaries.mjs
fi

"$BLOOD_BIN" build painted_ignition \
  --target wasm32-unknown-unknown \
  --emit cdylib \
  -o web/painted_ignition.wasm

SIZE_BYTES="$(wc -c < web/painted_ignition.wasm)"
echo "Built web/painted_ignition.wasm (${SIZE_BYTES} bytes)"
