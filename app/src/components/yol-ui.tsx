import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Ikon, type IkonAdi } from '@/components/ikon';
import { useTheme } from '@/theme';

export type DugmeTuru = 'dolu' | 'koyu' | 'kirmizi' | 'sariton' | 'kontur';
export type DugmeBoyu = 'kucuk' | 'orta' | 'buyuk';

const YUKSEKLIK: Record<DugmeBoyu, number> = { kucuk: 34, orta: 46, buyuk: 54 };

/**
 * Hap biçimli düğme (yeni tasarım).
 * - `dolu`: sarı, tek vurgulu ana eylem · `koyu`: gri ikincil · `kirmizi`: tehlikeli · `sariton`: sarı tonlu kenarlı.
 * - `kontur` eski adla gelen çağrılar için `koyu` gibi görünür.
 */
export function Dugme({
  etiket,
  onPress,
  ikon,
  tur = 'dolu',
  boy = 'orta',
  pasif,
  yukleniyor,
  style,
}: {
  etiket: string;
  onPress: () => void;
  ikon?: IkonAdi;
  tur?: DugmeTuru;
  boy?: DugmeBoyu;
  pasif?: boolean;
  yukleniyor?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const t = tur === 'kontur' ? 'koyu' : tur;
  const zemin =
    pasif && t === 'dolu' ? c.surfaceAlt : t === 'dolu' ? c.primary : t === 'kirmizi' ? c.kirmizi : t === 'sariton' ? `${c.primary}1F` : c.surfaceAlt;
  const yazi = pasif && t === 'dolu' ? c.textMuted : t === 'dolu' ? c.onPrimary : t === 'kirmizi' ? '#FFFFFF' : t === 'sariton' ? c.primary : c.text;
  const h = YUKSEKLIK[boy];
  return (
    <Pressable
      onPress={onPress}
      disabled={pasif || yukleniyor}
      accessibilityRole="button"
      accessibilityLabel={etiket}
      accessibilityState={{ disabled: !!pasif, busy: !!yukleniyor }}
      style={({ pressed }) => [
        styles.dugme,
        { height: h, borderRadius: h / 2, paddingHorizontal: boy === 'kucuk' ? 13 : 18, backgroundColor: zemin },
        t === 'sariton' && { borderWidth: 1.5, borderColor: `${c.primary}66` },
        pasif && t !== 'dolu' && { opacity: 0.45 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        style,
      ]}>
      {yukleniyor ? (
        <ActivityIndicator size="small" color={yazi} />
      ) : (
        <>
          {ikon ? <Ikon ad={ikon} boyut={boy === 'kucuk' ? 15 : 18} renk={yazi} /> : null}
          <Text style={[styles.yazi, { color: yazi, fontSize: boy === 'kucuk' ? 13 : boy === 'buyuk' ? 16 : 15 }]} numberOfLines={1}>
            {etiket}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/**
 * Seçilebilir hap (filtre, gün, saat seçimi). Seçiliyken vurgu renginde tonlu zemin ve kenarlık;
 * değilken sade gri zemin.
 */
export function Hap({
  etiket,
  secili,
  onPress,
  ikon,
  renk,
  style,
}: {
  etiket: string;
  secili: boolean;
  style?: StyleProp<ViewStyle>;
  onPress: () => void;
  ikon?: IkonAdi;
  /** Vurgu rengi (kategori rengi); yoksa marka sarısı. */
  renk?: string;
}) {
  const c = useTheme();
  const vurgu = renk ?? c.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: secili }}
      accessibilityLabel={etiket}
      style={({ pressed }) => [
        styles.hap,
        secili ? { backgroundColor: `${vurgu}1F`, borderColor: vurgu } : { backgroundColor: c.kartIc, borderColor: 'transparent' },
        pressed && { transform: [{ scale: 0.96 }] },
        style,
      ]}>
      {ikon ? <Ikon ad={ikon} boyut={14} renk={secili ? vurgu : c.textMuted} /> : null}
      <Text style={[styles.hapYazi, { color: secili ? vurgu : c.text }]}>{etiket}</Text>
    </Pressable>
  );
}

/** Eşit genişlikte seçenekli tek düğme (ör. Koyu / Açık / Sistem, Şimdi / Planlı). */
export function Secmeli<T extends string>({
  secenekler,
  deger,
  onDegis,
  renk,
  style,
}: {
  secenekler: { id: T; ad: string; ikon?: IkonAdi }[];
  deger: T;
  onDegis: (d: T) => void;
  /** Verilirse seçili seçenek bu renkte tonlu olur; yoksa gri vurgu. */
  renk?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View style={[styles.secmeli, { backgroundColor: renk ? 'transparent' : c.kartIc, gap: renk ? 6 : 4, padding: renk ? 0 : 4 }, style]} accessibilityRole="tablist">
      {secenekler.map((s) => {
        const on = s.id === deger;
        const zemin = on ? (renk ? `${renk}1F` : c.surfaceAlt) : renk ? c.kartIc : 'transparent';
        const yazi = on ? (renk ?? c.text) : c.textMuted;
        return (
          <Pressable
            key={s.id}
            onPress={() => onDegis(s.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={s.ad}
            style={[styles.secenek, { backgroundColor: zemin, borderColor: on && renk ? renk : 'transparent', height: renk ? 40 : 36 }]}>
            {s.ikon ? <Ikon ad={s.ikon} boyut={16} renk={yazi} /> : null}
            <Text style={[styles.secenekYazi, { color: yazi, fontWeight: on ? '700' : '600' }]} numberOfLines={1}>
              {s.ad}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  dugme: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  yazi: { fontWeight: '800' },
  hap: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 17, borderWidth: 1.5 },
  hapYazi: { fontSize: 13, fontWeight: '600' },
  secmeli: { flexDirection: 'row', borderRadius: 13 },
  secenek: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11, borderWidth: 1.5 },
  secenekYazi: { fontSize: 14 },
});
