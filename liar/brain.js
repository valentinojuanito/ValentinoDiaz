// The AI. It receives a view (what one player may know), squeezes it into one number,
// and looks up how often to do each thing. Nothing here can reach the other hand.
import { Q, N, E, R, F, T, C0, LEVEL, TARGET, envidoOpen, envidoRun, envidoRefused, legal, act, payoff, viewFor, newHand, envidoOf, handWinner, byStrength } from './engine.js';

/* ---------- 1. Situation number. Mirrors train/game.h ---------- */
const CLS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9]; // 14 strengths in 10 groups
const ABOVE = Array.from({ length: 15 }, (_, l) => LEVEL.filter(x => x > l).length);
const envBucket = v => (v < 20 ? 0 : v < 23 ? 1 : v - 21);
const faltaBucket = f => (f <= 3 ? 0 : f <= 7 ? 1 : f <= 11 ? 2 : 3);
const group = l => (l <= 7 ? 0 : l <= 9 ? 1 : l === 10 ? 2 : 3);
const triple = (a, b, c) => (a * (a + 1) * (a + 2)) / 6 + (b * (b + 1)) / 2 + c;
const pair = (a, b) => (a * (a + 1)) / 2 + b;
const strength = (a, b, c) => { const x = 2 * a + 2 * b + c; return x < 8 ? 0 : x < 12 ? 1 : x < 15 ? 2 : x < 18 ? 3 : x < 21 ? 4 : x < 25 ? 5 : x < 30 ? 6 : 7; };
const versus = (l, o) => (l > o ? 2 : l === o ? 1 : 0);
const SIZES = [2 * 220 * 13 * 27 * 11 * 4, 2 * 11 * 2 * 13 * 8 * 4 * 4, 220 * 13 * 4, 2 * 220 * 7 * 27 * 11 * 6, 2 * 220 * 7 * 27 * 11 * 3, 2 * 10 * 55 * 7 * 3,
  2 * 3 * 4 * 4 * 55 * 10 * 6 * 7, 2 * 3 * 4 * 4 * 55 * 10 * 3 * 7, 2 * 3 * 4 * 4 * 10 * 10 * 3 * 7, 2 * 3 * 256 * 11 * 4 * 6 * 7, 2 * 3 * 256 * 10 * 4 * 2 * 3 * 7];
const START = SIZES.map((_, i) => SIZES.slice(0, i).reduce((a, b) => a + b, 0));

function unseenAbove(v, card) { // how many cards I haven't seen beat this one, in 10 groups
  const l = LEVEL[card], o = 1 - v.me; let hi = ABOVE[l];
  for (let i = 0; i < 3; i++) { if (LEVEL[v.hand[i]] > l) hi--; if (v.pl[o][i] >= 0 && LEVEL[v.pl[o][i]] > l) hi--; }
  return hi < 4 ? 9 - hi : hi < 8 ? 5 : hi < 12 ? 4 : hi < 14 ? 3 : hi < 22 ? 2 : hi < 28 ? 1 : 0;
}
function envidoMemory(v) {
  if (v.env === 0) return 0;
  if (v.env === 2) return v.envWin === v.me ? 2 : 1;
  const x = v.theirEnvido;
  return x === null ? 6 : x <= 26 ? 3 : x <= 29 ? 4 : 5;
}
const stake = v => (v.L === 1 ? 0 : v.L === 4 ? 5 : (v.L - 2) * 2 + (v.holder === v.me ? 1 : 2));
const openFor = v => envidoOpen(v, v.me);

