import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { useTheme } from '@/theme';

/** Basılı tutulan yorumun ya da mesajın menünün üstündeki kısa görünümü: neye işlem yapıldığı belli olsun. */
export function SecimOnizleme({ ad, avatarUrl, metin }: { ad: string; avatarUrl?: string; metin: string }) {
  const c = useTheme();
  return (
    <View style={styles.kap}>
      <Avatar name={ad} uri={avatarUrl} size={38} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
          {ad}
        </Text>
        <Text style={[styles.metin, { color: c.textMuted }]} numberOfLines={2}>
          {metin}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6 },
  ad: { fontSize: 15, fontWeight: '700' },
  metin: { fontSize: 14, lineHeight: 19, marginTop: 1 },
});
