import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AcilisKatmani } from '@/components/acilis-ekrani';
import { FotoYakinlastirmaKatmani } from '@/components/foto-yakinlastirma';
import { GuncellemeKapisi } from '@/components/guncelleme-kapisi';
import { YasKapisi } from '@/components/yas-kapisi';
import { AkisSaglayici } from '@/lib/akis';
import { BildirimSaglayici } from '@/lib/bildirim';
import { GrupSaglayici } from '@/lib/grup';
import { bekleyenDavetAl } from '@/lib/davet-baglanti';
import { bekleyenGonderiAl } from '@/lib/gonderi-baglanti';
import { bekleyenAl, referrerOku } from '@/lib/grup-baglanti';
import { LigSaglayici } from '@/lib/lig';
import { KarsilamaSaglayici, useKarsilama } from '@/lib/karsilama';
import { hataTakibiBaslat, hataTakibiKullanici, hataTakibiSarmala } from '@/lib/hata-takibi';
import { pushDinleyicileriKur, pushKaydet } from '@/lib/push';
import { useNabiz } from '@/lib/nabiz';
import { OturumSaglayici, useOturum } from '@/lib/oturum';
import { TemaSaglayici, useTema } from '@/theme';

hataTakibiBaslat();

function Rotalar() {
  const { kullanici, hazir } = useOturum();
  const router = useRouter();
  const { gosterilmeli } = useKarsilama();
  useEffect(() => {
    hataTakibiKullanici(kullanici?.id ?? null);
  }, [kullanici?.id]);
  useNabiz(kullanici?.id);
  // Yeni hesapta önce karşılama turu; izin pencereleri turun son sayfasında, açıklamayla birlikte istenir.
  useEffect(() => {
    if (kullanici && gosterilmeli === true) router.replace('/karsilama' as never);
  }, [kullanici, gosterilmeli, router]);
  useEffect(() => {
    if (!kullanici || gosterilmeli !== false) return;
    pushKaydet();
    return pushDinleyicileriKur((yol) => router.push(yol as never));
  }, [kullanici, gosterilmeli, router]);
  // Grup ve davet bağlantısı: Android'de mağazadan gelen etiket ya da kod ilk açılışta okunur.
  useEffect(() => {
    referrerOku();
  }, []);
  // Giriş ve karşılamadan önce açılan grup, gönderi ya da davet bağlantısı (ya da Play'den gelen etiket) şimdi açılır.
  useEffect(() => {
    if (!kullanici || gosterilmeli !== false) return;
    let iptal = false;
    const t = setTimeout(() => {
      bekleyenAl().then((etiket) => {
        if (!iptal && etiket) router.push(`/g/${etiket}` as never);
      });
      bekleyenGonderiAl().then((gonderi) => {
        if (!iptal && gonderi) router.push(`/p/${gonderi}` as never);
      });
      // Kod mağaza bağlantısından gelmişse önce onun okunması beklenir.
      referrerOku()
        .then(bekleyenDavetAl)
        .then((kod) => {
          if (!iptal && kod) router.push(`/d/${kod}` as never);
        });
    }, 500);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [kullanici, gosterilmeli, router]);
  return (
    <>
    {hazir ? (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!kullanici}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="karsilama" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen
          name="yeni-gonderi"
          options={{
            // iOS: yerel modal (aşağı kayarak kapanır). Android: alttan açılıp aşağı alçalarak kapanan ekran.
            presentation: Platform.OS === 'ios' ? 'modal' : 'card',
            animation: 'slide_from_bottom',
            animationDuration: 320,
          }}
        />
 <Stack.Screen name="gonderi/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="sohbet/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="anlik" options={{ animation: 'fade' }} />
        <Stack.Screen name="profil/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="takip-listesi/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="bildirimler" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ayarlar" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="lig" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ara" options={{ animation: 'fade' }} />
        <Stack.Screen name="yonetim-detay" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="duyuru" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="gruplar" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="grup/yeni" options={{ presentation: Platform.OS === 'ios' ? 'modal' : 'card', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="grup/[id]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="grup/[id]/yonet" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="gorunen-etiket" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="yonetim-grup" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="davet" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="surus-gorsel" options={{ animation: 'slide_from_bottom' }} />
      </Stack.Protected>
      <Stack.Screen name="yasal/[tur]" options={{ animation: 'slide_from_right' }} />
      {/* Grup bağlantısı: girişsiz de açılır; etiketi saklayıp girişe yönlendirir. */}
      <Stack.Screen name="g/[etiket]" options={{ animation: 'fade' }} />
      {/* Gönderi bağlantısı: aynı şekilde girişsiz açılır. */}
      <Stack.Screen name="p/[id]" options={{ animation: 'fade' }} />
      {/* Arkadaş daveti: aynı şekilde girişsiz açılır. */}
      <Stack.Screen name="d/[kod]" options={{ animation: 'fade' }} />
      <Stack.Protected guard={!kullanici}>
        <Stack.Screen name="giris" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
    ) : null}
    {hazir ? <YasKapisi /> : null}
    <AcilisKatmani hazir={hazir} />
    </>
  );
}

function Kok() {
  const { koyu, renkler: c } = useTema();
  const taban = koyu ? DarkTheme : DefaultTheme;
  const theme = {
    ...taban,
    colors: { ...taban.colors, primary: c.primary, background: c.bg, card: c.surface, text: c.text, border: c.border },
  };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={koyu ? 'light' : 'dark'} />
      <GuncellemeKapisi />
      <OturumSaglayici>
        <AkisSaglayici>
          <BildirimSaglayici>
            <KarsilamaSaglayici>
              <LigSaglayici>
                <GrupSaglayici>
                  <Rotalar />
                </GrupSaglayici>
              </LigSaglayici>
            </KarsilamaSaglayici>
          </BildirimSaglayici>
        </AkisSaglayici>
      </OturumSaglayici>
    </ThemeProvider>
  );
}

function RootLayout() {
  return (
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <TemaSaglayici>
        <FotoYakinlastirmaKatmani>
          <Kok />
        </FotoYakinlastirmaKatmani>
      </TemaSaglayici>
    </GestureHandlerRootView>
  );
}

export default hataTakibiSarmala(RootLayout);
