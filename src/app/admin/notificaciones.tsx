import React, { useEffect, useState } from 'react';
import { Linking, Platform, Text } from 'react-native';
import { router } from 'expo-router';
import { notify } from '../../components/feedback';
import { Badge, Button, Card, Empty, Header, ListRow, Screen } from '../../components/ui';
import { markNoticesRead, useNotices } from '../../hooks/useNotices';
import { testNotice } from '../../services/coachNotices';
import { type } from '../../theme';
import { fmtDateTime } from '../../utils/dates';

/** Avisos del entrenador: suscripciones nuevas, renovaciones y pagos. */
export default function Notificaciones() {
  const { notices, read } = useNotices();
  // Los que eran nuevos al abrir la pantalla siguen marcados mientras se miran.
  const [seenBefore] = useState(read);
  const latest = notices[0]?.at;
  useEffect(() => { markNoticesRead(latest); }, [latest]);
  return (
    <Screen>
      <Header overline="AVISOS" title="Notificaciones" />
      {Platform.OS !== 'web' ? (
        <Card>
          <Text style={type.small}>Te aviso en el teléfono cada vez que alguien se suscribe, renueva o avisa que pagó.</Text>
          <Button small variant="outline" icon="notifications-outline" label="Probar notificación" style={{ marginTop: 10 }} onPress={async () => {
            if (!(await testNotice().catch(() => false))) {
              notify('Notificaciones apagadas', 'Actívalas en Ajustes del teléfono → Aplicaciones → FARRACH COACH → Notificaciones.');
              Linking.openSettings().catch(() => {});
            }
          }} />
        </Card>
      ) : null}
      {notices.length ? notices.slice(0, 60).map((n) => (
        <ListRow key={n.id} icon={n.kind === 'suscripcion' ? 'person-add-outline' : 'cash-outline'} title={n.title} subtitleLines={5} subtitle={`${n.body}\n${fmtDateTime(n.at)}`}
          right={n.at > seenBefore ? <Badge label="Nuevo" /> : undefined} onPress={() => router.push(n.href as never)} />
      )) : <Empty icon="notifications-outline" title="Sin avisos" text="Aquí verás cada suscripción y cada pago nuevo." />}
    </Screen>
  );
}
