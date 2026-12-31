// The table: deals, taps, words and the confession after each hand.
import { Q, N, E, R, F, T, C0, TARGET, LEVEL, newHand, legal, act, fold, clone, viewFor, envidoWorth, envidoRefused, byStrength } from './engine.js';
import { Table, Brain, trucoChance, envidoChance, chanceOf, isCall, LIE, lieShare, worth, possibleHands } from './brain.js';
import { cardSVG, backSVG, cardName } from './cards.js';
import { faceSVG } from './face.js';

const $ = id => document.getElementById(id), pct = x => Math.round(x * 100) + '%', wait = ms => new Promise(r => setTimeout(r, ms));
const pace = new URLSearchParams(location.search).has('fast') ? 0 : 1;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const dropped = new Set(); let drawn = '';
let brain, s, steps, me, ai, busy = true, lastHand = null, showOdds = true, turnId = 0;
const fresh = () => ({ score: [0, 0], hand: 0, lies: 0, calls: 0, caught: 0, worked: 0, myLies: 0, myLiesWorked: 0 }); // score: [you, machine]
let g = fresh();
const KEY = 'mentiroso-1';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch {} };
try { const old = JSON.parse(localStorage.getItem(KEY)); if (old && Math.max(...old.score) < TARGET && old.hand) g = { ...fresh(), ...old }; } catch {}

/* ---------- drawing ---------- */
function tally(n) { // five matches to a square, the way it's scored in every club
  const sides = ['M2 23V2', 'M2 2h21', 'M23 2v21', 'M23 23H2', 'M3 22L22 3'];
  return [0, 5, 10].map(k => `<svg viewBox="0 0 25 25" aria-hidden="true">${sides.map((d, i) => `<path d="${d}" stroke="${n > k + i ? '#f8b80e' : '#ffffff30'}" stroke-width="${n > k + i ? 3.4 : 1.5}" stroke-linecap="round"/>`).join('')}</svg>`).join('');
}
const beats = c => Math.round(LEVEL.filter(l => l < LEVEL[c]).length / 39 * 100);
function face(mood = '') { $('face').innerHTML = faceSVG(g.lies, mood); }
function bubble(big, small = '') { $('bubble').hidden = !big; $('bubble').innerHTML = big ? `${big}${small ? `<small>${small}</small>` : ''}` : ''; if (big) face('talk'); }
function draw() {
  $('scoreMe').textContent = g.score[0]; $('scoreAi').textContent = g.score[1]; $('tallyMe').innerHTML = tally(g.score[0]); $('tallyAi').innerHTML = tally(g.score[1]);
  if (!s) return;
  const over = s.phase === 3;
  $('aiCards').className = 'fan small' + (over ? ' open' : '');
  $('aiCards').innerHTML = over ? s.h[ai].map(c => `<div class="card" role="img" aria-label="${cardName(c)}">${cardSVG(c)}</div>`).join('') : s.h[ai].filter((_, i) => !(s.used[ai] >> i & 1)).map(() => `<div class="card">${backSVG}</div>`).join('');
  const rounds = isNew => [0, 1, 2].map(t => {
    const r = s.res[t], side = p => { const c = s.pl[p][t]; return c < 0 ? '' : `<div class="card ${isNew(turnId + '-' + p + t)}${p === me ? 'you' : 'them'} ${r >= 0 && r !== 2 && r !== p ? 'lost' : ''}" role="img" aria-label="${p === me ? 'You' : 'Machine'}: ${cardName(c)}">${cardSVG(c)}</div>`; };
    return `<div class="round ${r === me ? 'won' : r === ai ? 'lostr' : ''}"><div class="pile">${side(ai)}${side(me)}</div>${r >= 0 ? `<em>${r === 2 ? 'Tie' : r === me ? 'You' : 'Machine'}</em>` : `<span>Round ${t + 1}</span>`}</div>`;
  }).join('');
  const look = rounds(() => ''); // only a card that wasn't there before drops in
  if (look !== drawn) { drawn = look; $('rounds').innerHTML = rounds(k => (dropped.has(k) ? '' : (dropped.add(k), 'new '))); }
  const can = !busy && s.phase === 0 && s.actor === me;
  $('myCards').innerHTML = s.h[me].map((c, i) => (s.used[me] >> i & 1 ? '' : `<button class="card ${can ? 'can' : ''}" data-a="${C0 + i}" ${can ? '' : 'disabled'} aria-label="Play the ${cardName(c)}, beats ${beats(c)}% of the deck">${cardSVG(c)}<span>beats ${beats(c)}%</span></button>`)).join('');
  buttons();
}
const TRUCO = ['', '', 'Truco', 'Retruco', 'Vale cuatro'];
function buttons() {
  const box = $('actions'); if (busy || s.phase === 3 || s.actor !== me) { box.innerHTML = ''; $('odds').textContent = ''; return; }
  const after = a => act(clone(s), a), out = [], add = (a, name, small, cls = '') => out.push(`<button data-a="${a}" class="${cls}">${name}<small>${small}</small></button>`), L = legal(s);
  if (s.phase === 1) { add(Q, 'Quiero', `accept, ${plural(envidoWorth(s), 'point')}`, 'go'); add(N, 'No quiero', `refuse, it gets ${envidoRefused(s)}`, 'no'); }
  if (s.phase === 2) { add(Q, 'Quiero', `accept, play for ${s.pend}`, 'go'); add(N, 'No quiero', `refuse, it gets ${s.L}`, 'no'); }
  if (L.includes(T)) add(T, s.phase === 2 ? 'Quiero ' + TRUCO[s.pend + 1].toLowerCase() : TRUCO[s.L + 1], s.phase === 2 ? `raise to ${s.pend + 1}` : `play for ${s.L + 1}`);
  for (const [a, name] of [[E, 'Envido'], [R, 'Real envido'], [F, 'Falta envido']]) if (L.includes(a)) add(a, name, s.phase === 1 ? `raise to ${envidoWorth(after(a))}` : `side bet, ${plural(envidoWorth(after(a)), 'point')}`);
  if (s.phase === 0) add('fold', 'Give up', 'fold this hand', 'no');
  box.innerHTML = out.join('');
  const v = viewFor(s, me), envLive = s.phase === 1 || L.includes(E);
  $('odds').textContent = showOdds ? [envLive && `Your envido is ${s.ev[me]}, good in ${pct(envidoChance(v))} of deals.`, s.phase !== 1 && `Your cards win ${pct(trucoChance(v, 700))}.`].filter(Boolean).join(' ') : envLive ? `Your envido is ${s.ev[me]}.` : '';
}
const say = t => { $('say').textContent = t; };
function prompt_() {
  if (s.phase === 1) return say(`It wants to bet on envido. ${s.hF ? 'All the way.' : 'Bluff or not?'}`);
  if (s.phase === 2) return say(`It wants to play this hand for ${s.pend} points. Bluff or not?`);
  const first = s.trick === 0, lead = s.pl[ai][s.trick] < 0;
  say((note ? note + ' ' : '') + (lead ? (first ? 'You go first. Play a card or raise the stakes.' : 'You lead this round.') : 'Your turn to answer that card.')); note = '';
}
let note = '';

