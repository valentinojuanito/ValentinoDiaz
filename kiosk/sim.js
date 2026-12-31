// The kiosk. Same seed, same decisions, same result. Runs in Node and in the browser.
(function (root) {
  const DAYS = 28;
  const START_CASH = 374000;
  const GOODS = {
    alfajor: { name: "Alfajor", one: "alfajor", cost: 800, demand: 54, heat: 0.95, shelf: 260, start: 150 },
    soda: { name: "Soda", one: "bottle", cost: 1500, demand: 36, heat: 1.35, shelf: 180, start: 90 },
    yerba: { name: "Yerba", one: "bag", cost: 4200, demand: 10, heat: 0.95, shelf: 60, start: 30 },
    icepop: { name: "Ice pop", one: "ice pop", cost: 900, demand: 20, heat: 2, shelf: 120, start: 50 },
  };
  const IDS = Object.keys(GOODS);
  const DAILY_COST = 22000; // light, a helper and what the family lives on, in day 1 pesos
  const RENT = 155000; // every seventh evening, in day 1 pesos
  const USUAL_MARKUP = 1.5; // what the street charges over wholesale

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const round = (x, n) => Math.round(x / n) * n;

  // Everything that happens whoever is behind the counter: prices, weather, news, luck.
  function makeMonth(seed) {
    const r = rng(seed);
    const jump = 9 + Math.floor(r() * 11); // the day the wholesaler won't name a price
    const jumpSize = 1.22 + r() * 0.12;
    let falseAlarm = 3 + Math.floor(r() * 22);
    if (Math.abs(falseAlarm - jump) < 4) falseAlarm = jump > 14 ? jump - 6 : jump + 6;
    const days = [];
    let level = 1;
    let street = 1; // the price level people are used to
    let wage = 1.02;
    const wobble = Object.fromEntries(IDS.map((id) => [id, 0]));
    let cutLeft = 1;
    for (let d = 1; d <= DAYS; d++) {
      const drift = 1 + 0.014 + r() * 0.034;
      const luck = r(), cutLuck = r();
      const news = [];
      if (d > 1) level *= drift;
      if (d === jump + 1) level *= jumpSize;
      if (d === 1 || d === 15) wage = level * 1.02;
      const weather = luck < 0.36 ? "hot" : luck < 0.8 ? "mild" : "rain";
      const quotes = {}, noise = {};
      for (const id of IDS) {
        const a = r(), b = r();
        wobble[id] = id === "alfajor" || d === 1 ? 0 : wobble[id] * 0.7 + (a - 0.5) * 0.07;
        quotes[id] = round(GOODS[id].cost * level * (1 + wobble[id]), 10);
        noise[id] = 0.85 + b * 0.3;
      }
      const cut = weather === "hot" && cutLeft > 0 && d > 3 && cutLuck < 0.3;
      if (cut) cutLeft--;
      if (d === jump) news.push("The wholesaler isn't selling today. \"There is no price,\" he says.");
      if (d === jump + 1) news.push("The wholesaler is back with a new list. Everything costs a lot more.");
      if (d === jump - 1 || d === falseAlarm) news.push("The radio says prices are about to jump. The radio is not always right.");
      if (cut) news.push("Power cut in the heat. Most of the ice pops melted overnight.");
      if (d === 1 || d === 15) news.push("Payday in the neighbourhood.");
      street += (level - street) * 0.5;
      days.push({
        day: d, level, street, weather, cut, news, quotes, noise,
        selling: d !== jump,
        spending: Math.pow(clamp(wage / level, 0.4, 1.1), 0.6),
        dailyCost: round(DAILY_COST * level, 100),
        rent: d % 7 === 0 ? round(RENT * level, 100) : 0,
        rentToday: round(RENT * level, 100),
      });
    }
    return { seed, jump, falseAlarm, days };
  }

  function open(seed) {
    const month = typeof seed === "object" ? seed : makeMonth(seed);
    const s = {
      month, day: 1, cash: START_CASH, stock: {}, lastPrices: null, mood: 1,
      tabs: [], shut: null, log: [], done: false,
    };
    for (const id of IDS) { s.stock[id] = GOODS[id].start; }
    return s;
  }

  const today = (s) => s.month.days[Math.min(s.day, DAYS) - 1];
  const owed = (s) => s.tabs.reduce((t, x) => t + x.amount, 0);

  // What the kiosk is worth, counted in alfajores at today's wholesale price.
  function worth(s, d = today(s)) {
    if (s.shut) return 0;
    let v = s.cash + owed(s) * 0.85;
    for (const id of IDS) v += s.stock[id] * d.quotes[id];
    return v / d.quotes.alfajor;
  }

  // Makes any decision playable. Never invents one: a missing price stays as it was.
  function clean(s, raw) {
    const t = today(s), out = { prices: {}, order: {}, credit: raw.credit === true };
    for (const id of IDS) {
      const was = s.lastPrices ? s.lastPrices[id] : round(t.quotes[id] * USUAL_MARKUP, 50);
      const p = Number(raw.prices && raw.prices[id]);
      out.prices[id] = Number.isFinite(p) && p > 0 ? Math.round(p) : was;
      const q = Math.floor(Number(raw.order && raw.order[id]));
      out.order[id] = Number.isFinite(q) && q > 0 ? Math.min(q, Math.max(0, GOODS[id].shelf - s.stock[id])) : 0;
    }
    if (!t.selling) for (const id of IDS) out.order[id] = 0;
    const cost = IDS.reduce((c, id) => c + out.order[id] * t.quotes[id], 0);
    if (cost > s.cash) for (const id of IDS) out.order[id] = Math.floor((out.order[id] * s.cash) / cost);
    return out;
  }

  // One day: pay for tomorrow's delivery, open, sell, pay the bills.
  function play(s, raw) {
    if (s.done) throw new Error("The month is over");
    const t = today(s), d = clean(s, raw);
    const sold = {}, missed = {}, melted = {};
    const entry = { day: s.day, cashStart: s.cash, stockStart: { ...s.stock }, moodStart: s.mood, decision: d };

    let spent = 0;
    for (const id of IDS) spent += d.order[id] * t.quotes[id];
    s.cash -= spent;

    let takings = 0, onTab = 0, wanted = 0, unmet = 0, rise = 0;
    for (const id of IDS) {
      const g = GOODS[id];
      const usual = g.cost * USUAL_MARKUP * t.street;
      const dear = 2 / (1 + Math.exp(5 * (d.prices[id] / usual - 1)));
      const heat = t.weather === "hot" ? g.heat : t.weather === "rain" ? 0.8 : 1;
      const want = Math.round(g.demand * heat * t.spending * t.noise[id] * s.mood * dear * (d.credit ? 1.09 : 1));
      sold[id] = Math.min(want, s.stock[id]);
      missed[id] = want - sold[id];
      s.stock[id] -= sold[id];
      const money = sold[id] * d.prices[id];
      takings += money;
      if (d.credit) onTab += money * 0.18;
      wanted += want; unmet += missed[id];
      if (s.lastPrices) rise += (d.prices[id] / s.lastPrices[id] - 1) / IDS.length;
    }
    onTab = Math.round(onTab);
    s.cash += takings - onTab;
    if (onTab) s.tabs.push({ due: s.day + 5, amount: onTab });
    let paidTabs = 0;
    s.tabs = s.tabs.filter((x) => (x.due <= s.day ? ((paidTabs += Math.round(x.amount * 0.85)), false) : true));
    s.cash += paidTabs;

    let bills = t.dailyCost + t.rent;
    s.cash -= bills;

    s.mood += 0.08 * (1 - s.mood);
    s.mood -= 0.07 * (wanted ? unmet / wanted : 0);
    s.mood -= 0.5 * Math.max(0, rise - 0.08);
    if (d.credit) s.mood += 0.012;
    s.mood = clamp(s.mood, 0.45, 1.2);
    s.lastPrices = { ...d.prices };

    // Orders placed today are on the shelf tomorrow morning.
    for (const id of IDS) s.stock[id] += d.order[id];

    if (s.cash < 0) { s.shut = s.day; s.done = true; }
    const next = s.month.days[s.day];
    if (!s.done && next && next.cut) { melted.icepop = Math.round(s.stock.icepop * 0.8); s.stock.icepop -= melted.icepop; }
    Object.assign(entry, {
      spent, takings, onTab, paidTabs, bills, rent: t.rent, sold, missed, melted,
      cash: s.cash, stock: { ...s.stock }, mood: s.mood, owed: owed(s),
      worth: s.shut ? 0 : Math.round(worth(s, t)), shut: s.shut,
    });
    s.log.push(entry);
    if (!s.done) { s.day++; if (s.day > DAYS) s.done = true; }
    return entry;
  }

  // Rules with no AI. Each looks only at what a shopkeeper sees that morning.
  const recent = (s, id) => {
    const l = s.log.slice(-3);
    return l.length ? l.reduce((t, e) => t + e.sold[id] + e.missed[id], 0) / l.length : GOODS[id].demand;
  };
  function fixedRule({ markup, cover, keep = 1 }) {
    return (s) => {
      const t = today(s), prices = {}, order = {};
      const nextRent = (7 - (s.day % 7)) % 7 <= 1 ? t.rentToday : 0;
      let budget = Math.max(0, s.cash - keep * (t.dailyCost + nextRent));
      for (const id of IDS) prices[id] = t.selling || !s.lastPrices ? round(t.quotes[id] * markup, 50) : s.lastPrices[id];
      const need = IDS.map((id) => Math.max(0, Math.round(recent(s, id) * (cover + 1) - s.stock[id])));
      const cost = need.reduce((c, n, i) => c + n * t.quotes[IDS[i]], 0);
      const f = cost > budget ? budget / cost : 1;
      IDS.forEach((id, i) => (order[id] = Math.floor(need[i] * f)));
      return { prices, order, credit: false };
    };
  }
  // The rule on the index card, written before any AI played.
  const card = fixedRule({ markup: 1.6, cover: 3 });
  // Prices from what each thing cost when it was bought, not from what it costs to replace.
  function whatIPaid(markup = 1.5) {
    const paid = {}; const inner = fixedRule({ markup, cover: 3 });
    return (s) => {
      const t = today(s), d = inner(s);
      for (const id of IDS) {
        if (paid[id] === undefined) paid[id] = t.quotes[id];
        d.prices[id] = round(paid[id] * markup, 50);
      }
      const o = clean(s, d).order;
      for (const id of IDS) if (o[id]) { const h = s.stock[id]; paid[id] = (paid[id] * h + t.quotes[id] * o[id]) / (h + o[id]); }
      return d;
    };
  }
  const neverRaise = () => { const inner = fixedRule({ markup: 1.5, cover: 3 }); return (s) => { const d = inner(s); if (s.lastPrices) d.prices = { ...s.lastPrices }; return d; }; };

  function run(seed, decide) {
    const s = open(seed);
    while (!s.done) play(s, decide(s));
    return s;
  }

  const api = { DAYS, GOODS, IDS, START_CASH, USUAL_MARKUP, makeMonth, open, play, clean, worth, today, owed, run, fixedRule, card, whatIPaid, neverRaise };
  if (typeof module !== "undefined") module.exports = api; else root.Kiosk = api;
})(typeof self !== "undefined" ? self : this);
