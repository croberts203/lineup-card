"""Builds nfl.json (real NFL players for Lineup Card) from nflverse open data, CC-BY 4.0. Standard library only."""
import csv, io, json, os, sys, urllib.request, datetime
Y = int(os.environ.get("SEASON") or (datetime.date.today() - datetime.timedelta(days=70)).year)
R = "https://github.com/nflverse/nflverse-data/releases/download/"
SRC = {"wk": R + f"stats_player/stats_player_week_{Y}.csv", "prev": R + f"stats_player/stats_player_week_{Y-1}.csv", "tm": R + f"stats_team/stats_team_week_{Y}.csv",
       "ros": R + f"rosters/roster_{Y}.csv", "inj": R + f"injuries/injuries_{Y}.csv", "snap": R + f"snap_counts/snap_counts_{Y}.csv", "games": "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"}
LOCAL = sys.argv[1] if len(sys.argv) > 1 else None
def load(k):
    u = SRC[k]
    raw = open(os.path.join(LOCAL, u.split("/")[-1]), "rb").read() if LOCAL else urllib.request.urlopen(u, timeout=90).read()
    return csv.DictReader(io.StringIO(raw.decode("utf-8")))
f = lambda r, c: float(r.get(c) or 0) if (r.get(c) or "") not in ("NA",) else 0.0
SK = ("QB", "RB", "WR", "TE")
def pts(r):
    if r["position"] == "K": return 3*(f(r,"fg_made_0_19")+f(r,"fg_made_20_29")+f(r,"fg_made_30_39"))+4*f(r,"fg_made_40_49")+5*(f(r,"fg_made_50_59")+f(r,"fg_made_60_"))+f(r,"pat_made")
    return f(r, "fantasy_points")
A = {"LA": "LAR"}; T = lambda t: A.get(t, t)
games = [g for g in load("games") if g["season"] == str(Y) and g["game_type"] == "REG"]
done = [int(g["week"]) for g in games if g["home_score"] not in ("", "NA")]
open_ = sorted({int(g["week"]) for g in games if g["home_score"] in ("", "NA")})
week = open_[0] if open_ else 19
last = max(done or [0])
sched, imp, allowed = {}, {}, {}
for g in games:
    h, a, w = T(g["home_team"]), T(g["away_team"]), int(g["week"])
    sched.setdefault(h, {})[w] = a; sched.setdefault(a, {})[w] = "@" + h
    if w == week and g["total_line"] not in ("", "NA") and g["spread_line"] not in ("", "NA"):
        t, s = float(g["total_line"]), float(g["spread_line"]); imp[h] = round((t+s)/2, 1); imp[a] = round((t-s)/2, 1)
byes = {t: next((w for w in range(1, 19) if w not in s), 0) for t, s in sched.items()}
P = {}
for r in load("wk"):
    if r["season_type"] != "REG" or r["position"] not in SK + ("K",): continue
    p = P.setdefault(r["player_id"], {"n": r["player_display_name"], "p": r["position"], "t": T(r["team"]), "w": {}})
    p["t"] = T(r["team"]); p["w"][int(r["week"])] = [round(pts(r), 1), int(f(r, "receptions"))]
prev = {}
for r in load("prev"):
    if r["season_type"] == "REG" and r["player_id"] in P: prev.setdefault(r["player_id"], []).append((pts(r), f(r, "receptions")))
ros = {r["gsis_id"]: r for r in load("ros")}
import re, unicodedata
norm = lambda s: re.sub(r" (jr|sr|ii|iii|iv|v)$", "", re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())).strip()
snaps = {}
for r in load("snap"):
    if r["game_type"] == "REG" and r["position"] in SK + ("FB",): snaps.setdefault((norm(r["player"]), T(r["team"])), {})[int(r["week"])] = f(r, "offense_pct")
practice = {}
for r in load("inj"):
    if int(r["week"]) == week and r["practice_status"][:3] in ("Did", "Lim", "Ful"): practice[r["gsis_id"]] = {"Did": "N", "Lim": "L", "Ful": "F"}[r["practice_status"][:3]]
inj = {}
for r in load("inj"):
    if int(r["week"]) == week and r["report_status"] not in ("", "NA"): inj[r["gsis_id"]] = (r["report_status"], r["report_primary_injury"])
