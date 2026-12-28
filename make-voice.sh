#!/usr/bin/env bash
# Builds the game's spoken lines (game/voice.js). Put your own recordings in voice/family, named as in TODO.md, and run this again.
set -euo pipefail
cd "$(dirname "$0")"
docker build -q -t board-voice:local voice/tool >/dev/null
exec docker run --rm --network none --cap-drop ALL -u "$(id -u):$(id -g)" -v "$PWD:/w" board-voice:local
