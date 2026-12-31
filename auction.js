// Auction drafts: what a player is worth, what he will probably cost, and the price at which to stop bidding.
(function (root) {
  const E = root.Engine;
  // Winning bids from a published 12-team, $260 baseball auction, highest first. Used until you add your own league's prices.
  const runs = s => s.split(' ').flatMap(x => { const [v, n] = x.split('x'); return Array(+(n || 1)).fill(+v); });
  const MARKET = { B: runs('52 49x2 43 42x2 38 37x2 36x4 35 33 31 30x2 29x2 28x2 27x2 26x2 25x4 23x2 21x3 20 19x2 18x2 17x3 16x3 15x6 13x6 12x6 11x6 10x5 9x9 8x7 7x7 6x11 5x11 4x10 3x4 2x17 1x16'), P: runs('31x2 29 23x2 21x2 20x2 19x2 18x3 17 16x7 15x3 14x3 13x4 12x3 11x5 10x4 9x7 8x5 7x6 6x5 5x3 4x10 3x8 2x10 1x9'),
    // Football, from a published 12-team half-PPR auction, doubled to a $200 budget.
    QB: runs('26 24 22 14x2 12 8x3 6 4x4 1x5'), RB: runs('66x2 62 44 40 38x2 36 32 28x2 26x2 22 20x2 16x2 14x3 12x4 10x5 8x5 6x6 4x8 1x16'), WR: runs('60 56 52 50 48 46 44 36 34x2 32x2 28x3 26 24x5 20x3 18x3 16x3 14 12x3 10x4 8x3 6x4 4x4 1x16'), TE: runs('30 22 20 18 16 14 10 8 6x3 1x6'), K: runs('2x3 1x20'), DEF: runs('4 3x2 2x2 1x20') };
  const TOPD = { B: 75, P: 45 };
  // How auction dollars really paid off, 2019 to 2026: a player priced at d earned about a times d to the b. Stars and pitchers fell short most.
  const PAY = { B: [2.1, 0.65], P: [1.3, 0.65], QB: [1.6, 0.75], RB: [2.5, 0.65], WR: [2.7, 0.6], TE: [1, 0.85], K: [1, 1], DEF: [1, 1] };
  const kind = p => p.type === 'B' || p.type === 'P' ? p.type : E.mainPos(p), RES = /^(IR|IL|DL|NA)/;
  const spots = lg => lg.slots.filter(s => !RES.test(s.pos)).reduce((a, s) => a + s.count, 0);
  const starts = lg => lg.slots.filter(s => !E.RESERVE.test(s.pos)).reduce((a, s) => a + s.count, 0);
  // Splits all the money in the room by how far each player beats the free alternative at his position.
  function values(players, lg, o) {
    const T = lg.numTeams, n = spots(lg), pot = T * (o.budget - n), type = p => p.type === 'P' ? 'P' : 'B', cats = lg.scoring === 'cats', key = p => E.nameKey(p.name);
    const dull = p => !cats && /^(K|DEF)$/.test(E.mainPos(p)), sum = l => l.reduce((a, p) => a + (dull(p) ? 0 : Math.max(0, p.vor)), 0), share = cats ? { B: o.hit ?? 0.67, P: 1 - (o.hit ?? 0.67) } : { B: 1, P: 0 };
    for (const t of cats ? ['B', 'P'] : ['B']) { const l = cats ? players.filter(p => type(p) === t) : players, s = sum(l) || 1; for (const p of l) p.raw = o.given ? p.raw : dull(p) ? 1 + Math.min(1, Math.max(0, p.vor) / 4) : 1 + Math.max(0, p.vor) * pot * share[t] / s; }
    // Worth: the same money, moved toward what has really paid off.
    const paid = players.map(p => { const [a, b] = PAY[kind(p)] || [1, 1]; return dull(p) ? 0 : p.raw > 1 ? Math.max(0, a * Math.min(p.raw, TOPD[kind(p)] || 90) ** b - 1) : 0; }), order = players.map((p, i) => i).sort((i, j) => paid[j] - paid[i]).slice(0, T * n), k = pot / (order.reduce((a, i) => a + paid[i], 0) || 1);
    players.forEach((p, i) => { p.worth = dull(p) ? p.raw : 1 + paid[i] * k; });
    market(players, lg, o, T, n);
    return players;
  }
  // Expected price: this year's average prices if you added them, shaped by what your own league paid before.
  function market(players, lg, o, T, n) {
    const cats = lg.scoring === 'cats', key = p => E.nameKey(p.name), avg = o.avg || {}, past = o.past || [], seen = Object.fromEntries(past.map(x => [x.k, x.price]));
    const groups = {}; for (const p of players) { p.lastPrice = seen[key(p)] ?? null; p.avgPrice = avg[key(p)] ?? null; (groups[cats ? (p.type === 'P' ? 'P' : 'B') : E.mainPos(p)] ??= []).push(p); }
    const hasAvg = players.filter(p => p.avgPrice != null).length > 20, curve = {};
    // Your league's price for the best, second best and so on, in each group.
    if (past.length > 30) { const by = {}, of = new Map(players.map(p => [key(p), p])); for (const x of past) { const p = of.get(x.k), g = x.g || (p && (cats ? (p.type === 'P' ? 'P' : 'B') : E.mainPos(p))); if (g) (by[g] ??= []).push(x.price); } const f = o.budget / (o.pastBudget || o.budget); for (const g in by) if (by[g].length >= (cats ? 20 : 4)) curve[g] = by[g].sort((a, b) => b - a).map(v => v * f); }
    for (const [g, l] of Object.entries(groups)) {
      const rank = [...l].sort((a, b) => hasAvg ? (b.avgPrice ?? -1) - (a.avgPrice ?? -1) || b.raw - a.raw : b.raw - a.raw), c = curve[g] || MARKET[g] ? MARKET[g].map(v => Math.max(1, v * o.budget / (cats ? 260 : 200))) : null, per = curve[g] ? 1 : T / 12;
      rank.forEach((p, i) => { const r = c ? Math.max(1, c[Math.floor(i / per)] ?? 1) : Math.max(1, p.raw); p.mkt = hasAvg && p.avgPrice != null ? (curve[g] ? 0.5 * r + 0.5 * p.avgPrice : p.avgPrice) : r; });
    }
    // Keep the total equal to the money in the room.
    const top = [...players].sort((a, b) => b.mkt - a.mkt).slice(0, T * n), s = top.reduce((a, p) => a + p.mkt - 1, 0), k = T * (o.budget - n) / (s || 1); for (const p of players) p.mkt = 1 + (p.mkt - 1) * k;
  }
  // sales: [key, price, team]. Team 0 is you.
  function room(players, sales, lg, o) {
    const T = lg.numTeams, n = spots(lg), teams = Array.from({ length: T }, (_, i) => ({ i, left: o.budget, open: n, got: [] })), by = new Map(players.map(p => [p.key, p]));
    for (const [k, c, t] of sales) { const m = teams[t]; if (!m) continue; m.left -= c; m.open--; m.got.push({ p: by.get(k), c }); }
    for (const t of teams) t.max = t.open > 0 ? Math.max(0, t.left - (t.open - 1)) : 0;
    const gone = new Set(sales.map(s => s[0])), free = players.filter(p => !gone.has(p.key)), money = teams.reduce((a, t) => a + Math.max(0, t.left), 0), open = teams.reduce((a, t) => a + Math.max(0, t.open), 0);
    const heat = f => { const s = free.map(p => p[f]).sort((a, b) => b - a).slice(0, open).reduce((a, x) => a + x - 1, 0); return s > 1 ? Math.min(3, Math.max(0.3, (money - open) / s)) : 1; }, hw = heat('worth'), hm = heat('mkt');
    for (const p of free) { p.now = 1 + (p.worth - 1) * hw; p.exp = Math.max(1, 1 + (p.mkt - 1) * hm); }
    return { teams, me: teams[0], free, money, open, heat: hm, heatWorth: hw, gone };
  }
  // Which lineup spots you still need, by position, plus the flexible ones.
  const FLEX = { 'W/R/T': ['RB', 'WR', 'TE'], 'W/R': ['RB', 'WR'], 'W/T': ['WR', 'TE'], 'Q/W/R/T': ['QB', 'RB', 'WR', 'TE'], Util: ['C', '1B', '2B', '3B', 'SS', 'OF', 'Util'], P: ['SP', 'RP'], CI: ['1B', '3B'], MI: ['2B', 'SS'] };
  function needs(mine, lg) {
    const b = E.best(mine.map(p => ({ ...p, slot: '', locked: false })), lg, 'worth'), need = {}, flex = []; for (const x of b.lineup) if (!x.p) FLEX[x.slot] ? flex.push(FLEX[x.slot]) : need[x.slot] = (need[x.slot] || 0) + 1;
    return { need, flex, bench: 0 };
  }
  // Best total worth you can still buy for every amount of money, at expected prices. Each player counts at his scarcest open position.
  function planner(free, st, B, skip) {
    const P = [...new Set([...Object.keys(st.need), ...st.flex.flat()])], groups = Object.fromEntries(P.map(k => [k, []])), scarce = ['C', 'SS', '2B', '3B', '1B', 'TE', 'QB', 'RB', 'WR', 'OF', 'RP', 'SP', 'K', 'DEF', 'Util'];
    for (const p of free) { if (p === skip) continue; const e = p.elig.filter(x => groups[x]).sort((a, b) => ((st.need[b] || 0) > 0) - ((st.need[a] || 0) > 0) || scarce.indexOf(a) - scarce.indexOf(b)); if (e.length) groups[e[0]].push(p); }
    const kinds = []; for (const f of st.flex) { const k = f.join(), x = kinds.find(y => y.k === k); x ? x.n++ : kinds.push({ k, f, n: 1 }); }
    // Only one kind of flexible spot per position is tracked exactly, which covers normal leagues.
    const F = kinds.map(k => k.n), size = F.reduce((a, n) => a * (n + 1), 1); let g = Array.from({ length: size }, () => null); g[0] = new Float32Array(B + 1);
    for (const pos of P) {
      const ki = kinds.findIndex(k => k.f.includes(pos)), step = ki < 0 ? 0 : F.slice(0, ki).reduce((a, n) => a * (n + 1), 1), extra = ki < 0 ? 0 : F[ki], n = st.need[pos] || 0, K = n + extra; if (!K) continue;
      const l = groups[pos], c = new Set(); [...l].sort((a, b) => b.now - a.now).slice(0, 14).forEach(p => c.add(p)); [...l].sort((a, b) => (b.now - b.exp) - (a.now - a.exp)).slice(0, 18).forEach(p => c.add(p)); [...l].filter(p => p.exp < 1.6).sort((a, b) => b.now - a.now).slice(0, 8).forEach(p => c.add(p));
      const f = Array.from({ length: K + 1 }, () => new Float32Array(B + 1).fill(-1e6)); f[0].fill(0);
      for (const p of c) { const w = Math.max(1, Math.round(p.exp)), v = p.now; for (let k = K; k > 0; k--) for (let b = B; b >= w; b--) { const t = f[k - 1][b - w] + v; if (t > f[k][b]) f[k][b] = t; } }
      const h = Array.from({ length: size }, () => null);
      for (let s = 0; s < size; s++) { if (!g[s]) continue; const used = ki < 0 ? 0 : Math.floor(s / step) % (F[ki] + 1);
        for (let e = 0; e <= extra - used; e++) { const a = g[s], q = f[n + e], t = s + e * step, r = h[t] ??= new Float32Array(B + 1).fill(-1e6); let last = -1; for (let x = 0; x <= B; x++) { if (q[x] < 0 && n + e > 0 || q[x] === last) continue; last = q[x]; for (let b = x; b <= B; b++) { const v = a[b - x] + q[x]; if (v > r[b]) r[b] = v; } } } }
      g = h;
    }
    return g[size - 1] || new Float32Array(B + 1);
  }
  // The most to pay: the price where owning him, plus the best team the rest of your money can buy, is no better than letting him go.
  function limit(p, r, lg) {
    const me = r.me; if (me.open <= 0) return { stop: 0, why: 'Your roster is full' };
    const mine = me.got.map(x => x.p).filter(Boolean), st = needs(mine, lg), left = Object.values(st.need).reduce((a, b) => a + b, 0) + st.flex.length, bench = Math.max(0, me.open - left), B = Math.max(0, Math.min(400, me.left - bench));
    const fits = p.elig.find(e => st.need[e] > 0), fx = fits ? -1 : st.flex.findIndex(f => p.elig.some(e => f.includes(e)));
    if (!fits && fx < 0) { const s = Math.max(1, Math.min(me.max, Math.round(bench > 0 ? Math.min(p.now * 0.35, 1 + (me.left - me.open) * 0.25) : 1))); return { stop: s, bench: true, why: 'Only a bench spot for him' }; }
    const pass = planner(r.free, st, B, p)[B], s2 = { need: { ...st.need }, flex: st.flex.slice() }; if (fits) { s2.need[fits]--; if (!s2.need[fits]) delete s2.need[fits]; } else s2.flex.splice(fx, 1);
    const w = planner(r.free, s2, B, p); let stop = 0; for (let x = Math.min(B, me.max); x >= 1; x--) if (p.now + w[B - x] >= pass - 1e-3) { stop = x; break; }
    // Never chase far past both numbers unless you are nearly done and money has no other use.
    const cap = left <= 3 ? me.max : Math.round(Math.max(p.now, p.exp) * 1.6 + 1); return { stop: Math.max(1, Math.min(stop, cap, me.max)), full: stop, fills: fits || 'flex' };
  }
  // Reads pasted prices: any line with a known player and a dollar amount (or a last number).
  function readPrices(text, players) {
    const out = []; for (const line of String(text).split(/\n/)) { const r = E.readRanks(line, players).order[0]; if (!r) continue; const d = line.match(/\$\s*(\d+(?:\.\d+)?)/) || line.replace(/\([^)]*\)/g, ' ').match(/(\d+(?:\.\d+)?)\s*$/); if (d) out.push({ k: E.nameKey(r.name), g: r.type === 'P' ? 'P' : r.type === 'B' ? 'B' : E.mainPos(r), name: r.name, price: +d[1] }); }
    return out;
  }
  const api = { values, room, limit, readPrices, spots, starts, needs, planner, MARKET, PAY };
  if (typeof module !== 'undefined') module.exports = api; else root.Auction = api;
})(typeof window === "undefined" ? globalThis : window);
