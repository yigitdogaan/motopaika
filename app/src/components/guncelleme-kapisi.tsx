import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { surumKontrolEt, type SurumDurumu } from '@/lib/surum-kontrol';
import { radius, spacing, useTheme } from '@/theme';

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

  if (!durum || (durum.tur === 'onerilen' && gizlendi)) return null;
  const zorunlu = durum.tur === 'zorunlu';
  const ac = () => Linking.openURL(durum.magazaUrl).catch(() => {});

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (zorunlu ? undefined : setGizlendi(true))}>
      <View style={[styles.kap, { backgroundColor: zorunlu ? c.bg : 'rgba(0,0,0,0.6)' }]}>
        <View style={[styles.kutu, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={[styles.ikon, { backgroundColor: c.primary }]}>
            <Ikon ad="motor" boyut={30} renk={c.onPrimary} />
          </View>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            {zorunlu ? 'Güncelleme gerekli' : 'Yeni sürüm var'}
          </Text>
          <Text style={[styles.metin, { color: c.textMuted }]}>
            {zorunlu
              ? 'Roteri’yi kullanmaya devam etmek için uygulamanın son sürümünü yüklemen gerekiyor.'
              : `Roteri ${durum.son} yayında. Yeni özellikler ve düzeltmeler için güncellemeni öneririz.`}
          </Text>
          <Dugme etiket="Mağazada güncelle" onPress={ac} />
          {!zorunlu ? (
            <Pressable onPress={() => setGizlendi(true)} accessibilityRole="button" hitSlop={10} style={styles.sonra}>
              <Text style={[styles.sonraYazi, { color: c.textMuted }]}>Şimdi değil</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  kutu: { width: '100%', maxWidth: 380, borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, gap: spacing.md, alignItems: 'stretch' },
  ikon: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  baslik: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  metin: { fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginBottom: spacing.sm },
  sonra: { alignSelf: 'center', paddingVertical: spacing.sm },
  sonraYazi: { fontSize: 14, fontWeight: '600' },
});
