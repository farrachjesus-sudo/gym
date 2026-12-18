-- FARRACH PERFORMANCE · ranking mensual de esfuerzo.
-- El administrador calcula el ranking completo en su app (ya ve todos los datos).
-- Cada cliente solo puede consultar SU lugar y sus puntos, nunca los de otras personas.
-- Misma regla que src/domain/ranking.ts:
--   15 por asistencia confirmada · 10 por día con entrenamiento completado ·
--   1 por serie registrada (máx. 20 por día) · 5 por día con medidas (máx. 2 al mes).
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

create or replace function public.my_monthly_rank(p_month text)
returns table (place int, points int, participants int, attendances int, workout_days int, sets int, measurement_days int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  if not public.is_active_client() then raise exception 'Acceso restringido.'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Mes no válido.'; end if;
  v_start := (p_month || '-01')::timestamp at time zone 'America/Costa_Rica';
  v_end := ((p_month || '-01')::date + interval '1 month')::timestamp at time zone 'America/Costa_Rica';
  return query
  with c as (
    select id from profiles where role = 'client' and status = 'active'
  ), att as (
    select b.client_id, count(*)::int as n
    from bookings b join sessions s on s.id = b.session_id
    where b.status = 'asistio' and s.starts_at >= v_start and s.starts_at < v_end
    group by b.client_id
  ), day_sets as (
    select w.client_id, (w.date at time zone 'America/Costa_Rica')::date as d,
      sum((select count(*) from jsonb_array_elements(w.entries) e, jsonb_array_elements(coalesce(e -> 'sets', '[]'::jsonb)) st
           where coalesce((st ->> 'reps')::numeric, 0) > 0))::int as n
    from workout_logs w
    where w.completed and w.date >= v_start and w.date < v_end
    group by w.client_id, (w.date at time zone 'America/Costa_Rica')::date
  ), wk as (
    select client_id, count(*)::int as days, sum(least(n, 20))::int as s from day_sets group by client_id
  ), ms as (
    select m.client_id, least(count(distinct (m.date at time zone 'America/Costa_Rica')::date), 2)::int as n
    from measurements m where m.date >= v_start and m.date < v_end group by m.client_id
  ), pts as (
    select c.id, coalesce(att.n, 0) as a, coalesce(wk.days, 0) as d, coalesce(wk.s, 0) as st, coalesce(ms.n, 0) as m,
      coalesce(att.n, 0) * 15 + coalesce(wk.days, 0) * 10 + coalesce(wk.s, 0) + coalesce(ms.n, 0) * 5 as p
    from c left join att on att.client_id = c.id left join wk on wk.client_id = c.id left join ms on ms.client_id = c.id
  ), r as (
    select pts.*, (rank() over (order by p desc, a desc, d desc))::int as pl, (count(*) over ())::int as total from pts
  )
  select r.pl, r.p, r.total, r.a, r.d, r.st, r.m from r where r.id = auth.uid();
end $$;

revoke all on function public.my_monthly_rank(text) from public, anon;
grant execute on function public.my_monthly_rank(text) to authenticated;
