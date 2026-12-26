import React, { useEffect, useState } from 'react';
import { Linking, Platform, Text } from 'react-native';
import { router } from 'expo-router';
import { withRole } from '../components/guards';
import { notify } from '../components/feedback';
import { Badge, Button, Card, Empty, Header, ListRow, Screen, type IconName } from '../components/ui';
import { useMe } from '../context/AuthContext';
import { markClientNoticesRead, useClientNotices } from '../hooks/useClientNotices';
import { testClientNotice } from '../services/coachNotices';
import type { ClientNotice } from '../domain/clientNotices';
import { type } from '../theme';
import { fmtDateTime } from '../utils/dates';

const ICON: Record<ClientNotice['kind'], IconName> = {
  mensaje: 'chatbubble-outline', fisio: 'medkit-outline', rutina: 'list-outline', pago: 'checkmark-circle-outline', racha: 'flame-outline', novedad: 'megaphone-outline',
};

function Notificaciones() {
  const me = useMe();
  const { notices, read } = useClientNotices(me);
  // Los que eran nuevos al abrir la pantalla siguen marcados mientras se miran.
  const [before] = useState(read);
  const latest = notices[0]?.at;
  useEffect(() => { markClientNoticesRead(me.id, latest); }, [me.id, latest]);
  return (
    <Screen>
      <Header overline="AVISOS" title="Notificaciones" />
      <Card>
        <Text style={type.small}>{Platform.OS === 'web'
          ? 'Aquí ves tus mensajes, rutinas, pagos y logros. En el iPhone los avisos aparecen al abrir la app.'
          : 'Te aviso en el teléfono de tu racha, tus sesiones, tus mensajes, tus rutinas y tus pagos.'}</Text>
        {Platform.OS !== 'web' ? (
          <>
            <Button small variant="outline" icon="notifications-outline" label="Probar notificación" style={{ marginTop: 10 }} onPress={async () => {
              if (!(await testClientNotice().catch(() => false))) {
                notify('Notificaciones apagadas', 'Actívalas en Ajustes del teléfono → Aplicaciones → FARRACH PERFORMANCE → Notificaciones.');
                Linking.openSettings().catch(() => {});
              }
            }} />
            <Button small variant="ghost" label="Elegir qué avisos recibir" onPress={() => { Linking.openSettings().catch(() => {}); }} />
          </>
        ) : null}
      </Card>
      {notices.length ? notices.slice(0, 60).map((n) => (
        <ListRow key={n.id} icon={ICON[n.kind]} title={n.title} subtitleLines={5} subtitle={`${n.body}\n${fmtDateTime(n.at)}`}
          right={!n.seen && n.at > before ? <Badge label="Nuevo" /> : undefined} onPress={() => router.push(n.href as never)} />
      )) : <Empty icon="notifications-outline" title="Sin avisos" text="Aquí verás tus mensajes, rutinas, pagos y logros." />}
    </Screen>
  );
}
export default withRole('client', Notificaciones);
