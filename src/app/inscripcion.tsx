import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Hero, Logo } from '../components/brand';
import { Button, Card, Field, Header, Screen, Segmented } from '../components/ui';
import { attempt } from '../components/feedback';
import * as api from '../data/api';
import type { Modality } from '../domain/models';
import { ENROLLMENT_FEE_CRC, formatCRC } from '../domain/money';
import { colors, spacing, type } from '../theme';

const EXPERIENCE = ['Ninguna', 'Principiante', 'Intermedia', 'Avanzada'];

/** Con servidor, el cliente crea su propia cuenta (/registro). Este formulario solo se usa en el modo local. */
export default function Inscripcion() {
  return api.MODE === 'remote' ? <Redirect href="/registro" /> : <Formulario />;
}

function Formulario() {
  const [step, setStep] = useState<'intro' | 'form'>('intro');
  const [f, setF] = useState<api.EnrollmentForm>({
    fullName: '', email: '', phone: '', goal: '', experience: 'Principiante', modality: 'personal', relevantInfo: '', consentGiven: false,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof api.EnrollmentForm>(k: K, v: api.EnrollmentForm[K]) => setF((s) => ({ ...s, [k]: v }));

  if (step === 'intro') {
    return (
      <Screen>
        <Header title="" back />
        <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
          <Logo size={96} />
          <Text style={[type.overline, { marginTop: spacing.md }]}>FARRACH PERFORMANCE</Text>
          <Text style={[type.display, { textAlign: 'center', marginTop: 6 }]}>COMIENZA TU{'\n'}ENTRENAMIENTO</Text>
        </View>
        <Hero slot="enrollment" height={200}>
          <View style={{ alignItems: 'center' }}>
            <Text style={[type.overline, { color: colors.white }]}>INSCRIPCIÓN</Text>
            <Text style={{ color: colors.gold, fontSize: 64, fontWeight: '900', letterSpacing: 1 }}>{formatCRC(ENROLLMENT_FEE_CRC)}</Text>
            <Text style={[type.small, { color: '#CFCFCF' }]}>Colones costarricenses (CRC) · pago único</Text>
          </View>
        </Hero>
        <Text style={[type.body, { textAlign: 'center', fontSize: 17, marginBottom: spacing.xl }]}>
          Da el primer paso hacia una preparación física más inteligente.
        </Text>
        <Button label="Solicitar inscripción" icon="arrow-forward" onPress={() => setStep('form')} />
        <Card style={{ marginTop: spacing.xl }}>
          {['Valoración de tu objetivo y experiencia', 'Plan adaptado a ti: boxeo, fuerza, preparación y funcional', 'Acceso a tu área privada y seguimiento del progreso'].map((t) => (
            <View key={t} style={{ flexDirection: 'row', gap: 10, marginVertical: 5 }}>
              <Ionicons name="checkmark-circle" size={18} color={colors.gold} />
              <Text style={[type.small, { color: '#DADADA', flex: 1 }]}>{t}</Text>
            </View>
          ))}
          <Text style={[type.small, { marginTop: spacing.md }]}>
            El pago se coordina directamente con tu entrenador. Tu inscripción queda confirmada cuando el pago ha sido verificado.
          </Text>
        </Card>
      </Screen>
    );
  }

  const submit = async () => {
    setBusy(true);
    let id = '';
    const ok = await attempt(async () => { id = (await api.submitEnrollment(f)).id; });
    setBusy(false);
    if (ok) router.replace({ pathname: '/inscripcion-enviada', params: { id, name: f.fullName.trim().split(/\s+/)[0] ?? '' } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Header overline="INSCRIPCIÓN · ₡2.500" title="Tus datos" />
        <Field label="Nombre completo" value={f.fullName} onChangeText={(v) => set('fullName', v)} autoComplete="name" textContentType="name" />
        <Field label="Correo electrónico" value={f.email} onChangeText={(v) => set('email', v)} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label="Teléfono" value={f.phone} onChangeText={(v) => set('phone', v)} keyboardType="phone-pad" placeholder="8888-8888" autoComplete="tel" />
        <Field label="Objetivo deportivo" value={f.goal} onChangeText={(v) => set('goal', v)} multiline placeholder="Ej.: mejorar mi condición, aprender boxeo, ganar fuerza…" />
        <Segmented label="Experiencia previa" value={f.experience} onChange={(v) => set('experience', v)} options={EXPERIENCE.map((e) => ({ value: e, label: e }))} />
        <Segmented<Modality> label="Modalidad de entrenamiento" value={f.modality} onChange={(v) => set('modality', v)}
          options={[{ value: 'personal', label: 'Personal 1:1' }, { value: 'grupo', label: 'Grupo (máx. 6)' }]} />
        <Field label="Información relevante (opcional)" value={f.relevantInfo} onChangeText={(v) => set('relevantInfo', v)} multiline
          hint="Lesiones, condiciones de salud, medicación o preferencias que ayuden a personalizar y cuidar tu entrenamiento." />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: f.consentGiven }} onPress={() => set('consentGiven', !f.consentGiven)}
          style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: spacing.md }}>
          <Ionicons name={f.consentGiven ? 'checkbox' : 'square-outline'} size={22} color={colors.gold} />
          <Text style={[type.small, { flex: 1, color: '#DADADA' }]}>
            Doy mi consentimiento para que FARRACH PERFORMANCE almacene y use esta información exclusivamente para personalizar mi entrenamiento y mi seguridad. Puedo solicitar su modificación o eliminación en cualquier momento (Ley N.º 8968 de Costa Rica). Política de privacidad: farrachjesus-sudo/gym · docs/PRIVACIDAD.md.
          </Text>
        </Pressable>
        <Button label="Enviar solicitud" icon="send" loading={busy} onPress={submit} />
        <Text style={[type.small, { textAlign: 'center', marginTop: spacing.md }]}>
          Enviar la solicitud no implica ningún cobro. El pago de la inscripción ({formatCRC(ENROLLMENT_FEE_CRC)}) se verifica con tu entrenador.
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}
