import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Logo, Wordmark } from '../components/brand';
import { Button, Card, Field, Screen } from '../components/ui';
import { attempt } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { VARIANT } from '../data/variant';
import { spacing, type } from '../theme';

/** Configuración inicial: crea el ÚNICO administrador principal. Deja de estar disponible después. */
export default function Setup() {
  const { setUser } = useAuth();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', confirm: '', setupCode: '' });
  const [busy, setBusy] = useState(false);
  if (api.hasAdmin() || VARIANT === 'cliente') return <Redirect href="/" />;

  const submit = async () => {
    if (f.password !== f.confirm) return attempt(async () => { throw new api.AppError('Las contraseñas no coinciden.'); });
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    await attempt(async () => {
      const u = await api.setupAdmin(f);
      setUser(u);
      router.replace('/admin');
    });
    setBusy(false);
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.md, marginVertical: spacing.xl }}>
        <Logo size={72} />
        <Wordmark compact />
      </View>
      <Text style={type.overline}>CONFIGURACIÓN INICIAL</Text>
      <Text style={[type.title, { marginBottom: spacing.sm }]}>Administrador principal</Text>
      <Card>
        <Text style={type.small}>
          Esta cuenta será la única con acceso al panel administrativo. Los clientes nunca podrán acceder a él. Esta pantalla solo aparece una vez.
        </Text>
      </Card>
      {api.MODE === 'remote' ? (
        <Field label="Código de instalación" value={f.setupCode} onChangeText={(v) => setF({ ...f, setupCode: v })} autoCapitalize="characters"
          hint="Lo muestra el editor SQL de Supabase al ejecutar la migración (ver docs/BACKEND.md)." />
      ) : null}
      <Field label="Nombre" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
      <Field label="Correo electrónico" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Teléfono" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" />
      <Field label="Contraseña" value={f.password} onChangeText={(v) => setF({ ...f, password: v })} secureTextEntry hint="Mínimo 10 caracteres, con letras y números." />
      <Field label="Confirmar contraseña" value={f.confirm} onChangeText={(v) => setF({ ...f, confirm: v })} secureTextEntry />
      <Button label="Crear administrador" loading={busy} onPress={submit} />
    </Screen>
  );
}
