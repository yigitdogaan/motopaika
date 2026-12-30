import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { surumKontrolEt, type SurumDurumu } from '@/lib/surum-kontrol';
import { useTheme } from '@/theme';

/**
 * Sürüm kapısı: en düşük sürümün altındaki uygulama kapatılamayan bir "Güncelle" ekranıyla kilitlenir;
 * son sürümün altındakilere kapatılabilir bir uyarı gösterilir. Açılışta ve uygulama öne her geldiğinde kontrol edilir.
 */
export function GuncellemeKapisi() {
  const c = useTheme();
  const [durum, setDurum] = useState<SurumDurumu>(null);
  const [gizlendi, setGizlendi] = useState(false);
  const sonKontrol = useRef(0);

  const kontrol = useCallback(async () => {
    // Üst üste çağrıları sınırla (en fazla 30 sn'de bir).
    if (Date.now() - sonKontrol.current < 30_000) return;
    sonKontrol.current = Date.now();
    setDurum(await surumKontrolEt());
  }, []);

  useEffect(() => {
    kontrol();
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active') kontrol();
    });
    return () => abone.remove();
  }, [kontrol]);

  if (!durum || (durum.tur === 'onerilen' && gizlendi)) return <HazirGuncelleme />;
  const zorunlu = durum.tur === 'zorunlu';
  const ac = () => Linking.openURL(durum.magazaUrl).catch(() => {});

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (zorunlu ? undefined : setGizlendi(true))}>
      <View style={[styles.kap, { backgroundColor: zorunlu ? c.bg : 'rgba(0,0,0,0.6)' }]}>
        <View style={[styles.kutu, { backgroundColor: c.kart }]}>
          <View style={[styles.ikon, { backgroundColor: `${c.primary}1F` }]}>
            <Ikon ad="indir" boyut={28} renk={c.primary} />
          </View>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            {zorunlu ? 'Güncelleme gerekli' : 'Yeni sürüm var'}
          </Text>
          <Text style={[styles.metin, { color: c.textMuted }]}>
            {zorunlu
              ? 'Roteri’yi kullanmaya devam etmek için uygulamanın son sürümünü yüklemen gerekiyor.'
              : `Roteri ${durum.son} yayında. Yeni özellikler ve düzeltmeler için güncellemeni öneririz.`}
          </Text>
          <Dugme etiket="Mağazada güncelle" boy="orta" onPress={ac} />
          {!zorunlu ? <Dugme etiket="Şimdi değil" tur="koyu" onPress={() => setGizlendi(true)} /> : null}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Mağazadan yeni kuran kişi ilk açılışta paketin içindeki hâli görür; yayınlanan güncelleme arka planda iner. İnince
 * "Yenile" ile hemen geçer, ikinci açılışı beklemez. Sonraki güncellemeler eskisi gibi sessizce bir sonraki açılışta gelir.
 */
function HazirGuncelleme() {
  const c = useTheme();
  const { isUpdatePending } = Updates.useUpdates();
  const [gizlendi, setGizlendi] = useState(false);
  if (!isUpdatePending || !Updates.isEmbeddedLaunch || gizlendi) return null;
  const kapat = () => setGizlendi(true);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={kapat}>
      <View style={[styles.kap, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
        <View style={[styles.kutu, { backgroundColor: c.kart }]}>
          <View style={[styles.ikon, { backgroundColor: `${c.primary}1F` }]}>
            <Ikon ad="indir" boyut={28} renk={c.primary} />
          </View>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            Yenilikler hazır
          </Text>
          <Text style={[styles.metin, { color: c.textMuted }]}>Son özellikler indirildi. Görmek için uygulamayı yenile, birkaç saniye sürer.</Text>
          <Dugme etiket="Yenile" boy="orta" onPress={() => Updates.reloadAsync().catch(kapat)} />
          <Dugme etiket="Sonra" tur="koyu" onPress={kapat} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  kutu: { width: '100%', maxWidth: 360, borderRadius: 24, padding: 22, gap: 10, alignItems: 'stretch' },
  ikon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  baslik: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  metin: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 8 },
});
