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
