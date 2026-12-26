import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Logo } from '../../components/brand';
import { PendingPayments } from '../../components/PendingPayments';
import { Button, Header, Screen } from '../../components/ui';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { colors, radius, spacing, type } from '../../theme';

function Bubble({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end', marginBottom: spacing.md }}>
      <Logo size={32} />
      <View style={{ flex: 1, backgroundColor: colors.graphite, borderRadius: radius.lg, borderBottomLeftRadius: 4, padding: spacing.md, borderWidth: 1, borderColor: colors.border }}>
        <Text style={[type.body, { lineHeight: 22 }]}>{children}</Text>
      </View>
    </View>
  );
}

/** Asistente del entrenador: le dice qué clientes avisaron que pagaron y le deja confirmar cada pago ahí mismo. */
export default function AsistenteAdmin() {
  const me = useMe();
  const db = useDb();
  const waiting = db.enrollments.filter((e) => e.userId && !e.free && (e.status === 'solicitada' || e.status === 'pendiente_pago'));
  const claimed = waiting.filter((e) => (db.paymentClaims ?? []).some((c) => c.status === 'pendiente' && c.enrollmentId === e.id));
  const months = new Set((db.paymentClaims ?? []).filter((c) => c.status === 'pendiente' && c.kind === 'mensualidad').map((c) => c.userId)).size;
  const names = claimed.map((e) => e.fullName.split(' ')[0]).join(', ');
  return (
    <Screen>
      <Header overline="ASISTENTE" title="Pagos" />
      <Bubble>{`¡Hola, ${me.name.split(' ')[0]}! Yo atiendo a tus clientes y te aviso cuando alguien dice que ya pagó. Nunca doy el código de acceso hasta que tú confirmas el pago.`}</Bubble>
      <Bubble>
        {claimed.length ? `🔔 ${names} ${claimed.length === 1 ? 'dice que ya pagó' : 'dicen que ya pagaron'}. Revisa tu banco y, si el SINPE llegó, toca «Confirmar SINPE»: yo le doy su código al instante.`
          : waiting.length ? `Hay ${waiting.length} ${waiting.length === 1 ? 'cliente registrado que todavía no ha avisado' : 'clientes registrados que todavía no han avisado'} su pago. Si ya viste el SINPE en tu banco, puedes confirmarlo.`
          : months ? 'No hay inscripciones por revisar.' : '✅ No hay pagos por revisar.'}
      </Bubble>
      {months ? <Bubble>{`💳 ${months} ${months === 1 ? 'cliente dice que pagó' : 'clientes dicen que pagaron'} su mensualidad. Revisa la foto y tu banco, y toca «Confirmar mes»: su acceso se extiende un mes.`}</Bubble> : null}
      <PendingPayments />
      <Button variant="outline" icon="refresh" label="Revisar de nuevo" onPress={() => { api.refresh().catch(() => {}); }} style={{ marginTop: spacing.md }} />
      <Button variant="ghost" label="Ver todos los pagos" onPress={() => router.push('/admin/pagos')} />
    </Screen>
  );
}
