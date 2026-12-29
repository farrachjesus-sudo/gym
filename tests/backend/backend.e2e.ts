/**
 * Prueba de extremo a extremo del backend contra un Supabase REAL (local o de pruebas).
 * Nunca la ejecutes contra el proyecto de producción: crea y borra datos.
 *
 *   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... SETUP_CODE=... npm run test:backend
 *
 * SETUP_CODE es el código de instalación que muestra la migración (base recién creada).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL!;
const KEY = process.env.SUPABASE_ANON_KEY!;
const SETUP = process.env.SETUP_CODE!;
assert.ok(URL && KEY && SETUP, 'Faltan SUPABASE_URL, SUPABASE_ANON_KEY o SETUP_CODE');

const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = client();
const run = Date.now().toString(36);
const mail = (n: string) => `${n}.${run}@prueba.farrach.test`;
const PW = 'Entreno2026x';

async function expectError(p: PromiseLike<{ error: unknown }>, re?: RegExp) {
  const { error } = (await p) as { error: { message: string } | null };
  assert.ok(error, 'se esperaba un error');
  if (re) assert.match(error!.message, re);
}

async function signUp(email: string, data: Record<string, string>, password = PW) {
  const c = client();
  const r = await c.auth.signUp({ email, password, options: { data } });
  return { c, ...r };
}

/** Inscribe, paga, confirma y activa a un cliente. Devuelve su cliente autenticado. */
async function newClient(admin: SupabaseClient, name: string, modality = 'grupo') {
  const email = mail(name);
  const { data: enrollmentId, error } = await admin.rpc('submit_enrollment', {
    p: { fullName: `Cliente ${name}`, email, phone: '8888-8888', goal: 'Fuerza', experience: '', modality, relevantInfo: '', consentGiven: false },
  });
  assert.equal(error, null);
  const { data: payId } = await admin.rpc('record_payment', {
    p: { enrollmentId, payerName: name, concept: 'inscripcion', amountCRC: 2500, method: 'sinpe_movil', reference: 'X', paidAt: new Date().toISOString(), notes: '' },
  });
  assert.equal((await admin.rpc('confirm_payment', { p_id: payId })).error, null);
  const conf = await admin.rpc('confirm_enrollment', { p_id: enrollmentId });
  assert.equal(conf.error, null);
  const s = await signUp(email, { activation_code: conf.data.activation_code });
  assert.equal(s.error, null);
  const { data: me } = await s.c.from('profiles').select('*').eq('email', email).single();
  return { c: s.c, id: me.id as string, email, enrollmentId: enrollmentId as string };
}

let admin: SupabaseClient;
let adminId: string;

test('instalación: un único administrador con código de un solo uso', async () => {
  assert.equal((await anon.rpc('has_admin')).data, false);
  assert.equal((await anon.rpc('check_setup_code', { p_code: 'AAAAA-BBBBB' })).data, false);
  assert.equal((await anon.rpc('check_setup_code', { p_code: SETUP.toLowerCase() })).data, true);

  // Registro libre sin código: rechazado.
  assert.ok((await signUp(mail('libre'), {})).error);
  // Código de instalación incorrecto: rechazado.
  assert.ok((await signUp(mail('falso'), { setup_code: 'AAAAA-BBBBB', name: 'X' })).error);

  const r = await signUp(mail('admin'), { setup_code: SETUP, name: 'Jesús', phone: '7008-1490' });
  assert.equal(r.error, null);
  admin = r.c;
  const { data: p } = await admin.from('profiles').select('*').single();
  assert.equal(p.role, 'admin');
  adminId = p.id;
  assert.equal((await anon.rpc('has_admin')).data, true);

  // El código ya no sirve: no puede haber un segundo administrador.
  assert.ok((await signUp(mail('admin2'), { setup_code: SETUP, name: 'Otro' })).error);
});

test('visitantes sin sesión: solo pueden solicitar inscripción', async () => {
  const { data: rows } = await anon.from('enrollments').select('*');
  assert.deepEqual(rows ?? [], []);
  await expectError(anon.from('enrollments').insert({ full_name: 'Hack', email: 'h@x.com', modality: 'grupo', status: 'pagada' }));
  await expectError(anon.from('payments').select('*'));
  await expectError(anon.rpc('confirm_payment', { p_id: 'x' }));
  await expectError(admin.rpc('submit_enrollment', { p: { fullName: 'A', email: 'mal', phone: '1' } }), /nombre/);
  await expectError(admin.rpc('submit_enrollment', {
    p: { fullName: 'Sin Consentimiento', email: mail('nc'), phone: '8888-8888', goal: 'x', relevantInfo: 'lesión', consentGiven: false },
  }), /consentimiento/);
});

