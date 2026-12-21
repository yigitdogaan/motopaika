import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { useLigPaylasti } from '@/lib/lig';
import { useTheme } from '@/theme';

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

/** Başlıktaki kupa simgesinin altında duran küçük balon (oku yukarı, kupaya bakar). */
export function LigIpucu({ gorunur, kapat, ust, sag }: { gorunur: boolean; kapat: () => void; ust: number; sag: number }) {
  const c = useTheme();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!gorunur) return;
    Animated.timing(v, { toValue: 1, duration: 320, delay: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const t = setTimeout(kapat, 12000);
    return () => clearTimeout(t);
  }, [gorunur, kapat, v]);
  if (!gorunur) return null;
  return (
    <Animated.View
      style={[styles.kap, { top: ust, right: sag, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }]}
      pointerEvents="box-none">
      <View style={[styles.ok, { backgroundColor: c.surfaceAlt, borderColor: `${c.primary}80` }]} />
      <Pressable onPress={kapat} accessibilityRole="button" accessibilityLabel="İpucunu kapat" style={[styles.balon, { backgroundColor: c.surfaceAlt, borderColor: `${c.primary}80` }]}>
        <Ikon ad="kupa" dolu boyut={16} renk={c.primary} />
        <Text style={[styles.yazi, { color: c.text }]}>Lig, ilk paylaşımından sonra açılır</Text>
        <Ikon ad="kapat" boyut={14} renk={c.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kap: { position: 'absolute', alignItems: 'flex-end', zIndex: 30 },
  balon: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, maxWidth: 270 },
  yazi: { fontSize: 13, fontWeight: '700', lineHeight: 18, flexShrink: 1 },
  ok: { width: 12, height: 12, marginRight: 5, marginBottom: -7, borderLeftWidth: 1, borderTopWidth: 1, transform: [{ rotate: '45deg' }], zIndex: 2 },
});
