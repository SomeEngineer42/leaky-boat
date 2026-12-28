// Plays whole rounds with simulated players and no screen: node test/table.mjs   (or ./test.sh, which needs only Docker)
// These players know what to do next, so they show timing, waiting and dead ends. They can't show whether a real child understands it.
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import { availableParallelism } from 'node:os'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const dir = new URL('../game/', import.meta.url), bad = [], ok = (n, v) => { if (!v) bad.push(n); };
const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k in t ? t[k] : any(), set: (t, k, v) => (t[k] = v, true), apply: () => any() });
const el = () => { const o = { style: {}, dataset: {}, classList: { add() {} }, children: [], hidden: false, width: 1920, height: 1080, on: {}, addEventListener(n, f) { (o.on[n] ??= []).push(f); }, setAttribute() {}, append() {}, replaceChildren() {}, getContext: () => any(), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }), toDataURL: () => '', closest: () => null }; return o; };
export function table() {
 const els = {}, w = { console: { ...console, warn() {} }, Math, JSON, Date, Object, Array, Map, Set, Promise, Uint8Array, TextEncoder, btoa, atob, performance, setTimeout: (f) => (f(), 0), clearTimeout() {}, requestAnimationFrame() {}, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, Image: class {}, Path2D: class {}, addEventListener() {}, document: { hidden: false, body: el(), addEventListener() {}, createElement: el, getElementById: (i) => (els[i] ??= el()), elementFromPoint: () => els.c } };
 w.window = w; vm.createContext(w); for (const f of ['kit.js', 'game.js']) vm.runInContext(readFileSync(new URL(f, dir), 'utf8'), w, { filename: f }); w.Kit.setSound(false); return { Kit: w.Kit, els };
}
// speed in pixels a second, turning in radians a second, share of time distracted, level. Guesses, not measurements.
// seek: seconds spent digging in the wrong place before finding a hidden thing.
export const SEEK = { three: 7, four: 6, six: 4, adult: 3, away: 0 };
export const KID = { three: [300, 1.6, .4, 1], four: [430, 2.2, .25, 1], six: [700, 3.5, .12, 2], adult: [1000, 5, .05, 3], away: [0, 0, 1, 1] };
const DT = 1 / 30, SEATS = ['left', 'right', 'bottomLeft', 'bottomRight', 'top'];
export function round(kinds, { max = 420, piecesOnly = false, onStep } = {}) {
 const t = table(), K = t.Kit; K.setRoster(kinds.map((k, i) => ({ id: 'p' + i, name: k }))); K.mem.lv = Object.fromEntries(kinds.map((k, i) => ['p' + i, KID[k][3]])); K.setup();
 Object.keys(K.seats).forEach((k, i) => Object.assign(Object.values(K.lobby.loose)[i], K.lobby.spots[k])); for (let i = 0; i < 40; i++) K.step(DT); ok('everyone locks in', K.lobby.ready > 0); K.down(99, 960, 540); K.up(99); ok('play button starts', K.phase === 'play');
 const b = {}, gap = {}, idle = {}, S = K.S; let secs = 0; for (const p of K.list()) { b[p.k] = { away: 0, t: 0 }; gap[p.k] = idle[p.k] = 0; }
 while (K.phase === 'play' && secs < max) { secs += DT;
  for (const p of K.list()) { const kind = kinds[+p.id.slice(1)], [v, spin, lazy] = KID[kind], q = b[p.k], id = 10 + SEATS.indexOf(p.k); q.t += DT;
   if (kind === 'away' || (q.away -= DT) > 0) continue; if (Math.random() < lazy * DT / 1.5 / (1 - lazy)) { q.away = 1.5; continue; }
   const n = K.game.need(S, p); if (!n) { idle[p.k] += DT; continue; }
   if (n.tap) { if (!((q.t * 30 | 0) % 12)) { K.down(id, n.x, n.y); K.up(id); } continue; }
   if (n.touch) { q.down || K.down(id, n.x, n.y); q.down = 1; K.move(id, n.x + Math.sin(q.t * 9) * 40, n.y); if (!n.keep || S.t % 9 < .1) { K.up(id); q.down = 0; } continue; }
   if (n.b && n.b.st === 'buried' && q.seen !== n.b) { q.seen = n.b; q.seek = SEEK[kind] * (.5 + Math.random()); q.off = [Math.random() * 400 - 200, Math.random() * 400 - 200]; }
   if (n.b && q.seek > 0) { q.seek -= DT; n.x = K.clamp(n.x + q.off[0], 60, 1860); n.y = K.clamp(n.y + q.off[1], 60, 1020); }
   let to = n; if (n.rub) to = { x: n.x + Math.sin(q.t * 8) * (n.rub === true ? 45 : n.rub), y: n.y + Math.cos(q.t * 5) * (n.rub === true ? 20 : n.rub) };
   if (n.aim) { const a = Math.atan2(n.x - p.x, p.y - n.y), d = K.turn(a, p.a); p.a += K.clamp(d, -spin * DT, spin * DT); if (K.dist(p, n) < 380) continue; to = { x: n.x + (p.x - n.x) * .3, y: n.y + (p.y - n.y) * .3 }; }
   if (n.a != null) p.a += K.clamp(K.turn(n.a, p.a), -spin * DT, spin * DT);
   const d = K.dist(p, to), s = Math.min(1, v * DT / (d || 1)); p.x += (to.x - p.x) * s; p.y += (to.y - p.y) * s; }
  K.step(DT); if (!((secs * 30 | 0) % 15)) K.render(); onStep?.(K, secs); for (const p of K.list()) gap[p.k] = Math.max(gap[p.k], p.stuck); }
 const log = K.logs.at(-1), r = {}; for (const p of K.list()) r[kinds[+p.id.slice(1)] + ' ' + p.k] = { did: Object.values(log?.players.find((q) => q.name === kinds[+p.id.slice(1)] && q.piece === p.look.id)?.did || {}).reduce((a, c) => a + c, 0), longestGap: Math.round(gap[p.k]), nothingToDo: Math.round(idle[p.k]) };
 return { secs: Math.round(secs), ended: K.phase !== 'play', result: log?.result, acts: log?.events.map((e) => `${e.what}@${e.at}`).join(' '), players: r, K };
}
export const FAMILY = ['three', 'four', 'six', 'adult', 'adult'];
const PARTIES = { family: FAMILY, 'kids only': ['three', 'four', 'six'], 'slow little ones': ['three', 'three'], 'one alone': ['six'], adults: ['adult', 'adult', 'adult'], 'one walked away': ['four', 'six', 'away'] };
// each round runs in its own worker, a few at a time
const JOBS = [...Object.keys(PARTIES).flatMap((n) => [n, n]), 'real pieces', 'extra'];
async function job(n) {
 const out = [];
 if (PARTIES[n]) { const { K, ...r } = round(PARTIES[n]); ok(n + ': round ends', r.ended); ok(n + ': 90 s to 4 min', r.secs >= 90 && r.secs <= 240); out.push(`${n.padEnd(18)} ${r.secs}s ${JSON.stringify(r.result)} ${r.acts}`); for (const k in r.players) { out.push(`    ${k.padEnd(20)} ${JSON.stringify(r.players[k])}`); if (!k.startsWith('away')) { ok(`${n}: ${k} gets something done`, r.players[k].did > 0); ok(`${n}: ${k} is never stuck for 45 s`, r.players[k].longestGap < 45); } } }
 // real pieces through real.frame, the way Board sends them
 if (n === 'real pieces') { const { Kit: K } = table(); K.real.attach(); K.setRoster([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]); K.setup(); const s = K.lobby.spots, [k1, k2] = Object.keys(s), c = (id, glyphId, x, y, orientation = 0, isTouched = true) => ({ contactId: id, glyphId, x, y, orientation, isTouched, ended: false });
  let l = [c(1, 1, s[k1].x, s[k1].y), c(2, 8, s[k2].x, s[k2].y)]; for (let i = 0; i < 40; i++) { K.real.frame(l); K.step(DT); } ok('real pieces set colors', K.worn[k1] === 'yellow robot' && K.worn[k2] === 'orange ship'); K.real.frame([...l, c(5, 0, 960, 540)]); ok('finger presses play', K.phase === 'play');
  l = [c(1, 1, 700, 400, 90), c(2, 8, 1200, 400, 0, false)]; K.real.frame(l); K.step(DT); const p = K.players[k1]; ok('piece moves', p.x === 700 && p.y === 400); ok('90 degrees points right', Math.abs(Math.sin(p.a) - 1) < .01); ok('let go is seen', !K.players[k2].held && K.players[k2].on);
  K.real.frame([l[1]]); K.step(DT); ok('lifted piece is off', !p.on); for (let i = 0; i < 300; i++) { K.real.frame(i % 60 < 30 ? l : []); K.step(DT); if (i % 20 === 0) K.render(); } K.pause(); ok('pause', !K.running); K.resume(); ok('resume', K.running); K.menu(); }
 if (n === 'extra') { const extra = await import('./extra.mjs').catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }); await extra?.default({ table, round, ok, DT }); }
 return { out, bad };
}
if (!isMainThread && workerData?.job) parentPort.postMessage(await job(workerData.job));
else if (process.argv[1]?.endsWith('table.mjs')) {
 const got = [], todo = JOBS.map((n, i) => [n, i]), next = async () => { for (let j; (j = todo.shift());) got[j[1]] = await new Promise((res) => { const w = new Worker(new URL(import.meta.url), { workerData: { job: j[0] } }); let r; w.on('message', (m) => r = m); w.on('error', (e) => { console.error(e); r = { out: [], bad: [`${j[0]}: crashed: ${e.message}`] }; }); w.on('exit', () => res(r || { out: [], bad: [`${j[0]}: no result`] })); }); };
 await Promise.all(Array.from({ length: +process.env.WORKERS || Math.max(1, Math.min(6, availableParallelism() - 2)) }, next));
 for (const r of got) { r.out.forEach((l) => console.log(l)); bad.push(...r.bad); }
 console.log(bad.length ? 'FAILED: ' + [...new Set(bad)].join('; ') : 'All checks passed'); process.exitCode = bad.length ? 1 : 0;
}
