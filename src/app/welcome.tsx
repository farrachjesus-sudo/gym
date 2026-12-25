import React from 'react';
import { Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { VARIANT } from '../data/variant';
import { MODE } from '../data/api';
import { FeedbackCard } from '../components/Feedback';
import { InstallHint } from '../components/InstallHint';
import { SinpeBadge } from '../components/SinpeBadge';
import { Hero, Logo, Tagline, Wordmark } from '../components/brand';
import { Button, Card, GoldRule, Screen } from '../components/ui';
import { BRAND, colors, spacing, type } from '../theme';
import { formatCRC, ENROLLMENT_FEE_CRC } from '../domain/money';

const PILLARS = [
  { t: 'BOXEO TÉCNICO', d: 'Guardia, golpes, defensa, desplazamientos, manoplas y saco.' },
  { t: 'FUERZA E HIPERTROFIA', d: 'Multiarticulares, barras y mancuernas con técnica segura.' },
  { t: 'PREPARACIÓN FÍSICA', d: 'Resistencia, velocidad, agilidad, coordinación y estabilidad.' },
  { t: 'FUNCIONAL', d: 'HIIT, circuitos, intervalos, movilidad y acondicionamiento.' },
];

export default function Welcome() {
  if (VARIANT === 'entrenador') return <Redirect href="/login" />;
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.xl, gap: spacing.md }}>
        <Logo size={170} />
        <Wordmark />
        <Tagline />
      </View>

      <InstallHint />

      <Hero slot="hero" height={240} overline="ENTRENAMIENTO PERSONAL BOUTIQUE" title="Más fuerte. Más ágil. Más capaz."
        subtitle="Usamos los fundamentos del boxeo y las ciencias del ejercicio para desarrollar tu mejor versión física." />

      <Text style={[type.body, { textAlign: 'center', fontStyle: 'italic', color: '#DADADA', marginBottom: spacing.lg }]}>
        “{BRAND.motto}”
      </Text>

      <Button label="Crear mi cuenta" icon="person-add-outline" onPress={() => router.push(MODE === 'remote' ? '/registro' : '/inscripcion')} />
      <Text style={[type.small, { textAlign: 'center', marginTop: 8 }]}>Inscripción {formatCRC(ENROLLMENT_FEE_CRC)} CRC</Text>
      <SinpeBadge compact />
      <Button label="Ya tengo cuenta · Ingresar" variant="outline" style={{ marginTop: spacing.md }} onPress={() => router.push('/login')} />
      {MODE === 'remote' ? (
        <Button label="Tengo un código · Activar mi cuenta" variant="ghost" style={{ marginTop: spacing.sm }} onPress={() => router.push('/activar')} />
      ) : null}
      <Button label="¿Cómo funciona? Ver el video" icon="play-circle-outline" variant="ghost" style={{ marginTop: spacing.sm }} onPress={() => router.push('/tutorial')} />

      <GoldRule />
      {PILLARS.map((p) => (
        <Card key={p.t}>
          <Text style={type.overline}>{p.t}</Text>
          <Text style={[type.small, { color: '#CFCFCF', marginTop: 4 }]}>{p.d}</Text>
        </Card>
      ))}
      <Card>
        <Text style={type.overline}>MODALIDADES</Text>
        <Text style={[type.body, { marginTop: 6 }]}>Entrenamiento personal 1:1 · Grupos reducidos (máximo 6 personas)</Text>
      </Card>
      <FeedbackCard />
      <Text style={[type.small, { textAlign: 'center', marginTop: spacing.lg, color: colors.textDim }]}>{BRAND.philosophy}</Text>
    </Screen>
  );
}
