// Scores every move from 0 to 100: the chance it works out. Each kind of advice counts as much as its record has earned.
// The weights were fitted on earlier games and then checked on later ones the fit had not seen.
(function (root) {
  const E = root.Engine, flex = /^(RB|WR|TE)$/, pos = p => E.mainPos(p), share = p => p.share ?? null;
  // k: how far one unit moves the odds. pct: its share of the final say, for a typical gap between two players.
  const team = p => p.imp ?? null, usual = p => p.base == null ? null : p.imp == null ? p.base : p.base * (1 + 0.25 * (p.imp - 22.5) / 22.5);
  const S = {
    start: [['usual', 'The app’s forecast', .0989, 52, usual, 'Season average, steadied by last season'], ['share', 'Playing time', .8715, 23, share, 'Share of his team’s plays in the last two games'], ['team', 'Team’s expected points', .0204, 12, team, 'From the betting lines'], ['lift', 'Injured teammates', .0724, 8, p => p.lift || 0, 'Work that opens up when someone ahead of him is out'], ['opp', 'Opponent', .0135, 5, p => p.vsPos ?? null, 'What this defense gives up to his position']],
    startX: [['expert', 'Expert rankings', .1459, 61, p => p.ep ?? null, 'The rankings you add, combined by their own weights'], ['share', 'Playing time', .4955, 13, share, 'Share of his team’s plays in the last two games'], ['team', 'Team’s expected points', .0177, 11, team, 'From the betting lines'], ['usual', 'The app’s forecast', .013, 7, usual, 'Season average, steadied by last season'], ['lift', 'Injured teammates', .0431, 5, p => p.lift || 0, 'Work that opens up when someone ahead of him is out'], ['opp', 'Opponent', .0065, 3, p => p.vsPos ?? null, 'What this defense gives up to his position']],
    keep: [['usual', 'The app’s forecast', .2984, 67, p => p.base ?? null, 'Season average, steadied by last season'], ['share', 'Playing time', 2.0391, 33, share, 'Share of his team’s plays in the last two games']],
    hitDay: [['osp', 'Opposing starter', 2.6817, 29, p => p.day && p.day.osp != null ? -p.day.osp : null, 'Quality of contact he usually allows'], ['slot', 'Batting order', .0226, 28, p => p.x ? -((p.day && p.day.slot) || p.x[2]) : null, 'Higher in the order means more turns at bat'], ['cond', 'Ballpark, heat and home field', .551, 23, p => p.day && p.day.cond != null ? p.day.cond : null, 'Denver helps most, St. Louis and San Francisco least. Warm air helps'], ['usual', 'Season production', .6447, 14, p => p.x ? p.x[0] : null, 'Runs, homers, RBIs, steals and hits per plate appearance'], ['xw', 'Quality of contact', .5252, 6, p => p.x ? p.x[1] : null, 'Expected results from how hard and how well he hits it']],
    pitchDay: [['k', 'Strikeout rate', 4.9744, 28, p => p.x ? p.x[2] : null, 'Strikeouts per batter faced'], ['len', 'Innings per start', .1118, 27, p => p.x ? p.x[3] : null, 'Longer outings mean more strikeouts and wins'], ['obats', 'Opposing lineup', .2283, 14, p => p.day && p.day.obats != null ? -p.day.obats : null, 'Runs the other team scores per game'], ['usual', 'Season results', .0943, 12, p => p.x ? p.x[0] : null, 'Strikeouts, wins, ERA and WHIP per start'], ['home', 'Home field', .1176, 10, p => p.day ? +!!p.day.home : null, 'Pitching at home'], ['hot', 'Last 30 days', .0877, 9, p => p.x ? p.x[1] : null, 'Recent starts against his season']],
    hitMonth: [['usual', 'Season production', .1551, 56, p => p.base == null ? null : p.base - .3 * (p.trend || 0), 'Every hitting category in your league'], ['often', 'How often he starts', 1.349, 17, p => p.x ? p.x[3] : null, 'Share of games started in the last three weeks'], ['slot', 'Batting order', .0831, 15, p => p.x ? -p.x[2] : null, 'Higher in the order means more turns at bat'], ['hot', 'Last 30 days', .0567, 12, p => p.trend ?? null, 'Recent form against his season']],
    pitchMonth: [['usual', 'Season results', .1417, 59, p => p.base == null ? null : p.base - .3 * (p.trend || 0), 'Every pitching category in your league'], ['k', 'Strikeout rate', 3.2347, 16, p => p.x ? p.x[2] : null, 'Strikeouts per batter faced'], ['hot', 'Last 30 days', .0482, 14, p => p.trend ?? null, 'Recent form against his season'], ['saves', 'Saves lately', .8026, 11, p => p.x ? p.x[4] : null, 'How often he closed games in the last 30 days']]
  };
  // What happened on games the weights had never seen: [score range, how often the higher-scored player really did better].
  const TEST = {
    start: { n: 'week 3 to 16 of 2026', all: 62, rows: [['50 to 54', 53], ['55 to 59', 58], ['60 to 64', 62], ['65 to 69', 66], ['70 and up', 76]] },
    startX: { n: 'week 3 to 16 of 2026', all: 64, rows: [['50 to 54', 53], ['55 to 59', 58], ['60 to 64', 65], ['65 to 69', 68], ['70 and up', 77]] },
    keep: { n: 'the 2026 season', all: 78, rows: [['50 to 59', 56], ['60 to 69', 66], ['70 to 79', 74], ['80 to 89', 84], ['90 and up', 94]] },
    hitDay: { n: 'August and September 2026, before ballpark and heat were added', all: 54, rows: [['50 to 54', 53], ['55 to 59', 57], ['60 and up', 60]] },
    pitchDay: { n: 'August and September 2026', all: 58, rows: [['50 to 54', 51], ['55 to 59', 55], ['60 to 64', 63], ['65 to 69', 70], ['70 and up', 69]] },
    hitMonth: { n: 'August and September 2026', all: 67, rows: [['50 to 54', 49], ['55 to 59', 57], ['60 to 69', 64], ['70 to 79', 75], ['80 and up', 85]] },
    pitchMonth: { n: 'August and September 2026', all: 62, rows: [['50 to 54', 53], ['55 to 59', 55], ['60 to 69', 62], ['70 to 79', 77], ['80 and up', 92]] }
  };
  const odds = x => 1 / (1 + Math.exp(-x));
  // Adds up what each source says about a over b. A source with nothing on either player stays out of it.
  function votes(a, b, set) {
    const v = []; for (const [id, name, k, pct, get] of set) { const x = get(a), y = get(b); if (x != null && y != null && Number.isFinite(x - y)) v.push({ id, name, pct, x: k * (x - y) }); }
    return v;
  }
  // when: 'week' for the next game, 'season' for a pickup or trade.
  function beats(a, b, lg, when) {
    let v = [], pa = 1, pb = 1, set;
    if (lg.scoring === 'points') {
      const same = pos(a) === pos(b), skill = /^(QB|RB|WR|TE)$/.test(pos(a));
      if (when === 'week') {
        pa = a.bye && a.bye === lg.week ? 0 : E.playOdds(a); pb = b.bye && b.bye === lg.week ? 0 : E.playOdds(b);
        set = a.ep != null && b.ep != null ? 'startX' : 'start'; if (same && skill) v = votes(a, b, S[set]);
        // Different positions, or nothing known beyond points: compare the forecasts.
        if (v.length < 3) { v = [{ id: 'usual', name: 'The app’s forecast', x: (set === 'startX' ? .1717 : .1301) * ((a.fit ?? a.proj ?? 0) - (b.fit ?? b.proj ?? 0)) }]; }
      } else { set = 'keep'; if (same && skill) v = votes(a, b, S.keep); if (v.length < 2) v = [{ id: 'usual', name: 'The app’s forecast', x: .3 * (E.num(a.base) - E.num(b.base)) }]; }
    } else {
      const bat = a.type === 'B', same = a.type === b.type;
      if (when === 'week' && a.day && b.day) { pa = +(a.day.play !== false && !E.isOut(a)); pb = +(b.day.play !== false && !E.isOut(b)); if (same && a.x && b.x && (bat || (a.day.start && b.day.start))) { set = bat ? 'hitDay' : 'pitchDay'; v = votes(a, b, S[set]); } }
      if (v.length < 3) { set = bat ? 'hitMonth' : 'pitchMonth'; v = same ? votes(a, b, S[set]) : []; if (v.length < 3) v = [{ id: 'usual', name: 'Season production', x: .165 * (E.num(a.base) - E.num(b.base)) }]; }
    }
    const p = odds(v.reduce((s, q) => s + q.x, 0)), out = pa * pb * p + pa * (1 - pb) + (1 - pa) * (1 - pb) * .5;
    v.sort((x, y) => Math.abs(y.x) - Math.abs(x.x)); if (pa < 1 || pb < 1) v.unshift({ id: 'health', name: 'Health and schedule', x: pa - pb });
    return { p: out, votes: v.filter(q => Math.abs(q.x) >= .03), set };
  }
  // A trade: the change in the best lineup over the rest of the season. More players means more ways to be wrong.
  const swap = (gain, players, lg) => odds((lg.scoring === 'points' ? .38 : .165) * gain / Math.sqrt(Math.max(2, players) / 2));
  // A draft pick: does he outdo the player at his position you could still get next time?
  const DRAFT = { nfl: .219, B: .21, P: .27 };
  function pick(p, pool, lg, wait) {
    const v = x => x.last ?? x.dv, later = pool.filter(q => q !== p).sort((a, b) => (a.adp || 0) && (b.adp || 0) ? a.adp - b.adp : b.vor - a.vor).slice(Math.max(0, wait - 1)).filter(q => pos(q) === pos(p) || (lg.scoring === 'cats' && q.type === p.type && q.elig.some(e => p.elig.includes(e) && e !== 'Util' && e !== 'P'))).sort((a, b) => v(b) - v(a))[0];
    return later ? { p: odds(DRAFT[lg.scoring === 'points' ? 'nfl' : p.type] * (v(p) - v(later))), over: later } : null;
  }
  const n = p => Math.max(1, Math.min(99, Math.round(p * 100)));
  const word = p => { const x = n(p); return x >= 70 ? 'Strong move' : x >= 60 ? 'Good move' : x >= 55 ? 'Slight edge' : x >= 45 ? 'Coin flip' : 'Better not'; };
  // Several rankings become one: each counts by its own weight. Lists that leave a player out don't vote on him.
  function combine(srcs) {
    const t = {}; for (const s of Object.values(srcs)) for (const [k, r] of Object.entries(s.ranks)) { const x = t[k] ??= [0, 0]; x[0] += r * s.w; x[1] += s.w; }
    return Object.fromEntries(Object.entries(t).map(([k, x]) => [k, x[0] / x[1]]));
  }
  const api = { S, TEST, beats, swap, pick, n, word, combine };
  if (typeof module !== 'undefined') module.exports = api; else root.Score = api;
})(typeof window === "undefined" ? globalThis : window);