test('inscripción: solo pasa a pagada con pagos CONFIRMADOS que cubran ₡2.500', async () => {
  const email = mail('ana');
  const { data: id } = await admin.rpc('submit_enrollment', {
    p: { fullName: 'Ana Rodríguez', email, phone: '8888-8888', goal: 'Boxeo', experience: 'Ninguna', modality: 'grupo', relevantInfo: 'Rodilla', consentGiven: true },
  });
  await expectError(admin.rpc('submit_enrollment', { p: { fullName: 'Ana R', email, phone: '8888-8888', goal: 'x', modality: 'grupo' } }), /en curso/);

  // Saltarse el pago: rechazado por la regla de transición y por el trigger.
  await expectError(admin.rpc('set_enrollment_status', { p_id: id, p_to: 'pagada' }));
  assert.equal((await admin.rpc('set_enrollment_status', { p_id: id, p_to: 'pendiente_pago' })).error, null);
  await expectError(admin.rpc('set_enrollment_status', { p_id: id, p_to: 'pagada' }), /pagos confirmados/);
  await expectError(admin.from('enrollments').update({ status: 'pagada' }).eq('id', id), /pagos confirmados/);
  await expectError(admin.rpc('confirm_enrollment', { p_id: id }), /pagada/);
  assert.equal((await admin.from('enrollments').select('fee_crc').eq('id', id).single()).data!.fee_crc, 2500);

  // Pago parcial confirmado: aún no.
  const { data: p1 } = await admin.rpc('record_payment', {
    p: { enrollmentId: id, payerName: 'Ana', concept: 'inscripcion', amountCRC: 1000, method: 'efectivo', reference: '', paidAt: new Date().toISOString(), notes: '' },
  });
  await admin.rpc('confirm_payment', { p_id: p1 });
  let { data: e } = await admin.from('enrollments').select('status').eq('id', id).single();
  assert.equal(e!.status, 'pendiente_pago');

  // Pago registrado pero NO confirmado: no cuenta.
  const { data: p2 } = await admin.rpc('record_payment', {
    p: { enrollmentId: id, payerName: 'Ana', concept: 'inscripcion', amountCRC: 1500, method: 'sinpe_movil', reference: 'SINPE', paidAt: new Date().toISOString(), notes: '' },
  });
  await expectError(admin.rpc('set_enrollment_status', { p_id: id, p_to: 'pagada' }), /pagos confirmados/);
  await admin.rpc('confirm_payment', { p_id: p2 });
  ({ data: e } = await admin.from('enrollments').select('status').eq('id', id).single());
  assert.equal(e!.status, 'pagada');
  await expectError(admin.rpc('confirm_payment', { p_id: p2 }), /registrados/);

  // Confirmación y activación con código.
  const { data: conf } = await admin.rpc('confirm_enrollment', { p_id: id });
  assert.match(conf.activation_code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.match(conf.confirmation_code, /^FP-\d{4}-[0-9A-F]{6}$/);

  assert.equal((await anon.rpc('check_activation_code', { p_email: email, p_code: 'AAAAA-AAAAA' })).data, 'invalid');
  assert.ok((await signUp(email, { activation_code: 'AAAAA-AAAAA' })).error);
  assert.ok((await signUp(mail('otro'), { activation_code: conf.activation_code })).error, 'el código va ligado al correo');
  assert.equal((await anon.rpc('check_activation_code', { p_email: email.toUpperCase(), p_code: conf.activation_code.toLowerCase() })).data, 'ok');

  const s = await signUp(email, { activation_code: conf.activation_code });
  assert.equal(s.error, null);
  const { data: prof } = await s.c.from('profiles').select('*').eq('email', email).single();
  assert.equal(prof.role, 'client');
  assert.equal(prof.relevant_info, 'Rodilla');
  // El código es de un solo uso.
  assert.equal((await anon.rpc('check_activation_code', { p_email: email, p_code: conf.activation_code })).data, 'exists');
  // El cliente ve su inscripción y sus pagos.
  const { data: myPays } = await s.c.from('payments').select('*');
  assert.equal(myPays!.length, 2);
});

test('cada cliente solo accede a sus propios datos', async () => {
  const a = await newClient(admin, 'luis');
  const b = await newClient(admin, 'sofia');

  assert.equal((await a.c.from('profiles').select('id')).data!.length, 2, 'se ve a sí mismo y al entrenador');
  assert.equal((await a.c.from('enrollments').select('id')).data!.length, 1);
  assert.equal((await a.c.from('payments').select('id')).data!.length, 1);

  // No puede tocar perfiles, pagos ni inscripciones.
  await a.c.from('profiles').update({ role: 'admin', status: 'active' }).eq('id', a.id);
  assert.equal((await admin.from('profiles').select('role').eq('id', a.id).single()).data!.role, 'client');
  await expectError(a.c.from('payments').insert({ payer_name: 'x', concept: 'inscripcion', amount_crc: 2000, method: 'efectivo', paid_at: new Date().toISOString() }));
  await expectError(a.c.rpc('record_payment', { p: {} }), /administrador/);
  await expectError(a.c.rpc('confirm_enrollment', { p_id: a.enrollmentId }), /administrador/);
  await expectError(a.c.rpc('create_reset_code', { p_client_id: b.id }), /administrador/);

  // Progreso: propio sí, ajeno no.
  assert.equal((await a.c.from('workout_logs').insert({ client_id: a.id, title: 'Boxeo', entries: [] })).error, null);
  await expectError(a.c.from('workout_logs').insert({ client_id: b.id, title: 'Falso', entries: [] }));
  assert.equal((await b.c.from('workout_logs').select('*')).data!.length, 0);
  assert.equal((await a.c.from('measurements').insert({ client_id: a.id, weight_kg: 80 })).error, null);
  assert.equal((await b.c.from('measurements').select('*')).data!.length, 0);
  assert.equal((await admin.from('workout_logs').select('*').eq('client_id', a.id)).data!.length, 1);

  // Mensajes: solo al entrenador; no lee los de otros.
  assert.equal((await a.c.from('messages').insert({ from_id: a.id, to_id: adminId, body: 'Hola coach' })).error, null);
  await expectError(a.c.from('messages').insert({ from_id: a.id, to_id: b.id, body: 'Hola Sofía' }));
  await expectError(a.c.from('messages').insert({ from_id: b.id, to_id: adminId, body: 'Suplantación' }));
  assert.equal((await admin.from('messages').insert({ from_id: adminId, to_id: b.id, body: 'Privado para Sofía' })).error, null);
  await expectError(admin.from('messages').insert({ from_id: adminId, to_id: null, body: 'Comunicado' })); // sin mensajes a todos
  const aMsgs = (await a.c.from('messages').select('body')).data!.map((m) => m.body).sort();
  assert.deepEqual(aMsgs, ['Hola coach']);

  // Suspensión: el cliente pierde el acceso a los datos del gimnasio inmediatamente.
  assert.equal((await admin.from('profiles').update({ status: 'suspended' }).eq('id', b.id)).error, null);
  assert.equal((await b.c.from('exercises').select('id')).data!.length, 0);
  assert.equal((await b.c.from('messages').select('id')).data!.length, 0);
  await expectError(b.c.from('workout_logs').insert({ client_id: b.id, title: 'x' }));
  await admin.from('profiles').update({ status: 'active' }).eq('id', b.id);
});

test('pago con tarjeta: todos leen el enlace, solo el administrador lo cambia', async () => {
  const read = async (c: SupabaseClient) => (await c.from('payment_info').select('card_payment_url').single()).data;
  const good = 'https://pagos.ejemplo.com/l/farrach-inscripcion';
  assert.deepEqual(await read(anon), { card_payment_url: '' });

  assert.equal((await admin.from('payment_info').update({ card_payment_url: good }).eq('id', true)).error, null);
  assert.deepEqual(await read(anon), { card_payment_url: good });

  // Un visitante o un cliente no pueden cambiarlo (sería desviar los pagos a otra página).
  const evil = 'https://estafa.ejemplo.com/pagar';
  await anon.from('payment_info').update({ card_payment_url: evil }).eq('id', true);
  const c = await newClient(admin, 'tarjeta');
  await c.c.from('payment_info').update({ card_payment_url: evil }).eq('id', true);
  await expectError(c.c.from('payment_info').insert({ id: false, card_payment_url: evil }));
  assert.equal((await read(anon))!.card_payment_url, good);

  // Formato: solo https, sin espacios.
  await expectError(admin.from('payment_info').update({ card_payment_url: 'http://pagos.ejemplo.com/l' }).eq('id', true));
  await expectError(admin.from('payment_info').update({ card_payment_url: 'javascript:alert(1)' }).eq('id', true));
});

test('música: los clientes la leen y solo el administrador la cambia', async () => {
  const c = await newClient(admin, 'musica');
  const read = async (x: SupabaseClient) => (await x.from('music_settings').select('enabled, prep_source').single()).data;
  assert.deepEqual(await read(c.c), { enabled: true, prep_source: '' });

  const source = 'storage:music/preparacion-1.mp3';
  assert.equal((await admin.from('music_settings').update({ prep_source: source, prep_title: 'Mi pista', enabled: false }).eq('id', true)).error, null);
  assert.deepEqual(await read(c.c), { enabled: false, prep_source: source });

  // Un cliente no puede cambiarla; un visitante sin sesión no la lee.
  await c.c.from('music_settings').update({ enabled: true, prep_source: 'https://otro.ejemplo.com/a.mp3' }).eq('id', true);
  assert.deepEqual(await read(admin), { enabled: false, prep_source: source });
  assert.equal(await read(anon), null);
  // Solo enlaces https o archivos de la carpeta de música.
  await expectError(admin.from('music_settings').update({ train_source: 'http://audio.ejemplo.com/a.mp3' }).eq('id', true));
  await expectError(admin.from('music_settings').update({ train_source: 'storage:otra/a.mp3' }).eq('id', true));
  await expectError(admin.from('music_settings').update({ train_source: 'javascript:alert(1)' }).eq('id', true));
  await admin.from('music_settings').update({ prep_source: '', prep_title: '', enabled: true }).eq('id', true);
});

// Necesita el servicio de almacenamiento de Supabase (siempre activo en un proyecto real).
test('música: solo el administrador sube audio y cualquiera lo escucha', { skip: process.env.TEST_STORAGE !== '1' && 'TEST_STORAGE=1 para probar el almacenamiento' }, async () => {
  const c = await newClient(admin, 'musica-archivo');
  const wav = new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0, 87, 65, 86, 69]);
  const up = await admin.storage.from('music').upload(`prueba-${Date.now()}.wav`, wav, { contentType: 'audio/wav' });
  assert.equal(up.error, null);
  const pub = admin.storage.from('music').getPublicUrl(up.data!.path).data.publicUrl;
  assert.equal((await fetch(pub)).status, 200);
  assert.ok((await c.c.storage.from('music').upload(`intruso-${Date.now()}.wav`, wav, { contentType: 'audio/wav' })).error);
  assert.ok((await admin.storage.from('music').upload(`x-${Date.now()}.html`, new TextEncoder().encode('<b>x</b>'), { contentType: 'text/html' })).error);
});

