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
