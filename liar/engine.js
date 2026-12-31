// The rules of truco for two players, without flor.
// Seat 0 is "mano": plays first and wins ties. Seat 1 is the dealer.

export const Q = 0, N = 1, E = 2, R = 3, F = 4, T = 5, C0 = 6; // accept, refuse, envido, real envido, falta envido, truco or raise, play card 0/1/2
export const TARGET = 15;
export const SUITS = ['swords', 'clubs', 'coins', 'cups'];
export const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

// A card is a number from 0 to 39: suit * 10 + position in NUMBERS.
const base = [8, 9, 10, 1, 2, 3, 4, 5, 6, 7];
export const LEVEL = Array.from({ length: 40 }, (_, c) => base[c % 10]);
LEVEL[0] = 14;  // ace of swords
LEVEL[10] = 13; // ace of clubs
LEVEL[6] = 12;  // seven of swords
LEVEL[26] = 11; // seven of coins
const PIPS = Array.from({ length: 40 }, (_, c) => (c % 10 < 7 ? (c % 10) + 1 : 0)); // figures count zero
const suit = c => (c / 10) | 0;

export function envidoOf(h) {
  let best = Math.max(...h.map(c => PIPS[c]));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++)
    if (suit(h[i]) === suit(h[j])) best = Math.max(best, 20 + PIPS[h[i]] + PIPS[h[j]]);
  return best;
}

export const byStrength = (a, b) => LEVEL[b] - LEVEL[a] || a - b;

// falta: what a "falta envido" is worth, the points the leader still needs.
export function newHand(manoCards, dealerCards, falta) {
  const h = [[...manoCards].sort(byStrength), [...dealerCards].sort(byStrength)];
  return {
    h, used: [0, 0], pl: [[-1, -1, -1], [-1, -1, -1]], ev: h.map(envidoOf),
    trick: 0, turn: 0, phase: 0, actor: 0,      // phase 0 play, 1 answer an envido, 2 answer a truco, 3 over
    L: 1, holder: -1, pend: 0,                  // points at stake, who may raise, level being asked
    env: 0, nE: 0, hR: 0, hF: 0, envBy: -1,     // env 0 not called, 1 being bet, 2 refused, 3 shown
    falta, res: [-1, -1, -1], envWin: -1, envPts: 0, win: -1, pts: 0, folded: false,
  };
}

// Points for each run of envido calls: [accepted, refused]. Falta is worth s.falta when accepted.
const ENVIDO = [[2, 1], [4, 2], [3, 1], [5, 2], [7, 4], [0, 1], [0, 2], [0, 4], [0, 3], [0, 5], [0, 7]];
export function envidoRun(s) {
  const b = s.hR ? [2, 3, 4][s.nE] : [5, 0, 1][s.nE];
  if (!s.hF) return b;
  return { 5: 5, 0: 6, 1: 7, 2: 8, 3: 9, 4: 10 }[b];
}
export const envidoWorth = s => (s.hF ? s.falta : ENVIDO[envidoRun(s)][0]);
export const envidoRefused = s => ENVIDO[envidoRun(s)][1];

// Envido can be opened in the first round, before playing your card and before accepting a truco.
export function envidoOpen(s, p) {
  return s.env === 0 && s.trick === 0 && s.pl[p][0] < 0 && s.L === 1 && (s.phase === 0 || (s.phase === 2 && s.pend === 2));
}

export function legal(s) {
  const p = s.actor, a = [];
  if (s.phase === 0) {
    if (envidoOpen(s, p)) a.push(E, R, F);
    if (s.L < 4 && (s.holder < 0 || s.holder === p)) a.push(T);
    for (let i = 0; i < 3; i++) if (!((s.used[p] >> i) & 1)) a.push(C0 + i);
  } else if (s.phase === 1) {
    a.push(Q, N);
    if (!s.hF) { if (!s.hR && s.nE < 2) a.push(E); if (!s.hR) a.push(R); a.push(F); }
  } else if (s.phase === 2) {
    a.push(Q, N);
    if (envidoOpen(s, p)) a.push(E, R, F);
    if (s.pend < 4) a.push(T);
  }
  return a;
}

