#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

./scripts/build-wasm.sh

echo "Serving Painted Ignition at http://127.0.0.1:5173"
exec python3 -m http.server 5173 --bind 127.0.0.1 --directory web
