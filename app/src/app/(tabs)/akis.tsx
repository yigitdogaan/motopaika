import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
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
import { YaklasanSerit } from '@/components/yaklasan-serit';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { YonetimBanneri } from '@/components/yonetim-banneri';
import { gonderiKategorileri, kategoriRenkleri, type KategoriId } from '@/demo/akis';
import { pasifMi, useAkis, type AkisGonderisi } from '@/lib/akis';
import { akisiSuz, bitenleriSona, MESAFE_BILINMIYOR, panelFiltreSayisi, sehirListesi, VARSAYILAN_FILTRE, zamanIcinde, ZAMANLAR, type FiltreSecimi, type Kapsam, type Siralama, type Zaman } from '@/lib/akis-filtre';
import { cekilisGonderisiMi, donukSirayiUygula, sanaOzelSirala, sonResmiyiBasa, yaklasanlar, type DonukSira } from '@/lib/akis-sirala';
import { useFiltreAcDinle } from '@/lib/akis-olay';
import { useBildirim } from '@/lib/bildirim';
import { useKarsilama } from '@/lib/karsilama';
import { useOturum } from '@/lib/oturum';
import { puanDene, puanGunSay } from '@/lib/puan';
import { hafifTitresim } from '@/lib/titresim';
import { useGruplarim } from '@/lib/grup';
import { useTheme } from '@/theme';

/** Listenin en üstü sayılan kaydırma payı: buradayken yeni gönderi düğmesiz, doğrudan düşer. */
const UST_PAYI = 40;

/** İlk iki sekme bütün gönderileri gösterir, yalnız sırası değişir: "Sana Özel" (varsayılan) ve "En Yeni". */
type AnaSekme = 'ozel' | 'yeni';
type Sekme = AnaSekme | KategoriId;
const anaSekmeMi = (s: Sekme): s is AnaSekme => s === 'ozel' || s === 'yeni';
const SEKME_ANAHTARI = 'roteri.akis-sekme.v1';
// Ekran sekmeler arasında kapanıp açılır; son ana sekme ve "Sana Özel" sırası bu yüzden bileşenin dışında tutulur.
let sonAnaSekme: AnaSekme | null = null;
let sonSira: (DonukSira & { uid?: string; konumlu: boolean }) | null = null;
/** Bu süreden eski sıra, ekrana dönünce (liste en üstteyken) yeniden hesaplanır. */
const SIRA_OMRU_MS = 20 * 60_000;

