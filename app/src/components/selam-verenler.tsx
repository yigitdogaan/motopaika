import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { avatarAdresi } from '@/lib/profil';
import { supabase } from '@/lib/supabase';
import { radius, spacing, useTheme } from '@/theme';

type Kisi = { id: string; ad: string; kullanici: string; avatar?: string };

/** Alttan açılan "Selam verenler" sayfası: kişiye dokununca profiline gider. */
export function SelamVerenler({ gorunur, gonderiId, sayi, onKapat }: { gorunur: boolean; gonderiId: string; sayi: number; onKapat: () => void }) {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [liste, setListe] = useState<Kisi[] | null>(null);
  const [hata, setHata] = useState(false);

  useEffect(() => {
    if (!gorunur || !supabase) return;
    let iptal = false;
    setListe(null);
    setHata(false);
    Promise.resolve(supabase.rpc('gonderi_selam_verenler', { p_post: gonderiId })).then(({ data, error }) => {
      if (iptal) return;
      if (error) return setHata(true);
      setListe(
        ((data ?? []) as { user_id: string; username: string; display_name: string | null; avatar_path: string | null }[]).map((r) => ({
          id: r.user_id,
          ad: r.display_name ?? r.username,
          kullanici: r.username,
          avatar: avatarAdresi(r.avatar_path),
        })),
      );
    });
    return () => {
      iptal = true;
    };
  }, [gorunur, gonderiId]);

  const profileGit = (id: string) => {
    onKapat();
    router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href);
  };

  return (
    <Modal visible={gorunur} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onKapat}>
      <View style={styles.kap}>
        <Pressable style={styles.perde} onPress={onKapat} accessibilityLabel="Kapat" />
        <View style={[styles.sayfa, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={[styles.tutamac, { backgroundColor: c.border }]} />
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            Selam verenler{sayi > 0 ? ` (${sayi})` : ''}
          </Text>
          {hata ? (
            <Text style={[styles.bos, { color: c.textMuted }]}>Liste yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.</Text>
          ) : liste === null ? (
            <ActivityIndicator color={c.primary} style={styles.yukle} />
          ) : liste.length === 0 ? (
            <Text style={[styles.bos, { color: c.textMuted }]}>Henüz selam veren yok.</Text>
          ) : (
            <FlatList
              data={liste}
              keyExtractor={(k) => k.id}
              style={styles.liste}
              showsVerticalScrollIndicator={false}
              renderItem={({ item: k }) => (
                <Pressable
                  onPress={() => profileGit(k.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${k.ad} profilini aç`}
                  style={({ pressed }) => [styles.satir, { borderTopColor: c.border }, pressed && { opacity: 0.6 }]}>
                  <View style={[styles.avatar, { backgroundColor: c.surfaceAlt }]}>
                    {k.avatar ? (
                      <Image source={{ uri: k.avatar }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : (
                      <Text style={[styles.avatarYazi, { color: c.primary }]}>{k.ad.charAt(0).toLocaleUpperCase('tr')}</Text>
                    )}
                  </View>
                  <View style={styles.kimlik}>
                    <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
                      {k.ad}
                    </Text>
                    <Text style={[styles.kullanici, { color: c.textMuted }]} numberOfLines={1}>
                      @{k.kullanici}
                    </Text>
                  </View>
                  <Ikon ad="ileri" boyut={12} renk={c.textMuted} />
                </Pressable>
              )}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1, justifyContent: 'flex-end' },
  perde: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  sayfa: { maxHeight: '65%', minHeight: 220, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  tutamac: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: spacing.md },
  baslik: { fontSize: 17, fontWeight: '800', marginBottom: spacing.md },
  liste: { flexGrow: 0 },
  yukle: { marginVertical: spacing.xl },
  bos: { textAlign: 'center', fontSize: 14.5, lineHeight: 21, marginVertical: spacing.xl },
  satir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  avatar: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarYazi: { fontSize: 17, fontWeight: '900' },
  kimlik: { flex: 1, gap: 1 },
  ad: { fontSize: 15, fontWeight: '700' },
  kullanici: { fontSize: 13 },
});
