// The shared part of our Board games: players, seats, setup, real pieces, hints, sound, play log.
// The same file is used by Flashlight Monsters, Dino Dig, Leaky Boat and Beaver River. Each game is in game.js.
const Kit = (() => {
const W = 1920, H = 1080, TAU = Math.PI * 2, $ = (i) => document.getElementById(i), cv = $('c');
let g = cv.getContext('2d'), Q = 1;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const any = (l) => l[Math.random() * l.length | 0], shuffle = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
const near = (l, p) => { let b = null, bd = 1e9; for (const q of l) { const d = dist(q, p); if (d < bd) { b = q; bd = d; } } return b; };
// difference between two angles, -PI..PI
const turn = (a, b) => { const d = (a - b) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };

// ---------- seats and pieces ----------
// r turns things to face that player
const SEATS = { left: { x: 118, y: 540, r: 90 }, bottomLeft: { x: 560, y: 962, r: 0 }, right: { x: 1802, y: 540, r: -90 }, bottomRight: { x: 1360, y: 962, r: 0 }, top: { x: 960, y: 118, r: 180 } };
const KEYS = Object.keys(SEATS), SEATING = ['left', 'right', 'bottomLeft', 'bottomRight', 'top'];
const PIECES = {};
for (const [c, col, dk] of [['pink', '#ff2fa0', '#c3147a'], ['yellow', '#ffd21f', '#c99a00'], ['purple', '#7a57ff', '#4727c4'], ['orange', '#ff8a14', '#c65f00']]) for (const kind of ['robot', 'ship']) PIECES[c + ' ' + kind] = { id: c + ' ' + kind, kind, col, dk };
Object.values(PIECES).forEach((p, i) => { const a = i / 8 * TAU + .39; p.x = 960 + Math.cos(a) * 330; p.y = 540 + Math.sin(a) * 225; });
// Board's number for each Arcade piece (0 is a finger). "Wrong colors?" in the menu asks instead, if a Board disagrees.
const ARCADE = { 1: 'yellow robot', 2: 'purple robot', 3: 'orange robot', 4: 'pink robot', 5: 'pink ship', 6: 'yellow ship', 7: 'purple ship', 8: 'orange ship' };
const PLAIN = { id: '', kind: '', col: '#fff6df', dk: '#c9bfa4' };
// a point in a player's own terms: u to their right, v toward them
const loc = (k, u, v = 0) => { const p = SEATS[k], r = p.r * Math.PI / 180; return { x: p.x + Math.cos(r) * u - Math.sin(r) * v, y: p.y + Math.sin(r) * u + Math.cos(r) * v }; };

let game = null, S = null, phase = 'menu', running = false, mid = false, clock = 0, seats = {}, worn = {}, lobby = null, P = {}, map = {};
const fingers = new Map(), bits = [];
let mem = { wins: 0, known: {}, ask: false, who: null, seat: {}, lv: {} };
const store = () => 'board-' + game.id;
const keep = () => { try { localStorage.setItem(store(), JSON.stringify(mem)); } catch (e) {} api.onKeep?.(); };
const level = (k) => (seats[k] && mem.lv[seats[k].id]) || 1, look = (k) => PIECES[worn[k]] || PLAIN;

// ---------- sound ----------
let ac = null, sound = true, hiss = null;
function note(f, t = 0, d = .25, v = .12, type = 'sine', to) { if (!sound || !ac) return; const o = ac.createOscillator(), a = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(v, s + .02); a.gain.exponentialRampToValueAtTime(.0008, s + d); o.connect(a).connect(ac.destination); o.start(s); o.stop(s + d + .05); }
const tune = (fs, gap = .12, d = .3, type) => fs.forEach((f, i) => note(f, i * gap, d, .11, type));
// a short rush of noise: digging, splashing, crashing
function rush(f = 900, d = .15, v = .1) { if (!sound || !ac) return; if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const b = hiss.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), q = ac.createBiquadFilter(), a = ac.createGain(), t = ac.currentTime; s.buffer = hiss; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = .8; a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(q).connect(a).connect(ac.destination); s.start(t, Math.random() * .5, d + .05); }
const giggle = (v = 0) => { for (let i = 0; i < 4; i++) note(620 + v * 60 + (i % 2) * 130, i * .075, .09, .07, 'triangle'); };
// Spoken lines are sound files in voice.js, because Board has no speech of its own. Only the newest line waits its turn.
const LINES = window.VOICE || {}, clips = {}; let talking = null, waiting = null, voice = 'untested';
function loadVoice() { for (const id in LINES) clips[id] ??= ac.decodeAudioData(Uint8Array.from(atob(LINES[id]), (c) => c.charCodeAt(0)).buffer).then((b) => (clips[id] = b)).catch(() => { clips[id] = null; }); }
function hush() { const t = talking; talking = waiting = null; if (t) { clearTimeout(t.timer); try { t.src?.stop(); } catch (e) {} } }
async function say(id, urgent) { if (!sound || !ac || !LINES[id]) return; if (talking && !urgent) { waiting = { id, at: Date.now() }; return; } hush(); const me = talking = { id }, b = await clips[id]; if (talking !== me) return; if (!b) { talking = null; return; } const s = me.src = ac.createBufferSource(), t0 = ac.currentTime; s.buffer = b; s.connect(ac.destination); s.start(); me.timer = setTimeout(() => { if (talking !== me) return; voice = ac.currentTime > t0 ? 'works' : 'silent'; const w = waiting; talking = waiting = null; if (w && Date.now() - w.at < 5000) say(w.id); }, b.duration * 1000 + 120); }

// ---------- drawing ----------
function ell(x, y, rx, ry, c, r = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), r, 0, TAU); g.fill(); }
function ring(x, y, r, c, w = 6, a = 0, b = TAU) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(0, r), a, b); g.stroke(); }
function rr(x, y, w, h, r, c, a) { g.save(); if (a) { g.translate(x + w / 2, y + h / 2); g.rotate(a); g.translate(-x - w / 2, -y - h / 2); } g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore(); }
function poly(p, c, line, w) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w || 5; g.stroke(); } }
function line(p, c, w = 8) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
function text(s, x, y, z, c, r = 0) { g.save(); g.translate(x, y); g.rotate(r * Math.PI / 180); g.font = `800 ${z}px "Baloo 2",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); }
function star(x, y, r, c, a = 0, line) { const p = []; for (let i = 0; i < 10; i++) { const q = a - Math.PI / 2 + i * Math.PI / 5, s = i % 2 ? r * .48 : r; p.push([x + Math.cos(q) * s, y + Math.sin(q) * s]); } poly(p, c, line); }
function at(x, y, r, z, f) { g.save(); g.translate(x, y); if (r) g.rotate(r); if (z !== 1) g.scale(z, z); f(); g.restore(); }
function robot(c, d) { ell(0, 62, 40, 15, d); ell(-19, 52, 20, 17, c); ell(19, 52, 20, 17, c); rr(-31, 2, 62, 54, 20, c); ell(-36, 26, 11, 19, d, .2); ell(36, 26, 11, 19, d, -.2); rr(-17, 14, 34, 24, 8, d); rr(-20, -6, 40, 10, 5, '#4d4a45'); rr(-45, -62, 90, 60, 20, c); rr(-45, -14, 90, 12, 9, d); for (const x of [-21, 21]) { ell(x, -33, 15, 15, d); ell(x - 1, -35, 12, 12, '#fff6df'); ell(x, -34, 5, 6, '#2a2530'); } rr(-10, -70, 20, 10, 4, '#4d4a45'); ell(0, -79, 10, 10, c); }
function ship(c, d) { poly([[-9, -78], [9, -78], [46, 22], [62, 22], [62, 62], [40, 62], [34, 44], [0, 20], [-34, 44], [-40, 62], [-62, 62], [-62, 22], [-46, 22]], c); poly([[0, -56], [27, 14], [0, -6], [-27, 14]], '#4d4a45'); poly([[0, 4], [20, 20], [20, 30], [0, 14], [-20, 30], [-20, 20]], d); poly([[-62, 54], [-40, 54], [-40, 62], [-62, 62]], d); poly([[62, 54], [40, 54], [40, 62], [62, 62]], d); }
// a drawing of a piece; a is the way it points
function token(L, x, y, a = 0, z = 1) { at(x, y, a, z, () => { ell(3, 6, 72, 72, '#00000055'); ell(0, 0, 69, 69, L.col); ell(0, 0, 62, 62, '#17303a'); g.scale(.8, .8); if (L.kind) (L.kind === 'robot' ? robot : ship)(L.col, L.dk); else star(0, 0, 40, L.col); }); }
// a pointing hand, drawn for the player it faces
function hand(x, y, r, z = 1, col = '#fff6df', al = 1) { g.save(); g.globalAlpha *= al; at(x, y, r * Math.PI / 180, z, () => { const m = (c, o) => { rr(-9 - o, -4 - o, 18 + o * 2, 46 + o * 2, 9 + o, c); rr(-22 - o, 28 - o, 52 + o * 2, 44 + o * 2, 18 + o, c); rr(-34 - o, 30 - o, 20 + o * 2, 30 + o * 2, 10 + o, c); }; m('#2a2530', 5); m('#fff6df', 0); rr(-22, 62, 52, 16, 6, col); }); g.restore(); }
function palm(x, y, r, z, c, al = 1) { g.save(); g.globalAlpha *= al; at(x, y, r * Math.PI / 180, z, () => { rr(-32, -14, 64, 62, 26, c); for (let i = 0; i < 4; i++) rr(-32 + i * 17, -56 - [0, 12, 12, 2][i], 14, 60, 7, c); rr(28, -8, 40, 16, 8, c, -.7); }); g.restore(); }
// bits: sparkles, dirt, drops, hearts
function puff(x, y, c = '#ffd977', n = 10, o = {}) { if (calm) n = Math.min(n, 3); for (let i = 0; i < n && bits.length < 220; i++) { const a = rnd(0, TAU), v = rnd(.3, 1) * (o.v || 260); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(.5, 1) * (o.r || 12), c: Array.isArray(c) ? any(c) : c, t: 0, d: rnd(.6, 1) * (o.d || .7), k: o.k || 'star' }); } }
function heart(x, y, r, c, a = 0) { at(x, y, a, r / 20, () => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 18); g.bezierCurveTo(-30, -4, -16, -24, 0, -9); g.bezierCurveTo(16, -24, 30, -4, 0, 18); g.fill(); }); }
function drawBits() { for (const b of bits) { const u = 1 - b.t / b.d, r = b.r * (.4 + .6 * u); g.globalAlpha = Math.min(1, u * 2); if (b.k === 'star') star(b.x, b.y, r * 1.4, b.c, b.t * 3); else if (b.k === 'heart') heart(b.x, b.y, r * 1.5, b.c); else ell(b.x, b.y, r, r, b.c); } g.globalAlpha = 1; }
// The way to the next thing: dots that swing through the middle, so something right beside your seat is still easy to notice.
function trail(p, to, col) { const c = { x: 960, y: 540 }, d = dist(p, to); if (d < 130) return; const f = clamp((dist(p, c) - 150) / 350, 0, .8) * clamp(1.7 - d / 520, .15, 1), m = { x: (p.x + to.x) / 2 * (1 - f) + c.x * f, y: (p.y + to.y) / 2 * (1 - f) + c.y * f }, n = clamp(d / 48 | 0, 5, 16); for (let i = 1; i < n; i++) { const u = (i + (calm ? 0 : clock * 2.2 % 1)) / n, v = 1 - u, x = v * v * p.x + 2 * v * u * m.x + u * u * to.x, y = v * v * p.y + 2 * v * u * m.y + u * u * to.y; if (dist({ x, y }, p) < 95 || dist({ x, y }, to) < 60) continue; ell(x, y, 15, 15, '#1a1626aa'); ell(x, y, 11, 11, col); } }
function hintAt(p, t) { trail(p, t, p.look.col); const r = (t.r || 74) + (calm ? 0 : Math.sin(clock * 5) * 7); ring(t.x, t.y, r + 4, '#1a162699', 16); ring(t.x, t.y, r, p.look.col, 9); if (t.rub || t.tap) { const q = SEATS[p.k].r, a = q * Math.PI / 180, u = t.tap ? 0 : Math.sin(clock * 6) * 40, v = t.tap ? 20 * Math.abs(Math.sin(clock * 5)) : 0; hand(t.x + Math.cos(a) * u - Math.sin(a) * v, t.y + Math.sin(a) * u + Math.cos(a) * v, q, 1.1, p.look.col); } }

// ---------- players ----------
function makePlayers() { P = {}; for (const k of KEYS) if (seats[k]) { const h = loc(k, 0), old = lobby?.spots[k]; P[k] = { k, name: seats[k].name, id: seats[k].id, level: level(k), look: look(k), x: h.x, y: h.y, px: h.x, py: h.y, a: SEATS[k].r * Math.PI / 180, d: 0, on: true, held: false, stuck: 0, rest: 0, pa: 0, n: 0, used: false, doing: '' }; if (real.on) { P[k].on = !!old?.on; } } }
const list = () => Object.values(P), active = () => list().filter((p) => p.on);
// call when a player gets something done: hints go away and the log knows they're not stuck
function did(p, what) { p.n++; p.stuck = 0; if (rec) { const q = rec.players[p.k]; if (q) { q.did[what] = (q.did[what] || 0) + 1; } } }

// ---------- fingers ----------
const inBox = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
const KNOB = 118, knob = (p) => ({ x: p.x + Math.sin(p.a) * KNOB, y: p.y - Math.cos(p.a) * KNOB });
function down(id, x, y) {
 const f = { id, x, y, px: x, py: y, x0: x, y0: y, t: 0 }; fingers.set(id, f); if (!running) return;
 if (phase === 'lobby') { if (lobbyDown(f)) return; if (!real.on) { const q = near(Object.values(lobby.loose), f); if (q && dist(q, f) < 85) { f.piece = q; q.by = id; } } return; }
 if (phase !== 'play') return;
 if (!real.on) { const turner = game.turns && list().find((p) => dist(knob(p), f) < 46); if (turner) { f.turn = turner; return; } const p = near(list().filter((p) => !p.held), f); if (p && dist(p, f) < 85) { f.piece = p; p.held = true; f.dx = p.x - x; f.dy = p.y - y; return; } }
 game.tap?.(S, f);
}
function move(id, x, y) { const f = fingers.get(id); if (!f) return; const d = Math.hypot(x - f.x, y - f.y); f.x = x; f.y = y; if (!running) return; if (f.turn) { f.turn.a = Math.atan2(x - f.turn.x, f.turn.y - y); f.turn.used = true; return; } if (f.piece) { f.piece.x = clamp(x + (f.dx || 0), 40, W - 40); f.piece.y = clamp(y + (f.dy || 0), 40, H - 40); return; } if (phase === 'play') game.rub?.(S, f, d); }
function up(id) { const f = fingers.get(id); fingers.delete(id); if (f?.piece) { f.piece.held = false; f.piece.by = null; } if (f && !f.piece && !f.turn && phase === 'play' && running) game.lift?.(S, f); }
// fingers that are playing, not holding a stand-in piece
const hands = () => [...fingers.values()].filter((f) => !f.piece && !f.turn);

// ---------- real pieces: board.js calls real.frame() with Board's contacts ----------
const real = { on: false, all: [], seen: new Map(), native: false,
 frame(l) {
  const k = devicePixelRatio || 1, b = cv.getBoundingClientRect(), ids = new Set(), pts = l.map((c) => ({ ...c, cx: c.x / k, cy: c.y / k, x: (c.x / k - b.left) / b.width * W, y: (c.y / k - b.top) / b.height * H }));
  this.all = pts.filter((c) => c.glyphId > 0 && !c.ended);
  if (phase === 'play') for (const q of list()) { const c = this.all.find((c) => c.glyphId === map[q.k]); q.on = !!c; q.held = !!c?.isTouched; if (c) { q.x = c.x; q.y = c.y; const a = c.orientation * Math.PI / 180; if (Math.abs(turn(a, q.a)) > .02) q.a = a; } }
  for (const c of pts) { if (c.glyphId > 0) continue; const w = this.seen.get(c.contactId); if (c.ended) { if (w) this.lift(c.contactId, w); continue; } ids.add(c.contactId);
   if (!w) { const el = document.elementFromPoint(c.cx, c.cy), ui = !!el && el !== cv && !!el.closest('button'), over = this.all.some((p) => dist(p, c) < 105); this.seen.set(c.contactId, { ui, el, over, cx: c.cx, cy: c.cy }); if (!ui && !over) down('b' + c.contactId, c.x, c.y); }   // a fingertip right beside a piece is the hand holding it
   else { w.cx = c.cx; w.cy = c.cy; if (!w.ui && !w.over) move('b' + c.contactId, c.x, c.y); } }
  for (const [id, w] of [...this.seen]) if (!ids.has(id)) this.lift(id, w);
 },
 lift(id, w) { this.seen.delete(id); if (w.ui) { if (!this.native && document.elementFromPoint(w.cx, w.cy) === w.el) w.el.closest('button')?.click(); } else if (!w.over) up('b' + id); },
 attach() { this.on = true; addEventListener('pointerdown', (e) => { if (e.isTrusted) this.native = true; }, true); document.body.classList.add('board'); $('teach').hidden = false; $('full').hidden = true; $('pause').hidden = true; } };

// ---------- setup: everyone puts a piece on their spot ----------
const LOCK = .8, PLAY = { x: 960, y: 540, r: 128 };
let roster = ['Bear', 'Fox', 'Owl', 'Frog', 'Cat'].map((name) => ({ id: name, name }));
function sit() { const now = roster.filter((p) => mem.who.includes(p.id)), free = [...SEATING]; seats = {}; for (const p of now) { const k = mem.seat[p.id]; if (free.includes(k)) { seats[k] = p; free.splice(free.indexOf(k), 1); } } for (const p of now) if (!Object.values(seats).includes(p)) seats[free.shift()] = p; }
function setup() { closeLog('left'); sit(); worn = {}; map = {}; bits.length = 0; fingers.clear(); lobby = { spots: {}, loose: {}, ready: 0, pick: null, ask: null }; if (!real.on) for (const q in PIECES) lobby.loose[q] = { x: PIECES[q].x, y: PIECES[q].y }; for (const k of KEYS) if (seats[k]) lobby.spots[k] = { ...loc(k, 0), fill: 0, on: false, id: null }; phase = 'lobby'; mid = running = true; $('panel').hidden = true; $('pause').hidden = real.on; say('setup', true); }
const pieceOf = (id) => mem.known[id] || (!mem.ask && ARCADE[id]) || null;
const choices = () => { const named = Object.values({ ...(mem.ask ? {} : ARCADE), ...mem.known }), l = Object.keys(PIECES).filter((q) => !named.includes(q)); return l.length ? l : Object.keys(PIECES); };
function lobbyDown(f) {
 if (lobby.ask) { const q = choices().find((q) => dist(PIECES[q], f) < 85); if (q) { mem.known[lobby.spots[lobby.ask].id] = q; keep(); lobby.ask = null; note(660, 0, .15); } return true; }
 if (lobby.ready && dist(PLAY, f) < PLAY.r + 20) { play(); return true; }
 const s = KEYS.find((k) => seats[k] && dist(loc(k, -205, 0), f) < 80);
 if (s) { const id = seats[s].id; mem.lv[id] = level(s) % 3 + 1; keep(); tune([440, 523, 659].slice(0, mem.lv[id]), .09, .2); return true; }
 const n = KEYS.find((k) => dist(loc(k, 205, 0), f) < 80);
 if (n) { if (lobby.pick == null) { if (seats[n]) { lobby.pick = n; note(440, 0, .15); } } else { const a = lobby.pick, p = seats[a], q = seats[n]; lobby.pick = null; if (a !== n) { delete seats[a]; if (q) seats[a] = q; seats[n] = p; for (const k in seats) mem.seat[seats[k].id] = k; keep(); tune([523, 440], .09, .2); for (const k of [a, n]) { delete worn[k]; if (seats[k]) lobby.spots[k] = { ...loc(k, 0), fill: 0, on: false, id: null }; else delete lobby.spots[k]; } } } return true; }
 return false;
}
function lobbyStep(dt) {
 const L = lobby, on = Object.keys(L.spots), was = L.ask; let n = 0; L.ask = null;
 for (const k of on) { const s = L.spots[k], c = real.on ? near(real.all, s) : near(Object.values(L.loose), s), ok = c && dist(c, s) < 95, id = ok ? (real.on ? c.glyphId : Object.keys(L.loose).find((q) => L.loose[q] === c)) : null;
  if (id && id !== s.id) { Object.assign(s, { id, fill: 0, on: false }); delete worn[k]; }
  const taken = id && on.some((q) => q !== k && L.spots[q].on && L.spots[q].id === id);
  s.fill = clamp(s.fill + (id && !taken ? dt / LOCK : -dt * 2), 0, 1);
  if (id && !taken) { const q = real.on ? pieceOf(id) : id; if (q) worn[k] = q; else if (s.fill >= 1) { L.ask ??= k; continue; } }
  if (s.fill >= 1 && !s.on) { s.on = true; map[k] = id; tune([392 + on.filter((q) => L.spots[q].on).length * 65, 587 + n * 40], .1, .45); puff(s.x, s.y, look(k).col, 14); if (!real.on && c.by == null) { c.x = s.x; c.y = s.y; } }
  if (s.fill <= 0) { s.on = false; s.id = null; delete worn[k]; } if (s.on) n++; }
 if (L.ask && L.ask !== was) say('which');
 if (n && n === on.length) { if (!L.ready) { tune([523, 659, 784, 1047], .12, .6); say('ready'); } L.ready += dt; } else L.ready = 0;
}
function lobbyDraw() {
 g.fillStyle = '#0c1020b8'; g.fillRect(0, 0, W, H); const L = lobby;
 for (const k of KEYS) { const q = SEATS[k], a = q.r * Math.PI / 180, s = L.spots[k], N = loc(k, 205, 0), lk = look(k);
  if (!s) { if (L.pick != null) { ring(N.x, N.y, 58, '#ffffff66', 5); text('+', N.x, N.y, 60, '#ffffff99'); } continue; }
  const u = calm ? .8 : clock * .7 % 1; ell(s.x, s.y, 104, 104, '#ffffff1c'); ring(s.x, s.y, 104, '#fff6df', 7); if (s.fill > 0) { ell(s.x, s.y, 100 * s.fill, 100 * s.fill, lk.col + 'cc'); ring(s.x, s.y, 104, lk.col, 14, -Math.PI / 2, -Math.PI / 2 + TAU * s.fill); }
  if (!s.fill) { const z = 1.5 - .55 * Math.min(1, u * 1.6); g.globalAlpha = u > .85 ? (1 - u) / .15 : Math.min(1, u * 4) * .85; at(s.x, s.y, a, z, () => { g.scale(.85, .85); ((KEYS.indexOf(k) + (clock * .7 | 0)) % 2 ? robot : ship)('#fff6df', '#b8b0a0'); }); g.globalAlpha = 1; }
  else if (s.on && real.on) ring(s.x, s.y, 122 + Math.sin(clock * 4) * 4, lk.col, 8);
  ell(N.x, N.y, 56, 56, L.pick === k ? '#ffd977' : '#17303a'); if (seats[k].pic?.complete && seats[k].pic.naturalWidth) at(N.x, N.y, a, 1, () => { g.save(); g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.clip(); g.drawImage(seats[k].pic, -52, -52, 104, 104); g.restore(); }); else text(seats[k].name[0], N.x, N.y, 56, L.pick === k ? '#2a2530' : '#fff6df', q.r); { const m = loc(k, 205, 78); if (m.x > 20 && m.y > 20 && m.x < W - 20 && m.y < H - 20) text(seats[k].name.slice(0, 10), m.x, m.y, 26, '#fff6df', q.r); }
  for (let i = 0; i < 3; i++) { const c = loc(k, -205 + (i - 1) * 48, i === 1 ? -14 : 6); star(c.x, c.y, 25, i < level(k) ? '#ffd977' : '#ffffff2e', a); } }
 if (!real.on) for (const q in L.loose) token(PIECES[q], L.loose[q].x, L.loose[q].y);
 if (L.ask) { g.fillStyle = '#0c1020d0'; g.fillRect(380, 200, 1160, 680); for (const q of choices()) token(PIECES[q], PIECES[q].x, PIECES[q].y, 0, 1.1); }
 else if (L.ready) { const z = 1 + (calm ? 0 : Math.sin(clock * 5) * .05); at(PLAY.x, PLAY.y, 0, z, () => { ell(0, 8, PLAY.r, PLAY.r, '#00000066'); ell(0, 0, PLAY.r, PLAY.r, '#ffd977'); poly([[-34, -56], [62, 0], [-34, 56]], '#3a2a10', '#3a2a10', 14); }); }
}

// ---------- play ----------
function play() { closeLog('restarted'); makePlayers(); bits.length = 0; for (const f of fingers.values()) f.piece = f.turn = null; phase = 'play'; mid = running = true; $('panel').hidden = true; $('pause').hidden = real.on; S = game.fresh(); S.t = 0; openLog(); say('start', true); }
function finish(title, msg) { if (phase !== 'play') return; mem.wins++; keep(); closeLog('finished'); phase = 'menu'; mid = false; hush(); say('end', true); show(title, msg, 'Play again', false); }
function step(dt) {
 clock += dt; for (const b of bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 2.5 * dt; b.vy *= 1 - 2.5 * dt; } for (let i = bits.length; i--;) if (bits[i].t >= bits[i].d) bits.splice(i, 1);
 if (phase === 'lobby') return lobbyStep(dt); if (phase !== 'play') return;
 S.t += dt; for (const p of list()) { p.d = p.on ? dist(p, { x: p.px, y: p.py }) : 0; if (p.d > 260 && real.on) p.d = 0; p.stuck += dt; p.rest = p.d > 1 || Math.abs(turn(p.a, p.pa)) > .01 ? 0 : p.rest + dt; p.pa = p.a; if (p.d > 1) p.used = true; }
 for (const f of fingers.values()) f.t += dt;
 game.step(S, dt); for (const p of list()) { p.px = p.x; p.py = p.y; } track(dt);
}
// Level 1 is always shown the next thing soon. Everyone sees it for their first go, and again when they get stuck.
const hinting = (p) => p.on && (p.level === 1 ? p.stuck > 1.2 : p.n < 1 ? p.stuck > 3 : p.stuck > [0, 0, 9, 13][p.level]);
function render() {
 g.setTransform(Q, 0, 0, Q, 0, 0); g.globalAlpha = 1; if (!S) S = game.fresh();
 g.save(); if (S.shake > 0 && !calm) g.translate(rnd(-9, 9) * S.shake, rnd(-9, 9) * S.shake); game.draw(S); g.restore();
 if (phase === 'play') { for (const p of list()) if (hinting(p)) { const t = game.need(S, p); if (t) hintAt(p, t); } if (!real.on) for (const p of list()) { if (game.turns) { const q = knob(p); line([[p.x, p.y], [q.x, q.y]], p.look.col, 8); ell(q.x, q.y, 25, 25, '#17303a'); ell(q.x, q.y, 19, 19, p.look.col); } token(p.look, p.x, p.y, p.a, p.held ? 1.06 : 1); } game.over?.(S); }
 drawBits(); if (phase === 'lobby') lobbyDraw();
}
// a colored glow under a real piece
const glow = (p, r = 100) => { if (p.on) { ell(p.x, p.y, r, r, p.look.col + '44'); ring(p.x, p.y, r, p.look.col, 8); } };

// ---------- play log ----------
let rec = null; const logs = [];
function openLog() { rec = { id: Date.now().toString(36), v: 1, game: game.id, at: new Date().toISOString(), end: 'unfinished', secs: 0, board: real.on, events: [], fps: 0, slow: 0, errors: [], players: {} }; rec.w = { n: 0, ms: 0 }; for (const p of list()) rec.players[p.k] = { name: p.name, level: p.level, piece: p.look.id, did: {}, time: {}, still: 0, off: 0, gap: 0 }; }
const event = (what) => rec?.events.push({ at: Math.round(rec.secs), what });
function track(dt) { if (!rec) return; rec.secs += dt; for (const p of list()) { const q = rec.players[p.k], w = p.doing || 'playing'; q.time[w] = (q.time[w] || 0) + dt; if (!p.on) q.off += dt; else if (p.d < .5) q.still += dt; q.gap = Math.max(q.gap, p.stuck); } }
function closeLog(end) { if (!rec) return; const r = rec; rec = null; r.end = end; r.fps = r.w.ms ? Math.round(1000 * r.w.n / r.w.ms) : 0; delete r.w; r.voice = voice; r.result = game.result?.(S) || {}; const tidy = (o) => { for (const k in o) if (typeof o[k] === 'number') o[k] = Math.round(o[k] * 10) / 10; else if (o[k] && typeof o[k] === 'object') tidy(o[k]); }; tidy(r); r.players = Object.values(r.players); logs.push(r); if (real.on) printLog(r); }
function printLog(r) { const b = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(r)))), n = Math.ceil(b.length / 800); for (let i = 0; i < n; i++) console.warn(`KIT1 ${r.id} ${i + 1}/${n} ${b.slice(i * 800, i * 800 + 800)}`); }
addEventListener('error', (e) => { if (rec && rec.errors.length < 5) rec.errors.push(String(e.message).slice(0, 160)); });

// ---------- menus ----------
function pick(ids) { mem.who = ids; keep(); who(); sit(); }
function who() { const box = $('who'); box.replaceChildren(...roster.map((p) => { const b = document.createElement('button'), i = document.createElement('i'); b.dataset.id = p.id; b.setAttribute('aria-pressed', mem.who.includes(p.id)); if (p.url) i.style.backgroundImage = `url("${p.url}")`; else i.textContent = (p.name || '?')[0]; b.append(i, p.name); return b; })); if (api.addPlayer) { const b = document.createElement('button'), i = document.createElement('i'); b.dataset.add = 1; i.textContent = '+'; b.append(i, 'Add'); box.append(b); } }
function setRoster(l) { const old = roster.map((p) => p.id); roster = l.map((p) => { const q = { ...p }; if (p.url) { q.pic = new Image(); q.pic.src = p.url; } return q; }); const keepers = mem.who.filter((id) => roster.some((p) => p.id === id)), added = roster.map((p) => p.id).filter((id) => !old.includes(id) && !keepers.includes(id)); pick([...keepers, ...added].slice(0, 5)); if (!mid) again = false; }
function show(t, m, go, paused) { running = false; $('panel').hidden = false; $('pause').hidden = true; $('title').textContent = t; $('msg').textContent = m; $('go').textContent = go; $('again').hidden = !paused; $('who').hidden = !!paused; $('redo').hidden = go !== 'Play again'; again = go === 'Play again'; }
let again = false;
function menu() { closeLog('left'); phase = 'menu'; mid = false; S = game.fresh(); show(game.name, game.blurb, 'Set up', false); }
// Play again keeps everyone's piece and seat; changing who plays goes back through setup
function go() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); loadVoice(); } catch (e) {} if (mid) { $('panel').hidden = true; $('pause').hidden = real.on; running = true; return; } if (again && list().length === mem.who.length && list().every((p) => mem.who.includes(p.id))) return play(); setup(); }
const pause = () => { if (running) { fingers.clear(); for (const p of list()) p.held = false; show('Paused', 'Everything will wait for you.', 'Keep playing', true); hush(); } };
let slow = 0, seen = 0, last = 0;
function pace(ms) { if (ms > 200) return; slow += ms; if (++seen < 90) return; if (slow / seen > 22 && Q > .5) { Q = Q > .7 ? 2 / 3 : .5; cv.width = W * Q; cv.height = H * Q; } slow = seen = 0; }
function loop(t) { if (last) { pace(t - last); if (rec && running && t - last < 1000) { rec.w.n++; rec.w.ms += t - last; if (t - last > 50) rec.slow++; } } const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (running) step(dt); else clock += dt; render(); requestAnimationFrame(loop); }
function start(G) {
 game = G; try { mem = { ...mem, ...JSON.parse(localStorage.getItem(store()) || '{}') }; } catch (e) {}
 if (!mem.who?.some((id) => roster.some((p) => p.id === id))) mem.who = roster.map((p) => p.id); pick(mem.who.filter((id) => roster.some((p) => p.id === id)));
 cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (real.on) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} down(e.pointerId, ...inBox(e)); });
 cv.addEventListener('pointermove', (e) => real.on || move(e.pointerId, ...inBox(e))); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => real.on || up(e.pointerId));
 cv.addEventListener('contextmenu', (e) => e.preventDefault());
 cv.addEventListener('wheel', (e) => { if (real.on || phase !== 'play') return; const [x, y] = inBox(e), p = near(list(), { x, y }); if (p && dist(p, { x, y }) < 120) { e.preventDefault(); p.a += Math.sign(e.deltaY) * .14; } }, { passive: false });
 $('go').onclick = go; $('again').onclick = play; $('redo').onclick = () => { again = false; go(); }; $('pause').onclick = pause;
 $('teach').onclick = () => { mem.known = {}; mem.ask = true; keep(); again = false; mid = false; go(); };
 $('snd').onclick = (e) => { sound = !sound; e.target.setAttribute('aria-pressed', sound); e.target.textContent = sound ? 'Sound on' : 'Sound off'; if (!sound) hush(); };
 $('full').onclick = () => { try { (document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen())?.catch?.(() => {}); } catch (e) {} };
 $('who').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.add) return api.addPlayer(); const id = b.dataset.id, on = mem.who.includes(id); if ((on && mem.who.length === 1) || (!on && mem.who.length === 5)) return; pick(on ? mem.who.filter((q) => q !== id) : [...mem.who, id]); });
 document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
 game.init?.(); menu(); requestAnimationFrame(loop);
}
const api = { W, H, TAU, calm, rnd, clamp, dist, any, shuffle, near, turn, SEATS, KEYS, PIECES, loc, note, tune, rush, giggle, say, hush, ell, ring, rr, poly, line, text, star, heart, at, token, robot, ship, hand, palm, puff, trail, hintAt, hinting, glow, did, list, active, hands, fingers, real, event, finish, start, step, render, play, setup, menu, pause, setRoster, pick, printLog, closeLog, logs, LINES, down, move, up,
 resume() { if (mid && !running) go(); }, remember(m) { Object.assign(mem, m); }, onKeep: null, addPlayer: null, setSound(v) { sound = v; },
 // draw somewhere else for a moment (backgrounds and sprites are painted once and reused)
 paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; const o = g; g = c.getContext('2d'); f(g, c); g = o; return c; }, onto(ctx, f) { const o = g; g = ctx; f(ctx); g = o; },
 get g() { return g; }, get S() { return S; }, get clock() { return clock; }, get phase() { return phase; }, get running() { return running; }, get mem() { return mem; }, get seats() { return seats; }, get worn() { return worn; }, get lobby() { return lobby; }, get players() { return P; }, get game() { return game; }, get scale() { return Q; } };
return api;
})();
window.Kit = Kit;
