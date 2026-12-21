import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AltSayfa, MenuListesi } from '@/components/ekran';
import type { IkonAdi } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { TEPKILER, type Mesaj, type TepkiKodu } from '@/lib/sohbet';
import { useTheme } from '@/theme';

const KODLAR = Object.keys(TEPKILER) as TepkiKodu[];
const ADLAR: Record<TepkiKodu, string> = { selam: 'Selam', tamam: 'Tamam', kalp: 'Kalp', gulme: 'Gülme', vay: 'Şaşırma', dua: 'Teşekkür' };

/** Tepkilerin sayısı, çoktan aza. */
export function tepkiSayilari(t?: Record<string, string>): { kod: TepkiKodu; sayi: number }[] {
  const say = new Map<TepkiKodu, number>();
  for (const k of Object.values(t ?? {})) if (k in TEPKILER) say.set(k as TepkiKodu, (say.get(k as TepkiKodu) ?? 0) + 1);
  return [...say].map(([kod, sayi]) => ({ kod, sayi })).sort((a, b) => b.sayi - a.sayi);
}

/** Balonun altına binen küçük tepki hapı; dokununca kimlerin verdiği görünür. */
export function TepkiHapi({ m, ben, benim, onPress }: { m: Mesaj; ben?: string; benim: boolean; onPress: () => void }) {
  const c = useTheme();
  const l = tepkiSayilari(m.tepkiler);
  if (!l.length) return null;
  const toplam = l.reduce((a, x) => a + x.sayi, 0);
  const benVar = !!ben && !!m.tepkiler?.[ben];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${toplam} tepki: ${l.map((x) => ADLAR[x.kod]).join(', ')}`}
      style={[styles.hap, benim ? { alignSelf: 'flex-end', marginRight: 8 } : { marginLeft: 8 }, { backgroundColor: c.kart, borderColor: benVar ? c.primary : c.bg }]}>
      <Text style={styles.hapSimge}>{l.slice(0, 3).map((x) => TEPKILER[x.kod]).join('')}</Text>
      {toplam > 1 ? <Text style={[styles.hapSayi, { color: c.textMuted }]}>{toplam}</Text> : null}
    </Pressable>
  );
}

/** Mesaja basılı tutunca açılan menü: üstte tepki sırası, altında yapılabilecekler. */
export function MesajMenusu({
  mesaj,
  ben,
  tepkiVerilir,
  satirlar,
  onTepki,
  onKapat,
}: {
  mesaj: Mesaj | null;
  ben?: string;
  tepkiVerilir: boolean;
  satirlar: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[];
  onTepki: (kod: TepkiKodu) => void;
  onKapat: () => void;
}) {
  const c = useTheme();
  const benimki = ben ? mesaj?.tepkiler?.[ben] : undefined;
  return (
    <AltSayfa gorunur={!!mesaj} onKapat={onKapat} kaydir={false}>
      {tepkiVerilir ? (
        <View style={styles.sira}>
          {KODLAR.map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                onKapat();
                onTepki(k);
              }}
              accessibilityRole="button"
              accessibilityLabel={benimki === k ? `${ADLAR[k]} tepkisini kaldır` : `${ADLAR[k]} tepkisi ver`}
              accessibilityState={{ selected: benimki === k }}
              style={({ pressed }) => [styles.tepki, { backgroundColor: benimki === k ? `${c.primary}33` : c.kartIc }, pressed && { transform: [{ scale: 1.12 }] }]}>
              <Text style={styles.tepkiYazi}>{TEPKILER[k]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {satirlar.length ? (
        <MenuListesi
          satirlar={satirlar.map((s) => ({
            ...s,
            onPress: () => {
              onKapat();
              // Menü kapanmadan ikinci pencere açılmasın.
              setTimeout(s.onPress, 380);
            },
          }))}
        />
      ) : null}
    </AltSayfa>
  );
}

/** Kimin hangi tepkiyi verdiği. */
export function TepkiVerenler({ mesaj, kisiler, ben, onKapat }: { mesaj: Mesaj | null; kisiler: { id: string; ad: string; avatarUrl?: string }[]; ben?: string; onKapat: () => void }) {
  const c = useTheme();
  const satirlar = Object.entries(mesaj?.tepkiler ?? {}).filter(([, k]) => k in TEPKILER);
  return (
    <AltSayfa gorunur={!!mesaj} onKapat={onKapat} baslik={`Tepkiler · ${satirlar.length}`} kapatSimgesi>
      <View style={[styles.liste, { backgroundColor: c.kartIc }]}>
        {satirlar.map(([id, kod], i) => {
          const k = kisiler.find((x) => x.id === id);
          return (
            <View key={id} style={[styles.kisi, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
              <Avatar name={k?.ad ?? '?'} uri={k?.avatarUrl} size={36} />
              <Text style={[styles.kisiAd, { color: c.text }]} numberOfLines={1}>
                {id === ben ? 'Sen' : (k?.ad ?? 'Ayrılan üye')}
              </Text>
              <Text style={{ fontSize: 21 }}>{TEPKILER[kod as TepkiKodu]}</Text>
            </View>
          );
        })}
      </View>
    </AltSayfa>
  );
}

const styles = StyleSheet.create({
  hap: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 13, borderWidth: 1.5, paddingHorizontal: 7, height: 26, marginTop: -7 },
  hapSimge: { fontSize: 13.5 },
  hapSayi: { fontSize: 12, fontWeight: '700' },
  sira: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  tepki: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  tepkiYazi: { fontSize: 25 },
  liste: { borderRadius: 16, overflow: 'hidden' },
  kisi: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 58 },
  kisiAd: { flex: 1, fontSize: 15, fontWeight: '700' },
});
