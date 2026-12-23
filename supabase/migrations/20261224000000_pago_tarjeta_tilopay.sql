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
