import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Badge, Button, Card, Empty, Field, Header, Screen, ToggleRow } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { CardPaymentSettings } from '../../components/CardPayment';
import { MonthlyFeeCard } from '../../components/Membership';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import type { PriceItem } from '../../domain/models';
import { ENROLLMENT_FEE_CRC, formatCRC, parseCRC } from '../../domain/money';
import { colors, spacing, type } from '../../theme';

/** Precios de sesiones, paquetes y planes: los define el administrador. La app no propone ninguno. */
export default function Precios() {
  const me = useMe();
  const db = useDb();
  const [edit, setEdit] = useState<(Omit<PriceItem, 'amountCRC'> & { amount: string }) | null>(null);
  return (
    <Screen>
      <Header overline="CATÁLOGO · CRC" title="Precios" />
      <Card highlight>
        <Text style={type.overline}>INSCRIPCIÓN</Text>
        <Text style={{ color: colors.gold, fontSize: 28, fontWeight: '900' }}>{formatCRC(ENROLLMENT_FEE_CRC)}</Text>
        <Text style={type.small}>Tarifa fija de la marca.</Text>
      </Card>
      {api.MODE === 'remote' ? <MonthlyFeeCard /> : null}
      <CardPaymentSettings onSave={(p) => attempt(() => api.setPaymentInfo(me, p), 'Enlace de pago guardado')} />
      {edit ? (
        <Card>
          <Field label="Nombre" value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} placeholder="Ej.: Sesión personal, Paquete de sesiones…" />
          <Field label="Descripción" value={edit.description} onChangeText={(v) => setEdit({ ...edit, description: v })} multiline />
          <Field label="Importe (₡ CRC)" keyboardType="number-pad" value={edit.amount} onChangeText={(v) => setEdit({ ...edit, amount: v })}
            hint={parseCRC(edit.amount) != null ? formatCRC(parseCRC(edit.amount)!) : undefined} />
          <ToggleRow label="Activo" value={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
          <Button label="Guardar" onPress={async () => {
            const amountCRC = parseCRC(edit.amount);
            if (await attempt(async () => {
              if (amountCRC == null) throw new api.AppError('Importe no válido.');
              const { amount, ...rest } = edit;
              await api.upsertPrice(me, { ...rest, id: db.prices.some((p) => p.id === edit.id) ? edit.id : undefined, amountCRC });
            })) setEdit(null);
          }} />
          <Button variant="ghost" label="Cancelar" onPress={() => setEdit(null)} />
        </Card>
      ) : <Button icon="add" label="Añadir precio" onPress={() => setEdit({ id: 'new', name: '', description: '', amount: '', active: true })} style={{ marginBottom: spacing.md }} />}
      {db.prices.length ? db.prices.map((p) => (
        <Card key={p.id} onPress={() => setEdit({ ...p, amount: String(p.amountCRC) })}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={type.subtitle}>{p.name}</Text>
              <Text style={type.small}>{p.description}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={{ color: colors.gold, fontWeight: '800', fontSize: 18 }}>{formatCRC(p.amountCRC)}</Text>
              <Badge label={p.active ? 'Activo' : 'Inactivo'} tone={p.active ? 'success' : 'muted'} />
            </View>
          </View>
          <Button small variant="ghost" label="Eliminar" onPress={async () => { if (await confirm('Eliminar', `¿Eliminar ${p.name}?`, 'Eliminar', true)) attempt(() => api.deletePrice(me, p.id)); }} />
        </Card>
      )) : <Empty icon="pricetags-outline" title="Sin precios definidos" text="Define aquí los precios de sesiones, paquetes o planes cuando los establezcas." />}
    </Screen>
  );
}
