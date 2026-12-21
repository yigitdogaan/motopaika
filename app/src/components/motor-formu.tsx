import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Anahtar, EkranBasligi, EtiketliAlan, EylemMenusu } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { Dugme } from '@/components/yol-ui';
import {
  anaMotorYap, MOTOR_FOTO_MAKS, motorEkleIdli, motorFotoEkle, motorFotoSil, motorGuncelleDb, motorKapakYap, motorSilDb,
  type GarajMotor, type MotorFoto,
} from '@/lib/profil';
import { kmCoz } from '@/lib/rozetler';
import { useTheme } from '@/theme';

type Foto = { tur: 'kayitli'; f: MotorFoto } | { tur: 'yeni'; uri: string };

/** Motor ekle / düzenle: önce fotoğraflar (ilki kapak), sonra marka, model, yıl, km, lakap ve “Ana motorum”. */
export function MotorFormu({
  gorunur,
  motor,
  motorlar,
  uid,
  onKapat,
  onDegisti,
}: {
  gorunur: boolean;
  /** null: yeni motor. */
  motor: GarajMotor | null;
  motorlar: GarajMotor[];
  uid: string;
  onKapat: () => void;
  onDegisti: () => void | Promise<void>;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [marka, setMarka] = useState('');
  const [model, setModel] = useState('');
  const [yil, setYil] = useState('');
  const [km, setKm] = useState('');
  const [lakap, setLakap] = useState('');
  const [ana, setAna] = useState(false);
  const [fotolar, setFotolar] = useState<Foto[]>([]);
  const [kaydediyor, setKaydediyor] = useState(false);
  const [silAcik, setSilAcik] = useState(false);
  const [fotoMenu, setFotoMenu] = useState<Foto | null>(null);
  const ilkAna = motorlar[0]?.id;

  useEffect(() => {
    if (!gorunur) return;
    setMarka(motor?.marka ?? '');
    setModel(motor?.model ?? '');
    setYil(motor?.yil ? String(motor.yil) : '');
    setKm(motor?.km != null ? new Intl.NumberFormat('tr-TR').format(motor.km) : '');
    setLakap(motor?.lakap ?? '');
    setAna(motor ? motor.id === ilkAna : motorlar.length === 0);
    setFotolar((motor?.fotolar ?? []).map((f) => ({ tur: 'kayitli', f })));
    setKaydediyor(false);
  }, [gorunur, motor, ilkAna, motorlar.length]);

  const fotoEkle = async () => {
    const kalan = MOTOR_FOTO_MAKS - fotolar.length;
    if (kalan <= 0) return Alert.alert('En çok 8 fotoğraf', 'Yeni fotoğraf için önce birini kaldır.');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true, selectionLimit: kalan });
    if (r.canceled) return;
    setFotolar((o) => [...o, ...r.assets.slice(0, kalan).map((a) => ({ tur: 'yeni' as const, uri: a.uri }))]);
  };
  const kapakYap = async (f: Foto) => {
    setFotolar((o) => [f, ...o.filter((x) => x !== f)]);
    if (f.tur === 'kayitli' && motor) await motorKapakYap(motor.id, f.f.id);
  };
  const fotoKaldir = async (f: Foto) => {
    if (f.tur === 'kayitli') {
      if (!(await motorFotoSil(f.f))) return Alert.alert('Silinemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    }
    setFotolar((o) => o.filter((x) => x !== f));
  };

  const kaydet = async () => {
    const y = yil.trim() ? Number(yil) : null;
    if (y !== null && (!Number.isInteger(y) || y < 1950 || y > 2100)) return Alert.alert('Geçersiz yıl', 'Yılı 1950 ile 2100 arasında gir ya da boş bırak.');
    const k = kmCoz(km);
    if (k === undefined) return Alert.alert('Geçersiz kilometre', 'Kilometreyi rakamla ve en fazla 2.000.000 olarak gir ya da boş bırak.');
    setKaydediyor(true);
    const alanlar = { marka, model, yil: y, km: k, lakap };
    let motorId = motor?.id;
    if (motor) {
      const hata = await motorGuncelleDb(motor.id, alanlar);
      if (hata) {
        setKaydediyor(false);
        return Alert.alert('Kaydedilemedi', hata);
      }
    } else {
      const r = await motorEkleIdli(uid, alanlar);
      if (!r.id) {
        setKaydediyor(false);
        return Alert.alert('Motor eklenemedi', r.hata ?? 'Bir sorun oluştu.');
      }
      motorId = r.id;
    }
    // Yeni seçilen fotoğraflar sırayla yüklenir; ilki kapak olduysa kapak yapılır.
    let fotoHata: string | null = null;
    for (const f of fotolar) {
      if (f.tur !== 'yeni' || !motorId) continue;
      fotoHata = await motorFotoEkle(uid, motorId, f.uri);
      if (fotoHata) break;
    }
    if (motorId && ana && motorId !== ilkAna && motorlar.length > 0) await anaMotorYap(motorId, motorlar);
    await onDegisti();
    setKaydediyor(false);
    if (fotoHata) Alert.alert('Bazı fotoğraflar yüklenemedi', fotoHata);
    onKapat();
  };

  const sil = async () => {
    setSilAcik(false);
    if (!motor) return;
    if (!(await motorSilDb(motor.id))) return Alert.alert('Silinemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    await onDegisti();
    onKapat();
  };

  return (
    <Modal visible={gorunur} animationType="slide" presentationStyle="fullScreen" onRequestClose={onKapat} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik={motor ? 'Motoru düzenle' : 'Motor ekle'} tur="kucuk" kapat={onKapat} />
        <ScrollView contentContainerStyle={styles.icerik} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fotolar}>
            {fotolar.map((f, i) => (
              <Pressable
                key={f.tur === 'kayitli' ? f.f.id : f.uri}
                onPress={() => setFotoMenu(f)}
                accessibilityRole="button"
                accessibilityLabel={`Fotoğraf ${i + 1}${i === 0 ? ', kapak' : ''}. Seçenekler`}
                style={[styles.foto, { backgroundColor: c.kart }]}>
                <Image source={{ uri: f.tur === 'kayitli' ? f.f.url : f.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                {i === 0 ? (
                  <View style={[styles.kapak, { backgroundColor: c.primary }]}>
                    <Text style={styles.kapakYazi}>Kapak</Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
            {fotolar.length < MOTOR_FOTO_MAKS ? (
              <Pressable onPress={fotoEkle} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle" style={[styles.foto, styles.ekle, { borderColor: '#3A3A3A' }]}>
                <Ikon ad="fotoEkle" boyut={26} renk={c.textMuted} />
                <Text style={[styles.ekleYazi, { color: c.textMuted }]}>Ekle</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          <Text style={[styles.not, { color: c.textMuted }]}>İlk fotoğraf kapak olur; fotoğrafa dokunup kapak yapabilir ya da kaldırabilirsin.</Text>

          <View style={styles.alanlar}>
            <EtiketliAlan etiket="Marka" value={marka} onChangeText={setMarka} placeholder="Yamaha" maxLength={30} autoCapitalize="words" />
            <EtiketliAlan etiket="Model" value={model} onChangeText={setModel} placeholder="XSR900" maxLength={40} />
            <View style={styles.ikili}>
              <EtiketliAlan etiket="Yıl" value={yil} onChangeText={setYil} placeholder="2021" keyboardType="number-pad" maxLength={4} style={{ flex: 1 }} />
              <EtiketliAlan etiket="Kilometre" value={km} onChangeText={setKm} placeholder="12.400" keyboardType="number-pad" maxLength={9} style={{ flex: 1 }} />
            </View>
            <EtiketliAlan etiket="Lakap · isteğe bağlı" value={lakap} onChangeText={setLakap} placeholder="Sarı" maxLength={30} />
            <View style={[styles.anaSatir, { backgroundColor: c.kart }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.anaBaslik, { color: c.text }]}>Ana motorum</Text>
                <Text style={[styles.anaAlt, { color: c.textMuted }]}>Profilin kapağında görünür</Text>
              </View>
              <Anahtar deger={ana} onDegis={setAna} etiket="Ana motorum" />
            </View>
          </View>

          {motor ? (
            <Pressable onPress={() => setSilAcik(true)} accessibilityRole="button" style={styles.sil}>
              <Ikon ad="cop" boyut={18} renk={c.kirmizi} />
              <Text style={[styles.silYazi, { color: c.kirmizi }]}>Motoru sil</Text>
            </Pressable>
          ) : null}
        </ScrollView>
        <View style={[styles.alt, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <Dugme etiket={motor ? 'Değişiklikleri kaydet' : 'Motoru ekle'} boy="buyuk" onPress={kaydet} pasif={!marka.trim() || !model.trim()} yukleniyor={kaydediyor} />
        </View>

        <EylemMenusu
          gorunur={!!fotoMenu}
          onKapat={() => setFotoMenu(null)}
          baslik="Fotoğraf"
          satirlar={
            fotoMenu
              ? [
                  ...(fotolar[0] !== fotoMenu ? [{ ikon: 'yildiz' as const, ad: 'Kapak yap', onPress: () => kapakYap(fotoMenu) }] : []),
                  { ikon: 'cop' as const, ad: 'Fotoğrafı kaldır', tehlikeli: true, onPress: () => fotoKaldir(fotoMenu) },
                ]
              : []
          }
        />
        <OnayKutusu
          gorunur={silAcik}
          ikon="cop"
          tehlikeli
          baslik="Motor silinsin mi?"
          mesaj={motor ? `${motor.marka} ${motor.model} ve fotoğrafları garajından kalıcı olarak silinir.` : ''}
          onayEtiketi="Sil"
          onOnay={sil}
          onKapat={() => setSilAcik(false)}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingBottom: 30 },
  fotolar: { gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  foto: { width: 112, height: 112, borderRadius: 14, overflow: 'hidden' },
  kapak: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  kapakYazi: { color: '#111111', fontSize: 11, fontWeight: '800' },
  ekle: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  ekleYazi: { fontSize: 13, fontWeight: '600' },
  not: { fontSize: 12.5, marginTop: 8, marginHorizontal: 18 },
  alanlar: { gap: 8, paddingHorizontal: 16, marginTop: 16 },
  ikili: { flexDirection: 'row', gap: 8 },
  anaSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 12 },
  anaBaslik: { fontSize: 15.5, fontWeight: '700' },
  anaAlt: { fontSize: 12.5, marginTop: 2 },
  sil: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 22, paddingVertical: 8 },
  silYazi: { fontSize: 15, fontWeight: '700' },
  alt: { paddingHorizontal: 16, paddingTop: 8 },
});
