import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { Dugme } from '@/components/yol-ui';
import { useOturum } from '@/lib/oturum';
import { hesabiSil } from '@/lib/sifre';
import { yasOnayiOku, yasOnayla } from '@/lib/yas-onayi';
import { useTheme } from '@/theme';

/**
 * 18 yaş onayı: giriş yapan herkese bir kez sorulur, yanıtlanmadan uygulama kullanılamaz.
 * "Hayır" diyen hesabını silebilir ya da çıkış yapabilir; bu yanıt hiçbir yere kaydedilmez.
 */
export function YasKapisi() {
  const { kullanici } = useOturum();
  const uid = kullanici?.id;
  return uid ? <Kapi key={uid} uid={uid} /> : null;
}

function Kapi({ uid }: { uid: string }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { cikisYap } = useOturum();
  const [durum, setDurum] = useState<'bakiliyor' | 'soru' | 'kucuk' | 'gec'>('bakiliyor');
  const [mesgul, setMesgul] = useState(false);
  const [silAcik, setSilAcik] = useState(false);

  useEffect(() => {
    let iptal = false;
    yasOnayiOku(uid).then((r) => {
      if (!iptal) setDurum(r === 'yok' ? 'soru' : 'gec');
    });
    return () => {
      iptal = true;
    };
  }, [uid]);

  // Android geri tuşu soruyu atlatmasın.
  const acik = durum !== 'gec';
  useEffect(() => {
    if (!acik) return;
    const abone = BackHandler.addEventListener('hardwareBackPress', () => {
      setDurum((d) => (d === 'kucuk' ? 'soru' : d));
      return true;
    });
    return () => abone.remove();
  }, [acik]);

  if (!acik) return null;

  const onayla = async () => {
    setMesgul(true);
    const tamam = await yasOnayla(uid);
    setMesgul(false);
    if (tamam) setDurum('gec');
    else Alert.alert('Kaydedilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
  };
  const sil = async () => {
    setSilAcik(false);
    setMesgul(true);
    const hata = await hesabiSil();
    setMesgul(false);
    if (hata) Alert.alert('Hesap silinemedi', hata);
  };

  if (durum === 'bakiliyor') {
    return (
      <View style={[styles.kap, styles.orta, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }
  const kucuk = durum === 'kucuk';
  return (
    <View style={[styles.kap, { backgroundColor: c.bg }]} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={[styles.icerik, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.yazilar}>
          <View style={[styles.simge, { backgroundColor: `${c.primary}1F` }]}>
            {kucuk ? <Ikon ad="kalkan" boyut={30} renk={c.primary} /> : <Text style={[styles.on8, { color: c.primary }]}>18+</Text>}
          </View>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            {kucuk ? 'Roteri 18 yaş ve üzeri için' : '18 yaşında ya da daha büyük müsün?'}
          </Text>
          <Text style={[styles.metin, { color: c.textMuted }]}>
            {kucuk
              ? 'İlgin için teşekkürler. Roteri’yi şu an kullanamazsın. Hesabını silersen profilin ve paylaştıkların kalıcı olarak kaldırılır.'
              : 'Roteri yalnızca 18 yaş ve üzeri sürücüler içindir. Doğum tarihini sormuyoruz; yalnızca onayını kaydediyoruz. Bu soru bir kez çıkar.'}
          </Text>
        </View>
        <View style={styles.dugmeler}>
          {kucuk ? (
            <>
              <Dugme etiket="Hesabımı sil" tur="kirmizi" boy="buyuk" yukleniyor={mesgul} onPress={() => setSilAcik(true)} />
              <Dugme etiket="Çıkış yap" tur="koyu" boy="buyuk" pasif={mesgul} onPress={cikisYap} />
              <Dugme etiket="Geri dön" tur="koyu" boy="buyuk" pasif={mesgul} onPress={() => setDurum('soru')} />
            </>
          ) : (
            <>
              <Dugme etiket="Evet, onaylıyorum" boy="buyuk" yukleniyor={mesgul} onPress={onayla} />
              <Dugme etiket="Hayır" tur="koyu" boy="buyuk" pasif={mesgul} onPress={() => setDurum('kucuk')} />
            </>
          )}
        </View>
      </ScrollView>
      <OnayKutusu
        gorunur={silAcik}
        baslik="Hesabın silinsin mi?"
        mesaj="Profilin, gönderilerin, yorumların, mesajların ve motorların kalıcı olarak silinir. Bu işlem geri alınamaz."
        onayEtiketi="Hesabımı sil"
        ikon="cop"
        tehlikeli
        onOnay={sil}
        onKapat={() => setSilAcik(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { ...StyleSheet.absoluteFill, zIndex: 10 },
  orta: { alignItems: 'center', justifyContent: 'center' },
  icerik: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24, gap: 32 },
  yazilar: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  simge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  on8: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  baslik: { fontSize: 25, lineHeight: 31, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 },
  metin: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 12, maxWidth: 330 },
  dugmeler: { gap: 10 },
});
