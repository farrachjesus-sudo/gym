import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Logo, Tagline, Wordmark } from '../components/brand';
import { Button, Field, Header, Screen } from '../components/ui';
import { SocialButtons } from '../components/SocialButtons';
import { notify } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import { MODE, errorMessage } from '../data/api';
import { spacing, type } from '../theme';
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
      {VARIANT !== 'entrenador' ? <SocialButtons /> : null}
      <Field label={MODE === 'remote' && VARIANT !== 'entrenador' ? (Platform.OS === 'web' ? 'Usuario' : 'Usuario o correo') : 'Correo electrónico'}
        hint={Platform.OS === 'web' && VARIANT !== 'entrenador' ? '¿Aún no tienes usuario? Escribe el correo de tu cuenta.' : undefined} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="username" />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" onSubmitEditing={submit} />
      <Button label="Ingresar" loading={busy} onPress={submit} />
      {MODE === 'remote' && VARIANT !== 'entrenador' ? (
        <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
          <Button variant="ghost" label="Activar mi cuenta (primera vez)" onPress={() => router.push('/activar')} />
          <Button variant="ghost" label="Tengo un código para restablecer" onPress={() => router.push('/restablecer')} />
          <Button variant="ghost" label="Soy el fisioterapeuta · Tengo un código" onPress={() => router.push('/fisio-registro')} />
        </View>
      ) : null}
      <Text style={[type.small, { textAlign: 'center', marginTop: spacing.lg }]}>
        {VARIANT === 'entrenador'
          ? 'Solo para el administrador de FARRACH PERFORMANCE.'
          : MODE === 'remote'
          ? '¿Olvidaste tu contraseña? Pide a tu entrenador un código para restablecerla.'
          : '¿Olvidaste tu contraseña? Tu entrenador puede generarte una nueva contraseña temporal.'}
      </Text>
      {VARIANT === 'entrenador' ? (
        <Button variant="ghost" icon="play-circle-outline" label="Ver el video tutorial" style={{ marginTop: spacing.md }} onPress={() => router.push('/tutorial')} />
      ) : null}
      <View style={{ marginTop: spacing.xxxl }}><Tagline /></View>
    </Screen>
  );
}
