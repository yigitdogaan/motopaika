import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { AltSayfa, EkranBasligi } from '@/components/ekran';
import { GrupEtiketi } from '@/components/grup-etiketi';
import { Ikon } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { GRUP_RED_GEREKCELERI, grupBasvurulari, grupKarar, type GrupBasvurusu } from '@/lib/grup-yonetim';
import { dmAc } from '@/lib/sohbet';
import { zamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

/** Mobil yönetim: tek grup başvurusu ya da ad/etiket talebi. Mesaj gönder, onayla, reddet. */
export default function YonetimGrup() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [b, setB] = useState<GrupBasvurusu | null | undefined>(undefined);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [redAcik, setRedAcik] = useState(false);
  const [gerekce, setGerekce] = useState<string | null>(null);
  const [not, setNot] = useState('');

  const yukle = useCallback(async () => {
    try {
      const l = await grupBasvurulari();
      setB(l.find((x) => x.id === id) ?? null);
    } catch {
      setB(null);
    }
  }, [id]);
  useEffect(() => {
    yukle();
  }, [yukle]);

  if (b === undefined) {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik="Grup başvurusu" tur="kucuk" geri />
        <IskeletListe adet={3} />
      </View>
    );
  }
  if (!b) {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik="Grup başvurusu" tur="kucuk" geri />
        <BosDurum ikon="tikDaire" renk={c.success} baslik="Sonuçlanmış" metin="Bu başvuru artık beklemede değil." />
      </View>
    );
  }

  const karar = async (anahtar: string, onay: boolean, neden?: string, fotoKaldir = false) => {
    setMesgul(anahtar);
    const hata = await grupKarar(b.tur, b.id, onay, neden, fotoKaldir);
    setMesgul(null);
    if (hata) return Alert.alert('Yapılamadı', hata);
    router.back();
  };
  const mesaj = async () => {
    if (!b.basvuranId) return;
    const r = await dmAc(b.basvuranId);
    if (r.hata || !r.id) return Alert.alert('Mesaj açılamadı', r.hata ?? 'Bir sorun oluştu.');
    router.push({ pathname: '/sohbet/[id]', params: { id: r.id, ad: b.basvuranAd ?? '' } } as unknown as Href);
  };
  const hesapGun = b.hesapTarihi ? Math.max(0, Math.floor((Date.now() - new Date(b.hesapTarihi).getTime()) / 86400000)) : null;
  const ozet = [hesapGun === null ? null : `Hesap ${hesapGun} günlük`, `${b.gonderiSayisi} gönderi`, b.acikSikayet ? `${b.acikSikayet} açık şikâyet` : null, b.yaptirimSayisi ? `${b.yaptirimSayisi} yaptırım` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik={b.tur === 'basvuru' ? 'Grup başvurusu' : 'Ad / etiket talebi'} tur="kucuk" geri />
      <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 24 }]}>
        <View style={[styles.kart, { backgroundColor: c.kart, alignItems: 'center' }]}>
          <View style={[styles.foto, { backgroundColor: c.kartIc }]}>{b.fotoUrl ? <Image source={{ uri: b.fotoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ikon ad="grup" boyut={32} renk={c.textMuted} />}</View>
          <Text style={[styles.ad, { color: c.text }]}>{b.ad}</Text>
          <GrupEtiketi etiket={b.etiket} pasif />
          {b.tur === 'degisiklik' ? <Text style={[styles.alt, { color: c.textMuted }]}>{`Şu an: ${b.eskiAd ?? ''} #${b.eskiEtiket ?? ''}`}</Text> : null}
          {b.aciklama ? <Text style={[styles.aciklama, { color: c.text }]}>{b.aciklama}</Text> : null}
          <Text style={[styles.alt, { color: c.textMuted }]}>{[b.sehir, zamanYazi(b.zaman)].filter(Boolean).join(' · ')}</Text>
        </View>

        <View style={[styles.kart, { backgroundColor: c.kart }]}>
          <Text style={[styles.bolum, { color: c.textMuted }]}>BAŞVURAN</Text>
          <Pressable onPress={() => b.basvuranId && router.push({ pathname: '/profil/[id]', params: { id: b.basvuranId } } as unknown as Href)} accessibilityRole="button" style={styles.satir}>
            <Avatar name={b.basvuranAd ?? '?'} uri={b.basvuranAvatar} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.kisi, { color: c.text }]}>{b.basvuranAd}</Text>
              <Text style={[styles.alt, { color: c.textMuted }]}>{`@${b.basvuranKullanici ?? ''}`}</Text>
            </View>
            <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
          </Pressable>
          <Text style={[styles.alt, { color: b.acikSikayet || b.yaptirimSayisi ? c.kirmizi : c.textMuted }]}>{ozet}</Text>
          <Dugme etiket="Mesaj gönder" ikon="mesaj" tur="koyu" onPress={mesaj} />
        </View>

        <View style={{ gap: 10 }}>
          <Dugme etiket="Onayla" boy="buyuk" ikon="tik" yukleniyor={mesgul === 'onay'} onPress={() => karar('onay', true)} />
          {b.tur === 'basvuru' && b.fotoUrl ? (
            <Dugme etiket="Fotoğrafı kaldırıp onayla" tur="koyu" yukleniyor={mesgul === 'foto'} onPress={() => karar('foto', true, undefined, true)} />
          ) : null}
          <Dugme etiket="Reddet" tur="kirmizi" onPress={() => setRedAcik(true)} />
        </View>
      </ScrollView>

      <AltSayfa
        gorunur={redAcik}
        onKapat={() => setRedAcik(false)}
        baslik="Reddetme gerekçesi"
        kapatSimgesi
        altBilgi={
          <Dugme
            etiket="Reddet"
            tur="kirmizi"
            boy="buyuk"
            pasif={!gerekce || (gerekce === 'Diğer' && !not.trim())}
            yukleniyor={mesgul === 'red'}
            onPress={() => {
              setRedAcik(false);
              karar('red', false, [gerekce === 'Diğer' ? null : gerekce, not.trim() || null].filter(Boolean).join(': '));
            }}
          />
        }>
        <View style={{ gap: 8 }}>
          {GRUP_RED_GEREKCELERI.map((g) => (
            <Pressable key={g} onPress={() => setGerekce(g)} accessibilityRole="radio" accessibilityState={{ checked: gerekce === g }} style={[styles.gerekce, { backgroundColor: gerekce === g ? c.primary + '1F' : c.kartIc }]}>
              <Text style={[styles.kisi, { color: gerekce === g ? c.primary : c.text, fontWeight: '600' }]}>{g}</Text>
            </Pressable>
          ))}
          <TextInput value={not} onChangeText={setNot} placeholder="Kısa not (başvurana gider)" placeholderTextColor="#7A7A7A" maxLength={200} multiline style={[styles.not, { color: c.text, backgroundColor: c.kartIc }]} />
        </View>
      </AltSayfa>
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  kart: { borderRadius: 18, padding: 14, gap: 8 },
  foto: { width: 84, height: 84, borderRadius: 25, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ad: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
  aciklama: { fontSize: 14.5, lineHeight: 20, textAlign: 'center' },
  alt: { fontSize: 12.5, lineHeight: 18 },
  bolum: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  kisi: { fontSize: 15, fontWeight: '700' },
  gerekce: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 },
  not: { minHeight: 70, borderRadius: 14, padding: 12, fontSize: 14.5, textAlignVertical: 'top' },
});
