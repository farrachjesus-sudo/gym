import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Logo } from '../components/brand';
import { Button, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../data/api';
import { colors, spacing, type } from '../theme';

/** Vuelta de Google o Apple: termina de iniciar la sesión. */
export default function Entrar() {
  const { socialIn } = useAuth();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (!code || started.current) return;
    started.current = true;
    socialIn(code).then(() => router.replace('/')).catch((e) => setError(errorMessage(e)));
  }, [code, socialIn]);
  const text = code ? error : 'No se completó el inicio de sesión.';
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: spacing.xxxl, gap: spacing.lg }}>
        <Logo size={120} />
        {text ? (
          <>
            <Text style={[type.body, { textAlign: 'center' }]}>{text}</Text>
            <Button label="Volver a ingresar" onPress={() => router.replace('/login')} />
          </>
        ) : <><ActivityIndicator color={colors.gold} /><Text style={type.body}>Entrando a tu cuenta…</Text></>}
      </View>
    </Screen>
  );
}
