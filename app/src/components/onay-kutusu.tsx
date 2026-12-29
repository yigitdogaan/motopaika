import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon, type IkonAdi } from '@/components/ikon';
import { useTheme } from '@/theme';

/** Uygulama temalı onay penceresi (sistem Alert'i yerine). `tehlikeli` kırmızı onay butonu verir. */
export function OnayKutusu({
  gorunur,
  baslik,
  mesaj,
  onayEtiketi,
  vazgecEtiketi = 'Vazgeç',
  ikon,
  gorsel,
  tehlikeli = false,
  tekDugme = false,
  onOnay,
  onKapat,
}: {
  gorunur: boolean;
  baslik: string;
  mesaj: string;
  onayEtiketi: string;
  vazgecEtiketi?: string;
  ikon?: IkonAdi;
  /** Simge yerine gösterilecek görsel (ör. Roteri logosu). */
  gorsel?: ReactNode;
  tehlikeli?: boolean;
  /** Yalnız onay düğmesi (bilgi penceresi). */
  tekDugme?: boolean;
  onOnay: () => void;
  onKapat: () => void;
}) {
  const c = useTheme();
  const vurgu = tehlikeli ? c.kirmizi : c.primary;
  return (
    <Modal visible={gorunur} transparent animationType="fade" onRequestClose={onKapat} statusBarTranslucent>
      <Pressable style={styles.perde} onPress={onKapat}>
        <Pressable style={[styles.kutu, { backgroundColor: c.kart }]} onPress={() => {}}>
          {gorsel ? <View style={{ marginBottom: 12 }}>{gorsel}</View> : ikon ? (
            <View style={[styles.ikon, { backgroundColor: `${vurgu}1A` }]}>
              <Ikon ad={ikon} boyut={26} renk={vurgu} />
            </View>
          ) : null}
          <Text style={[styles.baslik, { color: c.text }]}>{baslik}</Text>
          <Text style={[styles.mesaj, { color: c.textMuted }]}>{mesaj}</Text>
          <Pressable onPress={onOnay} accessibilityRole="button" style={({ pressed }) => [styles.dugme, { backgroundColor: vurgu, marginTop: 16 }, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.dugmeYazi, { color: tehlikeli ? '#FFFFFF' : c.onPrimary }]}>{onayEtiketi}</Text>
          </Pressable>
          {tekDugme ? null : (
            <Pressable onPress={onKapat} accessibilityRole="button" style={({ pressed }) => [styles.dugme, { backgroundColor: c.surfaceAlt, marginTop: 8 }, pressed && { opacity: 0.85 }]}>
              <Text style={[styles.dugmeYazi, { color: c.text }]}>{vazgecEtiketi}</Text>
            </Pressable>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  perde: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'center', paddingHorizontal: 28 },
  kutu: { borderRadius: 24, paddingTop: 22, paddingHorizontal: 20, paddingBottom: 18, alignItems: 'center' },
  ikon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  baslik: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  mesaj: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  dugme: { alignSelf: 'stretch', height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  dugmeYazi: { fontSize: 15, fontWeight: '800' },
});
