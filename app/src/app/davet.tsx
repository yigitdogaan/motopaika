import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { Bolum, EkranBasligi } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { QrKod } from '@/components/qr-kod';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { olay } from '@/lib/analitik';
import { davetOzeti, type DavetOzeti } from '@/lib/davet';
import { davetBaglantisi, davetKodu, davetMetni } from '@/lib/davet-baglanti';
import { hafifTitresim } from '@/lib/titresim';
import { zamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

/** Arkadaşını davet et: kişiye özel bağlantı, QR ve kod; davetle gelenler; yeni hesapta davet kodu girme. */
export default function Davet() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [ozet, setOzet] = useState<DavetOzeti | null>(null);
  const [hata, setHata] = useState(false);
  const [kopyalandi, setKopyalandi] = useState(false);
  const [kod, setKod] = useState('');

  const yukle = useCallback(async () => {
    const o = await davetOzeti().catch(() => null);
    setHata(!o);
    if (o) setOzet(o);
  }, []);
  // Davet kabul ekranından dönünce de güncellenir.
  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );

  const paylas = async () => {
    if (!ozet) return;
    const r = await Share.share({ message: davetMetni(ozet.kod) }).catch(() => null);
    if (r && r.action !== Share.dismissedAction) olay('davet_paylasildi', false);
  };
  const kopyala = async () => {
    if (!ozet) return;
    await Clipboard.setStringAsync(davetBaglantisi(ozet.kod));
    hafifTitresim();
    setKopyalandi(true);
    setTimeout(() => setKopyalandi(false), 2000);
  };
  const girilen = davetKodu(kod);

  return (
    <KeyboardAvoidingView style={[styles.ekran, { backgroundColor: c.bg }]} behavior="padding">
      <EkranBasligi baslik="Arkadaşını davet et" tur="kucuk" geri />
      {!ozet ? (
        hata ? (
          <BosDurum ikon="kisiEkle" baslik="Davet bağlantın açılamadı" metin="İnternet bağlantını kontrol edip tekrar dene." eylem="Tekrar dene" onEylem={yukle} />
        ) : (
          <ActivityIndicator color={c.primary} style={{ marginTop: 60 }} />
        )
      ) : (
        <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 28 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">Yolda yalnız kalma</Text>
          <Text style={[styles.metin, { color: c.textMuted }]}>Sürüş arkadaşlarını Roteri’ye çağır. Bağlantını açıp kaydolunca sana haber veririz.</Text>

          <View style={[styles.kart, { backgroundColor: c.kart }]}>
            <QrKod metin={davetBaglantisi(ozet.kod)} boyut={176} erisimEtiketi="Davet bağlantının QR kodu" />
            <Text style={[styles.kodEtiket, { color: c.textMuted }]}>Davet kodun</Text>
            <Text style={[styles.kod, { color: c.primary }]} selectable accessibilityLabel={`Davet kodun: ${ozet.kod.split('').join(' ')}`}>
              {ozet.kod}
            </Text>
          </View>
          <Dugme etiket="Daveti paylaş" ikon="paylas" boy="buyuk" onPress={paylas} />
          <Dugme etiket={kopyalandi ? 'Kopyalandı' : 'Bağlantıyı kopyala'} ikon={kopyalandi ? 'tik' : 'kopyala'} tur="koyu" boy="buyuk" onPress={kopyala} />

          {ozet.kodGirilebilir ? (
            <View style={[styles.gir, { backgroundColor: c.kart }]}>
              <Text style={[styles.girBaslik, { color: c.text }]}>Seni bir arkadaşın mı davet etti?</Text>
              <View style={styles.girSatir}>
                <TextInput
                  value={kod}
                  onChangeText={(t) => setKod(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  placeholder="Davet kodu"
                  placeholderTextColor="#7A7A7A"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={6}
                  accessibilityLabel="Davet kodu"
                  style={[styles.girdi, { color: c.text, backgroundColor: c.kartIc }, kod ? styles.girdiDolu : null]}
                />
                <Dugme etiket="Devam" pasif={!girilen} onPress={() => girilen && router.push(`/d/${girilen}` as Href)} />
              </View>
            </View>
          ) : null}

          <Bolum baslik={ozet.sayi ? `Davetinle gelenler · ${ozet.sayi}` : 'Davetinle gelenler'} style={{ marginTop: 14, marginBottom: 0 }} />
          {ozet.katilanlar.length ? (
            <View style={[styles.liste, { backgroundColor: c.kart }]}>
              {ozet.katilanlar.map((k, i) => (
                <Pressable
                  key={k.id}
                  onPress={() => router.push({ pathname: '/profil/[id]', params: { id: k.id } } as unknown as Href)}
                  accessibilityRole="button"
                  accessibilityLabel={`${k.ad} profili`}
                  style={({ pressed }) => [styles.satir, i > 0 && { borderTopWidth: 1, borderTopColor: c.ayirac }, pressed && { opacity: 0.7 }]}>
                  <Avatar name={k.ad} uri={k.avatarUrl} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>{k.ad}</Text>
                    <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>{`@${k.kullanici} · ${zamanYazi(k.zaman)}`}</Text>
                  </View>
                  <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={[styles.bos, { color: c.textMuted }]}>Henüz gelen yok. Bağlantını sürüş gruplarında paylaşarak başlayabilirsin.</Text>
          )}
          {ozet.davetEden ? <Text style={[styles.bos, { color: c.textMuted }]}>{`Seni ${ozet.davetEden.ad} davet etti.`}</Text> : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  baslik: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  metin: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginBottom: 6, paddingHorizontal: 12 },
  kart: { borderRadius: 24, alignItems: 'center', paddingTop: 22, paddingBottom: 16, marginBottom: 4 },
  kodEtiket: { fontSize: 13, marginTop: 14 },
  kod: { fontSize: 30, fontWeight: '800', letterSpacing: 5, paddingLeft: 5 },
  gir: { borderRadius: 20, padding: 14, gap: 10, marginTop: 8 },
  girBaslik: { fontSize: 14.5, fontWeight: '700' },
  girSatir: { flexDirection: 'row', gap: 8 },
  girdi: { flex: 1, minWidth: 0, height: 46, borderRadius: 14, paddingHorizontal: 14, fontSize: 16 },
  girdiDolu: { fontWeight: '800', letterSpacing: 3 },
  liste: { borderRadius: 20, paddingHorizontal: 14 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  ad: { fontSize: 15, fontWeight: '700' },
  alt: { fontSize: 13, marginTop: 1 },
  bos: { fontSize: 14, lineHeight: 20, textAlign: 'center', paddingHorizontal: 20, paddingVertical: 8 },
});
