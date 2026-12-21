import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AkisFiltrePaneli } from '@/components/akis-filtre-paneli';
import { useAltMenuBosluk } from '@/components/alt-menu';
import { BosDurum } from '@/components/bos-durum';
import { useFotoYakinlastirmaAktif } from '@/components/foto-yakinlastirma';
import { AltCizgiSekmeler } from '@/components/ekran';
import { GonderiKarti } from '@/components/gonderi-karti';
import { KartGirisi } from '@/components/hareket';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { IlkIpucu } from '@/components/ilk-ipucu';
import { IskeletKart } from '@/components/iskelet';
import { LigIpucu, useLigIpucu } from '@/components/lig-ipucu';
import { RoteriLogo } from '@/components/roteri-logo';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { YonetimBanneri } from '@/components/yonetim-banneri';
import { gonderiKategorileri, kategoriRenkleri, type KategoriId } from '@/demo/akis';
import { pasifMi, useAkis } from '@/lib/akis';
import { akisiSuz, bitenleriSona, MESAFE_BILINMIYOR, panelFiltreSayisi, sehirListesi, VARSAYILAN_FILTRE, zamanIcinde, ZAMANLAR, type FiltreSecimi, type Kapsam, type Siralama, type Zaman } from '@/lib/akis-filtre';
import { useFiltreAcDinle } from '@/lib/akis-olay';
import { useBildirim } from '@/lib/bildirim';
import { hafifTitresim } from '@/lib/titresim';
import { useGruplarim } from '@/lib/grup';
import { useTheme } from '@/theme';

type Sekme = 'hepsi' | KategoriId;
const SEKMELER: { id: Sekme; ad: string; renk?: string }[] = [
  { id: 'hepsi', ad: 'Tümü' },
  { id: 'surus', ad: 'Sürüş', renk: kategoriRenkleri.surus },
  { id: 'yolcu', ad: 'Artçı', renk: kategoriRenkleri.yolcu },
  { id: 'uyari', ad: 'Uyarı', renk: kategoriRenkleri.uyari },
  { id: 'geyik', ad: 'Sohbet', renk: kategoriRenkleri.geyik },
  { id: 'teknik', ad: 'Teknik', renk: kategoriRenkleri.teknik },
];
/** Boş durumda kategoriye göre ad ve paylaşma düğmesi. */
const KATEGORI_BOS: Record<KategoriId, { ad: string; olmadi: string; sen: string; eylem: string; ikon: IkonAdi | 'yolcu' }> = {
  surus: { ad: 'sürüş', olmadi: 'sürüş kurulmamış', sen: 'sürüşü sen kur', eylem: 'Sürüş kur', ikon: 'motor' },
  yolcu: { ad: 'artçı ilanı', olmadi: 'ilan açılmamış', sen: 'ilanı sen aç', eylem: 'İlan aç', ikon: 'yolcu' },
  uyari: { ad: 'uyarı', olmadi: 'uyarı paylaşılmamış', sen: 'yoldaki durumu sen bildir', eylem: 'Uyarı paylaş', ikon: 'uyari' },
  geyik: { ad: 'sohbet', olmadi: 'sohbet açılmamış', sen: 'sohbeti sen başlat', eylem: 'Sohbet başlat', ikon: 'sohbet' },
  teknik: { ad: 'teknik soru', olmadi: 'soru sorulmamış', sen: 'ilk soruyu sen sor', eylem: 'Soru sor', ikon: 'garaj' },
};

/** Seçili bir filtreyi gösteren, dokununca kaldıran sarı etiket. */
function Etiket({ yazi, onKaldir }: { yazi: string; onKaldir: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onKaldir}
      accessibilityRole="button"
      accessibilityLabel={`${yazi} filtresini kaldır`}
      style={({ pressed }) => [styles.etiket, { backgroundColor: `${c.primary}1A`, borderColor: `${c.primary}99` }, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.etiketYazi, { color: c.primary }]}>{yazi}</Text>
      <Ikon ad="kapat" boyut={13} renk={c.primary} />
    </Pressable>
  );
}

