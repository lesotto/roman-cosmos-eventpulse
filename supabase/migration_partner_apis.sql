-- Roman Cosmos EventPulse - partner API schema (telescope / dark-sky ingest + partner API keys).
-- Idempotent: safe to re-run. Requires supabase/migration.sql first (gp_pulses is referenced by telescope_observations.pulse_id).
-- Security model: RLS enabled on every table. Partner keys are service-role only. Observations / readings are publicly
-- readable ONLY when status = 'approved' (TO anon, authenticated); all writes go through the server with the service-role key.

-- 1) Partner API keys (plaintext keys are never stored: SHA-256 hex hash + short prefix only) -------------------------
create table if not exists public.partner_api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  organization text not null,
  org_type text not null check (org_type in ('school','academy','darksky_park','observatory','smart_telescope','research','community')),
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{ingest:telescope,ingest:darksky,ingest:pulse}',
  status text not null default 'active' check (status in ('active','revoked')),
  rate_limit_per_min int not null default 60 check (rate_limit_per_min > 0),
  request_count bigint not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.partner_api_keys enable row level security;
-- No anon/authenticated policies on purpose: only the service role (bypasses RLS) can touch this table.
revoke all on public.partner_api_keys from anon, authenticated;
grant all on public.partner_api_keys to service_role;
create index if not exists partner_api_keys_status_idx on public.partner_api_keys(status);

-- 2) Telescope / GOTO observations ----------------------------------------------------------------------------------
create table if not exists public.telescope_observations (
  id uuid primary key default gen_random_uuid(),
  partner_key_id uuid references public.partner_api_keys(id) on delete set null,
  pulse_id text references public.gp_pulses(id) on delete set null,
  device_type text check (device_type in ('smart_telescope','goto_mount','observatory','phone','other')),
  device_model text,
  protocol text check (protocol in ('ascom_alpaca','indi','rest','webhook','manual')),
  target_name text not null,
  catalog_id text,
  ra_deg double precision check (ra_deg is null or (ra_deg >= 0 and ra_deg <= 360)),
  dec_deg double precision check (dec_deg is null or (dec_deg >= -90 and dec_deg <= 90)),
  alt_deg double precision,
  az_deg double precision,
  tracking_state text,
  exposure_sec double precision,
  filter_name text,
  seeing_arcsec double precision,
  image_url text,
  site_name text,
  lat double precision,
  lon double precision,
  observed_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'approved' check (status in ('approved','pending','rejected')),
  created_at timestamptz not null default now()
);
alter table public.telescope_observations enable row level security;
drop policy if exists telescope_observations_public_read on public.telescope_observations;
create policy telescope_observations_public_read on public.telescope_observations
  for select to anon, authenticated using (status = 'approved');
revoke all on public.telescope_observations from anon, authenticated;
grant select on public.telescope_observations to anon, authenticated;
grant all on public.telescope_observations to service_role;
create index if not exists telescope_observations_observed_idx on public.telescope_observations(observed_at desc) where status = 'approved';
create index if not exists telescope_observations_partner_idx on public.telescope_observations(partner_key_id);
create index if not exists telescope_observations_pulse_idx on public.telescope_observations(pulse_id);
create index if not exists telescope_observations_device_type_idx on public.telescope_observations(device_type);
create index if not exists telescope_observations_protocol_idx on public.telescope_observations(protocol);
create index if not exists telescope_observations_target_idx on public.telescope_observations(lower(target_name));

-- 3) Dark-sky park readings -----------------------------------------------------------------------------------------
create table if not exists public.darksky_readings (
  id uuid primary key default gen_random_uuid(),
  partner_key_id uuid references public.partner_api_keys(id) on delete set null,
  park_name text not null,
  park_code text,
  region text,
  darksky_certified boolean not null default false,
  sensor_type text check (sensor_type in ('sqm_lu','sqm_le','sqm_lr','tess_w','allsky_camera','manual')),
  sqm_mag_arcsec2 double precision check (sqm_mag_arcsec2 is null or (sqm_mag_arcsec2 >= 10 and sqm_mag_arcsec2 <= 25)),
  bortle_class int check (bortle_class between 1 and 9),
  cloud_cover_pct double precision,
  temp_c double precision,
  humidity_pct double precision,
  lat double precision,
  lon double precision,
  elevation_m double precision,
  measured_at timestamptz not null default now(),
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'approved' check (status in ('approved','pending','rejected')),
  created_at timestamptz not null default now()
);
alter table public.darksky_readings enable row level security;
drop policy if exists darksky_readings_public_read on public.darksky_readings;
create policy darksky_readings_public_read on public.darksky_readings
  for select to anon, authenticated using (status = 'approved');
revoke all on public.darksky_readings from anon, authenticated;
grant select on public.darksky_readings to anon, authenticated;
grant all on public.darksky_readings to service_role;
create index if not exists darksky_readings_measured_idx on public.darksky_readings(measured_at desc) where status = 'approved';
create index if not exists darksky_readings_partner_idx on public.darksky_readings(partner_key_id);
create index if not exists darksky_readings_park_idx on public.darksky_readings(lower(park_name));
create index if not exists darksky_readings_certified_idx on public.darksky_readings(darksky_certified) where status = 'approved';
create index if not exists darksky_readings_bortle_idx on public.darksky_readings(bortle_class);

-- 4) Atomic usage counter used by api/_lib/partnerAuth.js (service role only) ---------------------------------------
create or replace function public.touch_partner_key(key_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.partner_api_keys
     set request_count = request_count + 1, last_used_at = now()
   where id = key_id;
$$;
revoke all on function public.touch_partner_key(uuid) from public, anon, authenticated;
grant execute on function public.touch_partner_key(uuid) to service_role;
