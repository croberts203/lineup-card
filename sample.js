// Made-up leagues, so the app works before Yahoo is connected. Every player and stat here is invented.
(function (root) {
  let s = 41; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, r = (a, b) => a + R() * (b - a), ri = (a, b) => Math.round(r(a, b));
  const F = 'Tavo,Merrick,Deshon,Colby,Ansel,Rudy,Kellan,Jorrit,Boone,Isandro,Tully,Marcel,Quade,Hollis,Dario,Emmett,Lonzo,Pierce,Wendell,Cato,Ozzie,Rafe,Stellan,Nico'.split(',');
  const L = 'Abernock,Varrick,Dunmoor,Pellerby,Castellow,Okonfor,Brightwen,Tavarish,Hollowell,Mendrano,Quisling,Fairbourn,Gantley,Rosterfeld,Ibarrola,Stormont,Wexcombe,Yarbridge,Zellweck,Larkmoor,Penhallow,Drummore,Escavel,Northcutter,Bellwright'.split(',');
  const seen = new Set(); const name = () => { let n; do n = F[ri(0, 23)] + ' ' + L[ri(0, 24)]; while (seen.has(n)); seen.add(n); return n; };
  const pick = a => a[ri(0, a.length - 1)];
  const NFL = 'JAX,TB,MIA,ATL,NO,CAR,TEN,IND,HOU,DAL,PHI,NYG,WAS,BUF,NE,NYJ,PIT,CLE,BAL,CIN,KC,DEN,LV,LAC,GB,CHI,MIN,DET,SF,SEA,LAR,ARI'.split(',');
  const MLB = 'TB,MIA,ATL,NYY,NYM,BOS,TOR,BAL,PHI,WSH,CLE,DET,MIN,CWS,KC,HOU,TEX,SEA,LAA,ATH,LAD,SD,SF,ARI,COL,CHC,STL,MIL,CIN,PIT'.split(',');
  const T = [['Duval Flood', 'You'], ['Third and Forever', 'Marcus'], ['Beach Blitz', 'Tina'], ['Hail Marys', 'Dev'], ['Pier Pressure', 'Sam'], ['Blind Side', 'Joey'], ['Red Zone Radio', 'Kim'], ['Fourth and Wrong', 'Al'], ['Snap Judgment', 'Reese'], ['Punt Intended', 'Lou']];
  const B = [['River City Rakes', 'You'], ['Bases Loaded Fries', 'Marcus'], ['Can of Corn', 'Tina'], ['Chin Music', 'Dev'], ['Rain Delay', 'Sam'], ['Squeeze Play', 'Joey'], ['Frozen Ropes', 'Kim'], ['Warning Track', 'Al'], ['Bullpen Phone', 'Reese'], ['Pickle Rundown', 'Lou']];

  const flex = { WR: ['WR', 'W/R/T'], RB: ['RB', 'W/R/T'], TE: ['TE', 'W/R/T'] };
  function fp(pos, tier) {
    const mean = { QB: [23, 14], RB: [19, 6], WR: [18, 6], TE: [14, 5], K: [10, 7], DEF: [10, 5] }[pos];
    const bye = ri(5, 14), m = mean[0] - (mean[0] - mean[1]) * tier + r(-1.5, 1.5), team = pick(NFL);
    const recent = [0, 0, 0, 0].map(() => Math.max(0.8, +(m * r(0.55, 1.45)).toFixed(1)));
    return { key: 'f' + s, name: pos === 'DEF' ? team + ' defense' : name(), team, pos, elig: flex[pos] || [pos], type: 'O', status: '', bye, slot: 'BN', recent, seasonPts: m * (bye < 10 ? 8 : 9), owned: null, stats: {} };
  }
  function football() {
    seen.clear();
    const lg = { key: 'nfl.sample', numTeams: 10, name: 'Sunday Regulars', sport: 'nfl', season: 2026, week: 10, endWeek: 17, scoring: 'points', playoffTeams: 6, playoffStart: 15, cats: [],
      slots: [['QB', 1], ['WR', 2], ['RB', 2], ['TE', 1], ['W/R/T', 1], ['K', 1], ['DEF', 1], ['BN', 6], ['IR', 1]].map(([pos, count]) => ({ pos, count })) };
    const shape = [['QB', 0.3], ['QB', 0.9], ['RB', 0.1], ['RB', 0.4], ['RB', 0.7], ['RB', 0.95], ['WR', 0.1], ['WR', 0.35], ['WR', 0.6], ['WR', 0.75], ['WR', 0.95], ['TE', 0.4], ['TE', 0.9], ['K', 0.5], ['DEF', 0.5]];
    const teams = T.map(([name, manager], i) => ({ key: 'nt' + i, name, manager, mine: !i, rank: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0,
      roster: shape.map(([p, t]) => fp(p, Math.min(1, Math.max(0, t + r(-0.25, 0.25))))) }));
    // Give the first two teams a clear strength and a clear hole, so trades have a reason.
    teams[0].roster.filter(p => p.pos === 'RB').forEach(p => boost(p, 1.38)); teams[0].roster.filter(p => p.pos === 'WR').forEach(p => boost(p, 0.72));
    teams[1].roster.filter(p => p.pos === 'WR').forEach(p => boost(p, 1.38)); teams[1].roster.filter(p => p.pos === 'RB').forEach(p => boost(p, 0.72));
    for (const [t, pos, lo] of [[0, 'RB', 14.5], [1, 'WR', 14.5]]) teams[t].roster.filter(p => p.pos === pos).forEach(p => { const a = p.recent.reduce((x, y) => x + y) / 4; if (a < lo) boost(p, lo / a); });
    const agents = ['QB', 'QB', 'QB', 'RB', 'RB', 'RB', 'RB', 'WR', 'WR', 'WR', 'WR', 'WR', 'TE', 'TE', 'TE', 'K', 'K', 'DEF', 'DEF', 'DEF'].map(p => ({ ...fp(p, r(0.55, 1.1)), slot: '', owned: ri(4, 58), ownedUp: ri(-4, 16) }));
    boost(agents[7], 1.5); boost(agents[3], 1.2); boost(agents[17], 1.4); Engine.project(agents, lg);
    for (const t of teams) { Engine.project(t.roster, lg); for (const x of Engine.best(t.roster, lg, 'proj').lineup) if (x.p) x.p.slot = x.slot; }
    // Your lineup needs work: a starter ruled out, and a better player left on the bench.
    const me = teams[0].roster, fx = me.find(p => p.slot === 'W/R/T'), bn = me.filter(p => p.slot === 'BN' && p.pos === 'TE')[0]; fx.slot = 'BN'; bn.slot = 'W/R/T';
    const st = me.find(p => p.slot === 'WR'); st.status = 'O'; st.note = 'Hamstring'; Engine.project(me, lg);
    me.find(p => p.slot === 'TE').status = 'Q'; Engine.project(me, lg);
    teams.forEach((t, i) => { const w = [6, 7, 7, 5, 5, 4, 4, 3, 3, 1][i]; t.w = w; t.l = 9 - w; t.pf = ri(960, 1040) + w * 16; t.pa = ri(1000, 1090); });
    rank(teams);
    // Thursday games are in the books.
    for (const t of teams.slice(0, 2)) for (const p of [t.roster.find(p => p.slot === 'K')]) { p.locked = true; p.weekPts = +(p.base * r(0.8, 1.3)).toFixed(1); }
    const matchups = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]].map(([a, b]) => ({ week: 10, status: 'midevent', playoffs: false, winners: {}, sides: [a, b].map(i => ({ key: teams[i].key, name: teams[i].name, pts: teams[i].roster.reduce((x, p) => x + (p.locked ? p.weekPts : 0), 0), stats: {} })) }));
    return { league: lg, teams, agents, matchups, ahead: robin(teams, 10, 14) };
  }
  // Everyone plays everyone in turn.
  function robin(ts, from, to) {
    const n = ts.length, out = [];
    for (let w = from; w <= to; w++) for (let i = 0; i < n / 2; i++) { const at = k => k === 0 ? 0 : 1 + (k - 1 + w) % (n - 1); out.push({ week: w, a: ts[at(i)].key, b: ts[at(n - 1 - i)].key }); }
    return out;
  }
  function boost(p, k) { p.recent = p.recent.map(x => +(x * k).toFixed(1)); p.seasonPts *= k; }
  function rank(ts) { [...ts].sort((a, b) => b.w - a.w || b.pf - a.pf).forEach((t, i) => t.rank = i + 1); }

  const CATS = [['7', 'R', 1, 'B'], ['12', 'HR', 1, 'B'], ['13', 'RBI', 1, 'B'], ['16', 'SB', 1, 'B'], ['3', 'AVG', 1, 'B'], ['28', 'W', 1, 'P'], ['32', 'SV', 1, 'P'], ['42', 'K', 1, 'P'], ['26', 'ERA', 0, 'P'], ['27', 'WHIP', 0, 'P']].map(([id, name, hi, type]) => ({ id, name, hi: !!hi, type }));
  function bat(pos, q) {
    const power = r(0, 1), ab = ri(210, 300), avg = 0.232 + q * 0.055 + r(-0.012, 0.012), h = Math.round(ab * avg), hr = Math.round((3 + 16 * power) * (0.6 + q * 0.6));
    return { key: 'b' + s, name: name(), team: pick(MLB), pos: pos.join(','), elig: [...pos, 'Util'], type: 'B', status: '', slot: 'BN', owned: null,
      stats: { 60: h + '/' + ab, 7: Math.round(ab * (0.1 + q * 0.07)), 12: hr, 13: Math.round(hr * 1.9 + 12 + q * 10), 16: Math.round((1 - power) * 18 * r(0.4, 1.2)), 3: (h / ab).toFixed(3).replace('0.', '.') } };
  }
  function arm(role, q) {
    const ip = role === 'SP' ? ri(62, 92) : ri(24, 34), era = 4.7 - q * 1.9 + r(-0.3, 0.3);
    return { key: 'p' + s, name: name(), team: pick(MLB), pos: role, elig: [role, 'P'], type: 'P', status: '', slot: 'BN', owned: null,
      stats: { 50: String(ip) + '.0', 28: role === 'SP' ? ri(3, 5 + q * 4) : ri(0, 3), 32: role === 'RP' ? ri(q * 8, q * 20) : 0, 42: Math.round(ip * (0.8 + q * 0.4)), 26: era.toFixed(2), 27: (1.42 - q * 0.36 + r(-0.04, 0.04)).toFixed(2) } };
  }
  function baseball() {
    seen.clear();
    const lg = { key: 'mlb.sample', numTeams: 10, name: 'First Coast Dynasty', sport: 'mlb', season: 2026, week: 12, endWeek: 24, scoring: 'cats', playoffTeams: 6, playoffStart: 22, cats: CATS,
      slots: [['C', 1], ['1B', 1], ['2B', 1], ['3B', 1], ['SS', 1], ['OF', 3], ['Util', 1], ['SP', 2], ['RP', 2], ['P', 3], ['BN', 5], ['IL', 2]].map(([pos, count]) => ({ pos, count })) };
    const shape = [['C'], ['1B'], ['2B', 'SS'], ['3B'], ['SS'], ['OF'], ['OF'], ['OF'], ['1B', 'OF'], ['OF'], ['2B', '3B']];
    const teams = B.map(([name, manager], i) => ({ key: 'mt' + i, name, manager, mine: !i, rank: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0,
      roster: [...shape.map(p => bat(p, r(0.1, 1))), ...['SP', 'SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP'].map(p => arm(p, r(0.1, 1)))] }));
    teams[0].roster.filter(p => p.type === 'P').forEach(p => { p.stats[26] = (p.stats[26] * 0.88).toFixed(2); p.stats[42] = Math.round(p.stats[42] * 1.12); });
    teams[0].roster.filter(p => p.type === 'B').forEach(p => { p.stats[16] = Math.round(p.stats[16] * 0.4); });
    const agents = [...[['C'], ['1B'], ['2B'], ['3B'], ['SS'], ['OF'], ['OF'], ['OF'], ['2B', 'OF']].map(p => bat(p, r(0, 0.75))), ...['SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'RP'].map(p => arm(p, r(0, 0.75)))].map(p => ({ ...p, slot: '', owned: ri(5, 60), ownedUp: ri(-4, 14) }));
    agents[7].stats[16] = 24;
    const all = [...teams.flatMap(t => t.roster), ...agents]; all.forEach(lately); Engine.project(all, lg);
    for (const t of teams) for (const x of Engine.best(t.roster, lg, 'proj').lineup) if (x.p) x.p.slot = x.slot;
    const me = teams[0].roster, hurt = me.find(p => p.slot === 'OF'); hurt.status = 'IL10'; hurt.note = 'Wrist'; Engine.project(all, lg);
    teams.forEach((t, i) => { t.w = [62, 58, 66, 55, 60, 49, 51, 47, 40, 37][i]; t.t = ri(2, 9); t.l = 110 - t.w - t.t; }); rank(teams);
    const line = [{ 60: '48/171', 7: 29, 12: 8, 13: 27, 16: 2, 3: '.281', 50: '41.0', 28: 3, 32: 2, 42: 47, 26: '3.07', 27: '1.12' }, { 60: '45/174', 7: 27, 12: 9, 13: 24, 16: 7, 3: '.259', 50: '38.2', 28: 3, 32: 4, 42: 39, 26: '3.72', 27: '1.14' }];
    const matchups = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]].map(([a, b], i) => ({ week: 12, status: 'midevent', playoffs: false, winners: {}, sides: [a, b].map((k, j) => ({ key: teams[k].key, name: teams[k].name, pts: i ? ri(2, 6) : 0, stats: i ? {} : line[j], left: i ? null : [31, 34][j] })) }));
    matchups[0].winners = { 7: 'mt0', 12: 'mt1', 13: 'mt0', 16: 'mt1', 3: 'mt0', 28: 'tie', 32: 'mt1', 42: 'mt0', 26: 'mt0', 27: 'mt0' };
    matchups[0].sides[0].pts = 6; matchups[0].sides[1].pts = 3;
    return { league: lg, teams, agents, matchups, ahead: robin(teams, 12, 21) };
  }
  // The last 30 days: about 40% of the season so far, some players hot and some cold.
  function lately(p) {
    const h = r(0.65, 1.35), s0 = p.stats, o = {}, n = (id, k = h) => Math.round(s0[id] * 0.4 * k);
    if (p.type === 'B') { const [hit, ab] = s0[60].split('/').map(Number), a = Math.round(ab * 0.4), av = (hit / ab) * (0.75 + h / 4), hh = Math.round(a * av); Object.assign(o, { 60: hh + '/' + a, 7: n(7), 12: n(12), 13: n(13), 16: n(16), 3: (hh / a).toFixed(3).replace('0.', '.') }); }
    else Object.assign(o, { 50: (s0[50] * 0.4).toFixed(1), 28: n(28), 32: n(32), 42: n(42), 26: (s0[26] / h).toFixed(2), 27: (s0[27] / (0.6 + h * 0.4)).toFixed(2) });
    p.recentStats = o;
  }
  // Next season's draft: the same made-up players, with an average draft position near their real worth.
  function draftBoard(d) {
    const lg = { ...d.league, week: 0 }, pts = lg.scoring === 'points';
    const ps = [...d.teams.flatMap(t => t.roster), ...d.agents].map((p, i) => ({ ...p, slot: '', status: '', note: '', bye: 0, locked: false, last: i % 23 === 7 ? null : pts ? p.seasonAvg : Engine.carry(p, lg), base: p.base }));
    for (const p of ps) p.adp = null; const v = {};
    const full = ps.map(p => ({ ...p, last: p.last ?? p.base })); Engine.draftValues(full, lg);
    full.map(p => [p.key, p.vor + r(-1.6, 1.6) - (p.pos === 'K' || p.pos === 'DEF' ? 6 : 0)]).sort((a, b) => b[1] - a[1]).forEach(([k], i) => v[k] = +(i + 1 + r(-0.4, 0.4)).toFixed(1));
    for (const p of ps) { p.adp = Math.max(1, v[p.key]); }
    return { league: lg, players: Engine.draftValues(ps, lg), results: [] };
  }
  const Engine = root.Engine || require('./engine.js');
  const api = { nfl: football, mlb: baseball, draft: draftBoard };
  if (typeof module !== 'undefined') module.exports = api; else root.Sample = api;
})(this);
