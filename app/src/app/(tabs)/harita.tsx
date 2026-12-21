import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { Dugme } from '@/components/yol-ui';
import { yolTarifi } from '@/components/surus-bileti';
import { kategoriRenkleri } from '@/demo/akis';
import { demoBulusmalar } from '@/demo/harita';
import { pasifMi, useAkis, type AkisGonderisi } from '@/lib/akis';
import { olay } from '@/lib/analitik';
import { useBildirim } from '@/lib/bildirim';
import { anlikKoordinat } from '@/lib/konum';
import { odaIdBul } from '@/lib/sohbet';
import { supabase } from '@/lib/supabase';
import { hafifTitresim } from '@/lib/titresim';
import { oylaPasifMi, uyariBilgisi, uyariOyla, uyariOyOzeti, uyariPasifMi, type UyariOyu } from '@/lib/uyari';
import { pinZamani, planliZamanYazi } from '@/lib/zaman';
import { useTema, useTheme } from '@/theme';

// İstanbul ve çevresi başlangıç görünümü.
const ISTANBUL: Region = { latitude: 41.08, longitude: 29.2, latitudeDelta: 0.75, longitudeDelta: 0.95 };

// Android'de Google Maps anahtarı yoksa harita yerel olarak çöker; bu durumda pinler liste olarak gösterilir.
const HARITA_HAZIR = Platform.OS !== 'android' || Constants.expoConfig?.extra?.haritaAnahtari === true;

