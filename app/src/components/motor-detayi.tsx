import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { MOTOR_FOTO_MAKS, motorFotoEkle, motorFotoSil, motorKapakYap, type GarajMotor, type MotorFoto } from '@/lib/profil';
import { radius, spacing, useTheme } from '@/theme';

const ARALIK = 6;

/**
 * Motorun fotoğrafları: üstte kaydırmalı büyük görünüm, altında küçük resim ızgarası.
 * Sahibi için ızgaranın ilk kutusu "+": dokununca kamera/galeri menüsü açılır. Fotoğrafa uzun basınca kapak yap / sil.
 */
export function MotorDetayi({
  motor,
  benim,
  uid,
  onKapat,
  onDegisti,
}: {
  motor: GarajMotor | null;
  benim: boolean;
  uid?: string;
  onKapat: () => void;
  onDegisti: () => void | Promise<void>;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const liste = useRef<FlatList>(null);
  const [aktif, setAktif] = useState(0);
  const [mesgul, setMesgul] = useState(false);
  const [silHedef, setSilHedef] = useState<MotorFoto | null>(null);
  const [menuAcik, setMenuAcik] = useState(false);
  // Yüklenmekte olan fotoğrafların yerel adresleri; ızgarada dönen göstergeyle görünür.
  const [bekleyen, setBekleyen] = useState<string[]>([]);

  const fotolar = motor?.fotolar ?? [];
  const toplam = fotolar.length + bekleyen.length;
  const kutu = Math.floor((width - spacing.lg * 2 - ARALIK * 2) / 3);

  useEffect(() => {
    if (aktif > Math.max(fotolar.length - 1, 0)) setAktif(Math.max(fotolar.length - 1, 0));
  }, [fotolar.length, aktif]);
  useEffect(() => {
    if (motor) setAktif(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motor?.id]);

  const kaydirildi = (e: NativeSyntheticEvent<NativeScrollEvent>) => setAktif(Math.round(e.nativeEvent.contentOffset.x / width));
  const gotur = (i: number) => {
    setAktif(i);
    liste.current?.scrollToOffset({ offset: i * width, animated: true });
  };

  const yukle = async (uriler: string[]) => {
    if (!motor || !uid || !uriler.length) return;
    setMesgul(true);
    setBekleyen(uriler);
    let hata: string | null = null;
    for (const uri of uriler) {
      hata = await motorFotoEkle(uid, motor.id, uri);
      setBekleyen((o) => o.filter((u) => u !== uri));
      if (hata) break;
      await onDegisti();
    }
    setBekleyen([]);
    setMesgul(false);
    if (hata) Alert.alert('Fotoğraf eklenemedi', hata);
  };

  const galeridenSec = async () => {
    const kalan = MOTOR_FOTO_MAKS - toplam;
    if (kalan <= 0) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true, selectionLimit: kalan });
    if (!r.canceled) await yukle(r.assets.slice(0, kalan).map((a) => a.uri));
  };

  const kameradanCek = async () => {
    if (MOTOR_FOTO_MAKS - toplam <= 0) return;
    const izin = await ImagePicker.requestCameraPermissionsAsync();
    if (!izin.granted) {
      Alert.alert('Kamera izni gerekli', 'Fotoğraf çekmek için telefon ayarlarından Roteri’ye kamera izni ver.');
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled) await yukle(r.assets.map((a) => a.uri));
  };

  // Menü kapanma animasyonu bitmeden seçici açılırsa iOS bazen açmıyor; kısa bekleme.
  const menudenSec = (islem: () => Promise<void>) => {
    setMenuAcik(false);
    setTimeout(islem, 350);
  };

  const kapakYap = async (f: MotorFoto) => {
    if (!motor) return;
    setMesgul(true);
    const ok = await motorKapakYap(motor.id, f.id);
    if (ok) {
      await onDegisti();
      gotur(0);
    }
    setMesgul(false);
  };

  const sil = async () => {
    const f = silHedef;
    setSilHedef(null);
    if (!f) return;
    setMesgul(true);
    const ok = await motorFotoSil(f);
    if (ok) await onDegisti();
    else Alert.alert('Silinemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    setMesgul(false);
  };

  const fotoMenusu = (f: MotorFoto, i: number) => {
    if (!benim || mesgul) return;
    Alert.alert(i === 0 ? 'Kapak fotoğrafı' : 'Fotoğraf', undefined, [
      ...(i > 0 ? [{ text: 'Kapak yap', onPress: () => kapakYap(f) }] : []),
      { text: 'Sil', style: 'destructive' as const, onPress: () => setSilHedef(f) },
      { text: 'Vazgeç', style: 'cancel' as const },
    ]);
  };

  return (
    <Modal visible={!!motor} animationType="slide" onRequestClose={onKapat}>
      <View style={[styles.ekran, { backgroundColor: c.bg, paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.ust}>
          <View style={styles.baslikKap}>
            <Text style={[styles.baslik, { color: c.text }]} numberOfLines={1}>
              {motor ? `${motor.marka} ${motor.model}` : ''}
            </Text>
            <Text style={[styles.alt, { color: c.textMuted }]}>{[motor?.yil, motor?.lakap ? `“${motor.lakap}”` : null].filter(Boolean).join('  •  ') || 'Yıl belirtilmedi'}</Text>
          </View>
          <Pressable onPress={onKapat} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={[styles.kapat, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Ikon ad="kapat" boyut={18} renk={c.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xl }} showsVerticalScrollIndicator={false}>
          {fotolar.length > 0 ? (
            <>
              <FlatList
                ref={liste}
                data={fotolar}
                keyExtractor={(f) => f.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={kaydirildi}
                style={styles.galeri}
                renderItem={({ item, index }) => (
                  <View style={{ width, paddingHorizontal: spacing.lg }}>
                    <Image source={{ uri: item.url }} style={[styles.foto, { backgroundColor: c.surface }]} contentFit="cover" accessibilityLabel="Motor fotoğrafı" />
                    {index === 0 ? (
                      <View style={[styles.kapakEtiket, { backgroundColor: c.primary }]}>
                        <Text style={[styles.kapakYazi, { color: c.onPrimary }]}>KAPAK</Text>
                      </View>
                    ) : null}
                  </View>
                )}
              />
              <Text style={[styles.sayac, { color: c.textMuted }]}>
                {aktif + 1} / {fotolar.length}
              </Text>
            </>
          ) : (
            <View style={[styles.bos, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Ikon ad="motor" boyut={48} renk={c.primary} />
              <Text style={[styles.bosYazi, { color: c.textMuted }]}>{benim ? 'Henüz fotoğraf yok. Aşağıdaki + kutusundan ilk fotoğrafı ekle.' : 'Bu motorun fotoğrafı yok.'}</Text>
            </View>
          )}

          <View style={styles.izgaraBaslik}>
            <Text style={[styles.izgaraYazi, { color: c.text }]}>
              Fotoğraflar <Text style={{ color: c.textMuted, fontWeight: '600' }}>{toplam}/{MOTOR_FOTO_MAKS}</Text>
            </Text>
          </View>
          <View style={styles.izgara}>
            {benim && toplam < MOTOR_FOTO_MAKS ? (
              <Pressable
                onPress={() => setMenuAcik(true)}
                disabled={mesgul}
                accessibilityRole="button"
                accessibilityLabel="Fotoğraf ekle"
                style={[styles.kutu, styles.ekleKutu, { width: kutu, height: kutu, borderColor: c.primary, opacity: mesgul ? 0.5 : 1 }]}>
                <Ikon ad="arti" boyut={26} renk={c.primary} />
                <Text style={[styles.ekleYazi, { color: c.primary }]}>Ekle</Text>
              </Pressable>
            ) : null}
            {fotolar.map((f, i) => (
              <Pressable
                key={f.id}
                onPress={() => gotur(i)}
                onLongPress={() => fotoMenusu(f, i)}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}. fotoğraf${i === 0 ? ', kapak' : ''}`}
                style={[styles.kutu, { width: kutu, height: kutu, borderColor: i === aktif ? c.primary : 'transparent', borderWidth: 2 }]}>
                <Image source={{ uri: f.url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                {i === 0 ? (
                  <View style={[styles.mini, { backgroundColor: c.primary }]}>
                    <Text style={[styles.miniYazi, { color: c.onPrimary }]}>KAPAK</Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
            {bekleyen.map((u) => (
              <View key={u} style={[styles.kutu, { width: kutu, height: kutu }]}>
                <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View style={styles.yukleniyor}>
                  <ActivityIndicator color={c.primary} />
                </View>
              </View>
            ))}
          </View>
          {benim && fotolar.length > 0 ? <Text style={[styles.ipucu, { color: c.textMuted }]}>Fotoğrafa uzun bas: kapak yap ya da sil.</Text> : null}
        </ScrollView>
      </View>

      {/* Alttan açılan ekleme menüsü */}
      <Modal visible={menuAcik} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setMenuAcik(false)}>
        <View style={styles.menuKap}>
          <Pressable style={styles.perde} onPress={() => setMenuAcik(false)} accessibilityLabel="Kapat" />
          <View style={[styles.menu, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
            <View style={[styles.tutamac, { backgroundColor: c.border }]} />
            <Text style={[styles.menuBaslik, { color: c.text }]}>Fotoğraf ekle</Text>
            <Pressable onPress={() => menudenSec(kameradanCek)} accessibilityRole="button" style={[styles.menuSatir, { borderTopColor: c.border }]}>
              <Ikon ad="foto" boyut={20} renk={c.primary} />
              <Text style={[styles.menuYazi, { color: c.text }]}>Fotoğraf çek</Text>
            </Pressable>
            <Pressable onPress={() => menudenSec(galeridenSec)} accessibilityRole="button" style={[styles.menuSatir, { borderTopColor: c.border }]}>
              <Ikon ad="izgara" boyut={20} renk={c.primary} />
              <Text style={[styles.menuYazi, { color: c.text }]}>Galeriden seç</Text>
              <Text style={[styles.menuAlt, { color: c.textMuted }]}>en fazla {MOTOR_FOTO_MAKS - toplam}</Text>
            </Pressable>
            <Pressable onPress={() => setMenuAcik(false)} accessibilityRole="button" style={[styles.menuSatir, { borderTopColor: c.border, justifyContent: 'center' }]}>
              <Text style={[styles.menuYazi, { color: c.textMuted }]}>Vazgeç</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <OnayKutusu
        gorunur={!!silHedef}
        ikon="sil"
        tehlikeli
        baslik="Fotoğrafı sil"
        mesaj="Bu fotoğraf motorundan kalıcı olarak kaldırılacak."
        onayEtiketi="Sil"
        onOnay={sil}
        onKapat={() => setSilHedef(null)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  baslikKap: { flex: 1, gap: 2 },
  baslik: { fontSize: 22, fontWeight: '900' },
  alt: { fontSize: 13.5 },
  kapat: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  galeri: { flexGrow: 0 },
  foto: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg },
  kapakEtiket: { position: 'absolute', left: spacing.lg + spacing.md, top: spacing.md, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 3 },
  kapakYazi: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  sayac: { textAlign: 'center', marginTop: spacing.sm, fontSize: 13, fontWeight: '700' },
  bos: { marginHorizontal: spacing.lg, aspectRatio: 4 / 3, borderRadius: radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  bosYazi: { fontSize: 14, textAlign: 'center' },
  izgaraBaslik: { paddingHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.sm },
  izgaraYazi: { fontSize: 16, fontWeight: '800' },
  izgara: { flexDirection: 'row', flexWrap: 'wrap', gap: ARALIK, paddingHorizontal: spacing.lg },
  kutu: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  ekleKutu: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: 'transparent' },
  ekleYazi: { fontSize: 12.5, fontWeight: '800' },
  mini: { position: 'absolute', left: 5, top: 5, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  miniYazi: { fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  yukleniyor: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  ipucu: { textAlign: 'center', fontSize: 12.5, marginTop: spacing.md },
  menuKap: { flex: 1, justifyContent: 'flex-end' },
  perde: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  menu: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  tutamac: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: spacing.md },
  menuBaslik: { fontSize: 17, fontWeight: '800', marginBottom: spacing.sm },
  menuSatir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth },
  menuYazi: { fontSize: 16, fontWeight: '700' },
  menuAlt: { marginLeft: 'auto', fontSize: 13 },
});
