import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { EkranUstu } from '@/components/ekran-ustu';
import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { HaritaFiltreDugmesi, HaritaFiltrePopup, type HaritaTuru } from '@/components/harita-filtre';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { kategoriRenkleri } from '@/demo/akis';
import { demoBulusmalar, type Bulusma } from '@/demo/harita';
import { pasifMi, useAkis } from '@/lib/akis';
import { olay } from '@/lib/analitik';
import { oylaPasifMi, uyariBilgisi, uyariOyla, uyariOyOzeti, uyariPasifMi, type UyariOyu } from '@/lib/uyari';
import { planliZamanYazi } from '@/lib/zaman';
import { anlikKoordinat } from '@/lib/konum';
import { odaIdBul } from '@/lib/sohbet';
import { supabase } from '@/lib/supabase';
import { radius, spacing, useTema, useTheme } from '@/theme';

// İstanbul ve çevresi başlangıç görünümü; Expo Go'da hazır react-native-maps (API anahtarı gerektirmez).
const ISTANBUL = { latitude: 41.08, longitude: 29.2, latitudeDelta: 0.75, longitudeDelta: 0.95 };

// Android'de Google Maps anahtarı yoksa harita yerel olarak çöker; bu durumda sürüşler liste olarak gösterilir.
const HARITA_HAZIR = Platform.OS !== 'android' || Constants.expoConfig?.extra?.haritaAnahtari === true;

