/**
 * Prueba de la función tilopay con un Tilopay FALSO (mismas respuestas que la documentación) y la base local.
 * Uso: SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx deno run -A tests/tilopay/e2e.ts
 */
import postgres from 'npm:postgres@3.4.5';

const DB = Deno.env.get('SUPABASE_DB_URL')!;
const sql = postgres(DB, { max: 1, prepare: false });
let result: { code: string; amount: string; currency: string } = { code: '1', amount: '2500.00', currency: 'CRC' };
const seen: Record<string, unknown>[] = [];
let consultFails = false;
let txId = 734312;
const txOf = new Map<string, number>();

// ---------- Tilopay falso ----------
const fake = Deno.serve({ port: 8799, onListen() {} }, async (req) => {
  const path = new URL(req.url).pathname;
  const body = await req.json().catch(() => ({}));
  if (path.endsWith('/login')) {
    if (body.apiuser !== 'usuario' || body.password !== 'clave') return new Response('{"error":"Unauthorized"}', { status: 401 });
    return Response.json({ access_token: 'tok', token_type: 'bearer', expires_in: 86400 });
  }
  if (req.headers.get('authorization') !== 'bearer tok') return new Response('{}', { status: 401 });
  if (path.endsWith('/processPayment')) { seen.push(body); return Response.json({ type: '100', html: 'Use url redirect', url: `https://secure.tilopay.com/htmls/${body.orderNumber}.html` }); }
  if (path.endsWith('/consult')) {
    if (consultFails) return new Response('error', { status: 503 });
    return Response.json({ type: '200', message: '', response: [{ id_tilopay: txOf.get(body.orderNumber) ?? (txOf.set(body.orderNumber, txId++), txOf.get(body.orderNumber)), orderNumber: `ABC123-${body.orderNumber}`, amount: result.amount,
      currency: result.currency, code: result.code, response: result.code === '1' ? 'Transacción aprobada' : 'Denegada', auth: '123456', card: '4021', last: '5221', environment: 'Test' }] });
  }
  return new Response('?', { status: 404 });
});

