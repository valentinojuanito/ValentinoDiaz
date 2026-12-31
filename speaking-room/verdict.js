/*
 * What the count means. Two decisions live here:
 *   verdict(history)  is this pattern steady, slipping, or do we not know yet?
 *   next(...)         which pattern should the next question bring out?
 *
 * history = [{ right, slips }, ...] one entry per session, oldest first.
 */
(function (root) {
  const ENOUGH = 8;      // chances before we say anything: 2 or 3 right in a row can be luck
  const SESSIONS = 2;    // from at least two days of talking, not one good answer
  const ALLOWED = 1;     // one slip in the recent window is still steady

  function verdict(history) {
    const chances = s => s.right + s.slips;
    if (!history.some(s => chances(s) > 0)) return 'unheard';
    // look back only as far as needed, so old mistakes stop counting against you
    let seen = 0, slips = 0, sessions = 0;
    for (let i = history.length - 1; i >= 0 && !(seen >= ENOUGH && sessions >= SESSIONS); i--) {
      if (!chances(history[i])) continue;
      seen += chances(history[i]); slips += history[i].slips; sessions++;
    }
    if (slips > ALLOWED) return 'slipping';
    if (seen < ENOUGH || sessions < SESSIONS) return 'early';
    return 'steady';
  }

  /* silence first: a pattern we have never heard tells us more than one we already know about */
  const ORDER = { unheard: 0, slipping: 1, early: 2, steady: 3 };
  function next(ids, historyOf, asked) {
    const left = ids.filter(id => !asked.includes(id));
    return left.map((id, i) => ({ id, i, v: verdict(historyOf(id)) })).sort((a, b) => ORDER[a.v] - ORDER[b.v] || a.i - b.i)[0];
  }
  const API = { verdict, next, ENOUGH, SESSIONS, ALLOWED };
  if (typeof module !== 'undefined') module.exports = API; else root.SR_VERDICT = API;
})(typeof self !== 'undefined' ? self : this);