export function keyOf(v) {
  const p = v.me, o = 1 - p, t = v.trick, h = v.hand;
  const mix = (type, ...pairs) => { let k = 0; for (let i = 0; i < pairs.length; i += 2) k = k * pairs[i] + pairs[i + 1]; return START[type] + k; };
  const oc = v.pl[o][t], ol = oc >= 0 ? LEVEL[oc] : 0, I = envidoMemory(v);
  const left = [0, 1, 2].filter(i => !((v.used >> i) & 1));
  if (t === 0) {
    const c = h.map(x => CLS[LEVEL[x]]), tr = triple(c[0], c[1], c[2]);
    const rel = ol ? h.reduce((a, x) => a * 3 + versus(LEVEL[x], ol), 0) : 0, occ = ol ? 1 + CLS[ol] : 0;
    if (v.phase === 1) return mix(1, 2, p, 11, envidoRun(v), 2, v.pend ? 1 : 0, 13, envBucket(v.myEnvido), 8, strength(c[0], c[1], c[2]), 4, ol ? (ol <= 7 ? 1 : ol <= 10 ? 2 : 3) : 0, 4, faltaBucket(v.falta));
    if (v.phase === 0) return openFor(v)
      ? mix(0, 2, p, 220, tr, 13, envBucket(v.myEnvido), 27, rel, 11, occ, 4, faltaBucket(v.falta))
      : mix(3, 2, p, 220, tr, 7, I, 27, rel, 11, occ, 6, stake(v));
    if (openFor(v)) return mix(2, 220, tr, 13, envBucket(v.myEnvido), 4, faltaBucket(v.falta));
    if (v.pl[p][0] < 0) return mix(4, 2, p, 220, tr, 7, I, 27, rel, 11, occ, 3, v.pend - 2);
    return mix(5, 2, p, 10, CLS[LEVEL[v.pl[p][0]]], 55, pair(c[left[0]], c[left[1]]), 7, I, 3, v.pend - 2);
  }
  const r1 = v.res[0] === 2 ? 2 : v.res[0] === p ? 0 : 1, mg = group(LEVEL[v.pl[p][0]]), og = group(LEVEL[v.pl[o][0]]);
  if (t === 1) {
    const e = left.map(i => unseenAbove(v, h[i]));
    if (left.length === 2) {
      const tab = ol ? 1 + versus(LEVEL[h[left[0]]], ol) * 3 + versus(LEVEL[h[left[1]]], ol) : 0;
      return v.phase === 0
        ? mix(6, 2, p, 3, r1, 4, mg, 4, og, 55, pair(e[0], e[1]), 10, tab, 6, stake(v), 7, I)
        : mix(7, 2, p, 3, r1, 4, mg, 4, og, 55, pair(e[0], e[1]), 10, tab, 3, v.pend - 2, 7, I);
    }
    return mix(8, 2, p, 3, r1, 4, mg, 4, og, 10, unseenAbove(v, v.pl[p][1]), 10, e[0], 3, v.pend - 2, 7, I);
  }
  const mg2 = group(LEVEL[v.pl[p][1]]), og2 = group(LEVEL[v.pl[o][1]]), played = v.pl[p][2] >= 0, mine = played ? v.pl[p][2] : h[left[0]];
  const tab = ol ? 1 + versus(LEVEL[mine], ol) : 0;
  return v.phase === 0
    ? mix(9, 2, p, 3, r1, 4, mg, 4, og, 4, mg2, 4, og2, 11, ol ? 0 : 1 + unseenAbove(v, mine), 4, tab, 6, stake(v), 7, I)
    : mix(10, 2, p, 3, r1, 4, mg, 4, og, 4, mg2, 4, og2, 10, unseenAbove(v, mine), 4, tab, 2, played ? 1 : 0, 3, v.pend - 2, 7, I);
}

/* ---------- 2. The learned table ---------- */
// Keys are stored as gaps, chances as sixteenths. One nibble per legal action, in the order legal() gives.
export class Table {
  static async load(json) {
    const raw = Uint8Array.from(atob(json.data), c => c.charCodeAt(0));
    const bytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    return new Table(bytes, json.rows);
  }
  constructor(b, rows) {
    this.keys = new Uint32Array(rows); this.at = new Uint32Array(rows + 1);
    let i = 0, k = 0;
    for (let r = 0; r < rows; r++) { let d = 0, m = 1, x; do { x = b[i++]; d += (x & 127) * m; m *= 128; } while (x > 127); k += d; this.keys[r] = k; }
    const counts = b.subarray(i, i + rows); i += rows;
    let n = 0; for (let r = 0; r < rows; r++) { this.at[r] = n; n += counts[r]; } this.at[rows] = n;
    this.p = new Uint8Array(n); for (let j = 0; j < n; j++) this.p[j] = (b[i + (j >> 1)] >> (j & 1 ? 4 : 0)) & 15;
  }
  row(key) { let a = 0, b = this.keys.length - 1; while (a <= b) { const m = (a + b) >> 1, x = this.keys[m]; if (x === key) return m; if (x < key) a = m + 1; else b = m - 1; } return -1; }
}

