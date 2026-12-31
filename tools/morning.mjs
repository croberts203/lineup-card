// The morning report in plain text. Usage: node tools/morning.mjs nfl|mlb roster.json
// roster.json: { "mine": ["Player", ...], "taken": ["everyone on other teams"], "teams": 12, "ppr": 0.5, "slots": {}, "cats": [], "out": ["ruled out today"], "today": { "Player": { "play": false } } }
import fs from 'fs'; import { createRequire } from 'module';
const need = createRequire(import.meta.url), dir = new URL('..', import.meta.url).pathname; globalThis.Engine = need(dir + 'engine.js'); globalThis.Score = need(dir + 'score.js'); const Real = need(dir + 'real.js'), E = Engine;
const sport = process.argv[2] || 'nfl', o = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3])) : {}, f = JSON.parse(fs.readFileSync(dir + sport + '.json')), id = new Map(f.players.map(p => [E.nameKey(p.n), p.id])), own = {}, lost = [];
for (const n of o.taken || []) { const k = id.get(E.nameKey(n)); if (k) own[k] = 1; } for (const n of o.mine || []) { const k = id.get(E.nameKey(n)); k ? own[k] = 0 : lost.push(n); }
const out = new Set((o.out || []).map(E.nameKey)); if (sport === 'nfl') for (const p of f.players) if (out.has(E.nameKey(p.n))) p.s = 'O';
const names = ['You', 'Others', ...Array(Math.max(0, (o.teams || 12) - 2)).fill('-')], m = Real.build(f, { teams: names, own, ppr: o.ppr ?? 0.5, slots: o.slots, cats: o.cats }), lg = m.league, me = m.teams[0], P = lg.scoring === 'points', n1 = x => (Math.round(x * 10) / 10).toFixed(1);
if (!P) { for (const p of m.everyone) if (out.has(E.nameKey(p.name))) p.status = 'O'; E.project(m.everyone, lg); }
console.log(`${sport.toUpperCase()} data through ${sport === 'nfl' ? 'week ' + f.through + ', report for week ' + f.week : f.through}, updated ${f.at || f.built}`); if (lost.length) console.log('Not found:', lost.join(', '));
if (me.roster.length) {
  const b = E.best(me.roster, lg, 'proj'), used = new Set(b.lineup.map(x => x.p)), bench = me.roster.filter(p => !used.has(p));
  console.log('\nBEST LINEUP' + (P ? `, projected ${n1(b.total)}` : '')); for (const { slot, p } of b.lineup) { const q = p && bench.filter(x => x.elig.includes(slot) && x.proj != null).sort((x, y) => y.proj - x.proj)[0]; console.log(`${slot}: ${p ? p.name + ' ' + p.team + (p.opp ? ' ' + p.opp : '') + (p.status ? ' [' + p.status + ' ' + p.note + ']' : '') + (P ? ' ' + n1(p.proj) : '') + (q ? `, ${Score.n(Score.beats(p, q, lg, 'week').p)} over ${q.name}` : '') : 'EMPTY'}`); }
  console.log('BENCH: ' + bench.map(p => p.name + (p.status ? ' [' + p.status + ']' : '')).join(', '));
  console.log('\nPICKUPS'); for (const w of E.waivers(me.roster, m.agents, lg, P ? 'proj' : 'base').filter(w => w.gain > 0.05).slice(0, 6)) { const q = w.over || w.drop; console.log(`${w.p.name} ${w.p.team} ${w.p.pos}: score ${q ? Score.n(Score.beats(w.p, q, lg, P ? 'week' : 'season').p) : 'fills an empty spot'}${w.drop ? ', drop ' + w.drop.name : ''}`); }
} else { console.log('\nNo roster given. TOP AVAILABLE'); for (const p of m.agents.filter(p => !E.isOut(p)).sort((a, b) => (b.proj ?? -9) - (a.proj ?? -9)).slice(0, 15)) console.log(`${p.name} ${p.team} ${p.pos}${p.opp ? ' ' + p.opp : ''}${P ? ' ' + n1(p.proj) : ''}`); }
if (P) { const up = m.everyone.filter(p => p.lift >= 1).sort((a, b) => b.lift - a.lift).slice(0, 6); if (up.length) console.log('\nNEXT MAN UP: ' + up.map(p => `${p.name} (${p.liftWhy})`).join(', ')); }
