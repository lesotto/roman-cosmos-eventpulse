-- GalaxyPulse shared storage. The Node server is the only client (key kept server-side).
create table if not exists public.gp_pulses (
  id text primary key,
  tile text not null unique,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.gp_pending (
  id text primary key,
  pulse text not null references public.gp_pulses(id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists gp_pending_pulse_idx on public.gp_pending(pulse);
alter table public.gp_pulses enable row level security;
alter table public.gp_pending enable row level security;
drop policy if exists gp_pulses_server_rw on public.gp_pulses;
create policy gp_pulses_server_rw on public.gp_pulses for all to anon using (true) with check (true);
drop policy if exists gp_pending_server_rw on public.gp_pending;
create policy gp_pending_server_rw on public.gp_pending for all to anon using (true) with check (true);
