-- FARRACH PERFORMANCE · INSTALACIÓN COMPLETA DEL SERVIDOR (todas las migraciones en un solo archivo).
-- Pega TODO este archivo en Supabase → SQL Editor → New query y pulsa Run, una sola vez, en un proyecto NUEVO.
-- Al final aparece el código de instalación (setup_code): guárdalo y no lo compartas.

-- ================================================================
-- 20261217000000_farrach_performance.sql
-- ================================================================
-- =====================================================================================
-- FARRACH PERFORMANCE — Backend en línea (Supabase: Postgres + Auth + API + Realtime)
--
-- Las reglas del negocio se aplican EN EL SERVIDOR (la app nunca es de confianza):
--   · Un único administrador principal (código de instalación de un solo uso).
--   · Nadie se registra libremente: una cuenta de cliente solo se crea con el código de
--     activación que el administrador genera al confirmar una inscripción PAGADA.
--   · Una inscripción solo pasa a "pagada" con pagos CONFIRMADOS por el administrador que
--     cubran ₡2.000. Ningún botón del cliente puede marcarla.
--   · Grupos reducidos: máximo 6 plazas, comprobado con bloqueo de fila (reservas simultáneas).
--   · Cada cliente solo puede leer y escribir sus propios datos (Row Level Security).
--
-- Importes en colones costarricenses (CRC), enteros.
-- Ejecuta este archivo UNA vez en el editor SQL del proyecto (o `supabase db push`).
-- Al final muestra el CÓDIGO DE INSTALACIÓN que pide la app para crear al administrador.
-- =====================================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- esquema privado
-- No se expone por la API: códigos de instalación, activación y restablecimiento.
create schema if not exists app_private;
revoke all on schema app_private from public;

create table app_private.config (
  id boolean primary key default true check (id),
  setup_code text
);
insert into app_private.config (setup_code) values (null);

create table app_private.account_codes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('activation', 'reset')),
  email text not null,
  code_hash text not null,
  enrollment_id text,
  user_id uuid,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on app_private.account_codes (email, kind);

-- Código legible de 10 caracteres (~49 bits), sin caracteres ambiguos: XXXXX-XXXXX
create or replace function app_private.new_code() returns text
language plpgsql volatile set search_path = pg_catalog, public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  b bytea := extensions.gen_random_bytes(10);
  out text := '';
begin
  for i in 0..9 loop
    out := out || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
    if i = 4 then out := out || '-'; end if;
  end loop;
  return out;
end $$;

create or replace function app_private.norm_code(c text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(c, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create or replace function app_private.hash_code(c text) returns text
language sql immutable as $$ select encode(extensions.digest(app_private.norm_code(c), 'sha256'), 'hex') $$;

create or replace function app_private.password_problem(pw text) returns text
language sql immutable as $$
  select case
    when length(coalesce(pw, '')) < 10 then 'La contraseña debe tener al menos 10 caracteres.'
    when pw !~ '[A-Za-z]' or pw !~ '[0-9]' then 'Usa letras y números.'
  end $$;

-- ---------------------------------------------------------------- perfiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'client' check (role in ('admin', 'client')),
  status text not null default 'active' check (status in ('pending', 'active', 'suspended')),
  name text not null,
  email text not null unique,
  phone text not null default '',
  goal text not null default '',
  experience text not null default '',
  modality text not null default 'personal' check (modality in ('personal', 'grupo')),
  relevant_info text not null default '',
  consent_given boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);
-- Un único administrador principal.
create unique index one_admin on public.profiles ((role)) where role = 'admin';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;
create or replace function public.is_active_client() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'client' and status = 'active');
$$;

-- ---------------------------------------------------------------- inscripciones
create table public.enrollments (
  id text primary key default gen_random_uuid()::text,
  full_name text not null check (length(full_name) between 3 and 120),
  email text not null,
  phone text not null default '',
  goal text not null default '',
  experience text not null default '',
  modality text not null check (modality in ('personal', 'grupo')),
  relevant_info text not null default '',
  consent_given boolean not null default false,
  fee_crc integer not null default 2000 check (fee_crc = 2000),
  status text not null default 'solicitada'
    check (status in ('solicitada', 'pendiente_pago', 'pagada', 'confirmada', 'rechazada')),
  user_id uuid references public.profiles (id) on delete set null,
  confirmation_code text unique,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Sin consentimiento no se guarda información personal sensible.
  check (consent_given or relevant_info = '')
);

-- ---------------------------------------------------------------- pagos
create table public.payments (
  id text primary key default gen_random_uuid()::text,
  enrollment_id text references public.enrollments (id) on delete set null,
  client_id uuid references public.profiles (id) on delete set null,
  payer_name text not null,
  concept text not null check (concept in ('inscripcion', 'sesion', 'paquete', 'plan', 'otro')),
  amount_crc integer not null check (amount_crc > 0),
  method text not null check (method in ('efectivo', 'sinpe_movil', 'transferencia', 'tarjeta', 'otro')),
  reference text not null default '',
  paid_at timestamptz not null,
  status text not null default 'registrado' check (status in ('registrado', 'confirmado', 'anulado')),
  provider text not null default 'manual',
  recorded_by uuid references public.profiles (id) on delete set null,
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Una inscripción solo pasa a 'pagada' o 'confirmada' si hay pagos CONFIRMADOS que cubran la tarifa.
create or replace function public.tg_enrollment_paid_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('pagada', 'confirmada') and new.status is distinct from old.status then
    if coalesce((select sum(amount_crc) from payments
                 where enrollment_id = new.id and concept = 'inscripcion' and status = 'confirmado'), 0) < new.fee_crc then
      raise exception 'No hay pagos confirmados que cubran la inscripción.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger enrollment_paid_guard before update on public.enrollments
  for each row execute function public.tg_enrollment_paid_guard();

-- ---------------------------------------------------------------- catálogo y contenido
create table public.prices (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  description text not null default '',
  amount_crc integer not null check (amount_crc >= 0),
  active boolean not null default true
);
create table public.exercises (
  id text primary key,
  name text not null,
  area text not null check (area in ('boxeo', 'fuerza', 'preparacion', 'funcional')),
  category text not null default '',
  level text not null default 'inicial' check (level in ('inicial', 'intermedio', 'avanzado')),
  equipment text not null default '',
  muscles text not null default '',
  instructions text[] not null default '{}',
  safety text[] not null default '{}',
  demo_url text
);
create table public.timer_presets (
  id text primary key,
  name text not null,
  prep_sec integer not null check (prep_sec >= 0),
  work_sec integer not null check (work_sec > 0),
  rest_sec integer not null check (rest_sec >= 0),
  cycles integer not null check (cycles between 1 and 99),
  exercises text[] not null default '{}',
  sounds boolean not null default true,
  music boolean not null default true
);
create table public.routines (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  area text not null check (area in ('boxeo', 'fuerza', 'preparacion', 'funcional')),
  description text not null default '',
  items jsonb not null default '[]',
  timer_preset_id text references public.timer_presets (id) on delete set null,
  updated_at timestamptz not null default now()
);
create table public.routine_assignments (
  routine_id text references public.routines (id) on delete cascade,
  client_id uuid references public.profiles (id) on delete cascade,
  primary key (routine_id, client_id)
);
create table public.posts (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  body text not null default '',
  area text not null default 'general' check (area in ('general', 'boxeo', 'fuerza', 'preparacion', 'funcional')),
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- sesiones y reservas
create table public.sessions (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  modality text not null check (modality in ('personal', 'grupo')),
  area text not null check (area in ('boxeo', 'fuerza', 'preparacion', 'funcional')),
  starts_at timestamptz not null,
  duration_min integer not null check (duration_min > 0),
  -- Grupos reducidos: máximo 6. Personal: 1.
  capacity integer not null check (capacity >= 1 and capacity <= case when modality = 'grupo' then 6 else 1 end),
  location text not null default '',
  notes text not null default '',
  client_id uuid references public.profiles (id) on delete set null,
  cancelled boolean not null default false
);
create table public.bookings (
  id text primary key default gen_random_uuid()::text,
  session_id text not null references public.sessions (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'reservada' check (status in ('reservada', 'cancelada', 'asistio', 'no_asistio')),
  created_at timestamptz not null default now()
);
create unique index one_active_booking on public.bookings (session_id, client_id) where status <> 'cancelada';
create index on public.bookings (client_id);

-- Impide superar las plazas incluso con reservas simultáneas (bloquea la fila de la sesión).
create or replace function public.tg_booking_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare s sessions;
begin
  if new.status = 'cancelada' then return new; end if;
  select * into s from sessions where id = new.session_id for update;
  if s.cancelled then raise exception 'La sesión fue cancelada.'; end if;
  if tg_op = 'INSERT' and s.starts_at <= now() then raise exception 'La sesión ya comenzó o terminó.'; end if;
  if s.modality = 'personal' and s.client_id is not null and s.client_id <> new.client_id then
    raise exception 'Sesión personal asignada a otro cliente.';
  end if;
  if tg_op = 'UPDATE' and old.status <> 'cancelada' then return new; end if; -- ya ocupaba plaza
  if (select count(*) from bookings where session_id = new.session_id and status <> 'cancelada' and id <> new.id) >= s.capacity then
    raise exception 'No quedan plazas disponibles.';
  end if;
  return new;
end $$;
create trigger booking_capacity before insert or update on public.bookings
  for each row execute function public.tg_booking_capacity();

-- No se puede bajar la capacidad por debajo de las reservas existentes.
create or replace function public.tg_session_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare booked integer;
begin
  select count(*) into booked from bookings where session_id = new.id and status <> 'cancelada';
  if new.capacity < booked then
    raise exception 'Ya hay % reservas; no se puede bajar a %.', booked, new.capacity;
  end if;
  return new;
end $$;
create trigger session_capacity before update of capacity on public.sessions
  for each row execute function public.tg_session_capacity();

-- ---------------------------------------------------------------- progreso y mensajes
create table public.workout_logs (
  id text primary key default gen_random_uuid()::text,
  client_id uuid not null references public.profiles (id) on delete cascade,
  routine_id text references public.routines (id) on delete set null,
  title text not null,
  date timestamptz not null default now(),
  entries jsonb not null default '[]',
  completed boolean not null default true,
  duration_sec integer,
  rpe integer check (rpe between 1 and 10),
  notes text not null default ''
);
create index on public.workout_logs (client_id);
create table public.measurements (
  id text primary key default gen_random_uuid()::text,
  client_id uuid not null references public.profiles (id) on delete cascade,
  date timestamptz not null default now(),
  weight_kg numeric, body_fat_pct numeric, waist_cm numeric, chest_cm numeric, arm_cm numeric, thigh_cm numeric,
  notes text not null default ''
);
create index on public.measurements (client_id);
create table public.messages (
  id text primary key default gen_random_uuid()::text,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid references public.profiles (id) on delete cascade, -- null = comunicado a todos
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table public.message_reads (
  message_id text references public.messages (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  primary key (message_id, user_id)
);
create table public.preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}'
);

-- ================================================================ ROW LEVEL SECURITY
do $$ declare t text; begin
  foreach t in array array['profiles','enrollments','payments','prices','exercises','timer_presets','routines',
    'routine_assignments','posts','sessions','bookings','workout_logs','measurements','messages','message_reads','preferences']
  loop
    execute format('alter table public.%I enable row level security', t);
    -- El administrador tiene acceso total.
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Perfiles: cada cliente ve el suyo y el del entrenador (para "Mi entrenador").
-- No hay política de UPDATE para clientes: no pueden cambiar su rol ni su estado.
create policy profile_read on public.profiles for select to authenticated using (id = auth.uid() or role = 'admin');

create policy enroll_own on public.enrollments for select to authenticated using (user_id = auth.uid());
-- Pagos: el cliente solo LEE los suyos. Nunca los crea ni los confirma.
create policy pay_own on public.payments for select to authenticated using (client_id = auth.uid());

create policy prices_read on public.prices for select to authenticated using (public.is_active_client() and active);
create policy ex_read on public.exercises for select to authenticated using (public.is_active_client());
create policy tp_read on public.timer_presets for select to authenticated using (public.is_active_client());
create policy posts_read on public.posts for select to authenticated using (public.is_active_client() and published);
create policy ra_own on public.routine_assignments for select to authenticated using (client_id = auth.uid());
create policy routines_own on public.routines for select to authenticated using (
  public.is_active_client() and id in (select routine_id from routine_assignments where client_id = auth.uid()));

-- Sesiones: grupales abiertas, personales del propio cliente o en las que tiene reserva.
create policy sessions_read on public.sessions for select to authenticated using (
  public.is_active_client() and (
    (not cancelled and (modality = 'grupo' or client_id = auth.uid()))
    or id in (select session_id from bookings where client_id = auth.uid())));

-- Reservas: el cliente lee las suyas. Las crea y cancela solo con book_session / cancel_booking.
create policy book_read on public.bookings for select to authenticated using (client_id = auth.uid());

-- Progreso: solo lo propio.
create policy logs_own on public.workout_logs for all to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid() and public.is_active_client());
create policy meas_own on public.measurements for all to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid() and public.is_active_client());

-- Mensajes: el cliente lee lo que envió, lo que recibió y los comunicados; solo escribe a su entrenador.
create policy msg_read on public.messages for select to authenticated using (
  public.is_active_client() and (from_id = auth.uid() or to_id = auth.uid() or to_id is null));
create policy msg_send on public.messages for insert to authenticated with check (
  public.is_active_client() and from_id = auth.uid()
  and to_id = (select id from profiles where role = 'admin'));
create policy reads_own on public.message_reads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy prefs_own on public.preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Permisos de tabla: los visitantes sin sesión (anon) no acceden a ninguna tabla.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ================================================================ ALTA DE CUENTAS
-- Toda cuenta nueva de Auth debe traer un código válido; si no, el registro se rechaza.
create or replace function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c app_private.account_codes;
  e enrollments;
  cfg app_private.config;
begin
  if meta ? 'setup_code' then
    select * into cfg from app_private.config;
    if exists (select 1 from profiles where role = 'admin') then
      raise exception 'Ya existe un administrador principal.';
    end if;
    if cfg.setup_code is null or app_private.norm_code(meta ->> 'setup_code') <> app_private.norm_code(cfg.setup_code) then
      raise exception 'Código de instalación incorrecto.';
    end if;
    insert into profiles (id, role, status, name, email, phone)
    values (new.id, 'admin', 'active', left(trim(coalesce(meta ->> 'name', 'Administrador')), 120),
            lower(new.email), left(trim(coalesce(meta ->> 'phone', '')), 30));
    update app_private.config set setup_code = null where id; -- un solo uso
    return new;
  end if;

  if meta ? 'activation_code' then
    select * into c from app_private.account_codes
      where kind = 'activation' and email = lower(new.email) and expires_at > now() and attempts < 10
        and code_hash = app_private.hash_code(meta ->> 'activation_code')
      limit 1;
    if not found then raise exception 'Código de activación no válido o vencido.'; end if;
    select * into e from enrollments where id = c.enrollment_id and status = 'confirmada' and user_id is null;
    if not found then raise exception 'La inscripción no está confirmada.'; end if;
    insert into profiles (id, role, status, name, email, phone, goal, experience, modality, relevant_info, consent_given, consent_at)
    values (new.id, 'client', 'active', e.full_name, lower(new.email), e.phone, e.goal, e.experience, e.modality,
            e.relevant_info, e.consent_given, case when e.consent_given then e.created_at end);
    update enrollments set user_id = new.id where id = e.id;
    update payments set client_id = new.id where enrollment_id = e.id;
    delete from app_private.account_codes where id = c.id;
    return new;
  end if;

  raise exception 'Registro no permitido. Solicita tu inscripción en la app.';
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- ================================================================ FUNCIONES DE LA API
create or replace function app_private.require_admin() returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Acceso restringido al administrador.'; end if;
  return auth.uid();
end $$;

-- ----- públicas (sin sesión) -----
create or replace function public.has_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where role = 'admin');
$$;

