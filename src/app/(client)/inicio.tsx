import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Hero, Logo } from '../../components/brand';
import { Button, Card, Empty, SectionTitle, Screen, Stat, type IconName } from '../../components/ui';
import { useMe } from '../../context/AuthContext';
import { scoped } from '../../data/api';
import { useDb } from '../../data/store';
import { AREA_LABEL } from '../../domain/models';
import { colors, radius, spacing, type } from '../../theme';
import { fmtDateTime, greeting } from '../../utils/dates';
import { useNow } from '../../hooks/useNow';
import { DueSoonBanner } from '../../components/Membership';
import { StreakCard } from '../../components/StreakCard';
import { useClientNotices } from '../../hooks/useClientNotices';
import { Podium } from '../../components/Podium';

const SHORTCUTS: { label: string; icon: IconName; href: string }[] = [
  { label: 'Mis rutinas', icon: 'list-outline', href: '/rutinas' },
  { label: 'Boxeo', icon: 'hand-left-outline', href: '/area/boxeo' },
  { label: 'Fuerza', icon: 'barbell-outline', href: '/area/fuerza' },
  { label: 'Preparación', icon: 'pulse-outline', href: '/area/preparacion' },
  { label: 'Funcional', icon: 'flash-outline', href: '/area/funcional' },
  { label: 'Mi entrenador', icon: 'chatbubbles-outline', href: '/entrenador' },
  { label: 'Fisioterapia', icon: 'medkit-outline', href: '/fisioterapia' },
  { label: 'Aprende', icon: 'school-outline', href: '/aprende' },
  { label: 'Mi mensualidad', icon: 'card-outline', href: '/mensualidad' },
];

export default function Inicio() {
  const me = useMe();
  const db = useDb();
  const now = useNow();
  const nextBooking = scoped.bookings(db, me)
    .filter((b) => b.status === 'reservada')
    .map((b) => ({ b, s: db.sessions.find((s) => s.id === b.sessionId)! }))
    .filter((x) => x.s && !x.s.cancelled && new Date(x.s.startsAt).getTime() > now)
    .sort((a, b) => a.s.startsAt.localeCompare(b.s.startsAt))[0];
  const routines = scoped.routines(db, me);
  const logs = scoped.logs(db, me);
  const { unread } = useClientNotices(me);
  const weekAgo = now - 7 * 86400000;
  const thisWeek = logs.filter((l) => l.completed && new Date(l.date).getTime() > weekAgo).length;
  const posts = scoped.posts(db, me).slice(0, 2);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}>
        <View style={{ flex: 1 }}>
          <Text style={type.overline}>{greeting().toUpperCase()}</Text>
          <Text style={type.title}>{me.name.split(' ')[0]}</Text>
          {me.username ? <Text style={type.small} onPress={() => router.push('/perfil')}>@{me.username} · ¿No eres tú?</Text> : null}
        </View>
        <Pressable onPress={() => router.push('/notificaciones')} accessibilityRole="button" accessibilityLabel="Notificaciones" style={{ marginRight: spacing.md }}>
          <Ionicons name="notifications-outline" size={24} color={colors.white} />
          {unread ? <View style={{ position: 'absolute', right: -4, top: -4, backgroundColor: colors.gold, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 10, fontWeight: '900' }}>{unread}</Text></View> : null}
        </Pressable>
        <Logo size={40} />
      </View>

      <DueSoonBanner />
      <Hero slot="hero" height={210} overline="TU PRÓXIMA SESIÓN" title={nextBooking ? nextBooking.s.title : 'Sin reservas'}
        subtitle={nextBooking ? `${fmtDateTime(nextBooking.s.startsAt)} · ${nextBooking.s.location || 'FARRACH PERFORMANCE'}` : 'Reserva tu próximo entrenamiento en el calendario.'}>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
          <Button small label="Cronómetro" icon="timer-outline" onPress={() => router.push('/cronometro')} />
          <Button small variant="outline" label="Calendario" onPress={() => router.push('/calendario')} />
        </View>
      </Hero>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Stat label="Esta semana" value={thisWeek} icon="calendar-outline" />
        <Stat label="Entrenos" value={logs.filter((l) => l.completed).length} icon="checkmark-done-outline" />
        <Stat label="Rutinas" value={routines.length} icon="list-outline" />
      </View>

      <View style={{ marginTop: spacing.md }}><StreakCard clientId={me.id} /></View>
      <Podium />

      <SectionTitle overline="EXPLORA" title="Tu entrenamiento" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {SHORTCUTS.map((s) => (
          <Pressable key={s.href} onPress={() => router.push(s.href as any)}
            style={({ pressed }) => ({ width: '30.5%', aspectRatio: 1, borderRadius: radius.lg, backgroundColor: colors.graphite, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.8 : 1 })}>
            <Ionicons name={s.icon} size={26} color={colors.gold} />
            <Text style={{ color: colors.white, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle overline="ASIGNADAS POR TU COACH" title="Rutinas" />
      {routines.length ? routines.slice(0, 3).map((r) => (
        <Card key={r.id} onPress={() => router.push(`/rutina/${r.id}`)}>
          <Text style={type.overline}>{AREA_LABEL[r.area].toUpperCase()}</Text>
          <Text style={[type.subtitle, { marginTop: 4 }]}>{r.name}</Text>
          <Text style={type.small}>{r.items.length} ejercicios · {r.description}</Text>
        </Card>
      )) : <Card><Empty icon="barbell-outline" title="¿Qué quieres practicar?" text="Elige boxeo, piernas, brazos y más, mientras tu entrenador prepara tu rutina." /><Button label="Elegir mi rutina" icon="flash-outline" onPress={() => router.push('/entrenamiento')} /></Card>}

      {posts.length ? <SectionTitle overline="NOVEDADES" title="De tu entrenador" /> : null}
      {posts.map((p) => (
        <Card key={p.id}><Text style={type.subtitle}>{p.title}</Text><Text style={[type.small, { marginTop: 4, color: '#DADADA' }]}>{p.body}</Text></Card>
      ))}
    </Screen>
  );
}