export class Brain {
  constructor(table) { this.table = table; this.asked = 0; this.unknown = 0; }

  // How often it does each legal thing with this view. Same view, same answer.
  odds(v, score) {
    const acts = legal({ ...v, used: v.me ? [0, v.used] : [v.used, 0], actor: v.me });
    if (acts.length === 1) return { acts, probs: [1] };
    this.asked++;
    const r = this.table.row(keyOf(v)); let probs;
    if (r < 0) { this.unknown++; probs = acts.map(a => (a === Q || a >= C0 ? 1 : 0)); }
    else probs = acts.map((_, i) => this.table.p[this.table.at[r] + i]);
    if (score) { // never refuse a bet when the refusal itself loses the game
      const cost = v.phase === 1 ? envidoRefused(v) : v.L;
      if (v.phase && score.them + cost >= TARGET) probs[acts.indexOf(N)] = 0;
    }
    let sum = probs.reduce((a, b) => a + b, 0);
    if (!sum) { probs = acts.map(a => (a === N ? 0 : 1)); sum = probs.reduce((a, b) => a + b, 0); }
    return { acts, probs: probs.map(x => x / sum) };
  }
  pick({ acts, probs }, rnd = Math.random) { let x = rnd(); for (let i = 0; i < acts.length; i++) if ((x -= probs[i]) < 0) return acts[i]; return acts[probs.indexOf(Math.max(...probs))]; }
  decide(v, score, rnd) { return this.pick(this.odds(v, score), rnd); }
}

/* ---------- 3. What counts as a lie ---------- */
// Every hand the other player could hold, given only what this view knows.
export function possibleHands(v) {
  const o = 1 - v.me, seen = v.pl[o].filter(c => c >= 0), out = [];
  const gone = new Set([...v.hand, ...seen]), rest = []; for (let c = 0; c < 40; c++) if (!gone.has(c)) rest.push(c);
  const need = 3 - seen.length, fits = h => {
    if (v.env !== 3) return true;
    const e = envidoOf(h);
    return v.theirEnvido !== null ? e === v.theirEnvido : o === 1 ? e <= v.myEnvido : e < v.myEnvido;
  };
  const go = (i, h) => { if (h.length === 3) { if (fits(h)) out.push(h); return; } for (let j = i; j < rest.length; j++) go(j + 1, [...h, rest[j]]); };
  if (need === 0) return [seen]; go(0, seen); return out;
}
// Cards face up from here, both playing their best and nobody folding: does player p win the hand?
function wins(p, left, pl, res, turn, t) {
  const o = 1 - turn;
  let best = false;
  for (let i = 0; i < left[turn].length; i++) {
    const c = left[turn][i], mine = left[turn].filter((_, j) => j !== i), nl = turn ? [left[0], mine] : [mine, left[1]];
    let w;
    if (pl[o] < 0) w = wins(p, nl, turn ? [pl[0], c] : [c, pl[1]], res, o, t);
    else {
      const a = turn ? pl[0] : c, b = turn ? c : pl[1], r = a > b ? 0 : b > a ? 1 : 2, nr = [...res]; nr[t] = r;
      const hw = handWinner(nr); w = hw >= 0 ? hw === p : wins(p, nl, [-1, -1], nr, r === 2 ? 0 : r, t + 1);
    }
    if ((turn === p) === w) return w; // the player to move found the result they want
    best = w;
  }
  return best;
}
export function trucoChance(v, limit = Infinity) {
  const p = v.me, o = 1 - p, all = possibleHands(v), step = Math.max(1, all.length / limit); let win = 0, n = 0;
  const mine = [0, 1, 2].filter(i => !((v.used >> i) & 1)).map(i => LEVEL[v.hand[i]]).sort((a, b) => b - a);
  const seen = v.pl[o].filter(c => c >= 0), pl = [0, 1].map(q => (v.pl[q][v.trick] >= 0 ? LEVEL[v.pl[q][v.trick]] : -1));
  const memo = new Map();
  for (let x = 0; x < all.length; x += step) {
    const theirs = all[x | 0].filter(c => !seen.includes(c)).map(c => LEVEL[c]).sort((a, b) => b - a), id = theirs.join();
    let w = memo.get(id);
    if (w === undefined) { w = wins(p, p ? [theirs, mine] : [mine, theirs], pl, v.res, v.turn, v.trick); memo.set(id, w); }
    n++; if (w) win++;
  }
  return win / n;
}
export function envidoChance(v) {
  const all = possibleHands(v); let win = 0;
  for (const h of all) { const e = envidoOf(h); if (v.me === 0 ? v.myEnvido >= e : v.myEnvido > e) win++; }
  return win / all.length;
}
export const isCall = a => a >= E && a <= T;
// A lie: asking for more points with less than one chance in three of winning them.
// Between one in three and even it's a stretch. From even up it's the truth.
export const LIE = 1 / 3;
export const chanceOf = (v, a, limit) => (a === T ? trucoChance(v, limit) : envidoChance(v));

