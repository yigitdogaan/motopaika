import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { EkranBasligi } from '@/components/ekran';
import { DurumYazisi, GrupFoto, GrupSatiri, SehirSecici } from '@/components/grup-ui';
import { Ikon } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { Dugme } from '@/components/yol-ui';
import {
  basvuruGeriAl, benimBasvurum, GRUP_SINIRI, grupListesi, istekGonder, useGruplarim,
  type Basvurum, type GrupOzeti, type GrupSiralama,
} from '@/lib/grup';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

const SIRALAMALAR: { id: GrupSiralama; ad: string }[] = [
  { id: 'puan', ad: 'Haftalık puan' },
  { id: 'uye', ad: 'Üye sayısı' },
  { id: 'yeni', ad: 'En yeni' },
];

/** Gruplar: üstte "Grupların" ve grup kur kartı, altında arama, şehir ve sıralamayla tüm gruplar. */
export default function Gruplar() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gruplar: benim, yenile: gruplarimiYenile } = useGruplarim();
  const [liste, setListe] = useState<GrupOzeti[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [arama, setArama] = useState('');
  const [siralama, setSiralama] = useState<GrupSiralama>('puan');
  const [sehir, setSehir] = useState<{ id: number | null; ad: string | null }>({ id: null, ad: null });
  const [sehirAcik, setSehirAcik] = useState(false);
  const [basvuru, setBasvuru] = useState<Basvurum | null>(null);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const sorgu = useRef(0);

  const yukle = useCallback(async () => {
    const no = ++sorgu.current;
    const [l, b] = await Promise.all([grupListesi({ arama, sehirId: sehir.id, siralama }), benimBasvurum().catch(() => null)]);
    if (no !== sorgu.current) return;
    setHata(l.hata ?? null);
    setListe(l.veri ?? []);
    setBasvuru(b);
  }, [arama, sehir.id, siralama]);

  useEffect(() => {
    const t = setTimeout(yukle, arama ? 300 : 0);
    return () => clearTimeout(t);
  }, [yukle, arama]);
  useFocusEffect(
    useCallback(() => {
      gruplarimiYenile();
    }, [gruplarimiYenile]),
  );

  const yenile = async () => {
    setYenileniyor(true);
    gruplarimiYenile();
    await yukle();
    setYenileniyor(false);
  };

  const istekSayisi = (liste ?? []).filter((g) => g.durum === 'istek').length;
  const dolu = benim.length + istekSayisi + (basvuru?.durum === 'pending' ? 1 : 0) >= GRUP_SINIRI;
  const grubaGit = (id: string) => router.push({ pathname: '/grup/[id]', params: { id } } as unknown as Href);

  const katil = async (g: GrupOzeti) => {
    setMesgul(g.id);
    hafifTitresim();
    const r = await istekGonder(g.id);
    setMesgul(null);
    if (r.hata) return Alert.alert('İstek gönderilemedi', r.hata);
    setListe((l) => (l ?? []).map((x) => (x.id === g.id ? { ...x, durum: 'istek' } : x)));
  };

  const geriCek = () =>
    Alert.alert('Başvuruyu geri çek', 'Grup başvurun silinecek. İstersen sonra yeniden başvurabilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Geri çek',
        style: 'destructive',
        onPress: async () => {
          const r = await basvuruGeriAl();
          if (r.hata) return Alert.alert('Geri çekilemedi', r.hata);
          setBasvuru(null);
        },
      },
    ]);

  const sag = (g: GrupOzeti) => {
    if (g.durum === 'uye') return <DurumYazisi metin="Üyesin" vurgu />;
    if (g.durum === 'istek') return <DurumYazisi metin="İstek gönderildi" />;
    if (dolu) return <DurumYazisi metin="3 grup sınırı" />;
    return (
      <Pressable onPress={() => katil(g)} disabled={mesgul === g.id} accessibilityRole="button" accessibilityLabel={`${g.ad} grubuna katılma isteği gönder`} style={[styles.katil, { backgroundColor: c.primary }]}>
        {mesgul === g.id ? <ActivityIndicator size="small" color={c.onPrimary} /> : <Text style={[styles.katilYazi, { color: c.onPrimary }]}>Katıl</Text>}
      </Pressable>
    );
  };

  const ust = (
    <View style={{ gap: 14, paddingBottom: 6 }}>
      <View style={[styles.kart, { backgroundColor: c.kart }]}>
        <View style={styles.kartUst}>
          <Text style={[styles.kartBaslik, { color: c.text }]}>Grupların</Text>
          <Text style={[styles.sayac, { color: c.textMuted }]}>{`${benim.length}/${GRUP_SINIRI}`}</Text>
        </View>
        {benim.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {benim.map((g) => (
              <Pressable key={g.id} onPress={() => grubaGit(g.id)} accessibilityRole="button" accessibilityLabel={`${g.ad} grubu`} style={[styles.benimGrup, { backgroundColor: c.kartIc }]}>
                <GrupFoto uri={g.fotoUrl} etiket={g.etiket} boyut={34} />
                <View style={{ maxWidth: 120 }}>
                  <Text style={[styles.benimAd, { color: c.text }]} numberOfLines={1}>
                    {g.ad}
                  </Text>
                  <Text style={[styles.benimAlt, { color: g.gorunen ? c.primary : c.textMuted }]} numberOfLines={1}>
                    {`#${g.etiket}${g.gorunen ? ' · Görünen' : ''}`}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <Text style={[styles.not, { color: c.textMuted }]}>Henüz bir grubun yok. Aşağıdan bir gruba katıl ya da kendi grubunu kur.</Text>
        )}
        {basvuru?.durum === 'pending' ? (
          <View style={[styles.basvuru, { backgroundColor: c.primary + '14', borderColor: c.primary + '40' }]}>
            <Ikon ad="kumSaati" boyut={20} renk={c.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.basvuruBaslik, { color: c.text }]}>{`Başvurun inceleniyor: ${basvuru.ad} #${basvuru.etiket}`}</Text>
              <Text style={[styles.not, { color: c.textMuted, marginTop: 2 }]}>Roteri yönetimi seninle özelden iletişime geçecek.</Text>
            </View>
            <Pressable onPress={geriCek} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.baglanti, { color: c.textMuted }]}>Geri çek</Text>
            </Pressable>
          </View>
        ) : basvuru?.durum === 'rejected' ? (
          <View style={[styles.basvuru, { backgroundColor: c.kirmizi + '14', borderColor: c.kirmizi + '40' }]}>
            <Ikon ad="uyari" boyut={20} renk={c.kirmizi} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.basvuruBaslik, { color: c.text }]}>{`${basvuru.ad} başvurun reddedildi`}</Text>
              {basvuru.redNedeni ? <Text style={[styles.not, { color: c.textMuted, marginTop: 2 }]}>{`Gerekçe: ${basvuru.redNedeni}`}</Text> : null}
            </View>
            {!dolu ? (
              <Pressable onPress={() => router.push('/grup/yeni' as Href)} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.baglanti, { color: c.primary }]}>Düzenle</Text>
              </Pressable>
            ) : null}
          </View>
        ) : !dolu ? (
          <Dugme etiket="Grup kur" ikon="arti" tur="sariton" onPress={() => router.push('/grup/yeni' as Href)} />
        ) : null}
      </View>

      <View style={[styles.ara, { backgroundColor: c.kart }]}>
        <Ikon ad="ara" boyut={18} renk={c.textMuted} />
        <TextInput
          value={arama}
          onChangeText={setArama}
          placeholder="Grup adı ya da #etiket"
          placeholderTextColor="#7A7A7A"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.araGirdi, { color: c.text }]}
          accessibilityLabel="Grup ara"
        />
        {arama ? (
          <Pressable onPress={() => setArama('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Aramayı temizle">
            <Ikon ad="kapatDaire" boyut={18} renk={c.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Pressable onPress={() => setSehirAcik(true)} accessibilityRole="button" style={[styles.cip, { backgroundColor: sehir.id ? c.primary + '1F' : c.kart }]}>
          <Ikon ad="konum" boyut={14} renk={sehir.id ? c.primary : c.textMuted} />
          <Text style={[styles.cipYazi, { color: sehir.id ? c.primary : c.text }]}>{sehir.ad ?? 'Tüm şehirler'}</Text>
        </Pressable>
        {SIRALAMALAR.map((s) => (
          <Pressable key={s.id} onPress={() => setSiralama(s.id)} accessibilityRole="button" accessibilityState={{ selected: siralama === s.id }} style={[styles.cip, { backgroundColor: siralama === s.id ? c.surfaceAlt : c.kart }]}>
            <Text style={[styles.cipYazi, { color: siralama === s.id ? c.text : c.textMuted }]}>{s.ad}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Gruplar" tur="kucuk" geri />
      {liste === null ? (
        <View style={{ paddingHorizontal: 16 }}>
          {ust}
          <IskeletListe adet={5} />
        </View>
      ) : (
        <FlatList
          data={liste}
          keyExtractor={(g) => g.id}
          ListHeaderComponent={ust}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 10 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={c.primary} />}
          renderItem={({ item }) => <GrupSatiri g={item} onPress={() => grubaGit(item.id)} sag={sag(item)} />}
          ListEmptyComponent={
            hata ? (
              <BosDurum ikon="uyari" baslik="Gruplar yüklenemedi" metin={hata} eylem="Tekrar dene" onEylem={yukle} />
            ) : arama || sehir.id ? (
              <BosDurum ikon="ara" baslik="Sonuç yok" metin="Aramana uyan grup bulamadık." />
            ) : (
              <BosDurum ikon="grup" baslik="Henüz grup yok" metin="İlk grubu sen kur." eylem={dolu ? undefined : 'Grup kur'} onEylem={() => router.push('/grup/yeni' as Href)} />
            )
          }
        />
      )}
      <SehirSecici
        gorunur={sehirAcik}
        secili={sehir.id}
        onSec={(id, ad) => {
          setSehir({ id, ad });
          setSehirAcik(false);
        }}
        onKapat={() => setSehirAcik(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  kart: { borderRadius: 20, padding: 14, gap: 12 },
  kartUst: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kartBaslik: { fontSize: 16, fontWeight: '800' },
  sayac: { fontSize: 13, fontWeight: '700' },
  benimGrup: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, borderRadius: 14 },
  benimAd: { fontSize: 13.5, fontWeight: '700' },
  benimAlt: { fontSize: 11.5, fontWeight: '700', marginTop: 1 },
  not: { fontSize: 13, lineHeight: 18 },
  basvuru: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  basvuruBaslik: { fontSize: 14, fontWeight: '700' },
  baglanti: { fontSize: 13.5, fontWeight: '700' },
  ara: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 15, paddingHorizontal: 13 },
  araGirdi: { flex: 1, fontSize: 15 },
  cip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 13, borderRadius: 17 },
  cipYazi: { fontSize: 13, fontWeight: '700' },
  katil: { height: 32, minWidth: 64, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  katilYazi: { fontSize: 13, fontWeight: '800' },
});
