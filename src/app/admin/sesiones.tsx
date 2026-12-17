import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Empty, Header, ListRow, Screen, Segmented } from '../../components/ui';
import { useDb } from '../../data/store';
import { MODALITY_LABEL } from '../../domain/models';
import { activeBookings, clampCapacity } from '../../domain/rules';
import { spacing } from '../../theme';
import { fmtDateTime } from '../../utils/dates';
import { useNow } from '../../hooks/useNow';

export default function Sesiones() {
  const db = useDb();
  const [when, setWhen] = useState<'proximas' | 'pasadas'>('proximas');
  const now = useNow();
  const list = db.sessions
    .filter((s) => (when === 'proximas' ? new Date(s.startsAt).getTime() >= now - 3600000 : new Date(s.startsAt).getTime() < now))
    .sort((a, b) => (when === 'proximas' ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt)));
  return (
    <Screen>
      <Header overline="HORARIOS · PLAZAS · ASISTENCIA" title="Sesiones" />
      <Button icon="add" label="Crear sesión" onPress={() => router.push('/admin/sesion/nueva')} style={{ marginBottom: spacing.md }} />
      <Segmented value={when} onChange={setWhen} options={[{ value: 'proximas', label: 'Próximas' }, { value: 'pasadas', label: 'Pasadas' }]} />
      {list.length ? list.map((s) => {
        const booked = activeBookings(s.id, db.bookings).length;
        const cap = clampCapacity(s.modality, s.capacity);
        return (
          <ListRow key={s.id} icon={s.modality === 'grupo' ? 'people-outline' : 'person-outline'} title={s.title}
            subtitle={`${fmtDateTime(s.startsAt)} · ${MODALITY_LABEL[s.modality]}`}
            right={<View><Badge label={s.cancelled ? 'Cancelada' : `${booked}/${cap}`} tone={s.cancelled ? 'muted' : booked >= cap ? 'danger' : 'gold'} /></View>}
            onPress={() => router.push(`/admin/sesion/${s.id}`)} />
        );
      }) : <Empty icon="calendar-outline" title="Sin sesiones" />}
    </Screen>
  );
}