test('videos oficiales: solo se publica lo aprobado y solo lo ven clientes activos', { skip: process.env.TEST_STORAGE !== '1' && 'TEST_STORAGE=1 para probar el almacenamiento' }, async () => {
  const { c } = await newClient(admin, 'videos');
  const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109]);
  const box = (x: typeof admin) => x.storage.from('tecnica');
  const ex = 'bx-guardia';
  assert.equal((await admin.from('exercises').upsert({ id: ex, name: 'Guardia', area: 'boxeo' })).error, null);
  const put = async () => { const p = `${ex}/${Date.now()}${Math.floor(Math.random() * 900 + 100)}.mp4`; assert.equal((await box(admin).upload(p, mp4, { contentType: 'video/mp4' })).error, null); return p; };
  const reg = (x: typeof admin, p: string, w = 1080, h = 1920) => x.rpc('register_exercise_video', { p_exercise_id: ex, p_path: p, p_width: w, p_height: h, p_duration: 30 });
  const full = Object.fromEntries(['identidad', 'original', 'calidad', 'contenido', 'precision', 'validacion', 'compatibilidad', 'asociacion'].map((k) => [k, true]));
  const approve = (x: typeof admin, id: string, list: object, by = 'Farrach') => x.rpc('approve_exercise_video', { p_id: id, p_checklist: list, p_validated_by: by, p_notes: '' });
  const live = (x: typeof admin, id: string, on = true) => x.rpc('set_exercise_video_live', { p_id: id, p_live: on });
  // Un cliente no puede subir, registrar, aprobar ni publicar.
  assert.ok((await box(c).upload(`${ex}/1234567890123.mp4`, mp4, { contentType: 'video/mp4' })).error);
  const p1 = await put();
  assert.ok((await reg(c, p1)).error);
  assert.ok((await box(admin).upload(`${ex}/1234567890124.mp4`, mp4, { contentType: 'text/html' })).error);
  assert.ok((await reg(admin, `${ex}/no-existe.mp4`)).error);
  const r1 = await reg(admin, p1); assert.equal(r1.error, null);
  const v1 = r1.data as string;
  assert.ok((await approve(c, v1, full)).error);
  assert.ok((await live(admin, v1)).error, 'sin aprobar no se publica');
  for (const k of Object.keys(full)) assert.match((await approve(admin, v1, { ...full, [k]: false })).error?.message ?? '', new RegExp(k));
  assert.ok((await approve(admin, v1, { ...full, original: 'true' })).error);
  assert.ok((await approve(admin, v1, full, ' ')).error, 'exige quién validó');
  assert.ok((await admin.from('exercise_videos').update({ status: 'publicado' }).eq('id', v1)).error, 'ni el administrador se salta la revisión');
  assert.equal((await approve(admin, v1, full)).error, null);
  // Aprobado pero no publicado: el cliente no lo ve ni puede abrir el archivo.
  assert.equal((await c.from('exercise_videos').select('id').eq('id', v1)).data?.length, 0);
  assert.ok((await box(c).createSignedUrl(p1, 60)).error);
  assert.ok((await live(c, v1)).error);
  assert.equal((await live(admin, v1)).error, null);
  assert.equal((await c.from('exercise_videos').select('code').eq('id', v1)).data?.length, 1);
  const url = (await box(c).createSignedUrl(p1, 60)).data!.signedUrl;
  assert.equal((await fetch(url)).status, 200);
  // Versión nueva: reemplaza a la anterior, que deja de verse.
  const p2 = await put(); const v2 = (await reg(admin, p2)).data as string;
  assert.equal((await approve(admin, v2, full)).error, null); assert.equal((await live(admin, v2)).error, null);
  const seen = (await c.from('exercise_videos').select('id, code').eq('exercise_id', ex)).data!;
  assert.deepEqual(seen.map((x) => x.id), [v2]);
  assert.match(seen[0].code, /^FP-BX-GUARDIA-V\d+$/);
  assert.ok((await box(c).createSignedUrl(p1, 60)).error);
  // Horizontal o de baja resolución: no se aprueba.
  const v3 = (await reg(admin, await put(), 1920, 1080)).data as string; assert.ok((await approve(admin, v3, full)).error);
  const v4 = (await reg(admin, await put(), 720, 1280)).data as string; assert.ok((await approve(admin, v4, full)).error);
  // Sin sesión: tampoco.
  assert.equal((await anon.from('exercise_videos').select('id')).data ?? null, null);
  assert.ok((await admin.rpc('delete_exercise_video', { p_id: v2 })).error, 'publicado: primero se retira');
  assert.equal((await live(admin, v2, false)).error, null);
  assert.equal((await c.from('exercise_videos').select('id').eq('exercise_id', ex)).data?.length, 0);
  assert.equal((await admin.rpc('delete_exercise_video', { p_id: v2 })).data, p2);
});

test('Instagram: lo cambia el administrador, lo lee el cliente y el servidor valida el usuario', async () => {
  const { c } = await newClient(admin, 'insta');
  const set = (x: typeof admin, v: string) => x.from('billing_settings').update({ instagram: v }).eq('id', true).select('instagram');
  assert.equal((await set(admin, 'farrach.fit')).data?.[0].instagram, 'farrach.fit');
  assert.equal((await set(c, 'otro')).data?.length ?? 0, 0);
  assert.ok((await set(admin, 'https://malo.com')).error);
  assert.equal((await c.from('billing_settings').select('instagram').single()).data?.instagram, 'farrach.fit');
  assert.equal((await set(admin, '')).error, null);
});

