import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Screen } from '../components/ui';
import { Tagline } from '../components/brand';
import { colors, spacing, type } from '../theme';

export default function Enviada() {
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: spacing.xxxl, gap: spacing.md }}>
        <Ionicons name="checkmark-circle-outline" size={84} color={colors.gold} />
        <Text style={[type.title, { textAlign: 'center' }]}>SOLICITUD ENVIADA</Text>
        <Text style={[type.body, { textAlign: 'center', color: '#DADADA' }]}>
          Gracias por dar el primer paso. Tu entrenador revisará tu solicitud y te contactará para coordinar el pago de la inscripción.
        </Text>
      </View>
      <Card style={{ marginTop: spacing.xl }}>
        <Text style={type.overline}>PRÓXIMOS PASOS</Text>
        {['Revisión de tu solicitud', 'Pago de la inscripción (₡2.000) y verificación', 'Confirmación y entrega de tu acceso privado'].map((t, i) => (
          <Text key={t} style={[type.body, { marginTop: 8 }]}>{i + 1}. {t}</Text>
        ))}
      </Card>
      <Button label="Volver al inicio" variant="outline" onPress={() => router.replace('/welcome')} />
      <View style={{ marginTop: spacing.xxl }}><Tagline /></View>
    </Screen>
  );
}
