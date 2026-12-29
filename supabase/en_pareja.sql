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

select 'LISTO: parejas y condición física instaladas' as "RESULTADO";
