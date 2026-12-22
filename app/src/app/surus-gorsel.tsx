import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, PixelRatio, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { BosDurum } from '@/components/bos-durum';
import { Anahtar, EkranBasligi } from '@/components/ekran';
import { GORSEL_BOY, GORSEL_EN, SurusGorseli } from '@/components/surus-gorseli';
import { Dugme, Secmeli } from '@/components/yol-ui';
import { useAkis } from '@/lib/akis';
import { olay } from '@/lib/analitik';
import { davetOzeti } from '@/lib/davet';
import { davetBaglantisi } from '@/lib/davet-baglanti';
import { gonderiBaglantisi } from '@/lib/gonderi-baglanti';
import { gorselKucult } from '@/lib/gorsel';
import { gelenler } from '@/lib/sohbet';
import { gorselYazilari, yerAdi } from '@/lib/surus-gorsel';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

/** Sürüşü hikâyede paylaş: başlamadan önce davet, sonra anı görseli. Yalnız sürüşü açan ve katılanlar hazırlayabilir. */
export default function SurusGorselEkrani() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { gonderiler, istekler, gonderiGetir } = useAkis();
  const g = gonderiler.find((x) => x.id === id);
  const kartRef = useRef<ComponentRef<typeof View>>(null);

  const [bulunamadi, setBulunamadi] = useState(false);
  const [sayi, setSayi] = useState(0);
  const [foto, setFoto] = useState<string | null>(null);
  const [fotoHazir, setFotoHazir] = useState(false);
  const [zemin, setZemin] = useState<'koyu' | 'foto'>('koyu');
  const [yerGoster, setYerGoster] = useState(true);
  const [davetKod, setDavetKod] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [kopyalandi, setKopyalandi] = useState(false);

  const varMi = !!g;
  const yetkili = !!g && g.kategori === 'surus' && (!!g.benim || istekler[g.id] === 'accepted');
  const benim = !!g?.benim;
  useEffect(() => {
    if (!id || varMi) return;
    let iptal = false;
    gonderiGetir(id)
      .catch(() => false)
      .then((b) => {
        if (!iptal && !b) setBulunamadi(true);
      });
    return () => {
      iptal = true;
    };
  }, [id, varMi, gonderiGetir]);

  const yazilar = g ? gorselYazilari(g) : null;
  const bitti = !!yazilar?.bitti;
  useEffect(() => {
    if (!id || !yetkili) return;
    let iptal = false;
    gelenler(id, benim)
      .then((l) => !iptal && setSayi(l.length))
      .catch(() => {});
    // Biten sürüşün görselinde kişinin kendi davet bağlantısı durur.
    if (bitti) davetOzeti().then((o) => !iptal && o && setDavetKod(o.kod)).catch(() => {});
    return () => {
      iptal = true;
    };
  }, [id, yetkili, benim, bitti]);

  if (!g || !yazilar || !yetkili) {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik="Hikâyende paylaş" tur="kucuk" kapat />
        {bulunamadi || varMi ? (
          <BosDurum ikon="motor" baslik="Görsel hazırlanamıyor" metin={varMi ? 'Sürüş görselini yalnızca sürüşü açan ve katılanlar hazırlayabilir.' : 'Sürüş silinmiş ya da kaldırılmış olabilir.'} />
        ) : (
          <ActivityIndicator color={c.primary} style={{ marginTop: 60 }} />
        )}
      </View>
    );
  }

  const baglanti = bitti ? (davetKod ? davetBaglantisi(davetKod) : 'https://roteri.app/indir') : gonderiBaglantisi(g.id);
  const fotoKullan = zemin === 'foto' && !!foto;
  // Önizleme ekrana sığacak kadar küçülür; görüntü her telefonda aynı ölçüde alınır.
  const olcek = Math.min((width - 80) / GORSEL_EN, (height - insets.top - insets.bottom - 330) / GORSEL_BOY, 1);

  const fotoSec = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled) return false;
    setFotoHazir(false);
    setFoto(await gorselKucult(r.assets[0].uri, 2200));
    return true;
  };
  const zeminDegis = async (z: 'koyu' | 'foto') => {
    hafifTitresim();
    if (z === 'foto' && !foto && !(await fotoSec())) return;
    setZemin(z);
  };
  const paylas = async () => {
    if (mesgul) return;
    setMesgul(true);
    try {
      const oran = PixelRatio.get();
      const uri = await captureRef(kartRef, { format: 'jpg', quality: 0.95, result: 'tmpfile', width: 1080 / oran, height: 1920 / oran });
      if (!(await Sharing.isAvailableAsync())) throw new Error('paylaşım yok');
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: 'Hikâyende paylaş' });
      olay('surus_gorseli_paylasildi', false);
    } catch {
      Alert.alert('Görsel hazırlanamadı', 'Tekrar dene. Sorun sürerse bu ekranın görüntüsünü alıp paylaşabilirsin.');
    } finally {
      setMesgul(false);
    }
  };
  const kopyala = async () => {
    await Clipboard.setStringAsync(baglanti);
    hafifTitresim();
    setKopyalandi(true);
    setTimeout(() => setKopyalandi(false), 2000);
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Hikâyende paylaş" tur="kucuk" kapat={() => (router.canGoBack() ? router.back() : router.replace('/akis' as never))} />
      <View style={styles.onizleme}>
        <View style={{ width: GORSEL_EN * olcek, height: GORSEL_BOY * olcek, borderRadius: 18, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#4A4A4A', boxSizing: 'content-box' }}>
          <View style={{ width: GORSEL_EN, height: GORSEL_BOY, transformOrigin: 'top left', transform: [{ scale: olcek }] }}>
            <SurusGorseli
              ref={kartRef}
              yazilar={yazilar}
              yer={yerGoster ? yerAdi(g.konum) : ''}
              metin={bitti ? '' : g.metin.split('\n')[0]}
              sayi={sayi}
              foto={fotoKullan ? foto! : undefined}
              qr={baglanti}
              onFotoHazir={() => setFotoHazir(true)}
            />
          </View>
        </View>
      </View>
      <View style={[styles.alt, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        <View style={styles.satir}>
          <View style={{ flex: 1 }}>
            <Secmeli
              secenekler={[
                { id: 'koyu', ad: 'Roteri zemini' },
                { id: 'foto', ad: 'Fotoğrafım' },
              ]}
              deger={zemin}
              onDegis={zeminDegis}
            />
          </View>
          {fotoKullan ? <Dugme etiket="Değiştir" tur="koyu" boy="kucuk" onPress={fotoSec} /> : null}
        </View>
        {yerAdi(g.konum) ? (
          <View style={[styles.satir, styles.anahtar]}>
            <Text style={[styles.anahtarYazi, { color: c.text }]}>{bitti ? 'Yeri göster' : 'Buluşma yerini göster'}</Text>
            <Anahtar deger={yerGoster} onDegis={setYerGoster} etiket="Yeri göster" />
          </View>
        ) : null}
        <Dugme etiket="Görseli paylaş" ikon="paylas" boy="buyuk" yukleniyor={mesgul} pasif={fotoKullan && !fotoHazir} onPress={paylas} />
        <Dugme etiket={kopyalandi ? 'Kopyalandı' : 'Bağlantıyı kopyala'} ikon={kopyalandi ? 'tik' : 'kopyala'} tur="koyu" onPress={kopyala} />
        <Text style={[styles.not, { color: c.textMuted }]}>Bağlantıyı hikâyedeki link çıkartmasına yapıştırabilirsin.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  onizleme: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  alt: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  anahtar: { justifyContent: 'space-between', paddingHorizontal: 4, minHeight: 34 },
  anahtarYazi: { fontSize: 15, fontWeight: '600' },
  not: { fontSize: 12.5, textAlign: 'center' },
});
