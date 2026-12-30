// The maths: projections, best lineup, waiver gains and trades.
(function (root) {
  const RESERVE = /^(BN|IR\+?|IL\+?|IL10|IL15|IL60|DL|NA)$/;
  const OUT = /^(O|IR|IR-R|PUP|PUP-R|NFI|NFI-R|SUSP|COVID-19|IL|IL7|IL10|IL15|IL60|DL|NA|DNR)/;
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const mainPos = p => String(p.pos).split(',')[0];
  const starters = lg => lg.slots.filter(s => !RESERVE.test(s.pos)).flatMap(s => Array(s.count).fill(s.pos));
  const inReserve = p => /^(IR|IL|DL|NA)/.test(p.slot || '');

  // Points leagues. base = a normal healthy week. proj = this week.
  // Tuned on real NFL games 2022-2025 and checked on 2026: a hot month says little, so the last four games get
  // only 20% of the weight, and thin records are pulled toward last season (or the average at the position).
  const AVG = { QB: 13.7, RB: 6.9, WR: 6, TE: 4.3, K: 8.5, DEF: 6.3 }, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  function projectPoints(players, lg) {
    for (const p of players) {
      const played = (p.recent || []).filter(x => x), typical = AVG[mainPos(p)] ?? 6;
      const games = Math.max(1, p.games || lg.week - 1 - (p.bye && p.bye < lg.week ? 1 : 0)), n = p.seasonPts ? games : 0;
      const season = num(p.seasonPts) / games, recent = played.length ? mean(played) : season;
      if (mainPos(p) === 'DEF') p.base = (n * season + 12 * typical) / (n + 12);
      else p.base = (n * (0.2 * recent + 0.8 * season) + 5 * (p.prev ?? typical)) / (n + 5);
      const two = played.slice(0, 2);
      p.trend = two.length === 2 && season > 0 ? mean(two) - season : 0; p.seasonAvg = season;
      // Matchup: who a defense plays matters a lot. For everyone else, only how much their team should score.
      let wk = p.base;
      if (mainPos(p) === 'DEF') { if (p.oppAllowed) wk += 0.2 * p.oppAllowed[1] * (p.oppAllowed[0] - typical) / (p.oppAllowed[1] + 6); if (p.oppImp != null) wk -= 0.35 * (p.oppImp - 22.5); }
      else if (p.imp != null) wk *= 1 + 0.25 * (p.imp - 22.5) / 22.5;
      p.proj = OUT.test(p.status) || (p.bye && p.bye === lg.week) ? 0 : Math.max(0, wk) * (p.status === 'Q' ? 0.85 : p.status === 'D' ? 0.3 : 1);
    }
  }

  // Category leagues. Each category becomes "how far above the average player", then they add up.
  const vol = (p, st) => p.type === 'P' ? num(st['50']) : num(String(st['60'] || '0/0').split('/')[1]);
  const RATE = /^(AVG|OBP|SLG|OPS|ERA|WHIP|K\/9|BB\/9|K\/BB|QS%|SV%)$/;
  function projectCats(players, lg) {
    score(players, lg, 'stats', 'z'); score(players, lg, 'recentStats', 'zr');
    const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
    for (const p of players) {
      // Tested on 2026 MLB games: 30% on the last 30 days predicts the next month best.
      const s = sum(p.z), r = Object.keys(p.zr).length ? sum(p.zr) : null;
      p.trend = r == null ? 0 : r - s; p.base = r == null ? s : 0.7 * s + 0.3 * r;
      p.proj = OUT.test(p.status) ? null : p.base;
    }
  }
  function score(players, lg, from, to) {
    for (const p of players) { p[to] = {}; p[from] = p[from] || {}; }
    for (const c of lg.cats) {
      const group = players.filter(p => p.type === c.type && vol(p, p[from]) > 0);
      if (!group.length) continue;
      let raw;
      if (RATE.test(c.name)) {
        const tv = group.reduce((a, p) => a + vol(p, p[from]), 0);
        const mean = group.reduce((a, p) => a + num(p[from][c.id]) * vol(p, p[from]), 0) / tv;
        raw = group.map(p => (num(p[from][c.id]) - mean) * vol(p, p[from]));
      } else raw = group.map(p => num(p[from][c.id]));
      const m = raw.reduce((a, b) => a + b, 0) / raw.length;
      const sd = Math.sqrt(raw.reduce((a, b) => a + (b - m) ** 2, 0) / raw.length) || 1;
      group.forEach((p, i) => { p[to][c.id] = (c.hi ? 1 : -1) * (raw[i] - m) / sd; });
    }
  }
  const project = (players, lg) => (lg.scoring === 'points' ? projectPoints : projectCats)(players, lg);

  // Hungarian algorithm: the truly best way to fill every slot, flex spots included.
  function assign(cost) {
    const n = cost.length, m = cost[0].length, u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), p = Array(m + 1).fill(0), way = Array(m + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = Array(m + 1).fill(Infinity), used = Array(m + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0;
        for (let j = 1; j <= m; j++) if (!used[j]) {
          const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (c < minv[j]) { minv[j] = c; way[j] = j0; }
          if (minv[j] < d) { d = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const ans = Array(n).fill(-1);
    for (let j = 1; j <= m; j++) if (p[j]) ans[p[j] - 1] = j - 1;
    return ans;
  }
  // FILL makes a filled slot always beat an empty one, even with a below-average player.
  const FILL = 1000;
  function best(players, lg, field) {
    const slots = starters(lg), pool = players.filter(p => !inReserve(p));
    // Players whose game is under way keep their spot: Yahoo won't let them move.
    const locked = field === 'proj' ? pool.filter(p => p.locked) : [];
    const fixed = [], open = slots.slice();
    for (const p of locked) { const i = open.indexOf(p.slot); if (i >= 0) { open.splice(i, 1); fixed.push({ slot: p.slot, p }); } }
    const free = pool.filter(p => !locked.includes(p));
    const val = p => p[field] == null ? null : p[field];
    let picks = [];
    if (open.length) {
      const cost = open.map(s => [...free.map(p => p.elig.includes(s) ? (val(p) == null ? 0 : -(FILL + val(p))) : 0), ...open.map(() => 0)]);
      picks = assign(cost).map((j, i) => {
        const p = free[j];
        return { slot: open[i], p: p && p.elig.includes(open[i]) && val(p) != null ? p : null };
      });
    }
    const order = [...new Set(slots)];
    const lineup = [...fixed, ...picks].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
    return { lineup, total: lineup.reduce((a, x) => a + (x.p ? (x.p.locked && field === 'proj' ? x.p.weekPts : val(x.p)) : 0), 0), empty: lineup.filter(x => !x.p).length };
  }
  function current(players, lg) {
    const s = players.filter(p => p.slot && !RESERVE.test(p.slot));
    return { players: s, total: s.reduce((a, p) => a + (p.locked ? p.weekPts : p.proj ?? (lg.scoring === 'cats' ? -6 : 0)), 0) };
  }
  // Who to put in and who to take out, compared with the lineup set now.
  function moves(players, lg) {
    const now = new Set(current(players, lg).players), b = best(players, lg, 'proj'), then = new Set(b.lineup.map(x => x.p).filter(Boolean));
    return { sit: [...now].filter(p => !then.has(p)), start: [...then].filter(p => !now.has(p)), best: b };
  }
  // Empty slots count against a roster.
  const strength = (players, lg, field) => { const b = best(players, lg, field); return b.total - b.empty * (lg.scoring === 'points' ? 0 : 6); };

  function waivers(roster, agents, lg, field) {
    const before = strength(roster, lg, field), inLine = new Set(best(roster, lg, field).lineup.map(x => x.p));
    const droppable = roster.filter(p => !inReserve(p) && !p.locked);
    return agents.map(a => {
      const with_ = [...roster, a], gain = strength(with_, lg, field) - before;
      const line = new Set(best(with_, lg, field).lineup.map(x => x.p));
      const spare = droppable.filter(p => !line.has(p)).sort((x, y) => x.base - y.base)[0];
      return { p: a, gain, drop: spare || null, bench: !line.has(a), wasStarter: inLine.has(spare) };
    }).sort((x, y) => y.gain - x.gain || (y.p[field] ?? -99) - (x.p[field] ?? -99));
  }

  function trade(mine, theirs, give, get, lg) {
    const swap = (r, out, inc) => [...r.filter(p => !out.includes(p)), ...inc.map(p => ({ ...p, slot: 'BN', locked: false }))];
    const f = r => strength(r, lg, 'base');
    const res = { me: f(swap(mine, give, get)) - f(mine), them: f(swap(theirs, get, give)) - f(theirs) };
    if (lg.scoring === 'cats') {
      const sum = r => { const o = {}; for (const x of best(r, lg, 'base').lineup) if (x.p) for (const k in x.p.z) o[k] = (o[k] || 0) + x.p.z[k]; return o; };
      const a = sum(mine), b = sum(swap(mine, give, get));
      res.cats = lg.cats.map(c => ({ ...c, d: (b[c.id] || 0) - (a[c.id] || 0) }));
    }
    return res;
  }
  // One-for-one swaps that make both lineups better.
  function findTrades(mine, theirs, lg) {
    const min = lg.scoring === 'points' ? 0.3 : 0.15, out = [];
    for (const g of mine) for (const t of theirs) {
      if (inReserve(g) || inReserve(t) || g.pos === t.pos) continue;
      const r = trade(mine, theirs, [g], [t], lg);
      if (r.me > min && r.them > min) out.push({ g, t, ...r });
    }
    return out.sort((a, b) => Math.min(b.me, b.them) - Math.min(a.me, a.them)).slice(0, 4);
  }

  // The best fair swaps with anyone in the league, one per player of yours.
  function leagueTrades(me, teams, lg) {
    const seen = new Set(), out = [];
    for (const x of teams.filter(t => t !== me && t.roster).flatMap(t => findTrades(me.roster, t.roster, lg).map(r => ({ ...r, team: t }))).sort((a, b) => Math.min(b.me, b.them) - Math.min(a.me, a.them)))
      if (!seen.has(x.t.key) && out.filter(o => o.g === x.g || o.team === x.team).length < 2) { seen.add(x.t.key); out.push(x); }
    return out.slice(0, 5);
  }
  // Two-for-one offers, both directions, that improve both lineups. Only each side's most useful players are tried.
  function packages(mine, theirs, lg) {
    const min = lg.scoring === 'points' ? 0.5 : 0.3, out = [], use = r => r.filter(p => !inReserve(p) && p.pos !== 'K' && p.pos !== 'DEF').sort((a, b) => b.base - a.base).slice(0, 9), A = use(mine), B = use(theirs);
    const two = l => l.flatMap((x, i) => l.slice(i + 1).map(y => [x, y]));
    const test = (give, get) => { const r = trade(mine, theirs, give, get, lg); if (r.me > min && r.them > min) out.push({ give, get, me: r.me, them: r.them }); };
    for (const g of two(A)) for (const t of B) test(g, [t]);
    for (const g of A) for (const t of two(B)) test([g], t);
    return out.sort((a, b) => Math.min(b.me, b.them) - Math.min(a.me, a.them)).filter((x, i, l) => l.findIndex(y => y.give[0] === x.give[0] && y.get[0] === x.get[0]) === i).slice(0, 3);
  }
  // Plays out the rest of the season many times. games: [{week, a, b}] by team key.
  function playoffOdds(teams, games, lg, runs = 3000) {
    if (!lg.playoffTeams || teams.some(t => !t.roster)) return null;
    const pt = lg.scoring === 'points', idx = Object.fromEntries(teams.map((t, i) => [t.key, i])), str = teams.map(t => strength(t.roster, lg, 'base'));
    const sd = teams.map(t => Math.sqrt(best(t.roster, lg, 'base').lineup.reduce((a, x) => a + (2.5 + 0.42 * Math.max(0, x.p ? x.p.base : 0)) ** 2, 0)));
    // Category leagues: a team one step above average wins about 55% of its categories.
    const am = mean(str), spread = 5 * Math.sqrt(mean(str.map(x => (x - am) ** 2))) || 1;
    let seed = 20261; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, N = () => Math.sqrt(-2 * Math.log(R())) * Math.cos(6.283185 * R());
    const made = teams.map(() => 0), wins = teams.map(() => 0), left = games.filter(g => g.a in idx && g.b in idx);
    for (let r = 0; r < runs; r++) {
      const w = teams.map(t => t.w + t.t / 2), pf = teams.map(t => t.pf);
      for (const g of left) {
        const a = idx[g.a], b = idx[g.b];
        if (pt) { const x = str[a] + sd[a] * N(), y = str[b] + sd[b] * N(); w[x > y ? a : b]++; pf[a] += x; pf[b] += y; }
        else { const c = lg.cats.length, p = 1 / (1 + Math.exp(-(str[a] - str[b]) / spread)); let k = 0; for (let i = 0; i < c; i++) k += R() < p; w[a] += k; w[b] += c - k; }
      }
      teams.map((_, i) => i).sort((x, y) => w[y] - w[x] || pf[y] - pf[x]).slice(0, lg.playoffTeams).forEach(i => made[i]++);
      w.forEach((x, i) => { wins[i] += x; });
    }
    return Object.fromEntries(teams.map((t, i) => [t.key, { p: made[i] / runs, wins: wins[i] / runs }]));
  }
  // Who is on the way up or down. "Good" means better than the middle of all rostered players.
  function movers(me, teams, agents, lg) {
    const min = lg.scoring === 'points' ? 2 : 1, ok = p => !OUT.test(p.status) && !inReserve(p), up = (a, b) => b.trend - a.trend;
    const others = teams.filter(t => t !== me).flatMap(t => (t.roster || []).map(p => ({ p, team: t })));
    const lvl = (p) => lg.scoring === 'points' ? p.seasonAvg : p.base;
    const s = others.filter(x => x.p.pos !== 'K' && x.p.pos !== 'DEF').map(x => lvl(x.p)).sort((a, b) => a - b), mid = s[Math.floor(s.length * 0.6)] ?? 0;
    return {
      rising: agents.filter(p => ok(p) && p.trend > min / 2).sort((a, b) => (b.base + 0.15 * b.trend) - (a.base + 0.15 * a.trend)).filter((p, i, l) => l.slice(0, i).filter(q => mainPos(q) === mainPos(p)).length < 2).slice(0, 5),
      buyLow: others.filter(x => ok(x.p) && x.p.trend < -min && lvl(x.p) >= mid).sort((a, b) => a.p.trend - b.p.trend).slice(0, 4),
      sellHigh: me.roster.filter(p => ok(p) && p.trend > min).sort(up).slice(0, 4)
    };
  }
  // Strong and thin spots: each position's starters against the league average.
  function needs(teams, lg) {
    const spots = [...new Set(starters(lg))].filter(s => !/\/|Util|^P$|^K$|^DEF$/.test(s));
    const val = (t, s) => { const n = lg.slots.find(x => x.pos === s).count, ps = t.roster.filter(p => p.elig.includes(s) && !inReserve(p)).map(p => p.base).sort((a, b) => b - a).slice(0, n); return ps.reduce((a, b) => a + b, 0) / n; };
    const has = teams.filter(t => t.roster), out = new Map(has.map(t => [t, []]));
    for (const s of spots) {
      const vs = has.map(t => val(t, s)), m = vs.reduce((a, b) => a + b, 0) / vs.length, sd = Math.sqrt(vs.reduce((a, b) => a + (b - m) ** 2, 0) / vs.length) || 1;
      has.forEach((t, i) => out.get(t).push({ s, z: (vs[i] - m) / sd }));
    }
    for (const l of out.values()) l.sort((a, b) => b.z - a.z);
    return out;
  }

  // ---- Draft. dv blends last season with where Yahoo managers draft the player; rookies lean on the draft position alone.
  function draftValues(players, lg) {
    const by = {}; for (const p of players) (by[mainPos(p)] ??= []).push(p);
    const need = {}; for (const s of starters(lg)) need[s] = (need[s] || 0) + 1;
    for (const [pos, ps] of Object.entries(by)) {
      const known = ps.filter(p => p.last != null).map(p => p.last).sort((a, b) => b - a), order = [...ps].sort((a, b) => (a.adp || 999) - (b.adp || 999));
      order.forEach((p, i) => { const market = known[Math.min(i, known.length - 1)] ?? 0; p.dv = p.last == null ? market : p.adp ? 0.5 * p.last + 0.5 * market : p.last; });
    }
    // Fill every lineup in the league with the best players, tightest spots first. What is left over at a position is
    // what you could get for free there, so a player is worth how far he beats it at his scarcest position.
    const size = s => players.filter(p => p.elig.includes(s)).length, slots = Object.keys(need).sort((a, b) => size(a) - size(b)), open = Object.fromEntries(slots.map(s => [s, need[s] * lg.numTeams]));
    const rest = [...players].sort((a, b) => b.dv - a.dv).filter(p => { const s = slots.find(s => open[s] > 0 && p.elig.includes(s)); if (s) open[s]--; return !s; });
    const low = Math.min(...players.map(p => p.dv)), rep = {};
    for (const s of new Set(players.flatMap(p => p.elig))) rep[s] = (rest.find(p => p.elig.includes(s)) || { dv: low }).dv;
    for (const p of players) p.vor = p.dv - Math.min(...p.elig.filter(s => need[s]).map(s => rep[s]), p.elig.some(s => need[s]) ? Infinity : p.dv + 5);
    return players.sort((a, b) => b.vor - a.vor);
  }
  // How well each category carries over from one season to the next (MLB 2021-2025). Saves and steals repeat; ERA mostly doesn't.
  const KEEP = { SV: 0.76, NSV: 0.76, SB: 0.73, K: 0.66, HR: 0.65, R: 0.59, OBP: 0.55, RBI: 0.55, OPS: 0.55, SLG: 0.55, AVG: 0.46, W: 0.44, QS: 0.44, WHIP: 0.37, ERA: 0.26 };
  const carry = (p, lg) => lg.cats.reduce((a, c) => a + (p.z[c.id] || 0) * (KEEP[c.name] ?? 0.55), 0) / 0.57;
  // Snake order: which overall picks belong to draft spot `spot`.
  const myPicks = (spot, teams, rounds) => Array.from({ length: rounds }, (_, r) => r * teams + (r % 2 ? teams - spot + 1 : spot));
  function draftNext(pool, taken, mine, lg, spot) {
    const pick = taken.size + 1, rounds = lg.slots.filter(s => !/^(IR|IL|DL|NA)/.test(s.pos)).reduce((a, s) => a + s.count, 0);
    const list = myPicks(spot, lg.numTeams, rounds), now = list.find(n => n >= pick) ?? null, after = list.find(n => n > now) ?? null;
    const team = mine.map(p => ({ ...p, slot: '', locked: false })), full = r => best(r, lg, 'dv'), f0 = full(team), left = rounds - mine.length, early = left > f0.empty + 1;
    // Spots still open where the players are about to run out.
    const avail = pool.filter(p => !taken.has(p.key)), scarce = f0.lineup.filter(x => !x.p && avail.filter(p => p.elig.includes(x.slot)).length <= lg.numTeams * 0.4).map(x => x.slot);
    const free = avail.map(p => {
      const f = full([...team, { ...p, slot: '', locked: false }]), fills = f.empty < f0.empty;
      const late = early && (p.pos === 'K' || p.pos === 'DEF');
      const base = p.vor > 0 ? p.vor * (fills ? 1 : 0.45) : p.vor * (fills ? 1 : 1.6);
      // Backups: one spare behind a single starting spot, no second kicker or defense, and depth where you start several.
      const have = mine.filter(m => mainPos(m) === mainPos(p)).length, spots = (lg.slots.find(s => s.pos === mainPos(p)) || { count: 0 }).count;
      const extra = fills ? 0 : p.pos === 'K' || p.pos === 'DEF' ? 200 : have > (spots > 1 ? spots + 2 : spots) ? 20 : 0;
      // Close to the end, open starting spots come before everything else.
      return { p, fills, gone: p.adp ? p.adp < ((now === pick ? after : now) || 0) : false, rank: base - extra - (late ? 100 : 0) + ((left <= f0.empty && fills) || (fills && scarce.some(s => p.elig.includes(s))) ? 100 : 0) };
    }).sort((a, b) => b.rank - a.rank);
    return { pick, now, after, rounds, free, lineup: f0.lineup, onClock: now === pick, done: left <= 0 };
  }

  // Chance to win: normal curve around the projected final score.
  function winChance(me, opp) {
    const side = ps => ps.reduce((a, p) => p.locked ? { m: a.m + p.weekPts, v: a.v } : { m: a.m + (p.proj || 0), v: a.v + (2.5 + 0.42 * (p.proj || 0)) ** 2 }, { m: 0, v: 0 });
    const a = side(me), b = side(opp), z = (a.m - b.m) / Math.sqrt(a.v + b.v || 0.01);
    const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
    const tail = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return { p: z > 0 ? 1 - tail : tail, me: a.m, opp: b.m };
  }
  const api = { packages, playoffOdds, carry, leagueTrades, movers, needs, draftValues, draftNext, myPicks, mainPos, RESERVE, OUT, num, starters, inReserve, project, best, current, moves, waivers, trade, findTrades, winChance, strength };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
