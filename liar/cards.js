// The deck, drawn in code. The frame carries the gaps ("pintas") that real Spanish cards use
// to tell the suit from the edge: coins 0, cups 1, swords 2, clubs 3.
import { NUMBERS, SUITS } from './engine.js';
const RED = '#d9301c', YEL = '#f8b80e', BLU = '#1c49b8', GRN = '#23834a', INK = '#17171c', PAPER = '#fffdf5', SKIN = '#f3c39a';
const s = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;

// Each pip is drawn in a 40 x 40 box, or 20 x 60 for the long suits.
const PIP = {
  coins: `<circle cx="20" cy="20" r="17" fill="${YEL}" ${s}/><circle cx="20" cy="20" r="12" fill="${RED}" ${s}/><path d="M20 9l3 7 7-3-3 7 3 7-7-3-3 7-3-7-7 3 3-7-3-7 7 3z" fill="${YEL}"/><circle cx="20" cy="20" r="3.4" fill="${PAPER}" ${s}/>`,
  cups: `<path d="M6 5h28c0 13-5 19-11 20v5c5 1 8 3 8 6H9c0-3 3-5 8-6v-5C11 24 6 18 6 5z" fill="${RED}" ${s}/><path d="M6 5h28l-1 6H7z" fill="${YEL}" ${s}/><path d="M9 36c0-3 3-5 8-6h6c5 1 8 3 8 6z" fill="${YEL}" ${s}/><path d="M14 15h12" stroke="${PAPER}" stroke-width="2.4" stroke-linecap="round"/>`,
  swords: `<path d="M10 1l5 7v31H5V8z" fill="#cfe0f7" ${s}/><path d="M10 1v38H5V8z" fill="${BLU}"/><path d="M0 38h20l-2 6H2z" fill="${YEL}" ${s}/><path d="M7 44h6v9H7z" fill="${RED}" ${s}/><circle cx="10" cy="55.5" r="3.5" fill="${YEL}" ${s}/>`,
  clubs: `<path d="M5 3c3-3 8-3 11 0 3 4 1 8 2 12s1 7-1 11c-1 5-1 9-3 14-1 6 0 10-2 16-1 3-4 3-5 0-1-6 0-10-2-15-1-6-3-8-3-13 0-4 1-6 0-10C1 12 2 7 5 3z" fill="${GRN}" ${s}/><path d="M3 17l-4-4M17 27l4-4M6 40l-4-3" ${s} fill="none"/><ellipse cx="10.5" cy="6" rx="4" ry="2.2" fill="${YEL}" ${s}/><path d="M7 18c2 2 5 2 7 0M8 31c1 1 4 1 5 0" ${s} fill="none"/>`,
};
const LONG = { swords: 1, clubs: 1 };
const at = (suit, x, y, k) => `<g transform="translate(${x - (LONG[suit] ? 10 : 20) * k} ${y - (LONG[suit] ? 30 : 20) * k}) scale(${k})">${PIP[suit]}</g>`;
const SPOTS = {
  2: [[50, 45], [50, 109]], 3: [[50, 36], [50, 77], [50, 118]], 4: [[31, 45], [69, 45], [31, 109], [69, 109]],
  5: [[31, 42], [69, 42], [50, 77], [31, 112], [69, 112]], 6: [[31, 36], [69, 36], [31, 77], [69, 77], [31, 118], [69, 118]],
  7: [[31, 35], [69, 35], [50, 56], [31, 80], [69, 80], [31, 120], [69, 120]],
};
const LSPOTS = {
  2: [[34, 77], [66, 77]], 3: [[50, 45], [32, 106], [68, 106]], 4: [[32, 46], [68, 46], [32, 108], [68, 108]],
  5: [[26, 46], [74, 46], [50, 77], [26, 108], [74, 108]], 6: [[27, 46], [50, 46], [73, 46], [27, 108], [50, 108], [73, 108]],
  7: [[24, 46], [50, 40], [76, 46], [23, 108], [41, 108], [59, 108], [77, 108]],
};
const figure = (n, suit) => {
  const coat = { swords: BLU, clubs: GRN, coins: RED, cups: BLU }[suit], trim = suit === 'coins' ? BLU : RED;
  const body = `<path d="M17 140c0-28 12-40 33-40s33 12 33 40z" fill="${coat}" ${s}/><path d="M43 101h14l-7 39z" fill="${YEL}" ${s}/>`;
  if (n === 11) return `<path d="M22 140c-2-34 6-52 22-66l-2-16 10 9c14 2 24 13 30 28 2 6-6 12-12 8l-14-7c-2 14 6 26 8 44z" fill="${PAPER}" ${s}/><path d="M44 74c-14 10-24 30-22 66l-6 0c-4-36 6-62 26-76z" fill="${trim}" ${s}/><path d="M53 79l24 12M50 97c8-6 18-6 26-2" fill="none" stroke="${coat}" stroke-width="4"/><circle cx="58" cy="77" r="2.6" fill="${INK}"/><circle cx="77" cy="96" r="1.5" fill="${INK}"/><path d="M28 140c0-10 4-16 12-18h20l4 18z" fill="${coat}" ${s}/>`;
  const face = `<path d="M37 66h26v18c0 9-6 15-13 15s-13-6-13-15z" fill="${SKIN}" ${s}/><path d="M43 78h3M54 78h3" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M50 79v7h3" fill="none" ${s}/>`;
  if (n === 12) return body + face + `<path d="M36 82c2 24 26 24 28 0-4 8-10 7-14 7s-10 1-14-7z" fill="${INK}"/><path d="M45 91h10" stroke="${RED}" stroke-width="2.4" stroke-linecap="round"/><path d="M33 68l-4-25 12 10 9-15 9 15 12-10-4 25z" fill="${YEL}" ${s}/><circle cx="50" cy="60" r="3.2" fill="${RED}" ${s}/>`;
  return body + `<path d="M33 66c-3 10-3 20 1 28h32c4-8 4-18 1-28z" fill="${YEL}" ${s}/>` + face + `<path d="M46 91c3 2 5 2 8 0" fill="none" ${s}/><path d="M29 66c2-18 38-24 44-4l-2 6H31z" fill="${trim}" ${s}/><path d="M70 54c4-12 12-14 16-12-3 7-8 13-14 15z" fill="${PAPER}" ${s}/>`;
};
const gaps = { coins: [], cups: [50], swords: [38, 62], clubs: [30, 50, 70] };
export function cardSVG(c) {
  const suit = SUITS[(c / 10) | 0], n = NUMBERS[c % 10];
  let art;
  if (n === 1) art = at(suit, 50, 77, LONG[suit] ? 1.75 : 1.7);
  else if (n < 10) art = (LONG[suit] ? LSPOTS : SPOTS)[n].map(([x, y]) => at(suit, x, y, LONG[suit] ? (n === 7 ? 0.82 : 0.92) : n > 5 ? 0.86 : 1)).join('');
  else art = (n === 12 ? `<g transform="translate(5)">${figure(n, suit)}</g>` : figure(n, suit)) + at(suit, n === 12 ? 22 : 25, 45, LONG[suit] ? 0.56 : 0.5);
  const cut = gaps[suit].map(x => `<path d="M${x - 5} 9h10M${x - 5} 145h10" stroke="${PAPER}" stroke-width="4"/>`).join('');
  const num = `<rect x="4" y="5" width="${n > 9 ? 21 : 15}" height="21" fill="${PAPER}"/><text x="${n > 9 ? 14 : 11}" y="22" text-anchor="middle" font-family="'Bowlby One',Impact,sans-serif" font-size="17" fill="${INK}">${n}</text>`;
  return `<svg viewBox="0 0 100 154" aria-hidden="true"><rect x=".8" y=".8" width="98.4" height="152.4" rx="8" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><rect x="9" y="9" width="82" height="136" rx="3" fill="none" stroke="${INK}" stroke-width="1.4"/>${cut}${art}${num}<g transform="rotate(180 50 77)">${num}</g></svg>`;
}
export const backSVG = `<svg viewBox="0 0 100 154" aria-hidden="true"><rect x=".8" y=".8" width="98.4" height="152.4" rx="8" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/><rect x="7" y="7" width="86" height="140" rx="4" fill="${RED}"/>${Array.from({ length: 28 }, (_, i) => { const x = 18.5 + (i % 4) * 21, y = 19.5 + ((i / 4) | 0) * 19.2; return `<path d="M${x} ${y - 7}l6 7-6 7-6-7z" fill="${i % 2 === ((i / 4) | 0) % 2 ? YEL : PAPER}"/>`; }).join('')}</svg>`;
export const cardName = c => `${NUMBERS[c % 10]} of ${SUITS[(c / 10) | 0]}`;
