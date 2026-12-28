"""Speaks any missing line with the computer voice, then packs every line into game/voice.js. A recording in voice/family wins."""
import array, base64, json, math, pathlib, subprocess, sys, wave
root = pathlib.Path('/w/voice'); lines = json.loads((root / 'lines.json').read_text())
auto = root / 'computer'; auto.mkdir(exist_ok=True); said = auto / 'said.json'; old = json.loads(said.read_text()) if said.exists() else {}
todo = [k for k in lines if old.get(k) != lines[k] or not (auto / f'{k}.wav').exists()]
if todo:
    from piper import PiperVoice, SynthesisConfig
    v = PiperVoice.load('/voice/v.onnx')
    for k in todo:
        with wave.open(str(auto / f'{k}.wav'), 'wb') as w: v.synthesize_wav(lines[k], w, syn_config=SynthesisConfig(length_scale=1.08))
    said.write_text(json.dumps(lines, indent=1))
EXT = ('.wav', '.mp3', '.m4a', '.ogg', '.opus', '.webm', '.aac', '.flac')
FF, TARGET = ['ffmpeg', '-v', 'error'], -17
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB'
out, mine = {}, []
for k in lines:
    own = next((f for f in sorted((root / 'family').iterdir()) if f.stem == k and f.suffix.lower() in EXT), None)
    if own: mine.append(k)
    # cut silence at both ends, then make every line equally loud (ffmpeg's own loudness filter needs clips over 3 s)
    src = str(own or auto / f'{k}.wav')
    raw = subprocess.run([*FF, '-i', src, '-ac', '1', '-ar', '44100', '-af', f'highpass=f=70,{TRIM},areverse,{TRIM},areverse', '-f', 's16le', '-'], capture_output=True)
    pcm = array.array('h', raw.stdout)
    if raw.returncode or len(pcm) < 8000: sys.exit(f'{k}: {raw.stderr.decode() or "no sound in the file"}')
    gain = min(30, TARGET - 20 * math.log10(math.sqrt(sum(s * s for s in pcm) / len(pcm)) / 32768 + 1e-9))
    r = subprocess.run([*FF, '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', '-', '-af', f'volume={gain:.1f}dB:precision=float,alimiter=limit=0.89:level=false', '-b:a', '56k', '-f', 'mp3', '-'], input=raw.stdout, capture_output=True)
    if r.returncode: sys.exit(f'{k}: {r.stderr.decode()}')
    out[k] = base64.b64encode(r.stdout).decode()
(root.parent / 'game/voice.js').write_text('window.VOICE=' + json.dumps(out) + '\n')
print(f'{len(out)} lines, {len(mine)} recorded by people. Still the computer voice: {", ".join(k for k in lines if k not in mine) or "none"}')
stray = [f.name for f in (root / 'family').iterdir() if f.stem not in lines and not f.name.startswith('.')]
if stray: print('Not used, no line has this name:', ', '.join(stray))
