// Loads your real leagues through the sign-in server. Yahoo's keys never reach this page.
(function (root) {
  const KEY = 'lineupcard.session';
  const cfg = () => (root.LINEUP_CONFIG || {}).backend || '';
  const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {} } };
  async function get(path) {
    const r = await fetch(cfg() + '/api?path=' + encodeURIComponent(path), { headers: { 'x-session': store.get() || '' } });
    if (r.status === 401) { store.set(null); throw new Error('Your Yahoo sign-in has expired. Connect again to refresh your leagues.'); }
    if (!r.ok) throw new Error('Yahoo did not answer (code ' + r.status + '). Try again in a minute.');
    return r.json();
  }
  // A few requests at a time, to stay polite to Yahoo.
  async function all(jobs, n = 4) {
    const out = []; let i = 0;
    await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); } }));
    return out;
  }
  // Extras may fail without taking the league down; what failed is listed for the person.
  let missing = [];
  const soft = (what, job, empty) => job().catch(e => { if (!store.get()) throw e; if (!missing.includes(what)) missing.push(what); return empty; });
  const weeks = lg => [1, 2, 3, 4].map(n => lg.week - n).filter(w => w > 0);

  const by = l => Object.fromEntries((l || []).map(p => [p.key, p]));
  // Stats for any list of players, 25 at a time: season, plus recent form.
  async function withStats(lg, list) {
    const base = 'league/' + lg.key + '/players;', chunks = [];
    for (let i = 0; i < list.length; i += 25) chunks.push(list.slice(i, i + 25).map(p => p.key).join(','));
    const nfl = lg.sport === 'nfl', kinds = ['type=season', ...(nfl ? ['type=week;week=' + lg.week, ...weeks(lg).map(w => 'type=week;week=' + w)] : ['type=lastmonth'])];
    const got = await all(kinds.flatMap(t => chunks.map(k => () => soft(t === 'type=season' ? 'season stats' : 'recent stats', () => get(base + 'player_keys=' + k + '/stats;' + t).then(Yahoo.players), []))));
    const [s, n, ...h] = kinds.map((_, i) => by(got.slice(i * chunks.length, (i + 1) * chunks.length).flat()));
    return list.map(p => {
      const x = m => (m && m[p.key]) || {}, wp = nfl ? x(n).pts || 0 : 0;
      return { ...p, stats: x(s).stats || {}, seasonPts: x(s).pts || 0, recent: nfl ? h.map(m => x(m).pts || 0) : [], recentStats: nfl ? {} : x(n).stats || {}, weekPts: wp, locked: nfl && wp !== 0 };
    });
  }
  async function league(key) {
    missing = [];
    const [lg, teams, matchups] = await Promise.all([get('league/' + key + '/settings').then(Yahoo.settings), get('league/' + key + '/standings').then(Yahoo.standings), get('league/' + key + '/scoreboard').then(Yahoo.scoreboard)]);
    lg.numTeams = teams.length;
    if (!teams.some(t => t.mine)) throw new Error('Yahoo did not list a team of yours in ' + lg.name + '.');
    const groups = lg.sport === 'nfl' ? [['QB', 8], ['RB', 12], ['WR', 12], ['TE', 8], ['K', 5], ['DEF', 5]] : [['B', 25], ['P', 25]];
    const [rosters, free] = await Promise.all([
      all(teams.map(t => () => get('team/' + t.key + '/roster').then(Yahoo.roster))),
      all(groups.map(([p, c]) => () => soft('some free agents', () => get('league/' + key + '/players;status=A;position=' + p + ';sort=AR;count=' + c + '/percent_owned').then(Yahoo.players), [])), 2)
    ]);
    const everyone = by(await withStats(lg, [...rosters.flat(), ...free.flat()]));
    teams.forEach((t, i) => { t.roster = rosters[i].map(p => everyone[p.key]); });
    const agents = [...new Set(free.flat().map(p => p.key))].map(k => ({ ...everyone[k], slot: '' }));
    if (root.Real) await Real.enrich([...teams.flatMap(t => t.roster), ...agents], lg);
    Engine.project([...teams.flatMap(t => t.roster), ...agents], lg);
    // The rest of the regular season, for playoff odds.
    const wk = []; if (!lg.finished) for (let w = lg.week; w < (lg.playoffStart || lg.endWeek + 1); w++) wk.push(w);
    const ahead = (await all(wk.map(w => () => soft('the remaining schedule', () => get('league/' + key + '/scoreboard;week=' + w).then(Yahoo.scoreboard), [])))).flat().filter(m => m.sides.length === 2).map(m => ({ week: m.week, a: m.sides[0].key, b: m.sides[1].key }));
    return { league: lg, teams, matchups, agents, ahead, missing, live: true, at: new Date() };
  }
  // Draft board: Yahoo's top 200, where managers draft them, and last season's numbers.
  async function draft(key, season) {
    const base = 'league/' + key + '/players;', starts = [0, 25, 50, 75, 100, 125, 150, 175];
    const lg = await get('league/' + key + '/settings').then(Yahoo.settings), teams = await get('league/' + key + '/standings').then(Yahoo.standings);
    lg.numTeams = teams.length; lg.week = 0;
    const list = (await all(starts.map(s => () => get(base + 'sort=AR;start=' + s + ';count=25/draft_analysis').then(Yahoo.players)))).flat();
    const known = await Real.ranks(lg).catch(() => null);
    if (known) for (const p of list) { const r = known.get(Real.norm(p.name) + '|' + (lg.sport === 'mlb' ? p.type : Engine.mainPos(p))); Object.assign(p, r ? { last: r.last, shown: r.shown, stats: r.line || {} } : { last: null, stats: {} }); }
    const past = lg.auction && lg.before ? await soft('last year’s auction prices', () => picks(lg.before), []) : [];
    if (known) return { league: lg, players: Engine.draftValues(list.map(p => ({ ...p, slot: '' })), lg), results: await soft('draft picks', () => picks(key), []), mine: (teams.find(t => t.mine) || {}).key, order: teams.map(t => [t.key, t.name]), past, live: true };
    const chunks = starts.map((_, i) => list.slice(i * 25, i * 25 + 25).map(p => p.key).join(',')).filter(Boolean);
    const last = by((await all(chunks.map(k => () => get(base + 'player_keys=' + k + '/stats;type=season;season=' + (season - 1)).then(Yahoo.players)))).flat());
    const ps = list.map(p => ({ ...p, slot: '', stats: (last[p.key] || {}).stats || {}, lastPts: (last[p.key] || {}).pts || 0 }));
    if (lg.scoring === 'cats') Engine.project(ps, lg);
    for (const p of ps) p.last = lg.scoring === 'cats' ? (Object.keys(p.z).length ? Engine.carry(p, lg) : null) : p.lastPts > 0 ? p.lastPts / (lg.sport === 'nfl' ? 17 : 162) : null;
    return { league: lg, players: Engine.draftValues(ps, lg), results: await picks(key), mine: (teams.find(t => t.mine) || {}).key, live: true };
  }
  const picks = key => get('league/' + key + '/draftresults').then(Yahoo.draft);

  // Tries each kind of Yahoo request once and says what worked, so a problem can be pinned down quickly.
  async function check(key, sport) {
    const L = 'league/' + key, out = [], pos = sport === 'nfl' ? 'RB' : 'B'; let team, ids;
    const run = async (name, path, read, good) => { try { const v = read(await get(path)); const n = Array.isArray(v) ? v.length : 1; out.push([name, good(v), n]); return v; } catch (e) { out.push([name, false, String(e.message).slice(0, 80)]); } };
    await run('League settings', L + '/settings', Yahoo.settings, v => v.slots.length > 0);
    const t = await run('Teams and standings', L + '/standings', Yahoo.standings, v => v.length > 1 && v.some(x => x.mine)); team = t && (t.find(x => x.mine) || t[0]);
    await run('This week’s games', L + '/scoreboard', Yahoo.scoreboard, v => v.length > 0);
    const r = team && await run('Your roster', 'team/' + team.key + '/roster', Yahoo.roster, v => v.length > 0 && v.every(p => p.name && p.elig.length)); ids = r && r.slice(0, 5).map(p => p.key).join(',');
    if (ids) { await run('Season stats', L + '/players;player_keys=' + ids + '/stats;type=season', Yahoo.players, v => v.some(p => p.stats && Object.keys(p.stats).length)); await run('Recent stats', L + '/players;player_keys=' + ids + (sport === 'nfl' ? '/stats;type=week;week=1' : '/stats;type=lastmonth'), Yahoo.players, v => v.some(p => p.stats)); }
    await run('Free agents', L + '/players;status=A;position=' + pos + ';sort=AR;count=5/percent_owned', Yahoo.players, v => v.length > 0 && v.some(p => p.owned != null));
    await run('Average draft position', L + '/players;sort=AR;start=0;count=25/draft_analysis', Yahoo.players, v => v.some(p => p.adp));
    await run('Draft results', L + '/draftresults', Yahoo.draft, v => v.length > 0);
    return out;
  }

  root.Live = {
    ready: () => !!cfg(), signedIn: () => !!(cfg() && store.get()),
    // A secret stays in this browser and only its fingerprint is sent, so nobody else can finish this sign-in.
    async connect() {
      const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), v = b64(crypto.getRandomValues(new Uint8Array(32)));
      sessionStorage.setItem(KEY + '.v', v);
      const c = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
      location.href = cfg() + '/login?check=' + c + '&return=' + encodeURIComponent(location.origin + location.pathname);
    },
    // The server sends back a one-time code after #; swap it for a session, then clean the address.
    async finish() {
      const m = /^#yahoo-code-([\w-]+)$/.exec(location.hash); if (!m || !cfg()) return;
      history.replaceState(null, '', location.pathname);
      const r = await fetch(cfg() + '/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: m[1], verifier: sessionStorage.getItem(KEY + '.v') || '' }) });
      if (!r.ok) throw new Error('The Yahoo sign-in did not finish. Connect again.');
      store.set((await r.json()).session);
    },
    async signOut() { const s = store.get(); store.set(null); if (s) await fetch(cfg() + '/logout', { method: 'POST', headers: { 'x-session': s } }).catch(() => {}); },
    leagues: () => get('users;use_login=1/games;game_codes=nfl,mlb/leagues').then(Yahoo.leagues), reproject: d => Engine.project([...d.teams.flatMap(t => t.roster), ...d.agents], d.league), league, draft, picks, check
  };
})(this);
