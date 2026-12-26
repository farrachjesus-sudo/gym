-- FARRACH PERFORMANCE · SOLO LO NUEVO: usuarios y fisioterapia. Se puede ejecutar más de una vez.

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

select 'LISTO: usuarios y fisioterapia instalados' as "RESULTADO";
