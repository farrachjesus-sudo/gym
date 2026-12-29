import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Chip, Empty, Field, Header, ListRow, Screen } from '../../components/ui';
import { MembershipBadge } from '../../components/Membership';
import { membership, shownEmail } from '../../domain/rules';
import { useNow } from '../../hooks/useNow';
import { useDb } from '../../data/store';
import { MODALITY_LABEL, type AccountStatus } from '../../domain/models';
import { spacing } from '../../theme';

type Filter = AccountStatus | 'all' | 'vencida' | 'por_vencer';
const LABEL: Record<AccountStatus, string> = { active: 'Activa', suspended: 'Suspendida', pending: 'Pendiente de pago' };

export default function Clientes() {
  const db = useDb();
  const [q, setQ] = useState('');
  const now = useNow();
  const [st, setSt] = useState<Filter>('all');
  const list = db.users
    .filter((u) => u.role === 'client' && (st === 'all' || (st === 'vencida' || st === 'por_vencer' ? u.status === 'active' && membership(u.paidUntil, now).state === st : u.status === st)))
    .filter((u) => !q || `${u.name} ${u.username ?? ''} ${u.partnerUsername ?? ''} ${u.email} ${u.phone}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen>
      <Header overline="GESTIÓN" title="Clientes" />
      <Field label="Buscar" value={q} onChangeText={setQ} placeholder="Nombre, correo o teléfono" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        {(['all', 'active', 'por_vencer', 'vencida', 'pending', 'suspended'] as const).map((s) => <Chip key={s} label={s === 'all' ? 'Todos' : s === 'vencida' ? 'Mes vencido' : s === 'por_vencer' ? 'Por vencer' : LABEL[s]} active={st === s} onPress={() => setSt(s)} />)}
      </ScrollView>
      <Button variant="outline" icon="person-add-outline" label="Registrar cliente" onPress={() => router.push('/admin/registrar')} style={{ marginBottom: spacing.md }} />
      {list.length ? list.map((u) => (
        <ListRow key={u.id} icon="person-outline" title={u.name} subtitle={`${u.username ? `@${u.username}${u.partnerUsername ? ` · @${u.partnerUsername} (2 personas)` : ''} · ` : ''}${shownEmail(u.email) ? `${shownEmail(u.email)} · ` : ''}${u.profile ? MODALITY_LABEL[u.profile.modality] : ''}`}
          right={u.status === 'active' && u.paidUntil ? <MembershipBadge paidUntil={u.paidUntil} /> : <View><Badge label={LABEL[u.status]} tone={u.status === 'active' ? 'success' : u.status === 'pending' ? 'warning' : 'danger'} /></View>}
          onPress={() => router.push(`/admin/cliente/${u.id}`)} />
      )) : <Empty icon="people-outline" title="Sin clientes" text="Los clientes aparecen cuando crean su cuenta." />}
    </Screen>
  );
}
