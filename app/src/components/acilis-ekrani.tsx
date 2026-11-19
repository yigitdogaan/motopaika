import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { palette } from '@/theme';

/** Roteri logosundaki "R" harfi (iki parça: gövde + bacak). Sınırlar: 437 × 413,5. */
export const R_YOLU =
  'M0,0 H308 A129,129 0 0 1 308,258 H283 V174 H304.5 A43.5,43.5 0 0 0 304.5,87 H87 V413.5 H0 Z M127,128.5 H214 A198,198 0 0 0 437,324.9 V413.5 H412 A285,285 0 0 1 127,128.5 Z';

export function RHarfi({ boyut, renk }: { boyut: number; renk: string }) {
  return (
    <Svg width={(boyut * 437) / 413.5} height={boyut} viewBox="0 0 437 413.5" accessibilityLabel="Roteri">
      <Path d={R_YOLU} fill={renk} fillRule="nonzero" />
    </Svg>
  );
}

const EN_AZ_MS = 2500;

// Uygulama ikonundaki yol ve nokta (1024 × 1024 birimlik çizim alanı). Yol soldan girip sağ üste çıkar, nokta yolun üstünde durur.
const YOL_ORTA = 'M -40 925 C 250 845, 520 835, 640 735 C 780 615, 900 470, 1070 255';
const YOL_KALINLIK = 145;
const R_SOL = 274;
const R_UST = 287;
const R_EN = 476;
const R_BOY = 450;
const NOKTA_HEDEF = { x: 908, y: 361 };
const NOKTA_YARICAP = 48;

/** Kübik Bézier noktaları: iki parça halinde örneklenir. */
function yolOrnekleri() {
  const parcalar = [
    [[-40, 925], [250, 845], [520, 835], [640, 735]],
    [[640, 735], [780, 615], [900, 470], [1070, 255]],
  ];
  const noktalar: { x: number; y: number }[] = [];
  parcalar.forEach((p, k) => {
    for (let i = k === 0 ? 0 : 1; i <= 40; i++) {
      const t = i / 40;
      const u = 1 - t;
      noktalar.push({
        x: u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
        y: u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1],
      });
    }
  });
  return noktalar;
}
const ORNEK = yolOrnekleri();
// Hedef noktaya en yakın örnek: noktanın yolculuğu burada biter.
const BITIS = ORNEK.reduce((en, n, i) => (Math.hypot(n.x - NOKTA_HEDEF.x, n.y - NOKTA_HEDEF.y) < Math.hypot(ORNEK[en].x - NOKTA_HEDEF.x, ORNEK[en].y - NOKTA_HEDEF.y) ? i : en), 0);
const KULLAN = ORNEK.slice(0, BITIS + 1);
const ARALIK = KULLAN.map((_, i) => i / (KULLAN.length - 1));
let UZUNLUK = 0;
for (let i = 1; i < ORNEK.length; i++) UZUNLUK += Math.hypot(ORNEK[i].x - ORNEK[i - 1].x, ORNEK[i].y - ORNEK[i - 1].y);

const AnimYol = Animated.createAnimatedComponent(Path);
const AnimNokta = Animated.createAnimatedComponent(Circle);

/**
 * Açılış katmanı: koyu zeminde önce uygulama ikonundaki yol çizilir, üstünde bir nokta gezip yerinde durur,
 * ardından R logosu belirir. Oturum hazır olunca (en az 2,5 sn sonra) yumuşakça kaybolur.
 * Ana ekranın üstünde durduğu için geçiş kesintisiz olur.
 */
export function AcilisKatmani({ hazir }: { hazir: boolean }) {
  const yol = useRef(new Animated.Value(0)).current; // yolun çizilmesi
  const nokta = useRef(new Animated.Value(0)).current; // noktanın yolculuğu
  const logo = useRef(new Animated.Value(0)).current; // R'nin belirmesi
  const cikis = useRef(new Animated.Value(1)).current;
  const [sureDoldu, setSureDoldu] = useState(false);
  const [bitti, setBitti] = useState(false);
  const { width } = useWindowDimensions();
  const alan = width;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(yol, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        Animated.timing(nokta, { toValue: 1, duration: 1450, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      ]),
      Animated.timing(logo, { toValue: 1, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();
    const t = setTimeout(() => setSureDoldu(true), EN_AZ_MS);
    return () => clearTimeout(t);
  }, [yol, nokta, logo]);

  useEffect(() => {
    if (!hazir || !sureDoldu) return;
    Animated.timing(cikis, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => setBitti(true));
  }, [hazir, sureDoldu, cikis]);

  if (bitti) return null;

  const cx = nokta.interpolate({ inputRange: ARALIK, outputRange: KULLAN.map((n) => n.x) });
  const cy = nokta.interpolate({ inputRange: ARALIK, outputRange: KULLAN.map((n) => n.y) });
  const olcek = alan / 1024;

  return (
    <Animated.View style={[styles.kap, { opacity: cikis }]} pointerEvents={hazir && sureDoldu ? 'none' : 'auto'}>
      <View style={{ width: alan, height: alan }} accessibilityLabel="Roteri">
        <Svg width={alan} height={alan} viewBox="0 0 1024 1024">
          <AnimYol
            d={YOL_ORTA}
            fill="none"
            stroke={palette.dark.primary}
            strokeOpacity={0.22}
            strokeWidth={YOL_KALINLIK}
            strokeLinecap="butt"
            strokeDasharray={`${UZUNLUK} ${UZUNLUK}`}
            strokeDashoffset={yol.interpolate({ inputRange: [0, 1], outputRange: [UZUNLUK, 0] })}
          />
          <AnimNokta cx={cx} cy={cy} r={NOKTA_YARICAP} fill={palette.dark.primary} />
        </Svg>
        <Animated.View
          style={{
            position: 'absolute',
            left: R_SOL * olcek,
            top: R_UST * olcek,
            opacity: logo,
            transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
          }}>
          <RHarfi boyut={R_BOY * olcek} renk={palette.dark.primary} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kap: { ...StyleSheet.absoluteFill, backgroundColor: palette.dark.bg, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
});
