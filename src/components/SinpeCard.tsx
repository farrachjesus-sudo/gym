import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { Button, Card, Field } from './ui';
import * as api from '../data/api';
import type { PaymentInfo } from '../domain/models';
import { ENROLLMENT_FEE_CRC, formatCRC } from '../domain/money';
import { formatPhoneCR } from '../domain/rules';
import { BRAND, colors, spacing, type } from '../theme';

/** Carga los datos SINPE Móvil que configuró el administrador (null mientras carga). */
export function usePaymentInfo(): PaymentInfo | null {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  useEffect(() => {
    let alive = true;
    api.getPaymentInfo()
      .then((i) => { if (alive) setInfo(i); })
      .catch(() => { if (alive) setInfo({ sinpePhone: '', sinpeName: '' }); });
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

/**
 * Instrucciones para pagar la inscripción por SINPE Móvil.
 * Pagar NO confirma la inscripción: el entrenador verifica el depósito y lo confirma en su panel.
 */
export function SinpeCard({ reference, name }: { reference: string; name?: string }) {
  const info = usePaymentInfo();
  const msg = `Hola, soy ${name?.trim() || 'un nuevo cliente'}. Pagué la inscripción de FARRACH PERFORMANCE (${formatCRC(ENROLLMENT_FEE_CRC)}) por SINPE Móvil. Referencia: ${reference}. Adjunto el comprobante.`;
  const whatsapp = `https://wa.me/${BRAND.feedbackPhoneE164.replace('+', '')}?text=${encodeURIComponent(msg)}`;
  if (!info) return <Card><ActivityIndicator color={colors.gold} /></Card>;
  return (
    <Card highlight>
      <Text style={type.overline}>PAGA TU INSCRIPCIÓN POR SINPE MÓVIL</Text>
      {info.sinpePhone ? (
        <>
          <Line label="Monto" value={formatCRC(ENROLLMENT_FEE_CRC)} big />
          <Line label="Número SINPE Móvil" value={formatPhoneCR(info.sinpePhone)} big />
          <Line label="A nombre de" value={info.sinpeName} />
          <Line label="Descripción del pago (escríbela tal cual)" value={reference} />
          <Text style={[type.small, { marginTop: spacing.md }]}>
            Abre la app de tu banco → SINPE Móvil → paga al número indicado. Luego envía el comprobante por WhatsApp.
            Tu inscripción queda pagada cuando tu entrenador verifica el depósito.
          </Text>
        </>
      ) : (
        <Text style={[type.body, { marginTop: spacing.sm }]}>
          Tu entrenador te indicará cómo pagar la inscripción ({formatCRC(ENROLLMENT_FEE_CRC)}). Tu referencia es <Text style={{ color: colors.gold, fontWeight: '800' }}>{reference}</Text>.
        </Text>
      )}
      <Button icon="logo-whatsapp" label={info.sinpePhone ? 'Enviar comprobante por WhatsApp' : 'Escribir por WhatsApp'} style={{ marginTop: spacing.md }}
        onPress={() => Linking.openURL(whatsapp)} />
    </Card>
  );
}

/** Panel del administrador: número y titular SINPE Móvil que verán los clientes al inscribirse. */
export function SinpeSettings({ onSave }: { onSave: (p: PaymentInfo) => Promise<boolean> }) {
  const info = usePaymentInfo();
  const [draft, setDraft] = useState<PaymentInfo | null>(null);
  const f = draft ?? info;
  if (!f) return <Card><ActivityIndicator color={colors.gold} /></Card>;
  const dirty = draft != null;
  return (
    <Card>
      <Text style={type.overline}>COBRO POR SINPE MÓVIL</Text>
      <Text style={[type.small, { marginTop: 4, marginBottom: spacing.md }]}>
        Al enviar su solicitud, el cliente verá este número, el monto ({formatCRC(ENROLLMENT_FEE_CRC)}) y una referencia para la descripción del pago. Tú sigues confirmando cada pago.
      </Text>
      <Field label="Número SINPE Móvil" keyboardType="phone-pad" placeholder="8888-8888" value={f.sinpePhone}
        onChangeText={(v) => setDraft({ ...f, sinpePhone: v })} />
      <Field label="Titular (como aparece en SINPE)" value={f.sinpeName} onChangeText={(v) => setDraft({ ...f, sinpeName: v })} />
      {dirty ? <Button label="Guardar datos SINPE" onPress={async () => { if (await onSave(f)) setDraft({ sinpePhone: formatPhoneCR(f.sinpePhone.replace(/\D/g, '')), sinpeName: f.sinpeName.trim() }); }} /> : null}
      {!f.sinpePhone ? <Text style={[type.small, { color: colors.gold }]}>Sin configurar: los clientes verán “Tu entrenador te indicará cómo pagar”.</Text> : null}
    </Card>
  );
}
