-- FARRACH PERFORMANCE — Esquema para modo multi-dispositivo (Supabase / Postgres)
-- Replica en el SERVIDOR las reglas de src/data/api.ts mediante Row Level Security (RLS).
-- Importes en colones (CRC), enteros.
-- Estado: propuesta, todavía no probada contra un proyecto Supabase real. Revísala antes de usarla en producción.

create extension if not exists pgcrypto;

-- ---------- Perfiles (1:1 con auth.users) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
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
  must_change_password boolean not null default true,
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

-- ---------- Inscripciones ----------
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(full_name) between 3 and 120),
  email text not null,
  phone text not null,
  goal text not null,
  experience text not null default '',
  modality text not null check (modality in ('personal', 'grupo')),
  relevant_info text not null default '',
  consent_given boolean not null default false,
  fee_crc integer not null default 2000 check (fee_crc = 2000),
  status text not null default 'solicitada'
    check (status in ('solicitada', 'pendiente_pago', 'pagada', 'confirmada', 'rechazada')),
  user_id uuid references public.profiles(id),
  confirmation_code text unique,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Sin consentimiento no se guarda información personal sensible.
  check (consent_given or relevant_info = '')
);

-- ---------- Pagos ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid references public.enrollments(id),
  client_id uuid references public.profiles(id),
  payer_name text not null,
  concept text not null check (concept in ('inscripcion', 'sesion', 'paquete', 'plan', 'otro')),
  amount_crc integer not null check (amount_crc > 0),
  method text not null check (method in ('efectivo', 'sinpe_movil', 'transferencia', 'tarjeta', 'otro')),
  reference text not null default '',
  paid_at timestamptz not null,
  status text not null default 'registrado' check (status in ('registrado', 'confirmado', 'anulado')),
  provider text not null default 'manual',
  recorded_by uuid not null references public.profiles(id),
  confirmed_by uuid references public.profiles(id),
  confirmed_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Una inscripción solo pasa a 'pagada' o 'confirmada' si hay pagos CONFIRMADOS que cubran la tarifa.
create or replace function public.check_enrollment_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('pagada', 'confirmada') and new.status is distinct from old.status then
    if coalesce((select sum(amount_crc) from payments
                 where enrollment_id = new.id and concept = 'inscripcion' and status = 'confirmado'), 0) < new.fee_crc then
      raise exception 'No hay pagos confirmados que cubran la inscripción';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger enrollment_paid_guard before update on public.enrollments
  for each row execute function public.check_enrollment_paid();

-- ---------- Catálogo y contenido ----------
create table public.prices (
  id uuid primary key default gen_random_uuid(),
  name text not null, description text not null default '',
  amount_crc integer not null check (amount_crc >= 0), active boolean not null default true
);
create table public.exercises (
  id text primary key, name text not null,
  area text not null check (area in ('boxeo', 'fuerza', 'preparacion', 'funcional')),
  category text not null default '', level text not null default 'inicial',
  equipment text not null default '', muscles text not null default '',
  instructions text[] not null default '{}', safety text[] not null default '{}', demo_url text
);
create table public.timer_presets (
  id text primary key, name text not null,
  prep_sec integer not null, work_sec integer not null, rest_sec integer not null, cycles integer not null,
  exercises text[] not null, sounds boolean not null default true, music boolean not null default true
);
create table public.routines (
  id uuid primary key default gen_random_uuid(), name text not null, area text not null,
  description text not null default '', items jsonb not null default '[]',
  timer_preset_id text references public.timer_presets(id), updated_at timestamptz not null default now()
);
create table public.routine_assignments (
  routine_id uuid references public.routines(id) on delete cascade,
  client_id uuid references public.profiles(id) on delete cascade,
  primary key (routine_id, client_id)
);
create table public.posts (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null,
  area text not null default 'general', published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Sesiones y reservas ----------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  modality text not null check (modality in ('personal', 'grupo')),
  area text not null,
  starts_at timestamptz not null,
  duration_min integer not null check (duration_min > 0),
  -- Grupos reducidos: máximo 6. Personal: 1.
  capacity integer not null check (capacity >= 1 and capacity <= case when modality = 'grupo' then 6 else 1 end),
  location text not null default '', notes text not null default '',
  client_id uuid references public.profiles(id),
  cancelled boolean not null default false
);
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'reservada' check (status in ('reservada', 'cancelada', 'asistio', 'no_asistio')),
  created_at timestamptz not null default now()
);
create unique index one_active_booking on public.bookings (session_id, client_id) where status <> 'cancelada';

-- Impide superar las plazas incluso con reservas simultáneas (bloquea la fila de la sesión).
create or replace function public.check_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare s sessions;
begin
  if new.status = 'cancelada' then return new; end if;
  select * into s from sessions where id = new.session_id for update;
  if s.cancelled then raise exception 'La sesión fue cancelada'; end if;
  if tg_op = 'INSERT' and s.starts_at <= now() then raise exception 'La sesión ya comenzó'; end if;
  if s.modality = 'personal' and s.client_id is not null and s.client_id <> new.client_id then
    raise exception 'Sesión personal asignada a otro cliente';
  end if;
  if (select count(*) from bookings where session_id = new.session_id and status <> 'cancelada' and id <> new.id) >= s.capacity then
    raise exception 'No quedan plazas disponibles';
  end if;
  return new;