test('seguridad: registrarse con el correo de otra persona no da sus datos ni su pago', async () => {
  const email = mail('victima');
  const p = { fullName: 'Persona Real', email, phone: '8888-8888', goal: 'x', modality: 'personal', relevantInfo: 'dato privado', consentGiven: true };
  assert.ok((await anon.rpc('submit_enrollment', { p })).error, 'un visitante no puede crear solicitudes');
  const { c } = await newClient(admin, 'sin-permiso');
  assert.ok((await c.rpc('submit_enrollment', { p })).error, 'un cliente tampoco');
  const { data: id } = await admin.rpc('submit_enrollment', { p });
  const pay = await admin.rpc('record_payment', { p: { enrollmentId: id, payerName: 'x', concept: 'inscripcion', amountCRC: 2500, method: 'sinpe_movil', reference: 'X', paidAt: new Date().toISOString(), notes: '' } });
  const x = await signUp(email, { self_signup: '1', full_name: 'Otra Persona', consent: '1' });
  assert.equal(x.error, null);
  const seen = (await x.c.from('enrollments').select('id, full_name, relevant_info')).data!;
  assert.deepEqual(seen.map((e) => [e.full_name, e.relevant_info]), [['Otra Persona', '']]);
  assert.equal((await admin.rpc('confirm_payment', { p_id: pay.data })).error, null);
  assert.equal((await x.c.from('payments').select('id')).data?.length, 0);
  assert.equal((await admin.from('profiles').select('status').eq('email', email).single()).data?.status, 'pending', 'el pago de otra persona no activa la cuenta');
});

test('ranking: cada cliente ve solo su lugar y la regla coincide con la app', async () => {
  // La sesión empieza en 2 h (no se puede reservar una pasada); el entrenador marca la asistencia.
  const start = new Date(Date.now() + 2 * 3600e3);
  const month = new Date(start.getTime() - 6 * 3600e3).toISOString().slice(0, 7);
  const a = await newClient(admin, 'rank-a');
  const b = await newClient(admin, 'rank-b');
  const ses = await admin.from('sessions').insert({ title: 'Grupo', modality: 'grupo', area: 'boxeo', starts_at: start.toISOString(), duration_min: 60, capacity: 6 }).select('id').single();
  assert.equal(ses.error, null);
  assert.equal((await admin.from('bookings').insert([
    { session_id: ses.data!.id, client_id: a.id }, { session_id: ses.data!.id, client_id: b.id },
  ])).error, null);
  assert.equal((await admin.from('bookings').update({ status: 'asistio' }).eq('session_id', ses.data!.id)).error, null);
  const sets = (n: number) => [{ exerciseId: 'fz-sentadilla', sets: Array.from({ length: n }, () => ({ reps: 8, loadKg: 40 })) }];
  // a: 2 registros el mismo día (25 + 5 series → tope 20). b: 5 series.
  assert.equal((await a.c.from('workout_logs').insert([
    { client_id: a.id, title: 'x', entries: sets(25) }, { client_id: a.id, title: 'y', entries: sets(5) },
  ])).error, null);
  assert.equal((await b.c.from('workout_logs').insert({ client_id: b.id, title: 'x', entries: sets(5) })).error, null);

  const ra = (await a.c.rpc('my_monthly_rank', { p_month: month })).data?.[0];
  const rb = (await b.c.rpc('my_monthly_rank', { p_month: month })).data?.[0];
  assert.deepEqual([ra.points, ra.attendances, ra.workout_days, ra.sets], [15 + 10 + 20, 1, 1, 20]);
  assert.deepEqual([rb.points, rb.sets], [15 + 10 + 5, 5]);
  assert.ok(ra.place < rb.place);
  assert.equal(ra.participants, rb.participants);
  // Solo su propia fila; sin sesión no se puede consultar; el mes debe ser válido.
  assert.equal((await a.c.rpc('my_monthly_rank', { p_month: month })).data.length, 1);
  assert.ok((await anon.rpc('my_monthly_rank', { p_month: month })).error);
  assert.ok((await a.c.rpc('my_monthly_rank', { p_month: '2026-13' })).error);
});

