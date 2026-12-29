import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { Logo } from '../components/brand';
import { Button, Header } from '../components/ui';
import { METHOD_LABEL } from '../components/PaymentForm';
import { SinpeBadge, sinpeInternational } from '../components/SinpeBadge';
import { ReceiptUpload, useReceiptPick } from '../components/Membership';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { ENROLLMENT_FEE_CRC, formatCRC } from '../domain/money';
import type { ClaimKind } from '../domain/models';
import { useNow } from '../hooks/useNow';
import { enrollmentReference, membership, REMINDER_DAYS } from '../domain/rules';
import { colors, radius, spacing, type } from '../theme';
import { fmtDate, fmtDue } from '../utils/dates';

type Msg = { from: 'bot' | 'me'; text: string; code?: string; sinpe?: boolean; enter?: boolean; join?: boolean; upload?: ClaimKind; month?: boolean };
type Topic = 'estado' | 'pagar' | 'sinpe' | 'codigo' | 'entrenador' | 'yapague' | 'foto' | 'mes';
const QUICK: { t: Topic; label: string }[] = [
  { t: 'yapague', label: 'Ya pagué' },
  { t: 'foto', label: 'Subir foto del SINPE' },
  { t: 'mes', label: 'Mi mensualidad' },
  { t: 'estado', label: '¿Ya recibieron mi pago?' },
  { t: 'codigo', label: 'Mi código de acceso' },
  { t: 'pagar', label: '¿Cómo pago?' },
  { t: 'sinpe', label: 'Número SINPE' },
  { t: 'entrenador', label: 'Hablar con mi entrenador' },
];

/** Entiende preguntas escritas con palabras clave sencillas (sin enviar nada a terceros). */
function topicOf(text: string): Topic | null {
  const s = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/foto|imagen|captura|comprobante/.test(s)) return 'foto';
  if (/mensual|vence|vencim|\bmes\b/.test(s)) return 'mes';
  if (/codigo|acceso|contrasena|entrar|ingresar/.test(s)) return 'codigo';
  if (/sinpe|numero|telefono/.test(s)) return 'sinpe';
  if (/ya pag|pague|hice el sinpe|ya transferi|ya deposite/.test(s)) return 'yapague';
  if (/recib|confirm|estado|llego/.test(s)) return 'estado';
  if (/pag|precio|cuanto|cuesta|inscrip|tarjeta|paypal/.test(s)) return 'pagar';
  if (/entrenador|coach|ayuda|hablar|whatsapp|humano/.test(s)) return 'entrenador';
  return null;
}

/**
 * Asistente de FARRACH PERFORMANCE. Le dice al cliente si su pago ya se recibió (según el servidor: nunca lo
 * decide el teléfono) y, cuando la inscripción está confirmada, le da su código de acceso.
 */
