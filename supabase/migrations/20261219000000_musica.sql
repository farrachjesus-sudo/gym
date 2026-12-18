-- FARRACH PERFORMANCE · música elegida por el administrador.
-- Una fila con la pista de cada ambiente (vacío = la pista original de la app) y si la música está activada.
-- La leen las personas con sesión (clientes y administrador); solo el administrador la cambia.
-- Los archivos que sube el administrador van a la carpeta pública «music» del almacenamiento:
-- cualquiera con el enlace puede escucharlos, pero solo el administrador puede subir, cambiar o borrar.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

create table if not exists public.music_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  prep_title text not null default '' check (char_length(prep_title) <= 80),
  prep_source text not null default '' check (char_length(prep_source) <= 500 and (prep_source = '' or prep_source ~ '^https://[^\s/?#]+\.[^\s]+$' or prep_source ~ '^storage:music/[A-Za-z0-9._/-]+$')),
  train_title text not null default '' check (char_length(train_title) <= 80),
  train_source text not null default '' check (char_length(train_source) <= 500 and (train_source = '' or train_source ~ '^https://[^\s/?#]+\.[^\s]+$' or train_source ~ '^storage:music/[A-Za-z0-9._/-]+$')),
  finish_title text not null default '' check (char_length(finish_title) <= 80),
  finish_source text not null default '' check (char_length(finish_source) <= 500 and (finish_source = '' or finish_source ~ '^https://[^\s/?#]+\.[^\s]+$' or finish_source ~ '^storage:music/[A-Za-z0-9._/-]+$')),
  updated_at timestamptz not null default now()
);
insert into public.music_settings (id) values (true) on conflict (id) do nothing;

alter table public.music_settings enable row level security;
drop policy if exists music_read on public.music_settings;
create policy music_read on public.music_settings for select to authenticated using (true);
drop policy if exists music_admin on public.music_settings;
create policy music_admin on public.music_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.music_settings from anon, authenticated;
grant select on public.music_settings to authenticated;
grant update (enabled, prep_title, prep_source, train_title, train_source, finish_title, finish_source, updated_at)
  on public.music_settings to authenticated;

-- Carpeta de audio: pública para escuchar, máx. 25 MB por archivo, solo formatos de audio.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('music', 'music', true, 26214400,
  array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/wave'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists music_files_admin_insert on storage.objects;
create policy music_files_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'music' and public.is_admin());
drop policy if exists music_files_admin_update on storage.objects;
create policy music_files_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'music' and public.is_admin()) with check (bucket_id = 'music' and public.is_admin());
drop policy if exists music_files_admin_delete on storage.objects;
create policy music_files_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'music' and public.is_admin());

-- Los clientes reciben los cambios al instante.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.music_settings;
  end if;
end $$;
