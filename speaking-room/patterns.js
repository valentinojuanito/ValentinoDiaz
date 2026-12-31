/*
 * The checker. Each pattern walks through what was said and returns CHANCES: the places
 * where English needed that pattern. Every chance is either right or a slip.
 *
 *   scan("She work here and he likes it")
 *   -> { subject: [ {ok:false, said:"She work", better:"She works", ...}, {ok:true, said:"he likes"} ], ... }
 *
 * No model, no network, same input, same count. That is what lets the count be a progress score.
 */
(function (root) {
  const L = typeof module !== 'undefined' ? require('./words.js') : root.SR_WORDS;
  const set = s => new Set(s.split(' '));
  const PRON = set('i you he she it we they'), ADJ = L.adjectives, NOTLY = set('reply apply supply rely family fly early only july italy');
  const ADV = { has: x => L.adverbs.has(x) || (/..ly$/.test(x) && !NOTLY.has(x)) };
  const NEG = { "don't": 'do', "doesn't": 'does', "didn't": 'did', dont: 'do', doesnt: 'does', didnt: 'did' };
  const MODAL = set("can could will would should must may might cannot can't couldn't won't wouldn't shouldn't mustn't gonna");
  const AUX = set("do does did don't doesn't didn't can could will would should must may might can't couldn't won't wouldn't shouldn't let lets make makes made making help helps helped helping see saw seen seeing watch watched hear heard have having suggest suggested recommend recommended to than");
  const DET = set('a an the my your his her our their this that these those some any every each');
  const SDET = set('a an the my your his her our their this that every each another one');
  const LINK = set('because if when while that but so then where before after since although though until which who what how why think thinks thought know knows believe hope say says said guess and or like whether means as well yes no ok okay now also');
  const EVERY = set('everyone everybody nobody somebody someone anyone anybody');
  const PREP = set('for of in about without before after by at from on');
  const UNIT = set('year years month months week weeks day days hour hours semester semesters');
  const lower = t => t.toLowerCase();

  function tokenize(text) {
    const out = [], re = /[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g; let m, end = 0;
    text = String(text);
    while ((m = re.exec(text))) {
      const gap = text.slice(end, m.index);
      out.push({ w: lower(m[0]).replace(/’/g, "'"), at: m.index, to: m.index + m[0].length, start: !out.length || /[.?!;:\n]/.test(gap), comma: /[,()"“”–-]/.test(gap) });
      end = m.index + m[0].length;
    }
    out.forEach((t, i) => { let j = i; while (j + 1 < out.length && !out[j + 1].start) j++; t.last = j; });
    out.text = text; return out;
  }

  /* helpers that look around a position */
  const w = (T, i) => (T[i] ? T[i].w : '');
  const skipAdv = (T, i) => { while (T[i] && !T[i].start && ADV.has(T[i].w)) i++; return i; };
  const same = (T, a, b) => !!T[b] && T[b].last === T[a].last;
  function hit(T, ok, a, b, better, why) {
    return { ok, from: T[a].at, to: T[b].to, said: T.text.slice(T[a].at, T[b].to), better: ok ? '' : better, why: why || '' };
  }
  const slice = (T, a, b) => (a > b ? '' : T.text.slice(T[a].at, T[b].to));
  const join = (...p) => p.filter(Boolean).join(' ');

  const FUNC = set('and or but so if when while that which who what how why where because than then of in on at to for from by with without about into over under between before after since until is are was were be been being am do does did have has had can could will would should must may might not no yes all both many few several some any more most much other others such only same own people children men women police staff data media news one two three four five six seven eight nine ten first last next there here now today yesterday tomorrow i you he she it we they me him her us them my your his our their this these those a an the as also very too really just like lot kind sort way thing time day week month year rest majority number couple youth');
  const PLURAL = set('parents clients customers users developers friends engineers managers teams companies startups students colleagues teammates founders investors candidates banks apps models tools things ideas projects countries employees partners products agents recruiters interviewers interviews kids guys');
  const oneThing = x => L.singular.has(x) || (!!x && !FUNC.has(x) && !ADJ.has(x) && !L.isVerb(x) && !ADV.has(x) && !/s$|^\d|'/.test(x) && x.length > 2);
  const FOLLOW = { has: x => DET.has(x) || PRON.has(x) || ['to', 'with', 'from', 'very', 'hard', 'me', 'us', 'them', 'well', 'fine', 'really', 'everything', 'something', 'anything', 'nothing', 'everyone', 'at', 'on', 'in', 'about', 'when', 'because', 'all', 'most', 'more', 'too', 'fast', 'faster', 'better', 'every', 'people', 'for', 'like'].includes(x) };

  /* she work -> she works; people is -> people are */
  function subject(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w, before = T[i].start ? '' : w(T, i - 1), before2 = T[i].start || (T[i - 1] && T[i - 1].start) ? '' : w(T, i - 2);
      let kind = null;
      if (x === 'he' || x === 'she') kind = 'p';
      else if (x === 'it' && (!before || LINK.has(before) || ADV.has(before) || T[i].comma || (!L.isVerb(before) && !PREP.has(before) && !AUX.has(before) && !['with', 'to', 'into', 'through', 'than', 'is', 'was', 'are'].includes(before)))) kind = 'p';
      /* "they needs": only the slip is counted, because "they need" is right almost every time and would drown the rest */
      if (['i', 'you', 'we', 'they'].includes(x) && !AUX.has(before)) {
        const v = skipAdv(T, i + 1), f = same(T, i, v) && L.form(w(T, v), 's');
        if (f && f.base !== 'be' && !L.form(w(T, v), 'past')) out.push(hit(T, false, i, v, join(slice(T, i, v - 1), f.base)));
        else if (same(T, i, v) && w(T, v) === "doesn't") out.push(hit(T, false, i, v, join(slice(T, i, v - 1), "don't")));
        continue;
      }
      else if (EVERY.has(x) && (!before || LINK.has(before) || ADV.has(before))) kind = 'p';
      else if (x === 'people' && !(before === 'of' || before === 'the' && before2 === 'of')) kind = 'people';
      else if (PLURAL.has(x) && before !== 'of' && !PREP.has(before) && !PREP.has(before2) && !L.isVerb(before) && !L.isVerb(before2) && !AUX.has(before) && before2 !== 'and' && before !== 'and') kind = 'people';
      else if (oneThing(x) && before) {
        const d = SDET.has(before) ? i - 1 : !FUNC.has(before) && SDET.has(before2) ? i - 2 : -1;
        const rel = /^(who|that)$/.test(w(T, i + 1)) && !PRON.has(w(T, i + 2)) && !DET.has(w(T, i + 2));
        const pre = d >= 0 && !T[d].start && !(rel && !AUX.has(w(T, d - 1))) ? w(T, d - 1) : '';
        if (d >= 0 && (!pre || (LINK.has(pre) && pre !== 'and' && pre !== 'or' && pre !== 'as' && pre !== 'like' && pre !== 'before' && pre !== 'after' && pre !== 'since') || T[d].comma)) kind = 'n';
      }
      if (!kind) continue;
      const back = [before, before2, T[i - 3] && same(T, i, i - 3) ? w(T, i - 3) : ''];
      if (kind === 'p' && AUX.has(before) && before !== 'to' || (kind === 'n' && back.some(b => MODAL.has(b) || /^(do|does|did)/.test(b)))) continue;
      if (kind === 'p' && x !== 'it' && (before === 'and' || before === 'or') && PRON.has(before2)) continue;
      let v = skipAdv(T, i + 1); if (!same(T, i, v)) continue;
      const adverb = v > i + 1;
      /* "a client who never replies", "people on my team are" */
      if (kind === 'n' && ['who', 'that'].includes(w(T, v)) && !PRON.has(w(T, v + 1)) && !DET.has(w(T, v + 1))) v = skipAdv(T, v + 1);
      if (kind === 'people' && /^(on|in|from|at)$/.test(w(T, v)) && DET.has(w(T, v + 1))) v = skipAdv(T, v + 3);
      if (!same(T, i, v) || T[v].comma) continue;
      const vw = T[v].w, F = f => L.form(vw, f), lead = slice(T, i, v - 1);
      if (kind === 'people') {
        if (['is', 'was', 'has', "doesn't", "isn't", "wasn't", "hasn't"].includes(vw)) out.push(hit(T, false, i, v, join(lead, { is: 'are', was: 'were', has: 'have', "doesn't": "don't", "isn't": "aren't", "wasn't": "weren't", "hasn't": "haven't" }[vw])));
        else if (['are', 'were', 'have', "don't", "aren't", "weren't", "haven't"].includes(vw)) out.push(hit(T, true, i, v));
        else if (F('s') && vw !== 'is' && (x === 'people' || !L.nounish.has(F('s').base) || adverb)) out.push(hit(T, false, i, v, join(lead, F('s').base)));
        else if (F('base') && !F('past') && !L.nounish.has(vw)) out.push(hit(T, true, i, v));
        continue;
      }
      if (vw === "doesn't" || vw === 'does' || vw === 'has' || vw === "hasn't") { out.push(hit(T, true, i, v)); continue; }
      if (vw === "don't") { out.push(hit(T, false, i, v, join(lead, "doesn't"))); continue; }
      if (vw === 'have' || vw === "haven't") { out.push(hit(T, false, i, v, join(lead, vw === 'have' ? 'has' : "hasn't"))); continue; }
      if ((vw === 'are' || vw === 'were') && kind === 'p') { out.push(hit(T, false, i, v, join(lead, vw === 'are' ? 'is' : 'was'))); continue; }
      const s = F('s'), b = F('base');
      if (!s && !b || F('past') || vw === 'be' || vw === 'is') continue;
      const base = (s || b).base, nx = w(T, v + 1), more = same(T, v, v + 1);
      if (kind === 'n' && L.nounish.has(base) && base !== 'need' && !adverb && !(more && !T[v + 1].comma && FOLLOW.has(nx))) continue;
      if (s) out.push(hit(T, true, i, v)); else out.push(hit(T, false, i, v, join(lead, L.verbs[base].s)));
    }
    return out;
  }

  /* "what do the first week look like", "each of the suppliers have" */
  function subjectExtra(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w;
      if ((x === 'do' || x === 'does') && SDET.has(w(T, i + 1)) && (T[i].start || /^(what|why|how|when|where|who|which|and|but|so)$/.test(w(T, i - 1)))) {
        const n = L.isVerb(w(T, i + 3)) && oneThing(w(T, i + 2)) ? i + 2 : L.isVerb(w(T, i + 4)) && oneThing(w(T, i + 3)) || ['week', 'day', 'month', 'year'].includes(w(T, i + 3)) ? i + 3 : ['week', 'day', 'month', 'year', 'thing'].includes(w(T, i + 2)) ? i + 2 : -1;
        if (n > 0 && same(T, i, n + 1) && L.form(w(T, n + 1), 'base')) out.push(hit(T, x === 'does', i, n, 'does ' + slice(T, i + 1, n)));
      }
      if (/^(each|one|none)$/.test(x) && w(T, i + 1) === 'of' && DET.has(w(T, i + 2))) for (let j = i + 4; j <= i + 5 && same(T, i, j); j++) {
        const v = w(T, j), fix = { have: 'has', are: 'is', do: 'does', "don't": "doesn't", were: 'was' }[v];
        if (fix) { out.push(hit(T, false, i, j, join(slice(T, i, j - 1), fix))); break; } if (/^(has|is|does|doesn't|was)$/.test(v)) { out.push(hit(T, true, i, j)); break; }
      }
    }
    return out;
  }

  /* didn't went -> didn't go */
  function didBase(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w; let j = -1;
      if (NEG[x]) j = i + 1;
      else if (/^(do|does|did)$/.test(x) && w(T, i + 1) === 'not') j = i + 2;
      else if (/^(do|does|did)$/.test(x) && PRON.has(w(T, i + 1))) j = i + 2;
      else if (/^(does|did)$/.test(x) && SDET.has(w(T, i + 1)) && (T[i].start || /^(what|why|how|when|where|who|which|and|but|so)$/.test(w(T, i - 1)))) j = oneThing(w(T, i + 2)) && L.isVerb(w(T, i + 3)) ? i + 3 : oneThing(w(T, i + 3)) && L.isVerb(w(T, i + 4)) ? i + 4 : -1;
      if (j < 0) continue;
      if (PRON.has(w(T, j)) && NEG[x]) j++;
      if (j < T.length && T[j].comma) continue;
      j = skipAdv(T, j); if (!same(T, i, j)) continue;
      const v = T[j].w;
      if (L.form(v, 'base')) out.push(hit(T, true, i, j));
      else { const f = (L.forms.get(v) || [])[0]; if (f && !L.ingNouns.has(v)) out.push(hit(T, false, i, j, join(slice(T, i, j - 1), f.base))); }
    }
    return out;
  }

  /* must to go, can does -> must go, can do */
  function modals(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w; if (!MODAL.has(x) || x === 'gonna') continue;
      if ((x === 'can' || x === 'will' || x === 'might' || x === 'may') && DET.has(w(T, i - 1)) && !T[i].start && w(T, i - 1) !== 'that' && w(T, i - 1) !== 'this') continue;
      let j = i + 1; if (same(T, i, j) && T[j].comma) continue; if (w(T, j) === 'not') j++; if (PRON.has(w(T, j))) j++;
      j = skipAdv(T, j); if (!same(T, i, j)) continue;
      const v = T[j].w;
      if (v === 'to' && !DET.has(w(T, j + 1)) && !PRON.has(w(T, j + 1)) && same(T, i, j + 1)) {
        const b1 = w(T, i - 1), b2 = w(T, i - 2);
        if ([b1, b2].some(b => ['everything', 'anything', 'all', 'what', 'whatever', 'best', 'much', 'hard', 'most'].includes(b)) || w(T, i - 3) === 'best') continue;
        out.push(hit(T, false, i, j + 1, join(slice(T, i, j - 1), w(T, j + 1))));
      } else if (L.form(v, 'base')) out.push(hit(T, true, i, j));
      else { const f = (L.forms.get(v) || [])[0]; if (f && !L.ingNouns.has(v)) out.push(hit(T, false, i, j, join(slice(T, i, j - 1), f.base))); }
    }
    return out;
  }

  const MONTH = set('january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday');
  const NOW_YEAR = new Date().getFullYear();
  const isYear = x => /^(19|20)\d\d$/.test(x) && +x <= NOW_YEAR;
  /* spans that pin a sentence to a finished time */
  function pastMarkers(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w, p = w(T, i - 1);
      if (x === 'yesterday') out.push([i, i]);
      else if (x === 'last' && (UNIT.has(w(T, i + 1)) || MONTH.has(w(T, i + 1)) || ['night', 'summer', 'winter', 'weekend', 'time'].includes(w(T, i + 1))) && !['since', 'the', 'for'].includes(p)) out.push([i, i + 1]);
      else if (x === 'ago') { let a = i; while (a > 0 && !T[a].start && i - a < 4 && !UNIT.has(T[a].w)) a--; while (a > 0 && !T[a].start && (/^\d+$/.test(w(T, a - 1)) || ['a', 'one', 'two', 'three', 'four', 'five', 'six', 'ten', 'few', 'couple', 'of', 'some', 'many', 'several'].includes(w(T, a - 1)))) a--; if (w(T, a - 1) !== 'since') out.push([a, i]); }
      else if (x === 'later' && UNIT.has(p)) { let a = i - 1; while (a > 0 && !T[a].start && /^(\d+|a|one|two|three|four|five|six|few|some|many|several)$/.test(w(T, a - 1))) a--; out.push([a, i, 'after']); }
      else if (x === 'in' && isYear(w(T, i + 1)) && +w(T, i + 1) < NOW_YEAR) out.push([i, i + 1]);
      else if (x === 'when' && ['i', 'we', 'he', 'she'].includes(w(T, i + 1)) && ['was', 'were'].includes(w(T, i + 2))) { let b = i + 2; while (same(T, i, b + 1) && !PRON.has(w(T, b + 1)) && b - i < 9) b++; if (same(T, i, b + 1)) out.push([i, b, 'after']); else out.push([i, i + 2, 'before']); }
    }
    return out;
  }
  /* yesterday I go -> yesterday I went */
  function past(T) {
    const out = [], used = new Set();
    for (const [a, b, side] of pastMarkers(T)) {
      let best = null;
      const consider = (i, dist) => { if (best && best.dist <= dist) return; best = { i, dist }; };
      if (side !== 'before') for (let i = b + 1; same(T, a, i) && i - b <= 6; i++) if (PRON.has(T[i].w)) { consider(i, i - b); break; } else if (['now', 'today', 'but', 'so', 'because', 'which'].includes(T[i].w) || (T[i].comma && i > b + 1) || (T[i].w === 'and' && i === b + 1)) break;
      if (side !== 'after') for (let i = a - 1; i >= 0 && same(T, a, i) && a - i <= 12; i--) if (PRON.has(T[i].w) && L.isVerb(w(T, skipAdv(T, i + 1))) | /^(am|is|are|was|were|have|has)$/.test(w(T, skipAdv(T, i + 1)))) { consider(i, a - i); break; }
      if (!best || used.has(best.i)) continue;
      const i = best.i; let v = skipAdv(T, i + 1); if (!same(T, a, v) || (v >= a && v <= b)) continue; used.add(i);
      const before = w(T, i - 1); if (AUX.has(before) && !T[i].start) continue;
      const vw = T[v].w, lead = slice(T, i, v - 1);
      const toBe = { am: 'was', is: 'was', are: 'were' }[vw];
      if (toBe) { out.push(hit(T, false, i, v, join(lead, toBe))); continue; }
      if (vw === 'was' || vw === 'were' || vw === "wasn't" || vw === "weren't") { out.push(hit(T, true, i, v)); continue; }
      if (vw === 'have' || vw === 'has') {
        const n = skipAdv(T, v + 1), f = L.form(w(T, n), 'pp');
        if (f && same(T, a, n)) out.push(hit(T, false, i, n, join(lead, slice(T, v + 1, n - 1), f.base === 'be' ? (T[i].w === 'i' || /^(he|she|it)$/.test(T[i].w) ? 'was' : 'were') : L.verbs[f.base].past)));
        else if (w(T, v + 1) !== 'to' || vw === 'have') out.push(hit(T, false, i, v, join(lead, 'had')));
        continue;
      }
      if (vw === "don't" || vw === "doesn't") { out.push(hit(T, false, i, v, join(lead, "didn't"))); continue; }
      const P = L.form(vw, 'past'), B = L.form(vw, 'base') || L.form(vw, 's');
      if (P && B && P.base === B.base) continue;
      if (P) out.push(hit(T, true, i, v)); else if (vw === "didn't" || vw === 'did') out.push(hit(T, true, i, v)); else if (B) out.push(hit(T, false, i, v, join(lead, L.verbs[B.base].past)));
    }
    return out;
  }

  /* I work here since 2020 -> I've worked here since 2020 */
  function since(T) {
    const out = [];
    for (let i = 1; i < T.length; i++) {
      if (T[i].start) continue;
      const x = T[i].w, n = w(T, i + 1), n2 = w(T, i + 2); let kind = '';
      if (x === 'since' && (isYear(n) || MONTH.has(n) || n === 'last' || n === 'then' || n === 'yesterday' || /^(this|that)$/.test(n) && /^(morning|day|week|month|year|summer|moment|time)$/.test(n2) || (n === 'the' && /^(beginning|start|first|pandemic)$/.test(n2)) || (/^(a|\d+|one|two|three|four|five|six|few)$/.test(n) && [n2, w(T, i + 3), w(T, i + 4)].some(z => UNIT.has(z))) || (PRON.has(n) && (L.form(n2, 'past') || /^(was|were)$/.test(n2))))) kind = 'since';
      else if (x === 'for') { let j = i + 1; while (['the', 'last', 'past', 'almost', 'about', 'around', 'more', 'than', 'over', 'nearly', 'like'].includes(w(T, j))) j++; if (/^(\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|many|several|some|half)$/.test(w(T, j)) && (UNIT.has(w(T, j + 1)) || UNIT.has(w(T, j + 2)))) kind = 'for'; }
      if (!kind) continue;
      let s = -1; for (let k = i - 1; k >= 0 && same(T, i, k) && i - k <= 14; k--) if ((PRON.has(T[k].w) && T[k].w !== 'it') || (k > 0 && SDET.has(w(T, k - 1)) && oneThing(T[k].w) && !PREP.has(w(T, k - 2)))) { const z = w(T, skipAdv(T, k + 1)); if (L.isVerb(z) || /^(am|is|are|was|were|have|has|been|don't|doesn't|haven't|hasn't)$/.test(z)) { s = k; break; } } else if (/^(i|we|they|you)'(ve|m|re)$|^(he|she)'s$/.test(T[k].w)) { s = k; break; }
      if (s < 0) continue;
      const sw = T[s].w, contr = /'/.test(sw), v = contr ? s : skipAdv(T, s + 1), vw = T[v].w, after = skipAdv(T, v + 1), aw = w(T, after);
      const have = p => /^(i|we|you|they)$/.test(p) ? 'have' : 'has', who = contr ? sw.split("'")[0] : sw, Who = who === 'i' ? 'I' : PRON.has(who) ? who : slice(T, s - 1, s);
      const pp = L.form(aw, 'pp'), ing = L.form(aw, 'ing');
      if (/'ve$/.test(sw) || (/'s$/.test(sw) && (pp && !ing)) || ((vw === 'have' || vw === 'has') && pp && !contr) || vw === 'been') { out.push(hit(T, true, s, Math.min(after, i - 1))); continue; }
      if (/^(was|were)$/.test(vw) || AUX.has(w(T, s - 1)) && !T[s].start) continue;
      if (vw === 'am' || vw === 'is' || vw === 'are' || (contr && !/'ve$/.test(sw))) {
        if (ing && kind === 'for' && !L.stateVerbs.has(ing.base)) continue;
        if (ing) out.push(hit(T, false, s, after, `${Who} ${have(who)} been ${aw}`));
        else if (after <= i && (kind === 'since' || /^(already|now)$/.test(w(T, i + 4)) || /^(already|now)$/.test(w(T, i + 5)) || w(T, v + 1) === 'already')) out.push(hit(T, false, s, v, `${Who} ${have(who)} been`));
        continue;
      }
      if ((vw === "don't" || vw === "doesn't") && kind === 'since' && L.form(aw, 'base')) { out.push(hit(T, false, s, after, `${Who} ${have(who)}n't ${L.verbs[aw].pp}`)); continue; }
      if ((vw === "haven't" || vw === "hasn't") && pp) { out.push(hit(T, true, s, after)); continue; }
      if (vw === 'have' || vw === 'has') { out.push(hit(T, false, s, v, `${Who} ${have(who)} had`)); continue; }
      const f = L.form(vw, 'base') || L.form(vw, 's'), p = L.form(vw, 'past');
      if (f && !(p && p.base === f.base) && (kind === 'since' || L.stateVerbs.has(f.base))) out.push(hit(T, false, s, v, `${Who} ${have(who)} ${L.verbs[f.base].pp}`));
      else if (p && !f && kind === 'since') out.push(hit(T, false, s, v, `${Who} ${have(who)} ${L.verbs[p.base].pp}`));
    }
    return out;
  }

  /* without use, for improve -> without using, to improve */
  const FOLLOWN = set('change help');
  function prepIng(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w;
      if (x === 'forward' && w(T, i + 1) === 'to' && /^look/.test(w(T, i - 1))) {
        const f = L.form(w(T, i + 2), 'base'); if (f && same(T, i, i + 2)) out.push(hit(T, false, i, i + 2, 'forward to ' + L.verbs[f.base].ing)); else if (L.form(w(T, i + 2), 'ing')) out.push(hit(T, true, i, i + 2)); continue;
      }
      if (x === 'used' && w(T, i + 1) === 'to' && /^(i'm|he's|she's|we're|they're|you're|am|is|are|was|were|be|get|got|getting|not)$/.test(w(T, i - 1)) && same(T, i, i + 2)) {
        const f = L.form(w(T, i + 2), 'base'); if (f && !FOLLOWN.has(w(T, i + 2))) out.push(hit(T, false, i, i + 2, 'used to ' + L.verbs[f.base].ing)); else if (L.form(w(T, i + 2), 'ing')) out.push(hit(T, true, i, i + 2)); continue;
      }
      if (!PREP.has(x)) continue;
      const n = w(T, i + 1), n2 = w(T, i + 2); if (!same(T, i, i + 1)) continue;
      if (n === 'to' && L.form(n2, 'base') && (x === 'for' || x === 'without') && same(T, i, i + 2)) { out.push(hit(T, false, i, i + 2, x === 'for' ? 'to ' + n2 : 'without ' + L.verbs[L.form(n2, 'base').base].ing)); continue; }
      const ing = L.form(n, 'ing');
      if (ing && !L.ingNouns.has(n)) { out.push(hit(T, true, i, i + 1)); continue; }
      const f = L.form(n, 'base'), obj = same(T, i, i + 2) && !T[i + 2].comma && (DET.has(n2) || ['another', 'someone', 'something', 'more', 'me', 'us', 'them'].includes(n2));
      if (f && !L.pureVerbs.has(n) && obj && /^(of|about|by|without|before|after|for)$/.test(x) && !['work', 'back', 'care', 'love', 'process', 'state', 'question', 'example'].includes(n)) { out.push(hit(T, false, i, i + 1, x === 'for' ? 'to ' + n : `${x} ${L.verbs[f.base].ing}`)); continue; }
      if (!L.pureVerbs.has(n) || !f) continue;
      if (L.nounish.has(n) || ['work', 'help', 'start', 'use', 'try', 'study', 'talk', 'pay', 'measure', 'hire', 'finish', 'experience'].includes(n)) {
        /* "for work" is fine, "for help the team" is not */
        if (!same(T, i, i + 2) || !(obj || ['you', 'to', 'it'].includes(n2)) || (n2 === 'to' && n !== 'start' && n !== 'try') || /^(before|after)$/.test(x) && n === 'work' || (n2 === 'you' || n2 === 'it') && n !== 'use' && n !== 'help' || x === 'in' || x === 'at' || x === 'on') continue;
      }
      if (n === 'live' && (x === 'in' || x === 'for' && !same(T, i, i + 2))) continue;
      out.push(hit(T, false, i, i + 1, x === 'for' ? 'to ' + n : `${x} ${L.verbs[L.form(n, 'base').base].ing}`));
    }
    return out;
  }

  /* is important to -> it is important to */
  function dropIt(T) {
    const out = [], ST = set('because if although though think');
    const LEAD = /^(for (me|us|him|her|them)|in my opinion|sometimes|maybe|usually|normally|at first|at the end|in the end|here|now)$/;
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w, p = w(T, i - 1), begins = T[i].start || ST.has(p) || (p === 'so' && !T[i].start) || (p === 'when' && !T[i - 1].start) || (T[i].comma && !DET.has(p) && w(T, i) !== 'is') || [1, 2, 3].some(k => T[i - k] && T[i - k].last === T[i].last && (T[i - k].start || T[i - k].comma || LINK.has(w(T, i - k - 1))) && LEAD.test(T.slice(i - k, i).map(t => t.w).join(' '))) || (p === 'where' && T[i - 1] && !T[i - 1].start) || p === 'but';
      if (!begins) continue;
      const own = /^(it's|it'll)$/.test(x) ? i : x === 'it' && /^(is|was|isn't|wasn't|will)$/.test(w(T, i + 1)) ? i + 1 : -1;
      if (own >= 0) { let j = own + 1; if (w(T, j) === 'not' || w(T, j) === 'be') j++; if (same(T, i, j) && (ADJ.has(w(T, j)) || /^(a|an)$/.test(w(T, j)) || ADV.has(w(T, j)))) out.push(hit(T, true, i, j)); continue; }
      if (x === 'happens' && w(T, i + 1) === 'that') { out.push(hit(T, false, i, i + 1, 'it happens that')); continue; }
      if (x === 'it' && /^(makes|made|takes|took|works|worked|helps|helped|seems|seemed|depends|feels|felt|happens|happened|costs|cost|sounds)$/.test(w(T, i + 1)) && (T[i].start || T[i].comma || ST.has(p))) { out.push(hit(T, true, i, i + 1)); continue; }
      if (!/^(is|was|isn't|wasn't)$/.test(x)) continue;
      const q = /\?/.test(T.text.slice(T[T[i].last].to, T[T[i].last].to + 2)); if (q && T[i].start) continue;
      let j = i + 1; if (w(T, j) === 'not') j++; while (/^(still|also|already|just|maybe|usually|sometimes|often)$/.test(w(T, j))) j++;
      const a = w(T, j); if (p === 'but' && !(ADJ.has(a) && w(T, j + 1) === 'to') || p === 'where' && !ADJ.has(a)) continue;
      if (!same(T, i, j) || !(ADJ.has(a) || /^(a|an)$/.test(a)) || a === 'so' && w(T, j + 1) === 'that' || a === 'that') continue;
      if (['really', 'very', 'too', 'so', 'quite', 'super', 'not', 'always', 'pretty'].includes(a) && !ADJ.has(w(T, j + 1)) && !L.isVerb(w(T, j + 1))) continue;
      if (a === 'kind') continue;
      const said = slice(T, i, j); out.push(hit(T, false, i, j, (/^[A-Z]/.test(said) ? 'It ' : 'it ') + said[0].toLowerCase() + said.slice(1)));
    }
    return out;
  }

  /* more easy -> easier; differents -> different */
  const ER = { easy: 'easier', big: 'bigger', fast: 'faster', cheap: 'cheaper', small: 'smaller', old: 'older', young: 'younger', hard: 'harder', simple: 'simpler', near: 'nearer', long: 'longer', short: 'shorter', strong: 'stronger', high: 'higher', low: 'lower', large: 'larger', quick: 'quicker', slow: 'slower', good: 'better', bad: 'worse', happy: 'happier', busy: 'busier', cold: 'colder', hot: 'hotter', close: 'closer', early: 'earlier', late: 'later', new: 'newer', clear: 'clearer', safe: 'safer', great: 'greater', rich: 'richer', smart: 'smarter', nice: 'nicer', better: 'better', worse: 'worse', easier: 'easier', faster: 'faster', cheaper: 'cheaper', bigger: 'bigger' };
  const EST = b => ({ good: 'best', bad: 'worst', better: 'best', worse: 'worst' }[b] || (ER[b] ? ER[b].replace(/er$/, 'est') : b));
  const PLADJ = { differents: 'different', importants: 'important', interestings: 'interesting', difficults: 'difficult', bigs: 'big', specifics: 'specific', possibles: 'possible', reals: 'real', currents: 'current', technicals: 'technical', smalls: 'small', littles: 'little', olds: 'old', simples: 'simple', populars: 'popular', internationals: 'international', digitals: 'digital', principals: 'main', strongs: 'strong', usefuls: 'useful', complexes: 'complex', expensives: 'expensive', completes: 'complete' };
  const PLNOUN = { seniors: 'senior', juniors: 'junior', locals: 'local', goods: 'good', bests: 'best', news: 'new', finals: 'final', personals: 'personal' };
  const ERS = new Set(Object.values(ER));
  function adjectives(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w, n = w(T, i + 1), n2 = w(T, i + 2);
      if (x === 'more' && ER[n] && same(T, i, i + 1) && !T[i + 1].comma && !(same(T, i, i + 2) && !T[i + 2].comma && !/^(than|and|for|to|in|if|when|because|now|but|or|with|at|every|this|that|here|there|today|these|on|from|after|since|so|as|if|i|we|you|they|it)$/.test(n2))) { out.push(hit(T, false, i, i + 1, ER[n])); i++; continue; }
      if (x === 'most' && L.adjectives.has(n) && !ER[n] && /^(the|my|our)$/.test(w(T, i - 1)) && !/ly$|^(not|very|so|too)$/.test(n)) { out.push(hit(T, true, i, i + 1)); i++; continue; }
      if (x === 'most' && ER[n] && w(T, i - 1) === 'the' && !/er$|worse/.test(n)) { out.push(hit(T, false, i, i + 1, EST(n))); i++; continue; }
      if (PLNOUN[x] && /[^s]s$|^people$/.test(n) && !L.isVerb(n) && same(T, i, i + 1) && !T[i + 1].comma) { out.push(hit(T, false, i, i + 1, PLNOUN[x] + ' ' + n)); continue; }
      if (PLADJ[x] && !(x === 'complexes' || x === 'completes') || PLADJ[x] && /s$/.test(n) && x === 'complexes') { out.push(hit(T, false, i, i, PLADJ[x])); continue; }
      if (x === 'others' && same(T, i, i + 1) && /^(people|companies|countries|things|projects|teams|clients|persons|places|students|developers|jobs|apps|ways|options|problems)$/.test(n)) { out.push(hit(T, false, i, i + 1, 'other ' + n)); continue; }
      if (ERS.has(x) && !['later', 'closer', 'greater'].includes(x)) out.push(hit(T, true, i, i));
      else if ((x === 'different' || x === 'important' || x === 'other') && /[^s]s$/.test(n) && same(T, i, i + 1)) out.push(hit(T, true, i, i + 1));
    }
    return out;
  }

  /* patterns that are easier to read as phrase pairs: [slip, fix, right] */
  const P = (slip, fix, right) => ({ slip: slip && new RegExp('\\b(?:' + slip + ')\\b', 'gi'), fix, right: right && new RegExp('\\b(?:' + right + ')\\b', 'gi') });
  function pairs(list) {
    return T => {
      const out = [], t = T.text.replace(/’/g, "'");
      list.forEach(({ slip, fix, right }) => {
        let m;
        if (slip) { slip.lastIndex = 0; while ((m = slip.exec(t))) { const b = typeof fix === 'function' ? fix(m) : fix.replace(/\$(\d)/g, (_, k) => m[k] || '').trim(); if (b == null) continue; out.push({ ok: false, from: m.index, to: m.index + m[0].length, said: T.text.slice(m.index, m.index + m[0].length), better: b, why: '' }); } }
        if (right) { right.lastIndex = 0; while ((m = right.exec(t))) out.push({ ok: true, from: m.index, to: m.index + m[0].length, said: T.text.slice(m.index, m.index + m[0].length), better: '', why: '' }); }
      });
      out.sort((a, b) => a.from - b.from || a.ok - b.ok);
      return out.filter((x, i) => !out.some((y, j) => j !== i && !y.ok && x.from < y.to && y.from < x.to && (x.ok || j < i)));
    };
  }

  const NUM = '(?:\\d{2}|eighteen|nineteen|twenty|thirty|forty|fifty)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?';
  const MASS = 'advice|information|feedback|homework|equipment|software|hardware|furniture|knowledge|research|evidence|luggage|traffic';
  /* only when the word stands alone: "an advice", not "an advice column" */
  const END = '(?= (?:after|from|about|on|of|for|and|in|to|before|that|but|so|because|when|during|with|at|by|or|we|i|they|it|is|was|which|now|here|every|yesterday|last)\\b|[^\\w ]|\\s*$)';
  const wordForWord = pairs([
    P(`(i|he|she|you) (?:have|has) (${NUM}) years(?: old)?(?! of| in| to| left| more| doing| working)`, m => ({ i: "I'm", he: "he's", she: "she's", you: "you're" }[m[1].toLowerCase()] + ' ' + m[2]), `(?:i'm|i am|he's|he is|she's|she is|i was|he was|she was) ${NUM}(?: years old)?(?! (?:percent|minutes|hours|days))`),
    P('(?:make|do|making|doing) ((?:me |you |him |her |them )?(?:a |the |some |many |any )?(?:\\w+ )?)(questions?)', 'ask $1$2', '(?:ask|asks|asked|asking) (?:me |him |her |them |you |us )?(?:a |the |some |many |any |more |good |two |three |lots of |a lot of )?questions?'),
    P('made (a |the |some |many |me a )?(questions?)', 'asked $1$2'),
    P('(?:do|commit|doing|committing) ((?:a |the |some |many |this |any )?(?:\\w+ )?)(mistakes?)', 'make $1$2', '(?:make|makes|made|making) (?:a |the |some |many |this |that |more |fewer |a few |few |big |a big |my |any |lots of |a lot of )?mistakes?'),
    P('(?:did|committed) ((?:a |the |some |many |this |any )?(?:\\w+ )?)(mistakes?)', 'made $1$2'),
    P('(do|did|doing) (an|the|a big|a) effort', m => ({ do: 'make', did: 'made', doing: 'making' }[m[1].toLowerCase()] + ' ' + m[2] + ' effort'), '(?:make|makes|made|making) (?:an|the|a big|every) effort'),
    P('(say|said|says) (me|us|him|them)', m => ({ say: 'tell', said: 'told', says: 'tells' }[m[1].toLowerCase()] + ' ' + m[2]), '(?:tell|told|tells|telling) (?:me|us|him|her|them|you)'),
    P('(explain|explained|explains|explaining) (me|us|him|them|you)', '$1 to $2', '(?:explain|explained|explains|explaining) (?:it |that |this |the \\w+ )?to (?:me|us|him|her|them|you)'),
    P("(?:i am|i'm) agree", 'I agree', 'i (?:totally |completely |really |also )?(?:agree|disagree)'),
    P("(?:i am|i'm) not agree", "I don't agree"),
    P('(?:the )?most of (people|companies|startups|teams|clients|users|students|developers)', 'most $1', '(?<!the )most (?:people|companies|startups|teams|clients|users|students|developers)'),
    P('all the (days|weeks|months)', m => 'every ' + m[1].slice(0, -1), 'every (?:day|week|month|morning)'),
    P('know new people', 'meet new people', 'meet(?:ing)? new people'),
    P('(?:lose|lost|losing) (my |the |a lot of |your )?time', m => m[0].replace(/^losing/i, 'wasting').replace(/^lost/i, 'wasted').replace(/^lose/i, 'waste'), '(?:waste|wasted|wasting) (?:my |the |a lot of |your |any )?time'),
    P('(?:assist|assisted|assisting) to (a|an|the|my|this|that)', m => (/ed /i.test(m[0]) ? 'went to ' : /ing /i.test(m[0]) ? 'going to ' : 'go to ') + m[1], '(?:attend|attended|attending|went to|go to|going to) (?:a|an|the|my|this|that) (?:\\w+ )?(?:meeting|class|conference|event|course|university|talk|hackathon)s?'),
    P('(?:make|do) a (?:photo|picture)s?', 'take a photo', '(?:take|took|taking) (?:a |some )?(?:photo|picture)s?'),
    P('(?:win|won|winning) (money|experience)', m => (/^won/i.test(m[0]) ? 'earned ' : /ing/i.test(m[0]) ? 'earning ' : 'earn ').replace('earn', m[1] === 'experience' ? 'gain' : 'earn') + m[1], '(?:earn|earned|earning|make|made|making) money|(?:gain|gained|gaining|get|got|getting) (?:more |some )?experience'),
    P('(?:in|at) the actuality', 'nowadays'),
    P('have (?:the )?reason(?= (?:in|about|when)|$)', 'are right'),
  ]);
  const together = pairs([
    P('(depend|depends|depended|depending) (?:of|from|in)', '$1 on', '(?:depend|depends|depended|depending|rely|relies|relied) on'),
    P('(consist|consists|consisted) (?:in|on)', '$1 of', '(?:consist|consists|consisted) of'),
    P('(arrive|arrives|arrived|arriving) to(?! (?:be|find|see|meet|start|help|get|work|do|have)\\b)', m => m[1] + ' at', '(?:arrive|arrives|arrived|arriving) (?:at|in|on)'),
    P('(listen|listens|listened|listening) (music|podcasts?|the|my|him|her|them|me|a|users|clients|people|customers|radio)', '$1 to $2', '(?:listen|listens|listened|listening) to'),
    P('married with(?! (?:almost|no|two|three|a lot|lots|very|kids|children))', 'married to', 'married to'),
    P('(discuss|discussed|discussing|discusses) about', '$1', '(?:discuss|discussed|discussing|discusses) (?:the|it|this|that|a|our|my|how|what|ideas|every\\w*|with|options|these|those)'),
    P('different (?:of|that|to)(?= (?:the|my|what|other|others|a|his|her|this|your|our|mine))', 'different from', 'different from'),
    P('(good|bad|great|better|excellent) (?:in|on) (?=(?:math|maths|mathematics|english|sports?|design|programming|communication|sales|languages|excel|python|coding|numbers|science|physics|statistics|writing|this|that|what)\\b)', '$1 at '),
    P('(interested) (?:on|for|about|of)', '$1 in', 'interested in'),
    P('(good|bad|great|better|excellent) (?:in|on) (?=\\w+ing\\b)(?!morning|evening|building|training)', '$1 at ', '(?:good|bad|great|better|excellent) at'),
    P("(think|thinking|thought) in (?=(?:the|a|my|how|new|what|you|it|this|that|something|other|your|our)\\b)(?!the (?:morning|evening|afternoon|end))", '$1 about ', '(?:think|thinking|thought|thinks) (?:about|of)'),
    P('(focus|focused|focusing|focuses|concentrate|concentrated) (?:in|at)', '$1 on', '(?:focus|focused|focusing|focuses|concentrate|concentrated) on'),
    P('(responsible) (?:of|to|about)(?! the public)', '$1 for', 'responsible for'),
    P('(wait|waited|waiting) (me|him|her|them|you|the|my|an?)(?! (?:few|long|couple|lot|bit|while|week|day|month|year|minute|second|hour|whole|entire|little))', '$1 for $2', '(?:wait|waited|waiting) for'),
    P('(participate|participated|participating) (?:on|at|of)', '$1 in', '(?:participate|participated|participating) in'),
    P('(ask|asked|asking) to (me|him|her|them|us|my|the)(?! (?:be|have))', '$1 $2', '(?:ask|asked|asking) (?:me|him|her|them|us|my \\w+|the \\w+) (?:to|for|about|if|what|how|why)'),
    P('(enter|entered|entering) (?:to|in|into) (the|a|my|an) (company|university|job|market|room|team|building|office)', '$1 $2 $3', '(?:join|joined|joining|enter|entered|entering) (?:the|a|my|an) (?:\\w+ )?(?:company|university|market|room|team|building|office)'),
    P('(worried|worry) (?:for|by|of)(?= (?:the|my|a|this|that|how|money))', '$1 about', '(?:worried|worry) about'),
    P('in charge (?:to|for)', 'in charge of', 'in charge of'),
    P('(try|tried|trying) of', '$1 to', null),
    P('(spend|spent|spending) (.{1,24}?) in (?=\\w+ing\\b)(?!the )', '$1 $2 '),
  ]);
  const mass = pairs([
    P('informations|advices|feedbacks|softwares|hardwares|equipments|homeworks|knowledges|furnitures|evidences|luggages', m => m[0].replace(/s$/i, '')),
    P(`(?:an|a|one) (${MASS})${END}`, 'some $1'),
    P(`(many|few|several|these|those) (${MASS})${END}`, m => ({ many: 'a lot of', few: 'little', several: 'some', these: 'this', those: 'that' }[m[1].toLowerCase()] + ' ' + m[2]), `(?<!\\b(?:an|a|one|many|few|several|these|those) )(?:${MASS})(?! (?:engineer|developer|company|team|project)s?)`),
    P('peoples|childrens|womens|mens(?! )', m => ({ peoples: 'people', childrens: 'children', womens: 'women', mens: 'men' }[m[0].toLowerCase()]), 'children|women|(?<!sales)men'),
    P('persons', 'people'),
  ]);

  /* I want that you help me -> I want you to help me */
  function wantTo(T) {
    const out = [], V = /^(want|wants|wanted|need|needs|needed|expect|expects|expected|prefer|preferred)$/, O = { i: 'me', he: 'him', she: 'her', we: 'us', they: 'them', you: 'you', it: 'it' }, OBJ = set('me you him her us them it people');
    for (let i = 0; i < T.length; i++) {
      const x = T[i].w; let a = i;
      if (x === 'like' && /^(would|i'd|he'd|she'd|we'd|they'd|you'd)$/.test(w(T, i - 1))) a = i; else if (!V.test(x)) { if (!/^(ask|asks|asked|tell|tells|told|help|allow|allows|allowed)$/.test(x)) continue; if (OBJ.has(w(T, i + 1)) && w(T, i + 2) === 'to' && L.form(w(T, i + 3), 'base')) out.push(hit(T, true, i, i + 3)); continue; }
      const n = w(T, i + 1), n2 = w(T, i + 2), n3 = w(T, i + 3);
      if (!same(T, i, i + 1)) continue;
      if (n === 'that' && (O[n2] || n2 === 'people') && !/^needs|^expects/.test(x)) {
        const v = L.forms.get(n3) || []; if (!v.length) continue;
        out.push(hit(T, false, a, i + 3, `${x} ${O[n2] || n2} to ${v[0].base}`));
      } else if (n === 'that' && DET.has(n2)) {
        const k = [i + 4, i + 5].find(k => same(T, i, k) && (L.isVerb(w(T, k)) || /^(is|are|was|were)$/.test(w(T, k))) && !L.isVerb(w(T, k - 1)) | (k === i + 4 && L.nounish.has(n3)));
        if (k) out.push(hit(T, false, a, k, `${x} ${slice(T, i + 2, k - 1)} to ${(L.forms.get(w(T, k)) || [{ base: 'be' }])[0].base}`));
      } else if (DET.has(n) && oneThing(n2) && (L.form(n3, 's') || L.pureVerbs.has(n3) && L.form(n3, 'base')) && !L.nounish.has(n3) && same(T, i, i + 3)) out.push(hit(T, false, a, i + 3, `${x} ${n} ${n2} to ${L.forms.get(n3)[0].base}`));
      else if (OBJ.has(n) && n2 === 'to' && L.form(n3, 'base')) out.push(hit(T, true, a, i + 3));
      else if (OBJ.has(n) && n !== 'it' && n !== 'her' && n !== 'people' && L.pureVerbs.has(n2) && L.form(n2, 'base') && same(T, i, i + 2)) out.push(hit(T, false, a, i + 2, `${x} ${n} to ${n2}`));
      else if (DET.has(n)) { const k = [i + 3, i + 4].find(k => w(T, k) === 'to' && L.form(w(T, k + 1), 'base') && same(T, i, k + 1)); if (k && !L.isVerb(x === 'need' ? '' : w(T, k - 1)) | L.nounish.has(w(T, k - 1)) && x !== 'like') out.push(hit(T, true, a, k + 1)); }
    }
    return out;
  }

  const PATTERNS = [
    { id: 'subject', name: 'Verb matches the person', slip: 'She work with me', fix: 'She works with me', run: T => subject(T).concat(subjectExtra(T)) },
    { id: 'past', name: 'Past stays in the past', slip: 'Last year I start', fix: 'Last year I started', run: past },
    { id: 'since', name: 'Started then, still true', slip: 'I live here since 2020', fix: "I've lived here since 2020", run: since },
    { id: 'dropit', name: 'Don\'t drop the "it"', slip: 'Is important to ask', fix: "It's important to ask", run: dropIt },
    { id: 'did', name: 'One past is enough', slip: "I didn't went", fix: "I didn't go", run: didBase },
    { id: 'modal', name: 'Nothing after can or must', slip: 'You must to test it', fix: 'You must test it', run: modals },
    { id: 'preping', name: '-ing after little words', slip: 'Without ask anyone', fix: 'Without asking anyone', run: prepIng },
    { id: 'wantto', name: 'Want someone to', slip: 'I want that you see it', fix: 'I want you to see it', run: wantTo },
    { id: 'together', name: 'The word that goes with it', slip: 'It depends of the client', fix: 'It depends on the client', run: together },
    { id: 'words', name: 'Not word for word', slip: 'Can I make a question?', fix: 'Can I ask a question?', run: wordForWord },
    { id: 'mass', name: "Words that don't count", slip: 'They gave me an advice', fix: 'They gave me some advice', run: mass },
    { id: 'adj', name: 'Easier, not more easy', slip: 'This is more easy', fix: 'This is easier', run: adjectives },
  ];

  function scan(text) {
    const T = tokenize(text), out = {};
    PATTERNS.forEach(p => { out[p.id] = T.length ? p.run(T).map(c => ({ ...c, id: p.id })) : []; });
    return out;
  }
  const all = text => Object.values(scan(text)).flat().sort((a, b) => a.from - b.from);
  const API = { PATTERNS, scan, all, tokenize };
  if (typeof module !== 'undefined') module.exports = API; else root.SR = API;
})(typeof self !== 'undefined' ? self : this);
