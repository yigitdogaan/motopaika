import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { AltSayfa } from '@/components/ekran';
import { Avatar } from '@/components/ui/avatar';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { avatarAdresi } from '@/lib/profil';
import { supabase } from '@/lib/supabase';
import { zamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

type Kisi = { id: string; ad: string; kullanici: string; avatar?: string; motor?: string; zaman?: string };

/** Alttan açılan "Selam verenler" sayfası: kişiye dokununca profiline gider. */
export function SelamVerenler({ gorunur, gonderiId, sayi, onKapat }: { gorunur: boolean; gonderiId: string; sayi: number; onKapat: () => void }) {
  const c = useTheme();
  const router = useRouter();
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
        ((data ?? []) as { user_id: string; username: string; display_name: string | null; avatar_path: string | null; motorcycle?: string | null; created_at?: string | null }[]).map((r) => ({
          id: r.user_id,
          ad: r.display_name ?? r.username,
          kullanici: r.username,
          avatar: avatarAdresi(r.avatar_path),
          motor: r.motorcycle ?? undefined,
          zaman: r.created_at ?? undefined,
        })),
      );
    });
    return () => {
      iptal = true;
    };
  }, [gorunur, gonderiId]);

  const profileGit = (id: string) => {
    onKapat();
    setTimeout(() => router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href), 300);
  };
  const adet = liste?.length ?? sayi;

  return (
    <AltSayfa
      gorunur={gorunur}
      onKapat={onKapat}
      baslik={
        <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
          Selam verenler{adet > 0 ? <Text style={{ color: c.textMuted }}>{`  ${adet}`}</Text> : null}
        </Text>
      }
      altBilgi={
        liste && liste.length ? (
          <View style={styles.not}>
            <ZaferIsareti boyut={15} renk={c.textMuted} fon={c.kart} dolu />
            <Text style={[styles.notYazi, { color: c.textMuted }]}>Selam veren sürücüye dokun, profiline git.</Text>
          </View>
        ) : undefined
      }>
      {hata ? (
        <Text style={[styles.bos, { color: c.textMuted }]}>Liste yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.</Text>
      ) : liste === null ? (
        <ActivityIndicator color={c.primary} style={{ marginVertical: 28 }} />
      ) : liste.length === 0 ? (
        <Text style={[styles.bos, { color: c.textMuted }]}>Henüz selam veren yok.</Text>
      ) : (
        <View style={[styles.kutu, { backgroundColor: c.kartIc }]}>
          {liste.map((k, i) => (
            <Pressable
              key={k.id}
              onPress={() => profileGit(k.id)}
              accessibilityRole="button"
              accessibilityLabel={`${k.ad} profilini aç`}
              style={({ pressed }) => [styles.satir, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }, pressed && { opacity: 0.6 }]}>
              <Avatar name={k.ad} uri={k.avatar} size={40} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.ad, { color: c.text, flexShrink: 1 }]} numberOfLines={1}>
                    {k.ad}
                  </Text>
                  <KisiGrupEtiketi kullaniciId={k.id} kucuk />
                </View>
                <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>
                  {k.motor ?? `@${k.kullanici}`}
                </Text>
              </View>
              {k.zaman ? <Text style={[styles.zaman, { color: c.textMuted }]}>{zamanYazi(k.zaman).replace(' önce', '')}</Text> : null}
            </Pressable>
          ))}
        </View>
      )}
    </AltSayfa>
  );
}

const styles = StyleSheet.create({
  baslik: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  kutu: { borderRadius: 16, overflow: 'hidden', marginTop: 4 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 66 },
  ad: { fontSize: 15, fontWeight: '700' },
  alt: { fontSize: 12.5, marginTop: 1 },
  zaman: { fontSize: 12.5 },
  bos: { textAlign: 'center', fontSize: 14.5, lineHeight: 21, marginVertical: 28 },
  not: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  notYazi: { fontSize: 12.5 },
});
