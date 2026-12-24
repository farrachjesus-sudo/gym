import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Button, Card, Field } from './ui';
import { notify } from './feedback';
import * as api from '../data/api';
import type { PaymentInfo } from '../domain/models';
import { ENROLLMENT_FEE_CRC, formatCRC } from '../domain/money';
import { BRAND, colors, spacing, type } from '../theme';

const EMPTY: PaymentInfo = { cardPaymentUrl: '' };

/** Carga el enlace de pago con tarjeta que configuró el administrador (null mientras carga). */
export function usePaymentInfo(): PaymentInfo | null {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  useEffect(() => {
    let alive = true;
    api.getPaymentInfo()
      .then((i) => { if (alive) setInfo(i); })
      .catch(() => { if (alive) setInfo(EMPTY); });
    return () => { alive = false; };
  }, []);
  return info;
}

/** Nombre del sitio del enlace, para que el cliente sepa en qué página va a pagar. */
function host(url: string): string {
  const m = /^https:\/\/([^/?#]+)/.exec(url);
  return m ? m[1] : url;
}

function CopyLine({ label, value, copy, big }: { label: string; value: string; copy: string; big?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <View style={{ marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <Text style={type.small}>{label}</Text>
        <Text selectable style={[big ? type.title : type.subtitle, { color: big ? colors.gold : colors.white }]}>{value}</Text>
      </View>
      <Button small variant="ghost" icon={done ? 'checkmark' : 'copy-outline'} label={done ? 'Copiado' : 'Copiar'}
        onPress={async () => { await Clipboard.setStringAsync(copy); setDone(true); setTimeout(() => setDone(false), 2000); }} />
    </View>
  );
}

/** "71922679" → "7192-2679". */
const fmtPhone = (d: string) => (d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4)}` : d);

/**
 * Cómo pagar la inscripción: SINPE Móvil al número de la marca y, si el entrenador configuró un enlace,
 * también con tarjeta en la página segura del proveedor (la app nunca ve datos de tarjetas).
 * Pagar NO confirma la inscripción: el entrenador verifica el depósito y lo confirma en su panel.
 */
export function CardPaymentCard({ reference, enrollmentId }: { reference: string; enrollmentId?: string; name?: string }) {
  const info = usePaymentInfo();
  const [gateway, setGateway] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pp, setPp] = useState<{ amount: string; currency: string } | null>(null);
  useEffect(() => {
    let alive = true;
    api.cardGatewayEnabled().then((v) => { if (alive) setGateway(v); }).catch(() => {});
    api.paypalStatus().then((v) => { if (alive) setPp(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!info) return <Card><ActivityIndicator color={colors.gold} /></Card>;
  const url = info.cardPaymentUrl;
  const payWithTilopay = async () => {
    if (!enrollmentId) return;
    setBusy(true);
    try { await Linking.openURL(await api.startCardPayment(enrollmentId)); }
    catch (e) { notify('Pago con tarjeta', api.errorMessage(e)); }
    finally { setBusy(false); }
  };
  const payWithPaypal = async () => {
    if (!enrollmentId) return;
    setBusy(true);
    try { await Linking.openURL(await api.startPaypalPayment(enrollmentId)); }
    catch (e) { notify('PayPal', api.errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Card highlight>
      <Text style={type.overline}>PAGA TU INSCRIPCIÓN POR SINPE MÓVIL</Text>
      <CopyLine label="Monto" value={formatCRC(ENROLLMENT_FEE_CRC)} copy={String(ENROLLMENT_FEE_CRC)} big />
      <CopyLine label="Número SINPE Móvil" value={fmtPhone(BRAND.sinpePhone)} copy={BRAND.sinpePhone} big />
      <CopyLine label="Descripción del pago (escríbela tal cual)" value={reference} copy={reference} />
      <View style={{ marginTop: spacing.md, gap: 4 }}>
        {[
          'Abre la app de tu banco y entra en SINPE Móvil.',
          `Paga ${formatCRC(ENROLLMENT_FEE_CRC)} al número ${fmtPhone(BRAND.sinpePhone)}.`,
          `En la descripción escribe ${reference}.`,
          'Tu entrenador verifica el depósito y confirma tu inscripción.',
        ].map((t, i) => <Text key={t} style={type.body}>{i + 1}. {t}</Text>)}
      </View>
      {pp && enrollmentId ? (
        <>
          <Text style={[type.small, { marginTop: spacing.md }]}>¿Tienes PayPal? Pagas {pp.amount} {pp.currency} en PayPal (PayPal no acepta colones). El pago se confirma solo.</Text>
          <Button icon="logo-paypal" variant="outline" label={busy ? 'Abriendo…' : `Pagar con PayPal · ${pp.amount} ${pp.currency}`} loading={busy} disabled={busy} style={{ marginTop: spacing.sm }} onPress={payWithPaypal} />
        </>
      ) : null}
      {gateway && enrollmentId ? (
        <>
          <Text style={[type.small, { marginTop: spacing.md }]}>¿Prefieres tarjeta? Pagas en la página segura de Tilopay; la app nunca ve los datos de tu tarjeta. El pago se confirma solo.</Text>
          <Button icon="card-outline" label={busy ? 'Abriendo…' : 'Pagar con tarjeta'} loading={busy} disabled={busy} style={{ marginTop: spacing.sm }} onPress={payWithTilopay} />
        </>
      ) : url ? (
        <>
          <Text style={[type.small, { marginTop: spacing.md }]}>¿Prefieres tarjeta? Pagas en la página segura de {host(url)}; la app nunca ve los datos de tu tarjeta.</Text>
          <Button icon="card-outline" variant="outline" label="Pagar con tarjeta" style={{ marginTop: spacing.sm }} onPress={() => Linking.openURL(url)} />
        </>
      ) : null}
    </Card>
  );
}

/** Panel del administrador: enlace de pago con tarjeta que verán los clientes al inscribirse. */
export function CardPaymentSettings({ onSave }: { onSave: (p: PaymentInfo) => Promise<boolean> }) {
  const info = usePaymentInfo();
  const [saved, setSaved] = useState<PaymentInfo | null>(null);
  const [draft, setDraft] = useState<PaymentInfo | null>(null);
  const base = saved ?? info;
  if (!base) return <Card><ActivityIndicator color={colors.gold} /></Card>;
  const f = draft ?? base;
  const dirty = draft != null && draft.cardPaymentUrl.trim() !== base.cardPaymentUrl;
  return (
    <Card>
      <Text style={type.overline}>COBRO: SINPE MÓVIL Y TARJETA</Text>
      <Text style={[type.small, { marginTop: 4, marginBottom: spacing.md }]}>
        Al enviar su solicitud, el cliente ve tu SINPE Móvil {fmtPhone(BRAND.sinpePhone)}, el monto y su referencia. Si además pegas aquí un enlace de pago con tarjeta de tu proveedor, verá también «Pagar con tarjeta». Tú sigues confirmando cada pago.
      </Text>
      <Field label="Enlace de pago (https://…)" autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…"
        value={f.cardPaymentUrl} onChangeText={(v) => setDraft({ cardPaymentUrl: v })} />
      {dirty ? <Button label="Guardar enlace de pago" onPress={async () => {
        if (await onSave(f)) { setSaved({ cardPaymentUrl: f.cardPaymentUrl.trim() }); setDraft(null); }
      }} /> : null}
      {base.cardPaymentUrl && !dirty ? <Button small variant="ghost" icon="open-outline" label="Probar el enlace" onPress={() => Linking.openURL(base.cardPaymentUrl)} /> : null}
      {!base.cardPaymentUrl && !dirty ? <Text style={[type.small, { color: colors.gold }]}>Sin enlace de tarjeta: el cliente solo verá el pago por SINPE Móvil.</Text> : null}
    </Card>
  );
}
