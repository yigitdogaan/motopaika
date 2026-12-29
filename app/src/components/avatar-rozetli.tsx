import { StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { useLigSirasi } from '@/lib/lig';
import { useTheme } from '@/theme';

/**
 * Avatar ve altında lig kupası: haftalık ilk 10'daki kişinin sırası, fotoğrafın alt kenarına yarısı binen
 * küçük sarı hap olarak çizilir (adın yanı grup etiketine kaldığı için kupa buraya indi). Anonimde kupa yok.
 */
export function AvatarRozetli({ name, uri, size = 40, anonim, resmi, kullaniciId }: { name: string; uri?: string; size?: number; anonim?: boolean; resmi?: boolean; kullaniciId?: string | null }) {
  const c = useTheme();
  const sira = useLigSirasi(anonim ? null : kullaniciId);
  const kucuk = size < 36;
  return (
    <View style={{ width: size, height: size + (sira ? 7 : 0) }}>
      <Avatar name={name} uri={uri} size={size} anonim={anonim} resmi={resmi} />
      {sira ? (
        <View
          accessible
          accessibilityLabel={`Ligde ${sira}. sırada`}
          style={[styles.hap, kucuk && styles.hapKucuk, { top: size - (kucuk ? 8 : 9), backgroundColor: c.primary, borderColor: c.kart }]}>
          <Ikon ad="kupa" dolu boyut={kucuk ? 8 : 9} renk="#111111" />
          <Text style={[styles.yazi, kucuk && { fontSize: 9 }]} allowFontScaling={false}>
            {sira}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hap: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 1.5, height: 16, paddingHorizontal: 5, borderRadius: 8, borderWidth: 1.5 },
  hapKucuk: { height: 14, paddingHorizontal: 4, borderRadius: 7 },
  yazi: { color: '#111111', fontSize: 10, fontWeight: '900' },
});
