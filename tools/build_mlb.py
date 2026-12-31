"""Builds mlb.json (real MLB players for Lineup Card) from Dugout Nightly open data, CC BY 4.0. Standard library only.
Last season's totals carry over from the previous mlb.json when a new season starts."""
import csv, io, json, os, sys, urllib.request, collections, datetime
B = "https://raw.githubusercontent.com/nightlydata-official/mlb-analytics-open-data/main/data/"
LOCAL = sys.argv[1] if len(sys.argv) > 1 else None
def load(n):
    raw = open(os.path.join(LOCAL, "nd_" + n), "rb").read() if LOCAL else urllib.request.urlopen(B + n, timeout=120).read()
    return [r for r in csv.DictReader(io.StringIO(raw.decode("utf-8"))) if r["game_type"] == "R"]
bl, pl = load("batter-game-logs.csv"), load("pitcher-game-logs.csv")
last = max(r["date"] for r in bl); year = int(last[:4])
bl = [r for r in bl if r["date"][:4] == str(year)]; pl = [r for r in pl if r["date"][:4] == str(year)]
since = (datetime.date.fromisoformat(last) - datetime.timedelta(days=29)).isoformat()
BC = ["ab", "h", "r", "hr", "rbi", "sb", "bb", "hbp", "sf", "tb"]; i = lambda r, c: int(float(r[c] or 0))
def pit(r): return [i(r,"outs"), i(r,"h")+i(r,"bb"), i(r,"er"), i(r,"so"), r["decision"]=="W", r["decision"]=="SV", r["decision"]=="HLD", r["role"]=="starter" and i(r,"outs")>=18 and i(r,"er")<=3]
P = {}
def add(k, r, v):
    p = P.setdefault(k, {"n": r["name"], "s": [0]*len(v), "m": [0]*len(v), "pos": collections.Counter(), "d": ""})
    for j, x in enumerate(v):
        p["s"][j] += int(x)
        if r["date"] >= since: p["m"][j] += int(x)
    if r["date"] >= p["d"]: p["d"], p["t"] = r["date"], r["team"]
    return p
for r in bl:
    p = add("B" + r["player_id"], r, [i(r, c) for c in BC])
    if r["position"] in ("LF","CF","RF"): p["pos"]["OF"] += 1
    elif r["position"] in ("C","1B","2B","3B","SS"): p["pos"][r["position"]] += 1
for r in pl: add("P" + r["player_id"], r, pit(r))["pos"]["SP" if r["role"] == "starter" else "RP"] += 1
# Extra signals the move scores use, built the same way as in the tests that set their weights.
F = lambda r, c, d: float(r[c]) if r.get(c) not in ("", None, "NA", "nan") else d
near = (datetime.date.fromisoformat(last) - datetime.timedelta(days=20)).isoformat()
bv = lambda r: .55*i(r,"r")+.55*i(r,"rbi")+1.6*i(r,"hr")+1.7*i(r,"sb")+.55*(i(r,"h")-.245*i(r,"ab"))
pv = lambda r: .28*i(r,"so")+1.1*(r["decision"]=="W")-.55*(i(r,"er")-i(r,"outs")*4.1/27)-.35*(i(r,"h")+i(r,"bb")-i(r,"outs")*1.28/3)
def rate(rows, num, den, shrink):
    t = {}; N = D = 0
    for r in rows: n, d = num(r), den(r); N += n; D += d; x = t.setdefault(r["player_id"], [0, 0]); x[0] += n; x[1] += d
    m = N/(D or 1); return (lambda k: round((t.get(k, [0, 0])[0] + shrink*m)/(t.get(k, [0, 0])[1] + shrink), 4))
one = lambda r: 1
bp = [r for r in bl if i(r, "pa") > 0]; st = [r for r in pl if r["role"] == "starter"]; w3 = [r for r in bp if r["date"] >= near]
val, xw, slot, often = rate(bp, bv, lambda r: i(r,"pa"), 80), rate(bp, lambda r: F(r,"xwoba",.31)*i(r,"pa"), lambda r: i(r,"pa"), 150), rate(w3, lambda r: F(r,"lineup_slot",9), one, 3), rate(w3, lambda r: r["starter"] in ("1","1.0","True","true"), one, 2)
psv, psl, pxw, pk = rate(st, pv, one, 4), rate([r for r in st if r["date"] >= since], pv, one, 3), rate(pl, lambda r: F(r,"xwoba",.315)*i(r,"bf"), lambda r: i(r,"bf"), 120), rate(pl, lambda r: i(r,"so"), lambda r: i(r,"bf"), 80)
plen, psave = rate(st, lambda r: i(r,"outs"), one, 4), rate([r for r in pl if r["date"] >= since], lambda r: r["decision"]=="SV", one, 4)
extra = lambda k: [val(k[1:]), xw(k[1:]), slot(k[1:]), often(k[1:])] if k[0] == "B" else [psv(k[1:]), round(psl(k[1:]) - psv(k[1:]), 4), pk(k[1:]), plen(k[1:]), psave(k[1:]), pxw(k[1:])]
runs = {}
for r in bl: x = runs.setdefault(r["team"], [0, set()]); x[0] += i(r, "r"); x[1].add(r["game_pk"])
rpg = {t: round((x[0] + 15*4.4)/(len(x[1]) + 15), 2) for t, x in runs.items()}
old = json.load(open("mlb.json")) if os.path.exists("mlb.json") else None
prev, born = {}, {}
if old:
    for q in old["players"]:
        born[q["id"]] = q.get("y"); prev[q["id"]] = q["s"] if old["season"] == year - 1 else q.get("v")
if os.path.exists("tools/mlb_seed.json"):
    seed = json.load(open("tools/mlb_seed.json"))
    for k, v in seed["born"].items(): born.setdefault(k, v); born[k] = born[k] or v
    if seed["season"] == year - 1:
        for k, v in seed["players"].items(): prev[k] = prev.get(k) or v
order = ["C", "SS", "2B", "3B", "1B", "OF"]; out = []
for k, p in P.items():
    bat = k[0] == "B"
    # Yahoo's rule of thumb: about 10 games at a position, or 3 starts / 5 relief outings for pitchers. Fewer early in the season.
    g = sum(p["pos"].values()); need = min(10, max(1, g // 4))
    pos = [x for x in order if p["pos"][x] >= need] if bat else [x for x, m in (("SP", 3), ("RP", 5)) if p["pos"][x] >= min(m, max(1, g // 3))]
    out.append({"id": k, "n": p["n"], "t": p["t"], "p": pos or (["Util"] if bat else ["RP"]), "s": p["s"], "m": p["m"], "v": prev.get(k), "y": born.get(k), "d": p["d"], "e": extra(k)})
bats = sorted((p for p in out if p["id"][0] == "B" and p["s"][0] > 0), key=lambda p: -p["s"][0])[:400]
arms = sorted((p for p in out if p["id"][0] == "P"), key=lambda p: -(p["s"][0] + 12*p["s"][5] + 5*p["s"][6]))[:360]
if len(bats) < 250 or len(arms) < 250: sys.exit("Too few players so far this season; keeping the current file.")
json.dump({"rpg": rpg, "season": year, "through": last, "at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "built": datetime.date.today().isoformat(), "players": bats + arms}, open("mlb.json", "w"), separators=(",", ":"))
print(year, last, len(bats), len(arms), os.path.getsize("mlb.json"), "with last season:", sum(1 for p in bats+arms if p["v"]), "with age:", sum(1 for p in bats+arms if p["y"]))
