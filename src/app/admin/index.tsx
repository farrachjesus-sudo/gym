import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { PendingPayments } from '../../components/PendingPayments';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Logo } from '../../components/brand';
import { Badge, Card, SectionTitle, Screen, Stat, type IconName } from '../../components/ui';
import { useMe } from '../../context/AuthContext';
import { useDb } from '../../data/store';
import { useNotices } from '../../hooks/useNotices';
import { formatCRC } from '../../domain/money';
import { seatsLeft } from '../../domain/rules';
import { colors, radius, spacing, type } from '../../theme';
import { fmtTime, greeting, sameDay } from '../../utils/dates';

const MENU: { label: string; icon: IconName; href: string }[] = [
  { label: 'Notificaciones', icon: 'notifications-outline', href: '/admin/notificaciones' },
  { label: 'Inscripciones', icon: 'document-text-outline', href: '/admin/inscripciones' },
  { label: 'Clientes', icon: 'people-outline', href: '/admin/clientes' },
  { label: 'Ranking del mes', icon: 'trophy-outline', href: '/admin/ranking' },
  { label: 'Pagos', icon: 'cash-outline', href: '/admin/pagos' },
  { label: 'Pagos en línea', icon: 'card-outline', href: '/admin/tarjetas' },
  { label: 'Sesiones y reservas', icon: 'calendar-outline', href: '/admin/sesiones' },
  { label: 'Rutinas', icon: 'list-outline', href: '/admin/rutinas' },
  { label: 'Ejercicios', icon: 'barbell-outline', href: '/admin/ejercicios' },
  { label: 'Videos de técnica', icon: 'videocam-outline', href: '/admin/videos' },
  { label: 'Instagram y Flow', icon: 'logo-instagram', href: '/admin/redes' },
  { label: 'Cronómetros', icon: 'timer-outline', href: '/admin/cronometros' },
  { label: 'Mensajes', icon: 'chatbubbles-outline', href: '/admin/mensajes' },
  { label: 'Fisioterapia', icon: 'medkit-outline', href: '/admin/fisioterapia' },
  { label: 'Contenidos', icon: 'newspaper-outline', href: '/admin/contenidos' },
  { label: 'Precios · Pagos', icon: 'pricetags-outline', href: '/admin/precios' },
  { label: 'Música', icon: 'musical-notes-outline', href: '/admin/musica' },
  { label: 'Ajustes', icon: 'settings-outline', href: '/admin/ajustes' },
];

export default function AdminHome() {
  const me = useMe();
  const db = useDb();
  const { unread: unseen } = useNotices();
  const clients = db.users.filter((u) => u.role === 'client');
  const active = clients.filter((c) => c.status === 'active').length;
  const pendingEnroll = db.enrollments.filter((e) => e.status === 'solicitada' || e.status === 'pendiente_pago').length;
  const paidToConfirm = db.enrollments.filter((e) => e.status === 'pagada').length;
  const toConfirm = db.payments.filter((p) => p.status === 'registrado').length;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const monthIncome = db.payments.filter((p) => p.status === 'confirmado' && new Date(p.paidAt) >= monthStart).reduce((s, p) => s + p.amountCRC, 0);
  const today = db.sessions.filter((s) => !s.cancelled && sameDay(new Date(s.startsAt), new Date())).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const unread = db.messages.filter((m) => m.toId === me.id && !m.readBy.includes(me.id)).length;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}>
        <View style={{ flex: 1 }}>
          <Text style={type.overline}>PANEL ADMINISTRATIVO</Text>
          <Text style={type.title}>{greeting()}, {me.name.split(' ')[0]}</Text>
        </View>
        <Pressable onPress={() => router.push('/admin/notificaciones')} accessibilityRole="button" accessibilityLabel={`Notificaciones${unseen ? `, ${unseen} nuevas` : ''}`} hitSlop={10} style={{ marginRight: spacing.md }}>
          <Ionicons name={unseen ? 'notifications' : 'notifications-outline'} size={26} color={unseen ? colors.gold : colors.white} />
          {unseen ? (
            <View style={{ position: 'absolute', right: -6, top: -6, backgroundColor: colors.gold, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.black }}>
              <Text style={{ fontSize: 10, fontWeight: '900', color: colors.black }}>{unseen > 99 ? '99+' : unseen}</Text>
            </View>
          ) : null}
        </Pressable>
        <Logo size={44} />
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md }}>
        <Stat label="Clientes activos" value={active} icon="people-outline" />
        <Stat label="Ingresos del mes" value={formatCRC(monthIncome)} icon="cash-outline" />
      </View>

      <PendingPayments />

      {(pendingEnroll || paidToConfirm || toConfirm || unread) ? (
        <Card highlight>
          <Text style={[type.overline, { marginBottom: spacing.sm }]}>REQUIERE TU ATENCIÓN</Text>
          {(db.paymentClaims ?? []).some((c) => c.status === 'pendiente') ? <Alert label={`${(db.paymentClaims ?? []).filter((c) => c.status === 'pendiente').length} aviso(s) del asistente: clientes que dicen que ya pagaron`} href="/admin" /> : null}
          {pendingEnroll ? <Alert label={`${pendingEnroll} inscripción(es) solicitadas o pendientes de pago`} href="/admin/inscripciones" /> : null}
          {toConfirm ? <Alert label={`${toConfirm} pago(s) registrados por confirmar`} href="/admin/pagos" /> : null}
          {paidToConfirm ? <Alert label={`${paidToConfirm} inscripción(es) pagadas: activa la cuenta`} href="/admin/inscripciones" /> : null}
          {unread ? <Alert label={`${unread} mensaje(s) sin leer`} href="/admin/mensajes" /> : null}
        </Card>
      ) : null}

      <SectionTitle overline="HOY" title="Sesiones" />
      {today.length ? today.map((s) => (
        <Card key={s.id} onPress={() => router.push(`/admin/sesion/${s.id}`)} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: colors.gold, fontWeight: '800', fontSize: 18, width: 64 }}>{fmtTime(s.startsAt)}</Text>
          <View style={{ flex: 1 }}><Text style={type.subtitle}>{s.title}</Text><Text style={type.small}>{s.location}</Text></View>
          <Badge label={`${seatsLeft(s, db.bookings)} libres`} />
        </Card>
      )) : <Text style={type.small}>No hay sesiones programadas hoy.</Text>}

      <SectionTitle overline="GESTIÓN" title="FARRACH PERFORMANCE" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {MENU.map((m) => (
          <Pressable key={m.href} onPress={() => router.push(m.href as any)}
            style={({ pressed }) => ({ width: '47.8%', padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.graphite, borderWidth: 1, borderColor: colors.border, gap: 10, opacity: pressed ? 0.8 : 1 })}>
            <Ionicons name={m.icon} size={24} color={colors.gold} />
            <Text style={{ color: colors.white, fontWeight: '700' }}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

function Alert({ label, href }: { label: string; href: string }) {
  return (
    <Pressable onPress={() => router.push(href as any)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8 }}>
      <Ionicons name="ellipse" size={8} color={colors.gold} />
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
    </Pressable>
  );
}