end $$;
create trigger booking_capacity before insert or update on public.bookings
  for each row execute function public.check_capacity();

-- ---------- Progreso y mensajes ----------
create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  routine_id uuid references public.routines(id) on delete set null,
  title text not null, date timestamptz not null default now(),
  entries jsonb not null default '[]', completed boolean not null default true,
  duration_sec integer, rpe integer check (rpe between 1 and 10), notes text not null default ''
);
create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  date timestamptz not null default now(),
  weight_kg numeric, body_fat_pct numeric, waist_cm numeric, chest_cm numeric, arm_cm numeric, thigh_cm numeric,
  notes text not null default ''
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid references public.profiles(id) on delete cascade, -- null = comunicado a todos
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table public.message_reads (
  message_id uuid references public.messages(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (message_id, user_id)
);
create table public.preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null default '{}'
);

-- =================== ROW LEVEL SECURITY ===================
alter table public.profiles enable row level security;
alter table public.enrollments enable row level security;
alter table public.payments enable row level security;
alter table public.prices enable row level security;
alter table public.exercises enable row level security;
alter table public.timer_presets enable row level security;
alter table public.routines enable row level security;
alter table public.routine_assignments enable row level security;
alter table public.posts enable row level security;
alter table public.sessions enable row level security;
alter table public.bookings enable row level security;
alter table public.workout_logs enable row level security;
alter table public.measurements enable row level security;
alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
alter table public.preferences enable row level security;

-- Admin: acceso total a todo.
do $$ declare t text; begin
  foreach t in array array['profiles','enrollments','payments','prices','exercises','timer_presets','routines',
    'routine_assignments','posts','sessions','bookings','workout_logs','measurements','messages','message_reads','preferences']
  loop execute format('create policy admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())', t); end loop;
end $$;

-- Perfiles: cada cliente ve el suyo; puede ver el nombre del admin (para "Mi entrenador").
-- Cambiar el rol o el estado solo es posible para el admin (no hay política de UPDATE para clientes).
create policy own_profile on public.profiles for select using (id = auth.uid() or role = 'admin');

-- Inscripción pública: cualquiera (incluso sin cuenta) puede SOLICITAR, siempre como 'solicitada'.
create policy enroll_insert on public.enrollments for insert to anon, authenticated
  with check (status = 'solicitada' and user_id is null and confirmation_code is null and fee_crc = 2000);
create policy enroll_own on public.enrollments for select using (user_id = auth.uid());

-- Pagos: el cliente solo LEE los suyos. Nunca los crea ni los confirma.
create policy pay_own on public.payments for select using (
  client_id = auth.uid() or enrollment_id in (select id from enrollments where user_id = auth.uid()));

-- Contenido visible para clientes activos.
create policy prices_read on public.prices for select using (public.is_active_client() and active);
create policy ex_read on public.exercises for select using (public.is_active_client());
create policy tp_read on public.timer_presets for select using (public.is_active_client());
create policy posts_read on public.posts for select using (public.is_active_client() and published);
create policy ra_own on public.routine_assignments for select using (client_id = auth.uid());
create policy routines_own on public.routines for select using (
  id in (select routine_id from routine_assignments where client_id = auth.uid()));

-- Sesiones: grupales abiertas, o personales del propio cliente.
create policy sessions_read on public.sessions for select using (
  public.is_active_client() and not cancelled and (modality = 'grupo' or client_id = auth.uid()));

-- Reservas: el cliente activo crea las suyas y puede cancelarlas; no puede marcar su asistencia.
create policy book_read on public.bookings for select using (client_id = auth.uid());
create policy book_insert on public.bookings for insert with check (
  public.is_active_client() and client_id = auth.uid() and status = 'reservada');
create policy book_cancel on public.bookings for update
  using (client_id = auth.uid() and status = 'reservada')
  with check (client_id = auth.uid() and status = 'cancelada');

-- Progreso: solo lo propio.
create policy logs_own on public.workout_logs for all
  using (client_id = auth.uid()) with check (client_id = auth.uid() and public.is_active_client());
create policy meas_own on public.measurements for all
  using (client_id = auth.uid()) with check (client_id = auth.uid() and public.is_active_client());

-- Mensajes: el cliente lee lo que envió, lo que recibió y los comunicados; solo escribe al admin.
create policy msg_read on public.messages for select using (from_id = auth.uid() or to_id = auth.uid() or to_id is null);
create policy msg_send on public.messages for insert with check (
  public.is_active_client() and from_id = auth.uid()
  and to_id = (select id from profiles where role = 'admin'));
create policy reads_own on public.message_reads for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy prefs_own on public.preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- La activación de cuentas (crear el usuario en auth.users y su perfil) y la confirmación de pagos se hacen en
-- Edge Functions con la clave de servicio, tras verificar que quien llama es el admin (is_admin()).
