import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EylemMenusu } from '@/components/ekran';
import { FotoGoruntuleyici } from '@/components/foto-galerisi';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { Perde } from '@/components/zemin';
import type { GarajMotor } from '@/lib/profil';
import { kmYazi } from '@/lib/rozetler';
import { useTheme } from '@/theme';

/** Garajdaki tek motorun sayfası: vitrin gibi büyük fotoğraf, lakap ve model, yıl / km / fotoğraf sayısı, küçük resimler ve sahibi. */
export function MotorSayfasi({
  motor,
  ana,
  sahip,
  benim,
  onKapat,
  onDuzenle,
}: {
  motor: GarajMotor | null;
  ana: boolean;
  sahip: { ad: string; avatarUrl?: string };
  benim: boolean;
  onKapat: () => void;
  onDuzenle: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [aktif, setAktif] = useState(0);
  const [tam, setTam] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const liste = useRef<FlatList<string>>(null);
  const fotolar = (motor?.fotolar ?? []).map((f) => f.url);
  const yuk = Math.round(height * 0.56);
  useEffect(() => {
    setAktif(0);
  }, [motor?.id]);
  const git = (i: number) => {
    setAktif(i);
    liste.current?.scrollToOffset({ offset: i * width, animated: true });
  };
  const km = kmYazi(motor?.km);
  const cipler: { ikon: IkonAdi; yazi: string }[] = [
    ...(motor?.yil ? [{ ikon: 'takvim' as IkonAdi, yazi: String(motor.yil) }] : []),
    ...(km ? [{ ikon: 'hiz' as IkonAdi, yazi: km }] : []),
    ...(fotolar.length ? [{ ikon: 'galeri' as IkonAdi, yazi: `${fotolar.length} fotoğraf` }] : []),
  ];

  return (
    <Modal visible={!!motor} animationType="slide" presentationStyle="fullScreen" onRequestClose={onKapat} statusBarTranslucent>
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <View style={{ height: yuk }}>
            {fotolar.length ? (
              <FlatList
                ref={liste}
                data={fotolar}
                horizontal
                pagingEnabled
                keyExtractor={(u) => u}
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => setAktif(Math.round(e.nativeEvent.contentOffset.x / width))}
                renderItem={({ item, index }) => (
                  <Pressable onPress={() => setTam(index)} accessibilityRole="imagebutton" accessibilityLabel="Fotoğrafı büyüt">
                    <Image source={{ uri: item }} style={{ width, height: yuk }} contentFit="cover" transition={150} />
                  </Pressable>
                )}
              />
            ) : (
              <View style={[styles.bos, { backgroundColor: c.kart }]}>
                <Ikon ad="motor" boyut={72} renk="#3A3A3A" />
              </View>
            )}
            <Perde renk={c.bg} ust />
            <View style={[styles.ustSatir, { top: insets.top + 6 }]}>
              <Pressable onPress={onKapat} hitSlop={8} accessibilityRole="button" accessibilityLabel="Geri" style={styles.cam}>
                <Ikon ad="geriOk" boyut={24} renk="#FFFFFF" />
              </Pressable>
              {benim ? (
                <Pressable onPress={() => setMenu(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Seçenekler" style={styles.cam}>
                  <Ikon ad="ucNokta" boyut={22} renk="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
            <View style={styles.yazi} pointerEvents="none">
              {motor?.lakap ? <Text style={[styles.lakap, { color: c.primary }]}>{`“${motor.lakap.toLocaleUpperCase('tr')}”`}</Text> : null}
              <Text style={[styles.model, { color: c.text }]} numberOfLines={2}>
                {motor ? `${motor.marka} ${motor.model}` : ''}
              </Text>
            </View>
          </View>

          {cipler.length ? (
            <View style={styles.cipler}>
              {cipler.map((x) => (
                <View key={x.yazi} style={[styles.cip, { backgroundColor: c.kart }]}>
                  <Ikon ad={x.ikon} boyut={15} renk={c.textMuted} />
                  <Text style={[styles.cipYazi, { color: c.text }]}>{x.yazi}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {fotolar.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kucukler}>
              {fotolar.map((u, i) => (
                <Pressable key={u} onPress={() => git(i)} accessibilityRole="button" accessibilityLabel={`Fotoğraf ${i + 1}`} style={[styles.kucuk, { borderColor: i === aktif ? c.primary : 'transparent' }]}>
                  <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" />
                </Pressable>
              ))}
            </ScrollView>
          ) : benim && !fotolar.length ? (
            <View style={{ paddingHorizontal: 18, marginTop: 14 }}>
              <Dugme etiket="Fotoğraf ekle" ikon="fotoEkle" tur="koyu" onPress={onDuzenle} />
            </View>
          ) : null}

          <View style={[styles.sahip, { backgroundColor: c.kart }]}>
            <Avatar name={sahip.ad} uri={sahip.avatarUrl} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.sahipAd, { color: c.text }]} numberOfLines={1}>
                {sahip.ad}
              </Text>
              <Text style={[styles.sahipAlt, { color: c.textMuted }]}>{ana ? 'Ana motoru · ★' : 'Garajında'}</Text>
            </View>
            <Dugme etiket="Garaja dön" tur="koyu" boy="kucuk" onPress={onKapat} />
          </View>
        </ScrollView>
        <FotoGoruntuleyici adresler={fotolar} baslangic={tam} sahip={{ ad: sahip.ad, avatarUrl: sahip.avatarUrl, alt: motor ? `${motor.marka} ${motor.model}` : undefined }} onKapat={() => setTam(null)} />
        <EylemMenusu
          gorunur={menu}
          onKapat={() => setMenu(false)}
          baslik={motor ? `${motor.marka} ${motor.model}` : ''}
          satirlar={[
            { ikon: 'kalem', ad: 'Düzenle', onPress: onDuzenle },
            { ikon: 'fotoEkle', ad: 'Fotoğraf ekle', onPress: onDuzenle },
          ]}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  bos: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ustSatir: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  cam: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.42)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  yazi: { position: 'absolute', left: 20, right: 20, bottom: 6 },
  lakap: { fontSize: 12.5, fontWeight: '800', letterSpacing: 1.6 },
  model: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, marginTop: 2 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, marginTop: 12 },
  cip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 11, borderRadius: 10 },
  cipYazi: { fontSize: 13.5, fontWeight: '600' },
  kucukler: { gap: 8, paddingHorizontal: 20, marginTop: 16 },
  kucuk: { width: 84, height: 84, borderRadius: 14, overflow: 'hidden', borderWidth: 2.5 },
  sahip: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginTop: 18, padding: 12, borderRadius: 18 },
  sahipAd: { fontSize: 15, fontWeight: '700' },
  sahipAlt: { fontSize: 12.5, marginTop: 1 },
});
