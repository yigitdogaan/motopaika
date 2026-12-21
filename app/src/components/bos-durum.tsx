import { StyleSheet, Text, View } from 'react-native';

import { Ikon, type IkonAdi } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { useTheme } from '@/theme';

/**
 * Boş durum: neden boş olduğunu tek cümleyle anlatır, bir ya da iki düğmeyle çıkış yolu verir.
 * Simge bağlama göre renkli, tonlu bir dairede; çizgi süsü yok.
 */
export function BosDurum({
  ikon,
  simge,
  baslik,
  metin,
  eylem,
  onEylem,
  ikinciEylem,
  onIkinciEylem,
  renk,
}: {
  ikon?: IkonAdi;
  /** Hazır simge (YolcuIsareti gibi); verilirse `ikon` yerine kullanılır. */
  simge?: React.ReactNode;
  baslik: string;
  metin: string;
  eylem?: string;
  onEylem?: () => void;
  ikinciEylem?: string;
  onIkinciEylem?: () => void;
  /** Simge rengi; yoksa marka sarısı. */
  renk?: string;
}) {
  const c = useTheme();
  const r = renk ?? c.primary;
  return (
    <View style={styles.kap}>
      <View style={[styles.ikonKap, { backgroundColor: `${r}14` }]}>{simge ?? (ikon ? <Ikon ad={ikon} boyut={30} renk={r} /> : null)}</View>
      <Text style={[styles.baslik, { color: c.text }]}>{baslik}</Text>
      <Text style={[styles.metin, { color: c.textMuted }]}>{metin}</Text>
      {(eylem && onEylem) || (ikinciEylem && onIkinciEylem) ? (
        <View style={styles.dugmeler}>
          {eylem && onEylem ? <Dugme etiket={eylem} onPress={onEylem} /> : null}
          {ikinciEylem && onIkinciEylem ? <Dugme etiket={ikinciEylem} onPress={onIkinciEylem} tur="koyu" /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { alignItems: 'center', paddingHorizontal: 30, paddingVertical: 48 },
  ikonKap: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  baslik: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  metin: { fontSize: 14.5, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  dugmeler: { width: 230, gap: 8, marginTop: 20 },
});
