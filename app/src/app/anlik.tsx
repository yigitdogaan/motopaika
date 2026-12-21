import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { GONDERI_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { anlikFotoAc, anlikFotoKapat, anlikGoruldu, mesajSikayet, type AnlikFoto } from '@/lib/sohbet';

/**
 * Tek seferlik fotoğraf: açıldığı anda "görüldü" sayılır, kapatınca bir daha açılamaz ve dosya silinir.
 * Bu ekran açıkken ekran görüntüsü ve ekran kaydı engellenir. Ayrı pencere (Modal) değil sayfadır; Android'de koruma
 * yalnız uygulamanın kendi penceresinde geçerlidir.
 */
export default function AnlikFotograf() {
  usePreventScreenCapture('anlik');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, ad } = useLocalSearchParams<{ id: string; ad?: string }>();
  const [foto, setFoto] = useState<AnlikFoto | null>(null);
  const [yuklendi, setYuklendi] = useState(false);
  const [sikayetAcik, setSikayetAcik] = useState(false);
  const yol = useRef<string | null>(null);

  const ac = useCallback(async () => {
    const f = await anlikFotoAc(id);
    if (typeof f === 'object') yol.current = f.yol;
    if (f !== 'hata') anlikGoruldu(id);
    setFoto(f);
  }, [id]);
  useEffect(() => {
    ac();
    return () => {
      if (yol.current) anlikFotoKapat(yol.current);
    };
  }, [ac]);

  const bilgi = foto === 'acildi' ? 'Bu fotoğrafı daha önce açtın.' : foto === 'yok' ? 'Bu fotoğraf artık yok; süresi dolmuş ya da silinmiş olabilir.' : foto === 'hata' ? 'Fotoğraf açılamadı. Bağlantını kontrol edip hemen yeniden dene.' : null;
  return (
    <View style={styles.ekran}>
      <StatusBar style="light" />
      {foto && typeof foto === 'object' ? (
        <Image source={{ uri: foto.adres }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="none" onLoad={() => setYuklendi(true)} onError={() => setFoto('hata')} accessibilityLabel="Tek seferlik fotoğraf" />
      ) : null}
      {!bilgi && !yuklendi ? <ActivityIndicator color="#FFB800" size="large" /> : null}
      {bilgi ? (
        <View style={styles.bilgi}>
          <Ikon ad="tekSefer" boyut={44} renk="#8A8A8A" />
          <Text style={styles.bilgiYazi}>{bilgi}</Text>
          {foto === 'hata' ? (
            <Pressable
              onPress={() => {
                setFoto(null);
                setYuklendi(false);
                ac();
              }}
              accessibilityRole="button"
              style={styles.tekrar}>
              <Text style={styles.tekrarYazi}>Yeniden dene</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.ust, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.dugme}>
          <Ikon ad="kapat" boyut={24} renk="#FFFFFF" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.ad} numberOfLines={1}>{ad ?? 'Fotoğraf'}</Text>
          <Text style={styles.alt}>Kapatınca bir daha açılmaz</Text>
        </View>
        <Pressable onPress={() => setSikayetAcik(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Fotoğrafı şikâyet et" style={styles.dugme}>
          <Ikon ad="bayrak" boyut={22} renk="#FFFFFF" />
        </Pressable>
      </View>
      <SikayetSayfasi
        gorunur={sikayetAcik}
        baslik="Fotoğrafı şikâyet et"
        nedenler={GONDERI_NEDENLERI}
        onGonder={(neden, not) => mesajSikayet(id, neden, not)}
        onKapat={(gonderildi) => {
          setSikayetAcik(false);
          if (gonderildi) router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  ust: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12, backgroundColor: 'rgba(0,0,0,0.45)' },
  dugme: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  ad: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  alt: { color: '#B5B5B5', fontSize: 12.5, marginTop: 1 },
  bilgi: { alignItems: 'center', gap: 14, paddingHorizontal: 40 },
  bilgiYazi: { color: '#D0D0D0', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  tekrar: { backgroundColor: '#FFB800', borderRadius: 20, paddingHorizontal: 20, height: 40, justifyContent: 'center' },
  tekrarYazi: { color: '#121212', fontSize: 14.5, fontWeight: '800' },
});
