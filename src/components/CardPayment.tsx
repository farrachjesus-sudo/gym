import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Button, Card, Field } from './ui';
import * as api from '../data/api';
import type { PaymentInfo } from '../domain/models';
import { ENROLLMENT_FEE_CRC, formatCRC } from '../domain/money';
import { colors, spacing, type } from '../theme';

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

/**
 * Pago de la inscripción con tarjeta, en la página segura del proveedor de pagos del entrenador.
 * La app nunca ve ni guarda datos de tarjetas. Pagar NO confirma la inscripción: el entrenador verifica
 * el cobro en su proveedor y lo confirma en su panel.
 */
export function CardPaymentCard({ reference }: { reference: string; name?: string }) {
  const info = usePaymentInfo();
  if (!info) return <Card><ActivityIndicator color={colors.gold} /></Card>;
  const url = info.cardPaymentUrl;
  return (
    <Card highlight>
      <Text style={type.overline}>PAGA TU INSCRIPCIÓN CON TARJETA</Text>
      <CopyLine label="Monto" value={formatCRC(ENROLLMENT_FEE_CRC)} copy={String(ENROLLMENT_FEE_CRC)} big />
      <CopyLine label="Tu referencia (escríbela en la nota del pago)" value={reference} copy={reference} />
      {url ? (
        <>
          <Button icon="card-outline" label="Pagar con tarjeta" style={{ marginTop: spacing.md }} onPress={() => Linking.openURL(url)} />
          <Text style={[type.small, { marginTop: spacing.sm }]}>
            Pagas en la página segura de {host(url)}: la app nunca ve los datos de tu tarjeta.
            Tu inscripción queda pagada cuando tu entrenador verifica el cobro.
          </Text>
        </>
      ) : (
        <Text style={[type.body, { marginTop: spacing.md }]}>
          El pago con tarjeta se habilitará muy pronto. Tu entrenador te avisará cuando puedas pagar; guarda tu referencia.
        </Text>
      )}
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
      {!base.cardPaymentUrl && !dirty ? <Text style={[type.small, { color: colors.gold }]}>Sin enlace: el cliente verá que el pago con tarjeta se habilitará pronto.</Text> : null}
    </Card>
  );
}
