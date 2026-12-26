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
