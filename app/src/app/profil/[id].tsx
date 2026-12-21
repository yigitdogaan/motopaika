import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { ProfilEkrani } from '@/components/profil-ekrani';
import { useTheme } from '@/theme';

/** Başka bir sürücünün profili (akıştan, istek kartından, aramadan açılır). */
export default function SurucuProfili() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <View style={{ flex: 1, backgroundColor: c.bg }}>{id ? <ProfilEkrani id={id} /> : null}</View>;
}
