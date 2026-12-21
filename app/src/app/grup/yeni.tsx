import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AltSayfa, EkranBasligi, EtiketliAlan } from '@/components/ekran';
import { GrupEtiketi } from '@/components/grup-etiketi';
import { SehirSecici } from '@/components/grup-ui';
import { Ikon } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { Dugme } from '@/components/yol-ui';
import {
  benimBasvurum, ETIKET_DESENI, etiketDuzelt, etiketMusait, GRUP_ACIKLAMA_EN_COK, GRUP_AD_EN_AZ, GRUP_AD_EN_COK,
  GRUP_KURALLARI, grupBasvur, grupFotoYukle, useGruplarim, type EtiketDurumu,
} from '@/lib/grup';
import { useOturum } from '@/lib/oturum';
import { useTheme } from '@/theme';

const ETIKET_YAZISI: Record<EtiketDurumu, string> = {
  musait: 'Müsait',
  alinmis: 'Alınmış',
  ayrilmis: 'Kullanılamaz',
  uygunsuz: 'Uygun değil',
  gecersiz: '2–5 harf ya da rakam',
};

/** Grup kur: fotoğraf, ad, etiket (canlı müsaitlik), açıklama, şehir ve kurallar. Gönderince başvuru incelemeye düşer. */
export default function GrupKur() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const { yenile } = useGruplarim();
  const [foto, setFoto] = useState<{ uri: string; yol?: string } | null>(null);
  const [ad, setAd] = useState('');
  const [etiket, setEtiket] = useState('');
  const [etiketDurum, setEtiketDurum] = useState<EtiketDurumu | null>(null);
  const [aciklama, setAciklama] = useState('');
  const [sehir, setSehir] = useState<{ id: number | null; ad: string | null }>({ id: null, ad: null });
  const [sehirAcik, setSehirAcik] = useState(false);
  const [kurallar, setKurallar] = useState(false);
  const [kurallarAcik, setKurallarAcik] = useState(false);
  const [redNedeni, setRedNedeni] = useState<string | null>(null);
  const [gonderiyor, setGonderiyor] = useState(false);
  const [tamam, setTamam] = useState(false);
  const sorgu = useRef(0);

  // Reddedilen başvuru tekrar açılınca form eski bilgilerle ve gerekçeyle dolu gelir.
  useEffect(() => {
    benimBasvurum()
      .then((b) => {
        if (!b || b.durum !== 'rejected') return;
        setAd(b.ad);
        setEtiket(b.etiket);
        setAciklama(b.aciklama ?? '');
        setSehir({ id: b.sehirId, ad: null });
        if (b.fotoYol && b.fotoUrl) setFoto({ uri: b.fotoUrl, yol: b.fotoYol });
        setRedNedeni(b.redNedeni);
      })
      .catch(() => {});
  }, []);

  const duzEtiket = etiketDuzelt(etiket);
  useEffect(() => {
    const no = ++sorgu.current;
    if (!duzEtiket) return setEtiketDurum(null);
    if (!ETIKET_DESENI.test(duzEtiket)) return setEtiketDurum('gecersiz');
    setEtiketDurum(null);
    const t = setTimeout(async () => {
      const d = await etiketMusait(duzEtiket);
      if (no === sorgu.current) setEtiketDurum(d);
    }, 350);
    return () => clearTimeout(t);
  }, [duzEtiket]);

  const fotoSec = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!r.canceled) setFoto({ uri: r.assets[0].uri });
  };

  const adTemiz = ad.trim();
  const gecerli = !!foto && adTemiz.length >= GRUP_AD_EN_AZ && adTemiz.length <= GRUP_AD_EN_COK && etiketDurum === 'musait' && aciklama.length <= GRUP_ACIKLAMA_EN_COK && kurallar;

  const gonder = async () => {
    if (!kullanici || !foto || !gecerli) return;
    setGonderiyor(true);
    let yol = foto.yol;
    if (!yol) {
      yol = (await grupFotoYukle(kullanici.id, foto.uri)) ?? undefined;
      if (!yol) {
        setGonderiyor(false);
        return Alert.alert('Fotoğraf yüklenemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
      }
      setFoto({ uri: foto.uri, yol });
    }
    const r = await grupBasvur({ ad: adTemiz, etiket: duzEtiket, fotoYol: yol, aciklama, sehirId: sehir.id });
    setGonderiyor(false);
    if (r.hata) return Alert.alert('Başvuru gönderilemedi', r.hata);
    yenile();
    setTamam(true);
  };

  const etiketRenk = etiketDurum === 'musait' ? c.success : etiketDurum ? c.kirmizi : c.textMuted;
  const benimAdim = kullanici?.ad ?? 'Adın';

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Grup kur" tur="kucuk" kapat />
      <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        {redNedeni ? (
          <View style={[styles.uyari, { backgroundColor: c.kirmizi + '14', borderColor: c.kirmizi + '40' }]}>
            <Ikon ad="uyari" boyut={18} renk={c.kirmizi} />
            <Text style={[styles.uyariYazi, { color: c.text }]}>{`Önceki başvurun reddedildi. Gerekçe: ${redNedeni}. Düzeltip yeniden gönderebilirsin.`}</Text>
          </View>
        ) : null}

        <Pressable onPress={fotoSec} accessibilityRole="button" accessibilityLabel={foto ? 'Grup fotoğrafını değiştir' : 'Grup fotoğrafı seç'} style={styles.fotoAlan}>
          <View style={[styles.foto, { backgroundColor: c.kart, borderColor: foto ? 'transparent' : c.surfaceAlt }]}>
            {foto ? <Image source={{ uri: foto.uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ikon ad="kamera" boyut={30} renk={c.textMuted} />}
          </View>
          <Text style={[styles.fotoYazi, { color: c.primary }]}>{foto ? 'Fotoğrafı değiştir' : 'Grup fotoğrafı ekle'}</Text>
        </Pressable>

        <EtiketliAlan etiket={`Grup adı · ${GRUP_AD_EN_AZ}–${GRUP_AD_EN_COK} karakter`} value={ad} onChangeText={setAd} maxLength={GRUP_AD_EN_COK} placeholder="Şile Riders" autoCapitalize="words" />

        <View>
          <EtiketliAlan
            etiket="Etiket · 2–5 harf ya da rakam"
            value={etiket}
            onChangeText={(t) => setEtiket(etiketDuzelt(t).slice(0, 5))}
            maxLength={6}
            placeholder="ŞİLE"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {duzEtiket ? (
            <View style={styles.durumSatir}>
              <Ikon ad={etiketDurum === 'musait' ? 'tikDaire' : etiketDurum ? 'uyari' : 'kumSaati'} dolu={etiketDurum === 'musait'} boyut={15} renk={etiketRenk} />
              <Text style={[styles.durumYazi, { color: etiketRenk }]}>{etiketDurum ? ETIKET_YAZISI[etiketDurum] : 'Kontrol ediliyor'}</Text>
            </View>
          ) : null}
        </View>

        <EtiketliAlan
          etiket={`Kısa açıklama · ${aciklama.length}/${GRUP_ACIKLAMA_EN_COK}`}
          value={aciklama}
          onChangeText={setAciklama}
          maxLength={GRUP_ACIKLAMA_EN_COK}
          placeholder="Hafta sonu sahil turları, hafta içi akşam sürüşleri."
          multiline
        />

        <Pressable onPress={() => setSehirAcik(true)} accessibilityRole="button" style={[styles.secim, { backgroundColor: c.kart }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.secimEtiket, { color: c.textMuted }]}>Şehir</Text>
            <Text style={[styles.secimDeger, { color: sehir.id ? c.text : '#6A6A6A' }]}>{sehir.ad ?? (sehir.id ? 'Seçili' : 'Şehir seç (isteğe bağlı)')}</Text>
          </View>
          <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
        </Pressable>

        <View style={[styles.onizleme, { backgroundColor: c.kart }]}>
          <Text style={[styles.secimEtiket, { color: c.textMuted }]}>Adının yanında böyle görünecek</Text>
          <View style={styles.onizlemeSatir}>
            <Text style={[styles.onizlemeAd, { color: c.text }]} numberOfLines={1}>
              {benimAdim}
            </Text>
            <GrupEtiketi etiket={ETIKET_DESENI.test(duzEtiket) ? duzEtiket : 'ETİKET'} pasif />
          </View>
        </View>

        <Pressable onPress={() => setKurallar(!kurallar)} accessibilityRole="checkbox" accessibilityState={{ checked: kurallar }} style={styles.kural}>
          <View style={[styles.kutucuk, { borderColor: kurallar ? c.primary : c.textMuted, backgroundColor: kurallar ? c.primary : 'transparent' }]}>
            {kurallar ? <Ikon ad="tik" boyut={15} renk={c.onPrimary} /> : null}
          </View>
          <Text style={[styles.kuralYazi, { color: c.text }]}>
            <Text style={{ color: c.primary, fontWeight: '700' }} onPress={() => setKurallarAcik(true)}>
              Grup kurallarını
            </Text>
            {' okudum, kabul ediyorum.'}
          </Text>
        </Pressable>

        <Text style={[styles.bilgi, { color: c.textMuted }]}>Başvurun Roteri yönetimi tarafından incelenir. Onaylanınca grubun yayına girer ve kurucusu sen olursun.</Text>
        <Dugme etiket="Başvuruyu gönder" boy="buyuk" onPress={gonder} pasif={!gecerli} yukleniyor={gonderiyor} />
      </ScrollView>

      <SehirSecici
        gorunur={sehirAcik}
        secili={sehir.id}
        onSec={(id, a) => {
          setSehir({ id, ad: a });
          setSehirAcik(false);
        }}
        onKapat={() => setSehirAcik(false)}
      />
      <AltSayfa gorunur={kurallarAcik} onKapat={() => setKurallarAcik(false)} baslik="Grup kuralları" kapatSimgesi>
        <View style={{ gap: 12 }}>
          {GRUP_KURALLARI.map((k, i) => (
            <View key={k} style={styles.kuralMadde}>
              <Text style={[styles.kuralNo, { color: c.primary }]}>{i + 1}</Text>
              <Text style={[styles.kuralMetin, { color: c.text }]}>{k}</Text>
            </View>
          ))}
        </View>
      </AltSayfa>
      <OnayKutusu
        gorunur={tamam}
        ikon="tikDaire"
        baslik="Başvurun alındı"
        mesaj="Roteri yönetimi başvurun için seninle özelden iletişime geçecek."
        onayEtiketi="Tamam"
        tekDugme
        onOnay={() => {
          setTamam(false);
          router.back();
        }}
        onKapat={() => {
          setTamam(false);
          router.back();
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  uyari: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  uyariYazi: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  fotoAlan: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  foto: { width: 96, height: 96, borderRadius: 29, borderWidth: 1.5, borderStyle: 'dashed', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fotoYazi: { fontSize: 14, fontWeight: '700' },
  durumSatir: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, marginLeft: 6 },
  durumYazi: { fontSize: 12.5, fontWeight: '700' },
  secim: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 15, paddingVertical: 10 },
  secimEtiket: { fontSize: 12, fontWeight: '600' },
  secimDeger: { fontSize: 15.5, marginTop: 2 },
  onizleme: { borderRadius: 14, padding: 14, gap: 8 },
  onizlemeSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onizlemeAd: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  kural: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  kutucuk: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  kuralYazi: { flex: 1, fontSize: 14, lineHeight: 20 },
  bilgi: { fontSize: 12.5, lineHeight: 18 },
  kuralMadde: { flexDirection: 'row', gap: 10 },
  kuralNo: { fontSize: 14, fontWeight: '900', width: 16 },
  kuralMetin: { flex: 1, fontSize: 14, lineHeight: 20 },
});
