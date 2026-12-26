-- FARRACH PERFORMANCE · usuario de Instagram del negocio (lo escribe el entrenador; lo ven los clientes).
-- Se puede ejecutar más de una vez.
alter table public.billing_settings add column if not exists instagram text not null default '';
alter table public.billing_settings drop constraint if exists billing_settings_instagram_check;
alter table public.billing_settings add constraint billing_settings_instagram_check check (instagram ~ '^([a-z0-9._]{1,30})?$');
grant update (instagram) on public.billing_settings to authenticated;

notify pgrst, 'reload schema';
