-- FARRACH PERFORMANCE · datos para pagar por SINPE Móvil.
-- Una sola fila. La lee cualquiera (también la app de clientes antes de tener cuenta), porque el cliente
-- necesita saber a qué número pagar. Solo el administrador la cambia.
-- Ejecutar en el SQL Editor de Supabase después de la migración principal.

create table if not exists public.payment_info (
  id boolean primary key default true check (id),
  sinpe_phone text not null default '' check (sinpe_phone ~ '^([0-9]{8})?$'),
  sinpe_name text not null default '' check (char_length(sinpe_name) <= 120),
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
grant update (sinpe_phone, sinpe_name, updated_at) on public.payment_info to authenticated;
