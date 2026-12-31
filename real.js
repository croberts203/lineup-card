// Real NFL players without a Yahoo connection: you say who owns whom, and everything else works the same.
(function (root) {
  const files = {};
  const load = (sport = 'nfl') => files[sport] ??= fetch(sport + '.json').then(r => { if (!r.ok) throw new Error('The player file did not load.'); return r.json(); }).then(async f => { lists[sport] = f.players; await history(); return f; }).catch(e => { delete files[sport]; throw e; });
  // Ten years of history, loaded once. The board uses its three-year forecasts.
  let H = null, HN = null; const history = () => H ? Promise.resolve(H) : fetch('history.json').then(r => r.ok ? r.json() : null).then(h => (H = h && h.players)).catch(() => null);
  // A player's record by id, or by name for Yahoo players.
  function past(p) { if (!H) return null; if (H[p.key]) return H[p.key]; if (!HN) { HN = new Map(); for (const [k, l] of Object.entries(lists)) for (const r of l) HN.set(norm(r.n) + '|' + (k === 'mlb' ? r.id[0] : r.p), r.id); } return H[HN.get(norm(p.name) + '|' + (p.type === 'B' || p.type === 'P' ? p.type : Engine.mainPos(p)))] || null; }
  const lists = {};
  const FLEX = { RB: ['RB', 'W/R/T'], WR: ['WR', 'W/R/T'], TE: ['TE', 'W/R/T'] };
  const SLOTS = [['QB', 1], ['WR', 2], ['RB', 2], ['TE', 1], ['W/R/T', 1], ['K', 1], ['DEF', 1], ['BN', 6], ['IR', 1]];
  const league = (f, o) => ({ key: 'real.nfl', name: o.name || 'My league', sport: 'nfl', season: f.season, week: f.week, endWeek: 17, scoring: 'points', playoffTeams: 0, playoffStart: 15, cats: [], numTeams: o.teams.length, real: true, experts: o.experts && o.experts.week === f.week && o.experts.season === f.season ? o.experts.ranks : null,
    slots: SLOTS.map(([pos, n]) => ({ pos, count: (o.slots && o.slots[pos]) ?? n })) });
  const against = (f, opp, q) => opp && f.pa && f.pa[at(opp)] ? f.pa[at(opp)][q] : undefined;
  const at = x => String(x || '').replace('@', '');
  function player(f, r, ppr) {
    const pt = w => w ? w[0] + ppr * w[1] : 0, got = r.w.filter(Boolean), opp = (f.sched[r.t] || {})[f.week];
    // The last four weeks his team played, newest first. Zero means he sat out.
    const weeks = []; for (let w = f.through; w > 0 && weeks.length < 4; w--) if (f.bye[r.t] !== w) weeks.push(pt(r.w[w - 1]));
    return { key: r.id, name: r.n, team: r.t, pos: r.p, elig: FLEX[r.p] || [r.p], type: 'O', status: r.s, note: r.i, practice: r.pr || '', snap: r.x || 0, share: r.sn, bye: f.bye[r.t] || 0, slot: 'BN', stats: {}, owned: null, age: r.a,
      games: got.length, seasonPts: got.reduce((a, w) => a + pt(w), 0), recent: weeks, prev: r.v ? r.v[0] + ppr * r.v[1] : undefined, log: r.w.map(w => w ? Math.round(pt(w) * 10) / 10 : null),
      opp, imp: f.imp[r.t], oppImp: f.imp[at(opp)], oppAllowed: f.allowed[at(opp)], vsPos: against(f, opp, r.p), locked: false };
  }
  // o: { teams: [names], own: {playerId: team number}, ppr, opp, slots }
  function build(f, o) {
    const mlb = !f.sched, lg = mlb ? mlbLeague(f, o) : league(f, o), all = f.players.map(r => mlb ? mlbPlayer(f, r) : player(f, r, o.ppr)); if (root.Feed) Feed.apply(all, f, lg); Engine.project(all, lg);
    const teams = o.teams.map((name, i) => ({ key: 'r' + i, name, manager: '', mine: !i, rank: i + 1, w: 0, l: 0, t: 0, pf: 0, pa: 0, roster: all.filter(p => o.own[p.key] === i) }));
    for (const t of teams) for (const x of Engine.best(t.roster, lg, 'proj').lineup) if (x.p) x.p.slot = x.slot;
    const agents = all.filter(p => !(p.key in o.own)).sort((a, b) => b.base - a.base).slice(0, mlb ? 260 : 160).map(p => ({ ...p, slot: '' }));
    const side = i => ({ key: 'r' + i, name: teams[i].name, pts: 0, stats: {} });
    const matchups = !mlb && o.opp && teams[o.opp] && teams[o.opp].roster.length ? [{ week: f.week, status: 'preevent', winners: {}, sides: [side(0), side(o.opp)] }] : [];
    return { league: lg, teams, agents, matchups, everyone: all, real: true, file: f, opts: o };
  }
  // Next season's draft: 75% this season, 25% the one before, less for players past their usual peak.
  function board(f, o) {
    if (!f.sched) return mlbBoard(mlbLeague(f, o), f);
    const lg = { ...league(f, o), week: 0, name: f.season + 1 + ' draft' }, AVG = { QB: 13.7, RB: 6.9, WR: 6, TE: 4.3, K: 8.5, DEF: 6.3 }, PEAK = { QB: 33, RB: 27, WR: 29, TE: 30 };
    const ps = f.players.map(r => player(f, r, o.ppr)).map(p => {
      const avg = (p.seasonPts + 4 * AVG[p.pos]) / (p.games + 4), two = p.prev != null ? 0.75 * avg + 0.25 * p.prev : avg;
      return { ...p, slot: '', status: '', note: '', bye: 0, adp: null, last: two - 0.3 * Math.max(0, (p.age || 0) + 0.7 - (PEAK[p.pos] || 99)), shown: p.seasonPts / p.games };
    });
    return { league: lg, players: Engine.draftValues(ps, lg), results: [], real: true };
  }
  // ---- baseball
  const CATS = [['7', 'R', 1, 'B'], ['12', 'HR', 1, 'B'], ['13', 'RBI', 1, 'B'], ['16', 'SB', 1, 'B'], ['3', 'AVG', 1, 'B'], ['4', 'OBP', 1, 'B'], ['55', 'OPS', 1, 'B'],
    ['28', 'W', 1, 'P'], ['32', 'SV', 1, 'P'], ['89', 'SV+H', 1, 'P'], ['83', 'QS', 1, 'P'], ['42', 'K', 1, 'P'], ['26', 'ERA', 0, 'P'], ['27', 'WHIP', 0, 'P']].map(([id, name, hi, type]) => ({ id, name, hi: !!hi, type }));
  const STD = ['R', 'HR', 'RBI', 'SB', 'AVG', 'W', 'SV', 'K', 'ERA', 'WHIP'];
  const MSLOTS = [['C', 1], ['1B', 1], ['2B', 1], ['3B', 1], ['SS', 1], ['OF', 3], ['Util', 2], ['SP', 2], ['RP', 2], ['P', 4], ['BN', 5], ['IL', 2]];
  const mlbLeague = (f, o) => ({ key: 'real.mlb', name: o.name || 'My league', sport: 'mlb', season: f.season, week: 0, endWeek: 0, scoring: 'cats', playoffTeams: 0, playoffStart: 0, numTeams: o.teams.length,
    cats: CATS.filter(c => (o.cats || STD).includes(c.name)), slots: MSLOTS.map(([pos, n]) => ({ pos, count: (o.slots && o.slots[pos]) ?? n })) });
  // Raw totals to the numbers Yahoo shows, keyed by Yahoo's stat ids.
  function line(a, bat) {
    if (!a) return {};
    if (bat) { const [ab, h, r, hr, rbi, sb, bb, hbp, sf, tb] = a, pa = ab + bb + hbp + sf, t = x => x.toFixed(3).replace(/^0/, ''), obp = pa ? (h + bb + hbp) / pa : 0; return { 60: Math.round(h) + '/' + Math.round(ab), 7: r, 12: hr, 13: rbi, 16: sb, 3: t(ab ? h / ab : 0), 4: t(obp), 55: t(obp + (ab ? tb / ab : 0)) }; }
    const [outs, hb, er, so, w, sv, hld, qs] = a; return { 50: (outs / 3).toFixed(2), 28: w, 32: sv, 89: hld == null ? undefined : sv + hld, 83: qs ?? undefined, 42: so, 26: outs ? (er * 27 / outs).toFixed(2) : '0.00', 27: outs ? (hb * 3 / outs).toFixed(2) : '0.00' };
  }
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  const over = f => days(f.through, new Date().toISOString().slice(0, 10)) > 21;
  function mlbPlayer(f, r) {
    const bat = r.id[0] === 'B', gone = days(r.d, f.through), idle = !over(f) && gone >= (r.p.includes('SP') ? 12 : 7);
    return { key: r.id, name: r.n, team: r.t, pos: r.p.join(','), elig: [...r.p.filter(x => x !== 'Util'), bat ? 'Util' : 'P'], type: bat ? 'B' : 'P', status: idle ? 'Q' : '', note: idle ? `no games in ${gone} days` : '', bye: 0, slot: 'BN', owned: null,
      born: r.y, x: r.e, stats: line(r.s, bat), recentStats: line(r.m, bat), before: r.v ? line(r.v, bat) : null, locked: false };
  }
  // Next season. How well he played: this year, plus last year at half weight. How much he will play: counted separately,
  // so a short season doesn't look like a bad one. Categories are weighted by how well they repeat, with less for age.
  // Checked by ranking 2026 from 2024 and 2025.
  function ahead(r, bat) {
    const a = r.s, b = r.v || a.map(() => 0), n = a[0] + 0.5 * b[0], k = bat ? 0.6 : 0.3, vol = 0.85 * ((1 - k) * a[0] + k * Math.max(a[0], b[0])) + 0.15 * (bat ? 450 : 300);
    // Holds and quality starts are missing from last year's totals, so those use this year alone.
    return a.map((x, i) => i === 0 ? vol : b[i] == null ? (a[0] ? x / a[0] * vol : 0) : (n ? (x + 0.5 * b[i]) / n * vol : 0));
  }
  function mlbBoard(lg0, f, healthy) {
    const lg = { ...lg0, name: f.season + 1 + ' draft' };
    if (H && f.season === 2026) {
      // Three seasons, the newest counting most, pulled toward average, with playing time set by what usually follows. Tested on 2019 to 2026.
      const ps = f.players.map(r => { const p = mlbPlayer(f, r), bat = p.type === 'B', j = (H[r.id] || {}).j || ahead(r, bat), short = r.v && r.s[0] < 0.6 * r.v[0], up = healthy && short ? Math.max(1, (bat ? 0.92 : 0.9) * r.v[0] / j[0]) : 1; return { ...p, status: '', note: '', slot: '', adp: null, line: p.stats, short, stats: line(j.map(x => x * up), bat), recentStats: {} }; });
      Engine.project(ps, lg); for (const p of ps) { p.last = Object.values(p.z).reduce((a, b) => a + b, 0) * (p.type === 'P' ? 0.7 : 1); /* pitchers returned about 70% as much as hitters valued the same */ p.next = p.stats; p.stats = p.line; }
      return { league: lg, players: Engine.draftValues(ps, lg), results: [], real: true };
    }
    const ps = f.players.map(r => { const p = mlbPlayer(f, r), bat = p.type === 'B', short = r.v && r.s[0] < 0.6 * r.v[0]; return { ...p, status: '', note: '', slot: '', adp: null, line: p.stats, short, stats: line(ahead(r, bat), bat), recentStats: {} }; });
    Engine.project(ps, lg);
    for (const p of ps) { const age = p.born ? f.season + 1 - p.born : 0; p.last = Engine.carry(p, lg) - (p.type === 'B' ? 0.26 * Math.max(0, age - 28) : 0.18 * Math.max(0, age - 30)); p.stats = p.line; }
    return { league: lg, players: Engine.draftValues(ps, lg), results: [], real: true };
  }
  // The same rankings for a Yahoo draft, matched by name.
  async function ranks(lg) {
    const f = await load(lg.sport); if (f.season !== lg.season - 1) return null;
    const b = lg.sport === 'mlb' ? mlbBoard(lg, f) : board(f, { teams: Array(lg.numTeams).fill(''), own: {}, ppr: 0.5 });
    return new Map(b.players.map(p => [norm(p.name) + '|' + (lg.sport === 'mlb' ? p.type : Engine.mainPos(p)), p]));
  }
  // For Yahoo leagues: add last season, the opponent and expected team points where the names match.
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').trim();
  const YT = { JAC: 'JAX', WSH: 'WAS', LA: 'LAR' };
  async function enrich(ps, lg) {
    let f; try { f = await load(lg.sport); } catch { return; }
    if (!f || !f.players) return;
    if (lg.sport === 'mlb') { if (f.season === lg.season && !over(f)) { await daily(f, [...new Set(ps.filter(p => p.slot).map(p => p.team))]); Feed.apply(ps, f, lg, true); } return; }
    if (f.season !== lg.season) return; lg.real = f.week === lg.week;
    const by = new Map(f.players.map(r => [norm(r.n) + '|' + r.p, r]));
    for (const p of ps) {
      const pos = Engine.mainPos(p), t = YT[p.team] || p.team, r = by.get(norm(p.name) + '|' + pos), opp = f.week === lg.week ? (f.sched[t] || {})[f.week] : null;
      if (opp) Object.assign(p, { opp, imp: f.imp[t], oppImp: f.imp[at(opp)], oppAllowed: f.allowed[at(opp)], vsPos: against(f, opp, pos) });
      if (!r || pos === 'DEF') continue;
      p.snap = r.x || 0; p.share = r.sn; if (r.pr && lg.real) p.practice = r.pr;
      const got = r.w.filter(Boolean); p.games = Math.min(got.length, lg.week - 1) || undefined;
      // Last season is in half-PPR here; scale it to this league's scoring.
      const half = got.reduce((a, w) => a + w[0] + w[1] / 2, 0); if (r.v && half > 0 && p.seasonPts > 0) p.prev = (r.v[0] + r.v[1] / 2) * Math.min(1.6, Math.max(0.6, p.seasonPts / half));
    }
    if (root.Feed && lg.real) { await daily(f); Feed.apply(ps, f, lg, true); }
  }
  // Fetches the same-day feeds that matter for this sport. Anything that fails is simply left out.
  const daily = (f, clubs) => f.sched ? Promise.allSettled([Feed.nfl(f), Feed.wind(f)]) : over(f) ? Promise.resolve([]) : Promise.allSettled([Feed.mlbDay().then(() => Feed.mlbWx().catch(() => {})), Feed.mlbIL(clubs)]);
  const api = { history, past, mlbBoard, daily, load, build, board, enrich, player, norm, ranks, over, CATS, STD, MSLOTS };
  if (typeof module !== 'undefined') module.exports = api; else root.Real = api;
})(typeof window === "undefined" ? globalThis : window);
