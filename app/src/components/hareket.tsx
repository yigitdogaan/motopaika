import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Ikon } from '@/components/ikon';
import { useTheme } from '@/theme';

/**
 * Küçük, tek seferlik hareketler. Sistemde "hareketi azalt" açıksa hiçbiri oynamaz.
 * Yalnız transform/opaklık animasyonları yerel sürücüyle çalışır (Android'de güvenli olanlar).
 */

export function useHareketAzalt(): boolean {
  const [azalt, setAzalt] = useState(false);
  useEffect(() => {
    let iptal = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (!iptal) setAzalt(v);
      })
      .catch(() => {});
    const abone = AccessibilityInfo.addEventListener('reduceMotionChanged', setAzalt);
    return () => {
      iptal = true;
      abone.remove();
    };
  }, []);
  return azalt;
}

/** Çocuklarına dokunulunca hafifçe küçülüp yaylanarak geri döner (dokunmayı engellemez). */
export function Yaylan({ children, olcek = 0.92, style }: { children: ReactNode; olcek?: number; style?: StyleProp<ViewStyle> }) {
  const s = useRef(new Animated.Value(1)).current;
  const azalt = useHareketAzalt();
  const bas = () => {
    if (azalt) return;
    Animated.spring(s, { toValue: olcek, friction: 7, tension: 300, useNativeDriver: true }).start();
  };
  const birak = () => {
    if (azalt) return;
    Animated.spring(s, { toValue: 1, friction: 4, tension: 220, useNativeDriver: true }).start();
  };
  return (
    <Animated.View style={[style, { transform: [{ scale: s }] }]} onTouchStart={bas} onTouchEnd={birak} onTouchCancel={birak}>
      {children}
    </Animated.View>
  );
}

/** Seçilince ikon yaylanarak yerine oturur (alt menü). */
export function SekmeYayi({ secili, children }: { secili: boolean; children: ReactNode }) {
  const s = useRef(new Animated.Value(1)).current;
  const ilk = useRef(true);
  const azalt = useHareketAzalt();
  useEffect(() => {
    if (ilk.current) {
      ilk.current = false;
      return;
    }
    if (!secili || azalt) return;
    s.setValue(0.7);
    Animated.spring(s, { toValue: 1, friction: 4, tension: 200, useNativeDriver: true }).start();
  }, [secili, azalt, s]);
  return <Animated.View style={{ transform: [{ scale: s }] }}>{children}</Animated.View>;
}

/** Açılışta aşağıdan süzülerek ve belirerek gelir (alt menü). */
export function Suzul({ children, style, gecikme = 150, mesafe = 36 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gecikme?: number; mesafe?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const azalt = useHareketAzalt();
  useEffect(() => {
    if (azalt) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, { toValue: 1, duration: 520, delay: gecikme, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [azalt, gecikme, v]);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [mesafe, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const gorulenKartlar = new Set<string>();

/** Liste öğesi ilk kez görününce aşağıdan hafifçe kayarak belirir; kaydırırken ve yenilerken yeniden oynamaz. */
export function KartGirisi({ id, index, children }: { id: string; index: number; children: ReactNode }) {
  const azalt = useHareketAzalt();
  const yeni = useRef(!gorulenKartlar.has(id) && index < 8).current;
  const v = useRef(new Animated.Value(yeni ? 0 : 1)).current;
  useEffect(() => {
    gorulenKartlar.add(id);
    if (!yeni) return;
    if (azalt) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, { toValue: 1, duration: 340, delay: index * 45, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [id, index, yeni, azalt, v]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>;
}

/** Büyüyerek ve yukarı çıkarak belirir (Lig podyumu). */
export function Cikis({ children, gecikme = 0, style }: { children: ReactNode; gecikme?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  const azalt = useHareketAzalt();
  useEffect(() => {
    if (azalt) {
      v.setValue(1);
      return;
    }
    Animated.spring(v, { toValue: 1, friction: 6, tension: 90, delay: gecikme, useNativeDriver: true }).start();
  }, [azalt, gecikme, v]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

/** Metin değişince eski değer yukarı kayıp çıkar, yenisi alttan gelir (sayaçlar). */
export function Sayac({ metin, boyut = 13, style }: { metin: string; boyut?: number; style?: StyleProp<TextStyle> }) {
  const h = Math.ceil(boyut * 1.4);
  const azalt = useHareketAzalt();
  const son = useRef(metin);
  const [onceki, setOnceki] = useState<string | null>(null);
  const [yon, setYon] = useState(1);
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (son.current === metin) return;
    const eski = son.current;
    son.current = metin;
    if (azalt) return;
    const a = parseFloat(eski);
    const b = parseFloat(metin);
    setYon(!Number.isNaN(a) && !Number.isNaN(b) && b < a ? -1 : 1);
    setOnceki(eski);
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => setOnceki(null));
  }, [metin, azalt, v]);
  const duz = [{ fontSize: boyut, lineHeight: h }, style];
  return (
    <View style={{ height: h, overflow: 'hidden', justifyContent: 'center' }}>
      <Animated.Text
        style={[duz, onceki !== null && { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [yon * h, 0] }) }] }]}>
        {metin}
      </Animated.Text>
      {onceki !== null ? (
        <Animated.Text
          style={[duz, StyleSheet.absoluteFill, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -yon * h] }) }] }]}>
          {onceki}
        </Animated.Text>
      ) : null}
    </View>
  );
}

