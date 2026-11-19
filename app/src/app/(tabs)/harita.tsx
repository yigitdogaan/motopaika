import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { EkranUstu } from '@/components/ekran-ustu';
import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { kategoriRenkleri } from '@/demo/akis';
import { demoBulusmalar, type Bulusma } from '@/demo/harita';
import { pasifMi, useAkis } from '@/lib/akis';
import { olay } from '@/lib/analitik';
import { oylaPasifMi, uyariBilgisi, uyariOyla, uyariOyOzeti, uyariPasifMi, type UyariOyu } from '@/lib/uyari';
import { planliZamanYazi } from '@/lib/zaman';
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
  const [seciliId, setSeciliId] = useState<string | null>(null);
  // Android'de pin dokunuşu haritanın onPress'ini de tetikleyebilir; pin dokunuşundan hemen sonraki harita dokunuşunu yok say.
  const pinZamani = useRef(0);
  // Dakikada bir yenile: 12 saati dolan buluşmalar haritadan kalksın.
  const [dakika, setDakika] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDakika((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const { gonderiler, istekler, istekGonder, istekGeriAl, yukleniyor } = useAkis();
  // Gerçek modda pinler, koordinatlı "Sürüş Arkadaşı" gönderilerinden üretilir.
  const bulusmalar = useMemo<Bulusma[]>(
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
  // Yol uyarıları: türüne göre simgeli pinler; her türün haritadaki ömrü dolunca ya da yeterince "geçti" oyu alınca kalkar.
  const uyariAdaylari = useMemo(
    () =>
      supabase
        ? gonderiler.filter((g) => g.kategori === 'uyari' && !!uyariBilgisi(g.uyariTuru) && g.enlem != null && g.boylam != null && !uyariPasifMi(g))
        : [],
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
  const uyarilar = useMemo(() => uyariAdaylari.filter((g) => !oylaPasifMi(oylar[g.id])), [uyariAdaylari, oylar]);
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
      <EkranUstu baslik="Harita" onYukseklik={setUstYukseklik} />
      <View pointerEvents="none" style={[styles.yuzenSayac, { top: ustYukseklik + spacing.sm }]}>
        <View style={[styles.canli, { borderColor: c.border, backgroundColor: c.surface }]}>
          {yukleniyor && gonderiler.length === 0 ? <ActivityIndicator size="small" color={c.primary} /> : <View style={[styles.nokta, { backgroundColor: c.success }]} />}
          <Text style={[styles.canliYazi, { color: c.text }]}>
            {yukleniyor && gonderiler.length === 0 ? 'Sürüşler yükleniyor...' : `${bulusmalar.length} aktif sürüş${uyarilar.length ? ` • ${uyarilar.length} uyarı` : ''}`}
          </Text>
        </View>
      </View>

      <View style={styles.harita}>
        {HARITA_HAZIR ? (
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={ISTANBUL}
          userInterfaceStyle={koyu ? 'dark' : 'light'}
          customMapStyle={koyu ? KOYU_STIL : undefined}
          showsUserLocation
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
        ) : seciliUyari ? null : (
          <View style={[styles.ipucu, { backgroundColor: c.surface, borderColor: c.border, bottom: bosluk }]}>
            <Text style={[styles.ipucuYazi, { color: c.textMuted }]}>{bulusmalar.length + uyarilar.length > 0 ? 'Bir pine dokun, detayını gör.' : 'Şu an haritada sürüş ya da uyarı yok.'}</Text>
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
  ipucu: { position: 'absolute', alignSelf: 'center', bottom: spacing.xxl + 4, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.full, borderWidth: 1 },
  ipucuYazi: { fontSize: 13.5, fontWeight: '600' },
});
