import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { withRole } from '../components/guards';
import { MembershipBadge, ReceiptUpload } from '../components/Membership';
import { PaymentList } from '../components/PaymentList';
import { SinpeBadge } from '../components/SinpeBadge';
import { Button, Card, Header, Screen, SectionTitle } from '../components/ui';
import { useAuth, useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { formatCRC } from '../domain/money';
import { membership, monthlyReference } from '../domain/rules';
import { useNow } from '../hooks/useNow';
import { colors, spacing, type } from '../theme';
import { fmtDue } from '../utils/dates';

/** Mensualidad del cliente. Si venció, es la única pantalla disponible hasta que el entrenador confirme el pago. */
function Mensualidad() {
  const me = useMe();
  const { signOut } = useAuth();
  const db = useDb();
  const m = membership(me.paidUntil, useNow());
  const expired = m.state === 'vencida';
  useEffect(() => {
    if (!expired) return;
    const t = setInterval(() => { api.refresh().catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [expired]);
  const history = db.payments.filter((p) => p.clientId === me.id && p.concept === 'mensualidad').sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  return (
    <Screen>
      {expired ? (
        <View style={{ alignItems: 'center', marginVertical: spacing.xl, gap: spacing.md }}>
          <Ionicons name="lock-closed-outline" size={64} color={colors.gold} />
          <Text style={[type.title, { textAlign: 'center' }]}>TU MES TERMINÓ</Text>
          <Text style={[type.body, { textAlign: 'center' }]}>
            Venció el {fmtDue(me.paidUntil!)}. Paga tu mensualidad para volver a entrar. Tus rutinas y tu progreso siguen guardados.
          </Text>
        </View>
      ) : <Header overline="MI CUENTA" title="Mensualidad" />}
      <Card highlight>
        <Text style={type.overline}>MENSUALIDAD</Text>
        <Text style={{ color: colors.gold, fontSize: 30, fontWeight: '900' }}>{db.monthlyFeeCRC ? formatCRC(db.monthlyFeeCRC) : 'Consulta el precio a tu entrenador'}</Text>
        {me.paidUntil ? <View style={{ alignSelf: 'flex-start', marginVertical: spacing.sm }}><MembershipBadge paidUntil={me.paidUntil} /></View> : null}
        <Text style={type.small}>1. Paga por SINPE Móvil a este número.{'\n'}2. En la descripción escribe <Text style={{ color: colors.gold, fontWeight: '800' }}>{monthlyReference(me.id)}</Text>.{'\n'}3. Sube la foto del comprobante aquí abajo.</Text>
        <SinpeBadge />
        <Text style={type.small}>Si pagas antes de que venza no pierdes días: el mes nuevo se suma al final.</Text>
      </Card>
      <ReceiptUpload kind="mensualidad" />
      {history.length ? <><SectionTitle title="Mis mensualidades" /><PaymentList payments={history} /></> : null}
      {expired ? (
        <>
          <Button label="Ya me confirmaron · revisar" icon="refresh" variant="outline" onPress={() => { api.refresh().then(() => router.replace('/')).catch(() => {}); }} />
          <Button label="Cerrar sesión" variant="ghost" onPress={async () => { await signOut(); router.replace('/welcome'); }} />
          <Button label="Eliminar mi cuenta" variant="ghost" onPress={() => router.push('/eliminar-cuenta')} />
        </>
      ) : null}
    </Screen>
  );
}

export default withRole('client', Mensualidad, true);
