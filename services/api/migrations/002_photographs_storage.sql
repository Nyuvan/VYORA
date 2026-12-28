-- VYORA private field-photograph storage (Supabase Storage + photograph metadata)

alter table photographs add column if not exists field_id uuid references fields(id) on delete cascade;
alter table photographs add column if not exists size_bytes integer not null default 0;
alter table photographs add column if not exists storage_bucket text not null default 'field-photos';
alter table photographs add column if not exists created_at timestamptz not null default now();

create index if not exists idx_photographs_owner_field on photographs(owner_id, field_id);
create index if not exists idx_photographs_owner_observation on photographs(owner_id, observation_id);

-- Private bucket: uploads and signed URLs go through the owner-checked API using the service role.
-- No public bucket access is granted.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('field-photos', 'field-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- Defense-in-depth: an authenticated Supabase user can only read objects under their own uid prefix.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute 'drop policy if exists vyora_photos_owner_select on storage.objects';
    execute $policy$
      create policy vyora_photos_owner_select on storage.objects
        for select to authenticated
        using (
          bucket_id = 'field-photos'
          and (storage.foldername(name))[1] = auth.uid()::text
        )
    $policy$;
  end if;
end $$;
