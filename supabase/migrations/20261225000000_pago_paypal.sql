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
