-- Additive, isolated monitoring storage. Does NOT modify BRIDGE scoring, evidence, ranking, or publication tables.
begin;
create table public.bridge_control_tower_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.bridge_control_tower_admins enable row level security;
revoke all on table public.bridge_control_tower_admins from public, anon, authenticated;
grant select on table public.bridge_control_tower_admins to authenticated;
create policy tower_admin_self on public.bridge_control_tower_admins for select to authenticated
  using ((select auth.uid()) = user_id);
create table public.bridge_control_tower_state (
  key text primary key check (key in ('latest','incident-memory-2026')),
  payload jsonb not null check (jsonb_typeof(payload)='object'),
  updated_at timestamptz not null default now()
);
alter table public.bridge_control_tower_state enable row level security;
revoke all on table public.bridge_control_tower_state from public, anon, authenticated;
grant select on table public.bridge_control_tower_state to authenticated;
grant select, insert, update on table public.bridge_control_tower_state to service_role;
create policy tower_admin_read on public.bridge_control_tower_state for select to authenticated
  using (exists (select 1 from public.bridge_control_tower_admins a where a.user_id=(select auth.uid())));
commit;
