{
const $ = id => document.getElementById(id), E = Engine;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const mem = { get: k => { try { return localStorage.getItem('lineupcard.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('lineupcard.' + k, v); } catch {} } };
const TABS = [['today', 'Today'], ['lineup', 'Lineup'], ['waivers', 'Waivers'], ['trade', 'Trade'], ['teams', 'Teams'], ['draft', 'Draft']];
const REAL0 = s => s === 'mlb' ? { name: 'My league', teams: ['My team', ...Array.from({ length: 11 }, (_, i) => 'Team ' + (i + 2))], own: {}, opp: 0 } : ({ name: 'My league', teams: ['My team', ...Array.from({ length: 11 }, (_, i) => 'Team ' + (i + 2))], own: {}, ppr: 0.5, opp: 1 });
const reals = {}; let find = ''; const isReal = () => !Live.signedIn() && !!reals[sport];
let sport = mem.get('sport') === 'mlb' ? 'mlb' : 'nfl', data = {}, list = [], pos = 'All', span = 'proj', partner = null, give = new Set(), get = new Set(), message = '', busy = false;
const samples = {}; const sample = s => samples[s] ??= Sample[s]();
const tab = () => TABS.some(t => t[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'today';
const D = () => data[sport], LG = () => D().league, pts = () => LG().scoring === 'points';
const me = () => D().teams.find(t => t.mine);
const mu = () => D().matchups.find(m => m.sides.some(s => s.key === me().key));
const opp = () => { const m = mu(); return m && D().teams.find(t => t.key === m.sides.find(s => s.key !== me().key).key); };
const slot = s => s === 'W/R/T' ? 'Flex' : esc(s);
const f1 = n => (Math.round(n * 10) / 10).toFixed(1), sg = n => (n >= 0.05 ? '+' : n <= -0.05 ? '−' : '') + Math.abs(n).toFixed(1);
const st = p => p.status ? `<span class="st">${esc(p.status)}</span>` : p.bye && p.bye === LG().week ? '<span class="st">Bye</span>' : '';
const line = p => pts() ? '' : p.type === 'P' ? `${esc(p.stats['26'])} ERA, ${esc(p.stats['42'])} K, ${esc(p.stats['28'])} W, ${esc(p.stats['32'])} SV` : `${esc(p.stats['3'])}, ${esc(p.stats['12'])} HR, ${esc(p.stats['13'])} RBI, ${esc(p.stats['16'])} SB`;
const thru = () => LG().sport === 'nfl' ? `week ${D().file.through}` : new Date(D().file.through + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }), ended = () => D().real && LG().sport === 'mlb' && Real.over(D().file);
const vs = p => p.opp ? ` ${String(p.opp).startsWith('@') ? 'at ' + esc(p.opp.slice(1)) : 'vs ' + esc(p.opp)}` : '';
const sub = p => `<small>${esc(p.team)} ${esc(p.pos)}${vs(p)}${p.note ? ', ' + esc(p.note) : ''}${p.practice && p.status ? `, ${{ F: 'full', L: 'limited', N: 'no' }[p.practice]} practice` : ''}${pts() ? '' : '<br>' + line(p)}${p.day ? `<br><b>${esc(p.day.text)}</b>` : ''}</small>`;
const why = p => p && p.why && p.why.length ? `<small class="why">${p.why.map(esc).join('. ')}</small>` : '';
const chips = zs => `<span class="chips">${LG().cats.map(c => [c, zs(c)]).filter(x => Math.abs(x[1]) >= 0.4).sort((a, b) => b[1] - a[1]).map(([c, d]) => `<span class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? 'Helps' : 'Hurts'} ${esc(c.name)}</span>`).join('')}</span>`;

const memo = new WeakMap(), daily = () => { const d = D(); if (!memo.has(d)) memo.set(d, { moves: E.movers(me(), d.teams, d.agents, d.league), trades: E.leagueTrades(me(), d.teams, d.league), needs: E.needs(d.teams.filter(t => t.roster && t.roster.length), d.league), odds: E.playoffOdds(d.teams, d.ahead || [], d.league) }); return memo.get(d); };
const tr = p => { if (p.snap != null) return p.lift > 1 || p.snap >= 0.1 ? ' <span class="good">Bigger role</span>' : p.snap <= -0.1 ? ' <span class="bad">Smaller role</span>' : ''; const m = pts() ? 2 : 2.5; return p.trend > m ? ' <span class="good">Rising</span>' : p.trend < -m ? ' <span class="bad">Cooling</span>' : ''; };
const form = p => pts() ? `${f1(p.seasonAvg + p.trend)} a game lately, ${f1(p.seasonAvg)} for the season` : `Last 30 days: ${p.type === 'P' ? `${esc(p.recentStats['26'])} ERA, ${esc(p.recentStats['42'])} K` : `${esc(p.recentStats['3'])}, ${esc(p.recentStats['12'])} HR, ${esc(p.recentStats['16'])} SB`}. Season: ${p.type === 'P' ? `${esc(p.stats['26'])} ERA, ${esc(p.stats['42'])} K` : `${esc(p.stats['3'])}, ${esc(p.stats['12'])} HR, ${esc(p.stats['16'])} SB`}`;
// Everyone whose job grew because a teammate is hurt, and every injury that touches your matchup.
function owner(p) { const t = D().teams.find(t => t.roster && t.roster.some(x => x.key === p.key)); return t ? (t.mine ? 'Yours' : t.name) : 'Free agent'; }
function injuries() {
  if (!LG().real && !D().live) return '';
  const all = D().everyone || [...D().teams.flatMap(t => t.roster || []), ...D().agents], up = all.filter(p => p.lift >= 1 && p.base + p.lift >= 7).sort((a, b) => b.base + b.lift - a.base - a.lift).slice(0, 8);
  const hurt = r => (r || []).filter(p => p.status && !/^Q$/.test(p.status) || p.status === 'Q').sort((a, b) => b.base - a.base), mineH = hurt(me().roster), o = opp(), oppH = o ? hurt(o.roster) : [];
  const row = (p, right) => `<div class="row"><b>${esc(E.mainPos(p))}</b><span>${esc(p.name)}${st(p)}${sub(p)}${right ? `<small class="why">${right}</small>` : ''}</span><span></span></div>`;
  const odds = p => LG().sport !== 'nfl' ? '' : E.isOut(p) ? 'Won’t play' : `Plays about ${Math.round(E.playOdds(p) * 100)}% of the time`;
  return `${up.length ? `<section><div class="w"><h2>Next man up</h2><p>A teammate ahead of them is out or may sit. When a lead running back misses, his backup scores about 6 points more than usual. This is the strongest pickup signal in five seasons of games.</p>${up.map(p => `<div class="row"><b>${esc(E.mainPos(p))}</b><span>${esc(p.name)}${st(p)}<small>${esc(p.team)}${vs(p)}. ${esc(p.liftWhy)}</small></span><span class="n good">${f1(p.proj)}<small class="${owner(p) === 'Free agent' ? 'good' : ''}">${esc(owner(p))}</small></span></div>`).join('')}</div></section>` : ''}
  ${mineH.length + oppH.length ? `<section><div class="w two wide"><div><h2>Your injuries</h2>${mineH.map(p => row(p, odds(p))).join('') || '<p>Nobody on your team is listed.</p>'}</div>${o ? `<div><h2>${esc(o.name)}’s injuries</h2>${oppH.map(p => row(p, odds(p))).join('') || '<p>Nobody is listed.</p>'}</div>` : ''}</div></section>` : ''}`;
}
// ---- move scores
const tone = p => { const x = Score.n(p); return x >= 55 ? 'good' : x < 45 ? 'bad' : ''; };
const sco = p => `<span class="n sco ${tone(p)}">${Score.n(p)}<small>${Score.word(p)}</small></span>`;
const says = b => { const f = b.votes.filter(v => v.x > 0).slice(0, 3).map(v => v.name.toLowerCase()), g = b.votes.filter(v => v.x < 0).slice(0, 2).map(v => v.name.toLowerCase()); const t = [f.length ? 'For: ' + f.join(', ') : '', g.length ? 'Against: ' + g.join(', ') : ''].filter(Boolean).join('. '); return t ? `<small class="why">${esc(t)}</small>` : ''; };
const tscore = (gain, k) => Score.n(Score.swap(gain, k, LG()));
// Pairs each player going in with the one he most likely replaces.
function swaps(mv) {
  const out = [...mv.sit]; return mv.start.map(p => { const a = out.filter(q => q.elig.some(e => e !== 'BN' && p.elig.includes(e))), q = a.find(q => E.mainPos(q) === E.mainPos(p)) || a[0] || out[0]; if (q) out.splice(out.indexOf(q), 1); return { p, q, b: q ? Score.beats(p, q, LG(), 'week') : null }; });
}
// The best lineup, minus any change that scores under 50: points say yes there, but the rest of the evidence says no.
function plan(r) {
  const mv = E.moves(r, LG()); for (const x of swaps(mv)) { const at = mv.best.lineup.find(y => y.p === x.p); if (!x.b || x.b.p >= 0.5 || !at || !x.q.elig.includes(at.slot) || x.q.proj == null || !E.playOdds(x.q)) continue; at.p = x.q; if (pts()) mv.best.total += (x.q.proj || 0) - (x.p.proj || 0); mv.start = mv.start.filter(p => p !== x.p); mv.sit = mv.sit.filter(p => p !== x.q); }
  return mv;
}
const when = t => t ? new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'not loaded';
function report() {
  const { moves: v, trades: ts } = daily(), day = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }), u = pts() ? ' points a week' : '';
  const r = (p, extra, right) => `<div class="row"><b>${esc(E.mainPos(p))}</b><span>${esc(p.name)}${st(p)}${extra ? ` <span class="dim">${extra}</span>` : ''}<small>${form(p)}</small></span><span class="n ${p.trend > 0 ? 'good' : 'bad'}">${sg(p.trend)}<small>${right || ''}</small></span></div>`;
  return injuries() + `<section><div class="w"><h2>${ended() ? 'Who finished the season strong' : `On the rise, ${esc(day)}`}</h2><p>${ended() ? 'The season is over, so these compare the last 30 days with the full year. ' : ''}The most useful free agents who are also trending up. ${LG().real ? 'Trending means more playing time or a bigger job, which lasts better than a hot streak.' : 'Streaks fade, so the order favors season-long production.'}${unset()}</p>${v.rising.map(p => r(p, '', p.owned != null ? `${p.owned}% rostered${p.ownedUp ? `, ${p.ownedUp > 0 ? 'up' : 'down'} ${Math.abs(p.ownedUp)}` : ''}` : '')).join('') || '<p>No free agent is trending up today.</p>'}</div></section>
  <section><div class="w"><h2>${ended() ? 'Trades to consider' : 'Trades to offer today'}</h2><p>Swaps across the whole league that improve both lineups, so the other manager has a reason to say yes.${LG().sport === 'nfl' && LG().week >= 13 ? ' Check your trade deadline: most leagues close trades by now.' : ''}</p>${ts.map((x, i) => `<div class="row"><b>${i + 1}</b><span>Give ${esc(x.g.name)} (${esc(x.g.pos)}), get ${esc(x.t.name)} (${esc(x.t.pos)})<small>${esc(x.team.name)}. You ${sg(x.me)}, them ${sg(x.them)}${u}<br>Success score: ${tscore(x.me, 2)} for you, ${tscore(x.them, 2)} for them</small></span><button data-idea="${esc(x.g.key)}|${esc(x.t.key)}|${esc(x.team.key)}">Check</button></div>`).join('') || '<p>No one-for-one trade helps both sides today.</p>'}</div></section>
  <section><div class="w two wide"><div><h2>Trade for them now</h2><p>Good players in a cold stretch. Most drift back toward their season average.</p>${v.buyLow.map(x => r(x.p, esc(x.team.name))).join('') || '<p>Nobody fits today.</p>'}</div><div><h2>Offer yours while hot</h2><p>Your players running above their usual level, which rarely lasts.</p>${v.sellHigh.map(p => r(p)).join('') || '<p>Nobody fits today.</p>'}</div></div></section>`;
}
// ---- today
function field(w, a, b) {
  const x = Math.min(97, Math.max(3, w * 100)), yd = [10, 20, 30, 40, 50, 40, 30, 20, 10];
  return `<div class="turf" role="img" aria-label="${Math.round(w * 100)} percent chance to win"><div class="ez"><span>${esc(a.slice(0, 17))}</span></div><div class="yd">${yd.map((n, i) => `<i style="left:${(i + 1) * 10}%"></i>${i % 2 ? `<em style="left:${(i + 1) * 10}%">${n}</em>` : ''}`).join('')}
  <svg class="ball" style="left:${x}%" width="74" height="50" viewBox="0 0 74 50"><path d="M3 25Q37-17 71 25Q37 67 3 25Z" fill="#7a3b16" stroke="#fff" stroke-width="2"/><path d="M15 14v22M59 14v22" stroke="#fff" stroke-width="4"/><path d="M26 25h22M30 20v10M37 20v10M44 20v10" stroke="#fff" stroke-width="2.5"/></svg></div><div class="ez"><span>${esc(b.slice(0, 17))}</span></div></div>`;
}
// A category is "in play" when a good day or two could flip it.
function close(c, a, b) {
  const x = E.num(a), y = E.num(b), g = Math.abs(x - y);
  if (/ERA|WHIP|K\/9|BB\/9/.test(c.name)) return g / Math.max(x, y, 0.01) <= 0.08;
  if (/AVG|OBP|SLG|OPS|%/.test(c.name)) return g / Math.max(x, y, 0.001) <= 0.04;
  return g <= Math.max(2, 0.12 * Math.max(x, y));
}
function next() {
  const mv = plan(me().roster), sw = swaps(mv)[0];
  const top = E.waivers(me().roster, D().agents, LG(), pts() ? 'proj' : 'base')[0], tb = top && pts() && !top.over ? null : top && (top.over || top.drop) ? Score.beats(top.p, top.over || top.drop, LG(), pts() ? 'week' : 'season') : null, fix = mv.best.total - E.current(me().roster, LG()).total;
  return `<section><div class="w"><h2>Do this next</h2><div class="todo">
    <a href="#lineup"><span class="big">${mv.start.length ? `Start ${esc(mv.start[0].name)}` : 'Your lineup is set'}</span>${mv.start.length ? `${mv.sit.length ? `Sit ${esc(mv.sit[0].name)}${mv.sit[0].status ? ' (' + esc(mv.sit[0].status) + ')' : ''}. ` : ''}${sw && sw.b ? `Success score ${Score.n(sw.b.p)}. ` : ''}${pts() ? `Fixing your lineup is worth ${f1(fix)} points this week.` : ''}` : 'No bench player beats a starter right now.'}</a>
    <a href="#waivers"><span class="big">${top && top.gain > 0.05 ? `Pick up ${esc(top.p.name)}` : 'No pickup needed'}</span>${top && top.gain > 0.05 ? `${esc(top.p.team)} ${esc(top.p.pos)}. ${pts() ? `Adds ${f1(top.gain)} points to your best lineup.` : 'The best available upgrade for your roster.'}${tb ? ` Success score ${Score.n(tb.p)}.` : ''}` : 'Nobody available improves your lineup this week.'}</a></div></div></section>`;
}
function today() {
  const m = mu(), o = opp();
  if (D().real && !me().roster.length) return start();
  if (D().real && (!m || !o)) return (ended() ? '' : next()) + report();
  if (!m || !o) return next() + report() + `<section class="w"><h2>No matchup this week</h2><p>Your league has no game scheduled for you in week ${LG().week}.</p></section>`;
  const A = m.sides.find(s => s.key === me().key), B = m.sides.find(s => s !== A), mv = plan(me().roster), todo = next();
  if (!pts()) {
    const cs = LG().cats, cell = (s, o2, c) => `<td class="${m.winners[c.id] === s.key ? 'win' : ''}">${esc(s.stats[c.id] || '–')}</td>`;
    const lead = c => m.winners[c.id] === A.key ? 'You lead' : m.winners[c.id] === B.key ? 'You trail' : 'Tied';
    const live = cs.filter(c => A.stats[c.id] !== undefined && close(c, A.stats[c.id], B.stats[c.id])), n = live.filter(c => m.winners[c.id] !== A.key);
    return `<div class="hero"><div class="w"><div class="scroll"><table class="ls"><thead><tr><th class="name">Week ${m.week}</th>${cs.map(c => `<th>${esc(c.name)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${[[A, B], [B, A]].map(([s, t]) => `<tr><th class="name">${esc(s.name)}</th>${cs.map(c => cell(s, t, c)).join('')}<td class="tot">${s.pts}</td></tr>`).join('')}</tbody></table></div>
    <p class="say">You are ${A.pts > B.pts ? 'ahead' : A.pts < B.pts ? 'behind' : 'level'}, ${A.pts} to ${B.pts}.${n.length ? ` ${n.map(c => esc(c.name)).join(', ')} ${n.length > 1 ? 'are' : 'is'} still within reach.` : ''}${A.left != null ? ` Games left: you ${A.left}, them ${B.left}.` : ''}</p></div></div>${todo}${report()}
    <section><div class="w"><h2>Categories that could still flip</h2>${live.map(c => `<div class="row"><b>${esc(c.name)}</b><span class="${m.winners[c.id] === A.key ? 'good' : m.winners[c.id] === B.key ? 'bad' : ''}">${lead(c)}</span><span class="n">${esc(A.stats[c.id])} to ${esc(B.stats[c.id])}</span></div>`).join('') || '<p>Every category has a clear leader.</p>'}</div></section>`;
  }
  const ca = E.current(me().roster, LG()), cb = E.current(o.roster, LG()), w = E.winChance(ca.players, cb.players), wb = E.winChance(mv.best.lineup.map(x => x.p).filter(Boolean), cb.players), P = Math.round(w.p * 100);
  const slots = E.starters(LG()), side = r => { const l = r.slice(); return slots.map(s => { const i = l.findIndex(p => p.slot === s); return i < 0 ? null : l.splice(i, 1)[0]; }); }, a = side(me().roster), b = side(o.roster);
  const v = p => p ? f1(p.locked ? p.weekPts : p.proj) : '0.0';
  return `<div class="hero"><div class="w"><div class="sc"><div><b>${esc(A.name)}</b><span class="big">${f1(A.pts)}</span><br>projected ${f1(w.me)}</div><div>Week ${m.week}</div><div><b>${esc(B.name)}</b><span class="big">${f1(B.pts)}</span><br>projected ${f1(w.opp)}</div></div>
  ${field(w.p, A.name, B.name)}<p class="say">You have a ${P}% chance to win with the lineup you have set${wb.p - w.p > 0.015 ? `, and ${Math.round(wb.p * 100)}% with your best one` : ''}.</p></div></div>${todo}${report()}
  <section><div class="w"><h2>Spot by spot</h2>${slots.map((s, i) => `<div class="vs"><span>${a[i] ? esc(a[i].name) + st(a[i]) : 'Empty'}</span><b>${v(a[i])}</b><span>${slot(s)}</span><b>${v(b[i])}</b><span>${b[i] ? esc(b[i].name) + st(b[i]) : 'Empty'}</span></div>`).join('')}</div></section>`;
}
// Real players, nothing entered yet.
function start() { return `<section><div class="w"><h2>Add your players to begin</h2><p>${LG().sport === 'nfl' ? `Real NFL players, with stats through week ${D().file.through} of ${D().file.season}. Add your roster and you get your best lineup, pickups and trades for week ${LG().week}.` : `Real MLB players, with stats through ${thru()}. ${ended() ? `The ${D().file.season} season is over, so the Draft tab is the useful one now. Add your roster if you want to compare keepers or plan trades.` : 'Add your roster and you get your best lineup, pickups and trades.'}`} Add the other teams too, and every tab works for the whole league.</p>${finder()}</div></section>`; }
// ---- lineup
function lineup() {
  const r = me().roster, mv = plan(r), cur = E.current(r, LG()).total, inn = new Set(mv.start), sws = swaps(mv), bench = r.filter(p => !p.locked && !E.inReserve(p) && !mv.best.lineup.some(x => x.p === p)),
    next1 = (p, s) => { if (p.locked) return ''; const q = bench.filter(q => q.elig.includes(s) && q.proj != null && (!pts() || q.proj > 0)).sort((a, b) => b.proj - a.proj)[0]; if (!q) return ''; const b = Score.beats(p, q, LG(), 'week'); return `<small>${b.p < 0.55 ? `Close call with ${esc(q.name)} (${Score.n(b.p)})` : `${Score.n(b.p)} over ${esc(q.name)}`}</small>`; }, used = new Set(mv.best.lineup.map(x => x.p));
  const n = p => pts() ? f1(p.locked ? p.weekPts : p.proj || 0) : '';
  if (D().real && !r.length) return start() + advice();
  return `<section><div class="w"><h2>${mv.start.length ? `${mv.start.length} ${mv.start.length > 1 ? 'changes make' : 'change makes'} this your best lineup` : D().real ? (pts() ? `Your best lineup for week ${LG().week}` : 'Your best lineup') : 'Your best lineup is already set'}</h2>
  <p>${pts() ? `Projected ${f1(mv.best.total)} points.${mv.start.length ? ` The lineup you have now projects ${f1(cur)}.` : ''}` : 'Ranked by how much each player helps across all your league’s categories.'} ${mv.sit.length ? `Take out ${mv.sit.map(p => esc(p.name)).join(' and ')}.` : ''}${mv.start.length ? ' Yahoo gives outside apps view-only access, so make the changes in the Yahoo app.' : ''}</p>
  ${sws.length ? `<div class="chg">${sws.map(x => `<div class="row"><b>${slot((mv.best.lineup.find(y => y.p === x.p) || {}).slot)}</b><span>${x.q ? `Start ${esc(x.p.name)} over ${esc(x.q.name)}` : `Start ${esc(x.p.name)} in the empty spot`}${x.b ? says(x.b) : ''}</span>${sco(x.b ? x.b.p : 0.99)}</div>`).join('')}</div><p class="dim">The score is the chance the move works: how often the player going in should outdo the one coming out. <button data-go="advice">See the weights</button></p>` : ''}
  ${mv.best.lineup.map(({ slot: s, p }) => `<div class="row"><b>${slot(s)}</b>${p ? `<span>${esc(p.name)}${st(p)}${inn.has(p) ? ' <span class="good">Put in</span>' : ''}${p.locked ? ' <span class="dim">Played</span>' : ''}${sub(p)}${why(p)}${next1(p, s)}</span><span class="n">${n(p)}</span>` : '<span class="bad">Nobody on your roster can play here</span><span></span>'}</div>`).join('')}</div></section>
  <section><div class="w"><h2>Bench</h2>${r.filter(p => !used.has(p)).sort((a, b) => (b.proj ?? -99) - (a.proj ?? -99)).map(p => `<div class="row"><b>${esc(E.inReserve(p) ? p.slot : 'BN')}</b><span>${esc(p.name)}${st(p)}${mv.sit.includes(p) ? ' <span class="bad">Take out</span>' : ''}${sub(p)}${why(p)}</span><span class="n">${n(p)}</span></div>`).join('')}</div></section>` + experts() + advice();
}
// ---- expert rankings
// Trust, out of 100, from public records: 100 for an average of many experts, 90 for a top-10 finish in more than one season
// or contest, 75 for one, 60 for a middle finish or a record they publish themselves, 40 where no public record turned up.
const FP = 'https://www.fantasypros.com/';
const EXP = { nfl: { week: [['FantasyPros consensus', 100, 'Average of 150+ rankers. Picked the better player 64% of the time in this app’s test.', FP + 'nfl/rankings/half-point-ppr-flex.php'], ['Justin Boone, Yahoo', 90, '1st in 2025. Nine top-10 seasons.', 'https://sports.yahoo.com/fantasy/football/'], ['Patrick Thorman, Establish the Run', 90, '2nd in 2025. Nine top-10 seasons.', 'https://establishtherun.com/'], ['Tyler Orginski, FTN', 90, '1st in 2024, 9th in 2025.', 'https://ftnfantasy.com/'], ['Jeff Ratcliffe, FTN', 90, '5th in 2025, and top 10 for drafts over three years.', 'https://ftnfantasy.com/'], ['Jamie Calandro, RotoBaller', 75, '3rd in 2025, best at quarterback.', 'https://www.rotoballer.com/'], ['Christopher Gimino, RotoGrinders', 75, '4th in 2025, best at tight end.', 'https://rotogrinders.com/'], ['Dalton Del Don, The Deep Shot', 75, '6th in 2025.', ''], ['Kevin Hanson, EDSFootball', 75, '7th in 2025.', 'https://www.edsfootball.com/'], ['Rob Waziak, Fantasy Life', 75, '8th in 2025.', 'https://www.fantasylife.com/'], ['Nick Zylak, Fantasy Football Advice', 75, '10th in 2025.', ''], ['ESPN, CBS, NFL.com and other columns', 40, 'Useful for news. No top-10 finish found.', ''], ['Reddit, YouTube and social posts', 40, 'No record to check.', '']],
    draft: [['FantasyPros consensus', 100, 'Average of the experts.', FP + 'nfl/rankings/half-point-ppr-cheatsheets.php'], ['Jody Smith, Draft Sharks', 90, '1st over 2023 to 2025.', 'https://www.draftsharks.com/'], ['Sean Koerner, Action Network', 90, '2nd over 2023 to 2025.', 'https://www.actionnetwork.com/'], ['Seth Miller, Crossroads', 75, '1st in 2025.', '']] },
  mlb: { week: [['Pitcher List daily streamers', 60, 'Pitching. Ranks every starter for the next three days and posts its own win-loss record.', 'https://pitcherlist.com/category/fantasy/sp-streamers/'], ['FantasyPros two-start pitchers and hitter planner', 40, 'Pitching and hitting. No accuracy record found.', FP + 'content/streamers-mlb/'], ['FantasyPros closer rankings', 40, 'Saves. No accuracy record found.', FP + 'mlb/'], ['RotoBaller, Razzball and ESPN daily notes', 40, 'Pitching and hitting. No accuracy record found for daily picks.', 'https://www.rotoballer.com/']],
    draft: [['FantasyPros Zeile consensus', 100, 'Average of the projection systems. 1st in 2025, 2nd in 2024.', FP + 'mlb/projections/'], ['ATC, by Ariel Cohen', 90, '2nd in 2025. His own rankings were 1st in 2025.', 'https://www.fangraphs.com/projections?type=atc'], ['THE BAT X, by Derek Carty', 90, '1st in 2024. THE BAT was 3rd in 2025.', 'https://www.fangraphs.com/projections?type=thebatx'], ['Depth Charts, FanGraphs', 60, '4th in 2025.', 'https://www.fangraphs.com/projections?type=fangraphsdc'], ['Razzball', 60, '5th in 2025.', 'https://razzball.com/'], ['Steamer', 60, '7th in 2025.', 'https://www.fangraphs.com/projections?type=steamer']] } };
const wt = (name, v, note, u) => `<div class="wt"><span>${u ? `<a href="${u}">${esc(name)}</a>` : `<b>${esc(name)}</b>`}<br><small>${esc(note)}</small></span><span>${v}</span><i style="--v:${v}%"></i></div>`;
const leaders = l => l.map(([n, v, w, u]) => wt(n, v, w, u)).join('');
// The weights behind every score, and what happened when they were tested.
function advice() {
  const nfl = LG().sport === 'nfl', on = LG().experts, sets = nfl ? [[on ? 'startX' : 'start', 'Who to start'], ['keep', 'Pickups and trades, rest of season']] : [['hitDay', 'Hitters, one game'], ['pitchDay', 'Pitchers, one start'], ['hitMonth', 'Hitters, next month'], ['pitchMonth', 'Pitchers, next month']];
  const one = ([k, t]) => { const T = Score.TEST[k]; return `<div><h3>${t}</h3>${Score.S[k].map(([, n, , p, , d]) => wt(n, p, d)).join('')}<p class="dim" style="margin-top:10px">Checked on ${T.n}: right ${T.all}% of the time overall. ${T.rows.map(([a, b]) => `Scores of ${a} came true ${b}%`).join('. ')}.</p></div>`; };
  return `<section id="advice"><div class="w"><h2>Advice, and how much each kind counts</h2><p>Every kind of advice was tested on real games, and its weight is what it earned. Weights add up to 100. A success score of 65 means moves like that one worked about 65 times in 100. ${nfl ? (on ? '' : 'Expert rankings take 61 of the 100 once you add them above.') : 'One day of hitting is close to a coin flip, so few hitters score above 60 for a single game.'}</p>
  <div class="two wide">${sets.map(one).join('')}</div>
  <h3>Tested and given nothing</h3><p>${nfl ? 'Hot and cold streaks picked the better of two similar players 50.5% of the time, no better than a guess. Last season alone and last week’s change in playing time added nothing once the rest was counted.' : 'For one game, a hitter’s last 30 days, his home park and his team’s runs added nothing. For pitchers, swing-and-miss rate added nothing once strikeouts were counted.'}</p>
  <h3>Whose advice to trust</h3><p>Out of 100, from public accuracy records. An average of many experts gets 100, because it beats nearly every single one. 90 means a top finish more than once, 75 means once, 60 means a middling or self-kept record, and 40 means no record turned up.</p>
  <div class="two wide"><div><h3>${nfl ? 'Week to week' : 'Day to day'}</h3>${leaders(EXP[LG().sport].week)}</div><div><h3>For the draft</h3>${leaders(EXP[LG().sport].draft)}</div></div><p class="dim">Football and draft accuracy as measured by FantasyPros.</p></div></section>`;
}
let src = 0;
let paste = '', pasteNote = '';
const saveExp = () => { if (D().real) { reals[sport].experts = LGX; rebuild(); } else { LG().experts = LGX && LGX.ranks; mem.set('experts.' + sport, JSON.stringify(LGX)); if (D().live) Live.reproject(D()); } };
let LGX = null;
function experts() {
  if (LG().sport !== 'nfl' || (!D().real && !D().live)) return '';
  const x = D().real ? reals.nfl.experts : LGX, on = LG().experts, n = on ? Object.keys(on).length : 0;
  return `<section id="experts"><div class="w"><h2>${on ? `Using expert rankings for ${n} players` : 'Add expert rankings for better picks'}</h2><p>On 2026 games, expert consensus picked the better of two players 64.0% of the time, this app’s formula 62.5% and season averages 60.8%. Copy a week ${LG().week} ranking from any site and paste it here. Add as many as you like: each counts by its trust weight. One position at a time is fine.</p>
  ${x && x.srcs ? `<p>Added: ${Object.values(x.srcs).map(s => `${esc(s.name)} (weight ${s.w})`).join(', ')}.</p>` : ''}
  <div class="ctl"><label>Whose ranking <select id="src">${EXP.nfl.week.map((e, i) => `<option value="${i}" ${i === src ? 'selected' : ''}>${esc(e[0])}, ${e[1]}</option>`).join('')}</select></label></div>
  <label class="find">Paste a ranking <textarea id="paste" rows="4" placeholder="1 Josh Allen BUF&#10;2 Lamar Jackson BAL">${esc(paste)}</textarea></label><div class="ctl"><button id="useexp">Use this ranking</button>${on ? '<button id="clearexp">Remove expert rankings</button>' : ''}<span role="status">${esc(pasteNote)}</span></div></div></section>`;
}
// ---- waivers
function waivers() {
  const fld = pts() ? span : 'base', groups = ['All', ...(LG().sport === 'nfl' ? ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] : ['C', '1B', '2B', '3B', 'SS', 'OF', 'SP', 'RP'])];
  const ws = E.waivers(me().roster, D().agents, LG(), fld).filter(w => pos === 'All' || w.p.elig.includes(pos) || w.p.pos.split(',').includes(pos)).slice(0, 15);
  return `<section><div class="w"><h2>Pickups that help you most</h2><p>Each player is tested in your own best lineup, so a big name at a spot you already fill ranks low. The score is the chance he outdoes the player he replaces.${unset()}</p>
  <div class="ctl"><label>Position <select id="pos">${groups.map(g => `<option ${g === pos ? 'selected' : ''}>${g}</option>`).join('')}</select></label>${pts() ? `<button data-span="proj" aria-pressed="${span === 'proj'}">This week</button><button data-span="base" aria-pressed="${span === 'base'}">Rest of season</button>` : ''}</div>
  ${ws.map(w => { const q = w.gain > 0.05 ? w.over || w.drop : w.drop, empty = pts() && w.gain > 0.05 && !w.over, b = empty ? { p: 0.99 * E.playOdds(w.p), votes: [] } : q ? Score.beats(w.p, q, LG(), pts() && span === 'proj' ? 'week' : 'season') : null; return `<div class="row"><b>${esc(w.p.pos.split(',')[0])}</b><span>${esc(w.p.name)}${st(w.p)}${tr(w.p)}${sub(w.p)}${why(w.p)}${w.gain > 0.05 && w.drop ? `<small>${w.over && w.over !== w.drop ? `Starts over ${esc(w.over.name)}. ` : empty ? 'Fills an empty spot. ' : ''}Drop ${esc(w.drop.name)}. ${pts() ? sg(w.gain) + ' points a week' : ''}</small>` : q ? `<small>For your bench, over ${esc(q.name)}</small>` : ''}${b ? says(b) : ''}${w.p.owned != null ? `<small>${w.p.owned}% rostered</small>` : ''}${!pts() && w.gain > 0.05 && w.drop ? chips(c => (w.p.z[c.id] || 0) - (w.p.type === w.drop.type ? w.drop.z[c.id] || 0 : 0)) : ''}</span>${b ? sco(b.p) : `<span class="n good">${sg(w.gain)}</span>`}</div>`; }).join('') || '<p>Nobody available at this position.</p>'}
  <p class="dim" style="margin-top:14px">The list runs from most to least help for your lineup, so a sure but small upgrade can sit below a bigger gamble. <button data-go="advice">See the weights</button></p></div></section>`;
}
// ---- trade
function trade() {
  const others = D().teams.filter(t => !t.mine), t = others.find(x => x.key === partner) || opp() || others[0]; partner = t.key;
  const pick = `<div class="ctl"><label>Trade with <select id="partner">${others.map(o => `<option value="${esc(o.key)}" ${o === t ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>${give.size + get.size ? '<button id="clear">Clear</button>' : ''}</div>`;
  const g = me().roster.filter(p => give.has(p.key)), h = t.roster.filter(p => get.has(p.key)), r = g.length || h.length ? E.trade(me().roster, t.roster, g, h, LG()) : null, u = pts() ? ' points a week' : '';
  const word = x => x > 0.25 ? 'good' : x < -0.25 ? 'bad' : '';
  const say = r && (r.me > 0.25 ? r.them > 0.25 ? 'Good for both teams' : r.them < -0.25 ? 'Good for you, hard for them to accept' : 'Good for you, about even for them' : r.me < -0.25 ? 'This hurts your team' : 'About even for you');
  const col = (ps, set, k) => [...ps].filter(p => !E.inReserve(p)).sort((a, b) => b.base - a.base).map(p => `<label class="pl"><input type="checkbox" data-${k}="${esc(p.key)}" ${set.has(p.key) ? 'checked' : ''}><span>${esc(p.name)}${st(p)}${tr(p)}<small>${esc(p.pos)}${pts() ? ', ' + f1(p.base) + ' a week' : '<br>' + line(p)}</small></span></label>`).join('');
  const ideas = r ? [] : E.findTrades(me().roster, t.roster, LG()).slice(0, 3), packs = r ? [] : packsFor(t);
  return `<section><div class="w"><h2>Trade checker</h2>${pick}<div class="verdict" aria-live="polite">${r ? `<span class="big">${say}</span><p>Your best lineup: <span class="${word(r.me)}">${sg(r.me)}${u}</span>. Theirs: <span class="${word(r.them)}">${sg(r.them)}${u}</span>.</p><p><b>Success score: ${tscore(r.me, g.length + h.length)} for you, ${tscore(r.them, g.length + h.length)} for them.</b> That is the chance each side’s lineup is better for the rest of the season. An offer that scores above 50 for them is one they have a reason to accept.${h.length > g.length ? ` You would need to drop ${h.length - g.length}.` : ''}</p>${r.cats ? chips(c => r.cats.find(x => x.id === c.id).d) : ''}`
    : `<span class="big">${ideas.length + packs.length ? 'Trades that help both teams' : 'No easy trade with this team'}</span>${ideas.map((x, i) => `<div class="row"><b>${i + 1}</b><span>Give ${esc(x.g.name)} (${esc(x.g.pos)}), get ${esc(x.t.name)} (${esc(x.t.pos)})<small>You ${sg(x.me)}, them ${sg(x.them)}${u}. Success score ${tscore(x.me, 2)} and ${tscore(x.them, 2)}</small></span><button data-idea="${esc(x.g.key)}|${esc(x.t.key)}">Check</button></div>`).join('') + packs.map((x, i) => `<div class="row"><b>${ideas.length + i + 1}</b><span>Give ${x.give.map(p => esc(p.name) + ' (' + esc(p.pos) + ')').join(' and ')}, get ${x.get.map(p => esc(p.name) + ' (' + esc(p.pos) + ')').join(' and ')}<small>You ${sg(x.me)}, them ${sg(x.them)}${u}. Success score ${tscore(x.me, 3)} and ${tscore(x.them, 3)}</small></span><button data-idea="${esc(x.give.map(p => p.key).join(','))}|${esc(x.get.map(p => p.key).join(','))}">Check</button></div>`).join('') || '<p>No one-for-one or two-for-one trade improves both lineups. Pick players below to test your own.</p>'}`}</div>
  <div class="two"><div><h2>You give</h2>${col(me().roster, give, 'give')}</div><div><h2>You get</h2>${col(t.roster, get, 'get')}</div></div></div></section>`;
}
const unset = () => D().real && D().teams.some(t => !t.roster.length) ? ' Anyone you haven’t assigned to a team counts as a free agent.' : '';
const sources = () => !LG().real && !D().live && !D().real ? '' : `<p><b>Where the information comes from</b></p><ul>${(LG().sport === 'nfl' ? [['Stats, snaps, practice reports, schedule', 'nflverse, through week ' + ((D().file || {}).through || LG().week - 1) + ', updated every morning'], ['Injuries and depth charts', 'Sleeper, ' + when(Feed.D.nfl && Feed.D.nfl.at) + ', checked once a day'], ['Wind at kickoff', 'Open-Meteo, ' + when(Feed.D.wind && Feed.D.wind.t)], ['Last-minute inactives', '<a href="https://www.espn.com/nfl/injuries">ESPN’s injury page</a>. Look here right before Thursday, Sunday night and Monday games']] : [['Stats and positions', 'Dugout Nightly, updated weekly'], ['Lineups and starting pitchers', 'MLB, ' + when(Feed.D.mlb && Feed.D.mlb.at)], ['Injured lists', 'MLB, ' + when(Feed.D.il && Feed.D.il.at) + ', checked once a day']]).map(([a, b]) => `<li>${a}: ${b}.</li>`).join('')}</ul>`;
const packsFor = t => { const m = daily(); m.packs ??= {}; return m.packs[t.key] ??= E.packages(me().roster, t.roster, LG()); };
// ---- players: search everyone, see who owns them, and in real-player mode set the owner
function everyone() { const d = D(); return d.everyone ? d.everyone.map(p => ({ p, t: d.teams[d.opts.own[p.key]] })) : [...d.teams.flatMap(t => t.roster.map(p => ({ p, t }))), ...d.agents.map(p => ({ p, t: null }))]; }
const clean = s => String(s).normalize('NFD').replace(/[^\w ]/g, '').toLowerCase();
function results() {
  const q = clean(find).trim(), d = D(); if (!q && !d.real) return '';
  const hit = everyone().filter(x => q ? clean(x.p.name).includes(q) || clean(x.p.team) === q || String(x.p.pos).toLowerCase().split(',').includes(q) : !x.t).sort((a, b) => b.p.base - a.p.base).slice(0, q ? 25 : 12);
  return hit.map(({ p, t }) => `<div class="row"><b>${esc(E.mainPos(p))}</b><span>${esc(p.name)}${st(p)}${tr(p)}${sub(p)}${!p.log && D().real ? `<small>Last 30 days: ${esc(form(p).replace(/^Last 30 days: |\. Season:.*$/g, ''))}</small>` : ''}${p.log ? `<small>Last five weeks: ${p.log.slice(-5).map(x => x == null ? 'out' : x).join(', ')}</small>` : ''}</span>${d.real ? `<select data-owner="${esc(p.key)}" aria-label="Owner of ${esc(p.name)}"><option value="">Free agent</option>${d.teams.map((x, i) => `<option value="${i}" ${x === t ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<span class="n">${pts() ? f1(p.base) : ''}<small>${t ? esc(t.name) : 'Free agent'}</small></span>`}</div>`).join('') || '<p>No player matches. Try a last name, a team abbreviation or a position.</p>';
}
const finder = () => `<label class="find">Find a player <input id="find" type="search" autocomplete="off" placeholder="Name, team or position" value="${esc(find)}"></label><div id="hits">${results()}</div>`;
function rosters(ts) { return `<section><div class="w"><h2>Every roster in the league</h2><p>Open a team to see who it owns. Strong and thin spots compare its starters with the league average.</p>${ts.map(t => { const n = daily().needs.get(t) || [], hi = n.filter(x => x.z > 0.6).slice(0, 2), lo = n.filter(x => x.z < -0.6).slice(-2).reverse(); return `<details data-team="${esc(t.key)}" ${opened.has(t.key) ? 'open' : ''}><summary><b>${esc(t.name)}</b>${t.mine ? ' (you)' : t.manager ? `, ${esc(t.manager)}` : ''}<small>${hi.length ? `<span class="good">Strong at ${hi.map(x => esc(x.s)).join(', ')}</span> ` : ''}${lo.length ? `<span class="bad">Thin at ${lo.map(x => esc(x.s)).join(', ')}</span>` : ''}${hi.length + lo.length ? '' : (t.roster || []).length ? 'Balanced' : 'No players added yet'}${(t.roster || []).filter(p => p.status).length ? ` <span>${t.roster.filter(p => E.isOut(p)).length} out, ${t.roster.filter(p => p.status === 'Q').length} questionable</span>` : ''}</small></summary>${[...(t.roster || [])].sort((a, b) => (E.RESERVE.test(a.slot) - E.RESERVE.test(b.slot)) || b.base - a.base).map(p => `<div class="row"><b>${slot(p.slot || 'BN')}</b><span>${esc(p.name)}${st(p)}${tr(p)}${sub(p)}</span><span class="n">${pts() ? f1(p.base) : ''}</span></div>`).join('')}${t.mine ? '' : `<p style="margin-top:12px"><button data-tradewith="${esc(t.key)}">Trade with this team</button></p>`}</details>`; }).join('')}</div></section>`; }
function setup() {
  const o = reals[sport], sel = (id, l, v, attr = '') => `<select ${id ? `id="${id}"` : ''} ${attr}>${l.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${b}</option>`).join('')}</select>`, cnt = (p, n) => (o.slots && o.slots[p]) ?? n;
  return `<section><div class="w"><h2>League setup</h2><div class="ctl">${LG().sport === 'nfl' ? `<label>Scoring ${sel('ppr', [[0, 'Standard'], [0.5, 'Half point per catch'], [1, 'Full point per catch']], o.ppr)}</label>` : ''}<label>Teams ${sel('nteams', [8, 10, 12, 14].map(n => [n, n]), o.teams.length)}</label>${LG().sport === 'nfl' ? `<label>This week you play ${sel('opp', o.teams.map((t, i) => [i, esc(t)]).slice(1), o.opp)}</label>` : ''}</div>
  <div class="ctl">${(LG().sport === 'nfl' ? [['QB', 1], ['RB', 2], ['WR', 2], ['TE', 1], ['W/R/T', 1], ['K', 1], ['DEF', 1]] : Real.MSLOTS.slice(0, 10)).map(([p, n]) => `<label>${p === 'W/R/T' ? 'Flex' : p} ${sel('', [0, 1, 2, 3, 4, 5, 6].map(x => [x, x]), cnt(p, n), `data-slot="${p}"`)}</label>`).join('')}</div>
  ${LG().sport === 'mlb' ? `<fieldset class="cats"><legend>Categories</legend>${Real.CATS.map(c => `<label><input type="checkbox" data-cat="${c.name}" ${LG().cats.some(x => x.name === c.name) ? 'checked' : ''}> ${c.name}</label>`).join('')}</fieldset>` : ''}
  <div class="names">${o.teams.map((t, i) => `<label>${i ? 'Team ' + (i + 1) : 'You'} <input data-rename="${i}" maxlength="30" value="${esc(t)}"></label>`).join('')}</div></div></section>`;
}
// ---- teams
function teams() {
  const ts = [...D().teams].sort((a, b) => a.rank - b.rank), n = LG().playoffTeams, mine = me();
  const m = D().matchups, odds = daily().odds, look = `<section><div class="w"><h2>Player search</h2>${finder()}</div></section>`;
  if (D().real) return look + setup() + rosters(ts);
  return look + `<section><div class="w"><h2>${mine.rank <= n ? `You are in a playoff spot, ranked ${mine.rank} of ${ts.length}` : `You are ranked ${mine.rank} of ${ts.length}, outside the top ${n}`}</h2><table class="tb"><thead><tr><th class="name">Team</th><th>Record</th>${odds ? '<th>Playoffs</th>' : ''}${pts() ? '<th>For</th><th>Against</th>' : ''}</tr></thead><tbody>${ts.map((t, i) => `<tr class="${t.mine ? 'me' : ''} ${i === n ? 'cut' : ''}"><td class="name">${t.rank}. ${esc(t.name)}</td><td>${t.w}-${t.l}${t.t ? '-' + t.t : ''}</td>${odds ? `<td>${pc(odds[t.key].p)}</td>` : ''}${pts() ? `<td>${Math.round(t.pf)}</td><td>${Math.round(t.pa)}</td>` : ''}</tr>`).join('')}</tbody></table>${n ? `<p class="dim" style="margin-top:12px">Teams above the heavy line make the playoffs. ${odds ? 'Playoff chances come from playing out the rest of the schedule 3,000 times with today’s rosters. ' : ''}${LG().playoffStart ? `Playoffs start in week ${LG().playoffStart}.` : ''}</p>` : ''}</div></section>` + rosters(ts) + `<section><div class="w"><h2>Around the league, week ${LG().week}</h2>${m.map(x => { const [a, b] = x.sides, v = s => pts() ? f1(s.pts) : s.pts; return `<div class="vs" style="grid-template-columns:minmax(0,1fr) 56px 20px 56px minmax(0,1fr)"><span>${esc(a.name)}</span><b>${v(a)}</b><span>to</span><b>${v(b)}</b><span>${esc(b.name)}</span></div>`; }).join('')}</div></section>`;
}
// ---- draft
const boards = {}, board = () => boards[sport];
const dkey = () => 'draft.' + board().league.key;
function dstate() { if (!board().state) { let s; try { s = JSON.parse(mem.get(dkey())); } catch {} board().state = s && Array.isArray(s.picks) ? s : { spot: 4, picks: [] }; } return board().state; }
const dsave = () => mem.set(dkey(), JSON.stringify(dstate()));
function draft() {
  const b = board(); if (!b) return '<section class="w"><h2>Loading the draft board…</h2></section>';
  const lg = b.league, s = dstate(), P = lg.scoring === 'points', by = new Map(b.players.map(p => [p.key, p])), taken = new Set(s.picks.map(x => x[0])), mine = s.picks.filter(x => x[1]).map(x => by.get(x[0])).filter(Boolean);
  const d = E.draftNext(b.players, taken, mine, lg, s.spot), groups = ['All', ...(lg.sport === 'nfl' ? ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] : ['C', '1B', '2B', '3B', 'SS', 'OF', 'SP', 'RP'])], show = d.free.filter(x => dpos === 'All' || String(x.p.pos).split(',').includes(dpos));
  const last = p => p.line ? `${line2(p)}${p.short ? '. Missed much of the season, check his health' : ''}` : p.shown != null ? `${f1(p.shown)} points a game this season` : p.last == null ? 'No stats last season, ranked by where others draft him' : P ? `${f1(p.last)} points a game last season` : line2(p);
  const why = x => [x.fills ? 'fills an open starting spot' : 'adds depth', x.gone ? d.onClock ? 'likely gone before your next turn' : 'may be gone before your turn' : ''].filter(Boolean).join(', ');
  const row = x => `<div class="row"><b>${esc(E.mainPos(x.p))}</b><span>${esc(x.p.name)}${x.gone && d.onClock ? ' <span class="bad">Won’t last</span>' : ''}<small>${esc(x.p.team)} ${esc(x.p.pos)}. ${last(x.p)}${x.p.adp ? `. Usually pick ${Math.round(x.p.adp)}` : ''}${(q => q ? `<br>Score ${Score.n(q.p)} over waiting for ${esc(q.over.name)}` : '')(ds(x.p))}</small></span><span class="dbt"><button data-pick="1" data-key="${esc(x.p.key)}">Mine</button><button data-pick="0" data-key="${esc(x.p.key)}">Gone</button></span></div>`;
  const left = b.players.filter(p => !taken.has(p.key)), wait = Math.max(1, d.onClock ? (d.after || d.pick + lg.numTeams) - d.pick : lg.numTeams), ds = p => Score.pick(p, left, lg, wait);
  const top = d.free[0], td = top && ds(top.p), until = d.now == null ? 0 : d.now - d.pick;
  return `<div class="hero"><div class="w"><div class="sc"><div><b>Overall pick</b><span class="big">${d.pick}</span></div><div>${esc(lg.name)}<br>${lg.numTeams} teams</div><div><b>${d.onClock ? 'You are' : 'Your turn in'}</b><span class="big">${d.done || d.now == null ? 'Done' : d.onClock ? 'Up' : until}</span></div></div>
  ${d.done || !top ? '<p class="say">Your roster is full.</p>' : `<div class="dbest"><span>${d.onClock ? 'Draft' : 'Best for you if he lasts'}</span><span class="big">${esc(top.p.name)}, ${esc(E.mainPos(top.p))}</span><span>${why(top).replace(/^./, c => c.toUpperCase())}. Then ${d.free.slice(1, 4).map(x => `${esc(x.p.name)} (${esc(E.mainPos(x.p))})`).join(', ')}.${td ? ` Success score ${Score.n(td.p)}: the chance he beats ${esc(td.over.name)}, who should still be there next time.` : ''}</span></div>`}</div></div>
  <section><div class="w"><div class="ctl"><label>Your draft spot <select id="spot">${Array.from({ length: lg.numTeams }, (_, i) => `<option ${i + 1 === s.spot ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><label>Position <select id="dpos">${groups.map(g => `<option ${g === dpos ? 'selected' : ''}>${g}</option>`).join('')}</select></label><button id="undo" ${s.picks.length ? '' : 'disabled'}>Undo</button>${b.live ? '<button id="sync">Get picks from Yahoo</button>' : ''}<button id="restart" ${s.picks.length ? '' : 'disabled'}>${sure ? 'Tap again to clear' : 'Start over'}</button></div>
  <h2>Who to draft</h2><p>Mark each pick as it happens. The order changes with who is left and what your team still needs.</p>${show.slice(0, 25).map(row).join('') || '<p>Nobody left at this position.</p>'}</div></section>
  <section><div class="w"><h2>${b.pasted ? 'Using an expert draft ranking' : 'Add an expert draft ranking'}</h2><p>Paste an overall draft ranking or average draft position list. It counts for half of each player’s value and tells the app who won’t last until your next turn. The success score is the chance a player outdoes the one at his position you could still get next time.</p><label class="find">Paste a ranking <textarea id="dpaste" rows="4"></textarea></label><div class="ctl"><button id="usedraft">Use this ranking</button>${b.pasted ? '<button id="cleardraft">Remove it</button>' : ''}<span role="status">${esc(pasteNote)}</span></div><h3>The best track records</h3>${leaders(EXP[lg.sport].draft)}<p class="dim">Accuracy as measured by FantasyPros.</p></div></section>
  <section><div class="w"><h2>Your team so far</h2>${d.lineup.map(x => `<div class="row"><b>${slot(x.slot)}</b><span class="${x.p ? '' : 'dim'}">${x.p ? esc(x.p.name) : 'Open'}</span><span></span></div>`).join('')}${mine.filter(m => !d.lineup.some(x => x.p && x.p.key === m.key)).map(p => `<div class="row"><b>BN</b><span>${esc(p.name)}<small>${esc(p.pos)}</small></span><span></span></div>`).join('')}</div></section>`;
}
const line2 = p => p.type === 'P' ? `${esc(p.stats['26'])} ERA, ${esc(p.stats['42'])} K, ${esc(p.stats['32'])} SV` : `${esc(p.stats['3'])}, ${esc(p.stats['12'])} HR, ${esc(p.stats['16'])} SB`;
let dpos = 'All', sure = false, opened = new Set();
function loadBoard() {
  const s = sport; if (boards[s]) return;
  if (isReal() && D() && D().real) { boards[s] = Real.board(D().file, reals[sport]); applyDraft(boards[s]); return; }
  const l = Live.signedIn() && list.find(x => x.sport === s && !x.drafted && !x.finished);
  if (!l) { boards[s] = Sample.draft(sample(s)); return; }
  if (loadBoard[s]) return; loadBoard[s] = true;
  Live.draft(l.key, l.season).then(b => { boards[s] = b; applyPicks(b); applyDraft(b); }, e => { message = e.message; boards[s] = Sample.draft(sample(s)); }).then(() => { loadBoard[s] = false; render(); });
}
// A pasted draft ranking becomes the average draft position.
function applyDraft(b) { const o = b.real || b.live ? mem.get('draftrank.' + sport) : null; if (!o) return; try { const at = JSON.parse(o); for (const p of b.players) { const i = at.indexOf(E.nameKey(p.name)); p.adp = i < 0 ? null : i + 1; } b.players.forEach(p => { p.adp ??= at.length + 40; }); E.draftValues(b.players, b.league); b.pasted = true; } catch {} }
function applyPicks(b) { if (b.results.length) b.state = { spot: (b.results.find(r => r.team === b.mine) || {}).pick || 1, picks: b.results.map(r => [r.key, r.team === b.mine ? 1 : 0]) }; }
// ---- frame
function render() {
  document.body.className = sport; for (const s of ['nfl', 'mlb']) $(s).setAttribute('aria-pressed', s === sport);
  const t = tab(); $('tabs').innerHTML = TABS.map(([k, n]) => `<a href="#${k}" ${k === t ? 'aria-current="page"' : ''}>${n}</a>`).join('');
  $('msg').innerHTML = message ? `<div class="w">${esc(message)}</div>` : '';
  $('connect').textContent = Live.signedIn() ? 'Sign out of Yahoo' : 'Connect Yahoo';
  if (t === 'draft' && !busy) {
    loadBoard(); const b = board();
    $('lgbar').innerHTML = b ? `<b>${esc(b.league.name)}</b><span>${b.live ? 'Upcoming draft' : b.real ? 'Real players, ranked for next season. Saved in this browser only.' : Live.signedIn() ? 'Practice board with made-up players: Yahoo shows no upcoming draft on your account' : 'Practice board: all players and stats are made up'}</span>` : '';
    $('app').innerHTML = draft(); $('foot').textContent = b && b.real ? (b.league.sport === 'nfl' ? 'Ranked 75% on this season and 25% on last, with a small cut for age. Rookies are not in it. Player data: nflverse, CC BY 4.0.' : 'Ranked on how well each player did in 2026, with 2025 at half weight, plus how much he is likely to play and a cut for age. It doesn’t know about current injuries or trades. Player data: Dugout Nightly, CC BY 4.0, and the Lahman Baseball Database from SABR.') + ' Not made or endorsed by Yahoo.' : 'Rankings are this app’s own: half last season’s numbers, half where managers usually draft each player. Not made or endorsed by Yahoo.'; return;
  }
  if (busy || !D()) { $('app').innerHTML = `<section class="w"><h2>${busy ? 'Loading your league…' : 'No league here yet'}</h2>${busy ? '' : `<p>Yahoo shows no drafted ${sport === 'nfl' ? 'football' : 'baseball'} league on your account.</p>`}</section>`; $('lgbar').textContent = ''; return; }
  const mine = list.filter(l => l.sport === sport && l.drafted);
  $('lgbar').innerHTML = D().live ? (mine.length > 1 ? `<label>League <select id="pick">${mine.map(l => `<option value="${esc(l.key)}" ${l.key === LG().key ? 'selected' : ''}>${esc(l.name)}, ${l.season}</option>`).join('')}</select></label>` : `<b>${esc(LG().name)}</b>`) + `<span>${LG().finished ? 'Season finished' : 'Week ' + LG().week}, updated ${D().at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span><button id="refresh">Refresh</button><button id="check">Check connection</button>${D().missing && D().missing.length ? `<span>Yahoo didn’t send: ${esc(D().missing.join(', '))}</span>` : ''}` : D().real ? `<b>${esc(LG().name)}</b><span>Real players, stats through ${thru()}. Saved in this browser only.</span><button id="mode">Sample league</button>` : `<b>${esc(LG().name)}</b><span>Sample league: all teams, players and stats are made up</span>${!Live.signedIn() ? '<button id="mode">Use real players</button>' : ''}`;
  $('app').innerHTML = { today, lineup, waivers, trade, teams }[t]();
  $('foot').innerHTML = `<details><summary>How the numbers work</summary><p>${pts() ? 'Projections are mostly the season average, with 20% on the last four games, steadied by last season or by what is typical at the position. Then come injuries and practice reports, teammates who are out, playing time, wind, byes and how much the team should score. Defenses are ranked mainly by opponent. The formula was tuned on NFL games from 2022 to 2025. On 2026 games it picked the better of two startable players 62.5% of the time, against 60.8% for season averages and 64.0% for expert consensus. For players ranked close together it is about 55%, so treat close calls as coin flips.' : 'Players are compared with the average player in each of your league’s categories, using 70% season stats and 30% the last 30 days, the mix that best predicted the next month in 2026. On game days, players who are off, benched or not pitching are left out of your lineup, and hitters get a small boost against weak starters. The draft trusts categories that repeat from year to year, such as steals and saves, more than ones that don’t, such as ERA.'}</p>${sources()}</details>` + (D().real && sport === 'mlb' ? 'Player data: <a href="https://dugoutnightly.com">Dugout Nightly</a>, CC BY 4.0, and the Lahman Baseball Database from SABR.' : D().real || D().live && sport === 'nfl' ? 'NFL schedule and history: <a href="https://github.com/nflverse/nflverse-data">nflverse</a>, CC BY 4.0.' : '') + (D().live ? ' <a href="https://sports.yahoo.com/fantasy/">Fantasy data provided by Yahoo Fantasy</a>.' : '') + ' Not made or endorsed by Yahoo. <a href="privacy.html">Privacy</a>';
}
async function openLeague(key) { busy = true; message = ''; partner = null; give.clear(); get.clear(); const s = sport; render(); try { data[s] = await Live.league(key); { let x = null; try { x = JSON.parse(mem.get('experts.' + s)); } catch {} LGX = x; if (x && x.week === data[s].league.week && x.season === data[s].league.season) { data[s].league.experts = x.ranks; Live.reproject(data[s]); } } mem.set('league.' + s, key); } catch (e) { message = e.message; } busy = false; render(); }
function pickLeague() { const l = list.filter(x => x.sport === sport && x.drafted), k = mem.get('league.' + sport), c = l.find(x => x.key === k) || l.find(x => !x.finished) || l[0]; if (c) return openLeague(c.key); data[sport] = null; render(); }
const useSample = () => { data = { nfl: sample('nfl'), mlb: sample('mlb') }; };
const slotKey = (k, s) => (s === 'nfl' ? '' : s + '.') + k;
function saveReal() { mem.set(slotKey('real', sport), JSON.stringify(reals[sport])); }
const readReal = k => { try { const r = JSON.parse(mem.get(k)); return r && Array.isArray(r.teams) ? r : null; } catch { return null; } };
async function openReal() {
  const s = sport; busy = true; render();
  try { const f = await Real.load(s); reals[s] ??= readReal(slotKey('realkeep', s)) || REAL0(s); data[s] = Real.build(f, reals[s]); mem.set(slotKey('real', s), JSON.stringify(reals[s])); delete boards[s]; message = ''; feeds(f, s); }
  catch (e) { delete reals[s]; message = e.message; }
  busy = false; render();
}
// Same-day information arrives a moment after the page, then the numbers update in place.
let feedInfo = [];
async function feeds(f, s) {
  if (s === 'mlb' && Real.over(f)) return;
  const own = Object.keys(reals[s].own), clubs = s === 'mlb' ? [...new Set(f.players.filter(p => own.includes(p.id)).map(p => p.t))] : [], res = await Real.daily(f, clubs);
  feedInfo = res.filter(x => x.status === 'rejected').length;
  if (!reals[s] || !data[s] || !data[s].real) return;
  const was = sport; sport = s; const el = document.activeElement, busyTyping = el && /find|paste/.test(el.id); data[s] = Real.build(f, reals[s]); sport = was; if (!busyTyping) { const y = scrollY; render(); scrollTo(0, y); }
}
function rebuild() { saveReal(); data[sport] = Real.build(D().file, reals[sport]); delete boards[sport]; }
const pc = x => x > 0.99 ? '99%+' : x < 0.01 ? '&lt;1%' : Math.round(x * 100) + '%';

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'nfl' || b.id === 'mlb') { if (busy) return; sport = b.id; mem.set('sport', sport); pos = 'All'; partner = null; give.clear(); get.clear(); Live.signedIn() && !D() ? pickLeague() : render(); }
  else if (b.id === 'connect') { if (Live.signedIn()) { Live.signOut(); list = []; for (const k in boards) delete boards[k]; useSample(); message = 'Signed out. Showing the sample leagues.'; render(); } else if (Live.ready()) Live.connect(); else { message = message ? '' : 'Yahoo has to approve this app before it can read real leagues. Until then, everything here runs on the sample leagues.'; render(); } }
  else if (b.id === 'mode') { if (reals[sport]) { mem.set(slotKey('realkeep', sport), JSON.stringify(reals[sport])); mem.set(slotKey('real', sport), ''); delete reals[sport]; delete boards[sport]; data[sport] = sample(sport); partner = null; give.clear(); get.clear(); render(); } else { partner = null; give.clear(); get.clear(); openReal(); } }
  else if (b.dataset.span) { span = b.dataset.span; render(); }
  else if (b.dataset.go) { if (tab() === 'lineup') $(b.dataset.go).scrollIntoView(); else { goTo = b.dataset.go; location.hash = 'lineup'; } }
  else if (b.id === 'clear') { give.clear(); get.clear(); render(); }
  else if (b.dataset.idea) { const [g, t, w] = b.dataset.idea.split('|'); if (w) partner = w; give = new Set(g.split(',')); get = new Set(t.split(',')); if (tab() === 'trade') render(); else location.hash = 'trade'; }
  else if (b.dataset.tradewith) { partner = b.dataset.tradewith; give.clear(); get.clear(); location.hash = 'trade'; }
  else if (b.id === 'useexp') { const pool = D().everyone || [...D().teams.flatMap(t => t.roster || []), ...D().agents], x = E.readRanks(paste, pool); if (x.order.length < 3) pasteNote = 'No player names found. Copy the table with the names in it and try again.'; else { const old = D().real ? reals.nfl.experts : LGX, same = old && old.week === LG().week && old.season === LG().season, srcs = same ? { ...(old.srcs || { 0: { name: EXP.nfl.week[0][0], w: 100, ranks: old.ranks } }) } : {}, e = EXP.nfl.week[src];
    const ranks = Object.fromEntries(Object.entries((srcs[src] || { ranks: {} }).ranks).filter(([k]) => !x.counts[k.split('|')[1]])); srcs[src] = { name: e[0], w: e[1], ranks: { ...ranks, ...x.ranks } }; LGX = { week: LG().week, season: LG().season, srcs, ranks: Score.combine(srcs) }; saveExp(); paste = ''; pasteNote = 'Added ' + Object.entries(x.counts).map(([k, n]) => `${n} ${k}`).join(', ') + '.'; } const y = scrollY; render(); scrollTo(0, y); }
  else if (b.id === 'clearexp') { LGX = null; saveExp(); pasteNote = ''; render(); }
  else if (b.id === 'usedraft') { const x = E.readRanks($('dpaste').value, board().players); if (x.order.length < 10) pasteNote = 'That needs at least 10 player names. Copy the table with the names in it and try again.'; else { mem.set('draftrank.' + sport, JSON.stringify(x.order.map(p => E.nameKey(p.name)))); applyDraft(board()); pasteNote = `Added ${x.order.length} players.`; } const y = scrollY; render(); scrollTo(0, y); }
  else if (b.id === 'cleardraft') { mem.set('draftrank.' + sport, ''); pasteNote = ''; const st0 = board().state; delete boards[sport]; loadBoard(); if (board()) board().state = st0; render(); }
  else if (b.id === 'check') { message = 'Checking each Yahoo request…'; render(); Live.check(LG().key, sport).then(r => { const bad = r.filter(x => !x[1]); message = bad.length ? 'Not working: ' + bad.map(x => `${x[0]} (${x[2]})`).join('; ') + '. Working: ' + r.filter(x => x[1]).map(x => x[0]).join(', ') + '.' : `All ${r.length} Yahoo requests work.`; render(); }); }
  else if (b.id === 'refresh') openLeague(LG().key);
  else if (b.dataset.pick) { const y = scrollY; dstate().picks.push([b.dataset.key, +b.dataset.pick]); sure = false; dsave(); render(); scrollTo(0, y); }
  else if (b.id === 'undo') { dstate().picks.pop(); sure = false; dsave(); render(); }
  else if (b.id === 'restart') { if (sure) { dstate().picks = []; dsave(); } sure = !sure; render(); }
  else if (b.id === 'sync') { const bd = board(); Live.picks(bd.league.key).then(r => { bd.results = r; applyPicks(bd); dsave(); message = r.length ? '' : 'Yahoo has no picks for this draft yet.'; }, e => { message = e.message; }).then(render); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.owner) { const k = t.dataset.owner; if (t.value === '') delete reals[sport].own[k]; else reals[sport].own[k] = +t.value; const y = scrollY; rebuild(); if (t.value === '0' && find) { find = ''; } render(); scrollTo(0, y); const i = $('find'); if (i) i.focus({ preventScroll: true }); }
  else if (t.id === 'ppr') { reals[sport].ppr = +t.value; rebuild(); render(); $('ppr').focus(); }
  else if (t.id === 'opp') { reals[sport].opp = +t.value; rebuild(); render(); $('opp').focus(); }
  else if (t.id === 'nteams') { const n = +t.value; while (reals[sport].teams.length < n) reals[sport].teams.push('Team ' + (reals[sport].teams.length + 1)); for (const k in reals[sport].own) if (reals[sport].own[k] >= n) delete reals[sport].own[k]; reals[sport].teams.length = n; if (reals[sport].opp >= n) reals[sport].opp = 1; rebuild(); render(); $('nteams').focus(); }
  else if (t.dataset.slot) { reals[sport].slots = { ...reals[sport].slots, [t.dataset.slot]: +t.value }; const s = t.dataset.slot; rebuild(); render(); document.querySelector(`[data-slot="${s}"]`).focus(); }
  else if (t.dataset.rename) { const v = t.value.trim(); if (v) { reals[sport].teams[+t.dataset.rename] = v; rebuild(); render(); } }
  else if (t.dataset.cat) { const o = reals[sport], now = new Set(o.cats || Real.STD); t.checked ? now.add(t.dataset.cat) : now.delete(t.dataset.cat); const kinds = Real.CATS.filter(c => now.has(c.name)).map(c => c.type); if (kinds.includes('B') && kinds.includes('P')) { o.cats = [...now]; rebuild(); message = ''; } else message = 'Keep at least one hitting and one pitching category.'; const k = t.dataset.cat; render(); document.querySelector(`[data-cat="${k}"]`).focus(); }
  else if (t.id === 'src') src = +t.value;
  else if (t.id === 'pos') { pos = t.value; render(); $('pos').focus(); }
  else if (t.id === 'dpos') { dpos = t.value; render(); $('dpos').focus(); }
  else if (t.id === 'spot') { dstate().spot = +t.value; dsave(); render(); $('spot').focus(); }
  else if (t.id === 'partner') { partner = t.value; give.clear(); get.clear(); render(); $('partner').focus(); }
  else if (t.id === 'pick') openLeague(t.value);
  else if (t.type === 'checkbox') { const k = t.dataset.give ? 'give' : 'get', id = t.dataset[k], set = k === 'give' ? give : get; t.checked ? set.add(id) : set.delete(id); render(); const n = [...document.querySelectorAll(`[data-${k}]`)].find(x => x.dataset[k] === id); if (n) n.focus({ preventScroll: true }); }
});
document.addEventListener('input', e => { if (e.target.id === 'paste') paste = e.target.value; if (e.target.id === 'find') { find = e.target.value; $('hits').innerHTML = results(); } });
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.team; if (k) e.target.open ? opened.add(k) : opened.delete(k); }, true);
// Installable on a phone once it has its own address (the preview inside Claude doesn't allow this).
if ('serviceWorker' in navigator && self === top) navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('hashchange', () => { pasteNote = ''; render(); const g = goTo && $(goTo); goTo = null; g ? g.scrollIntoView() : scrollTo(0, 0); });
let goTo = null;
(async () => {
  useSample();
  try { await Live.finish(); } catch (e) { message = e.message; }
  if (Live.signedIn()) { busy = true; render(); try { list = await Live.leagues(); data = {}; busy = false; return pickLeague(); } catch (e) { message = e.message; busy = false; useSample(); } }
  if (!Live.signedIn()) for (const k of ['nfl', 'mlb']) { const r = readReal(slotKey('real', k)); if (r) { reals[k] = r; const was = sport; sport = k; await openReal(); sport = was; } }
  render();
})();
}
