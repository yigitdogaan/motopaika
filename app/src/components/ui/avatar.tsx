import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { adRengi } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { useTheme } from '@/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ROTERI = require('../../../assets/images/roteri-avatar.png');
const SIZES = { sm: 32, md: 48, lg: 80 } as const;
type Props = { name: string; uri?: string; size?: keyof typeof SIZES | number; anonim?: boolean; /** Roteri adıyla paylaşılan gönderi: uygulama logosu. */ resmi?: boolean };

/** Yuvarlak profil resmi: fotoğraf, yoksa ada göre renkli baş harf; anonimde maske simgesi, resmî gönderide Roteri logosu. */
export function Avatar({ name, uri, size = 'md', anonim, resmi }: Props) {
  const c = useTheme();
  const d = typeof size === 'number' ? size : SIZES[size];
  const box = { width: d, height: d, borderRadius: d / 2 };
  if (resmi) return <Image accessibilityLabel="Roteri" source={ROTERI} style={box} contentFit="cover" />;
  if (anonim)
    return (
      <View accessible accessibilityLabel="Anonim" style={[styles.center, box, { backgroundColor: c.surfaceAlt }]}>
        <Ikon ad="anonim" boyut={Math.round(d * 0.52)} renk={c.textMuted} />
      </View>
    );
  if (uri) return <Image accessibilityLabel={name} source={{ uri }} style={box} contentFit="cover" transition={150} />;
  const initial = name.trim().charAt(0).toLocaleUpperCase('tr-TR');
  const { renk, yazi } = adRengi(name);
  return (
    <View accessible accessibilityLabel={name} style={[styles.center, box, { backgroundColor: renk }]}>
      <Text style={{ color: yazi, fontSize: Math.round(d * 0.4), fontWeight: '700' }}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
