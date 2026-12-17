import React from 'react';
import { Stack } from 'expo-router';
import { RequireRole } from '../../components/guards';
import { colors } from '../../theme';

/** Panel administrativo: SOLO el administrador principal. Cualquier otro rol es redirigido. */
export default function AdminLayout() {
  return (
    <RequireRole role="admin">
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.black }, animation: 'slide_from_right' }} />
    </RequireRole>
  );
}