// Android (Google Maps) için koyu harita stili; iOS'ta userInterfaceStyle="dark" kullanılır.
const KOYU_STIL = [
  { elementType: 'geometry', stylers: [{ color: '#1c1c1e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#a8a8a8' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#141414' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#202022' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#212622' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#36373a' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#44464a' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#8a6a2a' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2a2a2c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#111214' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5a5a5e' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

type Tur = 'surus' | 'yolcu' | 'uyari';
type Pin = { id: string; tur: Tur; enlem: number; boylam: number; g?: AkisGonderisi; demoAd?: string; demoYer?: string; demoZaman?: string };
type Kume = { id: string; enlem: number; boylam: number; pinler: Pin[] };

const RENK: Record<Tur, string> = { surus: kategoriRenkleri.surus, yolcu: kategoriRenkleri.yolcu, uyari: kategoriRenkleri.uyari };
const FILTRELER: { id: Tur | 'hepsi'; ad: string }[] = [
  { id: 'hepsi', ad: 'Tümü' },
  { id: 'surus', ad: 'Sürüş' },
  { id: 'yolcu', ad: 'Artçı' },
  { id: 'uyari', ad: 'Uyarı' },
];
const BALON_EN = 236;

/** Pin içi: tür rengi, içinde simgesi; seçiliyken büyür ve beyaz halka alır. */
function PinGorunumu({ p, secili }: { p: Pin; secili: boolean }) {
  const renk = RENK[p.tur];
  const boy = secili ? 52 : 44;
  const uyari = p.tur === 'uyari' ? uyariBilgisi(p.g?.uyariTuru) : undefined;
  return (
    <View style={[styles.hale, { width: boy + 22, height: boy + 22, borderRadius: (boy + 22) / 2, backgroundColor: `${renk}2E` }]}>
      <View style={[styles.pin, { width: boy, height: boy, borderRadius: boy / 2, backgroundColor: renk, borderColor: secili ? '#FFFFFF' : 'rgba(0,0,0,0.35)', borderWidth: secili ? 3 : 2 }]}>
        {p.tur === 'yolcu' ? (
          <YolcuIsareti tur={p.g?.yolcuTuru === 'ol' ? 'ol' : 'al'} boyut={secili ? 24 : 21} renk="#0E1A14" />
        ) : p.tur === 'uyari' ? (
          <Ikon ad={uyari?.ikon ?? 'uyari'} boyut={secili ? 22 : 19} renk="#FFFFFF" />
        ) : (
          <Ikon ad="motor" boyut={secili ? 25 : 22} renk="#111111" />
        )}
      </View>
    </View>
  );
}

/** Yakın pinleri ekran mesafesine göre kümeler (uzaklaştırınca üst üste binmesin). Seçili pin hep tek kalır. */
function kumele(pinler: Pin[], bolge: Region, en: number, boy: number, seciliId: string | null): Kume[] {
  const pxLng = en / bolge.longitudeDelta;
  const pxLat = boy / bolge.latitudeDelta;
  const kumeler: Kume[] = [];
  for (const p of pinler) {
    if (p.id === seciliId || bolge.longitudeDelta < 0.05) {
      kumeler.push({ id: p.id, enlem: p.enlem, boylam: p.boylam, pinler: [p] });
      continue;
    }
    const k = kumeler.find((x) => x.pinler[0].id !== seciliId && Math.abs((x.boylam - p.boylam) * pxLng) < 46 && Math.abs((x.enlem - p.enlem) * pxLat) < 46);
    if (k) {
      k.pinler.push(p);
      k.enlem = k.pinler.reduce((t, x) => t + x.enlem, 0) / k.pinler.length;
      k.boylam = k.pinler.reduce((t, x) => t + x.boylam, 0) / k.pinler.length;
      k.id = `k:${k.pinler.map((x) => x.id).join(',')}`;
    } else kumeler.push({ id: p.id, enlem: p.enlem, boylam: p.boylam, pinler: [p] });
  }
  return kumeler;
}

/** Harita: ekranın tamamı harita; üstte tür çipleri, sağda zil; pine dokununca yanında küçük balon. */
export default function Harita() {
  const c = useTheme();
  const { koyu } = useTema();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: en, height: boy } = useWindowDimensions();
  const bosluk = useAltMenuBosluk();
  const { okunmamis } = useBildirim();
  const haritaRef = useRef<ComponentRef<typeof MapView>>(null);
  const [seciliId, setSeciliId] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Tur | 'hepsi'>('hepsi');
  const [bolge, setBolge] = useState<Region>(ISTANBUL);
  const [balonNokta, setBalonNokta] = useState<{ x: number; y: number } | null>(null);
  // Android'de pin dokunuşu haritanın onPress'ini de tetikleyebilir; pin dokunuşundan hemen sonraki harita dokunuşunu yok say.
  const sonPinDokunus = useRef(0);
  const { pin, lat, lng, t } = useLocalSearchParams<{ pin?: string; lat?: string; lng?: string; t?: string }>();
  const { gonderiler, istekler, istekGonder, istekGeriAl, yukleniyor } = useAkis();

  // Dakikada bir yenile: süresi dolan buluşmalar haritadan kalksın.
  const [dakika, setDakika] = useState(0);
  useEffect(() => {
    const z = setInterval(() => setDakika((n) => n + 1), 60_000);
    return () => clearInterval(z);
  }, []);

  const uyariAdaylari = useMemo(
    () => gonderiler.filter((g) => g.kategori === 'uyari' && !!uyariBilgisi(g.uyariTuru) && g.enlem != null && g.boylam != null && !uyariPasifMi(g)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gonderiler, dakika],
  );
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

  // Tüm pinler: sürüşler, artçı ilanları (eşleşmemiş), yol uyarıları (ömrü ve oyları geçerli).
  const tumPinler = useMemo<Pin[]>(() => {
    if (!supabase) return demoBulusmalar.map((b) => ({ id: b.id, tur: 'surus' as Tur, enlem: b.enlem, boylam: b.boylam, demoAd: b.ad, demoYer: b.yer, demoZaman: b.zaman }));
    const l: Pin[] = [];
    for (const g of gonderiler) {
      if (g.enlem == null || g.boylam == null) continue;
      if (g.kategori === 'surus' && !pasifMi(g)) l.push({ id: g.id, tur: 'surus', enlem: g.enlem, boylam: g.boylam, g });
      else if (g.kategori === 'yolcu' && !!g.yolcuTuru && !pasifMi(g) && !g.yolcuEslesti) l.push({ id: g.id, tur: 'yolcu', enlem: g.enlem, boylam: g.boylam, g });
    }
    for (const g of uyariAdaylari) if (!oylaPasifMi(oylar[g.id])) l.push({ id: g.id, tur: 'uyari', enlem: g.enlem!, boylam: g.boylam!, g });
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gonderiler, uyariAdaylari, oylar, dakika]);
  const adet = (tr: Tur) => tumPinler.filter((p) => p.tur === tr).length;
  const pinler = useMemo(() => (filtre === 'hepsi' ? tumPinler : tumPinler.filter((p) => p.tur === filtre)), [tumPinler, filtre]);
  const kumeler = useMemo(() => kumele(pinler, bolge, en, boy, seciliId), [pinler, bolge, en, boy, seciliId]);
  const secili = pinler.find((p) => p.id === seciliId);

  // Balonun yeri: seçili pinin ekrandaki noktası (harita kaydıkça yeniden hesaplanır).
  const balonuKonumla = useCallback(async () => {
    if (!secili || !haritaRef.current) return setBalonNokta(null);
    try {
      const n = await haritaRef.current.pointForCoordinate({ latitude: secili.enlem, longitude: secili.boylam });
      setBalonNokta(n);
    } catch {
      setBalonNokta(null);
    }
  }, [secili]);
  useEffect(() => {
    balonuKonumla();
  }, [balonuKonumla]);

  const pineOdaklan = useCallback(
    (p: { enlem: number; boylam: number }) => {
      // Pin ekranın sol-ortasına gelsin, balon sağında rahatça açılsın.
      const delta = Math.min(bolge.latitudeDelta, 0.08);
      const ldelta = Math.min(bolge.longitudeDelta, 0.08 * (en / boy) * 1.6);
      haritaRef.current?.animateToRegion({ latitude: p.enlem, longitude: p.boylam + ldelta * 0.27, latitudeDelta: delta, longitudeDelta: ldelta }, 450);
    },
    [bolge.latitudeDelta, bolge.longitudeDelta, en, boy],
  );

  // Akıştaki konum satırından gelinirse ilgili pine odaklan ve balonunu aç.
  useEffect(() => {
    if (!pin) return;
    setFiltre('hepsi');
    setSeciliId(pin);
    const enlem = Number(lat);
    const boylam = Number(lng);
    if (!Number.isFinite(enlem) || !Number.isFinite(boylam)) return;
    const z = setTimeout(() => haritaRef.current?.animateToRegion({ latitude: enlem, longitude: boylam + 0.011, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 600), 250);
    return () => clearTimeout(z);
  }, [pin, lat, lng, t]);

  const pinSec = (p: Pin) => {
    hafifTitresim();
    sonPinDokunus.current = Date.now();
    setSeciliId(p.id);
    pineOdaklan(p);
  };
  const kumeyeGir = (k: Kume) => {
    hafifTitresim();
    sonPinDokunus.current = Date.now();
    haritaRef.current?.animateToRegion({ latitude: k.enlem, longitude: k.boylam, latitudeDelta: bolge.latitudeDelta / 3, longitudeDelta: bolge.longitudeDelta / 3 }, 450);
  };
  const konumumaGit = async () => {
    const k = await anlikKoordinat();
    if (!k) return Alert.alert('Konum alınamadı', 'Konum iznini açıp tekrar dene.');
    haritaRef.current?.animateToRegion({ latitude: k.lat, longitude: k.lng, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 600);
  };
  const oyVer = async (postId: string, orada: boolean) => {
    const onceki = oylar[postId] ?? { orada: 0, gecti: 0, benim: null };
    if (onceki.benim === orada) return;
    hafifTitresim();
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
  const grubaGit = async (id: string, ad: string) => {
    if (!supabase) return router.navigate('/mesajlar' as Href);
    const oda = await odaIdBul(id);
    if (oda) router.push({ pathname: '/sohbet/[id]', params: { id: oda, ad } } as unknown as Href);
  };
  const detay = (id: string) => router.push({ pathname: '/gonderi/[id]', params: { id } } as unknown as Href);

  // Balon: pinin sağında (sığmazsa solunda), ekrandan taşmaz.
  const ustSinir = insets.top + 110;
  const altSinir = boy - bosluk - 20;
  const BALON_BOY = 260;
  const balonStil = (() => {
    if (!balonNokta) return null;
    const px = balonNokta.x;
    const py = balonNokta.y;
    const aralik = 30;
    const yan = Math.max(ustSinir, Math.min(py - 70, altSinir - BALON_BOY));
    if (px + aralik + BALON_EN <= en - 12) return { left: px + aralik, top: yan };
    if (px - aralik - BALON_EN >= 12) return { left: px - aralik - BALON_EN, top: yan };
    // İki yana da sığmıyorsa pini örtmeyecek şekilde üstüne ya da altına açılır.
    const x = Math.max(12, Math.min(px - BALON_EN / 2, en - BALON_EN - 12));
    const ust = py - BALON_BOY - 34;
    return { left: x, top: ust >= ustSinir ? ust : Math.min(py + 34, altSinir - BALON_BOY) };
  })();

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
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
          mapPadding={{ top: insets.top + 50, right: 0, bottom: bosluk, left: 0 }}
          onRegionChange={() => {
            if (secili) balonuKonumla();
          }}
          onRegionChangeComplete={(r) => {
            setBolge(r);
            if (secili) balonuKonumla();
          }}
          onPress={() => {
            if (Date.now() - sonPinDokunus.current > 600) setSeciliId(null);
          }}>
          {kumeler.map((k) => {
            if (k.pinler.length > 1) {
              return (
                <Marker key={k.id} coordinate={{ latitude: k.enlem, longitude: k.boylam }} anchor={{ x: 0.5, y: 0.5 }} onPress={(e) => { e?.stopPropagation?.(); kumeyeGir(k); }} accessibilityLabel={`${k.pinler.length} pin, yakınlaştır`}>
                  <View style={[styles.hale, { width: 70, height: 70, borderRadius: 35, backgroundColor: 'rgba(0,0,0,0.35)' }]}>
                    <View style={[styles.kume, { borderColor: c.primary }]}>
                      <Text style={[styles.kumeYazi, { color: c.primary }]}>{k.pinler.length}</Text>
                    </View>
                  </View>
                </Marker>
              );
            }
            const p = k.pinler[0];
            const aktif = p.id === seciliId;
            return (
              <Marker
                key={`${p.id}:${aktif ? 1 : 0}`}
                coordinate={{ latitude: p.enlem, longitude: p.boylam }}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  pinSec(p);
                }}
                anchor={{ x: 0.5, y: 0.5 }}
                zIndex={aktif ? 10 : 1}
                accessibilityLabel={p.tur === 'uyari' ? `Yol uyarısı: ${uyariBilgisi(p.g?.uyariTuru)?.ad ?? ''}` : p.tur === 'yolcu' ? 'Artçı ilanı' : `Sürüş: ${p.g?.metin ?? p.demoAd ?? ''}`}>
                <PinGorunumu p={p} secili={aktif} />
              </Marker>
            );
          })}
          {/* Planlı sürüş ve artçı ilanlarının saati pinin sağında küçük bir etikette (dokunulmaz). */}
          {kumeler
            .filter((k) => k.pinler.length === 1 && k.pinler[0].id !== seciliId && k.pinler[0].tur !== 'uyari' && !!k.pinler[0].g?.baslangic)
            .map((k) => (
              <Marker
                key={`z:${k.id}`}
                coordinate={{ latitude: k.enlem, longitude: k.boylam }}
                anchor={{ x: 0, y: 0.5 }}
                zIndex={0}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  pinSec(k.pinler[0]);
                }}>
                <View style={styles.saatKap} pointerEvents="none">
                  <View style={styles.saat}>
                    <Text style={styles.saatYazi}>{`${pinZamani(k.pinler[0].g!.baslangic!)}${(k.pinler[0].g!.geliyorum ?? 0) >= 1 ? ` · ${k.pinler[0].g!.geliyorum} kişi` : ''}`}</Text>
                  </View>
                </View>
              </Marker>
            ))}
        </MapView>
      ) : (
        <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={{ paddingTop: insets.top + 70, paddingHorizontal: 16, paddingBottom: bosluk + 40, gap: 10 }}>
          <Text style={[styles.not, { color: c.textMuted }]}>Harita bu sürümde etkin değil; haritadakiler liste olarak gösteriliyor.</Text>
          {pinler.map((p) => (
            <Pressable key={p.id} onPress={() => p.g && detay(p.g.id)} accessibilityRole="button" style={[styles.listeSatir, { backgroundColor: c.kart }]}>
              <View style={[styles.listeNokta, { backgroundColor: RENK[p.tur] }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.balonBaslik, { color: c.text }]} numberOfLines={1}>{p.g?.metin ?? p.demoAd}</Text>
                <Text style={[styles.balonAlt, { color: c.textMuted }]} numberOfLines={1}>{p.g?.konum ?? p.demoYer}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Üstte tür çipleri */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.cipler, { top: insets.top + 8 }]} contentContainerStyle={styles.ciplerIc}>
        {FILTRELER.map((f) => {
          const on = filtre === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => {
                hafifTitresim();
                setSeciliId(null);
                setFiltre(f.id);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={f.id === 'hepsi' ? 'Tümü' : `${f.ad}, ${adet(f.id)}`}
              style={[styles.cip, on ? { backgroundColor: '#F5F5F5', borderColor: '#F5F5F5' } : { backgroundColor: 'rgba(28,28,28,0.92)', borderColor: '#2E2E2E' }]}>
              {f.id !== 'hepsi' ? <View style={[styles.cipNokta, { backgroundColor: RENK[f.id] }]} /> : null}
              <Text style={[styles.cipYazi, { color: on ? '#121212' : '#F5F5F5' }]}>{f.ad}</Text>
              {f.id !== 'hepsi' ? <Text style={[styles.cipSayi, { color: on ? '#555555' : '#8A8A8A' }]}>{adet(f.id)}</Text> : null}
            </Pressable>
          );
        })}
        {yukleniyor && gonderiler.length === 0 ? (
          <View style={[styles.cip, { backgroundColor: 'rgba(28,28,28,0.92)', borderColor: '#2E2E2E' }]}>
            <ActivityIndicator size="small" color={c.primary} />
          </View>
        ) : null}
      </ScrollView>

      {/* Sağ üstte zil */}
      <Pressable
        onPress={() => router.push('/bildirimler' as Href)}
        accessibilityRole="button"
        accessibilityLabel={okunmamis ? `Bildirimler, ${okunmamis} okunmamış` : 'Bildirimler'}
        style={[styles.yuvarlak, { top: insets.top + 62, right: 16 }]}>
        <Ikon ad="zil" boyut={22} renk="#F5F5F5" />
        {okunmamis ? <View style={[styles.zilNokta, { backgroundColor: c.danger }]} /> : null}
      </Pressable>

      {/* Konumuma git */}
      {HARITA_HAZIR ? (
        <Pressable onPress={konumumaGit} accessibilityRole="button" accessibilityLabel="Konumuma git" style={[styles.yuvarlak, { right: 24, bottom: bosluk + 14 }]}>
          <Ikon ad="hedef" boyut={22} renk={c.primary} />
        </Pressable>
      ) : null}

      {!pinler.length && !yukleniyor ? (
        <View style={[styles.bosHap, { bottom: bosluk + 22 }]} pointerEvents="none">
          <Text style={styles.bosYazi}>{filtre === 'hepsi' ? 'Şu an haritada sürüş, ilan ya da uyarı yok' : `Şu an haritada ${filtre === 'surus' ? 'sürüş' : filtre === 'yolcu' ? 'artçı ilanı' : 'uyarı'} yok`}</Text>
        </View>
      ) : null}

      {secili && balonStil ? (
        <Balon
          p={secili}
          stil={balonStil}
          istek={istekler[secili.id]}
          oy={oylar[secili.id]}
          onKapat={() => setSeciliId(null)}
          onDetay={() => secili.g && detay(secili.g.id)}
          onKatil={() => secili.g && istekGonder(secili.g.id)}
          onGeriAl={() => secili.g && istekGeriAl(secili.g.id)}
          onGrup={() => grubaGit(secili.id, secili.g?.konum ?? secili.demoYer ?? 'Sürüş')}
          onOy={(o) => oyVer(secili.id, o)}
        />
      ) : null}
    </View>
  );
}

/** Pine dokununca açılan küçük balon: başlık, kişi, saat, yer · mesafe ve tek düğme. */
function Balon({
  p,
  stil,
  istek,
  oy,
  onKapat,
  onDetay,
  onKatil,
  onGeriAl,
  onGrup,
  onOy,
}: {
  p: Pin;
  stil: { left: number; top: number };
  istek?: 'pending' | 'accepted' | 'declined';
  oy?: UyariOyu;
  onKapat: () => void;
  onDetay: () => void;
  onKatil: () => void;
  onGeriAl: () => void;
  onGrup: () => void;
  onOy: (orada: boolean) => void;
}) {
  const c = useTheme();
  const g = p.g;
  const renk = RENK[p.tur];
  const ilkSatir = (g?.metin ?? p.demoAd ?? '').split('\n')[0];
  const motorKisa = g?.motor ? g.motor.split(' ').slice(1).join(' ') || g.motor : '';
  const kisi = g ? [g.anonim ? 'Anonim' : g.yazar, motorKisa].filter(Boolean).join(' · ') : '';
  const zaman =
    p.tur === 'uyari'
      ? `${uyariBilgisi(g?.uyariTuru)?.ad ?? 'Uyarı'} · ${g?.zaman ?? ''}`
      : g?.surusTuru === 'planli' && g.baslangic
        ? planliZamanYazi(g.baslangic)
        : g
          ? 'Şimdi · anlık'
          : (p.demoZaman ?? '');
  const mesafe = g && g.mesafeKm < 9999 ? `${g.mesafeKm.toFixed(1).replace('.', ',')} km` : '';
  const yer = [g?.konum ?? p.demoYer, mesafe].filter(Boolean).join(' · ');
  const yolcu = p.tur === 'yolcu';

  let eylem: { ad: string; f: () => void; tur?: 'dolu' | 'koyu'; pasif?: boolean } | null = null;
  if (p.tur !== 'uyari') {
    if (!g) eylem = { ad: 'Gruba katıl', f: onGrup };
    else if (g.benim) eylem = { ad: yolcu ? 'İlanı aç' : 'Grubu aç', f: yolcu ? onDetay : onGrup };
    else if (istek === 'accepted') eylem = { ad: 'Gruba git', f: onGrup };
    else if (istek === 'pending') eylem = { ad: 'İsteği geri çek', f: onGeriAl, tur: 'koyu' };
    else if (istek === 'declined') eylem = { ad: 'Reddedildi', f: () => {}, tur: 'koyu', pasif: true };
    else eylem = { ad: yolcu ? (g.yolcuTuru === 'ol' ? 'Artçı al' : 'Artçı ol') : 'Ben de geliyorum', f: onKatil };
  }

  return (
    <View style={[styles.balon, { backgroundColor: c.kart, left: stil.left, top: stil.top, width: BALON_EN }]}>
      <View style={styles.balonUst}>
        <Pressable onPress={onDetay} disabled={!g} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Gönderiyi aç">
          <Text style={[styles.balonBaslik, { color: c.text }]} numberOfLines={2}>
            {ilkSatir}
          </Text>
          {kisi ? (
            <Text style={[styles.balonAlt, { color: c.textMuted }]} numberOfLines={1}>
              {kisi}
            </Text>
          ) : null}
        </Pressable>
        <Pressable onPress={onKapat} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat">
          <Ikon ad="kapat" boyut={17} renk="#8A8A8A" />
        </Pressable>
      </View>
      <View style={styles.balonSatir}>
        <Ikon ad={(p.tur === 'uyari' ? (uyariBilgisi(g?.uyariTuru)?.ikon ?? 'uyari') : 'saat') as IkonAdi} boyut={16} renk={renk} />
        <Text style={[styles.balonZaman, { color: renk }]} numberOfLines={1}>
          {zaman}
        </Text>
      </View>
      {yer ? (
        <View style={styles.balonSatir}>
          <Ikon ad="konum" boyut={16} renk={c.textMuted} />
          <Text style={[styles.balonYer, { color: c.text }]} numberOfLines={1}>
            {yer}
          </Text>
        </View>
      ) : null}
      <View style={styles.balonDugmeler}>
        {p.tur === 'uyari' ? (
          <>
            <Pressable onPress={() => onOy(true)} disabled={!!g?.benim} accessibilityRole="button" accessibilityState={{ selected: oy?.benim === true, disabled: !!g?.benim }} style={[styles.oy, { backgroundColor: `${renk}22`, borderColor: oy?.benim === true ? renk : 'transparent' }]}>
              <Text style={[styles.oyYazi, { color: renk }]}>{`Hâlâ orada ${oy?.orada ?? 0}`}</Text>
            </Pressable>
            <Pressable onPress={() => onOy(false)} disabled={!!g?.benim} accessibilityRole="button" accessibilityState={{ selected: oy?.benim === false, disabled: !!g?.benim }} style={[styles.oy, { backgroundColor: c.surfaceAlt, borderColor: oy?.benim === false ? c.success : 'transparent' }]}>
              <Text style={[styles.oyYazi, { color: oy?.benim === false ? c.success : c.text }]}>{`Geçti ${oy?.gecti ?? 0}`}</Text>
            </Pressable>
          </>
        ) : (
          <>
            {g ? <Dugme etiket="Ayrıntı" tur="koyu" boy="kucuk" onPress={onDetay} /> : null}
            {eylem ? (
              <Dugme
                etiket={eylem.ad}
                tur={eylem.tur ?? 'dolu'}
                boy="kucuk"
                pasif={eylem.pasif}
                onPress={eylem.f}
                style={[{ flex: 1 }, !eylem.tur && yolcu ? { backgroundColor: renk } : null]}
              />
            ) : null}
          </>
        )}
      </View>
      <View style={{ marginTop: 8 }}>
        <Dugme etiket="Yol tarifi" ikon="navigasyon" tur="koyu" boy="kucuk" onPress={() => yolTarifi(p.enlem, p.boylam)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  hale: { alignItems: 'center', justifyContent: 'center' },
  pin: { alignItems: 'center', justifyContent: 'center' },
  kume: { width: 50, height: 50, borderRadius: 25, borderWidth: 3, backgroundColor: '#1C1C1C', alignItems: 'center', justifyContent: 'center' },
  kumeYazi: { fontSize: 17, fontWeight: '800' },
  saatKap: { paddingLeft: 34 },
  saat: { backgroundColor: 'rgba(18,18,18,0.9)', borderWidth: 1, borderColor: '#2E2E2E', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  saatYazi: { color: '#F5F5F5', fontSize: 12, fontWeight: '700' },
  cipler: { position: 'absolute', left: 0, right: 0 },
  ciplerIc: { gap: 8, paddingHorizontal: 16 },
  cip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 15, borderRadius: 19, borderWidth: 1 },
  cipNokta: { width: 7, height: 7, borderRadius: 4 },
  cipYazi: { fontSize: 14, fontWeight: '700' },
  cipSayi: { fontSize: 14, fontWeight: '600' },
  yuvarlak: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(28,28,28,0.92)', borderWidth: 1, borderColor: '#2E2E2E', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  zilNokta: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: '#1C1C1C' },
  bosHap: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(28,28,28,0.92)', borderWidth: 1, borderColor: '#2E2E2E', borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9 },
  bosYazi: { color: '#BDBDBD', fontSize: 13, fontWeight: '600' },
  balon: { position: 'absolute', borderRadius: 18, padding: 14, paddingTop: 12, borderWidth: 1, borderColor: '#2A2A2A', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  balonUst: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  balonBaslik: { fontSize: 15.5, fontWeight: '800' },
  balonAlt: { fontSize: 12.5, marginTop: 2 },
  balonSatir: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 },
  balonZaman: { flex: 1, fontSize: 14, fontWeight: '700' },
  balonYer: { flex: 1, fontSize: 13.5 },
  balonDugmeler: { flexDirection: 'row', gap: 8, marginTop: 12 },
  oy: { flex: 1, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  oyYazi: { fontSize: 12.5, fontWeight: '800' },
  not: { fontSize: 13.5, textAlign: 'center', marginBottom: 6 },
  listeSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16 },
  listeNokta: { width: 10, height: 10, borderRadius: 5 },
});
