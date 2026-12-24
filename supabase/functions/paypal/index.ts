/**
 * FARRACH PERFORMANCE · función del servidor para pagar la inscripción con PayPal (API Orders v2).
 *
 * Rutas (bajo https://<proyecto>.supabase.co/functions/v1/paypal):
 *   GET  /status   → { enabled, amount, currency }
 *   POST /start    → { enrollmentId } → crea la orden en PayPal y devuelve el enlace para aprobar el pago.
 *   GET  /return   → PayPal devuelve aquí al cliente (?token=<orden PayPal>). Se COBRA la orden con la API y
 *                    solo si PayPal responde COMPLETED por el monto y la moneda esperados se registra el pago.
 *   GET  /cancel   → el cliente canceló en PayPal.
 *
 * SEGURIDAD
 * - El cliente paga en PayPal: la app nunca ve su cuenta ni su tarjeta.
 * - El cobro lo hace ESTA función con las credenciales del comercio (PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET en los
 *   secrets de la función, nunca en la app). Lo que diga la URL no cuenta: cuenta la respuesta de PayPal.
 * - Se compara el monto, la moneda y el número de orden propio (custom_id) antes de registrar el pago.
 *
 * Secrets: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV (sandbox | live, por defecto sandbox),
 *          PAYPAL_AMOUNT_USD (por defecto 5.00).
 * Despliegue: Supabase → Edge Functions → nombre "paypal", con "Verify JWT" DESACTIVADO. Ver docs/PAGOS.md.
 */
