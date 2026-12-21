import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useGrupEtiketi } from '@/lib/grup';
import { useTheme } from '@/theme';

/**
 * Grup etiketi hapı: adın hemen yanında, bir boy küçük yazıyla `#ŞİLE`. Dokununca grup profili açılır.
 * Ad uzunsa ad kısaltılır; etiket her zaman tam görünür (flexShrink: 0).
 */
export function GrupEtiketi({ etiket, grupId, kucuk, pasif }: { etiket: string; grupId?: string; kucuk?: boolean; pasif?: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const ac = () => {
    if (grupId) router.push({ pathname: '/grup/[id]', params: { id: grupId } } as unknown as Href);
  };
  return (
    <Pressable
      onPress={ac}
      disabled={pasif || !grupId}
      hitSlop={6}
      accessibilityRole={pasif || !grupId ? 'text' : 'link'}
      accessibilityLabel={`${etiket} grubu`}
      style={[styles.hap, kucuk && styles.hapKucuk, { backgroundColor: c.primary + '1F', borderColor: c.primary + '4D' }]}>
      <Text style={[styles.yazi, kucuk && styles.yaziKucuk, { color: c.primary }]} numberOfLines={1} allowFontScaling={false}>
        {`#${etiket}`}
      </Text>
    </Pressable>
  );
}

/** Kişinin görünen grubunun etiketi; grubu yoksa hiçbir şey çizmez. Anonim içerikte kullanmayın. */
export function KisiGrupEtiketi({ kullaniciId, kucuk }: { kullaniciId?: string | null; kucuk?: boolean }) {
  const e = useGrupEtiketi(kullaniciId);
  if (!e) return null;
  return <GrupEtiketi etiket={e.etiket} grupId={e.grupId} kucuk={kucuk} />;
}

const styles = StyleSheet.create({
  hap: { flexShrink: 0, height: 19, paddingHorizontal: 6, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hapKucuk: { height: 17, paddingHorizontal: 5, borderRadius: 5 },
  yazi: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.2 },
  yaziKucuk: { fontSize: 10.5 },
});
