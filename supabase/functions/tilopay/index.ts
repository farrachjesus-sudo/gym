/**
 * FARRACH PERFORMANCE · función del servidor para el pago con tarjeta por Tilopay.
 *
 * Rutas (todas bajo https://<proyecto>.supabase.co/functions/v1/tilopay):
 *   GET  /status          → { enabled } si Tilopay está configurado.
 *   POST /start           → { enrollmentId } → abre una orden y devuelve la URL de la página de pago de Tilopay.
 *   GET  /return          → Tilopay redirige aquí al cliente al terminar. Se verifica con Tilopay y se muestra el resultado.
 *   POST /webhook         → Tilopay avisa aquí el resultado. Se verifica con Tilopay y se responde 200.
 *
 * SEGURIDAD
 * - La app nunca ve ni guarda datos de tarjetas: el cliente paga en la página de Tilopay.
 * - Nunca se confía en lo que llega en el redirect o el webhook: el resultado se CONFIRMA consultando a
 *   Tilopay (operación consult) con las credenciales del comercio, y se comparan el monto y la moneda.
 * - Las credenciales viven solo en los "secrets" de la función (TILOPAY_API_USER, TILOPAY_API_PASSWORD,
 *   TILOPAY_KEY), nunca en la app ni en el repositorio.
 * - El pago se registra con funciones de app_private que solo esta función puede ejecutar.
 *
 * Despliegue: Supabase → Edge Functions → nombre "tilopay", con "Verify JWT" DESACTIVADO
 * (Tilopay no envía token; la verificación la hace esta función consultando a Tilopay). Ver docs/PAGOS.md.
 */
import postgres from 'npm:postgres@3.4.5';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const TILOPAY = env('TILOPAY_BASE_URL') || 'https://app.tilopay.com/api/v1';
const PUBLIC_URL = (env('FUNCTION_PUBLIC_URL') || `${env('SUPABASE_URL')}/functions/v1/tilopay`).replace(/\/$/, '');
const APP_SCHEME = env('APP_RETURN_URL') || 'farrachcliente://';

let sqlClient: ReturnType<typeof postgres> | null = null;
const sql = () => (sqlClient ??= postgres(env('SUPABASE_DB_URL'), { max: 1, prepare: false }));

const configured = () => !!(env('TILOPAY_API_USER') && env('TILOPAY_API_PASSWORD') && env('TILOPAY_KEY'));

// ---------- Tilopay ----------
let token: { value: string; until: number } | null = null;
async function tilopayToken(): Promise<string> {
  if (token && Date.now() < token.until) return token.value;
  const r = await fetch(`${TILOPAY}/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ apiuser: env('TILOPAY_API_USER'), password: env('TILOPAY_API_PASSWORD') }),
  });
  if (!r.ok) throw new Error(`login ${r.status}`);
  const j = await r.json();
  if (!j.access_token) throw new Error('login sin token');
  const ttl = Math.max(60, Number(j.expires_in) || 3600) * 1000;
  token = { value: String(j.access_token), until: Date.now() + ttl - 5 * 60 * 1000 };
  return token.value;
}

async function tilopayPost(path: string, body: Record<string, unknown>) {
  const r = await fetch(`${TILOPAY}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `bearer ${await tilopayToken()}` },
    body: JSON.stringify(body),
  });
  if (r.status === 401) token = null;
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return await r.json();
}

/** Tilopay puede anteponer un código del comercio al número de orden ("ABC123-FPT-..."). */
export function isSameOrder(reported: unknown, orderNumber: string): boolean {
  const text = String(reported ?? '').trim();
  if (!orderNumber || !text) return false;
  if (text === orderNumber) return true;
  const prefix = text.slice(0, -(orderNumber.length + 1));
  return text.endsWith(`-${orderNumber}`) && /^[A-Za-z0-9]{1,20}$/.test(prefix);
}

