import * as Location from 'expo-location';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { YolSeridi } from '@/components/yol-seridi';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { useKarsilama } from '@/lib/karsilama';
import { olay } from '@/lib/analitik';
import { useOturum } from '@/lib/oturum';
import { profilGuncelle, sehirleriGetir } from '@/lib/profil';
import { pushAc } from '@/lib/push';
import { fontSerif, radius, spacing, useTheme } from '@/theme';

type Sayfa = { ikon: IkonAdi | 'selam'; baslik: string; metin: string; maddeler: string[] };

const SAYFALAR: Sayfa[] = [
  {
    ikon: 'selam',
    baslik: 'Roteri\'ye hoş geldin',
    metin: 'Türkiye\'nin motosiklet topluluğu. Burada yol bilgisi, sohbet ve sürüş arkadaşı bulursun.',
    maddeler: ['Akış: son 7 günün gönderileri, filtreden eskilere ulaşırsın', 'Beğeni yerine "Selam" verirsin', 'Sürücüleri takip et, paylaşınca haberin olsun', 'İstersen anonim paylaşabilirsin'],
  },
  {
    ikon: 'motor',
    baslik: 'Birlikte sür',
    metin: '"Sürüş" gönderisi paylaşarak buluşma kurabilir, başkalarının buluşmalarına katılabilirsin.',
    maddeler: ['Anlık ya da planlı sürüş kur', '"Ben de Geliyorum!" ile istek gönder', 'Onaylanınca sohbet açılır'],
  },
  {
    ikon: 'harita',
    baslik: 'Harita ve garaj',
    metin: 'Aktif sürüşleri haritada gör, kendi motorlarını garajına ekle.',
    maddeler: ['Harita sekmesinde aktif sürüş pinleri', 'Profil ve Garaj: motorların ve gönderilerin', 'Mesajlar: sürüş arkadaşlarınla yazış'],
  },
];

