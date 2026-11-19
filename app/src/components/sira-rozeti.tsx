import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

const ALTIN = '#F5B700';
const GUMUS = '#B8C0CC';
const BRONZ = '#CD7F32';

/**
 * Avatarın köşesine konan lig sırası rozeti: 1-3 altın/gümüş/bronz, 4-10 nötr. `boyut` rozetin çapıdır.
 * `parilti`: ilk üçte rozetin çevresinde yavaş bir ışıma döner (yalnız lig ekranında; akışta kullanılmaz).
 */
export function SiraRozeti({ sira, boyut = 20, parilti = false }: { sira: number; boyut?: number; parilti?: boolean }) {
  const c = useTheme();
  const madalya = sira <= 3;
  const zemin = sira === 1 ? ALTIN : sira === 2 ? GUMUS : sira === 3 ? BRONZ : c.surfaceAlt;
  const yazi = madalya ? '#121212' : c.text;
  const nabiz = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!parilti || !madalya) return;
    const d = Animated.loop(
      Animated.sequence([
        Animated.timing(nabiz, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(nabiz, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    d.start();
    return () => d.stop();
  }, [parilti, madalya, nabiz]);
  return (
    <View style={{ width: boyut, height: boyut }}>
      {parilti && madalya ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.hale,
            {
              backgroundColor: zemin,
              opacity: nabiz.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.45] }),
              transform: [{ scale: nabiz.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
            },
          ]}
        />
      ) : null}
      <View
        accessible
        accessibilityLabel={`Ligde ${sira}. sıra`}
        style={[styles.kap, { width: boyut, height: boyut, borderRadius: boyut / 2, backgroundColor: zemin, borderColor: c.bg, borderWidth: Math.max(1.5, boyut / 10) }]}>
        <Text style={{ color: yazi, fontSize: boyut * (sira >= 10 ? 0.42 : 0.5), fontWeight: '900' }} allowFontScaling={false}>
          {sira}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { alignItems: 'center', justifyContent: 'center' },
  hale: { ...StyleSheet.absoluteFill, borderRadius: 999 },
});

/** Avatar kutusunun sağ alt köşesine yerleşen sarmalayıcı konumu. */
export const rozetKonumu = { position: 'absolute', right: -4, bottom: -4 } as const;
