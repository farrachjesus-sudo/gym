import React from 'react';
import { Linking } from 'react-native';
import { useDb } from '../data/store';
import { instagramUrl } from '../domain/instagram';
import { ListRow } from './ui';

/** Acceso al Instagram del negocio. No aparece hasta que el entrenador escribe su usuario. */
export function InstagramRow() {
  const user = useDb().instagram;
  return user ? <ListRow icon="logo-instagram" title="Videos en Instagram" subtitle={`@${user}`} onPress={() => Linking.openURL(instagramUrl(user))} /> : null;
}