test('inscripción gratuita: solo el administrador la da y luego genera el código', async () => {
  const email = mail('gratis');
  const { data: id } = await admin.rpc('submit_enrollment', {
    p: { fullName: 'Cliente Gratis', email, phone: '8888-8888', goal: 'Fuerza', experience: '', modality: 'grupo', relevantInfo: '', consentGiven: false },
  });
  // Ni un visitante ni un cliente pueden darla, ni marcar "free" a mano.
  assert.ok((await anon.rpc('grant_free_enrollment', { p_id: id, p_reason: 'x' })).error);
  const c = await newClient(admin, 'no-gratis');
  assert.ok((await c.c.rpc('grant_free_enrollment', { p_id: id, p_reason: 'x' })).error);
  await expectError(admin.from('enrollments').update({ free: true, status: 'pagada' }).eq('id', id));
  // El administrador sí: queda pagada sin pagos y se puede confirmar con código de activación.
  assert.equal((await admin.rpc('grant_free_enrollment', { p_id: id, p_reason: 'Beca' })).error, null);
  const e = (await admin.from('enrollments').select('status, free, free_reason').eq('id', id).single()).data;
  assert.deepEqual(e, { status: 'pagada', free: true, free_reason: 'Beca' });
  const conf = await admin.rpc('confirm_enrollment', { p_id: id });
  assert.equal(conf.error, null);
  assert.match(conf.data.activation_code, /^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
  // Una ya confirmada no se puede volver a dar.
  assert.ok((await admin.rpc('grant_free_enrollment', { p_id: id, p_reason: 'x' })).error);
});

test('grupos reducidos: nunca más de 6 plazas, incluso con reservas simultáneas', async () => {
  await expectError(admin.from('sessions').insert({ title: 'X', modality: 'grupo', area: 'boxeo', starts_at: new Date(Date.now() + 864e5).toISOString(), duration_min: 60, capacity: 7 }));
  const sid = `ses-${run}`;
  assert.equal((await admin.from('sessions').insert({ id: sid, title: 'Boxeo técnico', modality: 'grupo', area: 'boxeo', starts_at: new Date(Date.now() + 864e5).toISOString(), duration_min: 60, capacity: 6 })).error, null);

  const clients = await Promise.all(Array.from({ length: 8 }, (_, i) => newClient(admin, `g${i}`)));
  const results = await Promise.all(clients.map((c) => c.c.rpc('book_session', { p_session_id: sid })));
  const ok = results.filter((r) => !r.error).length;
  assert.equal(ok, 6, `reservas aceptadas: ${ok}`);
  assert.ok(results.filter((r) => r.error).every((r) => /plazas/.test(r.error!.message)));
  const { data: occ } = await clients[0].c.rpc('session_occupancy');
  assert.equal(occ.find((o: { session_id: string }) => o.session_id === sid).booked, 6);
  // El cliente solo ve SU reserva.
  assert.ok((await clients[0].c.from('bookings').select('*')).data!.length <= 1);

  // Doble reserva y reservas ajenas.
  const winner = clients[results.findIndex((r) => !r.error)];
  await expectError(winner.c.rpc('book_session', { p_session_id: sid }), /Ya tienes|plazas/);
  await expectError(admin.from('sessions').update({ capacity: 5 }).eq('id', sid), /reservas/);
  const { data: myBooking } = await winner.c.from('bookings').select('id').single();
  const losers = clients.filter((_, i) => results[i].error);
  const loser = losers[0];
  await expectError(loser.c.rpc('cancel_booking', { p_booking_id: myBooking!.id }), /No puedes/);
  await expectError(winner.c.from('bookings').update({ status: 'asistio' }).eq('id', myBooking!.id).select().single());

  // Al cancelar se libera la plaza.
  assert.equal((await winner.c.rpc('cancel_booking', { p_booking_id: myBooking!.id })).error, null);
  assert.equal((await loser.c.rpc('book_session', { p_session_id: sid })).error, null);
  await expectError(losers[1].c.rpc('book_session', { p_session_id: sid }), /plazas/);

  // Sesión personal: solo el cliente asignado la ve y la reserva.
  const pid = `per-${run}`;
  await admin.from('sessions').insert({ id: pid, title: '1:1', modality: 'personal', area: 'fuerza', starts_at: new Date(Date.now() + 864e5).toISOString(), duration_min: 60, capacity: 1, client_id: clients[0].id });
  assert.equal((await clients[1].c.from('sessions').select('id').eq('id', pid)).data!.length, 0);
  await expectError(clients[1].c.rpc('book_session', { p_session_id: pid }));
  assert.equal((await clients[0].c.rpc('book_session', { p_session_id: pid })).error, null);
});

test('registro propio: la cuenta queda pendiente y se activa sola al pagarse la inscripción', async () => {
  const email = mail('registro');
  await admin.from('exercises').upsert({ id: 'pi-bulgara', name: 'Sentadilla búlgara', area: 'fuerza', category: 'Piernas', level: 'intermedio', equipment: 'Mancuernas', muscles: 'Cuádriceps', instructions: ['a'], safety: ['b'] });
  // Sin nombre completo o sin consentimiento: rechazado.
  assert.ok((await client().auth.signUp({ email: mail('reg-x'), password: PW, options: { data: { self_signup: '1', full_name: 'Ana', consent: '1' } } })).error);
  assert.ok((await client().auth.signUp({ email: mail('reg-y'), password: PW, options: { data: { self_signup: '1', full_name: 'Ana Rojas' } } })).error);
  const c = client();
  const r = await c.auth.signUp({ email, password: PW, options: { data: { self_signup: '1', full_name: 'Ana   Rojas Mora', consent: '1' } } });
  assert.equal(r.error, null);
  const me = (await c.from('profiles').select('role, status, name').eq('email', email).single()).data;
  assert.deepEqual(me, { role: 'client', status: 'pending', name: 'Ana Rojas Mora' });
  // Pendiente: ve su inscripción, pero NADA más y no puede escribir.
  const enr = (await c.from('enrollments').select('id, status, fee_crc, user_id').single()).data!;
  assert.equal(enr.status, 'solicitada'); assert.equal(enr.fee_crc, 2500);
  assert.equal((await c.from('exercises').select('id')).data!.length, 0);
  assert.equal((await c.from('sessions').select('id')).data!.length, 0);
  await expectError(c.from('workout_logs').insert({ client_id: r.data.user!.id, title: 'x', entries: [] }));
  await expectError(c.rpc('monthly_podium', { p_month: '2026-12' }));
  // No puede activarse a sí mismo ni marcar su inscripción como pagada.
  await c.from('profiles').update({ status: 'active' }).eq('email', email);
  await c.from('enrollments').update({ status: 'pagada' }).eq('id', enr.id);
  assert.equal((await admin.from('profiles').select('status').eq('email', email).single()).data!.status, 'pending');
  // El entrenador ve la inscripción, registra y confirma el SINPE: la cuenta se activa sola.
  const { data: payId } = await admin.rpc('record_payment', {
    p: { enrollmentId: enr.id, payerName: 'Ana', concept: 'inscripcion', amountCRC: 2500, method: 'sinpe_movil', reference: 'SINPE 123', paidAt: new Date().toISOString(), notes: '' },
  });
  assert.equal((await admin.rpc('confirm_payment', { p_id: payId })).error, null);
  assert.equal((await admin.from('profiles').select('status').eq('email', email).single()).data!.status, 'active');
  assert.equal((await admin.from('enrollments').select('status').eq('id', enr.id).single()).data!.status, 'confirmada');
  assert.equal((await c.from('payments').select('amount_crc')).data!.length, 1);
  assert.ok((await c.from('exercises').select('id')).data!.length > 0);
  // Mismo correo otra vez: rechazado.
  assert.ok((await client().auth.signUp({ email, password: PW, options: { data: { self_signup: '1', full_name: 'Otra Persona', consent: '1' } } })).error);
});

test('aviso de pago: el cliente avisa, el entrenador lo ve y solo él confirma', async () => {
  const email = mail('aviso');
  const c = client();
  assert.equal((await c.auth.signUp({ email, password: PW, options: { data: { self_signup: '1', full_name: 'Luis Aviso Mora', consent: '1' } } })).error, null);
  assert.ok((await client().rpc('report_payment', { p_receipt: '123' })).error, 'sin sesión no se puede avisar');
  assert.equal((await c.rpc('report_payment', { p_receipt: "998877<script>" })).data, 'avisado');
  const claim = (await admin.from('payment_claims').select('receipt, status, enrollment_id').eq('user_id', (await c.auth.getUser()).data.user!.id).single()).data!;
  assert.deepEqual([claim.receipt, claim.status], ['998877script', 'pendiente']);
  // El aviso no paga nada: la cuenta sigue pendiente y el cliente no puede cambiar el aviso.
  assert.equal((await admin.from('profiles').select('status').eq('email', email).single()).data!.status, 'pending');
  await c.from('payment_claims').update({ status: 'atendido' }).eq('enrollment_id', claim.enrollment_id);
  assert.equal((await admin.from('payment_claims').select('status').eq('enrollment_id', claim.enrollment_id).single()).data!.status, 'pendiente');
  for (let i = 0; i < 4; i++) await c.rpc('report_payment', { p_receipt: '' });
  assert.ok((await c.rpc('report_payment', { p_receipt: '' })).error, 'máximo 5 avisos por hora');
  // El entrenador confirma: cuenta activa y aviso atendido.
  const { data: payId } = await admin.rpc('record_payment', {
    p: { enrollmentId: claim.enrollment_id, payerName: 'Luis', concept: 'inscripcion', amountCRC: 2500, method: 'sinpe_movil', reference: '998877', paidAt: new Date().toISOString(), notes: '' },
  });
  assert.equal((await admin.rpc('confirm_payment', { p_id: payId })).error, null);
  assert.equal((await admin.from('profiles').select('status').eq('email', email).single()).data!.status, 'active');
  const st = (await admin.from('payment_claims').select('status').eq('enrollment_id', claim.enrollment_id)).data!.map((r: { status: string }) => r.status);
  assert.ok(st.length >= 1 && st.every((x: string) => x === 'atendido'));
  assert.equal((await c.rpc('report_payment', { p_receipt: '' })).data, 'ya_confirmado');
});

test('podio del mes: lo ven los clientes activos con nombre e inicial', async () => {
  const start = new Date(Date.now() + 2 * 3600e3);
  const month = new Date(start.getTime() - 6 * 3600e3).toISOString().slice(0, 7);
  const a = await newClient(admin, 'podio-a');
  const sets = (n: number) => [{ exerciseId: 'pi-bulgara', sets: Array.from({ length: n }, () => ({ reps: 10, loadKg: 10 })) }];
  assert.equal((await a.c.from('workout_logs').insert({ client_id: a.id, title: 'x', entries: sets(20) })).error, null);
  const podium = (await a.c.rpc('monthly_podium', { p_month: month })).data!;
  assert.ok(podium.length >= 1 && podium.length <= 6);
  assert.equal(podium[0].place, 1);
  assert.ok(podium.some((r: { name: string }) => r.name === 'Cliente P.'), JSON.stringify(podium));
  assert.ok(podium.every((r: { name: string }) => !/@/.test(r.name)));
  await expectError(client().rpc('monthly_podium', { p_month: month }));
});

test('mensualidad: vence, cierra el acceso, se renueva y solo el entrenador confirma', async () => {
  const c = await newClient(admin, 'mes');
  const until = async () => new Date((await admin.from('profiles').select('paid_until').eq('id', c.id).single()).data!.paid_until);
  const days = (d: Date) => Math.round((d.getTime() - Date.now()) / 86400e3);
  const first = await until();
  assert.ok(days(first) >= 28 && days(first) <= 32, `primer mes: ${days(first)}`);
  assert.equal((await c.c.from('exercises').select('id').limit(1)).data!.length, 1);
  // El cliente no puede extenderse, fijar el precio, ni confirmarse el mes.
  await c.c.from('profiles').update({ paid_until: '2099-01-01T00:00:00Z' }).eq('id', c.id);
  assert.equal((await until()).getTime(), first.getTime());
  await expectError(c.c.rpc('confirm_month', { p_client_id: c.id, p_amount: 1, p_method: 'sinpe_movil', p_reference: '' }), /administrador/);
  await c.c.from('billing_settings').update({ monthly_fee_crc: 1 }).eq('id', true);
  assert.equal((await admin.from('billing_settings').select('*').single()).data!.monthly_fee_crc, 2500);
  assert.equal((await admin.from('billing_settings').update({ monthly_fee_crc: 15000 }).eq('id', true).select()).data!.length, 1);
  // Pagar antes de vencer suma al final.
  assert.equal((await admin.rpc('confirm_month', { p_client_id: c.id, p_amount: 15000, p_method: 'sinpe_movil', p_reference: 'MES' })).error, null);
  assert.ok(days(await until()) >= 58, 'no pierde días');
  await expectError(admin.rpc('confirm_month', { p_client_id: c.id, p_amount: 15000, p_method: 'sinpe_movil', p_reference: 'MES' }), /2 minutos/);
  // Anular el pago quita ese mes.
  const pay = (await admin.from('payments').select('*').eq('client_id', c.id).eq('concept', 'mensualidad').single()).data!;
  assert.equal((await admin.rpc('void_payment', { p_id: pay.id })).error, null);
  assert.ok(days(await until()) <= 32);
  // Vencida: el servidor cierra el acceso, pero puede ver su cuenta y avisar que pagó.
  assert.equal((await admin.from('profiles').update({ paid_until: new Date(Date.now() - 3600e3).toISOString() }).eq('id', c.id).select()).error, null);
  assert.equal((await c.c.from('exercises').select('id').limit(1)).data!.length, 0, 'sin ejercicios');
  assert.ok((await c.c.from('workout_logs').insert({ client_id: c.id, title: 'x', entries: [] })).error, 'no registra');
  await expectError(c.c.rpc('monthly_podium', { p_month: '2026-12' }), /restringido/);
  const seen = (await c.c.from('profiles').select('id, role')).data!;
  assert.ok(seen.every((r) => r.id === c.id || r.role === 'admin'), 'solo su perfil y el del entrenador');
  assert.equal((await c.c.rpc('report_payment', { p_receipt: '123', p_kind: 'mensualidad' })).data, 'avisado');
  assert.equal((await c.c.from('exercises').select('id').limit(1)).data!.length, 0, 'avisar no abre nada');
  // Pago tardío: cuenta desde hoy y cierra el aviso.
  assert.equal((await admin.rpc('confirm_month', { p_client_id: c.id, p_amount: null, p_method: 'otro', p_reference: '' })).error, null);
  assert.ok(days(await until()) >= 28);
  assert.equal((await c.c.from('exercises').select('id').limit(1)).data!.length, 1, 'vuelve a entrar');
  assert.equal((await admin.from('payment_claims').select('status').eq('user_id', c.id).eq('kind', 'mensualidad')).data![0].status, 'atendido');
});

test('recordatorio: un solo mensaje cuando faltan 2 días o menos', async () => {
  const c = await newClient(admin, 'recuerda');
  const mine = async () => (await c.c.from('messages').select('body').eq('to_id', c.id)).data!.filter((m) => /mensualidad/.test(m.body));
  const due = (n: number) => admin.from('profiles').update({ paid_until: new Date(Date.now() + n * 86400e3).toISOString() }).eq('id', c.id);
  await due(3); await c.c.rpc('check_due_reminders');
  assert.equal((await mine()).length, 0, 'a 3 días todavía no');
  await due(2); await c.c.rpc('check_due_reminders'); await c.c.rpc('check_due_reminders');
  const got = await mine();
  assert.equal(got.length, 1);
  assert.match(got[0].body, /en 2 días.*₡15\.000.*7192 2679/);
  await expectError(anon.rpc('check_due_reminders'));
});

test('foto del SINPE: privada, solo la ven su dueño y el entrenador', async () => {
  const a = await newClient(admin, 'foto-a'); const b = await newClient(admin, 'foto-b');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const box = (c: SupabaseClient) => c.storage.from('comprobantes'); const o = { contentType: 'image/png' };
  const path = `${a.id}/sinpe-1.png`;
  assert.equal((await box(a.c).upload(path, png, o)).error, null);
  assert.ok((await box(a.c).upload(`${b.id}/x.png`, png, o)).error, 'carpeta ajena');
  assert.ok((await box(a.c).upload(`${a.id}/x.html`, Buffer.from('<b>'), { contentType: 'text/html' })).error, 'solo imágenes');
  assert.ok((await box(anon).upload(`${a.id}/y.png`, png, o)).error, 'visitante');
  assert.ok((await box(b.c).download(path)).error && (await box(anon).download(path)).error, 'otros no la ven');
  assert.equal((await fetch(`${URL}/storage/v1/object/public/comprobantes/${path}`)).ok, false, 'no es pública');
  await expectError(b.c.rpc('report_payment', { p_receipt: '', p_photo: path, p_kind: 'mensualidad' }), /foto/);
  assert.equal((await a.c.rpc('report_payment', { p_receipt: '', p_photo: path, p_kind: 'mensualidad' })).data, 'avisado');
  const claim = (await admin.from('payment_claims').select('*').eq('user_id', a.id).single()).data!;
  assert.equal(claim.photo, path);
  const signed = (await box(admin).createSignedUrl(path, 60)).data!.signedUrl;
  assert.equal((await fetch(signed)).status, 200, 'el entrenador la ve');
  assert.equal((await admin.from('payment_claims').update({ status: 'rechazado' }).eq('id', claim.id).select()).data!.length, 1);
  assert.equal((await a.c.from('payment_claims').select('status')).data![0].status, 'rechazado');
  assert.equal((await b.c.from('payment_claims').select('id').eq('user_id', a.id)).data!.length, 0);
});

test('cuenta en pareja: dos usuarios, condición física, 2 plazas en grupo y podio con los dos', async () => {
  const k = String(run).slice(-6), u1 = `ana${k}1`, u2 = `luis${k}2`;
  const meta = { self_signup: '1', full_name: `${u1} Cliente`, consent: '1', username: u1, partner_username: u2, condition: 'Principiante', partner_condition: 'Avanzado', partner_injuries: 'rodilla' };
  assert.equal((await anon.rpc('signup_extras')).data, true);
  const d = await signUp(mail('duo'), meta);
  assert.equal(d.error, null);
  const id = d.data.user!.id;
  const p = (await admin.from('profiles').select('*').eq('id', id).single()).data!;
  assert.deepEqual([p.name, p.username, p.partner_username, p.status, p.experience, p.relevant_info],
    [`${u1} y ${u2}`, u1, u2, 'pending', `${u1}: Principiante · ${u2}: Avanzado`, `${u2}: rodilla`]);
  for (const u of [u1, u2]) {
    assert.equal((await anon.rpc('username_status', { p_username: u })).data, 'taken');
    assert.equal((await anon.rpc('username_email', { p_username: u, p_password: PW })).data, mail('duo'));
  }
  assert.ok((await signUp(mail('duo2'), { ...meta, username: `otro${k}`, partner_username: u1 })).error, 'usuario repetido');
  assert.ok((await signUp(mail('duo3'), { ...meta, username: `otro${k}`, partner_username: `otro${k}` })).error, 'los dos iguales');
  assert.equal((await anon.from('profiles').select('partner_username')).data?.length ?? 0, 0);
  await d.c.from('profiles').update({ partner_username: `hack${k}` }).eq('id', id);
  assert.equal((await admin.from('profiles').select('partner_username').eq('id', id).single()).data!.partner_username, u2);
  // Plazas: grupo de 3 con la pareja (2) y una persona (1) queda completo.
  const enr = (await admin.from('enrollments').select('id').eq('user_id', id).single()).data!;
  assert.equal((await admin.rpc('grant_free_enrollment', { p_id: enr.id, p_reason: 'prueba' })).error, null);
  const a = await newClient(admin, 'duoa'), b = await newClient(admin, 'duob');
  const sid = `ses-duo-${k}`, starts = new Date(Date.now() + 2 * 86400e3).toISOString();
  assert.equal((await admin.from('sessions').insert({ id: sid, title: 'Grupo', modality: 'grupo', area: 'boxeo', starts_at: starts, duration_min: 60, capacity: 3 })).error, null);
  assert.equal((await a.c.rpc('book_session', { p_session_id: sid })).error, null);
  const bk = await d.c.rpc('book_session', { p_session_id: sid });
  assert.equal(bk.error, null);
  assert.equal((await d.c.rpc('session_occupancy')).data!.find((x: { session_id: string }) => x.session_id === sid).booked, 3);
  await expectError(b.c.rpc('book_session', { p_session_id: sid }), /plazas/);
  await expectError(admin.from('sessions').update({ capacity: 2 }).eq('id', sid).select());
  assert.equal((await d.c.rpc('cancel_booking', { p_booking_id: bk.data })).error, null);
  assert.equal((await b.c.rpc('book_session', { p_session_id: sid })).error, null);
  await expectError(d.c.rpc('book_session', { p_session_id: sid }), /2 plazas/);
  // Podio
  for (let i = 0; i < 3; i++) assert.equal((await d.c.from('workout_logs').insert({ client_id: id, title: 'x', date: new Date().toISOString(), completed: true, entries: [{ exerciseId: 'bx-jab', sets: Array.from({ length: 30 }, () => ({ reps: 5, loadKg: 0 })) }] })).error, null);
  const month = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 7);
  assert.ok((await d.c.rpc('monthly_podium', { p_month: month })).data!.some((r: { name: string }) => r.name === `${u1} y ${u2}`));
});