/** Comprueba el código de activación ANTES de crear la cuenta (y cuenta los intentos fallidos). */
create or replace function public.check_activation_code(p_email text, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  select exists (select 1 from app_private.account_codes
    where kind = 'activation' and email = lower(trim(p_email)) and expires_at > now() and attempts < 10
      and code_hash = app_private.hash_code(p_code)) into ok;
  if ok then return 'ok'; end if;
  update app_private.account_codes set attempts = attempts + 1
    where kind = 'activation' and email = lower(trim(p_email)) and expires_at > now();
  if exists (select 1 from profiles where email = lower(trim(p_email))) then return 'exists'; end if;
  return 'invalid';
end $$;

create or replace function public.check_setup_code(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where role = 'admin')
     and exists (select 1 from app_private.config where setup_code is not null
                 and app_private.norm_code(setup_code) = app_private.norm_code(p_code));
$$;

create or replace function public.submit_enrollment(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p ->> 'email', '')));
  v_name text := left(trim(coalesce(p ->> 'fullName', '')), 120);
  v_phone text := left(trim(coalesce(p ->> 'phone', '')), 30);
  v_goal text := left(trim(coalesce(p ->> 'goal', '')), 500);
  v_info text := left(trim(coalesce(p ->> 'relevantInfo', '')), 2000);
  v_consent boolean := coalesce((p ->> 'consentGiven')::boolean, false);
  v_modality text := coalesce(p ->> 'modality', 'personal');
  v_id text;
begin
  if length(v_name) < 3 then raise exception 'Indica tu nombre completo.'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Correo electrónico no válido.'; end if;
  if v_phone !~ '^(\+?506)?\s?\d{4}[-\s]?\d{4}$' then raise exception 'Teléfono no válido (8 dígitos, ej. 8888-8888).'; end if;
  if v_goal = '' then raise exception 'Cuéntanos tu objetivo deportivo.'; end if;
  if v_info <> '' and not v_consent then raise exception 'Para guardar tu información personal necesitamos tu consentimiento.'; end if;
  if v_modality not in ('personal', 'grupo') then raise exception 'Modalidad no válida.'; end if;
  if exists (select 1 from profiles where email = v_email) then raise exception 'Ya existe una cuenta con este correo.'; end if;
  if exists (select 1 from enrollments where email = v_email and status not in ('rechazada', 'confirmada')) then
    raise exception 'Ya hay una solicitud en curso con este correo.';
  end if;
  insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given)
  values (v_name, v_email, v_phone, v_goal, left(trim(coalesce(p ->> 'experience', '')), 500), v_modality,
          case when v_consent then v_info else '' end, v_consent)
  returning id into v_id;
  return v_id;
end $$;

/** Canjea el código de restablecimiento que entregó el entrenador y fija una contraseña nueva. */
create or replace function public.redeem_reset_code(p_email text, p_code text, p_password text) returns text
language plpgsql security definer set search_path = public as $$
declare c app_private.account_codes; problem text;
begin
  problem := app_private.password_problem(p_password);
  if problem is not null then return problem; end if;
  select * into c from app_private.account_codes
    where kind = 'reset' and email = lower(trim(p_email)) and expires_at > now() and attempts < 5
      and code_hash = app_private.hash_code(p_code)
    limit 1;
  if not found then
    update app_private.account_codes set attempts = attempts + 1
      where kind = 'reset' and email = lower(trim(p_email)) and expires_at > now();
    return 'Código no válido o vencido. Pide uno nuevo a tu entrenador.';
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = c.user_id;
  delete from auth.sessions where user_id = c.user_id; -- cierra la sesión en otros teléfonos
  delete from app_private.account_codes where id = c.id;
  return 'ok';
end $$;

-- ----- administrador: inscripciones -----
create or replace function public.set_enrollment_status(p_id text, p_to text) returns void
language plpgsql security definer set search_path = public as $$
declare e enrollments; allowed text[];
begin
  perform app_private.require_admin();
  select * into e from enrollments where id = p_id for update;
  if not found then raise exception 'Inscripción no encontrada.'; end if;
  allowed := case e.status
    when 'solicitada' then array['pendiente_pago', 'rechazada']
    when 'pendiente_pago' then array['pagada', 'rechazada']
    when 'pagada' then array['rechazada'] -- "confirmada" solo con confirm_enrollment
    when 'rechazada' then array['solicitada']
    else array[]::text[] end;
  if not p_to = any (allowed) then raise exception 'No se puede pasar de "%" a "%".', e.status, p_to; end if;
  update enrollments set status = p_to where id = p_id; -- el trigger exige pagos confirmados para "pagada"
end $$;

/**
 * Confirma una inscripción PAGADA y genera el código de activación (14 días) que el cliente usa
 * en "Activar mi cuenta" para crear su contraseña. Devuelve el código en claro una sola vez.
 */