/** İlk kayıttan sonra bir kez gösterilen kısa tur: 3 tanıtım sayfası + isteğe bağlı şehir seçimi + izin sayfası. */
const POPULER_SEHIRLER = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana'];
export default function Karsilama() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  // Sayfa alanının gerçek yüksekliği ölçülür; içerik buna göre ölçeklenir ve alanın ortasına oturur (düğme içerikten kopmaz).
  const [listeH, setListeH] = useState(0);
  const olc = listeH === 0 ? { ikon: 44, kap: 96, bosluk: spacing.lg, baslik: 28, metin: 16, serit: true } : listeH < 470 ? { ikon: 30, kap: 66, bosluk: spacing.sm, baslik: 22, metin: 14.5, serit: false } : listeH < 600 ? { ikon: 36, kap: 78, bosluk: spacing.md, baslik: 25, metin: 15, serit: false } : { ikon: 44, kap: 96, bosluk: spacing.lg, baslik: 28, metin: 16, serit: true };
  const sayfaStil = [styles.sayfa, { width, height: listeH || undefined, gap: olc.bosluk }];
  const ikonKapStil = [styles.ikonKap, { width: olc.kap, height: olc.kap, borderRadius: olc.kap / 2, backgroundColor: c.surface, borderColor: c.primary }];
  const baslikStil = [styles.baslik, { color: c.text, fontFamily: fontSerif, fontSize: olc.baslik }];
  const metinStil = [styles.metin, { color: c.textMuted, fontSize: olc.metin, lineHeight: olc.metin * 1.45 }];
  const { tamamla } = useKarsilama();
  const { kullanici } = useOturum();
  // Şehir adımı (isteğe bağlı): seçilen şehir hemen profile yazılır.
  const [sehirler, setSehirler] = useState<{ id: number; ad: string }[]>([]);
  const [sehirAra, setSehirAra] = useState('');
  const [secilenSehir, setSecilenSehir] = useState<{ id: number; ad: string } | null>(null);
  const [sehirHata, setSehirHata] = useState(false);
  useEffect(() => {
    sehirleriGetir().then(setSehirler).catch(() => {});
  }, []);
  const sehirOnerileri = useMemo(() => {
    const q = sehirAra.trim().toLocaleLowerCase('tr');
    if (!q) return sehirler.filter((x) => POPULER_SEHIRLER.includes(x.ad));
    return sehirler.filter((x) => x.ad.toLocaleLowerCase('tr').includes(q)).slice(0, 6);
  }, [sehirler, sehirAra]);
  const sehirSec = async (x: { id: number; ad: string }) => {
    setSehirHata(false);
    setSecilenSehir(x);
    setSehirAra('');
    if (kullanici && (await profilGuncelle(kullanici.id, { city_id: x.id }))) {
      setSecilenSehir(null);
      setSehirHata(true);
      return;
    }
    olay('sehir_secildi', false);
  };
  const kaydirma = useRef<FlatList>(null);
  const [sira, setSira] = useState(0);
  const [konumIzni, setKonumIzni] = useState<'bekle' | 'tamam' | 'red'>('bekle');
  const [bildirimIzni, setBildirimIzni] = useState<'bekle' | 'tamam' | 'red'>('bekle');
  const toplam = SAYFALAR.length + 2;
  const son = sira === toplam - 1;

  const bitir = () => {
    olay('karsilama_bitti', false);
    tamamla();
    router.replace('/akis' as Href);
  };
  const git = (i: number) => {
    kaydirma.current?.scrollToOffset({ offset: i * width, animated: true });
    setSira(i);
  };
  const kaydi = (e: NativeSyntheticEvent<NativeScrollEvent>) => setSira(Math.round(e.nativeEvent.contentOffset.x / width));

  const konumIste = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setKonumIzni(status === 'granted' ? 'tamam' : 'red');
    } catch {
      setKonumIzni('red');
    }
  };
  const bildirimIste = async () => setBildirimIzni((await pushAc()) ? 'tamam' : 'red');

  const IzinSayfasi = () => (
        <View style={sayfaStil}>
          {olc.serit ? <YolSeridi adet={7} style={styles.seridi} /> : null}
          <View style={ikonKapStil}>
            <Ikon ad="konum" boyut={olc.ikon} renk={c.primary} />
          </View>
          <Text style={baslikStil}>Son bir adım</Text>
          <Text style={metinStil}>İzinler isteğe bağlı. Sonradan Ayarlar'dan değiştirebilirsin.</Text>
          <View style={styles.maddeler}>
            <IzinSatiri
              ikon="konum"
              baslik="Konum"
              aciklama="Yakınındaki sürüşleri göstermek ve gönderine konum eklemek için."
              durum={konumIzni}
              onPress={konumIste}
            />
            <IzinSatiri
              ikon="zil"
              baslik="Bildirimler"
              aciklama="Selam, yorum, yeni takipçi ve sürüş isteklerinden haberdar olmak için."
              durum={bildirimIzni}
              onPress={bildirimIste}
            />
          </View>
        </View>
  );

  const sehirSayfasi = () => (
    <View style={sayfaStil}>
          {olc.serit ? <YolSeridi adet={7} style={styles.seridi} /> : null}
      <View style={ikonKapStil}>
        <Ikon ad="konum" boyut={olc.ikon} renk={c.primary} />
      </View>
      <Text style={baslikStil}>Şehrin neresi?</Text>
      <Text style={metinStil}>İstersen şehrini seç; şehrindeki sürüşleri ve duyuruları öne çıkarırız. Boş geçebilirsin.</Text>
      <View style={styles.maddeler}>
        <TextInput
          value={sehirAra}
          onChangeText={setSehirAra}
          placeholder="Şehir ara"
          placeholderTextColor={c.textMuted}
          autoCorrect={false}
          accessibilityLabel="Şehir ara"
          style={[styles.sehirGirdi, { color: c.text, backgroundColor: c.surface, borderColor: c.border }]}
        />
        <View style={styles.sehirHaplar}>
          {sehirOnerileri.map((x) => (
            <Pressable
              key={x.id}
              onPress={() => sehirSec(x)}
              accessibilityRole="button"
              accessibilityLabel={`${x.ad} şehrini seç`}
              style={[styles.sehirHap, { borderColor: secilenSehir?.id === x.id ? c.primary : c.border, backgroundColor: secilenSehir?.id === x.id ? c.primary : c.surface }]}>
              <Text style={[styles.sehirHapYazi, { color: secilenSehir?.id === x.id ? c.onPrimary : c.text }]}>{x.ad}</Text>
            </Pressable>
          ))}
        </View>
        {secilenSehir ? <Text style={[styles.izinMetin, { color: c.primary, textAlign: 'center' }]}>Şehrin: {secilenSehir.ad}</Text> : null}
        {sehirHata ? <Text style={[styles.izinMetin, { color: c.warning, textAlign: 'center' }]}>Kaydedilemedi; sonra profilinden seçebilirsin.</Text> : null}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.kap, { backgroundColor: c.bg, paddingTop: insets.top + spacing.md, paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.xl }]}>
      <View style={styles.ust}>
        {!son ? (
          <Pressable onPress={bitir} hitSlop={12} accessibilityRole="button" accessibilityLabel="Turu atla">
            <Text style={[styles.atla, { color: c.textMuted }]}>Atla</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        ref={kaydirma}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={kaydi}
        style={styles.sayfalar}
        onLayout={(e) => setListeH(Math.round(e.nativeEvent.layout.height))}
        extraData={[konumIzni, bildirimIzni]}
        data={[...SAYFALAR.map((_, i) => i), SAYFALAR.length, SAYFALAR.length + 1]}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(i) => String(i)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => {
          const s = SAYFALAR[item];
          if (item === SAYFALAR.length) return sehirSayfasi();
          if (!s) return <IzinSayfasi />;
          return (
            <View style={sayfaStil}>
          {olc.serit ? <YolSeridi adet={7} style={styles.seridi} /> : null}
              <View style={ikonKapStil}>
                {s.ikon === 'selam' ? <ZaferIsareti boyut={olc.ikon} renk={c.primary} fon={c.surface} dolu /> : <Ikon ad={s.ikon} boyut={olc.ikon} renk={c.primary} />}
              </View>
              <Text style={baslikStil}>{s.baslik}</Text>
              <Text style={metinStil}>{s.metin}</Text>
              <View style={styles.maddeler}>
                {s.maddeler.map((m) => (
                  <View key={m} style={[styles.madde, { backgroundColor: c.surface, borderColor: c.border }]}>
                    <Ikon ad="tik" boyut={16} renk={c.primary} />
                    <Text style={[styles.maddeYazi, { color: c.text }]}>{m}</Text>
                  </View>
                ))}
              </View>
            </View>
          );
        }}
      />

      <View style={styles.noktalar}>
        {Array.from({ length: toplam }, (_, i) => (
          <View key={i} style={[styles.nokta, { backgroundColor: i === sira ? c.primary : c.border, width: i === sira ? 22 : 8 }]} />
        ))}
      </View>
      <View style={styles.alt}>
        <Dugme etiket={son ? 'Başla' : 'İleri'} onPress={son ? bitir : () => git(sira + 1)} />
      </View>
    </KeyboardAvoidingView>
  );
}

