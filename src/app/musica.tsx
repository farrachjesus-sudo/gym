import React from 'react';
import { Text } from 'react-native';
import { Card, Header, Screen, SectionTitle } from '../components/ui';
import { MusicPlayer, useAudioEngine } from '../components/MusicPlayer';
import { withRole } from '../components/guards';
import { TRACKS } from '../services/audio/tracks';
import { AudioEngine } from '../services/audio/AudioEngine';
import { type } from '../theme';

function Musica() {
  useAudioEngine(); // vuelve a dibujar cuando el entrenador cambia la música
  return (
    <Screen>
      <Header overline="IDENTIDAD SONORA" title="Música de entrenamiento" />
      <MusicPlayer />
      <SectionTitle overline="AMBIENTES" title="Tres modos" />
      {Object.values(TRACKS).map((t) => {
        const info = AudioEngine.trackInfo(t.id);
        return (
          <Card key={t.id}>
            <Text style={type.overline}>{t.title}</Text>
            <Text style={[type.body, { marginTop: 4 }]}>{info.subtitle}</Text>
            <Text style={type.small}>{info.custom ? 'Elegida por tu entrenador' : t.license}</Text>
          </Card>
        );
      })}
    </Screen>
  );
}
export default withRole('any', Musica);