create or replace function public.confirm_enrollment(p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e enrollments; v_code text := app_private.new_code(); v_conf text;
begin
  perform app_private.require_admin();
  select * into e from enrollments where id = p_id for update;
  if not found then raise exception 'Inscripción no encontrada.'; end if;
  if e.status <> 'pagada' then raise exception 'La inscripción debe estar pagada (pago confirmado) antes de confirmarla.'; end if;
  if exists (select 1 from profiles where email = e.email) then raise exception 'Ya existe una cuenta con ese correo.'; end if;
  v_conf := 'FP-' || extract(year from now())::int || '-' || upper(encode(extensions.gen_random_bytes(3), 'hex'));
  update enrollments set status = 'confirmada', confirmation_code = v_conf, confirmed_at = now() where id = p_id;
  delete from app_private.account_codes where kind = 'activation' and email = e.email;
  insert into app_private.account_codes (kind, email, code_hash, enrollment_id, expires_at)
  values ('activation', e.email, app_private.hash_code(v_code), e.id, now() + interval '14 days');
  return jsonb_build_object('activation_code', v_code, 'confirmation_code', v_conf);
end $$;

/** Nuevo código de activación si el cliente perdió el suyo o venció. */
create or replace function public.new_activation_code(p_enrollment_id text) returns text
language plpgsql security definer set search_path = public as $$
declare e enrollments; v_code text := app_private.new_code();
begin
  perform app_private.require_admin();
  select * into e from enrollments where id = p_enrollment_id;
  if not found or e.status <> 'confirmada' or e.user_id is not null then
    raise exception 'Solo para inscripciones confirmadas cuya cuenta aún no se activó.';
  end if;
  delete from app_private.account_codes where kind = 'activation' and email = e.email;
  insert into app_private.account_codes (kind, email, code_hash, enrollment_id, expires_at)
  values ('activation', e.email, app_private.hash_code(v_code), e.id, now() + interval '14 days');
  return v_code;
end $$;

-- ----- administrador: pagos -----
create or replace function public.record_payment(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := app_private.require_admin(); v_id text; v_amount integer;
begin
  v_amount := (p ->> 'amountCRC')::integer;
  if v_amount is null or v_amount <= 0 then raise exception 'Importe no válido.'; end if;
  if (p ->> 'enrollmentId') is not null and not exists (select 1 from enrollments where id = p ->> 'enrollmentId') then
    raise exception 'Inscripción no encontrada.';
  end if;
  insert into payments (enrollment_id, client_id, payer_name, concept, amount_crc, method, reference, paid_at, notes, recorded_by)
  values (p ->> 'enrollmentId', nullif(p ->> 'clientId', '')::uuid, left(trim(coalesce(p ->> 'payerName', '')), 120),
          p ->> 'concept', v_amount, p ->> 'method', left(trim(coalesce(p ->> 'reference', '')), 120),
          (p ->> 'paidAt')::timestamptz, left(trim(coalesce(p ->> 'notes', '')), 500), v_admin)
  returning id into v_id;
  return v_id; -- queda "registrado": NO cuenta hasta que se confirme
end $$;

create or replace function public.confirm_payment(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := app_private.require_admin(); pay payments; e enrollments;
begin
  select * into pay from payments where id = p_id for update;
  if not found then raise exception 'Pago no encontrado.'; end if;
  if pay.status <> 'registrado' then raise exception 'Solo se pueden confirmar pagos registrados.'; end if;
  update payments set status = 'confirmado', confirmed_by = v_admin, confirmed_at = now() where id = p_id;
  if pay.enrollment_id is not null then
    select * into e from enrollments where id = pay.enrollment_id for update;
    if e.status = 'solicitada' then update enrollments set status = 'pendiente_pago' where id = e.id; e.status := 'pendiente_pago'; end if;
    if e.status = 'pendiente_pago' and coalesce((select sum(amount_crc) from payments where enrollment_id = e.id
         and concept = 'inscripcion' and status = 'confirmado'), 0) >= e.fee_crc then
      update enrollments set status = 'pagada' where id = e.id;
    end if;
  end if;
end $$;

create or replace function public.void_payment(p_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app_private.require_admin();
  update payments set status = 'anulado' where id = p_id;
end $$;

-- ----- administrador: clientes -----
create or replace function public.create_reset_code(p_client_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare pr profiles; v_code text := app_private.new_code();
begin
  perform app_private.require_admin();
  select * into pr from profiles where id = p_client_id and role = 'client';
  if not found then raise exception 'Cliente no encontrado.'; end if;
  delete from app_private.account_codes where kind = 'reset' and user_id = pr.id;
  insert into app_private.account_codes (kind, email, code_hash, user_id, expires_at)
  values ('reset', pr.email, app_private.hash_code(v_code), pr.id, now() + interval '24 hours');
  return v_code;
end $$;

-- Elimina a un cliente: borra su cuenta y sus datos (en cascada) y ANONIMIZA inscripción y pagos.
create or replace function app_private.purge_client(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update payments set client_id = null, payer_name = 'Cliente eliminado', reference = '', notes = ''
    where client_id = p_id or enrollment_id in (select id from enrollments where user_id = p_id);
  update enrollments set full_name = 'Cliente eliminado', email = '', phone = '', goal = '', experience = '',
    relevant_info = '', consent_given = false, user_id = null where user_id = p_id;
  delete from app_private.account_codes where user_id = p_id;
  delete from auth.users where id = p_id; -- perfil, reservas, progreso, mensajes y preferencias en cascada
end $$;

create or replace function public.admin_delete_client(p_client_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app_private.require_admin();
  if not exists (select 1 from profiles where id = p_client_id and role = 'client') then raise exception 'Cliente no encontrado.'; end if;
  perform app_private.purge_client(p_client_id);
end $$;

/**
 * Eliminación de la propia cuenta (requisito de Google Play). Exige la contraseña.
 *  - Cliente: se borran sus datos personales.
 *  - Administrador: se borran TODOS los datos del negocio y todas las cuentas.
 */
create or replace function public.delete_my_account(p_password text) returns void
language plpgsql security definer set search_path = public as $$
declare v_hash text; v_role text;
begin
  select encrypted_password into v_hash from auth.users where id = auth.uid();
  if v_hash is null or extensions.crypt(coalesce(p_password, ''), v_hash) <> v_hash then
    raise exception 'La contraseña no es correcta.';
  end if;
  select role into v_role from profiles where id = auth.uid();
  if v_role = 'client' then
    perform app_private.purge_client(auth.uid());
  elsif v_role = 'admin' then
    truncate payments, enrollments, bookings, sessions, workout_logs, measurements, message_reads, messages,
      routine_assignments, routines, timer_presets, exercises, posts, prices, preferences cascade;
    delete from app_private.account_codes where true;
    delete from auth.users where id in (select id from profiles);
    -- Para volver a instalar hace falta un código nuevo, generado desde el editor SQL.
  end if;
end $$;

-- ----- reservas -----
create or replace function public.book_session(p_session_id text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  if not public.is_active_client() then raise exception 'Tu cuenta no está activa. Contacta a tu entrenador.'; end if;
  if not exists (select 1 from sessions where id = p_session_id and not cancelled
                 and (modality = 'grupo' or client_id = auth.uid())) then
    raise exception 'Sesión no encontrada.';
  end if;
  if exists (select 1 from bookings where session_id = p_session_id and client_id = auth.uid() and status <> 'cancelada') then
    raise exception 'Ya tienes una reserva en esta sesión.';
  end if;
  insert into bookings (session_id, client_id) values (p_session_id, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_book(p_session_id text, p_client_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  perform app_private.require_admin();
  if not exists (select 1 from profiles where id = p_client_id and role = 'client' and status = 'active') then
    raise exception 'Cliente no encontrado o no activo.';
  end if;
  if exists (select 1 from bookings where session_id = p_session_id and client_id = p_client_id and status <> 'cancelada') then
    raise exception 'El cliente ya tiene una reserva en esta sesión.';
  end if;
  insert into bookings (session_id, client_id) values (p_session_id, p_client_id) returning id into v_id;
  return v_id;
end $$;

create or replace function public.cancel_booking(p_booking_id text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking_id;
  if not found then raise exception 'Reserva no encontrada.'; end if;
  if not public.is_admin() and (b.client_id <> auth.uid() or b.status <> 'reservada') then
    raise exception 'No puedes modificar esta reserva.';
  end if;
  update bookings set status = 'cancelada' where id = p_booking_id;
end $$;

create or replace function public.cancel_session(p_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app_private.require_admin();
  update bookings set status = 'cancelada' where session_id = p_id and status = 'reservada';
  update sessions set cancelled = true where id = p_id;
end $$;

/** Plazas ocupadas por sesión visible (sin revelar quién reservó). */
create or replace function public.session_occupancy() returns table (session_id text, booked integer)
language sql stable security definer set search_path = public as $$
  select s.id, (select count(*)::int from bookings b where b.session_id = s.id and b.status <> 'cancelada')
  from sessions s
  where public.is_admin()
     or (public.is_active_client() and not s.cancelled and (s.modality = 'grupo' or s.client_id = auth.uid()));
$$;

-- Permisos de ejecución: nada es público salvo lo imprescindible para solicitar inscripción y activar cuentas.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;
grant execute on function public.has_admin(), public.check_setup_code(text), public.check_activation_code(text, text),
  public.submit_enrollment(jsonb), public.redeem_reset_code(text, text, text) to anon, authenticated;
grant execute on function public.is_admin(), public.is_active_client(), public.set_enrollment_status(text, text),
  public.confirm_enrollment(text), public.new_activation_code(text), public.record_payment(jsonb),
  public.confirm_payment(text), public.void_payment(text), public.create_reset_code(uuid),
  public.admin_delete_client(uuid), public.delete_my_account(text), public.book_session(text),
  public.admin_book(text, uuid), public.cancel_booking(text), public.cancel_session(text),
  public.session_occupancy() to authenticated;

-- Actualizaciones en tiempo real (respetan las políticas RLS).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.profiles, public.enrollments, public.payments, public.sessions,
      public.bookings, public.messages, public.routines, public.routine_assignments, public.posts, public.prices;
  end if;
end $$;

-- ================================================================ CÓDIGO DE INSTALACIÓN
update app_private.config set setup_code = app_private.new_code() where id;
select setup_code as "CÓDIGO DE INSTALACIÓN (anótalo: la app lo pide para crear al administrador)" from app_private.config;

-- ================================================================
-- 20261218000000_pago_con_tarjeta.sql
-- ================================================================
-- FARRACH PERFORMANCE · enlace de pago con tarjeta.
-- Una sola fila con el enlace de pago que genera el proveedor de pagos del entrenador (página segura del proveedor).
-- La lee cualquiera (también la app de clientes antes de tener cuenta), porque el cliente necesita el enlace
-- para pagar. Solo el administrador la cambia. La app nunca recibe ni guarda datos de tarjetas.
-- Ejecutar en el SQL Editor de Supabase después de la migración principal.

create table if not exists public.payment_info (
  id boolean primary key default true check (id),
  card_payment_url text not null default ''
    check (char_length(card_payment_url) <= 500 and (card_payment_url = '' or card_payment_url ~ '^https://[^\s/?#]+\.[^\s]+$')),
  updated_at timestamptz not null default now()
);
insert into public.payment_info (id) values (true) on conflict (id) do nothing;

alter table public.payment_info enable row level security;
drop policy if exists payment_info_read on public.payment_info;
create policy payment_info_read on public.payment_info for select to anon, authenticated using (true);
drop policy if exists payment_info_admin on public.payment_info;
create policy payment_info_admin on public.payment_info for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.payment_info from anon, authenticated;
grant select on public.payment_info to anon, authenticated;
grant update (card_payment_url, updated_at) on public.payment_info to authenticated;

-- ================================================================
-- 20261219000000_musica.sql
-- ================================================================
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

-- ================================================================
-- 20261220000000_ranking.sql
-- ================================================================
-- FARRACH PERFORMANCE · ranking mensual de esfuerzo.
-- El administrador calcula el ranking completo en su app (ya ve todos los datos).
-- Cada cliente solo puede consultar SU lugar y sus puntos, nunca los de otras personas.
-- Misma regla que src/domain/ranking.ts:
--   15 por asistencia confirmada · 10 por día con entrenamiento completado ·
--   1 por serie registrada (máx. 20 por día) · 5 por día con medidas (máx. 2 al mes).
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

create or replace function public.my_monthly_rank(p_month text)
returns table (place int, points int, participants int, attendances int, workout_days int, sets int, measurement_days int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  if not public.is_active_client() then raise exception 'Acceso restringido.'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Mes no válido.'; end if;
  v_start := (p_month || '-01')::timestamp at time zone 'America/Costa_Rica';
  v_end := ((p_month || '-01')::date + interval '1 month')::timestamp at time zone 'America/Costa_Rica';
  return query
  with c as (
    select id from profiles where role = 'client' and status = 'active'
  ), att as (
    select b.client_id, count(*)::int as n
    from bookings b join sessions s on s.id = b.session_id
    where b.status = 'asistio' and s.starts_at >= v_start and s.starts_at < v_end
    group by b.client_id
  ), day_sets as (
    select w.client_id, (w.date at time zone 'America/Costa_Rica')::date as d,
      sum((select count(*) from jsonb_array_elements(w.entries) e, jsonb_array_elements(coalesce(e -> 'sets', '[]'::jsonb)) st
           where coalesce((st ->> 'reps')::numeric, 0) > 0))::int as n
    from workout_logs w
    where w.completed and w.date >= v_start and w.date < v_end
    group by w.client_id, (w.date at time zone 'America/Costa_Rica')::date
  ), wk as (
    select client_id, count(*)::int as days, sum(least(n, 20))::int as s from day_sets group by client_id
  ), ms as (
    select m.client_id, least(count(distinct (m.date at time zone 'America/Costa_Rica')::date), 2)::int as n
    from measurements m where m.date >= v_start and m.date < v_end group by m.client_id
  ), pts as (
    select c.id, coalesce(att.n, 0) as a, coalesce(wk.days, 0) as d, coalesce(wk.s, 0) as st, coalesce(ms.n, 0) as m,
      coalesce(att.n, 0) * 15 + coalesce(wk.days, 0) * 10 + coalesce(wk.s, 0) + coalesce(ms.n, 0) * 5 as p
    from c left join att on att.client_id = c.id left join wk on wk.client_id = c.id left join ms on ms.client_id = c.id
  ), r as (
    select pts.*, (rank() over (order by p desc, a desc, d desc))::int as pl, (count(*) over ())::int as total from pts
  )
  select r.pl, r.p, r.total, r.a, r.d, r.st, r.m from r where r.id = auth.uid();
end $$;

revoke all on function public.my_monthly_rank(text) from public, anon;
grant execute on function public.my_monthly_rank(text) to authenticated;

-- ================================================================
-- 20261222000000_inscripcion_gratuita.sql
-- ================================================================
-- FARRACH PERFORMANCE · inscripción gratuita (cortesía).
-- El administrador puede dar la inscripción sin cobrar los ₡2.000 (amigo, promoción, beca).
-- Queda registrada como cortesía, con el motivo, la fecha y quién la dio. Ningún cliente puede hacerlo:
-- solo la función grant_free_enrollment, que exige ser el administrador.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

alter table public.enrollments add column if not exists free boolean not null default false;
alter table public.enrollments add column if not exists free_reason text not null default '' check (char_length(free_reason) <= 200);
alter table public.enrollments add column if not exists free_at timestamptz;
alter table public.enrollments add column if not exists free_by uuid references public.profiles (id) on delete set null;

-- Una inscripción solo pasa a 'pagada' o 'confirmada' si es una cortesía del administrador
-- o si hay pagos CONFIRMADOS que cubran la tarifa.
create or replace function public.tg_enrollment_paid_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('pagada', 'confirmada') and new.status is distinct from old.status and not new.free then
    if coalesce((select sum(amount_crc) from payments
                 where enrollment_id = new.id and concept = 'inscripcion' and status = 'confirmado'), 0) < new.fee_crc then
      raise exception 'No hay pagos confirmados que cubran la inscripción.';
    end if;
  end if;
  -- "free" solo lo pone grant_free_enrollment (que marca free_by); nadie puede ponerlo a mano.
  if new.free and not old.free and new.free_by is null then
    raise exception 'La cortesía solo la puede dar el administrador.';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.grant_free_enrollment(p_id text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := app_private.require_admin(); e enrollments;
begin
  select * into e from enrollments where id = p_id for update;
  if not found then raise exception 'Inscripción no encontrada.'; end if;
  if e.status not in ('solicitada', 'pendiente_pago') then
    raise exception 'Solo se puede dar como cortesía una inscripción solicitada o pendiente de pago.';
  end if;
  update enrollments set free = true, free_reason = left(trim(coalesce(p_reason, '')), 200), free_at = now(), free_by = v_admin,
    status = 'pagada' where id = p_id;
end $$;

revoke all on function public.grant_free_enrollment(text, text) from public, anon;
grant execute on function public.grant_free_enrollment(text, text) to authenticated;

-- ================================================================
-- 20261223000000_inscripcion_2500.sql
-- ================================================================
-- FARRACH PERFORMANCE · la inscripción pasa a costar ₡2.500.
-- Las inscripciones ya confirmadas o pagadas conservan su importe; las que aún no se pagaron pasan a ₡2.500.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

alter table public.enrollments drop constraint if exists enrollments_fee_crc_check;
alter table public.enrollments add constraint enrollments_fee_crc_check check (fee_crc in (2000, 2500));
alter table public.enrollments alter column fee_crc set default 2500;
update public.enrollments set fee_crc = 2500
  where status in ('solicitada', 'pendiente_pago', 'rechazada') and fee_crc <> 2500;

-- ================================================================
-- 20261224000000_pago_tarjeta_tilopay.sql
-- ================================================================
-- FARRACH PERFORMANCE · pago de la inscripción con tarjeta por Tilopay.
-- El cliente paga en la página segura de Tilopay (la app nunca ve la tarjeta). La función del servidor
-- "tilopay" (supabase/functions/tilopay) verifica cada resultado directamente con Tilopay y solo entonces
-- registra el pago como confirmado. El administrador ve cada intento en "card_orders" y cada pago aprobado
-- en "payments" con su transacción, autorización y tarjeta (marca y últimos 4 dígitos).
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

alter table public.payments add column if not exists provider_tx text;
alter table public.payments add column if not exists auth_code text not null default '';
alter table public.payments add column if not exists card_brand text not null default '';
alter table public.payments add column if not exists card_last4 text not null default '' check (card_last4 ~ '^[0-9]{0,4}$');
create unique index if not exists payments_provider_tx on public.payments (provider, provider_tx) where provider_tx is not null;

create table if not exists public.card_orders (
  id uuid primary key default gen_random_uuid(),
  enrollment_id text not null references public.enrollments (id) on delete cascade,
  order_number text not null unique,
  amount_crc integer not null check (amount_crc > 0),
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobada', 'rechazada')),
  tx_id text,
  auth_code text not null default '',
  card_brand text not null default '',
  card_last4 text not null default '',
  message text not null default '',
  payment_id text references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists card_orders_enrollment on public.card_orders (enrollment_id);
alter table public.card_orders enable row level security;
drop policy if exists card_orders_admin on public.card_orders;
create policy card_orders_admin on public.card_orders for select to authenticated using (public.is_admin());
revoke all on public.card_orders from anon, authenticated;
grant select on public.card_orders to authenticated;

-- Abre una orden de pago para una inscripción. Solo la usa la función del servidor (conexión directa).
create or replace function app_private.card_order_open(p_enrollment_id text)
returns table (order_number text, amount_crc integer, full_name text, email text, phone text)
language plpgsql security definer set search_path = public as $$
declare e enrollments; v_order text;
begin
  select * into e from enrollments where id = p_enrollment_id;
  if not found then raise exception 'Inscripción no encontrada.'; end if;
  if e.free then raise exception 'Esta inscripción es gratuita: no hay nada que pagar.'; end if;
  if e.status not in ('solicitada', 'pendiente_pago') then raise exception 'Esta inscripción ya está pagada o cerrada.'; end if;
  -- Freno contra abusos: como máximo 10 intentos por hora por inscripción.
  if (select count(*) from card_orders c where c.enrollment_id = e.id and c.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Demasiados intentos de pago. Espera un momento y vuelve a intentarlo.';
  end if;
  v_order := 'FPT-' || to_char(now() at time zone 'America/Costa_Rica', 'YYMMDD') || '-' || upper(encode(extensions.gen_random_bytes(4), 'hex'));
  insert into card_orders (enrollment_id, order_number, amount_crc) values (e.id, v_order, e.fee_crc);
  return query select v_order, e.fee_crc, e.full_name, e.email, e.phone;
end $$;

-- Registra el resultado YA VERIFICADO con Tilopay. Idempotente: llamarlo dos veces no duplica el pago.
create or replace function app_private.card_order_settle(
  p_order text, p_approved boolean, p_tx text, p_auth text, p_brand text, p_last4 text,
  p_amount numeric, p_currency text, p_message text
) returns text
language plpgsql security definer set search_path = public as $$
declare o card_orders; e enrollments; v_pay text;
begin
  select * into o from card_orders where order_number = p_order for update;
  if not found then return 'desconocida'; end if;
  if o.status = 'aprobada' then return 'aprobada'; end if;
  if not p_approved then
    update card_orders set status = 'rechazada', message = left(coalesce(p_message, ''), 200), tx_id = coalesce(p_tx, tx_id), updated_at = now() where id = o.id;
    return 'rechazada';
  end if;
  if upper(coalesce(p_currency, '')) <> 'CRC' or round(coalesce(p_amount, 0)) <> o.amount_crc then
    update card_orders set status = 'rechazada', message = 'El monto cobrado no coincide con la inscripción: revísalo en Tilopay.', tx_id = p_tx, updated_at = now() where id = o.id;
    return 'monto';
  end if;
  select * into e from enrollments where id = o.enrollment_id for update;
  insert into payments (enrollment_id, payer_name, concept, amount_crc, method, reference, paid_at, status, provider,
                        provider_tx, auth_code, card_brand, card_last4, confirmed_at, notes)
  values (e.id, e.full_name, 'inscripcion', o.amount_crc, 'tarjeta',
          left('Tilopay ' || coalesce(p_tx, '') || ' · autorización ' || coalesce(p_auth, ''), 120), now(), 'confirmado', 'tilopay',
          p_tx, left(coalesce(p_auth, ''), 20), left(coalesce(p_brand, ''), 20), coalesce(substring(regexp_replace(coalesce(p_last4, ''), '\D', '', 'g') from '.{0,4}$'), ''),
          now(), 'Pago con tarjeta verificado con Tilopay (orden ' || o.order_number || ').')
  on conflict (provider, provider_tx) where provider_tx is not null do nothing
  returning id into v_pay;
  if v_pay is null then
    -- La transacción ya estaba registrada: solo vale si es de ESTA misma inscripción (aviso repetido).
    select id into v_pay from payments where provider = 'tilopay' and provider_tx = p_tx and enrollment_id = e.id;
    if v_pay is null then
      update card_orders set status = 'rechazada', message = 'Esa transacción ya se usó en otra inscripción: revísala en Tilopay.', tx_id = p_tx, updated_at = now() where id = o.id;
      return 'duplicada';
    end if;
  end if;
  update card_orders set status = 'aprobada', tx_id = p_tx, auth_code = left(coalesce(p_auth, ''), 20), card_brand = left(coalesce(p_brand, ''), 20),
    card_last4 = coalesce(substring(regexp_replace(coalesce(p_last4, ''), '\D', '', 'g') from '.{0,4}$'), ''), message = 'Aprobada',
    payment_id = coalesce(v_pay, payment_id), updated_at = now() where id = o.id;
  if e.status = 'solicitada' then update enrollments set status = 'pendiente_pago' where id = e.id; e.status := 'pendiente_pago'; end if;
  if e.status = 'pendiente_pago' and coalesce((select sum(amount_crc) from payments where enrollment_id = e.id
       and concept = 'inscripcion' and status = 'confirmado'), 0) >= e.fee_crc then
    update enrollments set status = 'pagada' where id = e.id;
  end if;
  return 'aprobada';
end $$;

revoke all on function app_private.card_order_open(text) from public, anon, authenticated;
revoke all on function app_private.card_order_settle(text, boolean, text, text, text, text, numeric, text, text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.card_orders;
  end if;
exception when duplicate_object then null;
end $$;

-- ================================================================
-- 20261225000000_pago_paypal.sql
-- ================================================================
-- FARRACH PERFORMANCE · pago de la inscripción con PayPal (5 USD), verificado en el servidor.
-- Usa la misma tabla de intentos de pago en línea (card_orders) que Tilopay, con el proveedor y el monto esperado.
-- La función del servidor "paypal" (supabase/functions/paypal) cobra la orden con la API de PayPal y solo si
-- PayPal confirma el cobro COMPLETED por el monto y la moneda esperados, registra el pago.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

alter table public.card_orders add column if not exists provider text not null default 'tilopay';
alter table public.card_orders drop constraint if exists card_orders_provider_check;
alter table public.card_orders add constraint card_orders_provider_check check (provider in ('tilopay', 'paypal'));
alter table public.card_orders add column if not exists expected_amount numeric;
alter table public.card_orders add column if not exists expected_currency text not null default 'CRC';
alter table public.card_orders add column if not exists provider_ref text; -- id de la orden en PayPal
create unique index if not exists card_orders_provider_ref on public.card_orders (provider, provider_ref) where provider_ref is not null;
update public.card_orders set expected_amount = amount_crc where expected_amount is null;

alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('efectivo', 'sinpe_movil', 'transferencia', 'tarjeta', 'paypal', 'otro'));

-- Abre una orden de pago en línea (PayPal) para una inscripción. Solo la usa la función del servidor.
create or replace function app_private.online_order_open(p_enrollment_id text, p_provider text, p_amount numeric, p_currency text)
returns table (order_number text, amount_crc integer, full_name text, email text, phone text)
language plpgsql security definer set search_path = public as $$
declare e enrollments; v_order text;
begin
  if p_provider not in ('tilopay', 'paypal') then raise exception 'Proveedor no válido.'; end if;
  if p_amount is null or p_amount <= 0 or p_currency !~ '^[A-Z]{3}$' then raise exception 'Monto no válido.'; end if;
  select * into e from enrollments where id = p_enrollment_id;
  if not found then raise exception 'Inscripción no encontrada.'; end if;
  if e.free then raise exception 'Esta inscripción es gratuita: no hay nada que pagar.'; end if;
  if e.status not in ('solicitada', 'pendiente_pago') then raise exception 'Esta inscripción ya está pagada o cerrada.'; end if;
  if (select count(*) from card_orders c where c.enrollment_id = e.id and c.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Demasiados intentos de pago. Espera un momento y vuelve a intentarlo.';
  end if;
  v_order := (case p_provider when 'paypal' then 'FPP-' else 'FPT-' end) || to_char(now() at time zone 'America/Costa_Rica', 'YYMMDD')
             || '-' || upper(encode(extensions.gen_random_bytes(4), 'hex'));
  insert into card_orders (enrollment_id, order_number, amount_crc, provider, expected_amount, expected_currency)
  values (e.id, v_order, e.fee_crc, p_provider, p_amount, p_currency);
  return query select v_order, e.fee_crc, e.full_name, e.email, e.phone;
end $$;

create or replace function app_private.online_order_set_ref(p_order text, p_ref text) returns void
language sql security definer set search_path = public as $$
  update card_orders set provider_ref = p_ref, updated_at = now() where order_number = p_order and provider_ref is null;
$$;

-- Registra el resultado YA VERIFICADO con el proveedor. Idempotente.
create or replace function app_private.card_order_settle(
  p_order text, p_approved boolean, p_tx text, p_auth text, p_brand text, p_last4 text,
  p_amount numeric, p_currency text, p_message text
) returns text
language plpgsql security definer set search_path = public as $$
declare o card_orders; e enrollments; v_pay text; v_exp numeric; v_cur text; v_label text;
begin
  select * into o from card_orders where order_number = p_order for update;
  if not found then return 'desconocida'; end if;
  if o.status = 'aprobada' then return 'aprobada'; end if;
  if not p_approved then
    update card_orders set status = 'rechazada', message = left(coalesce(p_message, ''), 200), tx_id = coalesce(p_tx, tx_id), updated_at = now() where id = o.id;
    return 'rechazada';
  end if;
  v_exp := coalesce(o.expected_amount, o.amount_crc); v_cur := coalesce(o.expected_currency, 'CRC');
  if upper(coalesce(p_currency, '')) <> v_cur or round(coalesce(p_amount, 0) * 100) <> round(v_exp * 100) then
    update card_orders set status = 'rechazada', message = 'El monto cobrado no coincide con la inscripción: revísalo en ' || initcap(o.provider) || '.', tx_id = p_tx, updated_at = now() where id = o.id;
    return 'monto';
  end if;
  v_label := case o.provider when 'paypal' then 'PayPal' else 'Tilopay' end;
  select * into e from enrollments where id = o.enrollment_id for update;
  insert into payments (enrollment_id, payer_name, concept, amount_crc, method, reference, paid_at, status, provider,
                        provider_tx, auth_code, card_brand, card_last4, confirmed_at, notes)
  values (e.id, e.full_name, 'inscripcion', o.amount_crc, case o.provider when 'paypal' then 'paypal' else 'tarjeta' end,
          left(v_label || ' ' || coalesce(p_tx, '') || case when coalesce(p_auth, '') <> '' then ' · autorización ' || p_auth else '' end, 120),
          now(), 'confirmado', o.provider,
          p_tx, left(coalesce(p_auth, ''), 20), left(coalesce(p_brand, ''), 20), coalesce(substring(regexp_replace(coalesce(p_last4, ''), '\D', '', 'g') from '.{0,4}$'), ''),
          now(), 'Pago verificado con ' || v_label || ' (orden ' || o.order_number || ')'
                 || case when v_cur <> 'CRC' then ': ' || to_char(v_exp, 'FM999990.00') || ' ' || v_cur || '.' else '.' end)
  on conflict (provider, provider_tx) where provider_tx is not null do nothing
  returning id into v_pay;
  if v_pay is null then
    select id into v_pay from payments where provider = o.provider and provider_tx = p_tx and enrollment_id = e.id;
    if v_pay is null then
      update card_orders set status = 'rechazada', message = 'Esa transacción ya se usó en otra inscripción: revísala en ' || v_label || '.', tx_id = p_tx, updated_at = now() where id = o.id;
      return 'duplicada';
    end if;
  end if;
  update card_orders set status = 'aprobada', tx_id = p_tx, auth_code = left(coalesce(p_auth, ''), 20), card_brand = left(coalesce(p_brand, ''), 20),
    card_last4 = coalesce(substring(regexp_replace(coalesce(p_last4, ''), '\D', '', 'g') from '.{0,4}$'), ''), message = 'Aprobada',
    payment_id = coalesce(v_pay, payment_id), updated_at = now() where id = o.id;
  if e.status = 'solicitada' then update enrollments set status = 'pendiente_pago' where id = e.id; e.status := 'pendiente_pago'; end if;
  if e.status = 'pendiente_pago' and coalesce((select sum(amount_crc) from payments where enrollment_id = e.id
       and concept = 'inscripcion' and status = 'confirmado'), 0) >= e.fee_crc then
    update enrollments set status = 'pagada' where id = e.id;
  end if;
  return 'aprobada';
end $$;

revoke all on function app_private.online_order_open(text, text, numeric, text) from public, anon, authenticated;
revoke all on function app_private.online_order_set_ref(text, text) from public, anon, authenticated;
revoke all on function app_private.card_order_settle(text, boolean, text, text, text, text, numeric, text, text) from public, anon, authenticated;

-- ================================================================
-- 20261226000000_registro_y_podio.sql
-- ================================================================
-- FARRACH PERFORMANCE · registro propio y podio del mes para los clientes.
-- 1) Registro desde la app con nombre completo, correo y contraseña. La cuenta queda PENDIENTE: no ve nada
--    (las políticas exigen cliente ACTIVO) hasta que la inscripción se paga y se confirma.
-- 2) En cuanto la inscripción de una cuenta pendiente pasa a "pagada" (tarjeta o PayPal verificados en el
--    servidor, SINPE confirmado por el entrenador, o cortesía), la cuenta se ACTIVA sola y la inscripción queda
--    confirmada. Un botón del cliente nunca la activa.
-- 3) public.monthly_podium: los 3 primeros del mes (nombre e inicial del apellido y lo logrado), solo para
--    clientes activos y el administrador. Misma regla de puntos que my_monthly_rank y src/domain/ranking.ts.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

create or replace function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c app_private.account_codes;
  e enrollments;
  cfg app_private.config;
  v_name text;
begin
  if meta ? 'setup_code' then
    select * into cfg from app_private.config;
    if exists (select 1 from profiles where role = 'admin') then
      raise exception 'Ya existe un administrador principal.';
    end if;
    if cfg.setup_code is null or app_private.norm_code(meta ->> 'setup_code') <> app_private.norm_code(cfg.setup_code) then
      raise exception 'Código de instalación incorrecto.';
    end if;
    insert into profiles (id, role, status, name, email, phone)
    values (new.id, 'admin', 'active', left(trim(coalesce(meta ->> 'name', 'Administrador')), 120),
            lower(new.email), left(trim(coalesce(meta ->> 'phone', '')), 30));
    update app_private.config set setup_code = null where id; -- un solo uso
    return new;
  end if;

  if meta ? 'activation_code' then
    select * into c from app_private.account_codes
      where kind = 'activation' and email = lower(new.email) and expires_at > now() and attempts < 10
        and code_hash = app_private.hash_code(meta ->> 'activation_code')
      limit 1;
    if not found then raise exception 'Código de activación no válido o vencido.'; end if;
    select * into e from enrollments where id = c.enrollment_id and status = 'confirmada' and user_id is null;
    if not found then raise exception 'La inscripción no está confirmada.'; end if;
    insert into profiles (id, role, status, name, email, phone, goal, experience, modality, relevant_info, consent_given, consent_at)
    values (new.id, 'client', 'active', e.full_name, lower(new.email), e.phone, e.goal, e.experience, e.modality,
            e.relevant_info, e.consent_given, case when e.consent_given then e.created_at end);
    update enrollments set user_id = new.id where id = e.id;
    update payments set client_id = new.id where enrollment_id = e.id;
    delete from app_private.account_codes where id = c.id;
    return new;
  end if;

  -- Registro propio desde la app: nombre completo, correo y contraseña. La cuenta queda PENDIENTE (sin acceso a
  -- nada) hasta que la inscripción se paga y se confirma: tarjeta/PayPal verificados en el servidor, SINPE
  -- confirmado por el entrenador o cortesía del entrenador.
  if meta ? 'self_signup' then
    v_name := left(regexp_replace(trim(coalesce(meta ->> 'full_name', '')), '\s+', ' ', 'g'), 120);
    if length(v_name) < 3 or v_name !~ ' ' then raise exception 'Indica tu nombre completo (nombre y apellido).'; end if;
    if coalesce(meta ->> 'consent', '') <> '1' then raise exception 'Acepta la política de privacidad para crear tu cuenta.'; end if;
    if exists (select 1 from profiles where email = lower(new.email)) then raise exception 'Ya existe una cuenta con este correo.'; end if;
    insert into profiles (id, role, status, name, email, phone, consent_given, consent_at)
    values (new.id, 'client', 'pending', v_name, lower(new.email), '', true, now());
    -- Si ya había una solicitud abierta con ese correo, se vincula; si no, se crea.
    update enrollments set user_id = new.id
      where id = (select id from enrollments where email = lower(new.email) and user_id is null
                  and status in ('solicitada', 'pendiente_pago', 'pagada') order by created_at desc limit 1)
      returning * into e;
    if not found then
      insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given, user_id)
      values (v_name, lower(new.email), '', '', '', 'personal', '', true, new.id);
    end if;
    return new;
  end if;

  raise exception 'Registro no permitido. Solicita tu inscripción en la app.';
end $$;


-- Activación automática al pagarse la inscripción de una cuenta creada por el propio cliente.
create or replace function app_private.tg_enrollment_activate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pagada' and old.status is distinct from 'pagada' and new.user_id is not null
     and exists (select 1 from profiles where id = new.user_id and role = 'client' and status = 'pending') then
    update profiles set status = 'active' where id = new.user_id;
    update payments set client_id = new.user_id where enrollment_id = new.id and client_id is null;
    update enrollments set status = 'confirmada', confirmed_at = now(),
      confirmation_code = 'FP-' || extract(year from now())::int || '-' || upper(encode(extensions.gen_random_bytes(3), 'hex'))
      where id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists enrollment_activate on public.enrollments;
create trigger enrollment_activate after update of status on public.enrollments
  for each row execute function app_private.tg_enrollment_activate();

-- Podio del mes: los 3 mejores (con empates puede haber más de 3 filas).
create or replace function public.monthly_podium(p_month text)
returns table (place int, name text, points int, attendances int, workout_days int, sets int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_start timestamptz; v_end timestamptz;
begin
  if not (public.is_active_client() or public.is_admin()) then raise exception 'Acceso restringido.'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Mes no válido.'; end if;
  v_start := (p_month || '-01')::timestamp at time zone 'America/Costa_Rica';
  v_end := ((p_month || '-01')::date + interval '1 month')::timestamp at time zone 'America/Costa_Rica';
  return query
  with c as (
    select id, name from profiles where role = 'client' and status = 'active'
  ), att as (
    select b.client_id, count(*)::int as n from bookings b join sessions s on s.id = b.session_id
    where b.status = 'asistio' and s.starts_at >= v_start and s.starts_at < v_end group by b.client_id
  ), day_sets as (
    select w.client_id, (w.date at time zone 'America/Costa_Rica')::date as d,
      sum((select count(*) from jsonb_array_elements(w.entries) e, jsonb_array_elements(coalesce(e -> 'sets', '[]'::jsonb)) st
           where coalesce((st ->> 'reps')::numeric, 0) > 0))::int as n
    from workout_logs w where w.completed and w.date >= v_start and w.date < v_end
    group by w.client_id, (w.date at time zone 'America/Costa_Rica')::date
  ), wk as (
    select client_id, count(*)::int as days, sum(least(n, 20))::int as s from day_sets group by client_id
  ), ms as (
    select m.client_id, least(count(distinct (m.date at time zone 'America/Costa_Rica')::date), 2)::int as n
    from measurements m where m.date >= v_start and m.date < v_end group by m.client_id
  ), pts as (
    select c.id, c.name, coalesce(att.n, 0) as a, coalesce(wk.days, 0) as d, coalesce(wk.s, 0) as st,
      coalesce(att.n, 0) * 15 + coalesce(wk.days, 0) * 10 + coalesce(wk.s, 0) + coalesce(ms.n, 0) * 5 as p
    from c left join att on att.client_id = c.id left join wk on wk.client_id = c.id left join ms on ms.client_id = c.id
  ), r as (
    select pts.*, (rank() over (order by p desc, a desc, d desc))::int as pl from pts where p > 0
  )
  select r.pl,
    split_part(trim(r.name), ' ', 1) || case when split_part(trim(r.name), ' ', 2) <> '' then ' ' || upper(left(split_part(trim(r.name), ' ', 2), 1)) || '.' else '' end,
    r.p, r.a, r.d, r.st
  from r where r.pl <= 3 order by r.pl, r.name limit 6;
end $$;
revoke all on function public.monthly_podium(text) from public, anon;
grant execute on function public.monthly_podium(text) to authenticated;

-- ================================================================
-- 20261227000000_aviso_de_pago.sql
-- ================================================================
-- FARRACH PERFORMANCE · el asistente avisa al entrenador que el cliente dice que ya pagó.
-- El cliente (con su cuenta pendiente) le dice al asistente "ya pagué" y opcionalmente el número de comprobante
-- del SINPE. Eso crea un AVISO para el entrenador. El aviso NO marca nada como pagado: el entrenador revisa su
-- banco y confirma el pago; solo entonces la cuenta se activa y el asistente le da al cliente su código.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

create table if not exists public.payment_claims (
  id text primary key default gen_random_uuid()::text,
  enrollment_id text not null references public.enrollments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  receipt text not null default '' check (char_length(receipt) <= 40),
  status text not null default 'pendiente' check (status in ('pendiente', 'atendido')),
  created_at timestamptz not null default now()
);
create index if not exists payment_claims_enrollment on public.payment_claims (enrollment_id);
alter table public.payment_claims enable row level security;
drop policy if exists claims_admin on public.payment_claims;
create policy claims_admin on public.payment_claims for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists claims_own on public.payment_claims;
create policy claims_own on public.payment_claims for select to authenticated using (user_id = auth.uid());
revoke all on public.payment_claims from anon, authenticated;
grant select, update on public.payment_claims to authenticated;

-- El cliente avisa que ya pagó (solo su propia inscripción pendiente). Máximo 5 avisos por hora.
create or replace function public.report_payment(p_receipt text) returns text
language plpgsql security definer set search_path = public as $$
declare e enrollments; v_receipt text := left(regexp_replace(coalesce(p_receipt, ''), '[^0-9A-Za-z-]', '', 'g'), 40);
begin
  if auth.uid() is null then raise exception 'Inicia sesión para avisar tu pago.'; end if;
  select * into e from enrollments where user_id = auth.uid() and status in ('solicitada', 'pendiente_pago')
    order by created_at desc limit 1;
  if not found then
    if exists (select 1 from profiles where id = auth.uid() and status = 'active') then return 'ya_confirmado'; end if;
    raise exception 'No encontramos una inscripción pendiente de pago.';
  end if;
  if (select count(*) from payment_claims c where c.user_id = auth.uid() and c.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Ya le avisamos a tu entrenador. Espera a que revise tu pago.';
  end if;
  insert into payment_claims (enrollment_id, user_id, receipt) values (e.id, auth.uid(), v_receipt);
  return 'avisado';
end $$;
revoke all on function public.report_payment(text) from public, anon;
grant execute on function public.report_payment(text) to authenticated;

-- Al confirmarse el pago, los avisos de esa inscripción quedan atendidos.
create or replace function app_private.tg_claims_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('pagada', 'confirmada') and old.status is distinct from new.status then
    update payment_claims set status = 'atendido' where enrollment_id = new.id and status = 'pendiente';
  end if;
  return null;
end $$;
drop trigger if exists enrollment_claims_done on public.enrollments;
create trigger enrollment_claims_done after update of status on public.enrollments
  for each row execute function app_private.tg_claims_done();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.payment_claims;
  end if;
exception when duplicate_object then null;
end $$;

-- ================================================================ 20261228000000_mensualidad.sql
-- FARRACH PERFORMANCE · mensualidad, cierre de acceso, recordatorio y foto del SINPE.
-- 1) Cada cliente activo tiene una fecha de vencimiento (paid_until). La inscripción incluye el primer mes y cada
--    mensualidad CONFIRMADA por el entrenador suma un mes. Si paga antes no pierde días; si paga tarde, cuenta desde hoy.
-- 2) Al vencer, el SERVIDOR cierra el acceso (is_active_client): rutinas, ejercicios, reservas, mensajes y ranking.
--    El cliente conserva sus datos y solo puede ver su cuenta y pagar.
-- 3) Tres días antes se le envía un mensaje con la fecha y el monto (una sola vez por vencimiento).
-- 4) El cliente sube la foto del SINPE a una carpeta PRIVADA que solo ven él y el entrenador. La foto no paga nada:
--    el entrenador revisa su banco y confirma.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores. Se puede repetir.

-- ---------------------------------------------------------------- precio de la mensualidad (lo pone el entrenador)
create table if not exists public.billing_settings (
  id boolean primary key default true check (id),
  monthly_fee_crc integer check (monthly_fee_crc between 1 and 10000000),
  updated_at timestamptz not null default now()
);
insert into public.billing_settings (id) values (true) on conflict (id) do nothing;
alter table public.billing_settings enable row level security;
drop policy if exists billing_read on public.billing_settings;
create policy billing_read on public.billing_settings for select to authenticated using (true);
drop policy if exists billing_admin on public.billing_settings;
create policy billing_admin on public.billing_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.billing_settings from anon, authenticated;
grant select on public.billing_settings to authenticated;
grant update (monthly_fee_crc, updated_at) on public.billing_settings to authenticated;

-- ---------------------------------------------------------------- vencimiento
alter table public.profiles add column if not exists paid_until timestamptz;
alter table public.profiles add column if not exists reminded_for timestamptz;

-- Fin del día (hora de Costa Rica), n meses después de la fecha dada.
create or replace function app_private.due_after(p_from timestamptz, p_months int) returns timestamptz
language sql stable as $$
  select ((((p_from at time zone 'America/Costa_Rica')::date + make_interval(months => p_months))::date + 1)::timestamp
          at time zone 'America/Costa_Rica') - interval '1 second';
$$;

-- La primera vez que una cuenta de cliente queda activa empieza su primer mes.
create or replace function app_private.tg_first_month() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'client' and new.status = 'active' and new.paid_until is null then
    new.paid_until := app_private.due_after(now(), 1);
  end if;
  return new;
end $$;
drop trigger if exists profile_first_month on public.profiles;
create trigger profile_first_month before insert or update of status on public.profiles
  for each row execute function app_private.tg_first_month();

-- Clientes que ya estaban activos: un mes desde que se confirmó su inscripción, con al menos 4 días por delante.
update public.profiles p set paid_until = greatest(
    app_private.due_after(coalesce((select max(e.confirmed_at) from public.enrollments e where e.user_id = p.id), p.created_at), 1),
    app_private.due_after(now() + interval '4 days', 0))
  where p.role = 'client' and p.status = 'active' and p.paid_until is null;

-- El cierre de acceso: todas las políticas y funciones del cliente pasan por aquí.
create or replace function public.is_active_client() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'client' and status = 'active'
                 and (paid_until is null or paid_until > now()));
$$;

-- ---------------------------------------------------------------- pagos de mensualidad
alter table public.payments drop constraint if exists payments_concept_check;
alter table public.payments add constraint payments_concept_check
  check (concept in ('inscripcion', 'mensualidad', 'sesion', 'paquete', 'plan', 'otro'));

alter table public.payment_claims alter column enrollment_id drop not null;
alter table public.payment_claims add column if not exists kind text not null default 'inscripcion';
alter table public.payment_claims add column if not exists photo text not null default '';
alter table public.payment_claims drop constraint if exists payment_claims_kind_check;
alter table public.payment_claims add constraint payment_claims_kind_check check (kind in ('inscripcion', 'mensualidad'));
alter table public.payment_claims drop constraint if exists payment_claims_status_check;
alter table public.payment_claims add constraint payment_claims_status_check check (status in ('pendiente', 'atendido', 'rechazado'));

-- Una mensualidad confirmada suma un mes; si después se anula, se resta.
create or replace function app_private.tg_month_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_before text := case when tg_op = 'UPDATE' then old.status else '' end;
begin
  if new.concept <> 'mensualidad' or new.client_id is null or new.status = v_before then return null; end if;
  if new.status = 'confirmado' then
    update profiles set paid_until = app_private.due_after(greatest(coalesce(paid_until, now()), now()), 1)
      where id = new.client_id and role = 'client';
    update payment_claims set status = 'atendido' where user_id = new.client_id and kind = 'mensualidad' and status = 'pendiente';
  elsif v_before = 'confirmado' then
    update profiles set paid_until = app_private.due_after(paid_until, -1) where id = new.client_id and role = 'client' and paid_until is not null;
  end if;
  return null;
end $$;
drop trigger if exists payment_month on public.payments;
create trigger payment_month after insert or update of status on public.payments
  for each row execute function app_private.tg_month_paid();

-- El entrenador confirma un mes (con pago) o lo regala (p_amount nulo). Devuelve la nueva fecha de vencimiento.
create or replace function public.confirm_month(p_client_id uuid, p_amount integer, p_method text, p_reference text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := app_private.require_admin(); pr profiles; v_until timestamptz;
begin
  select * into pr from profiles where id = p_client_id and role = 'client' for update;
  if not found then raise exception 'Cliente no encontrado.'; end if;
  if pr.status <> 'active' then raise exception 'La cuenta de este cliente no está activa.'; end if;
  if p_amount is null then
    update profiles set paid_until = app_private.due_after(greatest(coalesce(paid_until, now()), now()), 1) where id = pr.id;
    update payment_claims set status = 'atendido' where user_id = pr.id and kind = 'mensualidad' and status = 'pendiente';
  else
    if p_amount <= 0 then raise exception 'Importe no válido.'; end if;
    if exists (select 1 from payments where client_id = pr.id and concept = 'mensualidad' and status = 'confirmado'
               and confirmed_at > now() - interval '2 minutes') then
      raise exception 'Acabas de confirmar un mes de este cliente. Si de verdad pagó dos, espera 2 minutos.';
    end if;
    insert into payments (client_id, payer_name, concept, amount_crc, method, reference, paid_at, status, recorded_by, confirmed_by, confirmed_at, notes)
    values (pr.id, pr.name, 'mensualidad', p_amount, p_method, left(trim(coalesce(p_reference, '')), 120), now(), 'confirmado', v_admin, v_admin, now(), '');
  end if;
  select paid_until into v_until from profiles where id = pr.id;
  return v_until;
end $$;
revoke all on function public.confirm_month(uuid, integer, text, text) from public, anon;
grant execute on function public.confirm_month(uuid, integer, text, text) to authenticated;

-- ---------------------------------------------------------------- foto del SINPE (carpeta privada)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Solo en su propia carpeta, con la cuenta pendiente, activa o vencida (no suspendida) y máximo 10 por hora.
create or replace function public.can_upload_receipt(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,60}\.(jpg|jpeg|png|webp|heic|heif)$' and split_part(p_name, '/', 1) = auth.uid()::text
    and exists (select 1 from profiles where id = auth.uid() and role = 'client' and status <> 'suspended')
    and (select count(*) from storage.objects o where o.bucket_id = 'comprobantes' and o.name like auth.uid()::text || '/%'
         and o.created_at > now() - interval '1 hour') < 10;
$$;
revoke all on function public.can_upload_receipt(text) from public, anon;
grant execute on function public.can_upload_receipt(text) to authenticated;

drop policy if exists receipts_insert on storage.objects;
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and public.can_upload_receipt(name));
drop policy if exists receipts_read on storage.objects;
create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and (public.is_admin() or split_part(name, '/', 1) = auth.uid()::text));
drop policy if exists receipts_delete on storage.objects;
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (public.is_admin() or split_part(name, '/', 1) = auth.uid()::text));

-- Aviso «ya pagué», ahora con foto y también para la mensualidad.
drop function if exists public.report_payment(text);
create or replace function public.report_payment(p_receipt text default '', p_photo text default '', p_kind text default 'inscripcion') returns text
language plpgsql security definer set search_path = public as $$
declare
  pr profiles; e enrollments;
  v_receipt text := left(regexp_replace(coalesce(p_receipt, ''), '[^0-9A-Za-z-]', '', 'g'), 40);
  v_photo text := coalesce(p_photo, '');
begin
  select * into pr from profiles where id = auth.uid() and role = 'client' and status <> 'suspended';
  if not found then raise exception 'Inicia sesión para avisar tu pago.'; end if;
  if p_kind = 'inscripcion' then
    select * into e from enrollments where user_id = pr.id and status in ('solicitada', 'pendiente_pago') order by created_at desc limit 1;
    if not found then
      if pr.status = 'active' then return 'ya_confirmado'; end if;
      raise exception 'No encontramos una inscripción pendiente de pago.';
    end if;
  elsif p_kind = 'mensualidad' then
    if pr.status <> 'active' then raise exception 'Primero completa tu inscripción.'; end if;
  else
    raise exception 'Aviso no válido.';
  end if;
  if v_photo <> '' and (split_part(v_photo, '/', 1) <> pr.id::text
     or not exists (select 1 from storage.objects where bucket_id = 'comprobantes' and name = v_photo)) then
    raise exception 'No encontramos la foto. Vuelve a subirla.';
  end if;
  if (select count(*) from payment_claims c where c.user_id = pr.id and c.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Ya le avisamos a tu entrenador. Espera a que revise tu pago.';
  end if;
  insert into payment_claims (enrollment_id, user_id, receipt, photo, kind)
  values (case when p_kind = 'inscripcion' then e.id end, pr.id, v_receipt, v_photo, p_kind);
  return 'avisado';
end $$;
revoke all on function public.report_payment(text, text, text) from public, anon;
grant execute on function public.report_payment(text, text, text) to authenticated;

-- ---------------------------------------------------------------- recordatorio 3 días antes
create or replace function app_private.send_due_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_admin uuid := (select id from profiles where role = 'admin'); v_fee integer := (select monthly_fee_crc from billing_settings);
  p record; v_date date; v_days int; v_n int := 0;
  meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  if v_admin is null then return 0; end if;
  for p in select id, name, paid_until, (paid_until at time zone 'America/Costa_Rica')::date as d from profiles
      where role = 'client' and status = 'active' and paid_until > now() and reminded_for is distinct from paid_until
        and (paid_until at time zone 'America/Costa_Rica')::date - (now() at time zone 'America/Costa_Rica')::date <= 3
      for update skip locked
  loop
    v_date := p.d; v_days := v_date - (now() at time zone 'America/Costa_Rica')::date;
    insert into messages (from_id, to_id, body) values (v_admin, p.id,
      '⏰ Hola, ' || split_part(p.name, ' ', 1) || '. Tu mensualidad de FARRACH PERFORMANCE vence '
      || case v_days when 0 then 'HOY' when 1 then 'mañana' else 'en ' || v_days || ' días' end
      || ', el ' || extract(day from v_date)::int || ' de ' || meses[extract(month from v_date)::int] || ' de ' || extract(year from v_date)::int || '.'
      || case when v_fee is not null then ' Monto: ₡' || replace(to_char(v_fee, 'FM999,999,999'), ',', '.') || '.' else '' end
      || ' Paga por SINPE Móvil al +506 7192 2679 y sube la foto en «Mi mensualidad» para no perder tu acceso.');
    update profiles set reminded_for = p.paid_until where id = p.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function app_private.send_due_reminders() from public, anon, authenticated;

-- Respaldo: también se revisa cuando alguien abre la app (solo envía lo que toca y nunca dos veces).
create or replace function public.check_due_reminders() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then perform app_private.send_due_reminders(); end if;
end $$;
revoke all on function public.check_due_reminders() from public, anon;
grant execute on function public.check_due_reminders() to authenticated;

-- Todos los días a las 8:00 a. m. de Costa Rica (14:00 UTC), aunque nadie abra la app.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('farrach-recordatorios', '0 14 * * *', 'select app_private.send_due_reminders()');
exception when others then
  raise notice 'pg_cron no disponible (%): los recordatorios se envían al abrir la app.', sqlerrm;
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.billing_settings;
  end if;
exception when duplicate_object then null;
end $$;


-- ================================================================ 20261229000000_videos_oficiales.sql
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

-- ================================================================ 20261230000000_instagram.sql
-- FARRACH PERFORMANCE · usuario de Instagram del negocio (lo escribe el entrenador; lo ven los clientes).
-- Se puede ejecutar más de una vez.
alter table public.billing_settings add column if not exists instagram text not null default '';
alter table public.billing_settings drop constraint if exists billing_settings_instagram_check;
alter table public.billing_settings add constraint billing_settings_instagram_check check (instagram ~ '^([a-z0-9._]{1,30})?$');
grant update (instagram) on public.billing_settings to authenticated;

notify pgrst, 'reload schema';

-- ================================================================ 20261231000000_seguridad.sql
-- FARRACH PERFORMANCE · parche de seguridad (diciembre 2026). Se puede ejecutar más de una vez.
-- 1) Crear una cuenta con el correo de otra persona ya no da acceso a la inscripción de esa persona.
-- 2) El formulario anónimo de inscripción queda cerrado: evita solicitudes falsas en masa.

create or replace function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c app_private.account_codes;
  e enrollments;
  cfg app_private.config;
  v_name text;
begin
  if meta ? 'setup_code' then
    select * into cfg from app_private.config;
    if exists (select 1 from profiles where role = 'admin') then
      raise exception 'Ya existe un administrador principal.';
    end if;
    if cfg.setup_code is null or app_private.norm_code(meta ->> 'setup_code') <> app_private.norm_code(cfg.setup_code) then
      raise exception 'Código de instalación incorrecto.';
    end if;
    insert into profiles (id, role, status, name, email, phone)
    values (new.id, 'admin', 'active', left(trim(coalesce(meta ->> 'name', 'Administrador')), 120),
            lower(new.email), left(trim(coalesce(meta ->> 'phone', '')), 30));
    update app_private.config set setup_code = null where id; -- un solo uso
    return new;
  end if;

  if meta ? 'activation_code' then
    select * into c from app_private.account_codes
      where kind = 'activation' and email = lower(new.email) and expires_at > now() and attempts < 10
        and code_hash = app_private.hash_code(meta ->> 'activation_code')
      limit 1;
    if not found then raise exception 'Código de activación no válido o vencido.'; end if;
    select * into e from enrollments where id = c.enrollment_id and status = 'confirmada' and user_id is null;
    if not found then raise exception 'La inscripción no está confirmada.'; end if;
    insert into profiles (id, role, status, name, email, phone, goal, experience, modality, relevant_info, consent_given, consent_at)
    values (new.id, 'client', 'active', e.full_name, lower(new.email), e.phone, e.goal, e.experience, e.modality,
            e.relevant_info, e.consent_given, case when e.consent_given then e.created_at end);
    update enrollments set user_id = new.id where id = e.id;
    update payments set client_id = new.id where enrollment_id = e.id;
    delete from app_private.account_codes where id = c.id;
    return new;
  end if;

  -- Registro propio desde la app: nombre completo, correo y contraseña. La cuenta queda PENDIENTE (sin acceso a
  -- nada) hasta que la inscripción se paga y se confirma: tarjeta/PayPal verificados en el servidor, SINPE
  -- confirmado por el entrenador o cortesía del entrenador.
  if meta ? 'self_signup' then
    v_name := left(regexp_replace(trim(coalesce(meta ->> 'full_name', '')), '\s+', ' ', 'g'), 120);
    if length(v_name) < 3 or v_name !~ ' ' then raise exception 'Indica tu nombre completo (nombre y apellido).'; end if;
    if coalesce(meta ->> 'consent', '') <> '1' then raise exception 'Acepta la política de privacidad para crear tu cuenta.'; end if;
    if exists (select 1 from profiles where email = lower(new.email)) then raise exception 'Ya existe una cuenta con este correo.'; end if;
    insert into profiles (id, role, status, name, email, phone, consent_given, consent_at)
    values (new.id, 'client', 'pending', v_name, lower(new.email), '', true, now());
    -- Nunca se une a una solicitud anterior con el mismo correo: el correo no está verificado y otra persona podría
    -- leer sus datos o quedarse con su pago. Quien fue inscrito por el entrenador entra con su código de activación.
    insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given, user_id)
    values (v_name, lower(new.email), '', '', '', 'personal', '', true, new.id);
    return new;
  end if;

  raise exception 'Registro no permitido. Solicita tu inscripción en la app.';
end $$;

create or replace function public.submit_enrollment(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p ->> 'email', '')));
  v_name text := left(trim(coalesce(p ->> 'fullName', '')), 120);
  v_phone text := left(trim(coalesce(p ->> 'phone', '')), 30);
  v_goal text := left(trim(coalesce(p ->> 'goal', '')), 500);
  v_info text := left(trim(coalesce(p ->> 'relevantInfo', '')), 2000);
  v_consent boolean := coalesce((p ->> 'consentGiven')::boolean, false);
  v_modality text := coalesce(p ->> 'modality', 'personal');
  v_id text;
begin
  -- Solo el administrador. Los clientes crean su propia cuenta (auth.signUp), que tiene límite de intentos.
  if coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'Actualiza la app para crear tu cuenta.';
  end if;
  if length(v_name) < 3 then raise exception 'Indica tu nombre completo.'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Correo electrónico no válido.'; end if;
  if v_phone !~ '^(\+?506)?\s?\d{4}[-\s]?\d{4}$' then raise exception 'Teléfono no válido (8 dígitos, ej. 8888-8888).'; end if;
  if v_goal = '' then raise exception 'Cuéntanos tu objetivo deportivo.'; end if;
  if v_info <> '' and not v_consent then raise exception 'Para guardar tu información personal necesitamos tu consentimiento.'; end if;
  if v_modality not in ('personal', 'grupo') then raise exception 'Modalidad no válida.'; end if;
  if exists (select 1 from profiles where email = v_email) then raise exception 'Ya existe una cuenta con este correo.'; end if;
  if exists (select 1 from enrollments where email = v_email and status not in ('rechazada', 'confirmada')) then
    raise exception 'Ya hay una solicitud en curso con este correo.';
  end if;
  insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given)
  values (v_name, v_email, v_phone, v_goal, left(trim(coalesce(p ->> 'experience', '')), 500), v_modality,
          case when v_consent then v_info else '' end, v_consent)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.submit_enrollment(jsonb) from public, anon;
grant execute on function public.submit_enrollment(jsonb) to authenticated;

notify pgrst, 'reload schema';

-- ================================================================ 20270101000000_usuarios_y_fisioterapia.sql
-- FARRACH PERFORMANCE · usuarios, Google/Apple, fisioterapia y ₡2.500 al mes. Se puede ejecutar más de una vez.
-- 1) Nombre de usuario único por cliente: entra con su usuario o con su correo.
-- 2) Cuentas creadas con Google o Apple (cuando se activen en Supabase): también quedan pendientes de pago.
-- 3) Fisioterapeuta con cuenta propia: solo ve el chat de fisioterapia y el nombre de quien le escribe.
-- 4) Se paga lo mismo cada mes: ₡2.500. El recordatorio se envía 2 días antes.
-- 5) Se quitan los mensajes a todos los clientes.