// Android (Google Maps) için koyu harita stili; iOS'ta userInterfaceStyle="dark" kullanılır.
const KOYU_STIL = [
  { elementType: 'geometry', stylers: [{ color: '#232830' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#b3b3b3' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#14161a' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#262b33' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#22302a' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#3e4550' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#4a525e' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#7a6428' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#16293a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

function konumaGit(b: Bulusma) {
  const url = Platform.select({
    ios: `http://maps.apple.com/?daddr=${b.enlem},${b.boylam}&q=${encodeURIComponent(b.ad)}`,
    default: `geo:${b.enlem},${b.boylam}?q=${b.enlem},${b.boylam}(${encodeURIComponent(b.ad)})`,
  });
  Linking.openURL(url).catch(() => {});
}

/** Harita: aktif buluşma pinleri, pine dokununca detay kartı. */
export default function Harita() {
  const c = useTheme();
  const { koyu } = useTema();
  const router = useRouter();
  const bosluk = useAltMenuBosluk();
  // "Konumuma git": "+" düğmesinin üstünde, alttaki ipucu hapının da üstünde (kart açıkken gizlenir).
  const konumumBottom = bosluk + 56;
  const [seciliId, setSeciliId] = useState<string | null>(null);
  const haritaRef = useRef<MapView>(null);
  // Akıştaki konum şeridinden gelinirse ilgili pine odaklan ve kartını aç.
  const { pin, lat, lng, t } = useLocalSearchParams<{ pin?: string; lat?: string; lng?: string; t?: string }>();
  // Android'de pin dokunuşu haritanın onPress'ini de tetikleyebilir; pin dokunuşundan hemen sonraki harita dokunuşunu yok say.
  const pinZamani = useRef(0);
  // Dakikada bir yenile: 12 saati dolan buluşmalar haritadan kalksın.
  const [dakika, setDakika] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDakika((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const { gonderiler, istekler, istekGonder, istekGeriAl, yukleniyor } = useAkis();
  // Harita filtresi: boşken her tür görünür; seçilince yalnız seçilen türler.
  const [filtre, setFiltre] = useState<HaritaTuru[]>([]);
  const [filtreAcik, setFiltreAcik] = useState(false);
  const gorunsun = (t: HaritaTuru) => filtre.length === 0 || filtre.includes(t);
  useEffect(() => {
    if (!pin) return;
    setFiltre([]); // akıştan gelinen pin, filtre yüzünden gizli kalmasın
    setSeciliId(pin);
    const enlem = Number(lat);
    const boylam = Number(lng);
    if (!Number.isFinite(enlem) || !Number.isFinite(boylam)) return;
    // Harita henüz hazır değilse (sekme ilk kez açılıyor) kısa bir gecikmeyle dene.
    const git = () => haritaRef.current?.animateToRegion({ latitude: enlem - 0.004, longitude: boylam, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 600);
    const z = setTimeout(git, 250);
    return () => clearTimeout(z);
  }, [pin, lat, lng, t]);
  // Gerçek modda pinler, koordinatlı "Sürüş Arkadaşı" gönderilerinden üretilir.
  const tumBulusmalar = useMemo<Bulusma[]>(
    () =>
      supabase
        ? gonderiler
            .filter((g) => g.kategori === 'surus' && g.enlem != null && g.boylam != null && !pasifMi(g))
            .map((g) => ({
              id: g.id,
              ad: g.metin.length > 60 ? `${g.metin.slice(0, 57)}...` : g.metin,
              yer: g.konum,
              zaman: g.surusTuru === 'planli' && g.baslangic ? `Planlı • ${planliZamanYazi(g.baslangic)}` : `Anlık • ${g.zaman}`,
              motorcu: g.geliyorum ?? 0,
              enlem: g.enlem!,
              boylam: g.boylam!,
              sohbet: g.konum,
            }))
        : demoBulusmalar,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gonderiler, dakika],
  );
  const bulusmalar = useMemo(() => (gorunsun('surus') ? tumBulusmalar : []), [tumBulusmalar, filtre]); // eslint-disable-line react-hooks/exhaustive-deps
  // Yol uyarıları: türüne göre simgeli pinler; her türün haritadaki ömrü dolunca ya da yeterince "geçti" oyu alınca kalkar.
  const uyariAdaylari = useMemo(
    () =>
      supabase
        ? gonderiler.filter((g) => g.kategori === 'uyari' && !!uyariBilgisi(g.uyariTuru) && g.enlem != null && g.boylam != null && !uyariPasifMi(g))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gonderiler, dakika],
  );
  // Yolcu ilanları: türüne göre kendi simgesiyle yeşil pin; bir kişi kabul edilince (eşleşince) ya da 12 saat dolunca kalkar.
  const tumYolcular = useMemo(
    () =>
      supabase
        ? gonderiler.filter((g) => g.kategori === 'yolcu' && !!g.yolcuTuru && g.enlem != null && g.boylam != null && !pasifMi(g) && !g.yolcuEslesti)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gonderiler, dakika],
  );
  const yolcular = useMemo(() => (gorunsun('yolcu') ? tumYolcular : []), [tumYolcular, filtre]); // eslint-disable-line react-hooks/exhaustive-deps
  const seciliYolcu = yolcular.find((g) => g.id === seciliId);
  const yolcuYer = (g: (typeof yolcular)[number]): Bulusma => ({ id: g.id, ad: g.yolcuTuru === 'ol' ? 'Yolculuk arıyor' : 'Yolcu arıyor', yer: g.konum, zaman: g.zaman, motorcu: 0, enlem: g.enlem!, boylam: g.boylam!, sohbet: g.konum });
  const [oylar, setOylar] = useState<Record<string, UyariOyu>>({});
  const adayImza = uyariAdaylari.map((g) => g.id).join(',');
  useEffect(() => {
    if (!adayImza) return;
    let iptal = false;
    uyariOyOzeti(adayImza.split(',')).then((h) => {
      if (!iptal) setOylar(h);
    });
    return () => {
      iptal = true;
    };
  }, [adayImza]);
  const tumUyarilar = useMemo(() => uyariAdaylari.filter((g) => !oylaPasifMi(oylar[g.id])), [uyariAdaylari, oylar]);
  const uyarilar = useMemo(() => (gorunsun('uyari') ? tumUyarilar : []), [tumUyarilar, filtre]); // eslint-disable-line react-hooks/exhaustive-deps
  const seciliUyari = uyarilar.find((g) => g.id === seciliId);
  const oyVer = async (postId: string, orada: boolean) => {
    const onceki = oylar[postId] ?? { orada: 0, gecti: 0, benim: null };
    if (onceki.benim === orada) return;
    // Anında yansıt, başarısız olursa geri al.
    setOylar((o) => ({
      ...o,
      [postId]: {
        orada: onceki.orada + (orada ? 1 : 0) - (onceki.benim === true ? 1 : 0),
        gecti: onceki.gecti + (orada ? 0 : 1) - (onceki.benim === false ? 1 : 0),
        benim: orada,
      },
    }));
    if (!(await uyariOyla(postId, orada))) {
      setOylar((o) => ({ ...o, [postId]: onceki }));
      Alert.alert('Oy verilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
      return;
    }
    olay('uyari_oyu', false);
  };
  const secili = bulusmalar.find((b) => b.id === seciliId);
  const konumumaGit = async () => {
    const k = await anlikKoordinat();
    if (!k) return Alert.alert('Konum alınamadı', 'Konum iznini açıp tekrar dene.');
    haritaRef.current?.animateToRegion({ latitude: k.lat, longitude: k.lng, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 600);
  };

  const grubaGit = async (b: Bulusma) => {
    if (!supabase) return router.navigate('/mesajlar' as Href);
    const oda = await odaIdBul(b.id);
    if (oda) router.push({ pathname: '/sohbet/[id]', params: { id: oda, ad: b.yer } } as unknown as Href);
  };

  // Gerçek modda eylemler benim isteğimin durumuna göre değişir.
  const benimGonderim = secili ? gonderiler.find((g) => g.id === secili.id)?.benim : false;
  const [ustYukseklik, setUstYukseklik] = useState(110);
  const durum = secili ? istekler[secili.id] : undefined;

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranUstu
        baslik="Harita"
        onYukseklik={setUstYukseklik}
        sol={<HaritaFiltreDugmesi secili={filtre.length} onPress={() => setFiltreAcik(true)} />}
      />
      <HaritaFiltrePopup
        gorunur={filtreAcik}
        secili={filtre}
        adetler={{ uyari: tumUyarilar.length, yolcu: tumYolcular.length, surus: tumBulusmalar.length }}
        onDegistir={(t) => {
          setSeciliId(null);
          setFiltre((o) => (o.includes(t) ? o.filter((x) => x !== t) : [...o, t]));
        }}
        onTemizle={() => setFiltre([])}
        onKapat={() => setFiltreAcik(false)}
      />
      <View pointerEvents="none" style={[styles.yuzenSayac, { top: ustYukseklik + spacing.sm }]}>
        <View style={[styles.canli, { borderColor: c.border, backgroundColor: c.surface }]}>
          {yukleniyor && gonderiler.length === 0 ? <ActivityIndicator size="small" color={c.primary} /> : <View style={[styles.nokta, { backgroundColor: c.success }]} />}
          <Text style={[styles.canliYazi, { color: c.text }]}>
            {yukleniyor && gonderiler.length === 0 ? 'Sürüşler yükleniyor...' : `${bulusmalar.length} aktif sürüş${yolcular.length ? ` • ${yolcular.length} yolcu` : ''}${uyarilar.length ? ` • ${uyarilar.length} uyarı` : ''}`}
          </Text>
        </View>
      </View>

      <View style={styles.harita}>
        {HARITA_HAZIR ? (
        <MapView
          ref={haritaRef}
          style={StyleSheet.absoluteFill}
          initialRegion={ISTANBUL}
          userInterfaceStyle={koyu ? 'dark' : 'light'}
          customMapStyle={koyu ? KOYU_STIL : undefined}
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          onPress={() => {
            if (Date.now() - pinZamani.current > 600) setSeciliId(null);
          }}>
          {bulusmalar.map((b) => {
            const aktif = b.id === seciliId;
            return (
              <Marker
                key={b.id}
                coordinate={{ latitude: b.enlem, longitude: b.boylam }}
                onPress={(e) => {
                  // Android'de pin dokunuşu haritaya da geçip kartı kapatıyordu.
                  e?.stopPropagation?.();
                  pinZamani.current = Date.now();
                  setSeciliId(b.id);
                }}
                anchor={{ x: 0.5, y: 0.5 }}
                accessibilityLabel={`${b.ad}, ${b.motorcu} motorcu`}>
                <View style={[styles.pin, aktif ? { backgroundColor: c.bg, borderColor: c.primary } : { backgroundColor: c.primary, borderColor: c.bg }]}>
                  <Text style={[styles.pinSayi, { color: aktif ? c.primary : c.onPrimary }]}>{b.motorcu}</Text>
                </View>
              </Marker>
            );
          })}
          {yolcular.map((g) => {
            const aktif = g.id === seciliId;
            const yesil = kategoriRenkleri.yolcu;
            return (
              <Marker
                key={g.id}
                coordinate={{ latitude: g.enlem!, longitude: g.boylam! }}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  pinZamani.current = Date.now();
                  setSeciliId(g.id);
                }}
                anchor={{ x: 0.5, y: 0.5 }}
                accessibilityLabel={g.yolcuTuru === 'ol' ? 'Yolculuk arayan' : 'Yolcu arayan motorcu'}>
                <View style={[styles.uyariPin, { backgroundColor: aktif ? c.bg : yesil, borderColor: aktif ? yesil : c.bg }]}>
                  <YolcuIsareti tur={g.yolcuTuru!} boyut={22} renk={aktif ? yesil : '#FFFFFF'} />
                </View>
              </Marker>
            );
          })}
          {uyarilar.map((g) => {
            const b = uyariBilgisi(g.uyariTuru)!;
            const aktif = g.id === seciliId;
            return (
              <Marker
                key={g.id}
                coordinate={{ latitude: g.enlem!, longitude: g.boylam! }}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  pinZamani.current = Date.now();
                  setSeciliId(g.id);
                }}
                anchor={{ x: 0.5, y: 0.5 }}
                accessibilityLabel={`Yol uyarısı: ${b.ad}`}>
                <View style={[styles.uyariPin, { backgroundColor: aktif ? c.bg : kategoriRenkleri.uyari, borderColor: aktif ? kategoriRenkleri.uyari : c.bg }]}>
                  <Ikon ad={b.ikon} boyut={20} renk={aktif ? kategoriRenkleri.uyari : '#FFFFFF'} />
                </View>
              </Marker>
            );
          })}
        </MapView>
        ) : (
          <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={{ paddingTop: ustYukseklik + 56, paddingHorizontal: spacing.lg, paddingBottom: bosluk + 160, gap: spacing.sm }}>
            <Text style={[styles.ipucuYazi, { color: c.textMuted, textAlign: 'center' }]}>Harita bu sürümde henüz etkin değil; aktif sürüşler liste olarak gösteriliyor.</Text>
            {uyarilar.map((g) => (
              <Pressable key={g.id} onPress={() => setSeciliId(g.id)} accessibilityRole="button" accessibilityLabel={uyariBilgisi(g.uyariTuru)?.ad}
                style={[styles.listeSatir, { backgroundColor: c.surface, borderColor: g.id === seciliId ? c.primary : c.border }]}>
                <Text style={[styles.kartBaslik, { color: c.text }]}>{uyariBilgisi(g.uyariTuru)?.ad}</Text>
                <Text style={[styles.alt, { color: c.textMuted }]}>{g.konum} • {g.zaman}</Text>
              </Pressable>
            ))}
            {yolcular.map((g) => (
              <Pressable key={g.id} onPress={() => setSeciliId(g.id)} accessibilityRole="button" accessibilityLabel={g.yolcuTuru === 'ol' ? 'Yolculuk arıyor' : 'Yolcu arıyor'}
                style={[styles.listeSatir, { backgroundColor: c.surface, borderColor: g.id === seciliId ? kategoriRenkleri.yolcu : c.border }]}>
                <Text style={[styles.kartBaslik, { color: c.text }]}>{g.yolcuTuru === 'ol' ? 'Yolculuk arıyor' : 'Yolcu arıyor'}</Text>
                <Text style={[styles.alt, { color: c.textMuted }]}>{g.konum} • {g.zaman}</Text>
              </Pressable>
            ))}
            {bulusmalar.map((b) => (
              <Pressable key={b.id} onPress={() => setSeciliId(b.id)} accessibilityRole="button" accessibilityLabel={b.ad}
                style={[styles.listeSatir, { backgroundColor: c.surface, borderColor: b.id === seciliId ? c.primary : c.border }]}>
                <Text style={[styles.kartBaslik, { color: c.text }]}>{b.ad}</Text>
                <Text style={[styles.alt, { color: c.textMuted }]}>{b.yer} • {b.zaman}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {seciliUyari ? (
          <View style={[styles.kart, { backgroundColor: c.surface, borderColor: kategoriRenkleri.uyari, bottom: bosluk }]}>
            <View style={styles.kartUst}>
              <View style={styles.kartYazi}>
                <View style={styles.satir}>
                  <Ikon ad={uyariBilgisi(seciliUyari.uyariTuru)?.ikon ?? 'kaza'} boyut={18} renk={kategoriRenkleri.uyari} />
                  <Text style={[styles.kartBaslik, { color: c.text }]}>{uyariBilgisi(seciliUyari.uyariTuru)?.ad}</Text>
                </View>
                <Text style={[styles.alt, { color: c.text }]} numberOfLines={3}>{seciliUyari.metin}</Text>
                <View style={styles.satir}>
                  <Ikon ad="konum" boyut={13} renk={kategoriRenkleri.uyari} />
                  <Text style={[styles.alt, { color: c.textMuted }]}>{seciliUyari.konum} • {seciliUyari.zaman}</Text>
                </View>
              </View>
              <Pressable onPress={() => setSeciliId(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kartı kapat">
                <Ikon ad="kapat" boyut={18} renk={c.textMuted} />
              </Pressable>
            </View>
            {!seciliUyari.benim ? (
              <View style={styles.oyBolum}>
                <Text style={[styles.alt, { color: c.textMuted }]}>
                  {(oylar[seciliUyari.id]?.orada ?? 0)} kişi hâlâ orada, {(oylar[seciliUyari.id]?.gecti ?? 0)} kişi geçti diyor
                </Text>
                <View style={styles.oySatir}>
                  <Dugme
                    etiket="Hâlâ orada"
                    tur={oylar[seciliUyari.id]?.benim === true ? undefined : 'kontur'}
                    onPress={() => oyVer(seciliUyari.id, true)}
                    style={styles.oyDugme}
                  />
                  <Dugme
                    etiket="Geçti"
                    tur={oylar[seciliUyari.id]?.benim === false ? undefined : 'kontur'}
                    onPress={() => oyVer(seciliUyari.id, false)}
                    style={styles.oyDugme}
                  />
                </View>
              </View>
            ) : null}
            <View style={[styles.eylemler, styles.eylemlerDikey]}>
              <Dugme etiket="Gönderiyi Aç" ikon="yorumDolu" onPress={() => router.push({ pathname: '/gonderi/[id]', params: { id: seciliUyari.id } } as unknown as Href)} />
              <Dugme
                etiket="Konuma Git"
                ikon="gps"
                tur="kontur"
                onPress={() =>
                  konumaGit({ id: seciliUyari.id, ad: uyariBilgisi(seciliUyari.uyariTuru)?.ad ?? 'Uyarı', yer: seciliUyari.konum, zaman: seciliUyari.zaman, motorcu: 0, enlem: seciliUyari.enlem!, boylam: seciliUyari.boylam!, sohbet: '' })
                }
              />
            </View>
          </View>
        ) : null}

        {HARITA_HAZIR && !secili && !seciliUyari && !seciliYolcu ? (
          <Pressable
            onPress={konumumaGit}
            accessibilityRole="button"
            accessibilityLabel="Konumuma git"
            style={({ pressed }) => [styles.konumum, { backgroundColor: c.surface, borderColor: c.border, bottom: konumumBottom }, pressed && { opacity: 0.7 }]}>
            <Ikon ad="gps" boyut={20} renk={c.primary} />
          </Pressable>
        ) : null}

        {seciliYolcu ? (
          <View style={[styles.kart, { backgroundColor: c.surface, borderColor: kategoriRenkleri.yolcu, bottom: bosluk }]}>
            <View style={styles.kartUst}>
              <View style={styles.kartYazi}>
                <View style={styles.satir}>
                  <YolcuIsareti tur={seciliYolcu.yolcuTuru!} boyut={20} renk={kategoriRenkleri.yolcu} />
                  <Text style={[styles.kartBaslik, { color: c.text }]}>{seciliYolcu.yolcuTuru === 'ol' ? 'Yolculuk arıyor' : 'Yolcu arıyor'}</Text>
                </View>
                <Text style={[styles.alt, { color: c.text }]} numberOfLines={3}>{seciliYolcu.metin}</Text>
                <View style={styles.satir}>
                  <Ikon ad="konum" boyut={13} renk={kategoriRenkleri.yolcu} />
                  <Text style={[styles.alt, { color: c.textMuted }]}>{seciliYolcu.konum}</Text>
                </View>
                <View style={styles.satir}>
                  <Ikon ad="saat" boyut={13} renk={kategoriRenkleri.yolcu} />
                  <Text style={[styles.alt, { color: c.textMuted }]}>
                    {seciliYolcu.surusTuru === 'planli' && seciliYolcu.baslangic ? planliZamanYazi(seciliYolcu.baslangic) : seciliYolcu.zaman}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setSeciliId(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kartı kapat">
                <Ikon ad="kapat" boyut={18} renk={c.textMuted} />
              </Pressable>
            </View>
            <View style={[styles.eylemler, styles.eylemlerDikey]}>
              {seciliYolcu.benim ? (
                <Dugme etiket="İlanı Aç" ikon="yorumDolu" onPress={() => router.push({ pathname: '/gonderi/[id]', params: { id: seciliYolcu.id } } as unknown as Href)} />
              ) : istekler[seciliYolcu.id] === 'accepted' ? (
                <Dugme etiket="Sohbete Git" ikon="mesaj" onPress={() => grubaGit(yolcuYer(seciliYolcu))} />
              ) : istekler[seciliYolcu.id] === 'pending' ? (
                <Dugme etiket="İstek gönderildi • Geri al" tur="kontur" onPress={() => istekGeriAl(seciliYolcu.id)} />
              ) : istekler[seciliYolcu.id] === 'declined' ? (
                <Dugme etiket="İstek reddedildi" tur="kontur" pasif onPress={() => {}} />
              ) : (
                <Dugme etiket={seciliYolcu.yolcuTuru === 'al' ? 'Yolcu ol' : 'Yolcu al'} ikon="el" onPress={() => istekGonder(seciliYolcu.id)} />
              )}
              <Dugme etiket="Konuma Git" ikon="gps" tur="kontur" onPress={() => konumaGit(yolcuYer(seciliYolcu))} />
            </View>
          </View>
        ) : null}

        {secili ? (
          <View style={[styles.kart, { backgroundColor: c.surface, borderColor: c.primary, bottom: bosluk }]}>
            <View style={styles.kartUst}>
              <View style={styles.kartYazi}>
                <Text style={[styles.kartBaslik, { color: c.text }]}>{secili.ad}</Text>
                <View style={styles.satir}>
                  <Ikon ad="konum" boyut={13} renk={c.primary} />
                  <Text style={[styles.alt, { color: c.textMuted }]}>{secili.yer}</Text>
                </View>
                <View style={styles.satir}>
                  <Ikon ad="saat" boyut={13} renk={c.primary} />
                  <Text style={[styles.alt, { color: c.textMuted }]}>
                    {secili.zaman} • {secili.motorcu} motorcu
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setSeciliId(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kartı kapat">
                <Ikon ad="kapat" boyut={18} renk={c.textMuted} />
              </Pressable>
            </View>
            <View style={[styles.eylemler, supabase ? styles.eylemlerDikey : null]}>
              {!supabase ? (
                <Dugme etiket="Sohbete Katıl" ikon="mesaj" onPress={() => grubaGit(secili)} style={supabase ? undefined : styles.eylem} />
              ) : benimGonderim ? (
                <Dugme etiket="Sürüş Grubunu Aç" ikon="mesaj" onPress={() => grubaGit(secili)} style={supabase ? undefined : styles.eylem} />
              ) : durum === 'accepted' ? (
                <Dugme etiket="Gruba Git" ikon="mesaj" onPress={() => grubaGit(secili)} style={supabase ? undefined : styles.eylem} />
              ) : durum === 'pending' ? (
                <Dugme etiket="İstek gönderildi • Geri al" tur="kontur" onPress={() => istekGeriAl(secili.id)} style={supabase ? undefined : styles.eylem} />
              ) : durum === 'declined' ? (
                <Dugme etiket="İstek reddedildi" tur="kontur" pasif onPress={() => {}} style={supabase ? undefined : styles.eylem} />
              ) : (
                <Dugme etiket="Sürüşe Katılma İsteği Gönder" ikon="el" onPress={() => istekGonder(secili.id)} style={supabase ? undefined : styles.eylem} />
              )}
              <Dugme etiket="Konuma Git" ikon="gps" tur="kontur" onPress={() => konumaGit(secili)} style={supabase ? undefined : styles.eylem} />
            </View>
          </View>
        ) : seciliUyari || seciliYolcu ? null : (
          <View style={[styles.ipucu, { backgroundColor: c.surface, borderColor: c.border, bottom: bosluk }]}>
            <Text style={[styles.ipucuYazi, { color: c.textMuted }]}>{bulusmalar.length + uyarilar.length + yolcular.length > 0 ? 'Bir pine dokun, detayını gör.' : 'Şu an haritada sürüş, yolcu ilanı ya da uyarı yok.'}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  harita: { ...StyleSheet.absoluteFill },
  yuzenSayac: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 20, elevation: 20 },
  canli: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radius.full, borderWidth: 1 },
  nokta: { width: 8, height: 8, borderRadius: 4 },
  canliYazi: { fontSize: 13, fontWeight: '700' },
  pin: { minWidth: 42, height: 42, borderRadius: radius.full, borderWidth: 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  oyBolum: { gap: spacing.sm },
  oySatir: { flexDirection: 'row', gap: spacing.sm },
  oyDugme: { flex: 1 },
  uyariPin: { width: 42, height: 42, borderRadius: radius.full, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  pinSayi: { fontSize: 16, fontWeight: '900' },
  kart: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.xxl + 4, borderRadius: radius.lg, borderWidth: 1.5, padding: spacing.lg, gap: spacing.md },
  kartUst: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  kartYazi: { flex: 1, gap: 5 },
  kartBaslik: { fontSize: 17, fontWeight: '800', lineHeight: 22 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alt: { fontSize: 13.5 },
  eylemler: { flexDirection: 'row', gap: spacing.sm },
  eylemlerDikey: { flexDirection: 'column' },
  eylem: { flex: 1 },
  listeSatir: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg, gap: 4 },
  // Sağ altta, alt menüdeki "+" düğmesinin hemen üstünde ("+" 60 px, sağ kenardan 16 px).
  konumum: { position: 'absolute', right: 16 + 8, width: 44, height: 44, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  ipucu: { position: 'absolute', alignSelf: 'center', bottom: spacing.xxl + 4, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.full, borderWidth: 1 },
  ipucuYazi: { fontSize: 13.5, fontWeight: '600' },
});
