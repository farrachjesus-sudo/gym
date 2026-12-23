import React from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CardPaymentCard } from '../components/CardPayment';
import { enrollmentReference } from '../domain/rules';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Screen } from '../components/ui';
import { Tagline } from '../components/brand';
import { colors, spacing, type } from '../theme';

export default function Enviada() {
  const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
  const reference = id ? enrollmentReference(String(id)) : '';
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: spacing.xxxl, gap: spacing.md }}>
        <Ionicons name="checkmark-circle-outline" size={84} color={colors.gold} />
        <Text style={[type.title, { textAlign: 'center' }]}>SOLICITUD ENVIADA</Text>
        <Text style={[type.body, { textAlign: 'center', color: '#DADADA' }]}>
          Gracias por dar el primer paso. Paga la inscripción y tu entrenador confirmará tu acceso.
        </Text>
      </View>
      <View style={{ marginTop: spacing.xl }}>{reference ? <CardPaymentCard reference={reference} enrollmentId={id ? String(id) : undefined} name={name ? String(name) : undefined} /> : null}</View>
      <Card>
        <Text style={type.overline}>PRÓXIMOS PASOS</Text>
        {['Pago de la inscripción (₡2.500) por SINPE Móvil', 'Tu entrenador verifica el pago y confirma tu inscripción', 'Recibes tu código de acceso privado'].map((t, i) => (
          <Text key={t} style={[type.body, { marginTop: 8 }]}>{i + 1}. {t}</Text>
        ))}
      </Card>
      <Button label="Volver al inicio" variant="outline" onPress={() => router.replace('/welcome')} />
      <View style={{ marginTop: spacing.xxl }}><Tagline /></View>
    </Screen>
  );
}
