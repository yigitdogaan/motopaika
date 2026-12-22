import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { EkranBasligi } from '@/components/ekran';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { olay } from '@/lib/analitik';
import { davetEdeniGetir, davetKabul, type DavetEden } from '@/lib/davet';
import { bekleyenDavetKaydet, davetKodu } from '@/lib/davet-baglanti';
import { useKarsilama } from '@/lib/karsilama';
import { useOturum } from '@/lib/oturum';
import { takipDegistir } from '@/lib/profil';
import { basariTitresimi } from '@/lib/titresim';
import { useTheme } from '@/theme';

/**
 * roteri.app/d/KOD bağlantısı: davet edeni gösterir. Davet ancak kişi bu ekranda onaylayınca kaydedilir.
 * Giriş yapılmamışsa ya da karşılama turu bitmemişse kod bekletilir; giriş ve karşılamadan sonra bu ekran açılır (_layout).
 */
export default function DavetBaglantisi() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kod: ham } = useLocalSearchParams<{ kod: string }>();
  const { kullanici } = useOturum();
  const { gosterilmeli } = useKarsilama();
  const kod = davetKodu(Array.isArray(ham) ? ham[0] : ham);
  const [eden, setEden] = useState<DavetEden | 'yok' | 'hata' | null>(null);
  const [deneme, setDeneme] = useState(0);
  const [mesgul, setMesgul] = useState<'takip' | 'takipsiz' | null>(null);

  useEffect(() => {
    if (!kod) return;
    if (!kullanici) {
      bekleyenDavetKaydet(kod).then(() => router.replace('/giris' as Href));
      return;
    }
    if (gosterilmeli === true) bekleyenDavetKaydet(kod);
    if (gosterilmeli !== false) return;
    let iptal = false;
    davetEdeniGetir(kod).then((r) => {
      if (!iptal) setEden(r);
    });
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kod, kullanici, gosterilmeli, deneme]);

  const kapat = () => (router.canGoBack() ? router.back() : router.replace('/akis' as Href));
  const kabul = async (takip: boolean) => {
    if (!kod || mesgul) return;
    setMesgul(takip ? 'takip' : 'takipsiz');
    const tamam = await davetKabul(kod, takip);
    setMesgul(null);
    if (!tamam) return Alert.alert('Kaydedilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    basariTitresimi();
    olay('davet_kabul', false);
    kapat();
  };
  const takipEt = async (id: string) => {
    if (!kullanici || mesgul) return;
    setMesgul('takip');
    const tamam = await takipDegistir(kullanici.id, id, true);
    setMesgul(null);
    if (!tamam) return Alert.alert('Takip edilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    basariTitresimi();
    kapat();
  };

  const govde = () => {
    if (!kod || eden === 'yok') {
      return <BosDurum ikon="baglanti" baslik="Davet geçerli değil" metin="Bağlantı eksik kopyalanmış ya da davet eden hesap kapanmış olabilir." eylem="Akışa git" onEylem={() => router.replace('/akis' as Href)} />;
    }
    if (eden === 'hata') {
      return (
        <BosDurum
          ikon="baglanti"
          baslik="Davet açılamadı"
          metin="İnternet bağlantını kontrol edip tekrar dene."
          eylem="Tekrar dene"
          onEylem={() => {
            setEden(null);
            setDeneme((d) => d + 1);
          }}
        />
      );
    }
    if (!eden) return <ActivityIndicator color={c.primary} style={{ marginTop: 80 }} />;
    const yeni = eden.durum === 'uygun';
    const kendim = eden.durum === 'kendisi';
    return (
      <View style={[styles.icerik, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.orta}>
          <View style={[styles.halka, { borderColor: c.primary }]}>
            <Avatar name={eden.ad} uri={eden.avatarUrl} size={104} />
          </View>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            {kendim ? 'Bu senin davet bağlantın' : yeni ? `${eden.ad} seni davet etti` : eden.ad}
          </Text>
          <Text style={[styles.metin, { color: c.textMuted }]}>
            {kendim
              ? 'Arkadaşın bu bağlantıyı açınca burada senin adını görür.'
              : yeni
                ? `Takip edersen yeni paylaşımlarından haberin olur. ${eden.ad} davetiyle katıldığını görecek.`
                : 'Zaten Roteri’desin. Davetler yalnızca yeni hesaplar içindir ama arkadaşını takip edebilirsin.'}
          </Text>
        </View>
        <View style={styles.dugmeler}>
          {kendim ? (
            <Dugme etiket="Davet ekranını aç" boy="buyuk" onPress={() => router.replace('/davet' as Href)} />
          ) : yeni ? (
            <>
              <Dugme etiket="Takip et ve başla" ikon="kisiEkle" boy="buyuk" yukleniyor={mesgul === 'takip'} pasif={mesgul === 'takipsiz'} onPress={() => kabul(true)} />
              <Dugme etiket="Takip etmeden başla" tur="koyu" boy="buyuk" yukleniyor={mesgul === 'takipsiz'} pasif={mesgul === 'takip'} onPress={() => kabul(false)} />
            </>
          ) : (
            <>
              {eden.takipEdiyor ? null : <Dugme etiket="Takip et" ikon="kisiEkle" boy="buyuk" yukleniyor={mesgul === 'takip'} onPress={() => takipEt(eden.id)} />}
              <Dugme etiket="Profilini gör" tur="koyu" boy="buyuk" onPress={() => router.replace({ pathname: '/profil/[id]', params: { id: eden.id } } as unknown as Href)} />
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Davet" tur="kucuk" kapat={kapat} />
      {govde()}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { flex: 1, paddingHorizontal: 20 },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  halka: { borderWidth: 3, borderRadius: 60, padding: 4 },
  baslik: { fontSize: 25, lineHeight: 31, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center', marginTop: 20 },
  metin: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, maxWidth: 320 },
  dugmeler: { gap: 10 },
});
