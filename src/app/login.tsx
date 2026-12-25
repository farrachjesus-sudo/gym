import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Logo, Tagline, Wordmark } from '../components/brand';
import { Button, Field, Header, Screen } from '../components/ui';
import { notify } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import { MODE, errorMessage } from '../data/api';
import { BRAND, spacing, type } from '../theme';
import { VARIANT } from '../data/variant';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    // Cede un fotograma para que se vea el indicador (el hash es intensivo a propósito).
    await new Promise((r) => setTimeout(r, 30));
    try {
      await signIn(email, password);
      router.replace('/');
    } catch (e) {
      notify('No se pudo ingresar', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="" back={VARIANT !== 'entrenador'} />
      <View style={{ alignItems: 'center', gap: spacing.md, marginBottom: spacing.xxl }}>
        <Logo size={140} />
        <Wordmark compact />
      </View>
      <Text style={[type.title, { marginBottom: spacing.lg }]}>{VARIANT === 'entrenador' ? 'Panel del entrenador' : 'Ingresar'}</Text>
      <Field label="Correo electrónico" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" onSubmitEditing={submit} />
      <Button label="Ingresar" loading={busy} onPress={submit} />
      {MODE === 'remote' && VARIANT !== 'entrenador' ? (
        <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
          <Button variant="ghost" label="Activar mi cuenta (primera vez)" onPress={() => router.push('/activar')} />
          <Button variant="ghost" label="Tengo un código para restablecer" onPress={() => router.push('/restablecer')} />
        </View>
      ) : null}
      <Text style={[type.small, { textAlign: 'center', marginTop: spacing.lg }]}>
        {VARIANT === 'entrenador'
          ? 'Solo para el administrador de FARRACH PERFORMANCE.'
          : MODE === 'remote'
          ? '¿Olvidaste tu contraseña? Pide a tu entrenador un código para restablecerla.'
          : '¿Olvidaste tu contraseña? Tu entrenador puede generarte una nueva contraseña temporal.'}{'\n'}Comentarios: {BRAND.feedbackPhone}
      </Text>
      {VARIANT === 'entrenador' ? (
        <Button variant="ghost" icon="play-circle-outline" label="Ver el video tutorial" style={{ marginTop: spacing.md }} onPress={() => router.push('/tutorial')} />
      ) : null}
      <View style={{ marginTop: spacing.xxxl }}><Tagline /></View>
    </Screen>
  );
}
