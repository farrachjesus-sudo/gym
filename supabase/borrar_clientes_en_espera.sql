-- FARRACH PERFORMANCE · BORRAR A LOS CLIENTES EN ESPERA.
-- Borra a quienes NO han pagado: cuentas creadas en la app que siguen "pendientes de pago" y solicitudes de
-- inscripción solicitadas o pendientes de pago (con sus pagos sin confirmar e intentos de pago en línea).
-- NO toca: clientes activos, inscripciones pagadas o confirmadas, pagos confirmados, al administrador ni
-- rutinas, ejercicios, música o ranking.
-- Pegar TODO en Supabase → SQL Editor → New query → Run. Al final muestra cuántos se borraron.

drop table if exists _espera, _cuentas, _conteo;
create temp table _espera as
  select e.id, e.user_id from public.enrollments e
  where e.status in ('solicitada', 'pendiente_pago')
    and not exists (select 1 from public.payments p where p.enrollment_id = e.id and p.status = 'confirmado');
create temp table _cuentas as
  select id from public.profiles where role = 'client' and status = 'pending';
create temp table _conteo (cuentas int, solicitudes int, pagos int);

insert into _conteo values (
  (select count(*) from _cuentas),
  (select count(*) from _espera),
  (select count(*) from public.payments where enrollment_id in (select id from _espera) and status <> 'confirmado'));

delete from public.payments where enrollment_id in (select id from _espera) and status <> 'confirmado';
delete from public.enrollments where id in (select id from _espera);
delete from auth.users where id in (select id from _cuentas);

select cuentas as "CUENTAS EN ESPERA BORRADAS", solicitudes as "SOLICITUDES BORRADAS", pagos as "PAGOS SIN CONFIRMAR BORRADOS" from _conteo;
