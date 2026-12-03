import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useHareketAzalt } from '@/components/hareket';
import { useTheme } from '@/theme';

const CIZGI = 22;

/**
 * Marka motifi: asfaltın orta şeridi (kesik çizgi). Başlıkların altında ve boş durumlarda hafif bir kimlik katar.
 * Çizgiler çok yavaşça sola akar ("yol gidiyor"); hareketi azalt açıksa durur.
 */
export function YolSeridi({ adet = 9, style }: { adet?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const azalt = useHareketAzalt();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const aralik = adet > 1 && w > 0 ? Math.max(4, (w - adet * CIZGI) / (adet - 1)) : 8;
  const periyot = CIZGI + aralik;
  useEffect(() => {
    if (!w || azalt) return;
    x.setValue(0);
    const d = Animated.loop(Animated.timing(x, { toValue: 1, duration: 4200, easing: Easing.linear, useNativeDriver: true }));
    d.start();
    return () => d.stop();
  }, [w, azalt, x]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.kap, style]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? (
        <Animated.View style={[styles.sira, { width: (adet + 2) * periyot, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, -periyot] }) }] }]}>
          {Array.from({ length: adet + 2 }, (_, i) => (
            <View key={i} style={[styles.cizgi, { backgroundColor: c.border, marginRight: aralik }]} />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { alignSelf: 'stretch', height: 4, overflow: 'hidden', justifyContent: 'center' },
  sira: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  cizgi: { width: CIZGI, height: 4, borderRadius: 2 },
});
