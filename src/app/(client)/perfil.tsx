import { shownEmail } from '../../domain/rules';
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
import { BRAND, colors, PRIVACY_URL, spacing, type } from '../../theme';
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
        {me.username ? <Text style={{ color: colors.gold, fontWeight: '800', fontSize: 16 }}>@{me.username}{me.partnerUsername ? ` · @${me.partnerUsername}` : ''}</Text> : null}
        <Text style={type.small}>{[shownEmail(me.email), me.phone].filter(Boolean).join(' · ')}</Text>
        <Badge label="Cuenta activa" tone="success" />
      </View>

      <Card>
        <Text style={type.overline}>MI PLAN</Text>
        <Text style={[type.body, { marginTop: 6 }]}>Modalidad: {me.profile ? MODALITY_LABEL[me.profile.modality] : '—'}</Text>
        <Text style={type.body}>Objetivo: {me.profile?.goal || 'Cuéntaselo a tu entrenador'}</Text>
        <Text style={type.body}>Condición física: {me.profile?.experience || 'Cuéntasela a tu entrenador'}</Text>
        {enrollment?.confirmationCode ? <Text style={[type.small, { marginTop: 8 }]}>Código de acceso {enrollment.confirmationCode} · cuenta activada {enrollment.confirmedAt ? fmtDate(enrollment.confirmedAt) : ''}</Text> : null}
      </Card>

      <SectionTitle overline="REPRODUCTOR" title="Música y sonidos" />
      <MusicPlayer />

      <SectionTitle title="Cuenta" />
      <ListRow icon="chatbubbles-outline" title="Mi entrenador" subtitle="Mensajes y comunicación" onPress={() => router.push('/entrenador')} />
      <ListRow icon="notifications-outline" title="Notificaciones" subtitle="Racha, sesiones, mensajes y pagos" onPress={() => router.push('/notificaciones')} />
      <ListRow icon="medkit-outline" title="Fisioterapia" subtitle="Cuenta una molestia y te responden" onPress={() => router.push('/fisioterapia')} />
      {me.paidUntil ? <ListRow icon="calendar-number-outline" title="Mi mensualidad" subtitle={`Vence el ${fmtDue(me.paidUntil)}`} onPress={() => router.push('/mensualidad')} /> : null}
      <InstagramRow />
      <ListRow icon="play-circle-outline" title="Video tutorial" subtitle="Cómo usar la app, paso a paso." onPress={() => router.push('/tutorial')} />
      <ListRow icon="chatbubble-ellipses-outline" title="Asistente" subtitle="Tu pago y tu código de acceso" onPress={() => router.push('/asistente')} />
      <ListRow icon="lock-closed-outline" title="Cambiar contraseña" onPress={() => router.push('/cambiar-clave')} />
      <ListRow icon="shield-checkmark-outline" title="Política de privacidad" subtitle="Quién ve tus datos y cómo borrarlos" onPress={() => Linking.openURL(PRIVACY_URL)} />
      <ListRow icon="trash-outline" title="Eliminar mi cuenta" subtitle="Borra tu perfil y tus datos" onPress={() => router.push('/eliminar-cuenta')} />
      <Button variant="danger" label="Cerrar sesión · Cambiar de cuenta" style={{ marginTop: spacing.xl }}
        onPress={async () => { if (await confirm('Cerrar sesión', `Estás en la cuenta de ${me.name}${me.username ? ` (@${me.username})` : ''}. ¿Quieres salir?`, 'Salir')) { await signOut(); router.replace('/welcome'); } }} />
      <Text style={[type.small, { textAlign: 'center', marginTop: spacing.xl }]}>{BRAND.slogan}</Text>
    </Screen>
  );
}
