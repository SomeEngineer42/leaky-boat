#!/usr/bin/env bash
# Plays 12 whole rounds with simulated players, without a screen. Needs only Docker.
set -euo pipefail
cd "$(dirname "$0")"
exec docker run --rm --network none -v "$PWD":/w:ro -w /w ${WORKERS:+-e WORKERS} mcr.microsoft.com/devcontainers/javascript-node:22-bookworm node test/table.mjs
