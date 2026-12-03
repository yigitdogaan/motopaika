import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLigPaylasti } from '@/lib/lig';
import { radius, spacing, useTheme } from '@/theme';

const ANAHTAR = 'roteri.lig.ipucu.v1';

/** Lig ipucu balonunun durumu: ilk paylaşımını yapmamış kullanıcıya bir kez gösterilir; kapatılınca ya da kupaya basılınca bir daha çıkmaz. */
export function useLigIpucu() {
  const paylasti = useLigPaylasti();
  const [goruldu, setGoruldu] = useState<boolean | null>(null);
  useEffect(() => {
    let iptal = false;
    AsyncStorage.getItem(ANAHTAR)
      .then((v) => {
        if (!iptal) setGoruldu(v === '1');
      })
      .catch(() => {
        if (!iptal) setGoruldu(true);
      });
    return () => {
      iptal = true;
    };
  }, []);
  const kapat = useCallback(() => {
    setGoruldu(true);
    AsyncStorage.setItem(ANAHTAR, '1').catch(() => {});
  }, []);
  return { gorunur: paylasti === false && goruldu === false, kapat };
}

/** Kupa düğmesinin üstünde duran küçük balon (sağ alt köşedeki düğmeye bakar). */
export function LigIpucu({ gorunur, kapat, alt }: { gorunur: boolean; kapat: () => void; alt: number }) {
  const c = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!gorunur) return;
    Animated.timing(v, { toValue: 1, duration: 320, delay: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const t = setTimeout(kapat, 12000);
    return () => clearTimeout(t);
  }, [gorunur, kapat, v]);
  if (!gorunur) return null;
  return (
    <Animated.View
      style={[styles.kap, { bottom: alt, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
      pointerEvents="box-none">
      <Pressable onPress={kapat} accessibilityRole="button" accessibilityLabel="İpucunu kapat" style={[styles.balon, { backgroundColor: c.surfaceAlt, borderColor: c.primary }]}>
        <Text style={[styles.yazi, { color: c.text }]}>Lig, ilk paylaşımından sonra açılır</Text>
      </Pressable>
      <View style={[styles.ok, { backgroundColor: c.surfaceAlt, borderColor: c.primary }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kap: { position: 'absolute', right: 16, alignItems: 'flex-end', zIndex: 30 },
  balon: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 9, maxWidth: 230 },
  yazi: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  ok: { width: 12, height: 12, marginRight: 30, marginTop: -7, borderRightWidth: 1, borderBottomWidth: 1, transform: [{ rotate: '45deg' }] },
});