Deno.env.set('TILOPAY_TEST', '1');
Deno.env.set('TILOPAY_BASE_URL', 'http://127.0.0.1:8799/api/v1');
Deno.env.set('FUNCTION_PUBLIC_URL', 'https://demo.supabase.co/functions/v1/tilopay');
const { handler, isSameOrder } = await import('../../supabase/functions/tilopay/index.ts');
const call = (method: string, path: string, body?: unknown) =>
  handler(new Request(`https://demo.supabase.co/functions/v1/tilopay${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'Content-Type': 'application/json' } }));

let fails = 0;
const ok = (cond: unknown, name: string) => { console.log(`${cond ? 'ok ' : 'NO '} ${name}`); if (!cond) fails++; };

async function newEnrollment(tag: string) {
  const [r] = await sql`select public.submit_enrollment(${sql.json({ fullName: `Ana Prueba ${tag}`, email: `ana-${tag}-${Date.now()}@correo.cr`, phone: '8888-7777', goal: 'Boxeo', experience: '', modality: 'grupo', relevantInfo: '', consentGiven: false })}) as id`;
  return String(r.id);
}
const enrollment = async (id: string) => (await sql`select status from enrollments where id = ${id}`)[0].status;
const pays = async (id: string) => await sql`select amount_crc, method, status, provider, provider_tx, auth_code, card_brand, card_last4 from payments where enrollment_id = ${id}`;

// 0) Sin credenciales: desactivado
ok((await (await call('GET', '/status')).json()).enabled === false, 'sin credenciales: pago con tarjeta desactivado');
ok((await call('POST', '/start', { enrollmentId: crypto.randomUUID() })).status === 503, 'sin credenciales: /start responde 503');
Deno.env.set('TILOPAY_API_USER', 'usuario'); Deno.env.set('TILOPAY_API_PASSWORD', 'clave'); Deno.env.set('TILOPAY_KEY', 'llave');
ok((await (await call('GET', '/status')).json()).enabled === true, 'con credenciales: activado');

// 1) Pago aprobado por el redirect
const e1 = await newEnrollment('a');
const s1 = await (await call('POST', '/start', { enrollmentId: e1 })).json();
ok(/^https:\/\/secure\.tilopay\.com\//.test(s1.url), 'start devuelve la página segura de Tilopay');
const sent = seen.at(-1)!;
ok(sent.amount === '2500.00' && sent.currency === 'CRC' && sent.billToFirstName === 'Ana' && sent.redirect === 'https://demo.supabase.co/functions/v1/tilopay/return', 'processPayment con ₡2.500, nombre y redirect correctos');
// Un atacante "inventa" un redirect con code=1: no cambia nada si Tilopay dice rechazada
result = { code: '0', amount: '2500.00', currency: 'CRC' };
let html = await (await call('GET', `/return?code=1&order=${s1.orderNumber}&returnData=${btoa(s1.orderNumber)}`)).text();
ok(html.includes('NO APROBADO') && (await pays(e1)).length === 0 && (await enrollment(e1)) === 'solicitada', 'redirect falso con code=1: se verifica con Tilopay y NO se marca pagada');
// Ahora aprobado de verdad (nueva orden)
result = { code: '1', amount: '2500.00', currency: 'CRC' };
const s1b = await (await call('POST', '/start', { enrollmentId: e1 })).json();
html = await (await call('GET', `/return?code=1&order=${s1b.orderNumber}&returnData=${btoa(s1b.orderNumber)}`)).text();
const p1 = await pays(e1);
ok(html.includes('PAGO APROBADO'), 'redirect aprobado muestra la página de éxito');
ok(p1.length === 1 && p1[0].status === 'confirmado' && p1[0].method === 'tarjeta' && p1[0].provider === 'tilopay' && /^\d+$/.test(p1[0].provider_tx)
  && p1[0].auth_code === '123456' && p1[0].card_brand === 'Visa' && p1[0].card_last4 === '5221', 'pago confirmado con transacción, autorización, marca y últimos 4');
ok((await enrollment(e1)) === 'pagada', 'la inscripción pasa a pagada');
// El webhook llega después con el mismo pago: no duplica
await call('POST', '/webhook', { code: '1', order: `ABC123-${s1b.orderNumber}`, brand: 'Visa', returnData: btoa(s1b.orderNumber) });
ok((await pays(e1)).length === 1, 'webhook repetido no duplica el pago');
// No se puede volver a pagar una inscripción pagada
ok((await call('POST', '/start', { enrollmentId: e1 })).status === 400, 'no se abre otra orden para una inscripción ya pagada');
const orders1 = await sql`select status from card_orders where enrollment_id = ${e1} order by created_at`;
ok(orders1.map((o) => o.status).join(',') === 'rechazada,aprobada', 'el administrador ve el intento rechazado y el aprobado');

// 2) Monto distinto: no se confirma
const e2 = await newEnrollment('b');
const s2 = await (await call('POST', '/start', { enrollmentId: e2 })).json();
result = { code: '1', amount: '100.00', currency: 'CRC' };
await call('POST', '/webhook', { code: '1', returnData: btoa(s2.orderNumber) });
ok((await pays(e2)).length === 0 && (await enrollment(e2)) === 'solicitada', 'monto distinto: NO se confirma');
result = { code: '1', amount: '2500.00', currency: 'USD' };
const s2b = await (await call('POST', '/start', { enrollmentId: e2 })).json();
await call('POST', '/webhook', { code: '1', returnData: btoa(s2b.orderNumber) });
ok((await pays(e2)).length === 0, 'moneda distinta: NO se confirma');

// 3) Tilopay no responde: queda pendiente, no se rechaza ni se aprueba
const e3 = await newEnrollment('c');
const s3 = await (await call('POST', '/start', { enrollmentId: e3 })).json();
consultFails = true; result = { code: '1', amount: '2500.00', currency: 'CRC' };
html = await (await call('GET', `/return?returnData=${btoa(s3.orderNumber)}`)).text();
ok(html.includes('CONFIRMANDO') && (await sql`select status from card_orders where order_number = ${s3.orderNumber}`)[0].status === 'pendiente', 'Tilopay sin respuesta: queda pendiente');
consultFails = false;
await call('POST', '/webhook', { returnData: btoa(s3.orderNumber) });
ok((await enrollment(e3)) === 'pagada', 'cuando Tilopay responde, se confirma');

// 3b) Reusar la transacción de otra inscripción: rechazado
const e6 = await newEnrollment('f');
const s6 = await (await call('POST', '/start', { enrollmentId: e6 })).json();
txOf.set(s6.orderNumber, Number(p1[0].provider_tx));
await call('POST', '/webhook', { returnData: btoa(s6.orderNumber) });
ok((await pays(e6)).length === 0 && (await enrollment(e6)) === 'solicitada', 'transacción de otra inscripción: NO se acepta');

// 4) Entradas maliciosas
ok((await call('POST', '/start', { enrollmentId: "x'; drop table payments; --" })).status === 400, 'id con inyección: rechazado');
ok((await call('POST', '/webhook', { returnData: btoa('FPT-000000-DEADBEEF') })).status === 200, 'webhook de orden inexistente: 200 sin efecto');
ok((await call('GET', '/return?order=<script>alert(1)</script>')).status === 200, 'redirect con basura: página segura sin efecto');
// Inscripción gratuita: no se cobra
const e4 = await newEnrollment('d');
await sql.begin(async (t) => { await t`set local session_replication_role = replica`; await t`update enrollments set free = true where id = ${e4}`; });
ok((await call('POST', '/start', { enrollmentId: e4 })).status === 400, 'inscripción gratuita o pagada: no se abre orden');
ok(isSameOrder('ABC000000-FPT-261223-AAAA1111', 'FPT-261223-AAAA1111') && !isSameOrder('FPT-261223-AAAA11119', 'FPT-261223-AAAA1111'), 'comparación de número de orden');
// Freno de intentos
const e5 = await newEnrollment('e');
for (let i = 0; i < 10; i++) await call('POST', '/start', { enrollmentId: e5 });
ok((await call('POST', '/start', { enrollmentId: e5 })).status === 400, 'más de 10 intentos por hora: bloqueado');

console.log(fails ? `\n${fails} FALLARON` : '\nTODO OK');
await sql.end(); await fake.shutdown();
Deno.exit(fails ? 1 : 0);
