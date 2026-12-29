import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StatusBar, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { medyaKaynagi } from '@/lib/gorsel';
import type { AkisGonderisi } from '@/lib/akis';
import { sesDurdur } from '@/lib/ses';
import { sureYazi } from '@/lib/sohbet';

/** Videonun kapağı: ortada oynat düğmesi, altta süre. Süresi dolan videoda kapak soluk kalır ve oynatılamaz. */
export function VideoKapagi({ kapak, sureMs, doldu, bekliyor, style, kucuk, onPress, onLongPress }: { kapak?: string; sureMs?: number; doldu?: boolean; /** Yükleniyor. */ bekliyor?: boolean; style?: StyleProp<ViewStyle>; /** Yeni gönderideki küçük kare. */ kucuk?: boolean; onPress: () => void; onLongPress?: () => void }) {
  const sure = sureMs ? sureYazi(sureMs) : '';
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={bekliyor || (doldu && !onLongPress)}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!doldu }}
      accessibilityLabel={doldu ? 'Videonun süresi doldu' : `Videoyu oynat, ${sure}`}
      style={[styles.kap, style]}>
      {kapak ? <Image source={medyaKaynagi(kapak)} style={[StyleSheet.absoluteFill, doldu && { opacity: 0.35 }]} contentFit="cover" transition={150} /> : null}
      {doldu ? (
        <View style={styles.doldu}>
          <Ikon ad="kumSaati" boyut={18} renk="#FFFFFF" />
          <Text style={styles.dolduYazi}>Videonun süresi doldu</Text>
        </View>
      ) : (
        <View style={[styles.oynat, kucuk && styles.oynatKucuk]}>{bekliyor ? <ActivityIndicator color="#FFFFFF" /> : <Ikon ad="oynat" boyut={kucuk ? 18 : 32} renk="#FFFFFF" />}</View>
      )}
      {sure && !doldu && !kucuk ? (
        <View style={styles.sure} pointerEvents="none">
          <Text style={styles.sureYazi}>{sure}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Akış kartındaki ve gönderi sayfasındaki video. Dokununca tam ekran oynar; akışta kendiliğinden başlamaz. */
export function GonderiVideosu({ g, yukseklik }: { g: AkisGonderisi; yukseklik: number }) {
  const [acik, setAcik] = useState(false);
  return (
    <>
      <VideoKapagi kapak={g.fotoUrl} sureMs={g.videoSureMs} doldu={!g.videoUrl} onPress={() => g.videoUrl && setAcik(true)} style={{ height: yukseklik, borderRadius: 16 }} />
      {acik && g.videoUrl ? <VideoOynatici kaynak={g.videoUrl} onKapat={() => setAcik(false)} /> : null}
    </>
  );
}

function Oynatan({ adres, onHata }: { adres: string; onHata: () => void }) {
  const [basladi, setBasladi] = useState(false);
  // Herkese açık gönderi videosu telefonda saklanır; yeniden izleyince bir daha inmez.
  const oynatici = useVideoPlayer({ uri: adres, useCaching: adres.includes('/object/public/') }, (p) => p.play());
  const { status } = useEvent(oynatici, 'statusChange', { status: oynatici.status });
  useEffect(() => {
    if (status === 'error') onHata();
  }, [status, onHata]);
  return (
    <View style={{ flex: 1 }}>
      <VideoView
        player={oynatici}
        style={{ flex: 1 }}
        contentFit="contain"
        surfaceType="textureView"
        fullscreenOptions={{ enable: false }}
        allowsPictureInPicture={false}
        allowsVideoFrameAnalysis={false}
        buttonOptions={{ showSettings: false, showSeekForward: false, showSeekBackward: false }}
        onFirstFrameRender={() => setBasladi(true)}
      />
      {basladi ? null : <ActivityIndicator color="#FFFFFF" size="large" style={StyleSheet.absoluteFill} pointerEvents="none" />}
    </View>
  );
}

/** Tam ekran video. `kaynak` adres ya da adresi getiren işlevdir (sohbet videosunun adresi açılırken alınır). Yalnız açıkken çizilmelidir. */
export function VideoOynatici({ kaynak, onKapat }: { kaynak: string | (() => Promise<string | null>); onKapat: () => void }) {
  const insets = useSafeAreaInsets();
  const [ilk] = useState(() => kaynak);
  const [adres, setAdres] = useState<string | null>(typeof ilk === 'string' ? ilk : null);
  const [hata, setHata] = useState(false);
  useEffect(() => {
    sesDurdur();
    if (typeof ilk === 'string') return;
    let iptal = false;
    ilk()
      .catch(() => null)
      .then((a) => {
        if (iptal) return;
        if (a) setAdres(a);
        else setHata(true);
      });
    return () => {
      iptal = true;
    };
  }, [ilk]);
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onKapat} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <View style={[styles.tam, { paddingBottom: insets.bottom }]}>
        <View style={[styles.ust, { paddingTop: insets.top + 6 }]}>
          <Pressable onPress={onKapat} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.simge}>
            <Ikon ad="kapat" boyut={25} renk="#FFFFFF" />
          </Pressable>
        </View>
        {hata ? (
          <View style={styles.orta}>
            <Text style={styles.hata}>Video açılamadı. İnternet bağlantını kontrol edip tekrar dene.</Text>
          </View>
        ) : adres ? (
          <Oynatan adres={adres} onHata={() => setHata(true)} />
        ) : (
          <View style={styles.orta}>
            <ActivityIndicator color="#FFFFFF" size="large" />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  kap: { overflow: 'hidden', backgroundColor: '#1B1B1B', alignItems: 'center', justifyContent: 'center' },
  oynat: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
  oynatKucuk: { width: 30, height: 30, borderRadius: 15 },
  sure: { position: 'absolute', right: 10, bottom: 10, height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center' },
  sureYazi: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  doldu: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)' },
  dolduYazi: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  tam: { flex: 1, backgroundColor: '#000000' },
  ust: { flexDirection: 'row', paddingHorizontal: 14, paddingBottom: 8 },
  simge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  hata: { color: '#FFFFFF', fontSize: 15, textAlign: 'center', lineHeight: 21 },
});
