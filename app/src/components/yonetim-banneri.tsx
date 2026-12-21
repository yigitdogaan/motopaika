import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { ZenginMetin } from '@/components/zengin-metin';
import { kisitMetni, useYonetimDurumu } from '@/lib/yonetim';
import { useTheme } from '@/theme';

/** Akışın üstünde: hesap kısıtı (kapatılamaz) ve yayındaki duyurular (kapatılabilir). */
export function YonetimBanneri() {
  const c = useTheme();
  const { kisit, duyurular } = useYonetimDurumu();
  const [gizli, setGizli] = useState<string[]>([]);
  const liste = duyurular.filter((d) => !gizli.includes(d.id));
  if (!kisit && !liste.length) return null;
  return (
    <View style={{ gap: 10, marginBottom: 10 }}>
      {kisit ? (
        <View style={[styles.kutu, { backgroundColor: c.kart }]} accessibilityRole="alert">
          <View style={[styles.simge, { backgroundColor: `${c.kirmizi}1F` }]}>
            <Ikon ad="uyari" boyut={19} renk={c.kirmizi} />
          </View>
          <Text style={[styles.yazi, { color: c.text, alignSelf: 'center' }]}>{kisitMetni(kisit)}</Text>
        </View>
      ) : null}
      {liste.map((d) => {
        const renk = d.seviye === 'critical' ? c.danger : d.seviye === 'warning' ? c.warning : c.primary;
        return (
          <View key={d.id} style={[styles.kutu, { backgroundColor: c.kart }]}>
            <View style={[styles.simge, { backgroundColor: `${renk}1F` }]}>
              <Ikon ad={d.seviye === 'info' ? 'bilgi' : 'uyari'} boyut={19} renk={renk} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.baslik, { color: c.text }]}>{d.baslik}</Text>
              <ZenginMetin metin={d.metin} style={[styles.yazi, { color: c.textMuted }]} etiketsiz />
            </View>
            <Pressable onPress={() => setGizli((g) => [...g, d.id])} hitSlop={10} accessibilityRole="button" accessibilityLabel="Duyuruyu kapat">
              <Ikon ad="kapat" boyut={17} renk="#8A8A8A" />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  kutu: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 20, padding: 14 },
  simge: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  baslik: { fontSize: 14.5, fontWeight: '800', marginBottom: 2 },
  yazi: { flex: 1, fontSize: 13.5, lineHeight: 19 },
});
