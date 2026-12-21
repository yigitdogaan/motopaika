import Constants from 'expo-constants';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EkranBasligi } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import metin from '@/lib/yasal-metin.json';
import { useTheme } from '@/theme';

/** Bölüm başlığından kısa kısayol adı: "3. İçerik ve topluluk kuralları" → "İçerik". */
const kisaAd = (b: string) => b.replace(/^\d+\.\s*/, '').split(/\s+(ve|,)\s+/)[0].split(' ').slice(0, 2).join(' ');

/** Kullanım Koşulları / Gizlilik Politikası: üstte sürüm bilgisi ve bölüm kısayolları; büyük başlıklı, rahat okunan metin. */
export default function Yasal() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { tur } = useLocalSearchParams<{ tur: string }>();
  const icerik = tur === 'gizlilik' ? metin.gizlilik : metin.kosullar;
  const kaydirma = useRef<ComponentRef<typeof ScrollView>>(null);
  const [konumlar, setKonumlar] = useState<Record<string, number>>({});

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik={icerik.baslik} tur="kucuk" geri />
      <ScrollView ref={kaydirma} contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
        <View style={[styles.surum, { backgroundColor: c.kart }]}>
          <Ikon ad="belge" boyut={17} renk={c.primary} />
          <Text style={[styles.surumYazi, { color: c.textMuted }]}>{`Son güncelleme ${metin.guncelleme} · Sürüm ${Constants.expoConfig?.version ?? '1.0.0'}`}</Text>
        </View>
        <View style={styles.kisayollar}>
          {icerik.bolumler.map((b) => (
            <Pressable
              key={b.baslik}
              onPress={() => kaydirma.current?.scrollTo({ y: Math.max(0, (konumlar[b.baslik] ?? 0) - 10), animated: true })}
              accessibilityRole="button"
              accessibilityLabel={`${b.baslik} bölümüne git`}
              style={[styles.kisayol, { backgroundColor: c.kart }]}>
              <Text style={[styles.kisayolYazi, { color: c.text }]}>{kisaAd(b.baslik)}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.govde, { color: '#BDBDBD', marginTop: 18 }]}>{icerik.giris}</Text>
        {icerik.bolumler.map((b) => (
          <View key={b.baslik} style={styles.bolum} onLayout={(e) => setKonumlar((k) => ({ ...k, [b.baslik]: e.nativeEvent.layout.y }))}>
            <Text style={[styles.bolumBaslik, { color: c.text }]} accessibilityRole="header">{b.baslik}</Text>
            <Text style={[styles.govde, { color: '#BDBDBD' }]}>{b.metin}</Text>
          </View>
        ))}
        {metin.iletisim ? (
          <View style={styles.bolum}>
            <Text style={[styles.bolumBaslik, { color: c.text }]}>İletişim</Text>
            <Text style={[styles.govde, { color: '#BDBDBD' }]}>{metin.iletisim}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 20, paddingTop: 6 },
  surum: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 44, borderRadius: 14, paddingHorizontal: 14 },
  surumYazi: { fontSize: 13 },
  kisayollar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  kisayol: { height: 32, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center' },
  kisayolYazi: { fontSize: 13, fontWeight: '600' },
  bolum: { marginTop: 22 },
  bolumBaslik: { fontSize: 17.5, fontWeight: '800', marginBottom: 6 },
  govde: { fontSize: 15, lineHeight: 23 },
});
