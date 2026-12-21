import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BosDurum } from '@/components/bos-durum';
import { EkranBasligi } from '@/components/ekran';
import { baglantiEtiketi, bekleyenKaydet, grupBaglantisiCoz } from '@/lib/grup-baglanti';
import { useKarsilama } from '@/lib/karsilama';
import { useOturum } from '@/lib/oturum';
import { useTheme } from '@/theme';

type Durum = 'bekle' | 'yok' | 'pasif' | 'hata';

/**
 * roteri.app/g/ETIKET bağlantısı: etiketi gruba çevirip grup profilini açar.
 * Giriş yapılmamışsa ya da karşılama turu bitmemişse etiket bekletilir; giriş ve karşılamadan sonra profil açılır (_layout).
 */
export default function GrupBaglantisi() {
  const c = useTheme();
  const router = useRouter();
  const { etiket: ham } = useLocalSearchParams<{ etiket: string }>();
  const { kullanici } = useOturum();
  const { gosterilmeli } = useKarsilama();
  const etiket = baglantiEtiketi(Array.isArray(ham) ? ham[0] : ham);
  const [durum, setDurum] = useState<Durum>('bekle');
  const [deneme, setDeneme] = useState(0);

  // Uygulama bu bağlantıyla soğuk açıldıysa altta ekran yoktur; geri dönülebilsin diye önce Akış kurulur.
  const git = (hedef: Href) => {
    if (router.canGoBack()) router.replace(hedef);
    else {
      router.replace('/akis' as Href);
      router.push(hedef);
    }
  };

  useEffect(() => {
    if (!etiket) {
      setDurum('yok');
      return;
    }
    if (!kullanici) {
      bekleyenKaydet(etiket).then(() => router.replace('/giris' as Href));
      return;
    }
    // Karşılama turu açılacaksa (_layout yönlendirir) bağlantı tur bitince açılır.
    if (gosterilmeli === true) bekleyenKaydet(etiket);
    if (gosterilmeli !== false) return;
    let iptal = false;
    setDurum('bekle');
    grupBaglantisiCoz(etiket).then((s) => {
      if (iptal) return;
      if (s === 'yok' || s === 'hata') setDurum(s);
      else if (s.durum === 'pasif') setDurum('pasif');
      else git({ pathname: '/grup/[id]', params: { id: s.id } } as unknown as Href);
    });
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etiket, kullanici, gosterilmeli, deneme]);

  const gruplar = () => git('/gruplar' as Href);
  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Grup" tur="kucuk" geri={router.canGoBack() ? true : undefined} />
      {durum === 'bekle' ? (
        <View style={styles.orta}>
          <ActivityIndicator color={c.primary} />
        </View>
      ) : durum === 'hata' ? (
        <BosDurum ikon="grup" baslik="Grup açılamadı" metin="İnternet bağlantını kontrol edip tekrar dene." eylem="Tekrar dene" onEylem={() => setDeneme((d) => d + 1)} ikinciEylem="Gruplara göz at" onIkinciEylem={gruplar} />
      ) : durum === 'pasif' ? (
        <BosDurum ikon="grup" baslik="Bu grup artık aktif değil" metin="Bağlantıdaki grup kapatılmış ya da askıya alınmış. Başka gruplara göz atabilirsin." eylem="Gruplara göz at" onEylem={gruplar} />
      ) : (
        <BosDurum ikon="grup" baslik="Grup bulunamadı" metin={etiket ? `#${etiket} etiketli bir grup yok. Etiket değişmiş olabilir; gruplar arasında arayabilirsin.` : 'Bağlantı geçersiz. Gruplar arasında arayabilirsin.'} eylem="Gruplara göz at" onEylem={gruplar} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
