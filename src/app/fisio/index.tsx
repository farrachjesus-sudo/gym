import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Logo } from '../../components/brand';
import { withRole } from '../../components/guards';
import { Badge, Button, Card, Empty, ListRow, Screen, SectionTitle } from '../../components/ui';
import { useAuth, useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { spacing, type } from '../../theme';
import { fmtDateTime } from '../../utils/dates';

/** Área del fisioterapeuta: solo las conversaciones de los clientes que le escribieron. */
function FisioInicio() {
  const me = useMe();
  const { signOut } = useAuth();
  const [list, setList] = useState<api.PhysioThread[] | null>(null);
  const load = useCallback(() => { api.physioThreads().then(setList).catch(() => setList((l) => l ?? [])); }, []);
  useFocusEffect(load);
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg }}>
        <Logo size={96} />
        <Text style={type.overline}>FISIOTERAPIA</Text>
        <Text style={type.title}>{me.name}</Text>
      </View>
      <Card><Text style={type.small}>Aquí ves solo lo que los clientes te cuentan y su nombre. Es información de salud: no la compartas fuera de la app.</Text></Card>
      <SectionTitle title="Conversaciones" />
      {list?.length ? list.map((t) => (
        <ListRow key={t.clientId} icon="person-outline" title={t.name} subtitle={`${fmtDateTime(t.lastAt)} · ${t.lastBody.replace(/\n/g, ' · ')}`} right={t.unread ? <Badge label={`${t.unread} sin leer`} /> : undefined}
          onPress={() => router.push({ pathname: '/fisio/[id]', params: { id: t.clientId, nombre: t.name } })} />
      )) : <Empty icon="chatbubbles-outline" title={list ? 'Sin conversaciones' : 'Cargando…'} text={list ? 'Aparecerán cuando un cliente escriba en Fisioterapia.' : undefined} />}
      <Button variant="ghost" label="Cambiar contraseña" onPress={() => router.push('/cambiar-clave')} />
      <Button variant="ghost" label="Cerrar sesión" onPress={async () => { await signOut(); router.replace('/welcome'); }} />
      <Button variant="ghost" label="Eliminar mi cuenta" onPress={() => router.push('/eliminar-cuenta')} />
    </Screen>
  );
}
export default withRole('physio', FisioInicio);
