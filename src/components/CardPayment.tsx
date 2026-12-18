import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { Button, Card, Field } from './ui';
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

function Line({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text style={type.small}>{label}</Text>
      <Text selectable style={[big ? type.title : type.subtitle, { color: big ? colors.gold : colors.white }]}>{value}</Text>
    </View>
  );
}

/** Nombre del sitio del enlace, para que el cliente sepa en qué página va a pagar. */
function host(url: string): string {
  const m = /^https:\/\/([^/?#]+)/.exec(url);
  return m ? m[1] : url;
}

/**
 * Instrucciones para pagar la inscripción con tarjeta en la página segura del proveedor de pagos.
 * La app nunca ve los datos de la tarjeta. Pagar NO confirma la inscripción: el entrenador verifica el cobro
 * en su proveedor y lo confirma en su panel.
 */
export function CardPaymentCard({ reference, name }: { reference: string; name?: string }) {
  const info = usePaymentInfo();
  const who = name?.trim() || 'un nuevo cliente';
  if (!info) return <Card><ActivityIndicator color={colors.gold} /></Card>;
  const url = info.cardPaymentUrl;
  const msg = url
    ? `Hola, soy ${who}. Pagué con tarjeta la inscripción de FARRACH PERFORMANCE (${formatCRC(ENROLLMENT_FEE_CRC)}). Referencia: ${reference}. Adjunto el comprobante.`
    : `Hola, soy ${who}. Envié mi solicitud de inscripción a FARRACH PERFORMANCE (referencia ${reference}). ¿Me envías el enlace para pagar con tarjeta?`;
  const whatsapp = `https://wa.me/${BRAND.feedbackPhoneE164.replace('+', '')}?text=${encodeURIComponent(msg)}`;
  return (
    <Card highlight>
      <Text style={type.overline}>PAGA TU INSCRIPCIÓN CON TARJETA</Text>
      <Line label="Monto" value={formatCRC(ENROLLMENT_FEE_CRC)} big />
      <Line label="Tu referencia (escríbela en la nota o descripción del pago)" value={reference} />
      {url ? (
        <>
          <Button icon="card-outline" label="Pagar con tarjeta" style={{ marginTop: spacing.md }} onPress={() => Linking.openURL(url)} />
          <Text style={[type.small, { marginTop: spacing.sm }]}>
            Pagas en la página segura de {host(url)}: la app nunca ve los datos de tu tarjeta. Luego envía el comprobante por WhatsApp.
            Tu inscripción queda pagada cuando tu entrenador verifica el cobro.
          </Text>
        </>
      ) : (
        <Text style={[type.body, { marginTop: spacing.md }]}>
          Tu entrenador te enviará el enlace para pagar con tarjeta. Escríbele por WhatsApp con tu referencia.
        </Text>
      )}
      <Button icon="logo-whatsapp" variant={url ? 'outline' : undefined} label={url ? 'Enviar comprobante por WhatsApp' : 'Pedir el enlace por WhatsApp'}
        style={{ marginTop: spacing.md }} onPress={() => Linking.openURL(whatsapp)} />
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
      <Text style={type.overline}>COBRO CON TARJETA</Text>
      <Text style={[type.small, { marginTop: 4, marginBottom: spacing.md }]}>
        Pega el enlace de pago de {formatCRC(ENROLLMENT_FEE_CRC)} que generas en tu proveedor de pagos. Al enviar su solicitud, el cliente verá el botón «Pagar con tarjeta» y su referencia. Tú sigues confirmando cada pago.
      </Text>
      <Field label="Enlace de pago (https://…)" autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…"
        value={f.cardPaymentUrl} onChangeText={(v) => setDraft({ cardPaymentUrl: v })} />
      {dirty ? <Button label="Guardar enlace de pago" onPress={async () => {
        if (await onSave(f)) { setSaved({ cardPaymentUrl: f.cardPaymentUrl.trim() }); setDraft(null); }
      }} /> : null}
      {base.cardPaymentUrl && !dirty ? <Button small variant="ghost" icon="open-outline" label="Probar el enlace" onPress={() => Linking.openURL(base.cardPaymentUrl)} /> : null}
      {!base.cardPaymentUrl && !dirty ? <Text style={[type.small, { color: colors.gold }]}>Sin enlace: el cliente verá que le enviarás el enlace por WhatsApp.</Text> : null}
    </Card>
  );
}
