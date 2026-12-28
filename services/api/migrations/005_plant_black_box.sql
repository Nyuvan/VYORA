-- Milestone 5: Plant Black Box — append-only timeline, crop-cycle lifecycle,
-- interventions and follow-ups, comparison/evolution support.

-- 1) Extend the existing append-only field history into the structured timeline.
alter table historical_events add column if not exists event_type text;
alter table historical_events add column if not exists source_record_id text;
alter table historical_events add column if not exists provenance text not null default 'farmer_reported';
alter table historical_events add column if not exists created_at timestamptz not null default now();

update historical_events
set source_record_id = coalesce(source_record_id, entity_id),
    event_type = case kind
  when 'field_created' then 'field_created'
  when 'observation' then 'observation_submitted'
  when 'assessment' then 'assessment_generated'
  when 'intervention' then 'intervention_recorded'
  when 'follow_up' then 'follow_up_scheduled'
  else coalesce(event_type, 'field_info_updated')
end
where event_type is null;

update historical_events set provenance = 'observed'
where kind in ('observation', 'photograph') and provenance = 'farmer_reported';
update historical_events set provenance = 'inferred'
where kind = 'assessment' and provenance = 'farmer_reported';

alter table historical_events alter column event_type set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'historical_events_provenance_check') then
    alter table historical_events
      add constraint historical_events_provenance_check
      check (provenance in ('observed', 'farmer_reported', 'measured', 'inferred', 'illustrative', 'missing'));
  end if;
end $$;

create index if not exists idx_historical_events_timeline
  on historical_events(owner_id, field_id, recorded_at desc, created_at desc, id desc);
create index if not exists idx_historical_events_event_type
  on historical_events(owner_id, field_id, event_type);

drop policy if exists historical_events_owner_isolation on historical_events;
drop policy if exists historical_events_owner_select on historical_events;
drop policy if exists historical_events_owner_insert on historical_events;
create policy historical_events_owner_select on historical_events
  for select using (owner_id = auth.uid());
create policy historical_events_owner_insert on historical_events
  for insert with check (owner_id = auth.uid());

-- History rows are append-only: updates are rejected at the database layer.
-- Deletes are kept for FK cascade cleanup (account/field deletion).
create or replace function vyora_append_only_guard() returns trigger
language plpgsql as $$
begin
  raise exception 'Append-only historical record cannot be updated';
end $$;

drop trigger if exists historical_events_append_only on historical_events;
create trigger historical_events_append_only
  before update on historical_events
  for each row execute function vyora_append_only_guard();

-- 2) Crop-cycle lifecycle metadata.
alter table crop_cycles add column if not exists harvest_date date;
alter table crop_cycles add column if not exists harvest_quantity numeric(12, 3);
alter table crop_cycles add column if not exists harvest_unit text;
alter table crop_cycles add column if not exists notes text not null default '';
alter table crop_cycles add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'crop_cycles_harvest_quantity_check') then
    alter table crop_cycles
      add constraint crop_cycles_harvest_quantity_check
      check (harvest_quantity is null or harvest_quantity >= 0);
  end if;
end $$;

create table if not exists crop_stage_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid not null references fields(id) on delete cascade,
  crop_cycle_id uuid not null references crop_cycles(id) on delete cascade,
  stage text not null check (stage in (
    'land_preparation', 'sowing', 'germination', 'vegetative_growth',
    'tasseling', 'silking', 'grain_filling', 'maturity', 'harvest'
  )),
  observed_on date not null,
  recorded_at timestamptz not null default now(),
  provenance text not null default 'farmer_reported'
    check (provenance in ('observed', 'farmer_reported', 'measured', 'inferred', 'illustrative', 'missing')),
  notes text not null default '',
  supersedes_stage_id uuid references crop_stage_history(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_crop_stage_history_owner_field
  on crop_stage_history(owner_id, field_id, observed_on desc, recorded_at desc, id desc);
create index if not exists idx_crop_stage_history_crop_cycle
  on crop_stage_history(owner_id, crop_cycle_id);

alter table crop_stage_history enable row level security;
drop policy if exists crop_stage_history_owner_isolation on crop_stage_history;
drop policy if exists crop_stage_history_owner_select on crop_stage_history;
drop policy if exists crop_stage_history_owner_insert on crop_stage_history;
create policy crop_stage_history_owner_select on crop_stage_history
  for select using (owner_id = auth.uid());
create policy crop_stage_history_owner_insert on crop_stage_history
  for insert with check (owner_id = auth.uid());

drop trigger if exists crop_stage_history_append_only on crop_stage_history;
create trigger crop_stage_history_append_only
  before update on crop_stage_history
  for each row execute function vyora_append_only_guard();

-- 3) Structured interventions (farmer-recorded; no generated prescriptions).
alter table interventions add column if not exists intervention_type text;
alter table interventions add column if not exists product text;
alter table interventions add column if not exists quantity numeric(12, 3);
alter table interventions add column if not exists unit text;
alter table interventions add column if not exists notes text;
alter table interventions add column if not exists crop_cycle_id uuid references crop_cycles(id) on delete set null;
alter table interventions add column if not exists created_at timestamptz not null default now();

update interventions set intervention_type = coalesce(intervention_type, 'other') where intervention_type is null;
update interventions set notes = coalesce(notes, details, '') where notes is null;
alter table interventions alter column intervention_type set default 'other';
alter table interventions alter column intervention_type set not null;
alter table interventions alter column notes set default '';
alter table interventions alter column notes set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'interventions_type_check') then
    alter table interventions
      add constraint interventions_type_check
      check (intervention_type in ('irrigation', 'drainage', 'fertilizer', 'crop_protection', 'weeding', 'other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'interventions_quantity_check') then
    alter table interventions
      add constraint interventions_quantity_check
      check (quantity is null or quantity >= 0);
  end if;
end $$;

create index if not exists idx_interventions_owner_field_created
  on interventions(owner_id, field_id, recorded_at desc, created_at desc, id desc);

-- 4) Follow-ups with scheduling, status, completion timestamp and outcome notes.
alter table follow_ups add column if not exists due_date date;
alter table follow_ups add column if not exists reason text;
alter table follow_ups add column if not exists assessment_id uuid references assessments(id) on delete set null;
alter table follow_ups add column if not exists crop_cycle_id uuid references crop_cycles(id) on delete set null;
alter table follow_ups add column if not exists status text not null default 'pending';
alter table follow_ups add column if not exists completed_at timestamptz;
alter table follow_ups add column if not exists outcome_notes text;
alter table follow_ups add column if not exists created_at timestamptz not null default now();

-- Pre-M5 follow-up rows were completed field checks logged at recorded_at, not pending reminders.
update follow_ups
set status = 'completed',
    completed_at = coalesce(completed_at, recorded_at),
    due_date = coalesce(due_date, (recorded_at at time zone 'UTC')::date),
    reason = coalesce(reason, title)
where completed_at is null;

update follow_ups set reason = coalesce(reason, title) where reason is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'follow_ups_status_check') then
    alter table follow_ups
      add constraint follow_ups_status_check
      check (status in ('pending', 'completed', 'cancelled'));
  end if;
end $$;

create index if not exists idx_follow_ups_owner_field_status
  on follow_ups(owner_id, field_id, status, due_date, recorded_at desc, created_at desc, id desc);
