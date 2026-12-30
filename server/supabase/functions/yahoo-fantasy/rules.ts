// Only these read-only Yahoo addresses can be asked for.
const KEY = "\\d+\\.l\\.\\d+";
const RULES = [
  /^users;use_login=1\/games;game_codes=nfl,mlb\/leagues$/,
  new RegExp(`^league/${KEY}/(settings|standings|scoreboard(;week=\\d{1,2})?|draftresults)$`),
  new RegExp(`^league/${KEY}/players;[\\w=;,.]+/(percent_owned|draft_analysis|stats;[\\w=;]+)$`),
  new RegExp(`^team/${KEY}\\.t\\.\\d+/roster(/players/stats;[\\w=;]+)?$`),
];
export const pathAllowed = (p: string) => p.length < 1200 && RULES.some((r) => r.test(p));
export function returnAllowed(u: string, origins: string[]) {
  try { const x = new URL(u); return origins.includes(x.origin) && !x.hash && !x.search && !x.username; } catch { return false; }
}