const SEKMELER: { id: Sekme; ad: string; renk?: string }[] = [
  { id: 'ozel', ad: 'Sana Özel' },
  { id: 'yeni', ad: 'En Yeni' },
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
  const { gonderiler, takipler, konumum, yeniIdler, yenileriGoster, yukleniyor, yenile, dahaVar, dahaYukleniyor, dahaYukle, istekler, konumGps } = useAkis();
  const ligIpucu = useLigIpucu();
  const [sekme, setSekme] = useState<Sekme>(sonAnaSekme ?? 'ozel');
  const [kapsam, setKapsam] = useState<Kapsam>('hepsi');
  const [maksKm, setMaksKm] = useState<number | null>(VARSAYILAN_FILTRE.maksKm);
  const [sehir, setSehir] = useState<string | null>(null);
  const [siralama, setSiralama] = useState<Siralama>('yeni');
  const [zaman, setZaman] = useState<Zaman>(VARSAYILAN_FILTRE.zaman);
  const [panelAcik, setPanelAcik] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const kategori = anaSekmeMi(sekme) ? null : sekme;
  // Mağaza puanı: akış birkaç saniye sakin dururken, uygun kişiden en çok 120 günde bir istenir (kurallar lib/puan'da).
  useEffect(() => {
    if (sonAnaSekme) return;
    AsyncStorage.getItem(SEKME_ANAHTARI)
      .then((s) => {
        if (sonAnaSekme) return;
        sonAnaSekme = s === 'yeni' ? 'yeni' : 'ozel';
        if (s === 'yeni') setSekme((o) => (o === 'ozel' ? 'yeni' : o));
      })
      .catch(() => {});
  }, []);
  const { kullanici } = useOturum();
  const { gosterilmeli: karsilamaAcik } = useKarsilama();
  const uid = kullanici?.id;
  useFocusEffect(
    useCallback(() => {
      if (!uid || karsilamaAcik !== false) return;
      let burada = true;
      puanGunSay();
      const t = setTimeout(() => puanDene(uid, () => burada), 6000);
      return () => {
        burada = false;
        clearTimeout(t);
      };
    }, [uid, karsilamaAcik]),
  );
  useFiltreAcDinle(useCallback(() => setPanelAcik(true), []));

  const sehirler = useMemo(() => sehirListesi(gonderiler), [gonderiler]);
  // Seçili şehrin gönderisi kalmadıysa (silindi/yenilendi) filtreyi sıfırla.
  useEffect(() => {
    if (sehir && !sehirler.some((x) => x.sehir === sehir)) setSehir(null);
  }, [sehir, sehirler]);

  const secim: FiltreSecimi = { kategori, kapsam, ara: '', maksKm, sehir, siralama, zaman };
  const zamanAdi = ZAMANLAR.find((z) => z.id === zaman)?.ad ?? '';
  const ozelSira = sekme === 'ozel' && kapsam !== 'yakin' && siralama === 'yeni';
  // "Sana Özel" sırası dondurulur: selam verince ya da gönderiden dönünce kartlar yer değiştirmez.
  // Aşağı çekince, konum ilk kez öğrenilince ve uzun aradan sonra ekrana dönünce yeniden hesaplanır.
  const [sira, setSira] = useState<DonukSira | null>(() => (sonSira && sonSira.uid === uid && Date.now() - sonSira.an < SIRA_OMRU_MS ? sonSira : null));
  const konumlu = useMemo(() => gonderiler.some((g) => g.mesafeKm < MESAFE_BILINMIYOR), [gonderiler]);
  const veri = useRef({ gonderiler, takipler, sehir: konumum?.sehir, uid, konumlu });
  useEffect(() => {
    veri.current = { gonderiler, takipler, sehir: konumum?.sehir, uid, konumlu };
  });
  const sirayiYenile = useCallback(() => {
    const v = veri.current;
    if (!v.gonderiler.length) return;
    const an = Date.now();
    sonSira = { idler: sanaOzelSirala(v.gonderiler, { simdi: an, takipler: v.takipler, sehir: v.sehir }).map((g) => g.id), an, uid: v.uid, konumlu: v.konumlu };
    setSira(sonSira);
  }, []);
  // Aşağı çekip yenileyince: yeni liste işlendikten sonra (aynı çizimin ardından) sıralanır.
  const [siralaIste, setSiralaIste] = useState(0);
  useEffect(() => {
    if (siralaIste) sirayiYenile();
  }, [siralaIste, sirayiYenile]);
  const doluMu = gonderiler.length > 0;
  useEffect(() => {
    if (doluMu && (!sonSira || sonSira.uid !== uid || !sira || (konumlu && !sonSira.konumlu))) sirayiYenile();
  }, [doluMu, konumlu, sira, uid, sirayiYenile]);
  // Süresi dolan sürüşler listenin sonuna iner: yeni içeriği aşağı itmesin.
  const suzulen = useMemo(
    () => {
      const l = akisiSuz(gonderiler, { kategori, kapsam, ara: '', maksKm, sehir, siralama, zaman });
      const varsayilan = !kategori && kapsam === 'hepsi' && !sehir && siralama === 'yeni';
      // "En Yeni": başta Roteri'nin son gönderisi, altında bütün gönderiler yalnız paylaşılma zamanına göre.
      if (sekme === 'yeni' && varsayilan) return sonResmiyiBasa(l, gonderiler);
      const sirali = bitenleriSona(bitenleriSona(ozelSira && sira ? donukSirayiUygula(l, sira) : l, pasifMi), cekilisGonderisiMi);
      // Roteri'nin son gönderisi "Sana Özel"de de en üstte; filtre ya da farklı sıralama seçilince karışmaz.
      return varsayilan ? sonResmiyiBasa(sirali, gonderiler) : sirali;
    },
    [kategori, kapsam, maksKm, sehir, siralama, zaman, gonderiler, ozelSira, sira, sekme],
  );
  // Canlı düşen gönderiler, liste aşağı kaydırılmışken okunan kartı itmesin diye "yeni gönderi" düğmesinin arkasında bekler.
  const gorunur = useMemo(() => (yeniIdler.length ? suzulen.filter((g) => !yeniIdler.includes(g.id) || (sekme !== 'yeni' && cekilisGonderisiMi(g))) : suzulen), [suzulen, yeniIdler, sekme]);
  const yeniSayi = suzulen.length - gorunur.length;
  // Yaklaşan sürüş şeridi: yalnız iki ana sekmede ve filtre seçili değilken. Saati geçen kendiliğinden çıkar.
  const [dakika, setDakika] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setDakika(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const seritAcik = anaSekmeMi(sekme) && kapsam === 'hepsi' && !sehir;
  const serit = useMemo(() => (seritAcik ? yaklasanlar(gonderiler, { simdi: dakika, sehir: konumum?.sehir }) : []), [seritAcik, gonderiler, dakika, konumum?.sehir]);
  const kaydirma = useRef<FlatList<AkisGonderisi>>(null);
  const [ustte, setUstte] = useState(true);
  const kaydi = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y < UST_PAYI;
    if (y !== ustte) setUstte(y);
  };
  useEffect(() => {
    if (ustte && yeniIdler.length) yenileriGoster();
  }, [ustte, yeniIdler, yenileriGoster]);
  const ustteRef = useRef(true);
  useEffect(() => {
    ustteRef.current = ustte;
  }, [ustte]);
  useFocusEffect(
    useCallback(() => {
      if (ustteRef.current && sonSira && Date.now() - sonSira.an > SIRA_OMRU_MS) sirayiYenile();
    }, [sirayiYenile]),
  );
  const yenilereGit = () => {
    hafifTitresim();
    yenileriGoster();
    kaydirma.current?.scrollToOffset({ offset: 0, animated: true });
  };
  // Seçili zaman aralığının dışında kalan (daha eski) gönderi var mı? Listenin sonunda "daha eskileri göster" çıkar.
  const eskiVar = useMemo(() => zaman !== 'hepsi' && gonderiler.some((g) => !zamanIcinde(g, zaman)), [gonderiler, zaman]);
  // "En Yeni" dışında çekiliş gönderileri ancak yüklenecek başka gönderi kalmayınca, listenin en sonunda görünür.
  const dahaGelecek = dahaVar && (zaman === 'hepsi' || !eskiVar);
  const liste = useMemo(() => (dahaGelecek && sekme !== 'yeni' ? gorunur.filter((g) => !cekilisGonderisiMi(g)) : gorunur), [gorunur, dahaGelecek, sekme]);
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
      setSiralaIste((n) => n + 1);
    } finally {
      setYenileniyor(false);
    }
  };
  const sekmeSec = (s: Sekme) => {
    hafifTitresim();
    if (anaSekmeMi(s)) {
      sonAnaSekme = s;
      AsyncStorage.setItem(SEKME_ANAHTARI, s).catch(() => {});
    }
    if (s !== sekme) kaydirma.current?.scrollToOffset({ offset: 0, animated: false });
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
                ? { ad: 'Tüm gönderiler', f: () => setSekme(sonAnaSekme ?? 'ozel') }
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

      <View style={{ flex: 1 }}>
        <FlatList
          ref={kaydirma}
          onScroll={kaydi}
          scrollEventThrottle={64}
          scrollEnabled={!yakinlastirma}
          data={liste}
          keyExtractor={(g) => g.id}
          ListHeaderComponent={
            <View style={styles.baslikAlani}>
              <YonetimBanneri />
              <IlkIpucu />
              <YaklasanSerit liste={serit} />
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
            if (dahaGelecek && !dahaYukleniyor) dahaYukle();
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
        {yeniSayi > 0 && !ustte ? (
          <View style={styles.yeniKap} pointerEvents="box-none">
            <Pressable
              onPress={yenilereGit}
              accessibilityRole="button"
              accessibilityLiveRegion="polite"
              accessibilityLabel={`${yeniSayi} yeni gönderi. Göstermek için dokun`}
              style={({ pressed }) => [styles.yeni, { backgroundColor: c.primary }, pressed && { opacity: 0.85 }]}>
              <Ikon ad="okYukari" boyut={16} renk={c.onPrimary} />
              <Text style={[styles.yeniYazi, { color: c.onPrimary }]}>{`${yeniSayi} yeni gönderi`}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <LigIpucu gorunur={ligIpucu.gorunur} kapat={ligIpucu.kapat} ust={insets.top + 46} sag={61} />
      <AkisFiltrePaneli gorunur={panelAcik} onKapat={() => setPanelAcik(false)} secim={secim} onDegis={panelDegis} sehirler={sehirler} sonucSayisi={liste.length} sanaOzel={sekme === 'ozel'} />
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
  yeniKap: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
  yeni: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 16, borderRadius: 19, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  yeniYazi: { fontSize: 14, fontWeight: '800' },
  icerik: { paddingHorizontal: 12, paddingTop: 12, flexGrow: 1 },
  eski: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 20 },
  eskiYazi: { fontSize: 13.5 },
});
