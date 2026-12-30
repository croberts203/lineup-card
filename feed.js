// Same-day information, fetched by the person's own browser: NFL injuries and depth charts (Sleeper), kickoff wind (Open-Meteo),
// and MLB lineups, starting pitchers and injured lists (MLB). All three are free for personal, non-commercial use only.
(function (root) {
  const K = 'lineupcard.feed.', keep = {
    get: k => { try { return JSON.parse(localStorage.getItem(K + k)); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch {} }
  };
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error('code ' + r.status); return r.json(); };
  const D = { nfl: null, wind: null, mlb: null, il: null };
  // Sleeper asks for the full player list at most once a day. The day here turns over at 11:35 am Eastern,
  // just after teams name their inactive players for early Sunday games.
  const dayKey = (t = Date.now()) => new Date(t - (11 * 60 + 35) * 6e4).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const SK = { QB: 1, RB: 1, WR: 1, TE: 1, K: 1 }, TEAM = { JAC: 'JAX', WSH: 'WAS', LA: 'LAR' };
  const trim = all => Object.values(all).filter(p => p && p.team && SK[p.position]).map(p => ({ i: p.player_id, g: p.gsis_id ? String(p.gsis_id).trim() : null, y: p.yahoo_id || null, n: p.full_name, p: p.position, t: TEAM[p.team] || p.team, s: p.injury_status || '', b: p.injury_body_part || '', o: p.depth_chart_order || null, u: p.news_updated || 0, a: p.active !== false }));
  async function nfl() {
    let c = keep.get('nfl'); const day = dayKey();
    if (!c || c.day !== day) { try { c = { day, at: Date.now(), list: trim(await get('https://api.sleeper.app/v1/players/nfl')) }; keep.set('nfl', c); } catch (e) { if (!c) throw e; } }
    let t = keep.get('trend'); if (!t || Date.now() - t.at > 36e5) { try { const [add, drop] = await Promise.all(['add', 'drop'].map(k => get(`https://api.sleeper.app/v1/players/nfl/trending/${k}?lookback_hours=24&limit=50`))); t = { at: Date.now(), add, drop }; keep.set('trend', t); } catch { t = t || { add: [], drop: [] }; } }
    return D.nfl = index(c, t);
  }
  function index(c, t) {
    const add = new Map(t.add.map(x => [String(x.player_id), x.count])), out = { at: c.at, g: new Map(), y: new Map(), n: new Map(), list: c.list };
    for (const r of c.list) { r.add = add.get(String(r.i)) || 0; if (r.g) out.g.set(r.g, r); if (r.y) out.y.set(String(r.y), r); out.n.set(Engine.nameKey(r.n) + '|' + r.p, r); }
    return out;
  }
  // Sleeper keeps last week's game tag until it changes. A tag from before this week, or "Coach's Decision", says nothing about this week.
  function status(r, since) {
    const s = { Out: 'O', Doubtful: 'D', Questionable: 'Q', IR: 'IR', PUP: 'PUP', Sus: 'SUSP', NA: 'NA', COV: 'O', DNR: 'IR' }[r.s] || '';
    if (/coach/i.test(r.b)) return ['', ''];
    if (!s || s === 'IR' || s === 'PUP' || s === 'SUSP') return [s, r.b];
    const old = since && r.u && r.u < new Date(since + 'T23:59:00-05:00').getTime();
    return old ? (s === 'O' ? ['Q', `${r.b || 'Injury'}, out last game`] : ['', '']) : [s, r.b];
  }
  function apply(players, f, lg, yahoo) {
    if (!f || !f.sched) return applyMlb(players, f, lg);
    if (f.week !== lg.week) return;
    const d = D.nfl;
    for (const p of players) {
      if (Engine.mainPos(p) !== 'DEF' && d) {
        const r = (yahoo ? d.y.get(String(p.key).split('.p.')[1]) : d.g.get(p.key)) || d.n.get(Engine.nameKey(p.name) + '|' + Engine.mainPos(p));
        if (r) {
          const [s, note] = status(r, f.since), official = !yahoo && p.status && p.status !== 'IR' && !/missed/.test(p.note);
          p.depth = r.o; p.adds = r.add; p.team = r.t || p.team;
          // Yahoo's own tag and the league's official report come first; Sleeper fills in what they lack.
          if (yahoo) { if (!p.note) p.note = note; if (!p.status && s) p.status = s; }
          else if (!official) { p.status = s || (/missed/.test(p.note) ? p.status : ''); if (s || !/missed/.test(p.note)) p.note = note; }
        }
      }
      const home = (f.sched[p.team] || {})[f.week]; if (home && D.wind) p.wind = D.wind.at[String(home).startsWith('@') ? home.slice(1) : p.team];
    }
  }
  const PLACE = { ARI: [33.53, -112.26], ATL: [33.76, -84.4], BAL: [39.28, -76.62], BUF: [42.77, -78.79], CAR: [35.23, -80.85], CHI: [41.86, -87.62], CIN: [39.1, -84.52], CLE: [41.51, -81.7], DAL: [32.75, -97.09], DEN: [39.74, -105.02], DET: [42.34, -83.05], GB: [44.5, -88.06], HOU: [29.68, -95.41], IND: [39.76, -86.16], JAX: [30.32, -81.64], KC: [39.05, -94.48], LAC: [33.95, -118.34], LAR: [33.95, -118.34], LV: [36.09, -115.18], MIA: [25.96, -80.24], MIN: [44.97, -93.26], NE: [42.09, -71.26], NO: [29.95, -90.08], NYG: [40.81, -74.07], NYJ: [40.81, -74.07], PHI: [39.9, -75.17], PIT: [40.45, -80.02], SEA: [47.6, -122.33], SF: [37.4, -121.97], TB: [27.98, -82.5], TEN: [36.17, -86.77], WAS: [38.91, -76.86] };
  async function wind(f) {
    const g = (f.games || []).filter(x => x[4] && PLACE[x[0]]); if (!g.length) return;
    let c = keep.get('wind'); if (c && c.week === f.week && Date.now() - c.t < 3 * 36e5) return D.wind = c;
    const days = g.map(x => x[2]).sort(), u = `https://api.open-meteo.com/v1/forecast?latitude=${g.map(x => PLACE[x[0]][0])}&longitude=${g.map(x => PLACE[x[0]][1])}&hourly=wind_speed_10m&wind_speed_unit=mph&timezone=America%2FNew_York&start_date=${days[0]}&end_date=${days[days.length - 1]}`;
    const r = [].concat(await get(u)), at = {};
    g.forEach((x, i) => { const k = r[i].hourly.time.indexOf(`${x[2]}T${x[3].slice(0, 2)}:00`); if (k >= 0) at[x[0]] = Math.round((r[i].hourly.wind_speed_10m.slice(k, k + 3).reduce((a, b) => a + b, 0)) / r[i].hourly.wind_speed_10m.slice(k, k + 3).length); });
    D.wind = { week: f.week, t: Date.now(), at }; keep.set('wind', D.wind);
  }
  // ---- baseball
  const M = 'https://statsapi.mlb.com/api/v1/', today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  async function mlbDay(date = today()) {
    const r = await get(`${M}schedule?sportId=1&date=${date}&hydrate=probablePitcher,lineups,team`), teams = {};
    for (const g of (r.dates[0] || { games: [] }).games) {
      if (/Postponed|Cancelled/.test(g.status.detailedState)) continue;
      const h = g.teams.home, a = g.teams.away, L = g.lineups || {}, slot = l => l && l.length ? Object.fromEntries(l.map((p, i) => [p.id, i + 1])) : null;
      const one = (me, op, home, l) => { const k = me.team.abbreviation; (teams[k] ??= []).push({ opp: op.team.abbreviation, home, time: g.gameDate, sp: me.probablePitcher && me.probablePitcher.id, osp: op.probablePitcher && op.probablePitcher.id, ospName: op.probablePitcher && op.probablePitcher.fullName, line: slot(l) }); };
      one(h, a, true, L.homePlayers); one(a, h, false, L.awayPlayers);
    }
    return D.mlb = { date, at: Date.now(), teams };
  }
  // Injured lists for the clubs whose players are on a fantasy team in this league, once a day.
  async function mlbIL(codes) {
    let ids = keep.get('clubs'); if (!ids) { ids = Object.fromEntries((await get(M + 'teams?sportId=1')).teams.map(t => [t.abbreviation, t.id])); keep.set('clubs', ids); }
    const day = today(); let c = keep.get('il'); if (!c || c.day !== day) c = { day, at: Date.now(), clubs: {} };
    const want = codes.filter(k => ids[k] && !c.clubs[k]);
    for (let i = 0; i < want.length; i += 5) await Promise.all(want.slice(i, i + 5).map(async k => { const r = await get(`${M}teams/${ids[k]}/roster?rosterType=40Man`); c.clubs[k] = Object.fromEntries((r.roster || []).filter(p => p.status.code !== 'A').map(p => [p.person.id, [p.status.code, p.status.description]])); }));
    keep.set('il', c); return D.il = c;
  }
  function applyMlb(players, f, lg) {
    if (!f) return; const xw = new Map(f.players.filter(p => p.id[0] === 'P' && p.e).map(p => [p.id.slice(1), p.e[5]])), rpg = f.rpg || {}, era = new Map(f.players.filter(p => p.id[0] === 'P' && p.s[0] >= 60).map(p => [p.id.slice(1), p.s[2] * 27 / p.s[0]]));
    const byName = lg.key === 'real.mlb' ? null : new Map(f.players.map(p => [Engine.nameKey(p.n) + '|' + p.id[0], p]));
    for (const p of players) {
      const r = byName ? byName.get(Engine.nameKey(p.name) + '|' + p.type) : null, id = byName ? r && r.id.slice(1) : p.key.slice(1), club = r ? r.t : p.team;
      if (!id) continue; if (r) p.x = r.e;
      const il = D.il && D.il.clubs[club] && D.il.clubs[club][id];
      if (il && !p.status) { const n = /^D(\d+)/.exec(il[0]); if (n) p.status = 'IL' + n[1]; else if (/minor|reassign|option/i.test(il[1])) p.status = 'NA'; p.note = il[1]; }
      if (!D.mlb || !Object.keys(D.mlb.teams).length) { p.day = null; continue; }
      const g = D.mlb.teams[club]; if (!g) { p.day = { play: false, text: 'No game today' }; continue; }
      const a = g[0], where = (a.home ? 'vs ' : 'at ') + a.opp;
      if (p.type === 'P') { const st = g.find(x => String(x.sp) === id), rp = p.elig.includes('RP'); p.day = st ? { play: true, start: true, home: st.home, obats: rpg[st.opp] ?? null, text: `Starts today ${st.home ? 'vs' : 'at'} ${st.opp}` } : rp ? { play: true, text: where } : { play: false, text: g.every(x => x.sp) ? 'Not pitching today' : `${where}, starter not named` }; continue; }
      const named = g.filter(x => x.line), on = named.find(x => x.line[id]), e = era.get(String((on || a).osp));
      // Hitters gain about 12% against a weak starter and lose about 8% against an ace.
      const bonus = e == null ? 0 : e < 3 ? -0.8 : e >= 5.25 ? 1.2 : e >= 4.5 ? 0.4 : 0;
      p.day = named.length === g.length && !on ? { play: false, text: 'Not in today’s lineup' } : { play: true, bonus, slot: on ? on.line[id] : null, osp: xw.get(String((on || a).osp)) ?? null, text: `${on ? `Batting ${on.line[id]}, ` : ''}${where}${a.ospName ? `, facing ${a.ospName}${e != null ? ` (${e.toFixed(2)} ERA)` : ''}` : ''}` };
    }
  }
  const api = { D, nfl, wind, mlbDay, mlbIL, apply, status, index, trim, dayKey };
  if (typeof module !== 'undefined') module.exports = api; else root.Feed = api;
})(typeof window === "undefined" ? globalThis : window);
