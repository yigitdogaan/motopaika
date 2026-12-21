import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { konumBilgisi, mevcutKonum, type Konum } from '@/lib/konum';
import { useTema, useTheme } from '@/theme';

const KOYU_STIL = [
  { elementType: 'geometry', stylers: [{ color: '#1a1a1a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a8a8a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#121212' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c2c2c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0b0b0b' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

/** Tam ekran harita: dokunarak/sürükleyerek konum pinler. Seçilince `onSec` çağrılır. */
export function KonumHaritasi({
  gorunur,
  onKapat,
  baslangic,
  baslangicAd,
  onSec,
  onGps,
}: {
  gorunur: boolean;
  onKapat: () => void;
  baslangic?: { lat: number; lng: number } | null;
  baslangicAd?: string;
  onSec: (k: Konum) => void | Promise<void>;
  /** Verilirse "Şu anki konumum" bunu çağırır (true = başarılı). */
  onGps?: () => Promise<boolean>;
}) {
  const c = useTheme();
  const { koyu } = useTema();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [pinAdi, setPinAdi] = useState('');
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState('');

  useEffect(() => {
    if (!gorunur) return;
    setPin(baslangic ?? null);
    setPinAdi(baslangicAd ?? '');
    setHata('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gorunur]);

  const pinle = async (lat: number, lng: number) => {
    setPin({ lat, lng });
    setPinAdi('');
    const k = await konumBilgisi(lat, lng);
    setPinAdi(k.yer);
  };

  const sec = async () => {
    if (!pin || mesgul) return;
    setMesgul(true);
    await onSec(await konumBilgisi(pin.lat, pin.lng));
    setMesgul(false);
    onKapat();
  };

  const gps = async () => {
    setMesgul(true);
    setHata('');
    if (onGps) {
      const ok = await onGps();
      setMesgul(false);
      if (ok) onKapat();
      else setHata('Konum alınamadı. Konum iznini açtığından emin ol.');
      return;
    }
    const k = await mevcutKonum();
    setMesgul(false);
    if (k) {
      await onSec(k);
      onKapat();
    } else setHata('Konum alınamadı. Konum iznini açtığından emin ol.');
  };

  const bolge = baslangic
    ? { latitude: baslangic.lat, longitude: baslangic.lng, latitudeDelta: 0.15, longitudeDelta: 0.15 }
    : { latitude: 41.08, longitude: 29.0, latitudeDelta: 0.75, longitudeDelta: 0.95 };

  return (
    <Modal visible={gorunur} animationType="slide" onRequestClose={onKapat}>
        <View style={[styles.ekran, { backgroundColor: c.bg }]}>
          <MapView
            style={StyleSheet.absoluteFill}
            initialRegion={bolge}
            userInterfaceStyle={koyu ? 'dark' : 'light'}
            customMapStyle={koyu ? KOYU_STIL : undefined}
            showsUserLocation
            showsCompass={false}
            toolbarEnabled={false}
            onPress={(e: MapPressEvent) => pinle(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}>
            {pin ? (
              <Marker
                coordinate={{ latitude: pin.lat, longitude: pin.lng }}
                draggable
                onDragEnd={(e) => pinle(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
                anchor={{ x: 0.5, y: 1 }}>
                <Ikon ad="konum" dolu boyut={44} renk={c.primary} />
              </Marker>
            ) : null}
          </MapView>

          <View style={[styles.ust, { top: insets.top + 8 }]}>
            <Pressable onPress={() => onKapat()} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.cam}>
              <Ikon ad="kapat" boyut={22} renk="#FFFFFF" />
            </Pressable>
            <View style={styles.ipucu}>
              <Ikon ad="haritaPin" boyut={16} renk={c.primary} />
              <Text style={styles.ipucuYazi}>Haritaya dokun ya da pini sürükle</Text>
            </View>
          </View>

          <View style={[styles.alt, { backgroundColor: c.kart, paddingBottom: Math.max(insets.bottom, 14) + 10 }]}>
            <View style={[styles.tutamac, { backgroundColor: c.surfaceAlt }]} />
            <Text style={[styles.etiket, { color: c.textMuted }]}>SEÇİLEN KONUM</Text>
            <View style={styles.adresSatir}>
              <Ikon ad="konum" dolu={!!pin} boyut={20} renk={pin ? c.primary : c.textMuted} />
              <Text style={[styles.adres, { color: pin ? c.text : c.textMuted }]} numberOfLines={2}>
                {pin ? pinAdi || 'Yer adı aranıyor...' : 'Henüz bir nokta seçmedin'}
              </Text>
              {mesgul ? <ActivityIndicator color={c.primary} /> : null}
            </View>
            {hata ? <Text style={[styles.hata, { color: c.kirmizi }]}>{hata}</Text> : null}
            <View style={styles.satir}>
              <Dugme etiket="Konumum" ikon="hedef" tur="koyu" boy="buyuk" onPress={gps} pasif={mesgul} style={{ flex: 1 }} />
              <Dugme etiket="Bu konumu seç" boy="buyuk" onPress={sec} pasif={!pin || mesgul} style={{ flex: 1.4 }} />
            </View>
          </View>
        </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ust: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cam: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(28,28,28,0.92)', borderWidth: 1, borderColor: '#2E2E2E', alignItems: 'center', justifyContent: 'center' },
  ipucu: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, height: 44, borderRadius: 22, backgroundColor: 'rgba(28,28,28,0.92)', borderWidth: 1, borderColor: '#2E2E2E', paddingHorizontal: 14 },
  ipucuYazi: { color: '#F5F5F5', fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  alt: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 10 },
  tutamac: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  etiket: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2 },
  adresSatir: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 8, minHeight: 28 },
  adres: { flex: 1, fontSize: 17, fontWeight: '800' },
  hata: { fontSize: 12.5, marginTop: 8 },
  satir: { flexDirection: 'row', gap: 8, marginTop: 16 },
});
