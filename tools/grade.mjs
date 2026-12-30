// Keeps score. Each morning it saves the coming week's forecasts, and once the games are played it grades them.
// A player's forecast is frozen on the day his team plays. Writes record.json.
import fs from 'fs'; import { createRequire } from 'module';
const need = createRequire(import.meta.url), dir = new URL('..', import.meta.url).pathname, read = f => { try { return JSON.parse(fs.readFileSync(dir + f)); } catch { return null; } };
globalThis.Engine = need(dir + 'engine.js'); globalThis.Score = need(dir + 'score.js'); const Daily = need(dir + 'daily.js'), Real = need(dir + 'real.js');
const today = process.env.TODAY || new Date().toISOString().slice(0, 10), r1 = x => Math.round(x * 10) / 10, rec = read('record.json') || { nfl: { open: null, done: [] }, mlb: { open: null, done: [] } };
const TOP = { QB: 24, RB: 40, WR: 50, TE: 20, K: 16, DEF: 16 };
// Of every pair at the same position, how often did the higher forecast really score more?
function pairs(l, a, b, key) { let n = 0, w = 0; for (const k of new Set(l.map(x => x[key]))) { const g = l.filter(x => x[key] === k); for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const p = g[i][a] - g[j][a], q = g[i][b] - g[j][b]; if (!p || !q) continue; n++; if (p > 0 === q > 0) w++; } } return [w, n]; }
const f = read('nfl.json');
if (f) {
  const o = rec.nfl.open, by = new Map(f.players.map(p => [p.id, p]));
  if (o && (f.season !== o.season || f.through >= o.week)) {
    if (f.season === o.season) {
      // Someone who didn't play is left out: the forecast was for a player expected to suit up.
      const l = Object.entries(o.f).map(([id, x]) => { const w = by.has(id) && by.get(id).w[o.week - 1]; return w ? { pos: x[0], p: x[1], avg: x[2], lo: x[3], hi: x[4], got: w[0] + .5 * w[1] } : null; }).filter(Boolean);
      const [w, n] = pairs(l, 'p', 'got', 'pos'), [aw, an] = pairs(l, 'avg', 'got', 'pos'); if (n) rec.nfl.done.push({ season: o.season, week: o.week, players: l.length, pairs: n, right: r1(100 * w / n), avg: r1(100 * aw / an), miss: r1(l.reduce((a, x) => a + Math.abs(x.p - x.got), 0) / l.length), range: Math.round(100 * l.filter(x => x.got >= x.lo && x.got <= x.hi).length / l.length) });
    }
    rec.nfl.open = null;
  }
  if (f.week <= 18 && f.games && f.games.length) {
    const day = {}; for (const g of f.games) day[g[0]] = day[g[1]] = g[2];
    const m = Real.build(f, { teams: ['x'], own: {}, ppr: .5 }), keep = rec.nfl.open && rec.nfl.open.week === f.week ? rec.nfl.open.f : {}, out = {}, seen = {};
    for (const [k, v] of Object.entries(keep)) { const p = by.get(k); if (p && day[p.t] <= today) out[k] = v; }
    for (const p of m.everyone.sort((a, b) => b.proj - a.proj)) { seen[p.pos] = (seen[p.pos] || 0) + 1; if (out[p.key] || !(day[p.team] > today) || seen[p.pos] > TOP[p.pos] || !(p.proj > 0)) continue; const q = Daily.spread(p.pos, p.fit); out[p.key] = [p.pos, r1(p.fit), r1(p.seasonAvg), r1(Daily.at(q, .2)), r1(Daily.at(q, .8))]; }
    if (Object.keys(out).length) rec.nfl.open = { season: f.season, week: f.week, f: out };
  }
}
// Baseball: a snapshot of every regular, graded four weeks later on what each did in between.
const b = read('mlb.json');
if (b) {
  const days = (x, y) => Math.round((new Date(y) - new Date(x)) / 864e5), o = rec.mlb.open, by = new Map(b.players.map(p => [p.id, p])), over = days(b.through, today) > 21;
  if (o && (o.season !== b.season || days(o.date, b.through) >= 28)) {
    if (o.season === b.season) {
      const l = Object.entries(o.f).map(([id, x]) => ({ id, base: x[0], s: x[1], now: by.get(id) && by.get(id).s })).filter(x => x.now), gain = { ...b, players: l.map(x => ({ ...by.get(x.id), s: x.now.map((v, i) => v - (x.s[i] || 0)), m: x.now.map((v, i) => v - (x.s[i] || 0)) })).filter(p => p.s[0] > 0) };
      const real = new Map(Real.build(gain, { teams: ['x'], own: {} }).everyone.map(p => [p.key, p.base])), g = l.filter(x => real.has(x.id)).map(x => ({ t: x.id[0], base: x.base, got: real.get(x.id) }));
      const one = t => { const [w, n] = pairs(g.filter(x => x.t === t), 'base', 'got', 't'); return n ? r1(100 * w / n) : null; }; rec.mlb.done.push({ season: o.season, from: o.date, to: b.through, players: g.length, bat: one('B'), arm: one('P') });
    }
    rec.mlb.open = null;
  }
  if (!rec.mlb.open && !over) { const e = Real.build(b, { teams: ['x'], own: {} }).everyone.sort((x, y) => y.base - x.base); rec.mlb.open = { season: b.season, date: b.through, f: Object.fromEntries([...e.filter(p => p.type === 'B').slice(0, 200), ...e.filter(p => p.type === 'P').slice(0, 150)].map(p => [p.key, [Math.round(p.base * 100) / 100, by.get(p.key).s]])) }; }
}
fs.writeFileSync(dir + 'record.json', JSON.stringify(rec)); console.log('football weeks graded', rec.nfl.done.length, 'saved for next', rec.nfl.open && Object.keys(rec.nfl.open.f).length, 'baseball months graded', rec.mlb.done.length, 'open', !!rec.mlb.open);
