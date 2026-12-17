import React from 'react';
import { Linking, Text, View } from 'react-native';
import { Button, Card } from './ui';
import { BRAND, spacing, type } from '../theme';

const WHATSAPP = `https://wa.me/${BRAND.feedbackPhoneE164.replace('+', '')}?text=${encodeURIComponent('Hola, tengo un comentario sobre la app FARRACH PERFORMANCE: ')}`;

/** Contacto para comentarios y sugerencias. */
export function FeedbackCard() {
  return (
    <Card>
      <Text style={type.overline}>COMENTARIOS Y SUGERENCIAS</Text>
      <Text style={[type.title, { marginTop: 4 }]}>{BRAND.feedbackPhone}</Text>
      <Text style={[type.small, { marginBottom: spacing.md }]}>Tu opinión nos ayuda a mejorar. Escríbenos o llámanos.</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button small style={{ flex: 1 }} icon="logo-whatsapp" label="WhatsApp" onPress={() => Linking.openURL(WHATSAPP)} />
        <Button small style={{ flex: 1 }} variant="outline" icon="call-outline" label="Llamar" onPress={() => Linking.openURL(`tel:${BRAND.feedbackPhoneE164}`)} />
      </View>
    </Card>
  );
}