function IzinSatiri({ ikon, baslik, aciklama, durum, onPress }: { ikon: IkonAdi; baslik: string; aciklama: string; durum: 'bekle' | 'tamam' | 'red'; onPress: () => void }) {
  const c = useTheme();
  return (
    <View style={[styles.izin, { backgroundColor: c.surface, borderColor: durum === 'tamam' ? c.primary : c.border }]}>
      <Ikon ad={ikon} boyut={22} renk={c.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.izinBaslik, { color: c.text }]}>{baslik}</Text>
        <Text style={[styles.izinMetin, { color: c.textMuted }]}>{aciklama}</Text>
        {durum === 'red' ? <Text style={[styles.izinMetin, { color: c.warning }]}>İzin verilmedi; sonradan telefon ayarlarından açabilirsin.</Text> : null}
      </View>
      {durum === 'tamam' ? (
        <Ikon ad="tik" boyut={22} renk={c.primary} />
      ) : (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${baslik} iznini aç`} style={[styles.izinDugme, { backgroundColor: c.primary }]}>
          <Text style={[styles.izinDugmeYazi, { color: c.onPrimary }]}>Aç</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1 },
  ust: { height: 32, alignItems: 'flex-end', paddingHorizontal: spacing.xl, justifyContent: 'center' },
  atla: { fontSize: 15, fontWeight: '700' },
  sayfalar: { flex: 1 },
  sayfa: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  seridi: { width: 170, alignSelf: 'center' },
  ikonKap: { width: 96, height: 96, borderRadius: 48, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  baslik: { fontSize: 28, fontWeight: '800', textAlign: 'center' },
  metin: { fontSize: 16, lineHeight: 23, textAlign: 'center' },
  maddeler: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
  madde: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  maddeYazi: { flex: 1, fontSize: 15, fontWeight: '600' },
  izin: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.5 },
  izinBaslik: { fontSize: 16, fontWeight: '800' },
  izinMetin: { fontSize: 13.5, lineHeight: 19 },
  izinDugme: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: radius.full },
  izinDugmeYazi: { fontSize: 14.5, fontWeight: '800' },
  sehirGirdi: { minHeight: 46, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.md, fontSize: 16 },
  sehirHaplar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  sehirHap: { paddingHorizontal: spacing.lg, paddingVertical: 9, borderRadius: radius.full, borderWidth: 1.5 },
  sehirHapYazi: { fontSize: 14.5, fontWeight: '700' },
  noktalar: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  nokta: { height: 8, borderRadius: 4 },
  alt: { paddingHorizontal: spacing.xl },
});
