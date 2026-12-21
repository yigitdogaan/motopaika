import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bolum, EkranBasligi, EtiketliAlan } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { Dugme } from '@/components/yol-ui';
import { ZenginMetin } from '@/components/zengin-metin';
import { duyuruGonder, duyuruListesi, useDuyuruYetkisi, type GonderilenDuyuru } from '@/lib/duyuru';
import { useTheme } from '@/theme';

const BASLIK_MAKS = 60;
const METIN_MAKS = 300;

const zamanYazi = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Yönetimin tüm kullanıcılara gönderdiği genel duyuru: başlık ve mesaj yazılır, önizleme görünür, onaydan sonra herkese bildirim gider. */
export default function Duyuru() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const yetkili = useDuyuruYetkisi();
  const [baslik, setBaslik] = useState('');
  const [metin, setMetin] = useState('');
  const [onay, setOnay] = useState(false);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [gecmis, setGecmis] = useState<GonderilenDuyuru[] | null>(null);

  const yukle = () => duyuruListesi().then(setGecmis).catch(() => setGecmis([]));
  useEffect(() => {
    if (yetkili) yukle();
  }, [yetkili]);

  const hazir = baslik.trim().length > 0 && metin.trim().length > 0;

  const gonder = async () => {
    setOnay(false);
    setGonderiliyor(true);
    const sonuc = await duyuruGonder(baslik, metin);
    setGonderiliyor(false);
    if (sonuc.hata) return Alert.alert('Duyuru gönderilemedi', sonuc.hata);
    setBaslik('');
    setMetin('');
    Alert.alert('Duyuru gönderildi', `${sonuc.sayi ?? 0} kullanıcıya bildirim olarak iletildi.`);
    yukle();
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Genel duyuru" tur="kucuk" geri />
      <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!yetkili ? (
          <Text style={[styles.not, { color: c.textMuted }]}>Genel duyuru göndermek için yönetici yetkisi gerekir.</Text>
        ) : (
          <>
            <Text style={[styles.not, { color: c.textMuted }]}>Yazdığın mesaj tüm kullanıcılara bildirim olarak gider. Yeni sürüm, bakım ya da önemli haberler için kullan.</Text>
            <EtiketliAlan etiket="Başlık" value={baslik} onChangeText={setBaslik} maxLength={BASLIK_MAKS} placeholder="Örn. Roteri 1.2 yayında" returnKeyType="next" />
            <EtiketliAlan etiket="Mesaj" value={metin} onChangeText={setMetin} maxLength={METIN_MAKS} multiline placeholder="Kullanıcıların göreceği kısa metin" style={{ marginTop: 10 }} />
            <Text style={[styles.sayac, { color: c.textMuted }]}>{`${metin.length}/${METIN_MAKS}`}</Text>

            <Bolum baslik="Önizleme" style={{ marginTop: 14 }} />
            <View style={[styles.onizleme, { backgroundColor: c.kart }]}>
              <View style={[styles.onSimge, { backgroundColor: `${c.primary}1F` }]}>
                <Ikon ad="korna" dolu boyut={20} renk={c.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.onBaslik, { color: c.text }]}>{baslik.trim() || 'Başlık'}</Text>
                <Text style={[styles.onMetin, { color: c.textMuted }]}>{metin.trim() || 'Mesajın burada görünür.'}</Text>
              </View>
            </View>

            <Dugme etiket="Tüm kullanıcılara gönder" boy="buyuk" ikon="korna" pasif={!hazir} yukleniyor={gonderiliyor} onPress={() => setOnay(true)} style={{ marginTop: 18 }} />

            <Bolum baslik="Son duyurular" style={{ marginTop: 26 }} />
            {gecmis === null ? null : gecmis.length === 0 ? (
              <Text style={[styles.not, { color: c.textMuted }]}>Henüz duyuru gönderilmedi.</Text>
            ) : (
              gecmis.map((d) => (
                <View key={d.id} style={[styles.gecmis, { backgroundColor: c.kart }]}>
                  <Text style={[styles.onBaslik, { color: c.text }]}>{d.baslik}</Text>
                  <ZenginMetin metin={d.metin} style={[styles.onMetin, { color: c.textMuted }]} etiketsiz />
                  <Text style={[styles.alt, { color: c.textMuted }]}>{`${zamanYazi(d.zaman)} · ${d.sayi} kişi${d.gonderen ? ` · ${d.gonderen}` : ''}`}</Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
      <OnayKutusu
        gorunur={onay}
        ikon="korna"
        baslik="Duyuru gönderilsin mi?"
        mesaj="Bu mesaj tüm kullanıcılara bildirim olarak gider ve geri alınamaz."
        onayEtiketi="Gönder"
        onOnay={gonder}
        onKapat={() => setOnay(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 8 },
  not: { fontSize: 14, lineHeight: 20, marginBottom: 14, marginHorizontal: 2 },
  sayac: { fontSize: 12, alignSelf: 'flex-end', marginTop: 6, marginRight: 4 },
  onizleme: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, alignItems: 'flex-start' },
  onSimge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  onBaslik: { fontSize: 15, fontWeight: '800' },
  onMetin: { fontSize: 14, lineHeight: 20, marginTop: 3 },
  gecmis: { padding: 14, borderRadius: 16, marginBottom: 10 },
  alt: { fontSize: 12, marginTop: 8 },
});
