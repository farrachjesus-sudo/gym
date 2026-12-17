import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Header, Screen, Segmented } from '../components/ui';
import { InlineVideo } from '../components/VideoCard';
import { CLIENT_TUTORIAL, COACH_TUTORIAL } from '../data/tutorial';
import { VARIANT } from '../data/variant';
import { colors, spacing, type } from '../theme';

const VIDEOS = {
  cliente: require('../../assets/videos/tutorial-cliente.mp4'),
  entrenador: require('../../assets/videos/tutorial-entrenador.mp4'),
} as const;

/** Video tutorial de la app (pantalla pública: se puede ver antes de inscribirse). */
export default function Tutorial() {
  const [which, setWhich] = useState<'cliente' | 'entrenador'>(VARIANT === 'entrenador' ? 'entrenador' : 'cliente');
  const steps = which === 'cliente' ? CLIENT_TUTORIAL : COACH_TUTORIAL;
  return (
    <Screen>
      <Header overline="VIDEO EXPLICATIVO" title={which === 'cliente' ? 'Cómo usar la app' : 'Cómo administrar'} />
      {VARIANT === 'completa' ? (
        <Segmented value={which} onChange={setWhich} options={[{ value: 'cliente', label: 'Clientes' }, { value: 'entrenador', label: 'Entrenador' }]} />
      ) : null}
      <View style={{ alignSelf: 'center', width: '82%', marginBottom: spacing.lg }}>
        <InlineVideo key={which} source={VIDEOS[which]} aspect={9 / 16} />
      </View>
      <Text style={[type.overline, { marginBottom: spacing.sm }]}>PASO A PASO</Text>
      {steps.map((s, i) => (
        <Card key={s.title}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Text style={{ color: colors.gold, fontWeight: '900', fontSize: 18, width: 26 }}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={type.subtitle}>{s.title}</Text>
              <Text style={[type.small, { marginTop: 4 }]}>{s.text}</Text>
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
