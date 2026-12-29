import React, { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Screen } from '../components/ui';
import { CardPaymentCard } from '../components/CardPayment';
import { ReceiptUpload } from '../components/Membership';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { enrollmentReference } from '../domain/rules';
import { colors, spacing, type } from '../theme';

/**
 * Cuenta creada pero sin pagar: solo puede pagar la inscripción. En cuanto el pago se confirma (tarjeta o PayPal
 * verificados en el servidor, o SINPE confirmado por el entrenador), el servidor activa la cuenta y se entra solo.
 */
export default function CompletarPago() {
  const { user, signOut } = useAuth();
  const db = useDb();
  const [checking, setChecking] = useState(false);
  const enrollment = db.enrollments.find((e) => e.userId === user?.id) ?? db.enrollments[0];
  // Revisa si ya se confirmó el pago al volver a la app (por ejemplo, después de pagar en Tilopay o PayPal).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') api.refresh().catch(() => {}); });
    const t = setInterval(() => { api.refresh().catch(() => {}); }, 15000);
    return () => { sub.remove(); clearInterval(t); };
  }, []);
  if (!user) return <Redirect href="/welcome" />;
  if (user.role !== 'client') return <Redirect href="/" />;
  if (user.incomplete) return <Redirect href="/completar-cuenta" />;
  // Pago confirmado: el asistente le avisa y le da su código de acceso.
  if (user.status === 'active') return <Redirect href={{ pathname: '/asistente', params: { pago: '1' } }} />;
  const check = async () => { setChecking(true); try { await api.refresh(); } finally { setChecking(false); } };
  const first = (user.partnerUsername ? user.name : user.name.split(' ')[0]);
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: spacing.xl, gap: spacing.md }}>
        <Ionicons name="lock-closed-outline" size={64} color={colors.gold} />
        <Text style={[type.title, { textAlign: 'center' }]}>HOLA, {first.toUpperCase()}</Text>
        <Text style={[type.body, { textAlign: 'center', color: '#DADADA' }]}>
          Tu cuenta está creada. Paga tu primer mes para entrar a tus entrenamientos, ejercicios, reservas y al ranking.
        </Text>
      </View>
      <View style={{ marginTop: spacing.xl }}>
        {enrollment ? <CardPaymentCard reference={enrollmentReference(enrollment.id)} enrollmentId={enrollment.id} /> : (
          <Card><Text style={type.body}>Estamos preparando tu cuenta… toca «Ya pagué · revisar».</Text></Card>
        )}
      </View>
      <ReceiptUpload kind="inscripcion" />
      <Card>
        <Text style={type.overline}>¿YA PAGASTE?</Text>
        <Text style={[type.small, { marginTop: 4 }]}>
          Con tarjeta o PayPal tu cuenta se activa en cuanto se aprueba el pago. Por SINPE Móvil, cuando tu entrenador confirma el depósito.
        </Text>
        <Button label="Ya pagué · revisar" icon="refresh" variant="outline" loading={checking} disabled={checking} style={{ marginTop: spacing.md }} onPress={check} />
      </Card>
      <Button label="Hablar con el asistente" icon="chatbubble-ellipses-outline" variant="outline" onPress={() => router.push('/asistente')} />
      <Button label="Cerrar sesión" variant="ghost" onPress={async () => { await signOut(); router.replace('/welcome'); }} />
    </Screen>
  );
}
