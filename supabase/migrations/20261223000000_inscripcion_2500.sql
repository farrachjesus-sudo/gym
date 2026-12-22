-- FARRACH PERFORMANCE · la inscripción pasa a costar ₡2.500.
-- Las inscripciones ya confirmadas o pagadas conservan su importe; las que aún no se pagaron pasan a ₡2.500.
-- Ejecutar en el SQL Editor de Supabase después de las migraciones anteriores.

alter table public.enrollments drop constraint if exists enrollments_fee_crc_check;
alter table public.enrollments add constraint enrollments_fee_crc_check check (fee_crc in (2000, 2500));
alter table public.enrollments alter column fee_crc set default 2500;
update public.enrollments set fee_crc = 2500
  where status in ('solicitada', 'pendiente_pago', 'rechazada') and fee_crc <> 2500;
