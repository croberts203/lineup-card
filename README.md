# Lineup Card
Fantasy football and baseball companion. Runs three ways: made-up sample leagues, real NFL and MLB players you assign yourself, or your Yahoo leagues once Yahoo approves the app.

- `nfl.json` and `mlb.json` hold the real players. `.github/workflows/players.yml` rebuilds both every morning; by hand: `python3 tools/build_nfl.py` and `python3 tools/build_mlb.py`.
- Data: nflverse (CC BY 4.0), Dugout Nightly (CC BY 4.0), and 2025 totals and birth years in `tools/mlb_seed.json` from the Lahman Baseball Database, SABR (CC BY-SA 3.0, and so is that file).
- `feed.js` gets same-day information in the visitor's own browser: Sleeper (NFL injuries, depth charts; at most once a day), Open-Meteo (wind), MLB (lineups, starting pitchers, injured lists). **All three are free for personal, non-commercial use only.** Ads, sales or paid versions need their permission first.
- `engine.js` has all the maths, `real.js` real-player mode, `live.js` Yahoo, `app.js` the screens.

## Connecting Yahoo
1. Yahoo approves the app: https://sports.yahoo.com/developer/access/
2. In the Yahoo app settings, set the redirect address to `https://PROJECT.supabase.co/functions/v1/yahoo-fantasy/callback`.
3. Supabase: run `server/supabase/migrations`, deploy `yahoo-fantasy` with JWT checking off, and set the secrets `YAHOO_CLIENT_ID`, `YAHOO_CLIENT_SECRET` and `LINEUP_ORIGINS`.
4. Put the function address in `config.js` and host the page on one of the `LINEUP_ORIGINS`.

The app has a Check connection button that tries every kind of Yahoo request.

Tested on recorded Yahoo responses and a mock sign-in, not yet on a live Yahoo account. Check first: player stats, free-agent sorting, average draft position, and whether picks show during a live draft.

## Success scores

`score.js` gives every move a score from 0 to 100: the chance it works out. Each source of advice (forecast, playing time, betting lines, injuries, opponent, expert rankings, and for baseball batting order, opposing starter, strikeout rate, innings and so on) has a weight fitted by logistic regression on pairs of players. Football weights were fitted on 2022 to 2025 and checked on 2026. Baseball weights were fitted on games up to early August 2026 and checked on the rest. The Lineup tab lists every weight and the test results.

## The daily run

`daily.js` plays every player's next week 2,000 times (500 for baseball), using how players at each forecast really scored from 2022 to 2025, then plays every team against every other. The Numbers tab shows it. `tools/grade.mjs` runs each morning after the player files are built: it saves the coming week's forecasts before kickoff and grades them afterwards in `record.json`.

## Auctions and ten-year history

`auction.js` sets a recommended price, a likely price and a stop price for every player. `history.json` holds each player's seasons and splits plus three-year forecasts for 2027. It was built once with the scripts in `tools/history` from Retrosheet (2016 to 2026) and nflverse; rebuild it after each season.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## Updates and morning reports

The data updates every 12 hours (`.github/workflows/players.yml`). `node tools/morning.mjs nfl roster.json` prints a lineup and pickup report.
