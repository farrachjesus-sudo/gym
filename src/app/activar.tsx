import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Logo, Wordmark } from '../components/brand';
import { Button, Card, Field, Header, Screen } from '../components/ui';
import { attempt } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { spacing, type } from '../theme';

/** Modo en línea: el cliente crea su contraseña con el código que le dio su entrenador al confirmar la inscripción. */
export default function Activar() {
  const { setUser } = useAuth();
  const [f, setF] = useState({ email: '', code: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    await attempt(async () => {
      if (f.password !== f.confirm) throw new api.AppError('Las contraseñas no coinciden.');
      const u = await api.activateAccount(f.email, f.code, f.password);
      setUser(u);
      router.replace('/');
    });
    setBusy(false);
  };

  return (
    <Screen>
      <Header title="" />
      <View style={{ alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl }}>
        <Logo size={132} />
        <Wordmark compact />
      </View>
      <Text style={type.overline}>BIENVENIDO</Text>
      <Text style={[type.title, { marginBottom: spacing.sm }]}>Activar mi cuenta</Text>
      <Card>
        <Text style={type.small}>
          Cuando tu entrenador confirma el pago de tu inscripción, te entrega un código de activación. Escribe el mismo correo de tu solicitud, el código y crea tu contraseña.
        </Text>
      </Card>
      <Field label="Correo electrónico" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Código de activación" value={f.code} onChangeText={(v) => setF({ ...f, code: v })} autoCapitalize="characters" hint="Ejemplo: ABCDE-23456" />
      <Field label="Contraseña nueva" value={f.password} onChangeText={(v) => setF({ ...f, password: v })} secureTextEntry hint="Mínimo 10 caracteres, con letras y números." />
      <Field label="Confirmar contraseña" value={f.confirm} onChangeText={(v) => setF({ ...f, confirm: v })} secureTextEntry />
      <Button label="Activar mi cuenta" loading={busy} onPress={submit} />
    </Screen>
  );
}