export function clone(s) {
  return { ...s, used: [...s.used], pl: [[...s.pl[0]], [...s.pl[1]]], res: [...s.res] };
}

export function act(s, a) { // changes s
  const p = s.actor;
  if (s.phase === 3) throw new Error('hand is over');
  if (a === E || a === R || a === F) {
    if (a === E) s.nE++; else if (a === R) s.hR = 1; else s.hF = 1;
    s.env = 1; s.phase = 1; s.envBy = p; s.actor = 1 - p;
  } else if (s.phase === 1) {
    if (a === N) { s.env = 2; s.envWin = 1 - p; s.envPts = envidoRefused(s); }
    else { s.env = 3; s.envWin = s.ev[1] > s.ev[0] ? 1 : 0; s.envPts = envidoWorth(s); }
    if (s.pend) { s.phase = 2; s.actor = 1 - s.turn; } else { s.phase = 0; s.actor = s.turn; }
  } else if (a === T) {
    if (s.phase === 2) { s.L = s.pend; s.pend = s.L + 1; } else s.pend = s.L + 1;
    s.phase = 2; s.actor = 1 - p;
  } else if (s.phase === 2) {
    if (a === N) { s.phase = 3; s.win = 1 - p; s.pts = s.L; }
    else { s.L = s.pend; s.pend = 0; s.holder = p; s.phase = 0; s.actor = s.turn; }
  } else {
    const i = a - C0, t = s.trick;
    s.used[p] |= 1 << i; s.pl[p][t] = s.h[p][i];
    if (s.pl[1 - p][t] < 0) { s.turn = s.actor = 1 - p; return s; }
    const d = LEVEL[s.pl[0][t]] - LEVEL[s.pl[1][t]], r = d > 0 ? 0 : d < 0 ? 1 : 2;
    s.res[t] = r;
    const w = handWinner(s.res);
    if (w >= 0) { s.phase = 3; s.win = w; s.pts = s.L; return s; }
    s.trick++; s.turn = s.actor = r === 2 ? 0 : r;
  }
  return s;
}

// Best of three rounds. After a tie, the other decided round counts. All tied: mano.
export function handWinner(res) {
  const [a, b, c] = res;
  if (b < 0) return -1;
  if (c < 0) return a === 2 ? (b === 2 ? -1 : b) : b === 2 || b === a ? a : -1;
  return c !== 2 ? c : a !== 2 ? a : 0;
}

// Giving up on your own turn. Before your first card and with no envido played, it also costs the envido point.
export function fold(s) {
  const p = s.actor;
  if (s.phase !== 0) throw new Error('fold on your own turn');
  const early = s.trick === 0 && s.pl[p][0] < 0 && s.env === 0 && s.L === 1;
  s.phase = 3; s.win = 1 - p; s.pts = s.L + (early ? 1 : 0); s.folded = true;
  return s;
}

export function payoff(s, p) {
  return (s.win === p ? s.pts : -s.pts) + (s.envWin < 0 ? 0 : s.envWin === p ? s.envPts : -s.envPts);
}

// Everything player p is allowed to know. The other hand is not in here, only the cards already
// played and, if an envido was accepted, what was said out loud. The AI only ever receives this.
export function viewFor(s, p) {
  const o = 1 - p;
  const heard = s.env === 3 && (o === 0 || s.envWin === o); // mano says a number first, the dealer only if it is higher
  return {
    me: p, hand: [...s.h[p]], used: s.used[p], myEnvido: s.ev[p], pl: [[...s.pl[0]], [...s.pl[1]]],
    theirEnvido: heard ? s.ev[o] : null,
    trick: s.trick, turn: s.turn, phase: s.phase, actor: s.actor, L: s.L, holder: s.holder, pend: s.pend,
    env: s.env, nE: s.nE, hR: s.hR, hF: s.hF, envBy: s.envBy, falta: s.falta, res: [...s.res], envWin: s.envWin, envPts: s.envPts,
  };
}
