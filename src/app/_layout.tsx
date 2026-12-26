import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { Button } from '../components/ui';
import { AssistantButton } from '../components/AssistantButton';
import { ClientNotices } from '../components/ClientNotices';
import { CoachNotices } from '../components/CoachNotices';
import { DueReminder } from '../components/DueReminder';
import { colors, spacing, type } from '../theme';
import { MODE } from '../data/api';
import { VARIANT } from '../data/variant';

function Gate() {
  const { ready, startError, retry } = useAuth();
  // La app de clientes solo tiene sentido conectada: sin servidor, nada llegaría al entrenador.
  if (VARIANT === 'cliente' && MODE === 'local') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.lg }}>
        <Text style={[type.title, { textAlign: 'center' }]}>App sin servidor</Text>
        <Text style={[type.body, { textAlign: 'center' }]}>
          Esta versión se compiló sin la conexión al servidor de FARRACH PERFORMANCE. Pide a tu entrenador la versión actualizada.
        </Text>
      </View>
    );
  }
  if (startError) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.lg }}>
        <Text style={[type.title, { textAlign: 'center' }]}>Sin conexión</Text>
        <Text style={[type.body, { textAlign: 'center' }]}>{startError}</Text>
        <Button label="Reintentar" icon="refresh" onPress={retry} />
      </View>
    );
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.black }, animation: 'fade' }} />
      <AssistantButton />
      <DueReminder />
      <CoachNotices />
      <ClientNotices />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
