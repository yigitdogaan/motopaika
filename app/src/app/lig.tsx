import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Cikis, Sayac } from '@/components/hareket';
import { Ikon } from '@/components/ikon';
import { rozetKonumu, SiraRozeti } from '@/components/sira-rozeti';
import { YolSeridi } from '@/components/yol-seridi';
import { ligBenim, ligListesi, PUAN_KURALLARI, type LigDonemi, type LigDurumum, type LigKisisi } from '@/lib/lig';
import { useOturum } from '@/lib/oturum';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, useTheme } from '@/theme';

const DONEMLER: { id: LigDonemi; ad: string }[] = [
  { id: 'hafta', ad: 'Bu hafta' },
  { id: 'tum', ad: 'Tüm zamanlar' },
];

function Yuz({ k, boyut }: { k: LigKisisi; boyut: number }) {
  const c = useTheme();
  return (
    <View style={{ width: boyut, height: boyut }}>
      <View style={{ width: boyut, height: boyut, borderRadius: boyut / 2, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {k.avatarUrl ? (
          <Image source={{ uri: k.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <Text style={{ color: c.primary, fontWeight: '900', fontSize: boyut * 0.4 }}>{k.ad.charAt(0).toLocaleUpperCase('tr')}</Text>
        )}
      </View>
      <View style={rozetKonumu}>
        <SiraRozeti sira={k.sira} boyut={Math.max(20, boyut * 0.42)} parilti />
      </View>
    </View>
  );
}

/** Lig: puanlara göre Türkiye geneli ilk 10 (haftalık ve tüm zamanlar), kendi sıran ve puan kuralları. */
export default function Lig() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const [donem, setDonem] = useState<LigDonemi>('hafta');
  const [liste, setListe] = useState<LigKisisi[] | null>(null);
  const [ben, setBen] = useState<LigDurumum | null>(null);
  const [hata, setHata] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [kurallarAcik, setKurallarAcik] = useState(false);

  const yukle = useCallback(async () => {
    const [l, b] = await Promise.all([ligListesi(donem).catch(() => null), ligBenim(donem).catch(() => null)]);
    setHata(l === null);
    setListe(l);
    setBen(b);
  }, [donem]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );

  const git = (id: string) => router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href);
  const yenile = async () => {
    setYenileniyor(true);
    try {
      await yukle();
    } finally {
      setYenileniyor(false);
    }
  };
  const ilk3 = (liste ?? []).slice(0, 3);
  // İlk paylaşım yapılana kadar sıralama yerine davet gösterilir.
  const davet = !!kullanici && ben?.paylasti === false;
  const ben10da = !!ben?.sira && ben.sira <= 10;

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <View style={[styles.ust, { borderBottomColor: c.border, paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Geri">
          <Ikon ad="kapat" boyut={22} renk={c.text} />
        </Pressable>
        <Text style={[styles.baslik, { color: c.text }]}>Lig</Text>
        <Ikon ad="kupa" boyut={22} renk={c.primary} />
      </View>

      <YolSeridi adet={11} style={styles.seridi} />
      {davet ? (
        <ScrollView contentContainerStyle={[styles.icerik, { paddingTop: spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
          <View style={[styles.davet, { backgroundColor: c.surface, borderColor: c.primary }]}>
            <View style={[styles.davetIkon, { backgroundColor: c.surfaceAlt }]}>
              <Ikon ad="kupa" boyut={34} renk={c.primary} />
            </View>
            <Text style={[styles.davetBaslik, { color: c.text }]}>Lig, ilk paylaşımınla açılır</Text>
            <Text style={[styles.davetMetin, { color: c.textMuted }]}>
              Önce topluluğa katkı ver: bir gönderi, yol uyarısı ya da sürüş paylaş. Sonra puanların sıralamaya girer ve ilk 10'u görürsün.
            </Text>
            <Pressable
              onPress={() => router.push('/yeni-gonderi' as Href)}
              accessibilityRole="button"
              accessibilityLabel="İlk gönderini paylaş"
              style={({ pressed }) => [styles.davetDugme, { backgroundColor: c.primary }, pressed && { opacity: 0.85 }]}>
              <Text style={[styles.davetDugmeYazi, { color: c.onPrimary }]}>İlk gönderini paylaş</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
      <ScrollView
        contentContainerStyle={[styles.icerik, { paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.xl }]}
        refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={c.primary} />}>
        <View style={styles.sekmeler}>
          {DONEMLER.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => setDonem(d.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: donem === d.id }}
              style={[styles.sekme, { backgroundColor: donem === d.id ? c.primary : c.surface, borderColor: donem === d.id ? c.primary : c.border }]}>
              <Text style={[styles.sekmeYazi, { color: donem === d.id ? c.onPrimary : c.text }]}>{d.ad}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.alt, { color: c.textMuted }]}>
          {donem === 'hafta' ? 'Sıralama her pazartesi 00:00\'da sıfırlanır.' : 'Başından beri biriken tüm puanlar.'} Türkiye geneli, ilk 10.
        </Text>

        {kullanici ? (
          <View style={[styles.benim, { backgroundColor: c.surface, borderColor: ben10da ? c.primary : c.border }]}>
            {ben ? (
              <>
                <Text style={[styles.benimBaslik, { color: c.textMuted }]}>SENİN DURUMUN</Text>
                <View style={styles.benimSatir}>
                  <View style={styles.benimKutu}>
                    <Sayac metin={String(ben.puan)} boyut={28} style={[styles.benimSayi, { color: c.text }]} />
                    <Text style={[styles.benimEtiket, { color: c.textMuted }]}>puan</Text>
                  </View>
                  <View style={styles.benimKutu}>
                    <Text style={[styles.benimSayi, { color: ben.sira ? c.primary : c.textMuted }]}>{ben.sira ? `#${ben.sira}` : '—'}</Text>
                    <Text style={[styles.benimEtiket, { color: c.textMuted }]}>sıra</Text>
                  </View>
                </View>
                <Text style={[styles.benimNot, { color: c.text }]}>
                  {!ben.gorunur
                    ? 'Ligde görünmüyorsun. Puanların birikmeye devam ediyor; Ayarlar\'dan açabilirsin.'
                    : ben10da
                      ? 'İlk 10\'dasın, rozetin akışta ve profilinde görünüyor.'
                      : ben.puan === 0
                        ? 'Henüz puanın yok. Bir gönderi paylaşarak ya da sürüşe katılarak başla.'
                        : ben.kalan > 0 && liste && liste.length >= 10
                          ? `İlk 10'a girmek için ${ben.kalan} puan daha gerekiyor.`
                          : 'Puan topladıkça ilk 10\'a yaklaşırsın.'}
                </Text>
              </>
            ) : (
              <ActivityIndicator color={c.primary} />
            )}
          </View>
        ) : null}

        {liste === null && !hata ? (
          <View style={styles.orta}><ActivityIndicator color={c.primary} /></View>
        ) : hata ? (
          <View style={styles.orta}>
            <Text style={[styles.bos, { color: c.textMuted }]}>Lig yüklenemedi.</Text>
            <Pressable onPress={yukle} accessibilityRole="button" style={[styles.tekrar, { borderColor: c.primary }]}>
              <Text style={{ color: c.primary, fontWeight: '700' }}>Tekrar dene</Text>
            </Pressable>
          </View>
        ) : !liste || !liste.length ? (
          <Text style={[styles.bos, { color: c.textMuted }]}>{donem === 'hafta' ? 'Bu hafta henüz puan yok. İlk sen ol!' : 'Henüz puan yok.'}</Text>
        ) : (
          <>
            <View style={styles.podyum}>
              {[ilk3[1], ilk3[0], ilk3[2]].map((k, i) =>
                k ? (
                  <Cikis key={k.id} gecikme={i === 1 ? 260 : i === 0 ? 120 : 0} style={{ flex: 1 }}>
                  <Pressable onPress={() => git(k.id)} accessibilityRole="button" accessibilityLabel={`${k.sira}. sıra, ${k.ad}, ${k.puan} puan`} style={[styles.podyumKisi, i === 1 && { marginBottom: spacing.md }]}>
                    <Yuz k={k} boyut={i === 1 ? 84 : 68} />
                    <Text style={[styles.podyumAd, { color: c.text }]} numberOfLines={1}>{k.ad}</Text>
                    <Text style={[styles.podyumPuan, { color: c.primary }]}>{k.puan} puan</Text>
                  </Pressable>
                  </Cikis>
                ) : (
                  <View key={`bos${i}`} style={styles.podyumKisi} />
                ),
              )}
            </View>
            {liste.slice(3).map((k) => (
              <Pressable
                key={k.id}
                onPress={() => git(k.id)}
                accessibilityRole="button"
                accessibilityLabel={`${k.sira}. sıra, ${k.ad}, ${k.puan} puan`}
                style={({ pressed }) => [styles.satir, { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: kullanici?.id === k.id ? c.primary : c.border }]}>
                <Yuz k={k} boyut={46} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.adi, { color: c.text }]} numberOfLines={1}>{k.ad}</Text>
                  <Text style={[styles.kadi, { color: c.textMuted }]} numberOfLines={1}>@{k.kullaniciAdi}</Text>
                </View>
                <Text style={[styles.puan, { color: c.primary }]}>{k.puan}</Text>
              </Pressable>
            ))}
          </>
        )}

        <Pressable
          onPress={() => setKurallarAcik((a) => !a)}
          accessibilityRole="button"
          accessibilityState={{ expanded: kurallarAcik }}
          style={[styles.kuralBaslik, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Ikon ad="bilgi" boyut={18} renk={c.primary} />
          <Text style={[styles.kuralBaslikYazi, { color: c.text }]}>Nasıl puan kazanırım?</Text>
          <Text style={{ color: c.primary, fontWeight: '700', fontSize: 13.5 }}>{kurallarAcik ? 'Gizle' : 'Göster'}</Text>
        </Pressable>
        {kurallarAcik ? (
          <View style={[styles.kurallar, { backgroundColor: c.surface, borderColor: c.border }]}>
            {PUAN_KURALLARI.map((k, i) => (
              <View key={k.ad} style={[styles.kural, i > 0 && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.kuralAd, { color: c.text }]}>{k.ad}</Text>
                  <Text style={[styles.kuralNot, { color: c.textMuted }]}>{k.not}</Text>
                </View>
                <Text style={[styles.kuralPuan, { color: c.primary }]}>{k.puan}</Text>
              </View>
            ))}
            <Text style={[styles.kuralAlt, { color: c.textMuted }]}>
              Anonim paylaşımlar da puan getirir ama kimliğin gizli kalır, rozet görünmez. Yönetimce kaldırılan gönderinin puanları geri alınır.
            </Text>
          </View>
        ) : null}
      </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  seridi: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  ust: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  baslik: { flex: 1, fontSize: 18, fontWeight: '700' },
  icerik: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  sekmeler: { flexDirection: 'row', gap: spacing.sm },
  sekme: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.md, borderWidth: 1 },
  sekmeYazi: { fontSize: 14, fontWeight: '700' },
  alt: { fontSize: 12.5, lineHeight: 17 },
  benim: { borderRadius: radius.lg, borderWidth: 1.5, padding: spacing.md, gap: spacing.sm, minHeight: 80, justifyContent: 'center' },
  benimBaslik: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  benimSatir: { flexDirection: 'row', gap: spacing.xl },
  benimKutu: { gap: 0 },
  benimSayi: { fontSize: 28, fontWeight: '900' },
  benimEtiket: { fontSize: 12, fontWeight: '700' },
  davet: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.xl, alignItems: 'center', gap: spacing.md },
  davetIkon: { width: 72, height: 72, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  davetBaslik: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  davetMetin: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  davetDugme: { alignSelf: 'stretch', borderRadius: radius.full, paddingVertical: 14, alignItems: 'center', marginTop: spacing.sm },
  davetDugmeYazi: { fontSize: 15, fontWeight: '800' },
  benimNot: { fontSize: 13.5, lineHeight: 19 },
  podyum: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.md },
  podyumKisi: { flex: 1, alignItems: 'center', gap: 4 },
  podyumAd: { fontSize: 14, fontWeight: '700', maxWidth: '100%' },
  podyumPuan: { fontSize: 13, fontWeight: '700' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  adi: { fontSize: 16, fontWeight: '700' },
  kadi: { fontSize: 13, marginTop: 1 },
  puan: { fontSize: 18, fontWeight: '900' },
  orta: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  bos: { textAlign: 'center', fontSize: 15, paddingVertical: spacing.xl },
  tekrar: { borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  kuralBaslik: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 1, marginTop: spacing.md },
  kuralBaslikYazi: { flex: 1, fontSize: 14, fontWeight: '700' },
  kurallar: { borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.md },
  kural: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  kuralAd: { fontSize: 14, fontWeight: '700' },
  kuralNot: { fontSize: 12, marginTop: 1 },
  kuralPuan: { fontSize: 16, fontWeight: '900' },
  kuralAlt: { fontSize: 12, lineHeight: 17, paddingVertical: spacing.sm },
});
