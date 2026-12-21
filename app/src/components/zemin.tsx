import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * Kartın arkasına serilen yumuşak doğrusal geçiş (ör. ilk ipucu kartı, sabit sürüş bileti).
 * Ebeveyn `overflow: 'hidden'` ve köşe yarıçapı vermeli.
 */
export function Degrade({ renkler, aci = 160, style }: { renkler: [string, string]; /** CSS'teki gibi derece. */ aci?: number; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/:/g, '');
  const r = ((aci - 90) * Math.PI) / 180;
  const x = Math.cos(r) / 2;
  const y = Math.sin(r) / 2;
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1={0.5 - x} y1={0.5 - y} x2={0.5 + x} y2={0.5 + y}>
            <Stop offset={0} stopColor={renkler[0]} />
            <Stop offset={0.6} stopColor={renkler[1]} />
            <Stop offset={1} stopColor={renkler[1]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Arkadan gelen hafif sarı ışık (giriş, tanıtım çizimi). */
export function Isik({ renk = '#FFB800', opaklik = 0.1, style }: { renk?: string; opaklik?: number; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/:/g, '');
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset={0} stopColor={renk} stopOpacity={opaklik} />
            <Stop offset={1} stopColor={renk} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Fotoğrafın altını zemin rengine doğru karartan dikey geçiş (yazı okunur kalsın). `ust`: üstten de hafif karartır. */
export function Perde({ renk, ust = false, style }: { renk: string; ust?: boolean; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/:/g, '');
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1={0} y1={0} x2={0} y2={1}>
            <Stop offset={0} stopColor="#000000" stopOpacity={ust ? 0.45 : 0} />
            <Stop offset={0.22} stopColor="#000000" stopOpacity={0} />
            <Stop offset={0.55} stopColor={renk} stopOpacity={0.15} />
            <Stop offset={0.82} stopColor={renk} stopOpacity={0.8} />
            <Stop offset={1} stopColor={renk} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
