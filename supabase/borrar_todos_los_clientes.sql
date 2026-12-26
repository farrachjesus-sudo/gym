-- FARRACH PERFORMANCE · BORRAR A TODOS LOS CLIENTES (no se puede deshacer).
-- Borra: todas las cuentas de clientes y sus rutinas asignadas, entrenamientos, medidas, reservas, mensajes y avisos
-- de pago; todas las inscripciones y solicitudes; y las sesiones personales 1:1.
-- NO toca: al administrador, rutinas, ejercicios, música, precios, publicaciones ni sesiones grupales.
-- Los pagos confirmados quedan sin nombre ("Cliente eliminado") para no perder los ingresos; los demás se borran.
-- Pegar TODO en Supabase → SQL Editor → New query → Run. Al final muestra cuántos quedan (deben ser 0).
do $$
begin
  delete from public.payments where status <> 'confirmado';
  update public.payments set client_id = null, enrollment_id = null, payer_name = 'Cliente eliminado', reference = '', notes = '';
  delete from public.enrollments where true;
  delete from public.sessions where client_id is not null;
  delete from app_private.account_codes where true;
  delete from auth.users where id in (select id from public.profiles where role = 'client');
end $$;

select (select count(*) from public.profiles where role = 'client') as "CLIENTES QUE QUEDAN",
       (select count(*) from public.enrollments) as "INSCRIPCIONES QUE QUEDAN",
       (select count(*) from public.profiles where role = 'admin') as "ADMINISTRADOR",
       (select count(*) from storage.objects where bucket_id = 'comprobantes') as "FOTOS DE SINPE";