import postgres from 'npm:postgres@3.4.5';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const API = env('PAYPAL_BASE_URL') || (env('PAYPAL_ENV') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
const PUBLIC_URL = (env('FUNCTION_PUBLIC_URL') || `${env('SUPABASE_URL')}/functions/v1/paypal`).replace(/\/$/, '');
const APP_SCHEME = env('APP_RETURN_URL') || 'farrachcliente://';
const AMOUNT = (() => { const n = Number(env('PAYPAL_AMOUNT_USD') || '5'); return (Number.isFinite(n) && n > 0 ? n : 5).toFixed(2); })();
const CURRENCY = 'USD';

let sqlClient: ReturnType<typeof postgres> | null = null;
const sql = () => (sqlClient ??= postgres(env('SUPABASE_DB_URL'), { max: 1, prepare: false }));
const configured = () => !!(env('PAYPAL_CLIENT_ID') && env('PAYPAL_CLIENT_SECRET'));

// ---------- PayPal ----------
let token: { value: string; until: number } | null = null;
async function paypalToken(): Promise<string> {
  if (token && Date.now() < token.until) return token.value;
  const r = await fetch(`${API}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`)}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error(`oauth ${r.status}`);
  const j = await r.json();
  token = { value: String(j.access_token), until: Date.now() + Math.max(60, Number(j.expires_in) || 3600) * 1000 - 5 * 60 * 1000 };
  return token.value;
}
async function paypal(method: string, path: string, body?: unknown, idem?: string) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await paypalToken()}`, 'Content-Type': 'application/json', Accept: 'application/json', ...(idem ? { 'PayPal-Request-Id': idem } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) token = null;
  const j = await r.json().catch(() => ({}));
  return { status: r.status, body: j as Record<string, any> };
}

/** Lee el cobro de una orden de PayPal. */
export function captureOf(order: Record<string, any>) {
  const pu = order?.purchase_units?.[0] ?? {};
  const cap = pu?.payments?.captures?.[0];
  return {
    orderStatus: String(order?.status ?? ''), customId: String(cap?.custom_id ?? pu?.custom_id ?? ''),
    captureId: cap ? String(cap.id ?? '') : '', captureStatus: cap ? String(cap.status ?? '') : '',
    amount: Number(cap?.amount?.value ?? NaN), currency: String(cap?.amount?.currency_code ?? ''),
    payer: String(order?.payer?.email_address ?? ''),
  };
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

async function start(req: Request): Promise<Response> {
  if (!configured()) return json({ error: 'El pago con PayPal aún no está activado.' }, 503);
  let body: { enrollmentId?: string };
  try { body = await req.json(); } catch { return json({ error: 'Solicitud no válida.' }, 400); }
  const id = String(body?.enrollmentId ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Inscripción no válida.' }, 400);
  let o: { order_number: string };
  try {
    [o] = await sql()`select * from app_private.online_order_open(${id}, 'paypal', ${Number(AMOUNT)}, ${CURRENCY})` as unknown as typeof o[];
  } catch (e) {
    const m = String((e as Error).message ?? '');
    return json({ error: /Inscripción|inscripción|intentos/.test(m) ? m : 'No se pudo iniciar el pago.' }, 400);
  }
  try {
    const r = await paypal('POST', '/v2/checkout/orders', {
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: o.order_number, custom_id: o.order_number, description: 'Inscripción FARRACH PERFORMANCE', amount: { currency_code: CURRENCY, value: AMOUNT } }],
      payment_source: { paypal: { experience_context: {
        brand_name: 'FARRACH PERFORMANCE', locale: 'es-CR', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW',
        return_url: `${PUBLIC_URL}/return`, cancel_url: `${PUBLIC_URL}/cancel`,
      } } },
    }, `crear-${o.order_number}`);
    const ppId = String(r.body?.id ?? '');
    const link = (r.body?.links ?? []).find((l: { rel: string }) => l.rel === 'payer-action' || l.rel === 'approve')?.href ?? '';
    if (r.status >= 300 || !ppId || !/^https:\/\//.test(link)) throw new Error('respuesta inesperada');
    await sql()`select app_private.online_order_set_ref(${o.order_number}, ${ppId})`;
    return json({ url: link, orderNumber: o.order_number });
  } catch {
    return json({ error: 'PayPal no respondió. Inténtalo de nuevo en un momento.' }, 502);
  }
}

/** Cobra (o lee, si ya se cobró) la orden de PayPal y registra el resultado. */
async function settle(ppId: string): Promise<string> {
  const rows = await sql()`select order_number from card_orders where provider = 'paypal' and provider_ref = ${ppId}`;
  if (!rows.length) return 'desconocida';
  const orderNumber = String(rows[0].order_number);
  let r = await paypal('POST', `/v2/checkout/orders/${encodeURIComponent(ppId)}/capture`, {}, `cobrar-${orderNumber}`);
  if (r.status === 422 || r.status === 409) r = await paypal('GET', `/v2/checkout/orders/${encodeURIComponent(ppId)}`); // ya cobrada
  if (r.status >= 500 || r.status === 401) return 'pendiente';
  const c = captureOf(r.body);
  if (c.customId && c.customId !== orderNumber) return 'desconocida';
  const done = c.orderStatus === 'COMPLETED' && c.captureStatus === 'COMPLETED';
  const declined = ['DECLINED', 'FAILED'].includes(c.captureStatus) || (r.status >= 400 && r.status < 500 && c.orderStatus !== 'APPROVED');
  if (!done && !declined) return 'pendiente';
  const [row] = await sql()`select app_private.card_order_settle(${orderNumber}, ${done}, ${c.captureId || null}, ${''}, ${'PayPal'}, ${''},
    ${c.amount}, ${c.currency}, ${done ? 'Aprobada' : 'PayPal no aprobó el pago'}) as r`;
  return String(row.r);
}

async function back(req: Request): Promise<Response> {
  const ppId = (new URL(req.url).searchParams.get('token') ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  if (!ppId) return page('PAGO NO ENCONTRADO', 'No pudimos identificar tu pago. Si se te cobró, escríbele a tu entrenador.', false);
  const r = await settle(ppId).catch(() => 'pendiente');
  if (r === 'aprobada') return page('PAGO APROBADO', 'Tu inscripción quedó pagada. Tu entrenador confirmará tu cuenta y te dará tu código de activación.', true);
  if (r === 'rechazada') return page('PAGO NO APROBADO', 'PayPal no aprobó el pago. No se te cobró. Puedes intentarlo de nuevo desde la app.', false);
  if (r === 'monto' || r === 'duplicada') return page('PAGO EN REVISIÓN', 'Recibimos tu pago, pero tu entrenador debe revisarlo antes de confirmarlo.', false);
  if (r === 'desconocida') return page('PAGO NO ENCONTRADO', 'No pudimos identificar tu pago. Si se te cobró, escríbele a tu entrenador.', false);
  return page('CONFIRMANDO TU PAGO', 'Estamos confirmando tu pago con PayPal. Vuelve a abrir este enlace en unos minutos o avísale a tu entrenador.', false);
}

export async function handler(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET' && path.endsWith('/status')) return json({ enabled: configured(), amount: AMOUNT, currency: CURRENCY });
  if (req.method === 'POST' && path.endsWith('/start')) return start(req);
  if (req.method === 'GET' && path.endsWith('/return')) return back(req);
  if (req.method === 'GET' && path.endsWith('/cancel')) return page('PAGO CANCELADO', 'No se hizo ningún cobro. Puedes pagar cuando quieras desde la app.', false);
  return json({ error: 'No encontrado' }, 404);
}

if (env('PAYPAL_TEST') !== '1') Deno.serve(handler);
