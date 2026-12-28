#!/usr/bin/env bash
# Builds the installable Board game inside the Node container. Needs Docker and the Arcade piece model.
set -euo pipefail
cd "$(dirname "$0")"
model="${1:-}"; mkdir -p board-app/public
if [ -z "$model" ] && [ ! -f board-app/public/model.tflite ]; then
  model=$(find "$HOME/Downloads" -maxdepth 1 -iname '*arcade*.tflite' ! -iname '*thrasos*' -printf '%T@ %p\n' | sort -rn | head -1 | cut -d' ' -f2-)
  [ -n "$model" ] || { echo "No Arcade model found. Download 'Arcade' from https://dev.board.fun/downloads into ~/Downloads, then run this again (or pass its path)."; exit 1; }
fi
if [ -n "$model" ]; then
  echo "Using model: $model"; cp -- "$model" board-app/public/model.tflite
fi
sha256sum board-app/public/model.tflite | cut -c1-12 | sed 's/^/Model checksum starts: /'
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/w -w /w/board-app \
  mcr.microsoft.com/devcontainers/javascript-node:22-bookworm sh -c 'npm ci --no-audit --no-fund && npm run pack'
echo; echo "Ready: $PWD/board-app/leaky-boat.webapp.zip"
