import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

const SATIR = 40;
const GORUNEN = 5;
export const DAKIKA_ADIM = 5;

/** Kaydırmalı tek sütun: ortadaki değer seçilidir; yukarı ve aşağıdakiler soluklaşır. */
function Teker({ degerler, deger, onDegis, etiket }: { degerler: number[]; deger: number; onDegis: (d: number) => void; etiket: string }) {
  const c = useTheme();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [orta, setOrta] = useState(() => Math.max(0, degerler.indexOf(deger)));
  // Değer dışarıdan değişirse (hızlı saat seçimi) teker oraya kayar.
  useEffect(() => {
    const i = degerler.indexOf(deger);
    if (i < 0 || i === orta) return;
    setOrta(i);
    ref.current?.scrollTo({ y: i * SATIR, animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deger, degerler]);
  const bitti = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(degerler.length - 1, Math.round(e.nativeEvent.contentOffset.y / SATIR)));
    if (i !== orta) {
      hafifTitresim();
      setOrta(i);
    }
    if (degerler[i] !== deger) onDegis(degerler[i]);
  };
  return (
    <View style={{ height: SATIR * GORUNEN, width: 74 }} accessible accessibilityRole="adjustable" accessibilityLabel={`${etiket} ${String(deger).padStart(2, '0')}`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const i = degerler.indexOf(deger) + (e.nativeEvent.actionName === 'increment' ? 1 : -1);
        if (i >= 0 && i < degerler.length) onDegis(degerler[i]);
      }}>
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={SATIR}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: orta * SATIR }}
        contentContainerStyle={{ paddingVertical: SATIR * 2 }}
        onMomentumScrollEnd={bitti}
        onScrollEndDrag={(e) => {
          if (Math.abs(e.nativeEvent.velocity?.y ?? 0) < 0.05) bitti(e);
        }}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.y / SATIR);
          if (i !== orta && i >= 0 && i < degerler.length) setOrta(i);
        }}>
        {degerler.map((d, i) => {
          const uzak = Math.abs(i - orta);
          return (
            <View key={d} style={styles.satir}>
              <Text style={[styles.deger, { color: c.text, opacity: uzak === 0 ? 1 : uzak === 1 ? 0.55 : 0.25, fontSize: uzak === 0 ? 30 : 21, fontWeight: uzak === 0 ? '800' : '600' }]}>
                {String(d).padStart(2, '0')}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const SAATLER = Array.from({ length: 24 }, (_, i) => i);
const DAKIKALAR = Array.from({ length: 60 / DAKIKA_ADIM }, (_, i) => i * DAKIKA_ADIM);

/** Saat seçici: iki kaydırmalı teker (saat 1'er, dakika 5'er); ortadaki satır vurgulu bir bantta. */
export function SaatCarki({ saat, dakika, onSaat, onDakika }: { saat: number; dakika: number; onSaat: (s: number) => void; onDakika: (d: number) => void }) {
  const c = useTheme();
  return (
    <View style={styles.kap}>
      <View style={[styles.bant, { backgroundColor: c.kartIc }]} pointerEvents="none" />
      <Teker degerler={SAATLER} deger={saat} onDegis={onSaat} etiket="Saat" />
      <Text style={[styles.iki, { color: c.text }]}>:</Text>
      <Teker degerler={DAKIKALAR} deger={dakika - (dakika % DAKIKA_ADIM)} onDegis={onDakika} etiket="Dakika" />
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, height: SATIR * GORUNEN },
  bant: { position: 'absolute', left: 0, right: 0, top: SATIR * 2 - 3, height: SATIR + 6, borderRadius: 14 },
  satir: { height: SATIR, alignItems: 'center', justifyContent: 'center' },
  deger: { textAlign: 'center' },
  iki: { fontSize: 28, fontWeight: '800', marginTop: -4 },
});
