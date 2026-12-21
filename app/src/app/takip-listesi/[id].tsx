import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { BosDurum } from '@/components/bos-durum';
import { AltCizgiSekmeler, EkranBasligi } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { useOturum } from '@/lib/oturum';
import { takipDegistir, takipListesiAyrintili, takipOzeti, type TakipSatiri } from '@/lib/profil';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

type Tur = 'takipci' | 'takip';

/** Takipçi / takip listesi: sekmeler, arama; her satırda motor ve şehir, Takip et ya da Takiptesin, karşılıklıysa etiket. */
export default function TakipListesi() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const { id, tur: turParam, ad } = useLocalSearchParams<{ id: string; tur?: string; ad?: string }>();
  const [tur, setTur] = useState<Tur>(turParam === 'takip' ? 'takip' : 'takipci');
  const [liste, setListe] = useState<TakipSatiri[] | null>(null);
  const [sayilar, setSayilar] = useState<{ takipci: number; takip: number } | null>(null);
  const [hata, setHata] = useState(false);
  const [ara, setAra] = useState('');

  const yukle = useCallback(async () => {
    if (!id) return;
    setListe(null);
    setHata(false);
    const r = await takipListesiAyrintili(id, tur, kullanici?.id).catch(() => null);
    if (r === null) setHata(true);
    else setListe(r);
  }, [id, tur, kullanici?.id]);
  useEffect(() => {
    yukle();
  }, [yukle]);
  useEffect(() => {
    if (id) takipOzeti(id).then((t) => t && setSayilar({ takipci: t.takipci, takip: t.takip })).catch(() => {});
  }, [id]);

  const q = ara.trim().toLocaleLowerCase('tr');
  const gorunen = useMemo(() => (liste ?? []).filter((k) => !q || k.ad.toLocaleLowerCase('tr').includes(q) || k.kullaniciAdi.toLocaleLowerCase('tr').includes(q)), [liste, q]);
  const takip = async (k: TakipSatiri) => {
    if (!kullanici) return;
    hafifTitresim();
    const yeni = !k.takipEdiyorum;
    setListe((l) => l && l.map((x) => (x.id === k.id ? { ...x, takipEdiyorum: yeni } : x)));
    if (!(await takipDegistir(kullanici.id, k.id, yeni))) setListe((l) => l && l.map((x) => (x.id === k.id ? { ...x, takipEdiyorum: !yeni } : x)));
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik={ad || 'Sürücü'} tur="kucuk" geri />
      <AltCizgiSekmeler
        sekmeler={[
          { id: 'takipci' as Tur, ad: 'Takipçi', sayi: sayilar?.takipci ?? '' },
          { id: 'takip' as Tur, ad: 'Takip', sayi: sayilar?.takip ?? '' },
        ]}
        secili={tur}
        onSec={setTur}
        esit
      />
      <View style={[styles.ara, { backgroundColor: c.kart }]}>
        <Ikon ad="ara" boyut={18} renk={c.textMuted} />
        <TextInput value={ara} onChangeText={setAra} placeholder={tur === 'takipci' ? 'Takipçilerde ara' : 'Takip ettiklerinde ara'} placeholderTextColor="#7A7A7A" style={[styles.araGirdi, { color: c.text }]} accessibilityLabel="Listede ara" />
      </View>
      {liste === null && !hata ? (
        <IskeletListe adet={7} />
      ) : hata ? (
        <BosDurum ikon="uyari" baslik="Liste yüklenemedi" metin="İnternet bağlantını kontrol edip tekrar dene." eylem="Tekrar dene" onEylem={yukle} />
      ) : (
        <FlatList
          data={gorunen}
          keyExtractor={(k) => k.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
          ListEmptyComponent={
            q ? (
              <Text style={[styles.yok, { color: c.textMuted }]}>{`“${ara.trim()}” ile eşleşen yok.`}</Text>
            ) : (
              <BosDurum ikon="grup" baslik={tur === 'takipci' ? 'Henüz takipçi yok' : 'Henüz kimseyi takip etmiyor'} metin={tur === 'takipci' ? 'Paylaştıkça takip edenler burada görünür.' : 'Takip edilen sürücüler burada görünür.'} />
            )
          }
          renderItem={({ item: k }) => (
            <Pressable onPress={() => router.push({ pathname: '/profil/[id]', params: { id: k.id } } as unknown as Href)} accessibilityRole="button" accessibilityLabel={`${k.ad}, profili aç`} style={({ pressed }) => [styles.satir, pressed && { opacity: 0.7 }]}>
              <Avatar name={k.ad} uri={k.avatarUrl} size={46} />
              <View style={{ flex: 1 }}>
                <View style={styles.adSatir}>
                  <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>{k.ad}</Text>
                  <KisiGrupEtiketi kullaniciId={k.id} kucuk />
                  {k.takipEdiyorum && k.beniTakipEdiyor ? (
                    <View style={[styles.karsilikli, { backgroundColor: c.kartIc }]}>
                      <Text style={[styles.karsilikliYazi, { color: c.textMuted }]}>Karşılıklı</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>{[k.motor, k.sehir].filter(Boolean).join(' · ') || `@${k.kullaniciAdi}`}</Text>
              </View>
              {kullanici && kullanici.id !== k.id ? (
                <Dugme etiket={k.takipEdiyorum ? 'Takiptesin' : 'Takip et'} tur={k.takipEdiyorum ? 'koyu' : 'dolu'} boy="kucuk" onPress={() => takip(k)} />
              ) : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ara: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, borderRadius: 23, paddingHorizontal: 15, marginHorizontal: 16, marginTop: 14, marginBottom: 6 },
  araGirdi: { flex: 1, fontSize: 15, padding: 0 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  adSatir: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ad: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  karsilikli: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  karsilikliYazi: { fontSize: 11, fontWeight: '700' },
  alt: { fontSize: 12.5, marginTop: 2 },
  yok: { textAlign: 'center', fontSize: 14, marginTop: 30 },
});