export default function Asistente() {
  const { user } = useAuth();
  const db = useDb();
  const { pago } = useLocalSearchParams<{ pago?: string }>();
  const now = useNow();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const [log, setLog] = useState<Msg[]>([]);
  const [checking, setChecking] = useState(false);
  // Esperando el número de comprobante después de «Ya pagué».
  const [askReceipt, setAskReceipt] = useState(false);

  const enrollment = useMemo(() => db.enrollments.find((e) => e.userId === user?.id) ?? null, [db.enrollments, user?.id]);
  const paid = useMemo(() => db.payments.filter((p) => p.status === 'confirmado' && (p.enrollmentId === enrollment?.id || p.clientId === user?.id))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt)), [db.payments, enrollment?.id, user?.id]);
  const confirmed = user?.status === 'active' && (!enrollment || enrollment.status === 'confirmada');
  const month = membership(user?.paidUntil, now);
  // Los primeros días se muestra el código aunque el cliente no tuviera la app abierta cuando se confirmó su pago.
  const justPaid = !!pago || (!!enrollment?.confirmedAt && now - new Date(enrollment.confirmedAt).getTime() < 3 * 86400_000);
  const receipt = useReceiptPick(confirmed ? 'mensualidad' : 'inscripcion');
  const first = (user?.name ?? '').split(' ')[0];

  const reply = (t: Topic): Msg[] => {
    const ref = enrollment ? enrollmentReference(enrollment.id) : '';
    // Sin sesión: no se puede saber de quién es el pago, así que primero crea su cuenta o ingresa.
    if (!user && t !== 'pagar' && t !== 'sinpe') {
      return [{ from: 'bot', join: true, text: t === 'entrenador'
        ? 'Para hablar con tu entrenador dentro de la app, crea tu cuenta y paga tu primer mes.'
        : 'Para revisar tu pago y darte tu código necesito saber quién eres. Crea tu cuenta, o ingresa si ya tienes una, y vuelve a tocar «Asistente».' }];
    }
    switch (t) {
      case 'estado':
        if (confirmed) {
          const p = paid[0];
          const how = enrollment?.free ? 'Tu primer mes es una cortesía de tu entrenador.'
            : p ? `Recibí tu pago de ${formatCRC(p.amountCRC)} por ${METHOD_LABEL[p.method]} el ${fmtDate(p.paidAt)}.` : 'Tu pago está confirmado.';
          return [{ from: 'bot', text: `✅ ¡Listo, ${first}! ${how} Tu cuenta está activa.` }, ...reply('codigo')];
        }
        return [{ from: 'bot', text: `Todavía no veo tu pago confirmado. Cuando pagues ${formatCRC(ENROLLMENT_FEE_CRC)} por SINPE Móvil, toca «Ya pagué»: le aviso a tu entrenador, él revisa su banco y, cuando lo confirme, te doy aquí tu código.${ref ? ` Escribe ${ref} en la descripción del SINPE.` : ''}`, sinpe: true }];
      case 'codigo':
        if (confirmed) {
          const code = enrollment?.confirmationCode;
          return [{ from: 'bot', text: code ? 'Este es tu código de acceso. Guárdalo: es el comprobante de tu primer pago. Para entrar usa tu usuario o correo y tu contraseña.'
            : 'Tu cuenta ya está activa. Entra con tu usuario o correo y tu contraseña.', code, enter: true }];
        }
        return [{ from: 'bot', text: 'Tu código de acceso te llega aquí en cuanto se confirme tu pago. Si ya pagaste, toca «¿Ya recibieron mi pago?» en un momento.' }];
      case 'pagar':
        return [{ from: 'bot', text: `Son ${formatCRC(ENROLLMENT_FEE_CRC)} al mes. Abre la app de tu banco → SINPE Móvil → paga al ${sinpeInternational()}${ref ? ` y escribe ${ref} en la descripción` : ''}.`, sinpe: true }];
      case 'sinpe':
        return [{ from: 'bot', text: `El SINPE Móvil de FARRACH PERFORMANCE es ${sinpeInternational()}. Toca la tarjeta para copiarlo.`, sinpe: true }];
      case 'yapague':
        return [{ from: 'bot', upload: 'inscripcion', text: '¡Gracias! Sube la foto de tu SINPE con el botón, o escríbeme el número de comprobante de tu SINPE (lo ves en la app de tu banco) para que tu entrenador lo encuentre más rápido. Si no lo tienes, escribe «no».' }];
      case 'foto':
        return [{ from: 'bot', text: 'Elige la captura o la foto de tu SINPE. Le llega a tu entrenador, que la revisa con su banco antes de confirmar.', upload: confirmed ? 'mensualidad' : 'inscripcion' }];
      case 'mes': {
        const fee = db.monthlyFeeCRC ? ` Son ${formatCRC(db.monthlyFeeCRC)} al mes.` : '';
        if (!confirmed) return [{ from: 'bot', text: `Se paga cada mes.${fee} Tu primer pago activa tu primer mes.` }];
        if (month.state === 'sin_vencimiento') return [{ from: 'bot', text: 'Tu cuenta no tiene fecha de vencimiento.' }];
        return [{ from: 'bot', month: true, text: month.state === 'vencida'
          ? `Tu mensualidad venció el ${fmtDue(user!.paidUntil!)} y tu acceso está en pausa.${fee} Paga por SINPE, sube la foto y, cuando tu entrenador confirme, vuelves a entrar. Tus datos siguen guardados.`
          : `Tu mensualidad vence el ${fmtDue(user!.paidUntil!)}${month.days <= REMINDER_DAYS ? ` (${month.days === 0 ? 'hoy' : month.days === 1 ? 'mañana' : `en ${month.days} días`})` : ''}.${fee} Te recuerdo la fecha 2 días antes.` }];
      }
      case 'entrenador':
        return [{ from: 'bot', text: confirmed ? 'Puedes escribirle en «Mi entrenador» dentro de la app.' : 'Tu entrenador revisa tu pago en su panel. En cuanto lo confirme, te aviso aquí mismo con tu código de acceso.' }];
    }
  };

  // El saludo y el estado del pago se calculan siempre con los datos del servidor: si el pago se confirma
  // mientras el chat está abierto, el aviso con el código aparece solo.
  const intro: Msg[] = user ? [
    { from: 'bot', text: `¡Hola, ${first}! Soy el asistente de FARRACH PERFORMANCE. Te aviso cuando recibimos tu pago y te doy tu código de acceso.` },
    ...(confirmed && pago ? [{ from: 'bot' as const, text: '🔔 ¡Acabo de recibir la confirmación de tu pago!' }] : []),
    ...reply(confirmed && !justPaid && month.state !== 'sin_vencimiento' ? 'mes' : 'estado'),
  ] : [{ from: 'bot', join: true, text: `¡Hola! Soy el asistente de FARRACH PERFORMANCE. 1) Crea tu cuenta. 2) Paga ${formatCRC(ENROLLMENT_FEE_CRC)} de tu primer mes por SINPE Móvil. 3) Toca «Ya pagué» en este chat: tu entrenador revisa el pago y te doy tu código de acceso.` }];
  useEffect(() => {
    if (confirmed) return;
    const t = setInterval(() => { api.refresh().catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [confirmed]);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); }, [log.length]);

  if (user && user.role !== 'client') return <Redirect href={user.role === 'admin' ? '/admin/asistente' : '/'} />;
  if (user?.incomplete) return <Redirect href="/completar-cuenta" />;

  /** Avisa al entrenador (servidor). No paga nada: el entrenador revisa su banco y confirma. */
  const sendClaim = async (receipt: string) => {
    setAskReceipt(false);
    setChecking(true);
    try {
      const r = await api.reportPayment({ receipt: /^no$/i.test(receipt.trim()) ? '' : receipt, kind: 'inscripcion' });
      if (r === 'ya_confirmado') { await api.refresh(); setLog((l) => [...l, ...reply('estado')]); return; }
      setLog((l) => [...l, { from: 'bot', text: `📨 Listo, le avisé a tu entrenador${receipt.trim() && !/^no$/i.test(receipt.trim()) ? ` con el comprobante ${receipt.trim()}` : ''}. Ahora él revisa en su banco que el SINPE de ${formatCRC(ENROLLMENT_FEE_CRC)} haya llegado. En cuanto lo confirme, te doy aquí tu código de acceso.` }]);
    } catch (e) {
      // Servidor sin la función del aviso: no se le muestran al cliente instrucciones del entrenador.
      const m = api.errorMessage(e);
      setLog((l) => [...l, { from: 'bot', text: /SQL Editor/.test(m) ? 'No pude enviar el aviso en este momento. Tu entrenador ya te ve en su lista de pagos por revisar; en cuanto confirme tu SINPE te doy aquí tu código.' : m }]);
    } finally { setChecking(false); }
  };

  const ask = async (t: Topic, label: string) => {
    setLog((l) => [...l, { from: 'me', text: label }]);
    if (!user) { setLog((l) => [...l, ...reply(t)]); return; }
    if (t === 'yapague' && confirmed) { setLog((l) => [...l, ...reply('estado')]); return; }
    if (t === 'yapague') { setAskReceipt(true); setLog((l) => [...l, ...reply('yapague')]); return; }
    if (t === 'estado' && !confirmed) { setChecking(true); try { await api.refresh(); } catch { /* sin red */ } finally { setChecking(false); } }
    if (t === 'entrenador') {
      setLog((l) => [...l, ...reply('entrenador')]);
      if (confirmed) router.push('/entrenador');
      return;
    }
    setLog((l) => [...l, ...reply(t)]);
  };
  const send = () => {
    const q = text.trim();
    if (!q) return;
    setText('');
    if (askReceipt) { setLog((l) => [...l, { from: 'me', text: q }]); sendClaim(q); return; }
    const t = topicOf(q);
    if (t) ask(t, q);
    else setLog((l) => [...l, { from: 'me', text: q }, { from: 'bot', text: 'Puedo ayudarte con tu pago, tu código de acceso y el número SINPE. Elige una opción de abajo o escríbele a tu entrenador.' }]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.black }} edges={['top', 'bottom']}>
     <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
        <Header overline="ASISTENTE" title="FARRACH" />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        {[...intro, ...log].map((m, i) => m.from === 'bot' ? (
          <View key={i} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end', maxWidth: '92%' }}>
            <Logo size={32} />
            <View style={{ flex: 1, backgroundColor: colors.graphite, borderRadius: radius.lg, borderBottomLeftRadius: 4, padding: spacing.md, borderWidth: 1, borderColor: colors.border }}>
              <Text style={[type.body, { lineHeight: 22 }]}>{m.text}</Text>
              {m.code ? (
                <Pressable accessibilityRole="button" onPress={() => Clipboard.setStringAsync(m.code!)}
                  style={{ marginTop: spacing.sm, borderWidth: 1.5, borderColor: colors.gold, borderRadius: radius.md, padding: spacing.md, alignItems: 'center', backgroundColor: colors.goldSoft }}>
                  <Text style={{ color: colors.gold, fontSize: 11, fontWeight: '800', letterSpacing: 2 }}>TU CÓDIGO DE ACCESO</Text>
                  <Text selectable style={{ color: colors.white, fontSize: 24, fontWeight: '900', letterSpacing: 2, marginTop: 4 }}>{m.code}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>Toca para copiar</Text>
                </Pressable>
              ) : null}
              {m.sinpe ? <SinpeBadge compact /> : null}
              {m.join ? (
                <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                  <Button small icon="person-add-outline" label="Crear mi cuenta" onPress={() => router.push('/registro')} />
                  <Button small variant="outline" label="Ya tengo cuenta" onPress={() => router.push('/login')} />
                </View>
              ) : null}
              {m.upload ? <ReceiptUpload kind={m.upload} compact /> : null}
              {m.month ? <Button small icon="calendar-number-outline" label="Ver y pagar mi mensualidad" style={{ marginTop: spacing.sm }} onPress={() => router.push('/mensualidad')} /> : null}
              {m.enter ? <Button small icon="arrow-forward" label="Entrar a mi entrenamiento" style={{ marginTop: spacing.sm }} onPress={() => router.replace('/inicio')} /> : null}
            </View>
          </View>
        ) : (
          <View key={i} style={{ alignSelf: 'flex-end', maxWidth: '80%', backgroundColor: colors.gold, borderRadius: radius.lg, borderBottomRightRadius: 4, padding: spacing.md }}>
            <Text style={{ color: colors.black, fontWeight: '700' }}>{m.text}</Text>
          </View>
        ))}
        {checking ? <Text style={[type.small, { marginLeft: 40 }]}>Un momento…</Text> : null}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignItems: 'center' }}>
        {QUICK.filter((q) => !(confirmed && (q.t === 'pagar' || q.t === 'yapague')) && (user || q.t !== 'foto')).map((q) => (
          <Pressable key={q.t} onPress={() => ask(q.t, q.label)} accessibilityRole="button"
            style={{ borderWidth: 1, borderColor: colors.gold, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 }}>
            <Text style={{ color: colors.gold, fontWeight: '700', fontSize: 13, lineHeight: 18 }}>{q.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
        {user ? (
          <Pressable disabled={receipt.busy} accessibilityRole="button" accessibilityLabel="Enviar la foto del SINPE" style={{ borderWidth: 1, borderColor: colors.gold, borderRadius: radius.md, paddingHorizontal: 12, justifyContent: 'center', opacity: receipt.busy ? 0.5 : 1 }}
            onPress={async () => {
              if (!(await receipt.pick())) return;
              setAskReceipt(false);
              setLog((l) => [...l, { from: 'me', text: '📷 Foto del SINPE' }, { from: 'bot', text: '📨 Le envié tu foto a tu entrenador. Él revisa que el SINPE haya llegado a su banco y, cuando lo confirme, te aviso aquí.' }]);
            }}>
            <Ionicons name="camera" size={20} color={colors.gold} />
          </Pressable>
        ) : null}
        <TextInput value={text} onChangeText={setText} onSubmitEditing={send} placeholder={askReceipt ? 'N.º de comprobante (o «no»)' : 'Escribe tu pregunta…'} placeholderTextColor={colors.textDim}
          style={{ flex: 1, color: colors.white, backgroundColor: colors.graphite, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 15 }} />
        <Pressable onPress={send} accessibilityRole="button" accessibilityLabel="Enviar"
          style={{ backgroundColor: colors.gold, borderRadius: radius.md, paddingHorizontal: 14, justifyContent: 'center' }}>
          <Ionicons name="send" size={18} color={colors.black} />
        </Pressable>
      </View>
     </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
