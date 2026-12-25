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
