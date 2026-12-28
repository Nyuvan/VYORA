-- VYORA initial schema (PostgreSQL / Supabase)
-- Apply with: npm run api:migrate

create extension if not exists pgcrypto;

create table if not exists farms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  district text not null,
  state text not null default 'Bihar',
  created_at timestamptz not null default now()
);

create table if not exists fields (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  farm_id uuid not null references farms(id) on delete cascade,
  name text not null,
  crop text not null default 'Maize',
  season text not null default 'Kharif',
  area_hectares numeric(10,2) not null default 0,
  soil_description text not null default '',
  soil_description_source text not null default 'Farmer-reported',
  soil_lab_available boolean not null default false,
  soil_lab_summary text,
  created_at timestamptz not null default now()
);

create table if not exists crop_cycles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  crop text not null default 'Maize',
  season text not null default 'Kharif',
  stage text not null default 'V6',
  created_at timestamptz not null default now()
);

create table if not exists observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  crop_stage text not null,
  symptoms jsonb not null default '[]'::jsonb,
  standing_water boolean not null default false,
  standing_water_hours integer,
  water_context text not null default 'normal_moisture',
  soil_test_available boolean not null default false,
  soil_test_notes text,
  notes text not null default '',
  photos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists photographs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  observation_id uuid not null references observations(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  storage_path text not null default '',
  note text not null default '',
  captured_at timestamptz not null default now()
);

create table if not exists assessments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  observation_id uuid not null references observations(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  engine_version text not null,
  version integer not null,
  valid boolean not null,
  epistemic_class text not null,
  primary_hypothesis text not null default '',
  supporting_evidence text not null default '',
  contradicting_evidence text not null default '',
  missing_evidence text not null default '',
  recommendation text not null default '',
  raw_result jsonb not null,
  created_at timestamptz not null default now(),
  unique (observation_id, engine_version, version)
);

create table if not exists diagnostic_hypotheses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  assessment_id uuid not null references assessments(id) on delete cascade,
  rank integer not null,
  title text not null,
  rationale text not null default '',
  supporting_evidence text not null default '',
  contradicting_evidence text not null default '',
  missing_evidence text not null default ''
);

create table if not exists evidence (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  assessment_id uuid not null references assessments(id) on delete cascade,
  kind text not null,
  text text not null,
  epistemic_class text not null
);

create table if not exists interventions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  kind text not null default 'intervention',
  title text not null,
  details text not null default '',
  action_taken text not null default ''
);

create table if not exists follow_ups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  observation_id uuid references observations(id) on delete set null,
  recorded_at timestamptz not null default now(),
  title text not null,
  details text not null default '',
  symptoms_observed jsonb not null default '[]'::jsonb,
  standing_water_observed boolean,
  measured_follow_up text
);

create table if not exists historical_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  kind text not null,
  entity_id text not null,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists idx_farms_owner on farms(owner_id);
create index if not exists idx_fields_owner_farm on fields(owner_id, farm_id);
create index if not exists idx_crop_cycles_owner_field on crop_cycles(owner_id, field_id);
create index if not exists idx_observations_owner_field on observations(owner_id, field_id, recorded_at);
create index if not exists idx_photographs_owner_observation on photographs(owner_id, observation_id);
create index if not exists idx_assessments_owner_field on assessments(owner_id, field_id, created_at);
create index if not exists idx_assessments_owner_observation on assessments(owner_id, observation_id);
create index if not exists idx_hypotheses_owner_assessment on diagnostic_hypotheses(owner_id, assessment_id);
create index if not exists idx_evidence_owner_assessment on evidence(owner_id, assessment_id);
create index if not exists idx_interventions_owner_field on interventions(owner_id, field_id, recorded_at);
create index if not exists idx_follow_ups_owner_field on follow_ups(owner_id, field_id, recorded_at);
create index if not exists idx_historical_events_owner_field on historical_events(owner_id, field_id, recorded_at);

-- Row level security: every row is scoped to the authenticated Supabase user.
alter table farms enable row level security;
alter table fields enable row level security;
alter table crop_cycles enable row level security;
alter table observations enable row level security;
alter table photographs enable row level security;
alter table assessments enable row level security;
alter table diagnostic_hypotheses enable row level security;
alter table evidence enable row level security;
alter table interventions enable row level security;
alter table follow_ups enable row level security;
alter table historical_events enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'farms','fields','crop_cycles','observations','photographs','assessments',
    'diagnostic_hypotheses','evidence','interventions','follow_ups','historical_events'
  ]
  loop
    execute format('drop policy if exists %I_owner_isolation on %I', t, t);
    execute format(
      'create policy %I_owner_isolation on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      t, t
    );
  end loop;
end $$;
