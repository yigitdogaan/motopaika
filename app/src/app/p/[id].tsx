import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BosDurum } from '@/components/bos-durum';
import { EkranBasligi } from '@/components/ekran';
import { bekleyenGonderiKaydet, gonderiKimligi } from '@/lib/gonderi-baglanti';
import { useKarsilama } from '@/lib/karsilama';
import { useOturum } from '@/lib/oturum';
import { useTheme } from '@/theme';

/**
 * roteri.app/p/KİMLİK bağlantısı: gönderi sayfasını açar. Giriş yapılmamışsa ya da karşılama turu bitmemişse
 * kimlik bekletilir; giriş ve karşılamadan sonra gönderi açılır (_layout). Silinmiş gönderiyi gönderi sayfası anlatır.
 */
export default function GonderiBaglantisi() {
  const c = useTheme();
  const router = useRouter();
  const { id: ham } = useLocalSearchParams<{ id: string }>();
  const { kullanici } = useOturum();
  const { gosterilmeli } = useKarsilama();
  const id = gonderiKimligi(Array.isArray(ham) ? ham[0] : ham);

  useEffect(() => {
    if (!id) return;
    if (!kullanici) {
      bekleyenGonderiKaydet(id).then(() => router.replace('/giris' as Href));
      return;
    }
    if (gosterilmeli === true) bekleyenGonderiKaydet(id);
    if (gosterilmeli !== false) return;
    const hedef = { pathname: '/gonderi/[id]', params: { id } } as unknown as Href;
    // Uygulama bu bağlantıyla soğuk açıldıysa altta ekran yoktur; geri dönülebilsin diye önce Akış kurulur.
    if (router.canGoBack()) router.replace(hedef);
    else {
      router.replace('/akis' as Href);
      router.push(hedef);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, kullanici, gosterilmeli]);

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Gönderi" tur="kucuk" geri={router.canGoBack() ? true : undefined} />
      {id ? (
        <View style={styles.orta}>
          <ActivityIndicator color={c.primary} />
        </View>
      ) : (
        <BosDurum ikon="baglanti" baslik="Bağlantı geçersiz" metin="Bağlantı eksik kopyalanmış olabilir." eylem="Akışa git" onEylem={() => router.replace('/akis' as Href)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
