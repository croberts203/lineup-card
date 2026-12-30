// Lineup Card: Yahoo sign-in and read-only pass-through. Deploy with JWT checking off (Yahoo calls /callback).
// Secrets: YAHOO_CLIENT_ID, YAHOO_CLIENT_SECRET, LINEUP_ORIGINS (comma list, e.g. https://croberts203.github.io)
import { createClient } from "npm:@supabase/supabase-js@2";
import { pathAllowed, returnAllowed } from "./rules.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const SELF = env("SUPABASE_URL") + "/functions/v1/yahoo-fantasy";
const ORIGINS = env("LINEUP_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean);

const token = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const print = async (s: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const later = (s: number) => new Date(Date.now() + s * 1000).toISOString();

async function put(kind: string, payload: unknown, seconds: number) {
  const t = token();
  const { error } = await db.from("lineup_logins").insert({ id: await hash(t), kind, payload, expires_at: later(seconds) });
  if (error) throw error;
  return t;
}
// Deleting while reading means each state and code works once.
async function take(kind: string, t: string) {
  const { data } = await db.from("lineup_logins").delete().eq("id", await hash(t)).eq("kind", kind).gt("expires_at", new Date().toISOString()).select().maybeSingle();
  return data?.payload ?? null;
}
async function yahooToken(body: Record<string, string>) {
  const r = await fetch("https://api.login.yahoo.com/oauth2/get_token", {
    method: "POST",
    headers: { authorization: "Basic " + btoa(env("YAHOO_CLIENT_ID") + ":" + env("YAHOO_CLIENT_SECRET")), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ redirect_uri: SELF + "/callback", ...body }),
  });
  if (!r.ok) { console.error("yahoo token", r.status); return null; }
  return await r.json();
}

Deno.serve(async (req) => {
  const url = new URL(req.url), route = url.pathname.split("/").pop(), origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = ORIGINS.includes(origin)
    ? { "access-control-allow-origin": origin, "access-control-allow-headers": "content-type, x-session", "access-control-allow-methods": "GET, POST, OPTIONS", vary: "Origin" } : {};
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
  const go = (to: string) => new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  try {
    if (req.method === "GET" && route === "login") {
      const back = url.searchParams.get("return") ?? "";
      if (!returnAllowed(back, ORIGINS)) return json({ error: "return address not allowed" }, 400);
      const check = url.searchParams.get("check") ?? "";
      if (!/^[\w-]{43}$/.test(check)) return json({ error: "bad request" }, 400);
      // Housekeeping: old sign-in attempts, and sessions older than 180 days.
      await db.from("lineup_logins").delete().lt("expires_at", new Date().toISOString());
      await db.from("lineup_sessions").delete().lt("created_at", later(-180 * 86400));
      const q = new URLSearchParams({ client_id: env("YAHOO_CLIENT_ID"), redirect_uri: SELF + "/callback", response_type: "code", state: await put("state", { back, check }, 600) });
      return go("https://api.login.yahoo.com/oauth2/request_auth?" + q);
    }
    if (req.method === "GET" && route === "callback") {
      const st = await take("state", url.searchParams.get("state") ?? "");
      if (!st) return json({ error: "sign-in expired, start again" }, 400);
      const code = url.searchParams.get("code");
      if (!code) return go(st.back);
      const t = await yahooToken({ grant_type: "authorization_code", code });
      if (!t) return json({ error: "Yahoo refused the sign-in" }, 502);
      const session = token();
      const { error } = await db.from("lineup_sessions").insert({ id: await hash(session), access_token: t.access_token, refresh_token: t.refresh_token, access_expires: later(t.expires_in - 60) });
      if (error) throw error;
      return go(st.back + "#yahoo-code-" + await put("code", { session, check: st.check }, 120));
    }
    if (req.method === "POST" && route === "session") {
      const b = await req.json(), p = await take("code", String(b.code ?? ""));
      return p && p.check === await print(String(b.verifier ?? "")) ? json({ session: p.session }) : json({ error: "code expired" }, 400);
    }

    const id = await hash(req.headers.get("x-session") ?? "");
    if (req.method === "POST" && route === "logout") { await db.from("lineup_sessions").delete().eq("id", id); return json({ ok: true }); }
    if (req.method === "GET" && route === "api") {
      const path = url.searchParams.get("path") ?? "";
      if (!pathAllowed(path)) return json({ error: "path not allowed" }, 400);
      const { data: s } = await db.from("lineup_sessions").select().eq("id", id).maybeSingle();
      if (!s) return json({ error: "sign in" }, 401);
      let access = s.access_token;
      if (new Date(s.access_expires) < new Date()) {
        const t = await yahooToken({ grant_type: "refresh_token", refresh_token: s.refresh_token });
        if (!t) return json({ error: "sign in" }, 401);
        access = t.access_token;
        await db.from("lineup_sessions").update({ access_token: access, refresh_token: t.refresh_token ?? s.refresh_token, access_expires: later(t.expires_in - 60) }).eq("id", id);
      }
      const r = await fetch("https://fantasysports.yahooapis.com/fantasy/v2/" + path + "?format=json", { headers: { authorization: "Bearer " + access } });
      if (!r.ok) { console.error("yahoo api", r.status, path); return json({ error: "yahoo" }, r.status === 401 ? 401 : 502); }
      return new Response(r.body, { headers: { ...cors, "content-type": "application/json", "cache-control": "private, max-age=60" } });
    }
    return json({ error: "not found" }, 404);
  } catch (e) { console.error(e); return json({ error: "server error" }, 500); }
});
