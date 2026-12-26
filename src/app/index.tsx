import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { hasAdmin } from '../data/api';
import { VARIANT } from '../data/variant';

/**
 * Enrutador por rol: sin admin → configuración inicial; admin → panel; cliente → área privada.
 * La app de clientes nunca muestra la configuración ni el panel; la del entrenador, nunca la inscripción.
 */
export default function Index() {
  const { user } = useAuth();
  if (!hasAdmin() && VARIANT !== 'cliente') return <Redirect href="/setup" />;
  if (!user) return <Redirect href={VARIANT === 'entrenador' ? '/login' : '/welcome'} />;
  if (user.role === 'admin') return <Redirect href="/admin" />;
  if (user.role === 'physio') return <Redirect href="/fisio" />;
  if (user.incomplete) return <Redirect href="/completar-cuenta" />;
  if (user.status === 'pending') return <Redirect href="/completar-pago" />;
  if (user.mustChangePassword) return <Redirect href="/cambiar-clave" />;
  return <Redirect href="/inicio" />;
}