export function brandOf(cardStart: string, hint = ''): string {
  if (hint) return hint.slice(0, 20);
  const d = String(cardStart ?? '');
  if (d.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'American Express';
  return '';
}

type Verified =
  | { state: 'approved' | 'rejected'; tx: string; auth: string; last4: string; brand: string; amount: number; currency: string; message: string }
  | { state: 'unknown' };

/** Confirma con Tilopay el estado real de la orden. Un error de red NO es un rechazo: es "desconocido". */
export async function verifyOrder(orderNumber: string, brandHint = ''): Promise<Verified> {
  let j: { type?: string; message?: string; response?: Record<string, unknown>[] };
  try { j = await tilopayPost('consult', { key: env('TILOPAY_KEY'), orderNumber, merchantId: '' }); } catch { return { state: 'unknown' }; }
  const rows = Array.isArray(j?.response) ? j.response : [];
  const t = rows.find((x) => isSameOrder(x.orderNumber, orderNumber));
  if (!t) return { state: 'unknown' };
  const code = String(t.code ?? '').trim();
  if (!code) return { state: 'unknown' };
  return {
    state: code === '1' ? 'approved' : 'rejected',
    tx: String(t.id_tilopay ?? ''), auth: String(t.auth ?? ''), last4: String(t.last ?? '').replace(/\D/g, '').slice(-4),
    brand: brandOf(String(t.card ?? ''), brandHint), amount: Number(t.amount), currency: String(t.currency ?? ''),
    message: String(t.response ?? ''),
  };
}

async function settle(orderNumber: string, brandHint = ''): Promise<string> {
  const v = await verifyOrder(orderNumber, brandHint);
  if (v.state === 'unknown') return 'pendiente';
  const [row] = await sql()`select app_private.card_order_settle(${orderNumber}, ${v.state === 'approved'}, ${v.tx}, ${v.auth},
    ${v.brand}, ${v.last4}, ${v.amount}, ${v.currency}, ${v.message}) as r`;
  return String(row.r);
}

// ---------- HTTP ----------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const page = (title: string, text: string, ok: boolean) => new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;background:#080808;color:#fff;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center}
.c{max-width:420px;padding:32px}.i{font-size:64px;color:#C9A66B}h1{letter-spacing:2px;font-size:22px}p{color:#ccc;line-height:1.5}
a{display:inline-block;margin-top:16px;background:#C9A66B;color:#080808;padding:14px 22px;border-radius:12px;font-weight:800;text-decoration:none;letter-spacing:1px}</style></head>
<body><div class="c"><div class="i">${ok ? '✓' : '!'}</div><h1>${title}</h1><p>${text}</p><a href="${APP_SCHEME}">VOLVER A LA APP</a>
<p style="font-size:12px;margin-top:28px;color:#C9A66B;letter-spacing:2px">FARRACH PERFORMANCE</p></div></body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

const safe = (s: string, n = 60) => String(s ?? '').replace(/[^\p{L}\p{N} .,'@+-]/gu, '').trim().slice(0, n);

async function start(req: Request): Promise<Response> {
  if (!configured()) return json({ error: 'El pago con tarjeta aún no está activado.' }, 503);
  let body: { enrollmentId?: string };
  try { body = await req.json(); } catch { return json({ error: 'Solicitud no válida.' }, 400); }
  const id = String(body?.enrollmentId ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Inscripción no válida.' }, 400);
  let o: { order_number: string; amount_crc: number; full_name: string; email: string; phone: string };
  try {
    [o] = await sql()`select * from app_private.card_order_open(${id})` as unknown as typeof o[];
  } catch (e) {
    const m = String((e as Error).message ?? '');
    return json({ error: /Inscripción|inscripción|intentos/.test(m) ? m : 'No se pudo iniciar el pago.' }, 400);
  }
  const [first, ...rest] = safe(o.full_name, 120).split(/\s+/);
  const phone = String(o.phone ?? '').replace(/\D/g, '').slice(-8) || '00000000';
  const bill = {
    billToFirstName: first || 'Cliente', billToLastName: rest.join(' ') || 'FARRACH', billToAddress: 'San José', billToAddress2: 'San José',
    billToCity: 'San José', billToState: 'SJ', billToZipPostCode: '10101', billToCountry: 'CR', billToTelephone: phone, billToEmail: o.email,
  };
  try {
    const r = await tilopayPost('processPayment', {
      redirect: `${PUBLIC_URL}/return`, webhook: `${PUBLIC_URL}/webhook`, key: env('TILOPAY_KEY'),
      amount: o.amount_crc.toFixed(2), currency: 'CRC', orderNumber: o.order_number, capture: '1', subscription: '0',
      platform: 'FARRACH PERFORMANCE', returnData: btoa(o.order_number), hashVersion: 'V2', token_version: 'v2',
      ...bill,
      shipToFirstName: bill.billToFirstName, shipToLastName: bill.billToLastName, shipToAddress: bill.billToAddress,
      shipToAddress2: bill.billToAddress2, shipToCity: bill.billToCity, shipToState: bill.billToState,
      shipToZipPostCode: bill.billToZipPostCode, shipToCountry: 'CR', shipToTelephone: phone,
    });
    const url = String(r?.url ?? '');
    if (String(r?.type) !== '100' || !/^https:\/\//.test(url)) throw new Error('respuesta inesperada');
    return json({ url, orderNumber: o.order_number });
  } catch {
    return json({ error: 'Tilopay no respondió. Inténtalo de nuevo en un momento.' }, 502);
  }
}

function orderFrom(p: URLSearchParams | Record<string, unknown>): string {
  const get = (k: string) => (p instanceof URLSearchParams ? p.get(k) : (p as Record<string, unknown>)[k]) ?? '';
  try { const d = atob(String(get('returnData'))); if (/^FPT-\d{6}-[0-9A-F]{8}$/.test(d)) return d; } catch { /* no es base64 */ }
  const o = String(get('order'));
  const m = o.match(/FPT-\d{6}-[0-9A-F]{8}$/);
  return m ? m[0] : '';
}

async function back(req: Request): Promise<Response> {
  const order = orderFrom(new URL(req.url).searchParams);
  if (!order) return page('PAGO NO ENCONTRADO', 'No pudimos identificar tu pago. Si se te cobró, escríbele a tu entrenador.', false);
  const r = await settle(order).catch(() => 'pendiente');
  if (r === 'aprobada') return page('PAGO APROBADO', 'Tu inscripción quedó pagada. Tu entrenador confirmará tu cuenta y te dará tu código de activación.', true);
  if (r === 'rechazada') return page('PAGO NO APROBADO', 'Tu banco no aprobó el pago. No se te cobró. Puedes intentarlo de nuevo desde la app con otra tarjeta.', false);
  if (r === 'monto') return page('PAGO EN REVISIÓN', 'Recibimos tu pago, pero tu entrenador debe revisarlo antes de confirmarlo.', false);
  return page('CONFIRMANDO TU PAGO', 'Estamos confirmando tu pago con el banco. Si se aprobó, tu entrenador lo verá en unos minutos.', false);
}

async function hook(req: Request): Promise<Response> {
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* cuerpo vacío o no JSON */ }
  const order = orderFrom(b);
  // Se responde 200 siempre (Tilopay no reintenta compras); el resultado se confirma consultando a Tilopay.
  if (order) await settle(order, String(b.brand ?? '')).catch(() => 'pendiente');
  return new Response('ok', { status: 200 });
}

export async function handler(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET' && path.endsWith('/status')) return json({ enabled: configured() });
  if (req.method === 'POST' && path.endsWith('/start')) return start(req);
  if (req.method === 'GET' && path.endsWith('/return')) return back(req);
  if (req.method === 'POST' && path.endsWith('/webhook')) return hook(req);
  return json({ error: 'No encontrado' }, 404);
}

if (env('TILOPAY_TEST') !== '1') Deno.serve(handler);
