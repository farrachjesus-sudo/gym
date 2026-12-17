import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { hasAdmin } from '../data/api';

/** Enrutador por rol: sin admin → configuración inicial; admin → panel; cliente → área privada. */
export default function Index() {
  const { user } = useAuth();
  if (!hasAdmin()) return <Redirect href="/setup" />;
  if (!user) return <Redirect href="/welcome" />;
  if (user.role === 'admin') return <Redirect href="/admin" />;
  if (user.mustChangePassword) return <Redirect href="/cambiar-clave" />;
  return <Redirect href="/inicio" />;
}