out = []
for i, p in P.items():
    r = ros.get(i, {}); g = len(p["w"]); half = sum(x[0] + x[1]/2 for x in p["w"].values()) / g
    if g < 2 or half < (3 if p["p"] != "TE" else 2.2) or r.get("status") in ("CUT", "RET"): continue
    if r.get("team"): p["t"] = T(r["team"])
    s, note = "", ""
    if r.get("status") == "RES": s = "IR"
    elif i in inj: s, note = {"Out": "O", "Doubtful": "D", "Questionable": "Q"}.get(inj[i][0], ""), inj[i][1]
    team_w = [w for w in range(last, 0, -1) if w in sched.get(p["t"], {})][:4]
    missed = next((k for k, w in enumerate(team_w) if w in p["w"]), len(team_w))
    if not s and missed >= 2: s, note = "Q", f"missed his last {missed} games" if missed < 4 else "missed at least 4 games"
    # Playing time: the last two games against the season average. This predicts better than recent points do.
    sn = snaps.get((norm(p["n"]), p["t"]), {}); two = [sn[w] for w in sorted(sn)[-2:]]
    x = round(sum(two)/2 - sum(sn.values())/len(sn), 2) if len(sn) >= 4 else 0
    pr = prev.get(i, []); b = r.get("birth_date") or ""
    out.append({"id": i, "n": p["n"], "p": p["p"], "t": p["t"], "s": s, "i": note, "pr": practice.get(i, ""), "x": x, "sn": round(sum(two)/2, 2) if len(two) == 2 else None, "a": Y + 1 - int(b[:4]) if b[:4].isdigit() else None,
                "w": [p["w"].get(w) for w in range(1, last+1)], "v": [round(sum(x[0] for x in pr)/len(pr), 2), round(sum(x[1] for x in pr)/len(pr), 2), len(pr)] if len(pr) >= 6 else None})
# Team defenses, and how many defense points each offense gives up.
score = {}
for g in games:
    if g["home_score"] in ("", "NA"): continue
    score[(T(g["home_team"]), int(g["week"]))] = float(g["away_score"]); score[(T(g["away_team"]), int(g["week"]))] = float(g["home_score"])
D = {}
for r in load("tm"):
    t, w = T(r["team"]), int(r["week"])
    if r["season_type"] != "REG" or (t, w) not in score: continue
    pa = score[(t, w)]; x = next(v for lim, v in ((0,10),(6,7),(13,4),(20,1),(27,0),(34,-1),(99,-4)) if pa <= lim)
    v = f(r,"def_sacks")+2*f(r,"def_interceptions")+2*f(r,"fumble_recovery_opp")+6*(f(r,"def_tds")+f(r,"fumble_recovery_tds")+f(r,"special_teams_tds"))+2*f(r,"def_safeties")+x
    D.setdefault(t, {})[w] = round(v, 1); allowed.setdefault(T(r["opponent_team"]), []).append(v)
for t, w in D.items(): out.append({"id": "DEF-" + t, "n": t + " defense", "p": "DEF", "t": t, "s": "", "i": "", "a": None, "w": [[w[k], 0] if k in w else None for k in range(1, last+1)], "v": None})
out.sort(key=lambda p: -sum(x[0] + x[1]/2 for x in p["w"] if x))
if len(out) < 200: sys.exit("Too few players so far this season; keeping the current file.")
# How far players beat (or miss) their own season average against each defense, by position, steadied by four average games.
half = {i: sum(x[0] + x[1]/2 for x in p["w"].values())/len(p["w"]) for i, p in P.items()}; tot, games_ = {}, {}
for r in load("wk"):
    if r["season_type"] != "REG" or r["position"] not in SK or len(P[r["player_id"]]["w"]) < 2: continue
    k = (T(r["opponent_team"]), r["position"]); tot[k] = tot.get(k, 0) + pts(r) + f(r, "receptions")/2 - half[r["player_id"]]; games_.setdefault(k, set()).add(r["week"])
pa = {}
for (t, q), v in tot.items(): pa.setdefault(t, {})[q] = round(v/(len(games_[(t, q)]) + 4), 2)
json.dump({"pa": pa, "season": Y, "week": week, "through": last, "at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "built": datetime.date.today().isoformat(), "bye": byes, "sched": {t: {str(w): o for w, o in s.items() if w >= week} for t, s in sched.items()}, "imp": imp, "since": max([g["gameday"] for g in games if int(g["week"]) == week-1] or [""]),
           "games": [[T(g["home_team"]), T(g["away_team"]), g["gameday"], g["gametime"], 1 if g["roof"] in ("outdoors", "open") and g["location"] == "Home" else 0] for g in games if int(g["week"]) == week],
           "allowed": {t: [round(sum(v)/len(v), 2), len(v)] for t, v in allowed.items()}, "players": out}, open("nfl.json", "w"), separators=(",", ":"))
print(Y, "week", week, len(out), "players", len(imp), "teams with expected points", os.path.getsize("nfl.json"))