test('nombre de usuario: único, sirve para entrar y no revela nada', async () => {
  const self = (n: string, username: string) => signUp(mail(n), { self_signup: '1', full_name: `Persona ${n}`, consent: '1', username });
  const u = `ana.${run}`.slice(0, 20);
  assert.equal((await anon.rpc('username_status', { p_username: u })).data, 'ok');
  for (const bad of ['ab', 'con espacio', '12345', 'ñandu', 'x'.repeat(21)]) assert.equal((await anon.rpc('username_status', { p_username: bad })).data, 'invalid', bad);
  assert.equal((await anon.rpc('username_status', { p_username: 'farrach' })).data, 'taken', 'nadie se hace pasar por el negocio');
  const a = await self('usr1', u.toUpperCase());
  assert.equal(a.error, null);
  assert.equal((await a.c.from('profiles').select('username').eq('id', a.data.user!.id).single()).data!.username, u);
  assert.ok((await self('usr2', u)).error, 'usuario repetido');
  // Entrar con el usuario: solo con la contraseña correcta se conoce el correo.
  assert.equal((await anon.rpc('username_email', { p_username: u, p_password: PW })).data, mail('usr1'));
  assert.equal((await anon.rpc('username_email', { p_username: u, p_password: 'otra' })).data, null);
  assert.equal((await anon.rpc('username_email', { p_username: 'no.existe', p_password: 'otra' })).data, null);
  for (let i = 0; i < 10; i++) await anon.rpc('username_email', { p_username: u, p_password: 'otra' });
  assert.equal((await anon.rpc('username_email', { p_username: u, p_password: PW })).data, 'limit', 'frena a quien prueba contraseñas');
  // Cliente anterior sin usuario: lo elige al entrar. No puede ponerse el de otro ni escribir la columna directamente.
  const old = await newClient(admin, 'antiguo');
  await expectError(old.c.rpc('complete_account', { p_username: u, p_full_name: 'Cliente Antiguo', p_consent: true }), /ocupado/);
  await expectError(old.c.rpc('complete_account', { p_username: 'antiguo.1', p_full_name: 'Cliente Antiguo', p_consent: false }), /privacidad/);
  assert.equal((await old.c.rpc('complete_account', { p_username: 'Antiguo.1', p_full_name: 'Cliente Antiguo', p_consent: true })).error, null);
  await old.c.from('profiles').update({ username: 'hackeado', role: 'admin' }).eq('id', old.id);
  const row = (await old.c.from('profiles').select('username, role').eq('id', old.id).single()).data!;
  assert.deepEqual(row, { username: 'antiguo.1', role: 'client' });
  await expectError(anon.rpc('complete_account', { p_username: 'x.y.z', p_full_name: 'A B', p_consent: true }));
});

