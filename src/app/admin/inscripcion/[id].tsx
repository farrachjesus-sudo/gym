import React, { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, Empty, Header, Screen, SectionTitle } from '../../../components/ui';
import { attempt, confirm, notify } from '../../../components/feedback';
import { PaymentForm } from '../../../components/PaymentForm';
import { PaymentList } from '../../../components/PaymentList';
import { STATUS_TONE } from '../../../components/labels';
import { useMe } from '../../../context/AuthContext';
import * as api from '../../../data/api';
import { useDb } from '../../../data/store';
import { MODALITY_LABEL } from '../../../domain/models';
import { formatCRC } from '../../../domain/money';
import { ENROLLMENT_STATUS_LABEL, confirmedEnrollmentPaid, enrollmentReference, isEnrollmentFeeCovered, shownEmail } from '../../../domain/rules';
import { colors, spacing, type } from '../../../theme';
import { fmtDateTime } from '../../../utils/dates';

export default function InscripcionDetalle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const db = useDb();
  const e = db.enrollments.find((x) => x.id === id);
  const [showPay, setShowPay] = useState(false);
  const [credentials, setCredentials] = useState<{ secret: string; kind: api.SecretKind; code?: string } | null>(null);
  if (!e) return <Screen><Header title="Inscripción" /><Empty title="No encontrada" /></Screen>;
  const payments = db.payments.filter((p) => p.enrollmentId === e.id);
  const paid = confirmedEnrollmentPaid(e, db.payments);
  const covered = isEnrollmentFeeCovered(e, db.payments);

  const activate = async () => {
    const how = api.MODE === 'remote' ? 'un código de activación para que el cliente cree su contraseña en la app' : 'una contraseña temporal';
    if (!(await confirm('Confirmar inscripción', `Se confirmará la inscripción de ${e.fullName} y se generará ${how}.`, 'Confirmar'))) return;
    try {
      const r = await api.confirmEnrollment(me, e.id);
      setCredentials({ secret: r.secret, kind: r.secretKind, code: r.code });
    } catch (err) { notify('No se pudo confirmar', api.errorMessage(err)); }
  };
  // Cortesía: sin cobrar los ₡2.500. Se marca como gratuita y se genera el código de activación.
  const free = async () => {
    if (!(await confirm('Inscripción gratuita', `${e.fullName} quedará inscrito SIN pagar los ${formatCRC(e.feeCRC)}, como cortesía. Se generará su código de activación.`, 'Dar gratis'))) return;
    try {
      await api.grantFreeEnrollment(me, e.id, 'Cortesía del entrenador');
      // Cuenta creada por el propio cliente: el servidor la activa sola; no hace falta código.
      if (e.userId) { notify('Inscripción gratuita', `${e.fullName} ya puede entrar con su correo y su contraseña.`); return; }
      const r = await api.confirmEnrollment(me, e.id);
      setCredentials({ secret: r.secret, kind: r.secretKind, code: r.code });
    } catch (err) { notify('No se pudo dar la inscripción gratuita', api.errorMessage(err)); }
  };
  const newCode = async () => {
    if (!(await confirm('Nuevo código de activación', 'El código anterior dejará de funcionar.', 'Generar'))) return;
    try {
      const r = await api.newActivationCode(me, e.id);
      setCredentials({ secret: r.secret, kind: r.secretKind });
    } catch (err) { notify('Error', api.errorMessage(err)); }
  };
  const share = () => Share.share({ message: api.enrollmentConfirmationText(db.enrollments.find((x) => x.id === e.id)!, db.payments) });

  return (
    <Screen>
      <Header overline="INSCRIPCIÓN" title={e.fullName} />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
        <Badge label={ENROLLMENT_STATUS_LABEL[e.status]} tone={STATUS_TONE[e.status]} />
        <Badge label={MODALITY_LABEL[e.modality]} tone="muted" />
      </View>
      <Card>
        <Text style={type.body}>{shownEmail(e.email) || 'Sin correo'}</Text>
        <Text style={type.body}>{e.phone}</Text>
        <Text style={[type.small, { marginTop: 8 }]}>Objetivo: <Text style={{ color: colors.white }}>{e.goal || '—'}</Text></Text>
        <Text style={type.small}>Condición física: <Text style={{ color: colors.white }}>{e.experience || '—'}</Text></Text>
        <Text style={type.small}>Lesiones o información relevante: <Text style={{ color: colors.white }}>{e.relevantInfo || '—'}</Text></Text>
        <Text style={type.small}>Consentimiento: {e.consentGiven ? 'Sí' : 'No'}</Text>
        <Text style={[type.small, { marginTop: 8 }]}>Solicitada: {fmtDateTime(e.createdAt)}</Text>
        <Text style={[type.small, { marginTop: 4 }]}>Referencia de pago: <Text style={{ color: colors.gold, fontWeight: '800' }}>{enrollmentReference(e.id)}</Text></Text>
      </Card>

      <Card highlight>
        <Text style={type.overline}>INSCRIPCIÓN</Text>
        <Text style={{ color: colors.gold, fontSize: 34, fontWeight: '900' }}>{formatCRC(e.feeCRC)}</Text>
        {e.free ? <Text style={[type.body, { color: colors.gold, fontWeight: '800' }]}>Inscripción gratuita (cortesía)</Text> : <Text style={type.body}>Pagado (confirmado): {formatCRC(paid)}</Text>}
        {!covered ? <Text style={type.small}>Pendiente: {formatCRC(Math.max(0, e.feeCRC - paid))}</Text> : null}
      </Card>

      {credentials ? (
        <Card highlight>
          <Text style={type.overline}>{credentials.kind === 'activation_code' ? 'INSCRIPCIÓN CONFIRMADA' : 'CUENTA ACTIVADA'}</Text>
          {credentials.code ? <Text style={type.body}>Código de inscripción: <Text style={{ color: colors.gold, fontWeight: '800' }}>{credentials.code}</Text></Text> : null}
          <Text style={type.body}>Usuario: {shownEmail(e.email) || e.fullName}</Text>
          <Text style={type.body}>{credentials.kind === 'activation_code' ? 'Código de activación' : 'Contraseña temporal'}: <Text selectable style={{ color: colors.gold, fontWeight: '800', letterSpacing: 1 }}>{credentials.secret}</Text></Text>
          <Text style={[type.small, { marginTop: 8 }]}>
            {credentials.kind === 'activation_code'
              ? 'Entrégalo en persona o por un canal privado. El cliente abre la app, toca "Activar mi cuenta", escribe su correo y este código, y crea su contraseña. Vence en 14 días y no se volverá a mostrar.'
              : 'Entrégala en persona o por un canal privado. No se volverá a mostrar; el cliente deberá cambiarla en su primer ingreso.'}
          </Text>
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {e.status === 'solicitada' ? <Button label="Aceptar · pendiente de pago" onPress={() => attempt(() => api.setEnrollmentStatus(me, e.id, 'pendiente_pago'))} /> : null}
        {(e.status === 'solicitada' || e.status === 'pendiente_pago') ? <Button variant="outline" icon="cash-outline" label={showPay ? 'Ocultar' : 'Registrar pago'} onPress={() => setShowPay(!showPay)} /> : null}
        {(e.status === 'solicitada' || e.status === 'pendiente_pago') ? <Button variant="outline" icon="gift-outline" label="Inscripción gratuita (cortesía)" onPress={free} /> : null}
        {e.status === 'pagada' && !e.userId ? <Button icon="person-add-outline" label="Confirmar y activar cuenta" onPress={activate} /> : null}
        {e.userId && e.status !== 'confirmada' ? <Text style={[type.small, { color: colors.gold }]}>Este cliente creó su cuenta en la app: se activa sola en cuanto confirmes su pago (o le des la cortesía).</Text> : null}
        {e.status === 'confirmada' ? <Button variant="outline" icon="share-outline" label="Emitir confirmación" onPress={share} /> : null}
        {api.MODE === 'remote' && e.status === 'confirmada' && !e.userId && e.email ? <Button variant="ghost" icon="key-outline" label="Nuevo código de activación" onPress={newCode} /> : null}
        {e.status === 'confirmada' && e.userId ? <Button variant="ghost" label="Ver ficha del cliente" onPress={() => router.push(`/admin/cliente/${e.userId}`)} /> : null}
        {e.status !== 'confirmada' && e.status !== 'rechazada' ? (
          <Button variant="danger" label="Rechazar" onPress={async () => { if (await confirm('Rechazar inscripción', '¿Seguro?', 'Rechazar', true)) attempt(() => api.setEnrollmentStatus(me, e.id, 'rechazada')); }} />
        ) : null}
        {e.status === 'rechazada' ? <Button variant="outline" label="Reabrir solicitud" onPress={() => attempt(() => api.setEnrollmentStatus(me, e.id, 'solicitada'))} /> : null}
      </View>

      {showPay ? <View style={{ marginTop: spacing.md }}><PaymentForm enrollmentId={e.id} payerName={e.fullName} defaultAmount={Math.max(0, e.feeCRC - paid) || e.feeCRC} onDone={() => setShowPay(false)} /></View> : null}

      <SectionTitle overline="HISTORIAL" title="Pagos" />
      <PaymentList payments={payments} />
    </Screen>
  );
}
