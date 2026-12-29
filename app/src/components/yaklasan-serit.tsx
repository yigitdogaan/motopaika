import { useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { Ikon } from '@/components/ikon';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { kategoriRenkleri } from '@/demo/akis';
import type { AkisGonderisi } from '@/lib/akis';
import { olay } from '@/lib/analitik';
import { pinZamani } from '@/lib/zaman';
import { useTheme } from '@/theme';

/** Akışın üstünde tek satır: yaklaşan sürüş ve artçı ilanları. Uygun gönderi yoksa hiç çizilmez. */
export function YaklasanSerit({ liste }: { liste: AkisGonderisi[] }) {
  const c = useTheme();
  const router = useRouter();
  if (!liste.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.kap} contentContainerStyle={styles.icerik} accessibilityLabel="Yaklaşan sürüşler">
      {liste.map((g) => {
        const yolcu = g.kategori === 'yolcu';
        const zaman = g.surusTuru === 'anlik' ? 'Şimdi' : pinZamani(g.baslangic!);
        const yer = (g.konum || g.sehir || '').split(',')[0].trim();
        return (
          <Pressable
            key={g.id}
            onPress={() => {
              olay('serit_dokunus', false);
              // Haritada pinin balonu açılır: özet, katılma düğmesi ve ayrıntı oradadır. Konumu olmayan gönderi doğrudan açılır.
              if (g.enlem != null && g.boylam != null)
                router.navigate({ pathname: '/harita', params: { pin: g.id, lat: String(g.enlem), lng: String(g.boylam), t: String(Date.now()) } } as unknown as Href);
              else router.push({ pathname: '/gonderi/[id]', params: { id: g.id } } as unknown as Href);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${yolcu ? 'Artçı ilanı' : 'Sürüş'}, ${zaman}${yer ? `, ${yer}` : ''}`}
            style={({ pressed }) => [styles.hap, { backgroundColor: c.kart }, pressed && { opacity: 0.7 }]}>
            {yolcu ? <YolcuIsareti tur={g.yolcuTuru ?? 'al'} boyut={18} renk={kategoriRenkleri.yolcu} /> : <Ikon ad="motor" boyut={18} renk={kategoriRenkleri.surus} />}
            <Text style={[styles.zaman, { color: c.text }]}>{zaman}</Text>
            {yer ? (
              <Text style={[styles.yer, { color: c.textMuted }]} numberOfLines={1}>
                {yer}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Akış listesinin yan boşluğunu aşıp ekran kenarına kadar kayar.
  kap: { marginHorizontal: -12, marginBottom: 10, flexGrow: 0 },
  icerik: { paddingHorizontal: 12, gap: 8 },
  hap: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 38, paddingLeft: 12, paddingRight: 14, borderRadius: 19 },
  zaman: { fontSize: 13.5, fontWeight: '700' },
  yer: { fontSize: 13.5, maxWidth: 150 },
});