test('fisioterapia: cuenta propia y conversación privada, ni el entrenador la lee', async () => {
  const c = await newClient(admin, 'lesion'); const other = await newClient(admin, 'curioso');
  await expectError(c.c.rpc('physio_send', { p_body: 'Me duele', p_consent: true }), /Todavía no hay/);
  await expectError(c.c.rpc('create_physio_invite', { p_email: mail('fisio') }), /administrador/);
  const { data: code } = await admin.rpc('create_physio_invite', { p_email: mail('fisio') });
  assert.equal((await anon.rpc('check_physio_code', { p_email: mail('fisio'), p_code: 'AAAAA-AAAAA' })).data, false);
  assert.ok((await signUp(mail('otro-fisio'), { physio_code: code, full_name: 'Falso Fisio' })).error, 'el código es de un solo correo');
  const f = await signUp(mail('fisio'), { physio_code: code, full_name: 'Laura Fisio' });
  assert.equal(f.error, null);
  assert.ok((await admin.rpc('create_physio_invite', { p_email: mail('f2') })).error, 'uno a la vez');
  // Consentimiento obligatorio y privacidad.
  await expectError(c.c.rpc('physio_send', { p_body: 'Me duele el hombro' }), /Acepta/);
  assert.equal((await c.c.rpc('physio_send', { p_body: 'Me duele el hombro', p_consent: true })).error, null);
  assert.equal((await c.c.rpc('physio_name')).data, 'Laura Fisio');
  const count = async (x: SupabaseClient) => (await x.from('physio_messages').select('id')).data?.length ?? 0;
  assert.equal(await count(f.c), 1); assert.equal(await count(c.c), 1);
  assert.equal(await count(other.c), 0); assert.equal(await count(admin), 0, 'el entrenador no lee datos de salud'); assert.equal(await count(anon), 0);
  await expectError(other.c.from('physio_messages').insert({ client_id: c.id, sender: 'physio', body: 'falso' }));
  const th = (await f.c.rpc('physio_threads')).data!;
  assert.equal(th.length, 1); assert.deepEqual([th[0].name, th[0].unread], ['Cliente lesion', 1]);
  assert.equal((await other.c.rpc('physio_threads')).data!.length, 0);
  await expectError(f.c.rpc('physio_send', { p_body: 'Hola', p_client_id: other.id }), /no encontrada/);
  assert.equal((await f.c.rpc('physio_send', { p_body: 'Aplica hielo', p_client_id: c.id })).error, null);
  await f.c.rpc('physio_mark_read', { p_client_id: c.id });
  assert.equal((await f.c.rpc('physio_threads')).data![0].unread, 0);
  // El fisioterapeuta no ve correos, pagos, inscripciones ni entrena.
  for (const t of ['payments', 'enrollments', 'payment_claims', 'workout_logs', 'measurements', 'messages']) assert.equal((await f.c.from(t).select('*')).data?.length ?? 0, 0, t);
  assert.ok(!(await f.c.from('profiles').select('role')).data!.some((p) => p.role === 'client'));
  await expectError(f.c.rpc('confirm_month', { p_client_id: c.id, p_amount: null, p_method: 'otro', p_reference: '' }));
  // El cliente borra su conversación; el entrenador quita al fisioterapeuta.
  assert.equal((await c.c.rpc('physio_delete_chat')).error, null);
  assert.equal(await count(f.c), 0);
  assert.equal((await admin.rpc('remove_physio')).error, null);
  assert.ok((await client().auth.signInWithPassword({ email: mail('fisio'), password: PW })).error);
});

