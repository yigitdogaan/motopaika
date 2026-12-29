import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { medyaKaynagi } from '@/lib/gorsel';

const EN_AZ = 1;
const EN_COK = 4;
const CIFT_DOKUNUS = 2.5;
const YAY = { damping: 22, stiffness: 220, mass: 0.6 };

function sinirla(d: number, alt: number, ust: number) {
  'worklet';
  return Math.min(Math.max(d, alt), ust);
}

/**
 * Tam ekran fotoğraf: iki parmakla 1x–4x, çift dokunuşla 2,5x, yakınken sürükleme,
 * yakın değilken aşağı çekince kapanma. `onYakinlik` galeri kaydırmasını kilitlemek için.
 */
export function YakinlastirilabilirFoto({
  uri,
  en,
  boy,
  onYakinlik,
  onKapat,
  sifirla,
  erisimEtiketi,
}: {
  uri: string;
  en: number;
  boy: number;
  onYakinlik?: (yakin: boolean) => void;
  onKapat?: () => void;
  /** Değişince yakınlık sıfırlanır (ör. başka sayfaya geçildiğinde). */
  sifirla?: unknown;
  erisimEtiketi?: string;
}) {
  const olcek = useSharedValue(1);
  const kayitliOlcek = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const kayitliX = useSharedValue(0);
  const kayitliY = useSharedValue(0);
  const cekis = useSharedValue(0);
  const yakin = useSharedValue(false);
  const yakinDegil = useDerivedValue(() => !yakin.value && !!onKapat);

  useEffect(() => {
    olcek.value = 1;
    kayitliOlcek.value = 1;
    x.value = 0;
    y.value = 0;
    kayitliX.value = 0;
    kayitliY.value = 0;
    yakin.value = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sifirla, uri]);

  const bildir = (v: boolean) => onYakinlik?.(v);

  const yerlestir = (o: number, hedefX: number, hedefY: number, anim: boolean) => {
    'worklet';
    const mx = (en * (o - 1)) / 2;
    const my = (boy * (o - 1)) / 2;
    const nx = sinirla(hedefX, -mx, mx);
    const ny = sinirla(hedefY, -my, my);
    if (anim) {
      olcek.value = withSpring(o, YAY);
      x.value = withSpring(nx, YAY);
      y.value = withSpring(ny, YAY);
    } else {
      olcek.value = o;
      x.value = nx;
      y.value = ny;
    }
    kayitliOlcek.value = o;
    kayitliX.value = nx;
    kayitliY.value = ny;
    const simdi = o > 1.01;
    if (simdi !== yakin.value) {
      yakin.value = simdi;
      scheduleOnRN(bildir, simdi);
    }
  };

  const tutam = usePinchGesture({
    onBegin: () => {
      'worklet';
      kayitliOlcek.value = olcek.value;
      kayitliX.value = x.value;
      kayitliY.value = y.value;
      if (!yakin.value) {
        yakin.value = true;
        scheduleOnRN(bildir, true);
      }
    },
    onUpdate: (e) => {
      'worklet';
      const o = sinirla(kayitliOlcek.value * e.scale, 0.85, EN_COK * 1.25);
      const fx = e.focalX - en / 2;
      const fy = e.focalY - boy / 2;
      const oran = o / kayitliOlcek.value;
      olcek.value = o;
      x.value = fx - (fx - kayitliX.value) * oran;
      y.value = fy - (fy - kayitliY.value) * oran;
    },
    onFinalize: () => {
      'worklet';
      const o = sinirla(olcek.value, EN_AZ, EN_COK);
      if (o <= 1.01) yerlestir(1, 0, 0, true);
      else yerlestir(o, x.value * (o / olcek.value), y.value * (o / olcek.value), true);
    },
  });

  const surukle = usePanGesture({
    enabled: yakin,
    maxPointers: 1,
    onBegin: () => {
      'worklet';
      kayitliX.value = x.value;
      kayitliY.value = y.value;
    },
    onUpdate: (e) => {
      'worklet';
      const mx = (en * (olcek.value - 1)) / 2;
      const my = (boy * (olcek.value - 1)) / 2;
      x.value = sinirla(kayitliX.value + e.translationX, -mx, mx);
      y.value = sinirla(kayitliY.value + e.translationY, -my, my);
    },
    onFinalize: () => {
      'worklet';
      kayitliX.value = x.value;
      kayitliY.value = y.value;
    },
  });

  const kapat = () => onKapat?.();
  const asagiCek = usePanGesture({
    enabled: yakinDegil,
    maxPointers: 1,
    activeOffsetY: 18,
    failOffsetX: [-22, 22],
    onUpdate: (e) => {
      'worklet';
      cekis.value = Math.max(0, e.translationY);
    },
    onDeactivate: (e) => {
      'worklet';
      if (cekis.value > 120 || e.velocityY > 900) {
        scheduleOnRN(kapat);
        cekis.value = withTiming(boy, { duration: 160 });
      } else {
        cekis.value = withSpring(0, YAY);
      }
    },
  });

  const ciftDokun = useTapGesture({
    numberOfTaps: 2,
    maxDeltaX: 24,
    maxDeltaY: 24,
    onActivate: (e) => {
      'worklet';
      if (olcek.value > 1.01) {
        yerlestir(1, 0, 0, true);
      } else {
        const fx = e.x - en / 2;
        const fy = e.y - boy / 2;
        yerlestir(CIFT_DOKUNUS, -fx * (CIFT_DOKUNUS - 1), -fy * (CIFT_DOKUNUS - 1), true);
      }
    },
  });

  const hepsi = useSimultaneousGestures(tutam, surukle, asagiCek, ciftDokun);

  const stil = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value + cekis.value },
      { scale: olcek.value * (1 - Math.min(cekis.value / (boy * 2), 0.25)) },
    ],
    opacity: 1 - Math.min(cekis.value / (boy * 1.2), 0.6),
  }));

  return (
    <GestureDetector gesture={hepsi}>
      <View style={{ width: en, height: boy, overflow: 'hidden' }} accessible accessibilityRole="image" accessibilityLabel={erisimEtiketi ?? 'Fotoğraf'} accessibilityHint="İki parmakla ya da çift dokunarak yakınlaştırabilirsin">
        <Animated.View style={[StyleSheet.absoluteFill, stil]}>
          <Image source={medyaKaynagi(uri)} style={StyleSheet.absoluteFill} contentFit="contain" transition={120} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
