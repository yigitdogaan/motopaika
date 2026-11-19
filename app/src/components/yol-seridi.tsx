import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/** Marka motifi: asfaltın orta şeridi (kesik çizgi). Başlıkların altında ve boş durumlarda hafif bir kimlik katar. */
export function YolSeridi({ adet = 9, style }: { adet?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.kap, style]}>
      {Array.from({ length: adet }, (_, i) => (
        <View key={i} style={[styles.cizgi, { backgroundColor: c.border }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'stretch' },
  cizgi: { width: 22, height: 4, borderRadius: 2 },
});
