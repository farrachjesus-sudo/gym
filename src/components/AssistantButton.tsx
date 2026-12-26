import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { MODE } from '../data/api';
import { useDb } from '../data/store';
import { VARIANT } from '../data/variant';
import { colors } from '../theme';

/** Pantallas con barra de pestañas: el botón sube para no taparla. */
const TABS = ['/inicio', '/entrenamiento', '/calendario', '/progreso', '/perfil'];
/** Pantallas donde estorbaría: el propio chat, los mensajes, el entrenamiento en curso y la instalación. */
const HIDDEN = ['/asistente', '/admin/asistente', '/entrenador', '/admin/mensajes', '/cronometro', '/rutina', '/admin/video', '/setup', '/eliminar-cuenta', '/fisioterapia', '/fisio', '/fisio-registro', '/completar-cuenta', '/entrar'];

/** Con el texto completo solo en las pantallas de entrada; en las demás, el ícono, para no tapar botones. */
const FULL = ['/welcome', '/inicio', '/admin'];

/** Botón flotante del asistente (chatbot), siempre a la vista. En el panel muestra cuántos clientes avisaron que pagaron. */
export function AssistantButton() {
  const { user } = useAuth();
  const db = useDb();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (MODE !== 'remote' || HIDDEN.some((h) => path === h || path.startsWith(`${h}/`))) return null;
  if (user?.role === 'physio') return null;
  const admin = user?.role === 'admin';
  if (!user && VARIANT === 'entrenador') return null;
  const claims = admin ? new Set((db.paymentClaims ?? []).filter((c) => c.status === 'pendiente').map((c) => c.userId)).size : 0;
  const small = !FULL.includes(path) || claims > 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir el asistente" onPress={() => router.push(admin ? '/admin/asistente' : '/asistente')}
      style={({ pressed }) => ({
        position: 'absolute', right: 16, bottom: insets.bottom + (TABS.includes(path) ? 80 : 20), flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: colors.gold, borderRadius: 999, paddingHorizontal: small ? 12 : 16, paddingVertical: 12, opacity: pressed ? 0.85 : 1,
        borderWidth: 2, borderColor: colors.black, elevation: 8,
      })}>
      <Ionicons name="chatbubble-ellipses" size={20} color={colors.black} />
      {small ? null : <Text style={{ color: colors.black, fontWeight: '900', fontSize: 14 }}>Asistente</Text>}
      {claims ? (
        <View style={{ backgroundColor: colors.black, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
          <Text style={{ color: colors.gold, fontWeight: '900', fontSize: 12 }}>{claims}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
