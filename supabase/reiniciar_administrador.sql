-- FARRACH PERFORMANCE · BORRAR AL ADMINISTRADOR Y PREPARAR UNO NUEVO.
-- Borra la(s) cuenta(s) de administrador (FARRACH COACH). NO toca clientes, inscripciones, pagos, rutinas ni ejercicios.
-- Al final muestra un CÓDIGO DE INSTALACIÓN nuevo: ábrelo en FARRACH COACH para crear el administrador nuevo.
-- Pegar TODO en Supabase → SQL Editor → New query → Run.

delete from auth.users where id in (select id from public.profiles where role = 'admin');
update app_private.config set setup_code = app_private.new_code() where id;
select setup_code as "NUEVO CÓDIGO DE INSTALACIÓN (úsalo en FARRACH COACH para crear el administrador)"
from app_private.config;