-- ---------------------------------------------------------------- precio mensual (una sola vez; después lo cambia el entrenador)
alter table app_private.config add column if not exists monthly_2500 boolean not null default false;
update public.billing_settings set monthly_fee_crc = 2500, updated_at = now()
  where exists (select 1 from app_private.config where not monthly_2500);
update app_private.config set monthly_2500 = true where not monthly_2500;

-- ---------------------------------------------------------------- nombre de usuario
alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (username ~ '^[a-z0-9._]{3,20}$' and username ~ '[a-z]');
create unique index if not exists profiles_username_unique on public.profiles (username) where username is not null;

create or replace function public.username_status(p_username text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when coalesce(lower(trim(p_username)), '') !~ '^[a-z0-9._]{3,20}$' or lower(p_username) !~ '[a-z]' then 'invalid'
    when lower(trim(p_username)) ~ '(farrach|admin|coach|entrenador|fisioterap|soporte)' then 'taken'
    when exists (select 1 from profiles where username = lower(trim(p_username))) then 'taken'
    else 'ok' end;
$$;

-- Entrar con el usuario: devuelve el correo SOLO si la contraseña es correcta. Nunca dice si el usuario existe.
create table if not exists app_private.login_attempts (username text not null, at timestamptz not null default now());
create index if not exists login_attempts_idx on app_private.login_attempts (username, at);
create or replace function public.username_email(p_username text, p_password text) returns text
language plpgsql security definer set search_path = public as $$
declare v_user text := left(lower(trim(coalesce(p_username, ''))), 20); v_email text; v_hash text;
begin
  delete from app_private.login_attempts where at < now() - interval '15 minutes';
  if (select count(*) from app_private.login_attempts where username = v_user) >= 10 then return 'limit'; end if;
  select u.email, u.encrypted_password into v_email, v_hash
    from profiles p join auth.users u on u.id = p.id where p.username = v_user;
  if coalesce(v_hash, '') <> '' and extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash then return v_email; end if;
  insert into app_private.login_attempts (username) values (v_user);
  return null;
end $$;

-- El cliente elige su usuario (y acepta la política si entró con Google o Apple).
create or replace function public.complete_account(p_username text, p_full_name text, p_consent boolean) returns void
language plpgsql security definer set search_path = public as $$
declare pr profiles; v_user text := lower(trim(coalesce(p_username, ''))); v_name text := left(regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g'), 120);
begin
  select * into pr from profiles where id = auth.uid() and role = 'client' for update;
  if not found then raise exception 'Inicia sesión para continuar.'; end if;
  if v_user is distinct from pr.username then
    case public.username_status(v_user)
      when 'invalid' then raise exception 'Usa de 3 a 20 letras minúsculas, números, punto o guion bajo.';
      when 'taken' then raise exception 'Ese nombre de usuario ya está ocupado. Prueba con otro.';
      else null;
    end case;
  end if;
  if not pr.consent_given and not coalesce(p_consent, false) then raise exception 'Acepta la política de privacidad para continuar.'; end if;
  if length(v_name) < 3 or v_name !~ ' ' then raise exception 'Escribe tu nombre completo (nombre y apellido).'; end if;
  update profiles set username = v_user, name = v_name, consent_given = true, consent_at = coalesce(consent_at, now()) where id = pr.id;
  update enrollments set full_name = v_name, consent_given = true where user_id = pr.id;
end $$;

create or replace function public.has_password() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select encrypted_password from auth.users where id = auth.uid()), '') <> '';
$$;