const AnimYol = Animated.createAnimatedComponent(Path);

/** Çizilerek beliren onay işareti. */
export function TikCizimi({ boyut = 16, renk, kalinlik = 3 }: { boyut?: number; renk: string; kalinlik?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const azalt = useHareketAzalt();
  useEffect(() => {
    if (azalt) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, { toValue: 1, duration: 380, delay: 80, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [azalt, v]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: boyut, height: boyut }}>
      <Svg width={boyut} height={boyut} viewBox="0 0 24 24">
        <AnimYol
          d="M4.5 12.5 L9.5 17.5 L19.5 6.5"
          fill="none"
          stroke={renk}
          strokeWidth={kalinlik}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="22 22"
          strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [22, 0] })}
        />
      </Svg>
    </View>
  );
}

/** Birkaç kez hafifçe sallanır, sonra durur (hava uyarısı ikonu). */
export function Sallan({ children, tekrar = 3 }: { children: ReactNode; tekrar?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const azalt = useHareketAzalt();
  useEffect(() => {
    if (azalt) return;
    const adim = (to: number) => Animated.timing(v, { toValue: to, duration: 160, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const dizi: Animated.CompositeAnimation[] = [];
    for (let i = 0; i < tekrar; i++) dizi.push(adim(1), adim(-1));
    dizi.push(adim(0));
    Animated.sequence([Animated.delay(400), ...dizi]).start();
  }, [azalt, tekrar, v]);
  return <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] }) }] }}>{children}</Animated.View>;
}

/** Yükleniyor göstergesi: yol çizgisi üstünde ilerleyen küçük motosiklet. */
export function MotorYol({ genislik = 88 }: { genislik?: number }) {
  const c = useTheme();
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const d = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    d.start();
    return () => d.stop();
  }, [x]);
  return (
    <View style={{ width: genislik, height: 22, justifyContent: 'flex-end' }} accessibilityLabel="Yenileniyor" accessible>
      <View style={{ height: 3, borderRadius: 2, backgroundColor: c.border }} />
      <Animated.View style={{ position: 'absolute', left: 0, bottom: 3, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-4, genislik - 18] }) }] }}>
        <Ikon ad="motor" boyut={18} renk={c.primary} />
      </Animated.View>
    </View>
  );
}

/** Listeden öğe çıkarılırken (silme/kaldırma) satırların kayarak kapanmasını sağlar; durum güncellemesinden hemen önce çağır. */
export function listeAnimasyonu(): void {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
}

