/**
 * Prueba de la función paypal con un PayPal FALSO (respuestas de la API Orders v2) y la base local.
 * Uso: SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx deno run -A --node-modules-dir=none tests/paypal/e2e.ts
 */
import postgres from 'npm:postgres@3.4.5';
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false });
type O = { id: string; custom: string; value: string; currency: string; status: string; captureId?: string; capStatus?: string };
const orders = new Map<string, O>();
let next = 1; let captureMode: 'ok' | 'declined' | 'amount' | 'down' = 'ok';
const fake = Deno.serve({ port: 8798, onListen() {} }, async (req) => {
  const u = new URL(req.url); const p = u.pathname;
  if (p === '/v1/oauth2/token') return req.headers.get('authorization') === `Basic ${btoa('cid:sec')}` ? Response.json({ access_token: 'T', expires_in: 32400 }) : new Response('{}', { status: 401 });
  if (req.headers.get('authorization') !== 'Bearer T') return new Response('{}', { status: 401 });
  if (p === '/v2/checkout/orders' && req.method === 'POST') {
    const b = await req.json(); const id = `PP${next++}X`; const pu = b.purchase_units[0];
    orders.set(id, { id, custom: pu.custom_id, value: pu.amount.value, currency: pu.amount.currency_code, status: 'PAYER_ACTION_REQUIRED' });
    return Response.json({ id, status: 'PAYER_ACTION_REQUIRED', links: [{ rel: 'payer-action', href: `https://www.sandbox.paypal.com/checkoutnow?token=${id}` }] }, { status: 201 });
  }
  const m = p.match(/^\/v2\/checkout\/orders\/([^/]+)(\/capture)?$/); const o = m && orders.get(m[1]);
  if (!o) return new Response('{}', { status: 404 });
  const view = () => ({ id: o.id, status: o.status, payer: { email_address: 'ana@correo.cr' }, purchase_units: [{ custom_id: o.custom, payments: o.captureId ? { captures: [{ id: o.captureId, status: o.capStatus, custom_id: o.custom, amount: { value: captureMode === 'amount' ? '1.00' : o.value, currency_code: o.currency } }] } : undefined }] });
  if (m[2]) {
    if (captureMode === 'down') return new Response('{}', { status: 503 });
    if (o.status === 'COMPLETED') return Response.json({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, { status: 422 });
    if (captureMode === 'declined') { o.status = 'COMPLETED'; o.captureId = `CAP${next++}`; o.capStatus = 'DECLINED'; return Response.json(view(), { status: 201 }); }
    o.status = 'COMPLETED'; o.captureId = `CAP${next++}`; o.capStatus = 'COMPLETED'; return Response.json(view(), { status: 201 });
  }
  return Response.json(view());
});
for (const [k, v] of Object.entries({ PAYPAL_TEST: '1', PAYPAL_BASE_URL: 'http://127.0.0.1:8798', FUNCTION_PUBLIC_URL: 'https://demo.supabase.co/functions/v1/paypal' })) Deno.env.set(k, v);
const { handler } = await import('../../supabase/functions/paypal/index.ts');
const call = (method: string, path: string, body?: unknown) => handler(new Request(`https://demo.supabase.co/functions/v1/paypal${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'Content-Type': 'application/json' } }));
let fails = 0; const ok = (c: unknown, n: string) => { console.log(`${c ? 'ok ' : 'NO '} ${n}`); if (!c) fails++; };
const newEnr = async (t: string) => String((await sql`select public.submit_enrollment(${sql.json({ fullName: `Beto Prueba ${t}`, email: `beto-${t}-${Date.now()}@correo.cr`, phone: '8888-7777', goal: 'Fuerza', experience: '', modality: 'grupo', relevantInfo: '', consentGiven: false })}) as id`)[0].id);
const st = async (id: string) => (await sql`select status from enrollments where id = ${id}`)[0].status;
const pays = async (id: string) => await sql`select amount_crc, method, status, provider, provider_tx, notes from payments where enrollment_id = ${id}`;
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;

ok((await (await call('GET', '/status')).json()).enabled === false, 'sin credenciales: PayPal desactivado');
Deno.env.set('PAYPAL_CLIENT_ID', 'cid'); Deno.env.set('PAYPAL_CLIENT_SECRET', 'sec');
const stt = await (await call('GET', '/status')).json();
ok(stt.enabled === true && stt.amount === '5.00' && stt.currency === 'USD', 'con credenciales: activado, 5.00 USD');

const e1 = await newEnr('a');
const s1 = await (await call('POST', '/start', { enrollmentId: e1 })).json();
ok(/^https:\/\/www\.sandbox\.paypal\.com\//.test(s1.url), 'start devuelve el enlace de PayPal');
const o1 = orders.get(tokenOf(s1.url))!;
ok(o1.value === '5.00' && o1.currency === 'USD' && o1.custom === s1.orderNumber, 'orden en PayPal por 5.00 USD con nuestro número de orden');
let html = await (await call('GET', `/return?token=${tokenOf(s1.url)}&PayerID=ABC`)).text();
const p1 = await pays(e1);
ok(html.includes('PAGO APROBADO'), 'al volver de PayPal se cobra y se aprueba');
ok(p1.length === 1 && p1[0].method === 'paypal' && p1[0].provider === 'paypal' && p1[0].status === 'confirmado' && p1[0].amount_crc === 2500 && /CAP\d+/.test(p1[0].provider_tx) && /5\.00 USD/.test(p1[0].notes), 'pago confirmado por PayPal con el cobro y 5.00 USD en la nota');
ok((await st(e1)) === 'pagada', 'la inscripción queda pagada');
html = await (await call('GET', `/return?token=${tokenOf(s1.url)}`)).text();
ok(html.includes('PAGO APROBADO') && (await pays(e1)).length === 1, 'volver a abrir el enlace no cobra ni registra dos veces');

const e2 = await newEnr('b'); captureMode = 'declined';
const s2 = await (await call('POST', '/start', { enrollmentId: e2 })).json();
html = await (await call('GET', `/return?token=${tokenOf(s2.url)}`)).text();
ok(html.includes('NO APROBADO') && (await pays(e2)).length === 0, 'cobro rechazado por PayPal: no se registra');

const e3 = await newEnr('c'); captureMode = 'amount';
const s3 = await (await call('POST', '/start', { enrollmentId: e3 })).json();
await call('GET', `/return?token=${tokenOf(s3.url)}`);
ok((await pays(e3)).length === 0 && (await st(e3)) === 'solicitada', 'monto cobrado distinto: no se confirma');

const e4 = await newEnr('d'); captureMode = 'down';
const s4 = await (await call('POST', '/start', { enrollmentId: e4 })).json();
html = await (await call('GET', `/return?token=${tokenOf(s4.url)}`)).text();
ok(html.includes('CONFIRMANDO') && (await pays(e4)).length === 0, 'PayPal caído: queda pendiente');
captureMode = 'ok'; await call('GET', `/return?token=${tokenOf(s4.url)}`);
ok((await st(e4)) === 'pagada', 'al reintentar, se cobra y se aprueba');

ok((await (await call('GET', '/return?token=PPNOEXISTE')).text()).includes('NO ENCONTRADO'), 'token desconocido: sin efecto');
ok((await call('POST', '/start', { enrollmentId: 'x; drop' })).status === 400, 'id inválido: rechazado');
ok((await call('POST', '/start', { enrollmentId: e1 })).status === 400, 'inscripción ya pagada: no abre otra orden');
ok((await (await call('GET', '/cancel?token=x')).text()).includes('CANCELADO'), 'cancelar en PayPal: sin cobro');
console.log(fails ? `\n${fails} FALLARON` : '\nTODO OK');
await sql.end(); await fake.shutdown(); Deno.exit(fails ? 1 : 0);
