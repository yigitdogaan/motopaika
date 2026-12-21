import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { sesCal, sesHiziDegistir, sesSar, useSes } from '@/lib/ses';
import { sesAdresi, sureYazi, type Mesaj } from '@/lib/sohbet';
import { useTheme } from '@/theme';

/** Dalga çubukları; `oran` kadarı dolu renkte çizilir. */
export function Dalga({ degerler, oran, renk, soluk }: { degerler: number[]; oran: number; renk: string; soluk: string }) {
  return (
    <View style={styles.dalga} pointerEvents="none">
      {degerler.map((d, i) => (
        <View key={i} style={{ flex: 1, height: 3 + (d / 100) * 23, borderRadius: 2, backgroundColor: i / degerler.length < oran ? renk : soluk }} />
      ))}
    </View>
  );
}

/** Dalgası olmayan (eski ya da bozuk) kayıtlar için düz çizgi. */
const DUZ = Array.from({ length: 36 }, () => 18);

/** Sesli mesaj balonu: oynat/duraklat, dokununca sarılan dalga, süre ve hız. */
export function SesBalonu({ m, benim, onLongPress }: { m: Mesaj; benim: boolean; onLongPress: () => void }) {
  const c = useTheme();
  const ses = useSes();
  const [en, setEn] = useState(1);
  const acik = ses.id === m.id;
  const sure = m.sureMs ?? 0;
  const konum = acik ? Math.min(ses.konumMs, sure) : 0;
  const renk = benim ? '#111111' : c.primary;
  const soluk = benim ? 'rgba(17,17,17,0.28)' : `${c.textMuted}66`;
  const oynat = async () => {
    if (m.bekliyor || !m.medyaYolu) return;
    const yol = m.medyaYolu;
    if (!(await sesCal(m.id, () => sesAdresi(yol)))) Alert.alert('Ses açılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
  };
  return (
    <View style={styles.satir}>
      <Pressable
        onPress={oynat}
        onLongPress={onLongPress}
        delayLongPress={350}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={acik && ses.caliyor ? 'Sesi duraklat' : `Sesli mesajı dinle, ${sureYazi(sure)}`}
        style={[styles.dugme, { backgroundColor: benim ? '#111111' : c.primary }]}>
        {acik && ses.yukleniyor ? (
          <ActivityIndicator size="small" color={benim ? c.primary : '#111111'} />
        ) : (
          <Ikon ad={acik && ses.caliyor ? 'duraklat' : 'oynat'} boyut={22} renk={benim ? c.primary : '#111111'} />
        )}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Pressable
          onLayout={(e) => setEn(Math.max(1, e.nativeEvent.layout.width))}
          onPress={(e) => (acik ? sesSar(m.id, (Math.max(0, Math.min(en, e.nativeEvent.locationX)) / en) * sure) : oynat())}
          onLongPress={onLongPress}
          delayLongPress={350}
          accessibilityLabel="Ses dalgası; dokunduğun yerden devam eder">
          <Dalga degerler={m.dalga?.length ? m.dalga : DUZ} oran={sure ? konum / sure : 0} renk={renk} soluk={soluk} />
        </Pressable>
        <View style={styles.alt}>
          <Text style={[styles.sure, { color: benim ? 'rgba(17,17,17,0.7)' : c.textMuted }]}>{sureYazi(acik && (ses.caliyor || konum > 0) ? konum : sure)}</Text>
          {acik ? (
            <Pressable onPress={sesHiziDegistir} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Oynatma hızı ${ses.hiz}`} style={[styles.hiz, { backgroundColor: benim ? 'rgba(17,17,17,0.14)' : c.surfaceAlt }]}>
              <Text style={[styles.hizYazi, { color: benim ? '#111111' : c.text }]}>{`${String(ses.hiz).replace('.', ',')}x`}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 236, paddingTop: 2 },
  dugme: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dalga: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 28 },
  alt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 18, marginTop: 1 },
  sure: { fontSize: 11.5, fontVariant: ['tabular-nums'] },
  hiz: { borderRadius: 9, paddingHorizontal: 7, height: 18, justifyContent: 'center' },
  hizYazi: { fontSize: 11, fontWeight: '800' },
});
