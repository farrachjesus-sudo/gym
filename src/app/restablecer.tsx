import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Field, Header, Screen } from '../components/ui';
import { attempt, notify } from '../components/feedback';
import * as api from '../data/api';
import { spacing, type } from '../theme';

/** Modo en línea: nueva contraseña con el código de 24 horas que genera el entrenador. */
export default function Restablecer() {
  const [f, setF] = useState({ email: '', code: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    await attempt(async () => {
      if (f.password !== f.confirm) throw new api.AppError('Las contraseñas no coinciden.');
      await api.redeemResetCode(f.email, f.code, f.password);
      notify('Contraseña actualizada', 'Ya puedes ingresar con tu nueva contraseña.');
      router.replace('/login');
    });
    setBusy(false);
  };

  return (
    <Screen>
      <Header overline="SEGURIDAD" title="Restablecer contraseña" />
      <Card>
        <Text style={type.small}>Pide a tu entrenador un código para restablecer la contraseña. Vence en 24 horas y sirve una sola vez.</Text>
      </Card>
      <Field label="Usuario o correo" hint="Si creaste tu cuenta con un correo, escribe el correo. Si son dos, el usuario de la primera persona." value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Código" value={f.code} onChangeText={(v) => setF({ ...f, code: v })} autoCapitalize="characters" />
      <Field label="Contraseña nueva" value={f.password} onChangeText={(v) => setF({ ...f, password: v })} secureTextEntry hint="Mínimo 10 caracteres, con letras y números." />
      <Field label="Confirmar contraseña" value={f.confirm} onChangeText={(v) => setF({ ...f, confirm: v })} secureTextEntry />
      <Button label="Guardar contraseña" loading={busy} onPress={submit} style={{ marginTop: spacing.sm }} />
    </Screen>
  );
}
