-- FARRACH PERFORMANCE · ACTUALIZACIÓN DEL SERVIDOR (diciembre 2026).
-- Para un servidor que YA tiene instalado instalar_todo.sql. Pega TODO este archivo en
-- Supabase → SQL Editor → New query y pulsa Run. Se puede ejecutar otra vez sin problema.
-- Incluye: cortesía, ₡2.500, tarjeta (Tilopay), PayPal, registro propio, podio del mes y aviso de pago del asistente.

-- ================================================================ 20261222000000_inscripcion_gratuita.sql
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

-- ================================================================ 20261223000000_inscripcion_2500.sql
-- FARRACH PERFORMANCE · la inscripción pasa a costar ₡2.500.
-- Las inscripciones ya confirmadas o pagadas conservan su importe; las que aún no se pagaron pasan a ₡2.500.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

alter table public.enrollments drop constraint if exists enrollments_fee_crc_check;
alter table public.enrollments add constraint enrollments_fee_crc_check check (fee_crc in (2000, 2500));
alter table public.enrollments alter column fee_crc set default 2500;
update public.enrollments set fee_crc = 2500
  where status in ('solicitada', 'pendiente_pago', 'rechazada') and fee_crc <> 2500;

-- ================================================================ 20261224000000_pago_tarjeta_tilopay.sql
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

-- ================================================================ 20261225000000_pago_paypal.sql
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

-- ================================================================ 20261226000000_registro_y_podio.sql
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

-- ================================================================ 20261227000000_aviso_de_pago.sql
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

select 'Actualización lista: asistente con aviso de pago, registro, podio, ₡2.500, cortesía, tarjeta y PayPal' as "RESULTADO";
