import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { takipListesi, type TakipKisisi } from '@/lib/profil';
import { radius, spacing, useTheme } from '@/theme';

type Tur = 'takipci' | 'takip';

/** Takipçi / takip edilen listesi. Sunucu yalnız kendi profilinde ya da karşılıklı takipleşilen kişilerde dolu döner. */
export default function TakipListesi() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, tur: turParam, ad } = useLocalSearchParams<{ id: string; tur?: string; ad?: string }>();
  const [tur, setTur] = useState<Tur>(turParam === 'takip' ? 'takip' : 'takipci');
  const [liste, setListe] = useState<TakipKisisi[] | null>(null);
  const [hata, setHata] = useState(false);

  const yukle = useCallback(async () => {
    if (!id) return;
    setListe(null);
    setHata(false);
    const r = await takipListesi(id, tur).catch(() => null);
    if (r === null) setHata(true);
    else setListe(r);
  }, [id, tur]);

  useEffect(() => {
    yukle();
  }, [yukle]);

  const git = (kid: string) => router.push({ pathname: '/profil/[id]', params: { id: kid } } as unknown as Href);

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <View style={[styles.ust, { borderBottomColor: c.border, paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Geri">
          <Ikon ad="kapat" boyut={22} renk={c.text} />
        </Pressable>
        <Text style={[styles.baslik, { color: c.text }]} numberOfLines={1}>{ad ?? 'Sürücü'}</Text>
      </View>

      <View style={styles.sekmeler}>
        {(['takipci', 'takip'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTur(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tur === t }}
            style={[styles.sekme, { backgroundColor: tur === t ? c.primary : c.surface, borderColor: tur === t ? c.primary : c.border }]}>
            <Text style={[styles.sekmeYazi, { color: tur === t ? c.onPrimary : c.text }]}>{t === 'takipci' ? 'Takipçiler' : 'Takip edilenler'}</Text>
          </Pressable>
        ))}
      </View>

      {liste === null && !hata ? (
        <View style={styles.orta}><ActivityIndicator color={c.primary} /></View>
      ) : hata ? (
        <View style={styles.orta}>
          <Text style={[styles.bos, { color: c.textMuted }]}>Liste yüklenemedi.</Text>
          <Pressable onPress={yukle} accessibilityRole="button" style={[styles.tekrar, { borderColor: c.primary }]}>
            <Text style={{ color: c.primary, fontWeight: '800' }}>Tekrar dene</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={liste ?? []}
          keyExtractor={(k) => k.id}
          contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + spacing.xl }]}
          ListEmptyComponent={<Text style={[styles.bos, { color: c.textMuted }]}>{tur === 'takipci' ? 'Henüz takipçi yok.' : 'Henüz kimseyi takip etmiyor.'}</Text>}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => git(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${item.ad}, profili aç`}
              style={({ pressed }) => [styles.satir, { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: c.border }]}>
              <View style={[styles.avatar, { backgroundColor: c.surfaceAlt }]}>
                {item.avatarUrl ? (
                  <Image source={{ uri: item.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Text style={{ color: c.primary, fontWeight: '900', fontSize: 18 }}>{item.ad.charAt(0).toLocaleUpperCase('tr')}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.adi, { color: c.text }]} numberOfLines={1}>{item.ad}</Text>
                <Text style={[styles.kadi, { color: c.textMuted }]} numberOfLines={1}>@{item.kullaniciAdi}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  baslik: { flex: 1, fontSize: 18, fontWeight: '800' },
  sekmeler: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  sekme: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.md, borderWidth: 1 },
  sekmeYazi: { fontSize: 14, fontWeight: '800' },
  icerik: { paddingHorizontal: spacing.lg, gap: spacing.sm, flexGrow: 1 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  adi: { fontSize: 16, fontWeight: '800' },
  kadi: { fontSize: 13, marginTop: 1 },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  bos: { textAlign: 'center', fontSize: 15, paddingVertical: spacing.xl },
  tekrar: { borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
