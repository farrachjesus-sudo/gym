import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Chip, Empty, Header, ListRow, Screen } from '../../components/ui';
import { useDb } from '../../data/store';
import { STATUS_TONE } from '../../components/labels';
import type { EnrollmentStatus } from '../../domain/models';
import { ENROLLMENT_STATUS_LABEL, confirmedEnrollmentPaid } from '../../domain/rules';
import { formatCRC } from '../../domain/money';
import { spacing, type } from '../../theme';
import { fmtDate } from '../../utils/dates';

type Filter = EnrollmentStatus | 'todas' | 'activos';

export default function Inscripciones() {
  const db = useDb();
  const [filter, setFilter] = useState<Filter>('todas');
  const count = (s: EnrollmentStatus) => db.enrollments.filter((e) => e.status === s).length;
  const activeClients = db.users.filter((u) => u.role === 'client' && u.status === 'active');
  const list = db.enrollments
    .filter((e) => filter === 'todas' || e.status === filter || (filter === 'activos' && activeClients.some((c) => c.id === e.userId)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const filters: { v: Filter; l: string }[] = [
    { v: 'todas', l: `Todas (${db.enrollments.length})` },
    { v: 'solicitada', l: `Solicitadas (${count('solicitada')})` },
    { v: 'pendiente_pago', l: `Pendientes (${count('pendiente_pago')})` },
    { v: 'pagada', l: `Pagadas (${count('pagada')})` },
    { v: 'confirmada', l: `Confirmadas (${count('confirmada')})` },
    { v: 'activos', l: `Clientes activos (${activeClients.length})` },
    { v: 'rechazada', l: `Rechazadas (${count('rechazada')})` },
  ];

  return (
    <Screen>
      <Header overline="CONTROL DE INSCRIPCIONES" title="Inscripciones" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        {filters.map((f) => <Chip key={f.v} label={f.l} active={filter === f.v} onPress={() => setFilter(f.v)} />)}
      </ScrollView>
      <Button variant="outline" icon="person-add-outline" label="Registrar cliente" onPress={() => router.push('/admin/registrar')} style={{ marginBottom: spacing.md }} />
      {list.length ? list.map((e) => (
        <ListRow key={e.id} title={e.fullName}
          subtitle={`${fmtDate(e.createdAt)} · ${e.modality === 'personal' ? '1:1' : 'Grupo'} · pagado ${formatCRC(confirmedEnrollmentPaid(e, db.payments))} de ${formatCRC(e.feeCRC)}`}
          right={<View><Badge label={ENROLLMENT_STATUS_LABEL[e.status]} tone={STATUS_TONE[e.status]} /></View>}
          onPress={() => router.push(`/admin/inscripcion/${e.id}`)} />
      )) : <Empty icon="document-text-outline" title="Sin inscripciones" text="Las solicitudes enviadas desde la app aparecerán aquí." />}
      <Text style={[type.small, { marginTop: spacing.lg }]}>Una inscripción solo pasa a “Pagada” cuando registras y confirmas un pago que cubre {formatCRC(2000)}.</Text>
    </Screen>
  );
}
