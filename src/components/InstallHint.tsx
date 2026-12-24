import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card } from './ui';
import { colors, spacing, type } from '../theme';

/** En iPhone/iPad (Safari) explica cómo instalar la app web en la pantalla de inicio. En el resto no aparece. */
export function InstallHint() {
  const [hidden, setHidden] = useState(false);
  if (Platform.OS !== 'web' || hidden || typeof navigator === 'undefined') return null;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = (navigator as Navigator & { standalone?: boolean }).standalone === true
    || (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches);
  if (!ios || installed) return null;
  return (
    <Card highlight>
      <Text style={type.overline}>INSTALA LA APP EN TU IPHONE</Text>
      {[
        ['share-outline', 'Toca el botón Compartir (el cuadrado con la flecha) en la barra de Safari.'],
        ['add-circle-outline', 'Elige «Agregar a inicio» y toca «Agregar».'],
        ['phone-portrait-outline', 'Abre FARRACH desde tu pantalla de inicio, como cualquier app.'],
      ].map(([icon, t]) => (
        <View key={t} style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, alignItems: 'center' }}>
          <Ionicons name={icon as 'share-outline'} size={22} color={colors.gold} />
          <Text style={[type.body, { flex: 1 }]}>{t}</Text>
        </View>
      ))}
      <Button small variant="ghost" label="Ahora no" onPress={() => setHidden(true)} style={{ marginTop: spacing.sm }} />
    </Card>
  );
}
