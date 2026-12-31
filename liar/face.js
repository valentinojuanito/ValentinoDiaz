// The machine's face. The nose is a branch, and it grows one ring for every lie it has told this game.
const INK = '#17171c', st = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
export const RING = 17;
export function faceSVG(lies, mood = '') {
  const w = 26 + lies * RING, tip = 137 + w, rings = Array.from({ length: lies }, (_, i) => `<path d="M${146 + i * RING} 70v17" stroke="${INK}" stroke-width="2.5"/>`).join('');
  const leaf = lies ? `<path d="M${tip - 6} 70c-2-14 8-22 20-22 0 13-7 22-20 22z" fill="#23834a" ${st}/>` : '';
  const total = Math.max(190, tip + 22);
  return `<svg class="face ${mood}" viewBox="0 0 ${total} 170" style="aspect-ratio:${total}/170" preserveAspectRatio="xMinYMax meet" aria-hidden="true">
<path d="M8 170c2-28 20-42 52-42h30c22 0 36 14 40 42z" fill="#d9301c" ${st}/>
<path d="M36 134l14 18 12-14 12 16 12-15 14 15 6-18-14-12H46z" fill="#fffdf5" ${st}/>
<path d="M30 60c-10 24-8 52 6 72h34V52z" fill="#17171c"/>
<path d="M52 44h76c6 10 8 20 8 28v18c0 8-3 12-6 14v14c0 9-8 14-18 14H84c-20 0-32-16-32-40z" fill="#f3c39a" ${st}/>
<path d="M50 74c-8-6-18 0-16 10 2 9 12 12 18 6" fill="#f3c39a" ${st}/>
<g class="nose"><path d="M132 69L${tip} 71c7 1 7 14 0 15L132 89z" fill="#c98544" ${st}/>${rings}${leaf}</g>
<g class="eye"><path d="M98 66c4-8 18-8 22 0-4 8-18 8-22 0z" fill="#fffdf5" ${st}/><circle class="pupil" cx="112" cy="66" r="4" fill="${INK}"/></g>
<path class="brow" d="M95 53c8-6 20-6 27 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
<path class="mouth" d="M104 108c8 5 18 4 24-2" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
<path d="M24 58C20 24 52 4 88 8c30 3 48 18 48 36l-3 8c-34-8-72-6-107 12z" fill="#f8b80e" ${st}/>
<path d="M30 54c30-14 70-18 104-8" fill="none" ${st}/>
<path d="M52 20C40 4 20 0 4 6c6 16 22 26 42 24z" fill="#fffdf5" ${st}/>
</svg>`;
}