-- ---------------------------------------------------------------- fisioterapeuta
do $$ declare c text; begin
  select conname into c from pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%role%';
  if c is not null then execute format('alter table public.profiles drop constraint %I', c); end if;
end $$;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'client', 'physio'));
create unique index if not exists one_physio on public.profiles ((role)) where role = 'physio';
alter table app_private.account_codes drop constraint if exists account_codes_kind_check;
alter table app_private.account_codes add constraint account_codes_kind_check check (kind in ('activation', 'reset', 'physio'));

create or replace function public.is_physio() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'physio' and status = 'active');
$$;

create table if not exists public.physio_messages (
  id text primary key default gen_random_uuid()::text,
  client_id uuid not null references public.profiles (id) on delete cascade,
  sender text not null check (sender in ('client', 'physio')),
  body text not null check (length(body) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists physio_messages_client on public.physio_messages (client_id, created_at);
alter table public.physio_messages enable row level security;
-- Datos de salud: solo el cliente y el fisioterapeuta. El entrenador NO los ve. Se escribe solo con physio_send.
drop policy if exists physio_read on public.physio_messages;
create policy physio_read on public.physio_messages for select to authenticated using (client_id = auth.uid() or public.is_physio());
revoke all on public.physio_messages from anon, authenticated;
grant select on public.physio_messages to authenticated;
alter table public.profiles add column if not exists physio_consent_at timestamptz;

create or replace function public.create_physio_invite(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text := app_private.new_code(); v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform app_private.require_admin();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Correo no válido.'; end if;
  if exists (select 1 from profiles where role = 'physio') then raise exception 'Ya hay un fisioterapeuta. Quítalo primero para invitar a otro.'; end if;
  if exists (select 1 from profiles where email = v_email) then raise exception 'Ese correo ya lo usa otra cuenta. Usa otro correo.'; end if;
  delete from app_private.account_codes where kind = 'physio';
  insert into app_private.account_codes (kind, email, code_hash, expires_at) values ('physio', v_email, app_private.hash_code(v_code), now() + interval '7 days');
  return v_code;
end $$;

create or replace function public.check_physio_code(p_email text, p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from app_private.account_codes where kind = 'physio' and email = lower(trim(p_email)) and expires_at > now()
             and attempts < 10 and code_hash = app_private.hash_code(p_code)) then return true; end if;
  update app_private.account_codes set attempts = attempts + 1 where kind = 'physio' and email = lower(trim(p_email));
  return false;
end $$;

-- Quita el acceso del fisioterapeuta. Las conversaciones de los clientes se conservan.
create or replace function public.remove_physio() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app_private.require_admin();
  delete from app_private.account_codes where kind = 'physio';
  delete from auth.users where id in (select id from profiles where role = 'physio');
end $$;

-- Nombre del fisioterapeuta (nulo si todavía no hay).
create or replace function public.physio_name() returns text
language sql stable security definer set search_path = public as $$
  select name from profiles where role = 'physio' and status = 'active' and auth.uid() is not null;
$$;

create or replace function public.physio_threads() returns table (client_id uuid, name text, last_body text, last_at timestamptz, unread integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, l.body, l.created_at,
         (select count(*)::int from physio_messages x where x.client_id = p.id and x.sender = 'client' and x.read_at is null)
  from profiles p join lateral (select body, created_at from physio_messages m where m.client_id = p.id order by created_at desc limit 1) l on true
  where public.is_physio() order by l.created_at desc;
$$;

create or replace function public.physio_send(p_body text, p_client_id uuid default null, p_consent boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_body text := left(trim(coalesce(p_body, '')), 2000);
begin
  if v_body = '' then raise exception 'Escribe un mensaje.'; end if;
  if public.is_physio() then
    if not exists (select 1 from physio_messages where client_id = p_client_id) then raise exception 'Conversación no encontrada.'; end if;
    insert into physio_messages (client_id, sender, body) values (p_client_id, 'physio', v_body);
    return;
  end if;
  if not public.is_active_client() then raise exception 'Tu cuenta no está activa.'; end if;
  if not exists (select 1 from profiles where role = 'physio' and status = 'active') then raise exception 'Todavía no hay un fisioterapeuta disponible.'; end if;
  if p_consent then update profiles set physio_consent_at = coalesce(physio_consent_at, now()) where id = auth.uid(); end if;
  if not exists (select 1 from profiles where id = auth.uid() and physio_consent_at is not null) then
    raise exception 'Acepta compartir esta información con el fisioterapeuta.';
  end if;
  if (select count(*) from physio_messages where client_id = auth.uid() and sender = 'client' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Enviaste muchos mensajes. Espera un momento.';
  end if;
  insert into physio_messages (client_id, sender, body) values (auth.uid(), 'client', v_body);
end $$;

create or replace function public.physio_mark_read(p_client_id uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_physio() then update physio_messages set read_at = now() where client_id = p_client_id and sender = 'client' and read_at is null;
  else update physio_messages set read_at = now() where client_id = auth.uid() and sender = 'physio' and read_at is null; end if;
end $$;

-- El cliente puede borrar su conversación (datos de salud) cuando quiera.
create or replace function public.physio_delete_chat() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from physio_messages where client_id = auth.uid();
  update profiles set physio_consent_at = null where id = auth.uid();
end $$;

-- ---------------------------------------------------------------- altas de cuentas
create or replace function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c app_private.account_codes;
  e enrollments;
  cfg app_private.config;
  v_name text;
  v_user text := lower(trim(coalesce(meta ->> 'username', '')));
begin
  if meta ? 'setup_code' then
    select * into cfg from app_private.config;
    if exists (select 1 from profiles where role = 'admin') then
      raise exception 'Ya existe un administrador principal.';
    end if;
    if cfg.setup_code is null or app_private.norm_code(meta ->> 'setup_code') <> app_private.norm_code(cfg.setup_code) then
      raise exception 'Código de instalación incorrecto.';
    end if;
    insert into profiles (id, role, status, name, email, phone)
    values (new.id, 'admin', 'active', left(trim(coalesce(meta ->> 'name', 'Administrador')), 120),
            lower(new.email), left(trim(coalesce(meta ->> 'phone', '')), 30));
    update app_private.config set setup_code = null where id; -- un solo uso
    return new;
  end if;

  if meta ? 'activation_code' then
    select * into c from app_private.account_codes
      where kind = 'activation' and email = lower(new.email) and expires_at > now() and attempts < 10
        and code_hash = app_private.hash_code(meta ->> 'activation_code')
      limit 1;
    if not found then raise exception 'Código de activación no válido o vencido.'; end if;
    select * into e from enrollments where id = c.enrollment_id and status = 'confirmada' and user_id is null;
    if not found then raise exception 'La inscripción no está confirmada.'; end if;
    insert into profiles (id, role, status, name, email, phone, goal, experience, modality, relevant_info, consent_given, consent_at)
    values (new.id, 'client', 'active', e.full_name, lower(new.email), e.phone, e.goal, e.experience, e.modality,
            e.relevant_info, e.consent_given, case when e.consent_given then e.created_at end);
    update enrollments set user_id = new.id where id = e.id;
    update payments set client_id = new.id where enrollment_id = e.id;
    delete from app_private.account_codes where id = c.id;
    return new;
  end if;

  -- Registro propio desde la app: nombre completo, correo y contraseña. La cuenta queda PENDIENTE (sin acceso a
  -- nada) hasta que la inscripción se paga y se confirma: tarjeta/PayPal verificados en el servidor, SINPE
  -- confirmado por el entrenador o cortesía del entrenador.
  if meta ? 'self_signup' then
    v_name := left(regexp_replace(trim(coalesce(meta ->> 'full_name', '')), '\s+', ' ', 'g'), 120);
    if length(v_name) < 3 or v_name !~ ' ' then raise exception 'Indica tu nombre completo (nombre y apellido).'; end if;
    if coalesce(meta ->> 'consent', '') <> '1' then raise exception 'Acepta la política de privacidad para crear tu cuenta.'; end if;
    if exists (select 1 from profiles where email = lower(new.email)) then raise exception 'Ya existe una cuenta con este correo.'; end if;
    if v_user <> '' and public.username_status(v_user) <> 'ok' then raise exception 'Ese nombre de usuario no está disponible.'; end if;
    insert into profiles (id, role, status, name, email, phone, consent_given, consent_at, username)
    values (new.id, 'client', 'pending', v_name, lower(new.email), '', true, now(), nullif(v_user, ''));
    -- Nunca se une a una solicitud anterior con el mismo correo: el correo no está verificado y otra persona podría
    -- leer sus datos o quedarse con su pago. Quien fue inscrito por el entrenador entra con su código de activación.
    insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given, user_id)
    values (v_name, lower(new.email), '', '', '', 'personal', '', true, new.id);
    return new;
  end if;

  -- Fisioterapeuta: solo con el código que genera el entrenador para ese correo.
  if meta ? 'physio_code' then
    select * into c from app_private.account_codes
      where kind = 'physio' and email = lower(new.email) and expires_at > now() and attempts < 10
        and code_hash = app_private.hash_code(meta ->> 'physio_code') limit 1;
    if not found then raise exception 'Código no válido o vencido.'; end if;
    v_name := left(regexp_replace(trim(coalesce(meta ->> 'full_name', '')), '\s+', ' ', 'g'), 120);
    if length(v_name) < 3 then raise exception 'Indica tu nombre completo.'; end if;
    insert into profiles (id, role, status, name, email, phone) values (new.id, 'physio', 'active', v_name, lower(new.email), '');
    delete from app_private.account_codes where kind = 'physio';
    return new;
  end if;

  -- Google o Apple: el proveedor lo escribe el servidor (raw_app_meta_data), no el teléfono. Queda PENDIENTE de pago
  -- igual que cualquier cuenta; al entrar elige su nombre de usuario y acepta la política de privacidad.
  if coalesce(new.raw_app_meta_data ->> 'provider', 'email') in ('google', 'apple') and coalesce(new.email, '') <> '' then
    v_name := left(regexp_replace(trim(coalesce(nullif(meta ->> 'full_name', ''), nullif(meta ->> 'name', ''), '')), '\s+', ' ', 'g'), 120);
    if length(v_name) < 3 then v_name := 'Cliente nuevo'; end if;
    insert into profiles (id, role, status, name, email, phone) values (new.id, 'client', 'pending', v_name, lower(new.email), '');
    insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given, user_id)
    values (v_name, lower(new.email), '', '', '', 'personal', '', false, new.id);
    return new;
  end if;

  raise exception 'Registro no permitido. Solicita tu inscripción en la app.';
end $$;

-- Si alguien creó antes una cuenta con un correo ajeno, al entrar el dueño real con Google o Apple esa contraseña y
-- esas sesiones dejan de servir. No aplica al entrenador ni al fisioterapeuta (sus cuentas nacen con un código).
create or replace function app_private.tg_social_linked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data -> 'providers', '[]') ?| array['google', 'apple'] and not coalesce(old.raw_app_meta_data -> 'providers', '[]') ?| array['google', 'apple']
     and coalesce(old.encrypted_password, '') <> '' and exists (select 1 from profiles where id = new.id and role = 'client') then
    new.encrypted_password := '';
    delete from auth.sessions where user_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists farrach_social_linked on auth.users;
create trigger farrach_social_linked before update of raw_app_meta_data on auth.users
  for each row execute function app_private.tg_social_linked();

create or replace function public.delete_my_account(p_password text) returns void
language plpgsql security definer set search_path = public as $$
declare v_hash text; v_role text;
begin
  select encrypted_password into v_hash from auth.users where id = auth.uid();
  select role into v_role from profiles where id = auth.uid();
  -- Cuenta de cliente creada con Google o Apple: no tiene contraseña; basta con su sesión y escribir ELIMINAR.
  if v_role = 'client' and coalesce(v_hash, '') = '' then
    if upper(trim(coalesce(p_password, ''))) <> 'ELIMINAR' then raise exception 'Escribe ELIMINAR para confirmar.'; end if;
  elsif coalesce(v_hash, '') = '' or extensions.crypt(coalesce(p_password, ''), v_hash) <> v_hash then
    raise exception 'La contraseña no es correcta.';
  end if;
  if v_role = 'client' then
    perform app_private.purge_client(auth.uid());
  elsif v_role = 'physio' then
    delete from auth.users where id = auth.uid();
  elsif v_role = 'admin' then
    truncate payments, enrollments, bookings, sessions, workout_logs, measurements, message_reads, messages,
      routine_assignments, routines, timer_presets, exercises, posts, prices, preferences cascade;
    delete from app_private.account_codes where true;
    delete from auth.users where id in (select id from profiles);
    -- Para volver a instalar hace falta un código nuevo, generado desde el editor SQL.
  end if;
end $$;

-- ---------------------------------------------------------------- recordatorio 2 días antes
create or replace function app_private.send_due_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_admin uuid := (select id from profiles where role = 'admin'); v_fee integer := (select monthly_fee_crc from billing_settings);
  p record; v_date date; v_days int; v_n int := 0;
  meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  if v_admin is null then return 0; end if;
  for p in select id, name, paid_until, (paid_until at time zone 'America/Costa_Rica')::date as d from profiles
      where role = 'client' and status = 'active' and paid_until > now() and reminded_for is distinct from paid_until
        and (paid_until at time zone 'America/Costa_Rica')::date - (now() at time zone 'America/Costa_Rica')::date <= 2
      for update skip locked
  loop
    v_date := p.d; v_days := v_date - (now() at time zone 'America/Costa_Rica')::date;
    insert into messages (from_id, to_id, body) values (v_admin, p.id,
      '⏰ Hola, ' || split_part(p.name, ' ', 1) || '. Tu mensualidad de FARRACH PERFORMANCE vence '
      || case v_days when 0 then 'HOY' when 1 then 'mañana' else 'en ' || v_days || ' días' end
      || ', el ' || extract(day from v_date)::int || ' de ' || meses[extract(month from v_date)::int] || ' de ' || extract(year from v_date)::int || '.'
      || case when v_fee is not null then ' Monto: ₡' || replace(to_char(v_fee, 'FM999,999,999'), ',', '.') || '.' else '' end
      || ' Paga por SINPE Móvil al +506 7192 2679 y sube la foto en «Mi mensualidad» para no perder tu acceso.');
    update profiles set reminded_for = p.paid_until where id = p.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------- sin mensajes a todos
drop policy if exists msg_read on public.messages;
create policy msg_read on public.messages for select to authenticated using (
  public.is_active_client() and (from_id = auth.uid() or to_id = auth.uid()));
-- Los anteriores no se borran, pero ya nadie los ve; y no se pueden crear nuevos.
alter table public.messages drop constraint if exists messages_no_broadcast;
alter table public.messages add constraint messages_no_broadcast check (to_id is not null) not valid;

-- ---------------------------------------------------------------- permisos
revoke all on function public.username_status(text), public.username_email(text, text), public.complete_account(text, text, boolean),
  public.has_password(), public.is_physio(), public.create_physio_invite(text), public.check_physio_code(text, text), public.remove_physio(),
  public.physio_name(), public.physio_threads(), public.physio_send(text, uuid, boolean), public.physio_mark_read(uuid), public.physio_delete_chat() from public, anon;
grant execute on function public.username_status(text), public.username_email(text, text), public.check_physio_code(text, text) to anon, authenticated;
grant execute on function public.complete_account(text, text, boolean), public.has_password(), public.is_physio(), public.create_physio_invite(text),
  public.remove_physio(), public.physio_name(), public.physio_threads(), public.physio_send(text, uuid, boolean), public.physio_mark_read(uuid), public.physio_delete_chat() to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.physio_messages; end if;
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';

-- ================================================================ CÓDIGO DE INSTALACIÓN (se repite aquí para que el SQL Editor lo muestre)
-- FARRACH PERFORMANCE · en pareja y condición física. Se puede ejecutar más de una vez. No borra nada.
-- Una cuenta puede ser de 1 o 2 personas (máximo 2) que entrenan juntas: comparten contraseña y cada una tiene su usuario.
-- En el ranking salen los dos usuarios, y en los grupos reducidos ocupan 2 plazas (nunca más de 6 personas).
alter table public.profiles add column if not exists partner_username text;
alter table public.profiles drop constraint if exists profiles_partner_check;
alter table public.profiles add constraint profiles_partner_check
  check (partner_username is null or (username is not null and partner_username <> username and partner_username ~ '^[a-z0-9._]{3,20}$' and partner_username ~ '[a-z]'));
create unique index if not exists profiles_partner_unique on public.profiles (partner_username) where partner_username is not null;

create or replace function public.username_status(p_username text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when coalesce(lower(trim(p_username)), '') !~ '^[a-z0-9._]{3,20}$' or lower(p_username) !~ '[a-z]' then 'invalid'
    when lower(trim(p_username)) ~ '(farrach|admin|coach|entrenador|fisioterap|soporte)' then 'taken'
    when exists (select 1 from profiles where lower(trim(p_username)) in (username, partner_username)) then 'taken'
    else 'ok' end;
$$;

-- Los dos usuarios sirven para entrar. Devuelve el correo SOLO si la contraseña es correcta.
create or replace function public.username_email(p_username text, p_password text) returns text
language plpgsql security definer set search_path = public as $$
declare v_user text := left(lower(trim(coalesce(p_username, ''))), 20); v_email text; v_hash text;
begin
  delete from app_private.login_attempts where at < now() - interval '15 minutes';
  if (select count(*) from app_private.login_attempts where username = v_user) >= 10 then return 'limit'; end if;
  select u.email, u.encrypted_password into v_email, v_hash
    from profiles p join auth.users u on u.id = p.id where v_user in (p.username, p.partner_username) limit 1;
  if coalesce(v_hash, '') <> '' and extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash then return v_email; end if;
  insert into app_private.login_attempts (username) values (v_user);
  return null;
end $$;

-- La web pregunta si el servidor ya guarda la pareja y la condición física antes de pedirlas.
create or replace function public.signup_extras() returns boolean language sql immutable as $$ select true $$;
revoke all on function public.signup_extras() from public;
grant execute on function public.signup_extras() to anon, authenticated;

-- Completa la cuenta recién creada por app_private.handle_new_user (corre después: el nombre va detrás por orden alfabético).
create or replace function app_private.tg_signup_extras() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_user text; v_partner text := lower(trim(coalesce(meta ->> 'partner_username', '')));
  l1 text := coalesce(meta ->> 'condition', ''); l2 text := coalesce(meta ->> 'partner_condition', '');
  i1 text := left(trim(coalesce(meta ->> 'injuries', '')), 300); i2 text := left(trim(coalesce(meta ->> 'partner_injuries', '')), 300);
  levels text[] := array['Principiante', 'Intermedio', 'Avanzado']; v_exp text; v_info text;
begin
  if not meta ? 'self_signup' then return new; end if;
  select username into v_user from profiles where id = new.id and role = 'client' and consent_given;
  if not found then return new; end if;
  if not l1 = any(levels) then l1 := ''; end if;
  if not l2 = any(levels) then l2 := ''; end if;
  if v_partner = '' then
    v_exp := l1; v_info := i1;
  else
    if v_user is null or v_partner = v_user or public.username_status(v_partner) <> 'ok' then
      raise exception 'El usuario de la segunda persona no está disponible.';
    end if;
    v_exp := concat_ws(' · ', v_user || ': ' || nullif(l1, ''), v_partner || ': ' || nullif(l2, ''));
    v_info := concat_ws(' · ', v_user || ': ' || nullif(i1, ''), v_partner || ': ' || nullif(i2, ''));
    update profiles set partner_username = v_partner, name = v_user || ' y ' || v_partner where id = new.id;
    update enrollments set full_name = v_user || ' y ' || v_partner where user_id = new.id;
  end if;
  update profiles set experience = v_exp, relevant_info = v_info where id = new.id;
  update enrollments set experience = v_exp, relevant_info = v_info where user_id = new.id;
  return new;
end $$;
revoke all on function app_private.tg_signup_extras() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_extras on auth.users;
create trigger on_auth_user_created_extras after insert on auth.users
  for each row execute function app_private.tg_signup_extras();

-- ---------------------------------------------------------------- plazas: una pareja ocupa 2 en los grupos
alter table public.bookings add column if not exists seats integer not null default 1;
alter table public.bookings drop constraint if exists bookings_seats_check;
alter table public.bookings add constraint bookings_seats_check check (seats in (1, 2));

create or replace function public.tg_booking_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare s sessions;
begin
  if tg_op = 'UPDATE' then new.seats := old.seats; end if;
  if new.status = 'cancelada' then return new; end if;
  select * into s from sessions where id = new.session_id for update;
  if s.cancelled then raise exception 'La sesión fue cancelada.'; end if;
  if tg_op = 'INSERT' and s.starts_at <= now() then raise exception 'La sesión ya comenzó o terminó.'; end if;
  if s.modality = 'personal' and s.client_id is not null and s.client_id <> new.client_id then
    raise exception 'Sesión personal asignada a otro cliente.';
  end if;
  if tg_op = 'UPDATE' and old.status <> 'cancelada' then return new; end if; -- ya ocupaba plaza
  new.seats := case when s.modality = 'grupo' and exists (select 1 from profiles where id = new.client_id and partner_username is not null) then 2 else 1 end;
  if (select coalesce(sum(seats), 0) from bookings where session_id = new.session_id and status <> 'cancelada' and id <> new.id) + new.seats > s.capacity then
    raise exception '%', case when new.seats = 2 then 'No quedan 2 plazas disponibles para la pareja.' else 'No quedan plazas disponibles.' end;
  end if;
  return new;
end $$;

create or replace function public.tg_session_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare booked integer;
begin
  select coalesce(sum(seats), 0) into booked from bookings where session_id = new.id and status <> 'cancelada';
  if new.capacity < booked then
    raise exception 'Ya hay % reservas; no se puede bajar a %.', booked, new.capacity;
  end if;
  return new;
end $$;

create or replace function public.session_occupancy() returns table (session_id text, booked integer)
language sql stable security definer set search_path = public as $$
  select s.id, (select coalesce(sum(b.seats), 0)::int from bookings b where b.session_id = s.id and b.status <> 'cancelada')
  from sessions s
  where public.is_admin()
     or (public.is_active_client() and not s.cancelled and (s.modality = 'grupo' or s.client_id = auth.uid()));
$$;

-- ---------------------------------------------------------------- podio con los dos usuarios
create or replace function public.monthly_podium(p_month text)
returns table (place int, name text, points int, attendances int, workout_days int, sets int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_start timestamptz; v_end timestamptz;
begin
  if not (public.is_active_client() or public.is_admin()) then raise exception 'Acceso restringido.'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Mes no válido.'; end if;
  v_start := (p_month || '-01')::timestamp at time zone 'America/Costa_Rica';
  v_end := ((p_month || '-01')::date + interval '1 month')::timestamp at time zone 'America/Costa_Rica';
  return query
  with c as (
    select id, name, username, partner_username from profiles where role = 'client' and status = 'active'
  ), att as (
    select b.client_id, count(*)::int as n from bookings b join sessions s on s.id = b.session_id
    where b.status = 'asistio' and s.starts_at >= v_start and s.starts_at < v_end group by b.client_id
  ), day_sets as (
    select w.client_id, (w.date at time zone 'America/Costa_Rica')::date as d,
      sum((select count(*) from jsonb_array_elements(w.entries) e, jsonb_array_elements(coalesce(e -> 'sets', '[]'::jsonb)) st
           where coalesce((st ->> 'reps')::numeric, 0) > 0))::int as n
    from workout_logs w where w.completed and w.date >= v_start and w.date < v_end
    group by w.client_id, (w.date at time zone 'America/Costa_Rica')::date
  ), wk as (
    select client_id, count(*)::int as days, sum(least(n, 20))::int as s from day_sets group by client_id
  ), ms as (
    select m.client_id, least(count(distinct (m.date at time zone 'America/Costa_Rica')::date), 2)::int as n
    from measurements m where m.date >= v_start and m.date < v_end group by m.client_id
  ), pts as (
    select c.id, c.name, c.username, c.partner_username, coalesce(att.n, 0) as a, coalesce(wk.days, 0) as d, coalesce(wk.s, 0) as st,
      coalesce(att.n, 0) * 15 + coalesce(wk.days, 0) * 10 + coalesce(wk.s, 0) + coalesce(ms.n, 0) * 5 as p
    from c left join att on att.client_id = c.id left join wk on wk.client_id = c.id left join ms on ms.client_id = c.id
  ), r as (
    select pts.*, (rank() over (order by p desc, a desc, d desc))::int as pl from pts where p > 0
  )
  select r.pl,
    case when r.partner_username is not null then r.username || ' y ' || r.partner_username else split_part(trim(r.name), ' ', 1) || case when split_part(trim(r.name), ' ', 2) <> '' then ' ' || upper(left(split_part(trim(r.name), ' ', 2), 1)) || '.' else '' end end,
    r.p, r.a, r.d, r.st
  from r where r.pl <= 3 order by r.pl, r.name limit 6;
end $$;
revoke all on function public.monthly_podium(text) from public, anon;
grant execute on function public.monthly_podium(text) to authenticated;

notify pgrst, 'reload schema';

select setup_code as "CÓDIGO DE INSTALACIÓN (anótalo: la app lo pide para crear al administrador)" from app_private.config;
