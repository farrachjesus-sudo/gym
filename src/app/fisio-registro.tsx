import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Field, Header, Screen } from '../components/ui';
import { attempt } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { type } from '../theme';

export default function FisioRegistro() {
  const { setUser } = useAuth();
  const [f, setF] = useState({ fullName: '', email: '', code: '', password: '' });
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <Header overline="FISIOTERAPEUTA" title="Crear mi cuenta" />
      <Card><Text style={type.small}>Escribe el correo y el código que te dio el entrenador de FARRACH PERFORMANCE. El código sirve una sola vez.</Text></Card>
      <Field label="Nombre completo" value={f.fullName} onChangeText={(v) => setF({ ...f, fullName: v })} />
      <Field label="Correo electrónico" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Código" value={f.code} onChangeText={(v) => setF({ ...f, code: v })} autoCapitalize="characters" hint="Ejemplo: ABCDE-23456" />
      <Field label="Contraseña" value={f.password} onChangeText={(v) => setF({ ...f, password: v })} secureTextEntry hint="Mínimo 10 caracteres, con letras y números." />
      <Button label="Crear mi cuenta" loading={busy} disabled={busy} onPress={async () => {
        setBusy(true);
        await attempt(async () => { setUser(await api.registerPhysio(f)); router.replace('/'); });
        setBusy(false);
      }} />
    </Screen>
  );
}
