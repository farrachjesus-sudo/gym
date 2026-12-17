import React from 'react';
import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { RequireRole } from '../../components/guards';
import { colors } from '../../theme';

function icon(name: React.ComponentProps<typeof Ionicons>['name']) {
  return function TabIcon({ color, size }: { color: unknown; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };
}

export default function ClientTabs() {
  return (
    <RequireRole role="client">
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.gold,
          tabBarInactiveTintColor: colors.textDim,
          tabBarStyle: { backgroundColor: colors.black, borderTopColor: colors.border, height: 64, paddingTop: 6 },
          tabBarLabelStyle: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
          sceneStyle: { backgroundColor: colors.black },
        }}
      >
        <Tabs.Screen name="inicio" options={{ title: 'Inicio', tabBarIcon: icon('home-outline') }} />
        <Tabs.Screen name="entrenamiento" options={{ title: 'Entrenar', tabBarIcon: icon('barbell-outline') }} />
        <Tabs.Screen name="calendario" options={{ title: 'Calendario', tabBarIcon: icon('calendar-outline') }} />
        <Tabs.Screen name="progreso" options={{ title: 'Progreso', tabBarIcon: icon('trending-up-outline') }} />
        <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icon('person-outline') }} />
      </Tabs>
    </RequireRole>
  );
}
