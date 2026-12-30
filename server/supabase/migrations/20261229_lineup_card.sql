-- Yahoo sign-in storage. Only the server's service key can read these: RLS is on with no policies.
create table public.lineup_logins (
  id text primary key,             -- SHA-256 of the state or one-time code
  kind text not null check (kind in ('state','code')),
  payload jsonb not null,
  expires_at timestamptz not null
);
create table public.lineup_sessions (
  id text primary key,             -- SHA-256 of the session token
  access_token text not null,
  refresh_token text not null,
  access_expires timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.lineup_logins enable row level security;
alter table public.lineup_sessions enable row level security;
revoke all on public.lineup_logins, public.lineup_sessions from anon, authenticated;
