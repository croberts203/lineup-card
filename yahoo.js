// Turns Yahoo Fantasy API JSON into plain objects. No network code here.
(function (root) {
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  // Yahoo sends records as nested arrays of one-key objects: fold them into one object.
  function merge(x) {
    if (isObj(x)) return x;
    const out = {};
    if (Array.isArray(x)) for (const i of x) Object.assign(out, merge(i));
    return out;
  }
  // Yahoo collections are {"0":{player:..},"1":{player:..},"count":2}
  function coll(o, key) {
    if (!o) return [];
    if (Array.isArray(o)) return o.flatMap(i => coll(i, key));
    if (key in o) return [merge(o[key])];
    return Object.keys(o).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b).map(k => merge(o[k][key]));
  }
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const stats = s => {
    const out = {};
    for (const i of (merge(s).stats || [])) out[i.stat.stat_id] = i.stat.value;
    return out;
  };

  function leagues(json) {
    const out = [];
    for (const u of coll(json.fantasy_content.users, 'user'))
      for (const g of coll(u.games, 'game')) {
        if (g.code !== 'nfl' && g.code !== 'mlb') continue;
        for (const l of coll(g.leagues, 'league'))
          out.push({ key: l.league_key, name: l.name, sport: g.code, season: +l.season, finished: !!+(l.is_finished || 0), drafted: l.draft_status === 'postdraft' });
      }
    return out.sort((a, b) => b.season - a.season);
  }

  function settings(json) {
    const l = merge(json.fantasy_content.league), s = merge(l.settings);
    return {
      key: l.league_key, name: l.name, sport: l.game_code, season: +l.season,
      week: +l.current_week, endWeek: +l.end_week, finished: !!+(l.is_finished || 0), auction: !!+(s.is_auction_draft || 0), before: /^\d+_\d+$/.test(l.renew || '') ? l.renew.replace('_', '.l.') : '',
      scoring: l.game_code === 'nfl' || /point/.test(l.scoring_type) ? 'points' : 'cats',
      playoffTeams: +s.num_playoff_teams || 0, playoffStart: +s.playoff_start_week || 0,
      slots: (s.roster_positions || []).map(r => ({ pos: r.roster_position.position, count: +r.roster_position.count })),
      cats: ((s.stat_categories || {}).stats || []).map(x => x.stat)
        .filter(x => !+(x.is_only_display_stat || 0) && x.enabled !== '0')
        .map(x => ({ id: String(x.stat_id), name: x.display_name, hi: String(x.sort_order) === '1', type: x.position_type }))
    };
  }

  function team(t) {
    const st = t.team_standings || {}, o = st.outcome_totals || {};
    const mgr = t.managers && merge(t.managers[0] && t.managers[0].manager);
    return {
      key: t.team_key, name: t.name, manager: mgr ? mgr.nickname : '',
      mine: !!+(t.is_owned_by_current_login || 0),
      rank: +st.rank || 0, w: num(o.wins), l: num(o.losses), t: num(o.ties),
      pf: num(st.points_for), pa: num(st.points_against)
    };
  }
  const standings = json => coll(merge(merge(json.fantasy_content.league).standings).teams, 'team').map(team);

  function scoreboard(json) {
    const sb = merge(json.fantasy_content.league).scoreboard;
    return coll((sb['0'] || sb).matchups, 'matchup').map(m => ({
      week: +m.week, start: m.week_start, end: m.week_end, status: m.status, playoffs: !!+m.is_playoffs,
      winners: Object.fromEntries((m.stat_winners || []).map(w => [w.stat_winner.stat_id, w.stat_winner.winner_team_key || 'tie'])),
      sides: coll((m['0'] || m).teams, 'team').map(t => ({
        key: t.team_key, name: t.name, pts: num((t.team_points || {}).total),
        yahooProj: t.team_projected_points ? num(t.team_projected_points.total) : null,
        winProb: t.win_probability != null ? +t.win_probability : null,
        left: t.team_remaining_games ? num(t.team_remaining_games.total.remaining_games) : null,
        stats: t.team_stats ? stats(t.team_stats) : {}
      }))
    }));
  }

  function player(p) {
    const sp = p.selected_position ? merge(p.selected_position) : {};
    const po = p.percent_owned ? merge(p.percent_owned) : {};
    return {
      key: p.player_key, name: (p.name || {}).full, team: (p.editorial_team_abbr || '').toUpperCase(),
      pos: p.display_position, elig: (p.eligible_positions || []).map(e => e.position),
      type: p.position_type, status: p.status || '', note: p.injury_note || '',
      bye: +((p.bye_weeks || {}).week) || 0, slot: sp.position || '',
      owned: po.value != null ? +po.value : null, ownedUp: po.delta != null ? num(po.delta) : 0,
      adp: p.draft_analysis ? num(merge(p.draft_analysis).average_pick) || null : null, avgCost: p.draft_analysis ? num(merge(p.draft_analysis).average_cost) || null : null,
      stats: p.player_stats ? stats(p.player_stats) : null,
      pts: p.player_points ? num(merge(p.player_points).total) : null
    };
  }
  function roster(json) {
    const r = merge(json.fantasy_content.team).roster;
    return coll((r['0'] || r).players, 'player').map(player);
  }
  const players = json => coll(merge(json.fantasy_content.league).players, 'player').map(player);

  const draft = json => coll(merge(json.fantasy_content.league).draft_results, 'draft_result').filter(d => d.player_key).map(d => ({ pick: +d.pick, team: d.team_key, key: d.player_key, cost: d.cost != null && d.cost !== '' ? +d.cost : null }));
  const api = { draft, merge, coll, leagues, settings, standings, scoreboard, roster, players };
  if (typeof module !== 'undefined') module.exports = api; else root.Yahoo = api;
})(this);
