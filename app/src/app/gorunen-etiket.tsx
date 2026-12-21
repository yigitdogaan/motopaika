import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { EkranBasligi } from '@/components/ekran';
import { GrupEtiketi } from '@/components/grup-etiketi';
import { GrupFoto, ROL_ADI } from '@/components/grup-ui';
import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { gorunenGrupSec, useGruplarim } from '@/lib/grup';
import { useOturum } from '@/lib/oturum';
import { useTheme } from '@/theme';

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/** Ayarlar › Profil › Görünen etiket: adının yanında hangi grubunun etiketi görüneceği (7 günde bir değişir). */
export default function GorunenEtiket() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const { gruplar, yenile } = useGruplarim();
  const aktifler = gruplar.filter((g) => g.durum === 'active');
  const simdiki = aktifler.find((g) => g.gorunen)?.id ?? null;
  const [secili, setSecili] = useState<string | null>(simdiki);
  const [kaydediyor, setKaydediyor] = useState(false);

  useFocusEffect(
    useCallback(() => {
      yenile();
    }, [yenile]),
  );
  useEffect(() => setSecili(simdiki), [simdiki]);

  const kilit = gruplar[0]?.kilitBitis ? new Date(gruplar[0].kilitBitis) : null;
  const kilitli = !!kilit && kilit.getTime() > Date.now();
  const seciliGrup = aktifler.find((g) => g.id === secili);

  const kaydet = async () => {
    if (!secili || secili === simdiki) return router.back();
    setKaydediyor(true);
    const r = await gorunenGrupSec(secili);
    setKaydediyor(false);
    if (r.hata) return Alert.alert('Değiştirilemedi', r.hata);
    yenile();
    router.back();
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Görünen etiket" tur="kucuk" geri />
      {aktifler.length === 0 ? (
        <BosDurum ikon="grup" baslik="Henüz bir grubun yok" metin="Bir gruba katılınca etiketi adının yanında görünür." eylem="Gruplara göz at" onEylem={() => router.push('/gruplar' as Href)} />
      ) : (
        <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 24 }]}>
          <View style={[styles.onizleme, { backgroundColor: c.kart }]}>
            <Text style={[styles.not, { color: c.textMuted }]}>Adının yanında böyle görünecek</Text>
            <View style={styles.onizlemeSatir}>
              <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
                {kullanici?.ad ?? 'Sen'}
              </Text>
              {seciliGrup ? <GrupEtiketi etiket={seciliGrup.etiket} pasif /> : null}
            </View>
          </View>

          <View style={[styles.liste, { backgroundColor: c.kart }]}>
            {aktifler.map((g, i) => {
              const sec = g.id === secili;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => !kilitli && setSecili(g.id)}
                  disabled={kilitli}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sec, disabled: kilitli }}
                  style={[styles.satir, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }, kilitli && !sec && { opacity: 0.5 }]}>
                  <GrupFoto uri={g.fotoUrl} etiket={g.etiket} boyut={42} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.grupAd, { color: c.text }]} numberOfLines={1}>
                      {g.ad}
                    </Text>
                    <Text style={[styles.not, { color: c.textMuted }]}>{`#${g.etiket} · ${ROL_ADI[g.rol]}`}</Text>
                  </View>
                  <View style={[styles.radyo, { borderColor: sec ? c.primary : c.textMuted }]}>{sec ? <View style={[styles.radyoIc, { backgroundColor: c.primary }]} /> : null}</View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.bilgi}>
            <Ikon ad={kilitli ? 'kilit' : 'bilgi'} boyut={16} renk={c.textMuted} />
            <Text style={[styles.not, { color: c.textMuted, flex: 1 }]}>
              {kilitli && kilit
                ? `Görünen etiketini ${kilit.getDate()} ${AYLAR[kilit.getMonth()]} ${String(kilit.getHours()).padStart(2, '0')}:${String(kilit.getMinutes()).padStart(2, '0')} sonrasında değiştirebilirsin.`
                : 'Lig puanın görünen grubuna yazılır. Görünen grubu 7 günde bir değiştirebilirsin.'}
            </Text>
          </View>
          <Dugme etiket="Kaydet" boy="buyuk" onPress={kaydet} yukleniyor={kaydediyor} pasif={kilitli || !secili || secili === simdiki} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 8, gap: 14 },
  onizleme: { borderRadius: 16, padding: 14, gap: 8 },
  onizlemeSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ad: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  liste: { borderRadius: 18, overflow: 'hidden' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 11 },
  grupAd: { fontSize: 15, fontWeight: '700' },
  not: { fontSize: 12.5, lineHeight: 18, marginTop: 1 },
  radyo: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radyoIc: { width: 11, height: 11, borderRadius: 6 },
  bilgi: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingHorizontal: 4 },
});