/* ---------- playing ---------- */
function deal() {
  document.body.classList.add('playing');
  turnId++; $('reveal').hidden = true; $('intro').hidden = true; document.querySelector('.mine').hidden = false; note = '';
  const d = Array.from({ length: 40 }, (_, i) => i); for (let i = 39; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  me = g.hand % 2; ai = 1 - me; s = newHand(d.slice(0, 3), d.slice(3, 6), TARGET - Math.max(...g.score)); steps = []; busy = false; bubble(''); face();
  note = ''; next();
}
async function next() {
  const id = turnId;
  if (s.phase === 3) return finish();
  if (s.actor === me) { busy = false; draw(); prompt_(); return; }
  busy = true; draw(); say((note ? note + ' ' : '') + 'The machine is thinking…'); note = '';
  await wait(pace * (650 + Math.random() * 500)); if (id !== turnId) return;
  const a = brain.decide(viewFor(s, ai), { us: g.score[1], them: g.score[0] }); // all it gets: its own view and the score
  const was = s.phase; await move(a, id);
  if (id !== turnId) return;
  if (a >= C0) bubble(''); else await wait(pace * (was ? 700 : 350));
  if (id === turnId) next();
}
const words = (a, st) => ({ [Q]: ['Quiero', 'I accept'], [N]: ['No quiero', 'I give it up'], [E]: ['¡Envido!', 'a side bet on suits'], [R]: ['¡Real envido!', 'a bigger side bet'], [F]: ['¡Falta envido!', 'everything the leader still needs'] }[a] || (st.phase === 2 ? [`¡Quiero ${TRUCO[st.pend + 1].toLowerCase()}!`, `raises it to ${st.pend + 1}`] : [`¡${TRUCO[st.L + 1]}!`, `raises the hand to ${st.L + 1}`]));
async function move(a, id) {
  const before = clone(s), who = s.actor; steps.push({ actor: who, action: a, before }); act(s, a);
  if (who === ai && a < C0) bubble(...words(a, before));
  if (before.phase === 1 && s.env > 1) { // the envido is settled and scored on the spot
    const mine = s.envWin === me; g.score[mine ? 0 : 1] = Math.min(TARGET, g.score[mine ? 0 : 1] + s.envPts);
    if (s.env === 3) {
      const itSpoke = ai === 0 || s.envWin === ai; note = itSpoke ? `Envido: you ${s.ev[me]}, machine ${s.ev[ai]}. ${mine ? 'You' : 'It'} got ${s.envPts}.` : `Your ${s.ev[me]} wins the envido: "son buenas". You got ${s.envPts}.`;
      if (itSpoke) bubble(String(s.ev[ai]), s.envWin === ai ? 'my envido wins' : 'my envido'); else bubble('Son buenas', 'yours is better');
    } else note = `${mine ? 'You' : 'It'} got ${s.envPts} from the envido.`;
    draw(); say(note); await wait(pace * 1300); if (id !== turnId) return;
    if (Math.max(...g.score) >= TARGET) { s.phase = 3; s.win = -1; s.pts = 0; }
  }
}
async function choose(a) {
  if (busy || s.phase === 3 || s.actor !== me) return; busy = true; const id = turnId; bubble('');
  if (a === 'fold') { fold(s); return finish(); }
  const was = s.phase; await move(a, id); if (id !== turnId) return; draw();
  if (s.phase !== 3 && was === 2 && a === Q) note = `You're playing for ${s.L}.`;
  if (s.phase === 3) await wait(pace * 500); if (id === turnId) next();
}

/* ---------- the confession ---------- */
const callName = st => (st.action === T ? (st.before.phase === 2 ? TRUCO[st.before.pend + 1] : TRUCO[st.before.L + 1]) : { [E]: 'Envido', [R]: 'Real envido', [F]: 'Falta envido' }[st.action]);
async function finish() {
  const id = turnId; busy = true;
  if (s.win >= 0) { const k = s.win === me ? 0 : 1; g.score[k] = Math.min(TARGET, g.score[k] + s.pts); }
  g.hand++; lastHand = { steps, s, me, ai };
  const list = steps.map((st, k) => ({ st, k })).filter(x => isCall(x.st.action)).map(({ st, k }) => {
    const v = viewFor(st.before, st.actor), chance = chanceOf(v, st.action), reply = steps[k + 1]?.action;
    return { st, k, v, chance, lie: chance < LIE, folded: reply === N, by: st.actor };
  });
  const its = list.filter(c => c.by === ai), lies = its.filter(c => c.lie), mine = list.filter(c => c.by === me && c.lie);
  g.calls += its.length; g.lies += lies.length; g.worked += lies.filter(c => c.folded).length; g.caught += lies.filter(c => !c.folded).length; g.myLies += mine.length; g.myLiesWorked += mine.filter(c => c.folded).length;
  save(); bubble(''); draw(); face(lies.length ? 'grow' : '');
  document.querySelector('.mine').hidden = true;
  const over = Math.max(...g.score) >= TARGET, won = g.score[0] >= TARGET;
  const how = s.win < 0 ? 'The envido decided the game.' : `${s.win === me ? 'You win' : 'The machine wins'} the hand, ${plural(s.pts, 'point')}${s.folded ? ' (you gave up)' : ''}.${s.envWin >= 0 ? ` Envido: ${s.envPts} for ${s.envWin === me ? 'you' : 'it'}.` : ''}`;
  const quiet = its.some(c => c.st.action === T) ? null : steps.find(st => st.actor === ai && legal(st.before).includes(T));
  const hid = quiet && trucoChance(viewFor(quiet.before, ai), 600);
  const title = over ? (won ? 'You beat the liar' : 'The liar wins') : lies.length ? (lies.length > 1 ? `It lied ${lies.length} times` : 'It lied') : its.some(c => c.chance < 0.5) ? 'It stretched the truth' : its.length ? 'It told the truth' : 'It kept quiet';
  $('reveal').innerHTML = `<h2 class="${lies.length && !over ? 'lied' : ''}">${title}</h2><p>${how}</p>` +
    (its.length ? '' : `<p>It made no calls.</p>`) +
    (hid >= 0.8 ? `<p>It never said truco with a hand that wins ${pct(hid)} of the time. Silence doesn't count as a lie here, but it knew.</p>` : '') +
    its.map((c, i) => `<div class="call" id="call${i}"><h3><mark class="${c.lie ? '' : c.chance < 0.5 ? 'mid' : 'ok'}">${c.lie ? 'Lie' : c.chance < 0.5 ? 'Stretch' : 'True'}</mark>${callName(c.st)}, round ${c.st.before.trick + 1}${c.lie ? (c.folded ? '. You believed it.' : '. You didn\'t fold.') : ''}</h3>
      <div class="meter ${c.lie ? 'red' : ''}"><span>Its chance of winning that bet</span><i style="--w:${pct(c.chance)}"></i><b>${pct(c.chance)}</b></div><div class="more"><p>Working out why…</p></div></div>`).join('') +
    (mine.length ? `<p class="call">You lied too: ${mine.map(c => `${callName(c.st).toLowerCase()} with a ${pct(c.chance)} chance${c.folded ? ', and it folded' : ''}`).join('; ')}.</p>` : '') +
    (over ? `<p class="call">${summary()}</p>` : '') +
    `<div class="row"><button id="again" class="go">${over ? 'Play again' : 'Next hand'}</button>${over ? '<button id="copy">Copy my result</button>' : ''}<span>${g.lies ? `${plural(g.lies, 'lie')} in ${plural(g.calls, 'call')} this game` : 'No lies yet this game'}</span></div>`;
  $('reveal').hidden = false;
  $('again').onclick = () => { if (over) { g = fresh(); save(); } deal(); $('table').scrollIntoView({ block: 'start' }); };
  if (over) $('copy').onclick = async e => { const t = e.currentTarget; try { await navigator.clipboard.writeText(summary('It')); t.textContent = 'Copied'; } catch { t.textContent = 'Copy blocked here'; } };
  for (const [i, c] of its.entries()) { await wait(40); if (id !== turnId || !$('call' + i)) return; $('call' + i).querySelector('.more').innerHTML = why(c); }
}
function summary() {
  return `I ${g.score[0] >= TARGET ? 'beat' : 'lost to'} an AI that lies at truco, ${g.score[0]} to ${g.score[1]}. It lied ${plural(g.lies, 'time')} in ${plural(g.hand, 'hand')}. I believed ${g.worked} and called ${g.caught}. I lied ${plural(g.myLies, 'time')} myself.`;
}
function why(c) {
  const { acts, probs } = brain.odds(c.v), often = probs[acts.indexOf(c.st.action)], share = lieShare(brain, lastHand.steps, c.k), w = worth(brain, lastHand.steps, c.k), d = w.called - w.silent, one = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
  const pay = Math.abs(d) < 0.3 ? `Calling and staying quiet pay about the same here${often < 0.95 ? ', so it mixes them' : ''}.` : d > 0 ? `On average the hand pays ${one(w.called)} points after calling and ${one(w.silent)} after staying quiet.` : `On average the hand pays ${one(w.called)} points after calling and ${one(w.silent)} after staying quiet, so this call looks like a mistake.`;
  return `<div class="meter ${c.lie ? 'red' : ''}"><span>How often this call is a lie, going by what you could see</span><i style="--w:${pct(share)}"></i><b>${pct(share)}</b></div>
  <p><b>Why:</b> ${c.lie ? `a player like itself gives up ${pct(w.folds)} of the time here.` : (w.folds > 0.95 ? 'a player like itself nearly always folds here, but it costs nothing to ask.' : `a player like itself still accepts ${pct(1 - w.folds)} of the time.`)} ${pay} With these cards it makes this call ${pct(often)} of the time.</p>`;
}

/* ---------- the honesty check ---------- */
function swapCards() {
  if (!lastHand) { $('swapOut').textContent = 'Play one hand first.'; return; }
  const { steps, ai } = lastHand, asked = steps.filter(st => st.actor === ai); let changed = 0, n = 0;
  if (!asked.length) { $('swapOut').textContent = "It didn't get to decide anything last hand. Play another one."; return; }
  for (const st of asked) {
    const mine = JSON.stringify(brain.odds(viewFor(st.before, ai))), hands = possibleHands(viewFor(st.before, ai));
    for (let i = 0; i < 500; i++) {
      const x = clone(st.before), h = [...hands[Math.floor(Math.random() * hands.length)]].sort(byStrength); x.h = ai ? [h, x.h[1]] : [x.h[0], h];
      if (JSON.stringify(brain.odds(viewFor(x, ai))) !== mine) changed++; n++;
    }
  }
  $('swapOut').textContent = `Asked it ${plural(asked.length, 'question')} from the last hand, 500 times each, with different cards for you. Its answer changed ${changed} times.`;
}

/* ---------- start ---------- */
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) choose(b.dataset.a === 'fold' ? 'fold' : +b.dataset.a); });
const help = open => {
  $('intro').hidden = !open; document.querySelector('.mine').hidden = open || !s || s.phase === 3; $('reveal').hidden = open || !s || s.phase !== 3;
  $('deal').textContent = s ? 'Back to the game' : 'Deal me in'; if (open) $('intro').scrollIntoView({ block: 'nearest' });
};
$('howBtn').onclick = () => { if (s) help($('intro').hidden); else $('intro').scrollIntoView({ block: 'nearest' }); };
$('deal').onclick = () => { if (s) help(false); else if (brain) { deal(); $('table').scrollIntoView({ block: 'start' }); } };
$('orderBtn').onclick = () => { const o = $('order'); o.hidden = !o.hidden; $('orderBtn').setAttribute('aria-expanded', !o.hidden); if (!o.hidden) o.scrollIntoView({ block: 'nearest' }); };
$('oddsBtn').onclick = () => { showOdds = !showOdds; $('oddsBtn').textContent = 'My odds: ' + (showOdds ? 'on' : 'off'); $('oddsBtn').setAttribute('aria-pressed', showOdds); if (s) draw(); };
$('newBtn').onclick = () => { if (!brain) return; g = fresh(); save(); deal(); };
$('swap').onclick = swapCards;
const ranks = [...new Set(LEVEL)].sort((a, b) => b - a).map(l => LEVEL.map((x, c) => (x === l ? c : -1)).filter(c => c >= 0));
$('orderList').innerHTML = ranks.map(cs => `<div>${cardSVG(cs[0])}${cs.length === 1 ? cardName(cs[0]).replace(' of ', '<br>') : cs.length === 2 ? cardName(cs[0]).replace(' of ', '<br>') + ', ' + cardName(cs[1]).split(' of ')[1] : 'any ' + cardName(cs[0]).split(' ')[0]}</div>`).join('');
const opens = [9, 4, 1, 1, 1, 1, 0.4, 2, 10, 21], label = ['Hopeless', '', '', '', 'Middling', '', '', '', '', 'Nearly unbeatable'];
$('lieChart').innerHTML = opens.map((x, i) => `<div class="hb"><span>${label[i] || `wins ${i * 10} to ${i * 10 + 10}%`}</span><i class="${i < 3 ? 'hot' : ''}" style="--w:${x / 21 * 100}%"></i><b>${x < 1 ? 'under 1' : x}%</b></div>`).join('');
face(); draw(); $('rounds').innerHTML = [1, 2, 3].map(i => `<div class="round"><div class="pile"></div><span>Round ${i}</span></div>`).join('');
$('aiCards').innerHTML = `<div class="card">${backSVG}</div>`.repeat(3); document.querySelector('.mine').hidden = true;
bubble('¡Truco!', "I say that a lot. Sometimes it's true.");
$('deal').disabled = true; $('deal').textContent = 'Loading its brain…';
try {
  const r = await fetch('strategy.json'); if (!r.ok) throw new Error(r.status);
  brain = new Brain(await Table.load(await r.json())); $('deal').disabled = false; $('deal').textContent = g.hand ? `Keep playing, ${g.score[0]} to ${g.score[1]}` : 'Deal me in';
} catch (err) { $('deal').textContent = "Couldn't load its brain. Reload the page."; console.error(err); }