/* ---------- 4. Reading a call after the hand ---------- */
// steps: [{ actor, action, before }], where before is the state the choice was made in.
// Every hand the watched player could hold at step k, weighed by how likely the AI would be to
// act out the same public story with it.
function likelyHands(brain, steps, k, watched, include) {
  const now = steps[k].before, sees = viewFor(now, 1 - watched), hands = possibleHands(sees).map(h => [...h].sort(byStrength));
  const retell = h => newHand(watched ? now.h[0] : h, watched ? h : now.h[1], now.falta);
  const same = (s, st) => (st.actor === watched && st.action >= C0 ? C0 + s.h[watched].indexOf(st.before.h[watched][st.action - C0]) : st.action);
  const w = new Float64Array(hands.length); let total = 0;
  hands.forEach((h, x) => {
    const s = retell(h); let q = 1;
    for (let i = 0; i < k + (include ? 1 : 0) && q > 0; i++) {
      const a = same(s, steps[i]);
      if (steps[i].actor === watched) { const { acts, probs } = brain.odds(viewFor(s, watched)); q *= probs[acts.indexOf(a)] || 0; }
      if (i < k) act(s, a);
    }
    w[x] = q; total += q;
  });
  if (!total) { w.fill(1); total = hands.length; } // a story the AI would never tell: any hand will do
  return { hands, at: h => { const s = retell(h); for (let i = 0; i < k; i++) act(s, same(s, steps[i])); return s; },
    draw: (n, rnd) => { const out = []; let u = rnd() / n, acc = w[0] / total, x = 0; for (let i = 0; i < n; i++, u += 1 / n) { while (acc < u && x < hands.length - 1) acc += w[++x] / total; out.push(x); } return out; } };
}
// Of all the hands it would have made this same call with, how many were lies? Told from the other seat.
export function lieShare(brain, steps, k, rnd = Math.random, sample = 160) {
  const p = steps[k].actor, set = likelyHands(brain, steps, k, p, true), known = new Map(); let lies = 0;
  for (const x of set.draw(sample, rnd)) {
    if (!known.has(x)) known.set(x, chanceOf(viewFor(set.at(set.hands[x]), p), steps[k].action, 300) < LIE);
    if (known.get(x)) lies++;
  }
  return lies / sample;
}
// What the call was worth against a player who thinks like the AI: play it out both ways many times.
export function worth(brain, steps, k, rnd = Math.random, rounds = 2000) {
  const { actor: p, action, before } = steps[k], o = 1 - p, set = likelyHands(brain, steps, k, o, false), { acts, probs } = brain.odds(viewFor(before, p));
  let quiet = probs.map((q, i) => (isCall(acts[i]) ? 0 : q)); if (!quiet.some(x => x)) quiet = acts.map(a => (isCall(a) ? 0 : 1));
  const qs = quiet.reduce((x, y) => x + y, 0); quiet = quiet.map(x => x / qs);
  const finish = s => { while (s.phase !== 3) act(s, brain.decide(viewFor(s, s.actor), null, rnd)); return payoff(s, p); };
  let called = 0, silent = 0, folds = 0;
  for (const x of set.draw(rounds, rnd)) {
    let s = act(set.at(set.hands[x]), action); const reply = brain.decide(viewFor(s, o), null, rnd); if (reply === N) folds++;
    act(s, reply); called += finish(s);
    s = act(set.at(set.hands[x]), brain.pick({ acts, probs: quiet }, rnd)); silent += finish(s);
  }
  return { called: called / rounds, silent: silent / rounds, folds: folds / rounds };
}
