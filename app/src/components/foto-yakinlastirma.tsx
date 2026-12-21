import { Image } from 'expo-image';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import Animated, { measure, useAnimatedRef, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/**
 * Akıştaki fotoğrafı kartın üstünde iki parmakla yakınlaştırma (Instagram gibi).
 * Fotoğraf uygulamanın en üst katmanında büyür, arka plan koyulaşır; parmaklar
 * bırakılınca yerine döner. Katman kökte bir kez kurulur; kartlar `KartFotoYakinlastir` ile sarılır.
 */
type Katman = {
  px: SharedValue<number>;
  py: SharedValue<number>;
  pw: SharedValue<number>;
  ph: SharedValue<number>;
  olcek: SharedValue<number>;
  tx: SharedValue<number>;
  ty: SharedValue<number>;
  yaricap: SharedValue<number>;
  goster: (u: string | null) => void;
  aktif: boolean;
};

const Baglam = createContext<Katman | null>(null);

export function FotoYakinlastirmaKatmani({ children }: { children: ReactNode }) {
  const [uri, setUri] = useState<string | null>(null);
  const px = useSharedValue(0);
  const py = useSharedValue(0);
  const pw = useSharedValue(0);
  const ph = useSharedValue(0);
  const olcek = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const yaricap = useSharedValue(0);
  const deger = useMemo<Katman>(
    () => ({ px, py, pw, ph, olcek, tx, ty, yaricap, goster: setUri, aktif: uri !== null }),
    [px, py, pw, ph, olcek, tx, ty, yaricap, uri],
  );

  const perde = useAnimatedStyle(() => ({ opacity: Math.min(Math.max((olcek.value - 1) / 0.8, 0), 0.78) }));
  const foto = useAnimatedStyle(() => ({
    left: px.value,
    top: py.value,
    width: pw.value,
    height: ph.value,
    borderRadius: yaricap.value,
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: olcek.value }],
  }));

  return (
    <Baglam.Provider value={deger}>
      {children}
      {uri ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Animated.View style={[StyleSheet.absoluteFill, styles.perde, perde]} />
          <Animated.View style={[styles.foto, foto]}>
            <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Animated.View>
        </View>
      ) : null}
    </Baglam.Provider>
  );
}

/** Kökteki katman yakınlaştırma yaparken true; akış listesi bu sırada kaymasın diye. */
export function useFotoYakinlastirmaAktif() {
  return useContext(Baglam)?.aktif ?? false;
}

/** Çocuğu (kart fotoğrafı) iki parmak hareketiyle katmanda büyütür. Tek dokunuş çocuğa geçer. */
export function KartFotoYakinlastir({ uri, yaricap = 0, children }: { uri: string; yaricap?: number; children: ReactNode }) {
  const k = useContext(Baglam);
  const yedek = {
    px: useSharedValue(0),
    py: useSharedValue(0),
    pw: useSharedValue(0),
    ph: useSharedValue(0),
    olcek: useSharedValue(1),
    tx: useSharedValue(0),
    ty: useSharedValue(0),
    yaricap: useSharedValue(0),
  };
  const { px, py, pw, ph, olcek, tx, ty, yaricap: kYaricap } = k ?? yedek;
  const ref = useAnimatedRef<Animated.View>();
  const gizle = useSharedValue(0);
  const f0x = useSharedValue(0);
  const f0y = useSharedValue(0);
  const basladi = useSharedValue(false);
  const kapali = !k;

  const goster = (u: string | null) => k?.goster(u);

  const tutam = usePinchGesture({
    enabled: !kapali,
    onActivate: (e) => {
      'worklet';
      const m = measure(ref);
      if (!m) return;
      px.value = m.pageX;
      py.value = m.pageY;
      pw.value = m.width;
      ph.value = m.height;
      kYaricap.value = yaricap;
      olcek.value = 1;
      tx.value = 0;
      ty.value = 0;
      f0x.value = e.focalX;
      f0y.value = e.focalY;
      basladi.value = true;
      gizle.value = 1;
      scheduleOnRN(goster, uri);
    },
    onUpdate: (e) => {
      'worklet';
      if (!basladi.value) return;
      const o = Math.min(Math.max(e.scale, 1), 4);
      const cx = pw.value / 2;
      const cy = ph.value / 2;
      olcek.value = o;
      tx.value = (f0x.value - cx) * (1 - o) + (e.focalX - f0x.value);
      ty.value = (f0y.value - cy) * (1 - o) + (e.focalY - f0y.value);
    },
    onFinalize: () => {
      'worklet';
      if (!basladi.value) return;
      basladi.value = false;
      const sure = { duration: 220 };
      tx.value = withTiming(0, sure);
      ty.value = withTiming(0, sure);
      olcek.value = withTiming(1, sure, (bitti) => {
        if (!bitti) return;
        gizle.value = 0;
        scheduleOnRN(goster, null);
      });
    },
  });

  const stil = useAnimatedStyle(() => ({ opacity: 1 - gizle.value }));

  return (
    <GestureDetector gesture={tutam}>
      <Animated.View ref={ref} collapsable={false} style={stil}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  perde: { backgroundColor: '#000000' },
  foto: { position: 'absolute', overflow: 'hidden' },
});