test('restablecer contraseña con código del entrenador', async () => {
  const c = await newClient(admin, 'reset');
  const { data: code } = await admin.rpc('create_reset_code', { p_client_id: c.id });
  assert.notEqual((await anon.rpc('redeem_reset_code', { p_email: c.email, p_code: code, p_password: 'corta' })).data, 'ok');
  assert.match((await anon.rpc('redeem_reset_code', { p_email: c.email, p_code: 'AAAAA-AAAAA', p_password: 'NuevaClave2027' })).data, /no válido/);
  assert.equal((await anon.rpc('redeem_reset_code', { p_email: c.email, p_code: code, p_password: 'NuevaClave2027' })).data, 'ok');
  assert.ok((await client().auth.signInWithPassword({ email: c.email, password: PW })).error, 'la contraseña anterior ya no sirve');
  const s = await client().auth.signInWithPassword({ email: c.email, password: 'NuevaClave2027' });
  assert.equal(s.error, null);
  assert.match((await anon.rpc('redeem_reset_code', { p_email: c.email, p_code: code, p_password: 'OtraClave2028' })).data, /no válido/, 'un solo uso');
});

test('eliminar cuenta: borra los datos y conserva los pagos anonimizados', async () => {
  const c = await newClient(admin, 'borrar');
  await c.c.from('workout_logs').insert({ client_id: c.id, title: 'x', entries: [] });
  await expectError(c.c.rpc('delete_my_account', { p_password: 'incorrecta' }), /contraseña/);
  assert.equal((await c.c.rpc('delete_my_account', { p_password: PW })).error, null);
  assert.equal((await admin.from('profiles').select('id').eq('id', c.id)).data!.length, 0);
  assert.equal((await admin.from('workout_logs').select('id').eq('client_id', c.id)).data!.length, 0);
  const { data: e } = await admin.from('enrollments').select('*').eq('id', c.enrollmentId).single();
  assert.equal(e!.full_name, 'Cliente eliminado');
  assert.equal(e!.email, '');
  const { data: pays } = await admin.from('payments').select('*').eq('enrollment_id', c.enrollmentId);
  assert.equal(pays![0].payer_name, 'Cliente eliminado');
  assert.equal(pays![0].amount_crc, 2500);
  assert.ok((await client().auth.signInWithPassword({ email: c.email, password: PW })).error);

  // El administrador elimina a un cliente.
  const d = await newClient(admin, 'borrar2');
  await expectError(d.c.rpc('admin_delete_client', { p_client_id: d.id }), /administrador/);
  assert.equal((await admin.rpc('admin_delete_client', { p_client_id: d.id })).error, null);
  assert.ok((await client().auth.signInWithPassword({ email: d.email, password: PW })).error);
});

test('el administrador elimina su cuenta: se borran todos los datos y todas las cuentas', async () => {
  await expectError(admin.rpc('delete_my_account', { p_password: 'incorrecta' }), /contraseña/);
  assert.equal((await admin.rpc('delete_my_account', { p_password: PW })).error, null);
  assert.equal((await anon.rpc('has_admin')).data, false);
  assert.ok((await client().auth.signInWithPassword({ email: mail('admin'), password: PW })).error);
  assert.ok((await client().auth.signInWithPassword({ email: mail('ana'), password: PW })).error);
  // Sin un código de instalación nuevo nadie puede apropiarse del sistema.
  assert.ok((await signUp(mail('intruso'), { setup_code: SETUP, name: 'Intruso' })).error);
});
