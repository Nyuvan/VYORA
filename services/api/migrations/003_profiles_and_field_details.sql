-- VYORA self-service onboarding: farmer profiles + farm/field detail columns

create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  language text not null default 'en' check (language in ('en', 'hi')),
  state text not null default '',
  district text not null default '',
  primary_crops jsonb not null default '[]'::jsonb,
  farming_experience_years integer check (
    farming_experience_years is null
    or (farming_experience_years >= 0 and farming_experience_years <= 100)
  ),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;
drop policy if exists profiles_owner_isolation on profiles;
create policy profiles_owner_isolation on profiles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table farms add column if not exists area_hectares numeric(12, 2);

alter table fields add column if not exists area_value numeric(12, 2);
alter table fields add column if not exists area_unit text not null default 'hectare';
alter table fields add column if not exists sowing_date date;
alter table crop_cycles add column if not exists sowing_date date;

update fields set area_value = area_hectares where area_value is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fields_area_unit_check') then
    alter table fields
      add constraint fields_area_unit_check check (area_unit in ('hectare', 'acre'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'fields_area_value_check') then
    alter table fields
      add constraint fields_area_value_check check (area_value is null or area_value >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'farms_area_hectares_check') then
    alter table farms
      add constraint farms_area_hectares_check check (area_hectares is null or area_hectares >= 0);
  end if;
end $$;
