-- FARRACH PERFORMANCE · parche de seguridad (diciembre 2026). Se puede ejecutar más de una vez.
-- 1) Crear una cuenta con el correo de otra persona ya no da acceso a la inscripción de esa persona.
-- 2) El formulario anónimo de inscripción queda cerrado: evita solicitudes falsas en masa.

create or replace function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c app_private.account_codes;
  e enrollments;
  cfg app_private.config;
  v_name text;
begin
  if meta ? 'setup_code' then
    select * into cfg from app_private.config;
    if exists (select 1 from profiles where role = 'admin') then
      raise exception 'Ya existe un administrador principal.';
    end if;
    if cfg.setup_code is null or app_private.norm_code(meta ->> 'setup_code') <> app_private.norm_code(cfg.setup_code) then
      raise exception 'Código de instalación incorrecto.';
    end if;
    insert into profiles (id, role, status, name, email, phone)
    values (new.id, 'admin', 'active', left(trim(coalesce(meta ->> 'name', 'Administrador')), 120),
            lower(new.email), left(trim(coalesce(meta ->> 'phone', '')), 30));
    update app_private.config set setup_code = null where id; -- un solo uso
    return new;
  end if;

  if meta ? 'activation_code' then
    select * into c from app_private.account_codes
      where kind = 'activation' and email = lower(new.email) and expires_at > now() and attempts < 10
        and code_hash = app_private.hash_code(meta ->> 'activation_code')
      limit 1;
    if not found then raise exception 'Código de activación no válido o vencido.'; end if;
    select * into e from enrollments where id = c.enrollment_id and status = 'confirmada' and user_id is null;
    if not found then raise exception 'La inscripción no está confirmada.'; end if;
    insert into profiles (id, role, status, name, email, phone, goal, experience, modality, relevant_info, consent_given, consent_at)
    values (new.id, 'client', 'active', e.full_name, lower(new.email), e.phone, e.goal, e.experience, e.modality,
            e.relevant_info, e.consent_given, case when e.consent_given then e.created_at end);
    update enrollments set user_id = new.id where id = e.id;
    update payments set client_id = new.id where enrollment_id = e.id;
    delete from app_private.account_codes where id = c.id;
    return new;
  end if;

  -- Registro propio desde la app: nombre completo, correo y contraseña. La cuenta queda PENDIENTE (sin acceso a
  -- nada) hasta que la inscripción se paga y se confirma: tarjeta/PayPal verificados en el servidor, SINPE
  -- confirmado por el entrenador o cortesía del entrenador.
  if meta ? 'self_signup' then
    v_name := left(regexp_replace(trim(coalesce(meta ->> 'full_name', '')), '\s+', ' ', 'g'), 120);
    if length(v_name) < 3 or v_name !~ ' ' then raise exception 'Indica tu nombre completo (nombre y apellido).'; end if;
    if coalesce(meta ->> 'consent', '') <> '1' then raise exception 'Acepta la política de privacidad para crear tu cuenta.'; end if;
    if exists (select 1 from profiles where email = lower(new.email)) then raise exception 'Ya existe una cuenta con este correo.'; end if;
    insert into profiles (id, role, status, name, email, phone, consent_given, consent_at)
    values (new.id, 'client', 'pending', v_name, lower(new.email), '', true, now());
    -- Nunca se une a una solicitud anterior con el mismo correo: el correo no está verificado y otra persona podría
    -- leer sus datos o quedarse con su pago. Quien fue inscrito por el entrenador entra con su código de activación.
    insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given, user_id)
    values (v_name, lower(new.email), '', '', '', 'personal', '', true, new.id);
    return new;
  end if;

  raise exception 'Registro no permitido. Solicita tu inscripción en la app.';
end $$;

create or replace function public.submit_enrollment(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p ->> 'email', '')));
  v_name text := left(trim(coalesce(p ->> 'fullName', '')), 120);
  v_phone text := left(trim(coalesce(p ->> 'phone', '')), 30);
  v_goal text := left(trim(coalesce(p ->> 'goal', '')), 500);
  v_info text := left(trim(coalesce(p ->> 'relevantInfo', '')), 2000);
  v_consent boolean := coalesce((p ->> 'consentGiven')::boolean, false);
  v_modality text := coalesce(p ->> 'modality', 'personal');
  v_id text;
begin
  -- Solo el administrador. Los clientes crean su propia cuenta (auth.signUp), que tiene límite de intentos.
  if coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'Actualiza la app para crear tu cuenta.';
  end if;
  if length(v_name) < 3 then raise exception 'Indica tu nombre completo.'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Correo electrónico no válido.'; end if;
  if v_phone !~ '^(\+?506)?\s?\d{4}[-\s]?\d{4}$' then raise exception 'Teléfono no válido (8 dígitos, ej. 8888-8888).'; end if;
  if v_goal = '' then raise exception 'Cuéntanos tu objetivo deportivo.'; end if;
  if v_info <> '' and not v_consent then raise exception 'Para guardar tu información personal necesitamos tu consentimiento.'; end if;
  if v_modality not in ('personal', 'grupo') then raise exception 'Modalidad no válida.'; end if;
  if exists (select 1 from profiles where email = v_email) then raise exception 'Ya existe una cuenta con este correo.'; end if;
  if exists (select 1 from enrollments where email = v_email and status not in ('rechazada', 'confirmada')) then
    raise exception 'Ya hay una solicitud en curso con este correo.';
  end if;
  insert into enrollments (full_name, email, phone, goal, experience, modality, relevant_info, consent_given)
  values (v_name, v_email, v_phone, v_goal, left(trim(coalesce(p ->> 'experience', '')), 500), v_modality,
          case when v_consent then v_info else '' end, v_consent)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.submit_enrollment(jsonb) from public, anon;
grant execute on function public.submit_enrollment(jsonb) to authenticated;

notify pgrst, 'reload schema';
