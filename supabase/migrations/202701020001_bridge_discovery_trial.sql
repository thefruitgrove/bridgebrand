-- Additive only. No changes to existing score, ranking, collection, or auth tables.
create table public.bridge_discovery_trials (
  email_hash text primary key check (email_hash ~ '^[a-f0-9]{64}$'),
  field text not null check (field in ('CPR','GOV','UNI','ENT')),
  picks text[] not null check (cardinality(picks)=3),
  snapshot_id text not null,
  as_of_date date not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.bridge_discovery_trials enable row level security;
revoke all on public.bridge_discovery_trials from public, anon, authenticated;
grant select, insert on public.bridge_discovery_trials to service_role;
-- No end-user policies: verified emails reach only the authenticated Edge Function.
