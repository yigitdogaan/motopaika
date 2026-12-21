import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import type { Mesaj } from '@/lib/sohbet';
import { useTheme } from '@/theme';

/** Açılmayan tek seferlik fotoğrafın ömrü (sunucudaki kuralla aynı). */
const OMUR_MS = 14 * 24 * 3600_000;

/** Tek seferlik fotoğraf balonu: fotoğraf burada hiç görünmez; alıcı dokununca bir kez açılır. */
export function AnlikBalon({ m, benim, grup, onAc, onLongPress }: { m: Mesaj; benim: boolean; grup: boolean; onAc: () => void; onLongPress: () => void }) {
  const c = useTheme();
  const acan = m.acanSayisi ?? 0;
  const [simdi] = useState(() => Date.now());
  const doldu = simdi - new Date(m.zaman).getTime() > OMUR_MS;
  const acilir = !benim && !m.actim && !doldu && !m.bekliyor;
  const durum = benim ? (acan === 0 ? (doldu ? 'Süresi doldu' : 'Henüz açılmadı') : grup ? `${acan} kişi açtı` : 'Açıldı') : m.actim ? 'Açıldı' : doldu ? 'Süresi doldu' : 'Görmek için dokun · bir kez açılır';
  const renk = benim ? '#111111' : acilir ? c.primary : c.textMuted;
  return (
    <Pressable
      onPress={onAc}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={!acilir && !onLongPress}
      accessibilityRole={acilir ? 'button' : 'text'}
      accessibilityLabel={`Tek seferlik fotoğraf. ${durum}`}
      style={styles.satir}>
      <View style={[styles.simge, { borderColor: renk, backgroundColor: acilir ? `${c.primary}1F` : 'transparent' }]}>
        <Ikon ad={m.actim || (benim && acan > 0) ? 'goz' : 'tekSefer'} boyut={21} renk={renk} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text style={[styles.baslik, { color: benim ? '#111111' : acilir ? c.text : c.textMuted }]}>Tek seferlik fotoğraf</Text>
        <Text style={[styles.alt, { color: benim ? 'rgba(17,17,17,0.65)' : c.textMuted }]}>{durum}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, paddingRight: 4 },
  simge: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  baslik: { fontSize: 14.5, fontWeight: '700' },
  alt: { fontSize: 12.5, marginTop: 1 },
});
