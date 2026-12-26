-- FARRACH PERFORMANCE · repositorio de videos oficiales de técnica.
-- Un solo repositorio para la APK y la web. Solo el administrador sube, revisa, aprueba y publica.
-- El servidor no deja publicar un video que no cumpla todos los criterios. Se puede ejecutar más de una vez.

create table if not exists public.exercise_videos (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                      -- identificador oficial: FP-BX-JAB-V1
  exercise_id text not null references public.exercises (id) on delete cascade,
  version integer not null check (version > 0),
  path text not null unique,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  duration_sec numeric(6,1) not null check (duration_sec > 0),
  size_bytes bigint not null,
  status text not null default 'revision' check (status in ('revision', 'aprobado', 'publicado', 'retirado')),
  checklist jsonb not null default '{}',
  validated_by text not null default '',          -- persona que validó la técnica
  notes text not null default '',
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  published_at timestamptz,
  unique (exercise_id, version)
);
-- Un ejercicio tiene como máximo un video publicado.
create unique index if not exists exercise_videos_one_published on public.exercise_videos (exercise_id) where status = 'publicado';

alter table public.exercise_videos enable row level security;
revoke all on public.exercise_videos from anon, authenticated;
grant select on public.exercise_videos to authenticated;
drop policy if exists exercise_videos_read on public.exercise_videos;
create policy exercise_videos_read on public.exercise_videos for select to authenticated
  using (public.is_admin() or (status = 'publicado' and public.is_active_client()));

-- Carpeta privada: se reproduce con enlaces temporales.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tecnica', 'tecnica', false, 52428800, array['video/mp4'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists technique_insert on storage.objects;
create policy technique_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tecnica' and public.is_admin() and name ~ '^[A-Za-z0-9_-]{1,80}/[0-9]{10,16}\.mp4$');
drop policy if exists technique_read on storage.objects;
create policy technique_read on storage.objects for select to authenticated
  using (bucket_id = 'tecnica' and (public.is_admin() or (public.is_active_client()
    and exists (select 1 from public.exercise_videos v where v.path = objects.name and v.status = 'publicado'))));
drop policy if exists technique_delete on storage.objects;
create policy technique_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tecnica' and public.is_admin());

-- Registra un video ya subido. El tamaño y el tipo se leen del archivo guardado, no de lo que diga la app.
create or replace function public.register_exercise_video(p_exercise_id text, p_path text, p_width integer, p_height integer, p_duration numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_version integer; v_meta jsonb;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede subir videos.'; end if;
  perform 1 from exercises where id = p_exercise_id for update;
  if not found then raise exception 'El ejercicio no existe.'; end if;
  select metadata into v_meta from storage.objects where bucket_id = 'tecnica' and name = p_path;
  if v_meta is null or split_part(p_path, '/', 1) <> p_exercise_id then raise exception 'No encontramos el archivo. Vuelve a subirlo.'; end if;
  if v_meta->>'mimetype' <> 'video/mp4' then raise exception 'El video debe ser un archivo MP4.'; end if;
  select coalesce(max(version), 0) + 1 into v_version from exercise_videos where exercise_id = p_exercise_id;
  insert into exercise_videos (code, exercise_id, version, path, width, height, duration_sec, size_bytes)
  values ('FP-' || upper(p_exercise_id) || '-V' || v_version, p_exercise_id, v_version, p_path, p_width, p_height, p_duration, coalesce((v_meta->>'size')::bigint, 0))
  returning id into v_id;
  return v_id;
end $$;

-- Aprobar: exige todos los criterios marcados, el nombre de quien validó la técnica y la calidad mínima.
create or replace function public.approve_exercise_video(p_id uuid, p_checklist jsonb, p_validated_by text, p_notes text default '') returns void
language plpgsql security definer set search_path = public as $$
declare v exercise_videos; k text;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede aprobar videos.'; end if;
  select * into v from exercise_videos where id = p_id for update;
  if not found then raise exception 'El video no existe.'; end if;
  if v.status <> 'revision' then raise exception 'Este video ya fue revisado.'; end if;
  if v.width < 1080 or v.height < 1920 then raise exception 'El video debe ser vertical y de al menos 1080 × 1920.'; end if;
  foreach k in array array['identidad', 'original', 'calidad', 'contenido', 'precision', 'validacion', 'compatibilidad', 'asociacion'] loop
    if coalesce(p_checklist->k, 'false'::jsonb) <> 'true'::jsonb then raise exception 'Falta cumplir un criterio: %.', k; end if;
  end loop;
  if length(btrim(coalesce(p_validated_by, ''))) < 3 then raise exception 'Escribe el nombre de quien validó la técnica.'; end if;
  update exercise_videos set status = 'aprobado', checklist = p_checklist, validated_by = left(btrim(p_validated_by), 80),
    notes = left(coalesce(p_notes, ''), 500), approved_at = now() where id = p_id;
end $$;

-- Publicar (solo aprobados; retira la versión anterior) o retirar.
create or replace function public.set_exercise_video_live(p_id uuid, p_live boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v exercise_videos;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede publicar videos.'; end if;
  select * into v from exercise_videos where id = p_id;
  if not found then raise exception 'El video no existe.'; end if;
  perform 1 from exercises where id = v.exercise_id for update;
  if p_live then
    if v.approved_at is null then raise exception 'Primero revisa y aprueba el video.'; end if;
    update exercise_videos set status = 'retirado' where exercise_id = v.exercise_id and status = 'publicado' and id <> p_id;
    update exercise_videos set status = 'publicado', published_at = now() where id = p_id;
  else
    update exercise_videos set status = 'retirado' where id = p_id and status = 'publicado';
  end if;
end $$;

-- Borra la ficha y devuelve la ruta del archivo para borrarlo del almacenamiento.
create or replace function public.delete_exercise_video(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v exercise_videos;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede borrar videos.'; end if;
  select * into v from exercise_videos where id = p_id for update;
  if not found then raise exception 'El video no existe.'; end if;
  if v.status = 'publicado' then raise exception 'Retira el video antes de borrarlo.'; end if;
  delete from exercise_videos where id = p_id;
  return v.path;
end $$;

revoke all on function public.register_exercise_video(text, text, integer, integer, numeric) from public, anon;
revoke all on function public.approve_exercise_video(uuid, jsonb, text, text) from public, anon;
revoke all on function public.set_exercise_video_live(uuid, boolean) from public, anon;
revoke all on function public.delete_exercise_video(uuid) from public, anon;
grant execute on function public.register_exercise_video(text, text, integer, integer, numeric) to authenticated;
grant execute on function public.approve_exercise_video(uuid, jsonb, text, text) to authenticated;
grant execute on function public.set_exercise_video_live(uuid, boolean) to authenticated;
grant execute on function public.delete_exercise_video(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.exercise_videos;
  end if;
exception when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