/** Ana akış: logo, ara / grup / lig / bildirim; alt çizgili kategori sekmeleri; sade kartlar. */
export default function Akis() {
  const yakinlastirma = useFotoYakinlastirmaAktif();
  const { bekleyen: grupBekleyen } = useGruplarim();
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bosluk = useAltMenuBosluk();
  const { okunmamis } = useBildirim();
  const { gonderiler, yukleniyor, yenile, dahaVar, dahaYukleniyor, dahaYukle, istekler, konumGps } = useAkis();
  const ligIpucu = useLigIpucu();
  const [sekme, setSekme] = useState<Sekme>('hepsi');
  const [kapsam, setKapsam] = useState<Kapsam>('hepsi');
  const [maksKm, setMaksKm] = useState<number | null>(VARSAYILAN_FILTRE.maksKm);
  const [sehir, setSehir] = useState<string | null>(null);
  const [siralama, setSiralama] = useState<Siralama>('yeni');
  const [zaman, setZaman] = useState<Zaman>(VARSAYILAN_FILTRE.zaman);
  const [panelAcik, setPanelAcik] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const kategori = sekme === 'hepsi' ? null : sekme;
  useFiltreAcDinle(useCallback(() => setPanelAcik(true), []));

  const sehirler = useMemo(() => sehirListesi(gonderiler), [gonderiler]);
  // Seçili şehrin gönderisi kalmadıysa (silindi/yenilendi) filtreyi sıfırla.
  useEffect(() => {
    if (sehir && !sehirler.some((x) => x.sehir === sehir)) setSehir(null);
  }, [sehir, sehirler]);

  const secim: FiltreSecimi = { kategori, kapsam, ara: '', maksKm, sehir, siralama, zaman };
  const zamanAdi = ZAMANLAR.find((z) => z.id === zaman)?.ad ?? '';
  // Süresi dolan sürüşler listenin sonuna iner: yeni içeriği aşağı itmesin.
  const liste = useMemo(
    () => bitenleriSona(akisiSuz(gonderiler, { kategori, kapsam, ara: '', maksKm, sehir, siralama, zaman }), pasifMi),
    [kategori, kapsam, maksKm, sehir, siralama, zaman, gonderiler],
  );
  // Seçili zaman aralığının dışında kalan (daha eski) gönderi var mı? Listenin sonunda "daha eskileri göster" çıkar.
  const eskiVar = useMemo(() => zaman !== 'hepsi' && gonderiler.some((g) => !zamanIcinde(g, zaman)), [gonderiler, zaman]);
  const panelSayisi = panelFiltreSayisi(secim);
  const panelDegis = (y: Partial<FiltreSecimi>) => {
    if (y.kapsam !== undefined) setKapsam(y.kapsam);
    if (y.maksKm !== undefined) setMaksKm(y.maksKm);
    if (y.sehir !== undefined) setSehir(y.sehir);
    if (y.siralama !== undefined) setSiralama(y.siralama);
    if (y.zaman !== undefined) setZaman(y.zaman);
  };
  const filtreleriTemizle = () => panelDegis({ kapsam: 'hepsi', maksKm: VARSAYILAN_FILTRE.maksKm, sehir: null, siralama: 'yeni', zaman: VARSAYILAN_FILTRE.zaman });
  const yenileDokun = async () => {
    setYenileniyor(true);
    try {
      await yenile();
    } finally {
      setYenileniyor(false);
    }
  };
  const sekmeSec = (s: Sekme) => {
    hafifTitresim();
    setSekme(s);
  };
  const paylas = (k?: KategoriId | null) => router.push((k ? `/yeni-gonderi?kategori=${k}` : '/yeni-gonderi') as Href);

  // Boş durum: neden boş olduğunu söyler, iki çıkış yolu verir.
  const bosDurum = () => {
    if (gonderiler.length === 0) {
      return <BosDurum ikon="korna" baslik="Henüz gönderi yok" metin="Akış topluluğun paylaşımlarıyla dolacak. İlk gönderiyi sen paylaşabilirsin." eylem="Gönderi paylaş" onEylem={() => paylas()} />;
    }
    const kb = kategori ? KATEGORI_BOS[kategori] : null;
    const renk = kategori ? (gonderiKategorileri.find((k) => k.id === kategori)?.renk ?? c.primary) : c.primary;
    const ad = kb?.ad ?? 'gönderi';
    const simge = kb?.ikon === 'yolcu' ? <YolcuIsareti tur="al" boyut={30} renk={renk} /> : undefined;
    const ikon: IkonAdi = kb && kb.ikon !== 'yolcu' ? kb.ikon : 'korna';
    if (kapsam === 'yakin' && gonderiler.every((g) => g.mesafeKm >= MESAFE_BILINMIYOR)) {
      return (
        <BosDurum
          ikon="konum"
          baslik="Konumun gerekli"
          metin="Yakınındakileri görmek için konum iznini aç. Konumun yalnız mesafe hesabında kullanılır."
          eylem="Konumu aç"
          onEylem={() => konumGps()}
          ikinciEylem="Tüm gönderiler"
          onIkinciEylem={() => setKapsam('hepsi')}
        />
      );
    }
    const zamanCumle = zaman === 'hepsi' ? '' : `${zamanAdi}${zaman === 'gun' ? 'te' : 'de'} `;
    const yer = kapsam === 'yakin' && maksKm != null ? `${maksKm} km içinde ` : sehir ? `${sehir} içinde ` : '';
    const baslik = kapsam === 'yakin' ? `Yakınında ${ad} yok` : kapsam === 'anonim' ? `Anonim duvarda ${ad} yok` : `Henüz ${ad} yok`;
    const metin = `${zamanCumle}${yer}${kb?.olmadi ?? 'gönderi paylaşılmamış'}.`.replace(/^./, (h) => h.toLocaleUpperCase('tr'));
    const ikinci =
      kapsam === 'yakin' && maksKm != null && maksKm < 50
        ? { ad: 'Mesafeyi 50 km yap', f: () => setMaksKm(50) }
        : kapsam === 'yakin' && maksKm != null && maksKm < 100
          ? { ad: 'Mesafeyi 100 km yap', f: () => setMaksKm(100) }
          : eskiVar
            ? { ad: 'Daha eskileri göster', f: () => setZaman('hepsi') }
            : panelSayisi
              ? { ad: 'Filtreleri temizle', f: filtreleriTemizle }
              : kategori
                ? { ad: 'Tüm gönderiler', f: () => setSekme('hepsi') }
                : null;
    return (
      <BosDurum
        ikon={ikon}
        simge={simge}
        renk={renk}
        baslik={baslik}
        metin={`${metin} ${ikinci?.ad.startsWith('Mesafe') ? 'Mesafeyi artır ya da' : 'İstersen'} ${kb?.sen ?? 'ilk gönderiyi sen paylaş'}.`}
        eylem={kb?.eylem ?? 'Gönderi paylaş'}
        onEylem={() => paylas(kategori)}
        ikinciEylem={ikinci?.ad}
        onIkinciEylem={ikinci?.f}
      />
    );
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <View style={{ paddingTop: insets.top, backgroundColor: c.bg }}>
        <View style={styles.ust}>
          <RoteriLogo yukseklik={19} renk={c.text} isaret={c.primary} />
          <View style={styles.simgeler}>
            <Pressable onPress={() => router.push(`/ara?filtre=${panelSayisi}` as Href)} hitSlop={10} accessibilityRole="button" accessibilityLabel={panelSayisi ? `Ara ve filtrele, ${panelSayisi} filtre açık` : 'Ara ve filtrele'}>
              <Ikon ad="ara" boyut={23} renk={panelSayisi ? c.primary : c.text} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/gruplar' as Href)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={grupBekleyen ? `Gruplar, ${grupBekleyen} bekleyen katılma isteği` : 'Gruplar'}>
              <Ikon ad="grup" boyut={24} renk={c.text} />
              {grupBekleyen ? <View style={[styles.zilNokta, { backgroundColor: c.primary, borderColor: c.bg }]} /> : null}
            </Pressable>
            <Pressable
              onPress={() => {
                ligIpucu.kapat();
                router.push('/lig' as Href);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Lig">
              <Ikon ad="kupa" boyut={22} renk={c.text} />
            </Pressable>
            <Pressable onPress={() => router.push('/bildirimler' as Href)} hitSlop={10} accessibilityRole="button" accessibilityLabel={okunmamis ? `Bildirimler, ${okunmamis} okunmamış` : 'Bildirimler'}>
              <Ikon ad="zil" boyut={23} renk={c.text} />
              {okunmamis ? <View style={[styles.zilNokta, { backgroundColor: c.danger, borderColor: c.bg }]} /> : null}
            </Pressable>
          </View>
        </View>
        <AltCizgiSekmeler sekmeler={SEKMELER} secili={sekme} onSec={sekmeSec} aralik={20} kenar={18} style={{ marginTop: 4 }} />
        {panelSayisi ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.etiketler} accessibilityLabel="Seçili filtreler">
            {kapsam !== 'hepsi' ? <Etiket yazi={kapsam === 'anonim' ? 'Anonim duvar' : `Yakınımdakiler · ${maksKm == null ? 'Sınırsız' : `${maksKm} km`}`} onKaldir={() => setKapsam('hepsi')} /> : null}
            {sehir ? <Etiket yazi={sehir} onKaldir={() => setSehir(null)} /> : null}
            {siralama !== 'yeni' && kapsam !== 'yakin' ? <Etiket yazi="En çok selam" onKaldir={() => setSiralama('yeni')} /> : null}
            {zaman !== VARSAYILAN_FILTRE.zaman ? <Etiket yazi={zamanAdi === 'Tümü' ? 'Tüm zamanlar' : zamanAdi} onKaldir={() => setZaman(VARSAYILAN_FILTRE.zaman)} /> : null}
            <Pressable onPress={() => setPanelAcik(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Filtreyi düzenle" style={[styles.duzenle, { backgroundColor: c.kart }]}>
              <Ikon ad="filtre" boyut={15} renk={c.text} />
            </Pressable>
          </ScrollView>
        ) : null}
      </View>

      <FlatList
        scrollEnabled={!yakinlastirma}
        data={liste}
        keyExtractor={(g) => g.id}
        ListHeaderComponent={
          <View style={styles.baslikAlani}>
            <YonetimBanneri />
            <IlkIpucu />
          </View>
        }
        renderItem={({ item, index }) => (
          <KartGirisi id={`akis:${item.id}`} index={index}>
            <GonderiKarti g={item} istek={istekler[item.id]} />
          </KartGirisi>
        )}
        ItemSeparatorComponent={Ayrac}
        // Ekrandan uzak kartları üretme/tutma: ilk açılış ve kaydırma hafifler.
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        updateCellsBatchingPeriod={60}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        // Sona yaklaşınca bir sonraki sayfa yüklenir; yalnız seçili zaman aralığı henüz dolmamışken ya da "Tümü" seçiliyken.
        onEndReached={() => {
          if (dahaVar && !dahaYukleniyor && (zaman === 'hepsi' || !eskiVar)) dahaYukle();
        }}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          dahaYukleniyor ? (
            <View style={styles.eski}>
              <ActivityIndicator size="small" color={c.primary} />
            </View>
          ) : eskiVar && liste.length > 0 ? (
            <Pressable onPress={() => setZaman('hepsi')} accessibilityRole="button" hitSlop={8} style={styles.eski}>
              <Text style={[styles.eskiYazi, { color: c.textMuted }]}>{`${zamanAdi} dışındaki eski gönderiler`}</Text>
              <Text style={[styles.eskiYazi, { color: c.primary, fontWeight: '700' }]}>Göster</Text>
            </Pressable>
          ) : undefined
        }
        contentContainerStyle={[styles.icerik, { paddingBottom: bosluk + 12 }]}
        refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenileDokun} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.kart} />}
        ListEmptyComponent={yukleniyor && gonderiler.length === 0 ? <IskeletKart /> : bosDurum()}
      />

      <LigIpucu gorunur={ligIpucu.gorunur} kapat={ligIpucu.kapat} ust={insets.top + 46} sag={61} />
      <AkisFiltrePaneli gorunur={panelAcik} onKapat={() => setPanelAcik(false)} secim={secim} onDegis={panelDegis} sehirler={sehirler} sonucSayisi={liste.length} />
    </View>
  );
}

function Ayrac() {
  return <View style={{ height: 10 }} />;
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ust: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  simgeler: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  zilNokta: { position: 'absolute', right: 1, top: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  etiketler: { gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 2, alignItems: 'center' },
  etiket: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1 },
  etiketYazi: { fontSize: 12.5, fontWeight: '700' },
  duzenle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  baslikAlani: {},
  icerik: { paddingHorizontal: 12, paddingTop: 12, flexGrow: 1 },
  eski: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 20 },
  eskiYazi: { fontSize: 13.5 },
});
