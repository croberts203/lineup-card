// The daily run: plays every player's next week thousands of times and compares everyone with everyone.
(function (root) {
  const E = root.Engine, S = root.Score, OUTS = [0, .02, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, .95, .98, 1];
  // What players at each forecast really scored, 2022 to 2025: [forecast, then the 2nd to 98th percentile]. Checked on 2026.
  const REAL = {"K":[[8.4,0.0,1.0,3.0,4.0,5.0,7.0,8.0,9.0,10.0,12.0,14.0,16.8,19.0]],"QB":[[9.2,-1.8,-0.4,-0.2,0.2,1.6,4.9,7.0,9.3,12.3,15.2,19.3,22.7,26.5],[12.1,-1.3,0.2,2.7,5.7,8.4,10.2,12.0,14.8,16.8,19.0,22.6,25.2,27.0],[13.9,0.4,2.3,5.4,8.4,10.4,12.3,13.8,16.1,17.7,20.3,23.8,26.3,30.0],[15.7,0.2,2.4,5.0,9.4,12.1,14.2,16.1,17.7,19.8,22.9,26.3,28.8,33.3],[17.7,2.5,4.5,7.9,10.4,13.0,14.9,17.1,19.2,21.7,24.2,27.9,30.1,34.0],[21.5,3.3,5.5,8.9,13.1,16.0,17.8,19.8,22.6,24.0,26.7,30.9,34.5,37.4]],"RB":[[2.9,0.0,0.0,0.0,0.0,0.1,0.5,1.0,1.6,2.5,3.7,8.1,10.9,14.7],[4.0,0.0,0.0,0.0,0.0,0.5,1.1,1.8,2.4,3.4,5.3,9.3,13.0,17.7],[4.8,0.0,0.0,0.0,0.2,0.6,1.3,2.2,3.1,4.1,6.2,10.0,13.5,17.7],[5.7,-0.1,0.0,0.2,0.7,1.5,2.3,3.3,4.5,6.3,8.8,11.9,14.9,18.0],[6.8,0.0,0.3,0.8,1.6,2.6,3.9,5.3,6.6,8.5,10.9,15.7,19.6,22.6],[8.1,0.3,1.1,1.8,3.3,4.9,5.9,7.6,9.2,11.4,14.3,19.2,23.7,28.3],[9.9,0.6,1.7,2.7,4.6,6.3,8.0,9.5,11.5,13.8,17.2,21.1,24.4,28.7],[12.3,1.5,2.3,4.0,6.1,7.5,9.2,10.9,13.6,15.6,18.4,22.6,26.0,33.9],[16.4,3.0,4.3,5.5,7.7,10.1,12.5,14.5,16.9,19.2,22.5,27.6,31.3,36.1]],"TE":[[2.5,0.0,0.0,0.0,0.0,0.0,0.9,1.3,2.0,2.8,3.9,7.2,9.4,11.1],[3.1,0.0,0.0,0.0,0.0,0.8,1.1,1.6,2.2,3.0,4.4,7.3,9.0,11.4],[3.8,0.0,0.0,0.0,0.5,1.1,1.7,2.4,3.2,4.4,6.4,8.8,11.9,14.5],[4.8,0.0,0.0,0.1,1.3,2.1,2.9,3.8,4.9,6.7,8.8,12.3,14.8,18.9],[6.3,0.0,0.3,1.2,2.2,3.3,4.5,5.7,7.2,9.1,11.4,14.3,18.4,22.1],[9.4,0.3,1.4,2.6,3.7,5.3,6.7,8.1,9.9,12.1,14.4,18.7,21.7,25.5]],"WR":[[2.7,0.0,0.0,0.0,0.0,0.0,0.0,0.9,1.5,2.3,3.5,6.9,10.1,13.8],[3.6,0.0,0.0,0.0,0.0,0.0,0.9,1.4,2.2,3.2,4.7,8.0,11.1,15.4],[4.3,0.0,0.0,0.0,0.0,0.7,1.3,1.8,2.6,3.9,5.5,8.8,12.9,16.1],[5.0,0.0,0.0,0.0,0.7,1.4,2.0,2.9,3.8,5.3,7.2,10.9,13.8,17.1],[5.9,0.0,0.0,0.0,1.1,2.2,2.9,4.1,5.4,7.1,9.2,12.8,16.1,19.7],[7.1,0.0,0.0,1.0,2.1,3.2,4.5,6.0,7.4,9.3,12.0,15.8,18.6,22.5],[8.6,0.0,0.7,1.7,3.3,4.7,6.3,7.8,9.5,11.8,14.5,18.4,21.6,25.0],[10.4,0.0,1.4,2.8,4.6,6.1,7.8,9.5,11.6,13.6,16.1,19.6,23.4,27.8],[14.1,0.9,1.8,3.8,5.8,7.9,10.2,11.9,14.1,16.1,19.6,24.3,29.3,34.0]]};
  function dice(seed) { let s = seed % 2147483646 + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
  const day = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  // The spread of scores for one forecast, read between the two nearest rows of the table.
  function spread(pos, m) {
    const T = REAL[pos];
    if (!T || T.length === 1) { const mid = T ? T[0][0] : 6.5, r = T ? T[0].slice(1) : [-4, -2, -1, 1, 3, 4, 6, 7, 9, 11, 14, 17, 21]; const q = r.map(x => x + m - mid); return [q[0], ...q, q[12] + 4]; }
    let i = T.findIndex(r => r[0] >= m); const hi = i < 0 ? T[T.length - 1] : T[i], lo = i > 0 ? T[i - 1] : hi, w = hi === lo ? 0 : (m - lo[0]) / (hi[0] - lo[0]);
    const q = lo.slice(1).map((x, j) => x + w * (hi[j + 1] - x)), k = i <= 0 ? m / hi[0] : 1, v = q.map(x => x * k); return [v[0], ...v, v[12] * 1.15];
  }
  const at = (q, u) => { let j = 1; while (OUTS[j] < u) j++; return q[j - 1] + (q[j] - q[j - 1]) * (u - OUTS[j - 1]) / (OUTS[j] - OUTS[j - 1]); };
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const TOP = { QB: 12, RB: 24, WR: 24, TE: 12, K: 12, DEF: 12, C: 12, '1B': 12, '2B': 12, '3B': 12, SS: 12, OF: 36, SP: 40, RP: 20, Util: 12 };
  const lineup = (t, lg) => E.best(t.roster, lg, lg.scoring === 'points' ? 'proj' : 'base').lineup.map(x => x.p).filter(Boolean);
  // How often each player finishes among the starters at his position, by ranking everyone in every simulated week.
  function finishes(ps, N) {
    const by = {}; for (const r of ps) (by[E.mainPos(r.p)] ??= []).push(r);
    for (const [k, l] of Object.entries(by)) {
      const n = TOP[k] || 12, hit = new Uint32Array(l.length), buf = new Float32Array(l.length);
      for (let i = 0; i < N; i++) { for (let j = 0; j < l.length; j++) buf[j] = l[j].d[i]; const cut = l.length > n ? Float32Array.from(buf).sort()[l.length - n] : -Infinity; for (let j = 0; j < l.length; j++) if (buf[j] >= cut && buf[j] > 0) hit[j]++; }
      l.forEach((r, j) => { r.top = l.length >= n * 1.5 ? hit[j] / N : null; r.topN = n; });
    }
  }
  // Everyone against everyone at the same position.
  function peers(rows, lg, when, cap) {
    const by = {}; let n = 0; for (const r of rows) (by[E.mainPos(r.p)] ??= []).push(r);
    for (const l of Object.values(by)) { const c = [...l].sort((a, b) => b.rank - a.rank).slice(0, cap); for (const r of l) { let s = 0, k = 0; for (const o of c) if (o !== r) { s += S.beats(r.p, o.p, lg, when).p; k++; n++; } r.peers = k ? s / k : 0.5; } }
    return n;
  }
  function football(d, N) {
    const lg = d.league, U = dice(day() + lg.week * 97), pool = d.everyone || [...new Map([...d.teams.flatMap(t => t.roster || []), ...d.agents].map(p => [p.key, p])).values()], count = {};
    const rows = pool.map(p => {
      const off = p.bye && p.bye === lg.week, odds = off ? 0 : E.playOdds(p), q = spread(E.mainPos(p), p.fit ?? p.proj ?? 0), x = new Float32Array(N);
      for (let i = 0; i < N; i++) { const play = U() < odds, u = U(); x[i] = p.locked ? E.num(p.weekPts) : play ? at(q, u) : 0; }
      const s = Float32Array.from(x).sort(), g = f => s[Math.floor(f * (N - 1))]; let big = 0; for (const v of x) if (v >= 15) big++;
      return { p, d: x, rank: p.proj || 0, lo: g(.2), mid: g(.5), hi: g(.8), big: big / N };
    });
    count['Player weeks played out'] = rows.length * N; finishes(rows, N); count['Position finishes ranked'] = rows.length * N;
    count['Head-to-head player comparisons'] = peers(rows, lg, 'week', 48);
    const by = new Map(rows.map(r => [r.p.key, r])), teams = d.teams.filter(t => t.roster && t.roster.length), tot = teams.map(t => { const x = new Float32Array(N); for (const p of lineup(t, lg)) { const r = by.get(p.key); if (r) for (let i = 0; i < N; i++) x[i] += r.d[i]; } return x; });
    const board = teams.map((t, i) => { const vs = teams.map((o, j) => { if (i === j) return null; let w = 0; for (let k = 0; k < N; k++) w += tot[i][k] > tot[j][k] ? 1 : tot[i][k] === tot[j][k] ? .5 : 0; return w / N; }), s = Float32Array.from(tot[i]).sort(); return { t, vs, all: teams.length > 1 ? mean(vs.filter(x => x != null)) : null, lo: s[Math.floor(.1 * N)], mid: s[N >> 1], hi: s[Math.floor(.9 * N)] }; });
    count['Team matchups played out'] = teams.length * (teams.length - 1) / 2 * N;
    const me = teams.findIndex(t => t.mine), m = d.matchups.find(m => m.sides.some(s => me >= 0 && s.key === teams[me].key)), other = m ? teams.findIndex(t => t.key === m.sides.find(s => s.key !== teams[me].key).key) : -1; let game = null;
    if (me >= 0 && other >= 0) {
      const win = Array.from({ length: N }, (_, k) => tot[me][k] > tot[other][k]), swing = (t, sign) => lineup(t, lg).filter(p => !p.locked && E.playOdds(p) > 0 && !(p.bye && p.bye === lg.week)).map(p => { const r = by.get(p.key); let a = 0, an = 0, b = 0, bn = 0; for (let k = 0; k < N; k++) if (r.d[k] > r.mid) { a += win[k]; an++; } else { b += win[k]; bn++; } return { p, up: an ? a / an : 0, dn: bn ? b / bn : 0, sign }; }).sort((x, y) => Math.abs(y.up - y.dn) - Math.abs(x.up - x.dn));
      game = { p: win.filter(Boolean).length / N, opp: teams[other], mine: swing(teams[me], 1).slice(0, 4), theirs: swing(teams[other], -1).slice(0, 3) };
    }
    return { rows, board, game, count };
  }
  // ---- baseball: one week. Playing time leans on the last 30 days. Checked on 16 weeks of 2026.
  const pois = (L, U) => { if (L > 30) return Math.max(0, Math.round(L + Math.sqrt(L) * Math.sqrt(-2 * Math.log(U() || 1e-9)) * Math.cos(6.283185 * U()))); const e = Math.exp(-L); let k = 0, p = U(); while (p > e) { k++; p *= U(); } return k; };
  const ab = st => (String((st || {})['60'] || '0/0').split('/').map(Number)), ip = st => { const n = E.num((st || {})['50']); return n; };
  function rates(pool) {
    const bat = pool.filter(p => p.type === 'B' && ab(p.stats)[1] > 0), arm = pool.filter(p => p.type === 'P' && ip(p.stats) > 0), sum = (l, f) => l.reduce((a, p) => a + f(p), 0), N = ['7', '12', '13', '16'], M = ['28', '32', '89', '83', '42'];
    const A = sum(bat, p => ab(p.stats)[1]) || 1, I = sum(arm, p => ip(p.stats)) || 1, mb = Object.fromEntries(N.map(k => [k, sum(bat, p => E.num(p.stats[k])) / A])), ma = Object.fromEntries(M.map(k => [k, sum(arm, p => E.num(p.stats[k])) / I])), mh = sum(bat, p => ab(p.stats)[0]) / A, me = sum(arm, p => E.num(p.stats['26']) * ip(p.stats)) / I, mw = sum(arm, p => E.num(p.stats['27']) * ip(p.stats)) / I;
    // Weeks so far, from the busiest hitter, for leagues that send no 30-day numbers.
    const weeks = Math.max(1, Math.max(...bat.map(p => ab(p.stats)[1]), 25) / 25), out = new Map();
    for (const p of bat) { const [h, n] = ab(p.stats), r = ab(p.recentStats)[1], w = r ? .7 * r / 4.286 + .3 * 16.5 : n / weeks, o = { ab: w, h: (h + 60 * mh) / (n + 60) * w, obp: E.num(p.stats['4']), ops: E.num(p.stats['55']) }; for (const k of N) o[k] = (E.num(p.stats[k]) + 60 * mb[k]) / (n + 60) * w; out.set(p.key, o); }
    for (const p of arm) { const n = ip(p.stats), r = ip(p.recentStats), w = r ? r / 4.286 : n / weeks, o = { ip: w, er: (E.num(p.stats['26']) * n + 20 * me) / (n + 20) * w / 9, hb: (E.num(p.stats['27']) * n + 20 * mw) / (n + 20) * w }; for (const k of M) o[k] = E.num(p.stats[k]) / n * w; o['42'] = (E.num(p.stats['42']) + 20 * ma['42']) / (n + 20) * w; out.set(p.key, o); }
    return out;
  }
  function baseball(d, N) {
    const lg = d.league, U = dice(day() + 7), pool = d.everyone || [...new Map([...d.teams.flatMap(t => t.roster || []), ...d.agents].map(p => [p.key, p])).values()], R = rates(pool), count = {}, hurt = p => E.isOut(p);
    const rows = pool.filter(p => R.has(p.key)).map(p => {
      const o = R.get(p.key), x = new Float32Array(N), off = hurt(p), z = off ? 0 : 1;
      for (let i = 0; i < N && z; i++) x[i] = p.type === 'B' ? .55 * pois(o['7'], U) + 1.6 * pois(o['12'], U) + .55 * pois(o['13'], U) + 1.7 * pois(o['16'], U) + .55 * (pois(o.h, U) - .245 * o.ab) + 9 : .28 * pois(o['42'], U) + 1.1 * pois(o['28'], U) + 1.6 * pois(o['32'], U) - .55 * (pois(o.er, U) - o.ip * .456) - .35 * (pois(o.hb, U) - o.ip * 1.28) + 9;
      const c = L => z * (1 - Math.exp(-(L || 0))); return { p, d: x, o, rank: p.base ?? -99, hr: c(o['12']), sb: c(o['16']), win: c(o['28']), sv: c(o['32']), k: z * (o['42'] || 0) };
    });
    count['Player weeks played out'] = rows.length * N; finishes(rows, N); count['Position finishes ranked'] = rows.length * N; count['Head-to-head player comparisons'] = peers(rows, lg, 'season', 48);
    const teams = d.teams.filter(t => t.roster && t.roster.length), cats = lg.cats.filter(c => /^(R|HR|RBI|SB|AVG|OBP|OPS|W|SV|SV\+H|QS|K|ERA|WHIP)$/.test(c.name)), T = 1000;
    const G = () => Math.sqrt(-2 * Math.log(U() || 1e-9)) * Math.cos(6.283185 * U());
    const sim = teams.map(t => { const L = lineup(t, lg).map(p => [p, R.get(p.key)]).filter(x => x[1] && !hurt(x[0])), b = L.filter(x => x[0].type === 'B'), a = L.filter(x => x[0].type === 'P'), s = (l, k) => l.reduce((q, x) => q + (x[1][k] || 0), 0), AB = s(b, 'ab'), IP = s(a, 'ip');
      return cats.map(c => { const x = new Float32Array(T), l = c.type === 'B' ? b : a, w = AB || 1, m = c.name === 'OBP' || c.name === 'OPS' ? b.reduce((q, y) => q + y[1].ab * y[1][c.name.toLowerCase()], 0) / w : 0, lam = c.name === 'AVG' ? s(b, 'h') : c.name === 'ERA' ? s(a, 'er') : c.name === 'WHIP' ? s(a, 'hb') : s(l, c.id);
        for (let i = 0; i < T; i++) x[i] = m ? m + G() * (c.name === 'OBP' ? .47 : 1.15) / Math.sqrt(w) : c.name === 'AVG' ? (AB ? (lam + G() * Math.sqrt(lam * .75)) / AB : 0) : c.name === 'ERA' ? (IP ? pois(lam, U) * 9 / IP : 99) : c.name === 'WHIP' ? (IP ? pois(lam, U) / IP : 9) : pois(lam, U); return x; }); });
    const versus = (i, j) => { const cw = cats.map(() => 0); let win = 0; for (let k = 0; k < T; k++) { let s = 0; cats.forEach((c, q) => { const a = sim[i][q][k], b = sim[j][q][k], r = a === b ? 0 : (a > b) === c.hi ? 1 : -1; s += r; cw[q] += r > 0 ? 1 : r === 0 ? .5 : 0; }); win += s > 0 ? 1 : s === 0 ? .5 : 0; } return { p: win / T, cats: cw.map(x => x / T) }; };
    const me = teams.findIndex(t => t.mine), board = teams.map((t, i) => { const vs = teams.map((o, j) => i === j ? null : versus(i, j)), r = vs.filter(Boolean); return { t, vs: vs.map(x => x && x.p), all: r.length ? mean(r.map(x => x.p)) : null, cats: r.length ? cats.map((c, q) => mean(r.map(x => x.cats[q]))) : null }; });
    count['Category results played out'] = teams.length * (teams.length - 1) / 2 * T * cats.length;
    const m = me < 0 ? null : d.matchups.find(m => m.sides.some(s => s.key === teams[me].key)), other = m ? teams.findIndex(t => t.key === m.sides.find(s => s.key !== teams[me].key).key) : -1;
    return { rows, board, cats, game: other >= 0 ? { opp: teams[other], ...versus(me, other) } : null, count };
  }
  // Next season's range for a counting stat: [this year's total, then a poor, middle and good following year], from 2025 to 2026.
  const NEXT = { R: [[32.6, 0, 33, 50], [47.7, 19, 33, 61], [58.4, 21, 48.5, 71], [72.3, 39.8, 61, 82.4], [95, 62, 75, 96]], HR: [[5.2, 2, 6, 11], [10.5, 2, 7, 15], [15, 4, 10.5, 19], [20.5, 7, 17, 24.2], [32.6, 16.8, 22, 30]], RBI: [[29.9, 11, 28, 50], [45.2, 14, 37, 56], [56.4, 16, 49, 77], [71, 31.4, 58, 76.2], [94.7, 55.8, 73, 87.2]], SB: [[.5, 0, 1, 3], [2.7, 0, 2, 6], [6, 0, 3, 7], [12.2, 3, 7, 12.2], [26.7, 9.8, 19, 27.6]], K: [[50.4, 0, 36, 64.2], [65.6, 0, 40, 79.6], [80.2, 0, 64, 97.8], [110.1, 47.2, 93, 137.6], [170.7, 73.6, 135, 182.8]], W: [[2, 0, 2, 5], [3.9, 0, 3, 6], [5.2, 0, 4, 7], [7.3, 0, 4, 7], [11.8, 5, 8, 12]], SV: [[0, 0, 0, 0], [1.4, 0, 0, 3.4], [14, 0, 2, 17.8]] };
  function nextYear(cat, v) { const T = NEXT[cat]; if (!T) return null; const i = T.findIndex(r => r[0] >= v); if (i < 0) { const r = T[T.length - 1], k = v / r[0]; return r.slice(1).map(x => x * k); } if (!i) return T[0].slice(1); const a = T[i - 1], b = T[i], w = (v - a[0]) / (b[0] - a[0]); return a.slice(1).map((x, j) => x + w * (b[j + 1] - x)); }
  // Every one-for-one trade in the league and every pickup are also tried; they are counted here because Today and Waivers use them.
  function run(d, N = 2000) {
    const t0 = Date.now(), r = d.league.scoring === 'points' ? football(d, N) : baseball(d, 500), me = d.teams.find(t => t.mine), own = t => (t.roster || []).filter(p => !E.inReserve(p)).length;
    r.count['Trades tried'] = d.teams.reduce((a, t) => a + (t === me ? 0 : own(me) * own(t)), 0); r.count['Pickups tested in your lineup'] = d.agents.length; r.total = Object.values(r.count).reduce((a, b) => a + b, 0); r.ms = Date.now() - t0; r.at = new Date(); return r;
  }
  const api = { run, spread, at, nextYear, rates, TOP };
  if (typeof module !== 'undefined') module.exports = api; else root.Daily = api;
})(typeof window === "undefined" ? globalThis : window);
