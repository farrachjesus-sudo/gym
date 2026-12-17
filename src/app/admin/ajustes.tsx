import React from 'react';
import { Linking, Share, Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Header, ListRow, Screen, SectionTitle } from '../../components/ui';
import { confirm } from '../../components/feedback';
import { useAuth, useMe } from '../../context/AuthContext';
import { exportJson } from '../../data/store';
import { MODE } from '../../data/api';
import { BACKEND_HOST } from '../../data/backend';
import { BRAND, PRIVACY_URL, spacing, type } from '../../theme';

export default function Ajustes() {
  const me = useMe();
  const { signOut } = useAuth();
  return (
    <Screen>
      <Header overline="ADMINISTRADOR PRINCIPAL" title="Ajustes" />
      <Card>
        <Text style={type.subtitle}>{me.name}</Text>
        <Text style={type.small}>{me.email}</Text>
      </Card>
      <ListRow icon="play-circle-outline" title="Video tutorial" subtitle="Cómo administrar con la app, paso a paso." onPress={() => router.push('/tutorial')} />
      <ListRow icon="lock-closed-outline" title="Cambiar contraseña" onPress={() => router.push('/cambiar-clave')} />
      <ListRow icon="musical-notes-outline" title="Música y sonidos" onPress={() => router.push('/musica')} />
      <ListRow icon="timer-outline" title="Probar cronómetro" onPress={() => router.push('/cronometro')} />
      <ListRow icon="download-outline" title="Exportar copia de seguridad" subtitle="Comparte un archivo JSON con todos los datos. Guárdalo en un lugar privado."
        onPress={async () => { if (await confirm('Copia de seguridad', 'Contiene datos personales de clientes. Compártela solo con un destino privado.', 'Continuar')) Share.share({ message: exportJson() }); }} />
      <ListRow icon="shield-checkmark-outline" title="Política de privacidad" onPress={() => Linking.openURL(PRIVACY_URL)} />
      <ListRow icon="trash-outline" title="Eliminar cuenta y todos los datos" onPress={() => router.push('/eliminar-cuenta')} />
      <SectionTitle title="Datos y seguridad" />
      <Card>
        <Text style={type.small}>
          {MODE === 'remote'
            ? `Modo en línea: los datos se guardan en el servidor (${BACKEND_HOST}) y cada cliente usa la app en su propio teléfono. El servidor aplica las reglas: solo tú administras, cada cliente ve únicamente sus datos y una inscripción solo queda pagada con un pago confirmado.`
            : 'Modo local: los datos se guardan en el almacenamiento privado de la app en este dispositivo (no accesible para otras apps). Las contraseñas se almacenan con PBKDF2-SHA256 y sal aleatoria; tras 5 intentos fallidos la cuenta se bloquea 15 minutos. Para que cada cliente use la app en su teléfono, conecta el servidor descrito en docs/BACKEND.md.'}
        </Text>
      </Card>
      <Button variant="danger" label="Cerrar sesión" style={{ marginTop: spacing.xl }}
        onPress={async () => { if (await confirm('Cerrar sesión', '¿Salir del panel?', 'Salir')) { await signOut(); router.replace('/welcome'); } }} />
      <Text style={[type.small, { textAlign: 'center', marginTop: spacing.xl }]}>{BRAND.name} · {BRAND.slogan}</Text>
    </Screen>
  );
}
