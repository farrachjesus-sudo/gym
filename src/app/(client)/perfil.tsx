import React from 'react';
import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Logo } from '../../components/brand';
import { Badge, Button, Card, ListRow, SectionTitle, Screen } from '../../components/ui';
import { InstagramRow } from '../../components/InstagramRow';
import { MusicPlayer } from '../../components/MusicPlayer';
import { confirm } from '../../components/feedback';
import { useAuth, useMe } from '../../context/AuthContext';
import { useDb } from '../../data/store';
import { MODALITY_LABEL } from '../../domain/models';
import { BRAND, PRIVACY_URL, spacing, type } from '../../theme';
import { fmtDate, fmtDue } from '../../utils/dates';

export default function Perfil() {
  const me = useMe();
  const { signOut } = useAuth();
  const db = useDb();
  const enrollment = db.enrollments.find((e) => e.userId === me.id);
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginVertical: spacing.lg, gap: 8 }}>
        <Logo size={84} />
        <Text style={type.title}>{me.name}</Text>
        <Text style={type.small}>{me.email} · {me.phone}</Text>
        <Badge label="Cuenta activa" tone="success" />
      </View>

      <Card>
        <Text style={type.overline}>MI PLAN</Text>
        <Text style={[type.body, { marginTop: 6 }]}>Modalidad: {me.profile ? MODALITY_LABEL[me.profile.modality] : '—'}</Text>
        <Text style={type.body}>Objetivo: {me.profile?.goal || '—'}</Text>
        <Text style={type.body}>Experiencia: {me.profile?.experience || '—'}</Text>
        {enrollment?.confirmationCode ? <Text style={[type.small, { marginTop: 8 }]}>Inscripción {enrollment.confirmationCode} · confirmada {enrollment.confirmedAt ? fmtDate(enrollment.confirmedAt) : ''}</Text> : null}
      </Card>

      <SectionTitle overline="REPRODUCTOR" title="Música y sonidos" />
      <MusicPlayer />

      <SectionTitle title="Cuenta" />
      <ListRow icon="chatbubbles-outline" title="Mi entrenador" subtitle="Mensajes y comunicación" onPress={() => router.push('/entrenador')} />
      {me.paidUntil ? <ListRow icon="calendar-number-outline" title="Mi mensualidad" subtitle={`Vence el ${fmtDue(me.paidUntil)}`} onPress={() => router.push('/mensualidad')} /> : null}
      <InstagramRow />
      <ListRow icon="play-circle-outline" title="Video tutorial" subtitle="Cómo usar la app, paso a paso." onPress={() => router.push('/tutorial')} />
        <ListRow icon="chatbubble-ellipses-outline" title="Asistente" subtitle="Tu pago y tu código de acceso" onPress={() => router.push('/asistente')} />
      <ListRow icon="lock-closed-outline" title="Cambiar contraseña" onPress={() => router.push('/cambiar-clave')} />
      <ListRow icon="shield-checkmark-outline" title="Política de privacidad" subtitle="Tus datos solo los ve tu entrenador." onPress={() => Linking.openURL(PRIVACY_URL)} />
      <ListRow icon="trash-outline" title="Eliminar mi cuenta" subtitle="Borra tu perfil y tus datos" onPress={() => router.push('/eliminar-cuenta')} />
      <Button variant="danger" label="Cerrar sesión" style={{ marginTop: spacing.xl }}
        onPress={async () => { if (await confirm('Cerrar sesión', '¿Deseas salir de tu cuenta?', 'Salir')) { await signOut(); router.replace('/welcome'); } }} />
      <Text style={[type.small, { textAlign: 'center', marginTop: spacing.xl }]}>{BRAND.slogan}</Text>
    </Screen>
  );
}
