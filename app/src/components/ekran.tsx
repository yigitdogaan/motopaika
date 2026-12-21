import { useRouter } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon, type IkonAdi } from '@/components/ikon';
import { useTheme } from '@/theme';

/**
 * Ekran başlığı (yeni tasarım).
 * - `buyuk`: solda büyük ekran adı (27/800), isteğe bağlı geri oku; sağda sade simgeler (Mesajlar, Bildirimler, Ayarlar, Lig...).
 * - `kucuk`: ortada 17/700 başlık, solda geri ya da kapat; sağda tek eylem (gönderi, sohbet, şikâyet detayı...).
 */
export function EkranBasligi({
  baslik,
  tur = 'buyuk',
  geri,
  kapat,
  sag,
  style,
}: {
  baslik: string;
  tur?: 'buyuk' | 'kucuk';
  /** true: router.back; fonksiyon: özel davranış. */
  geri?: boolean | (() => void);
  /** Solda ✕ (kapat) gösterir; davranışı geri ile aynı. */
  kapat?: boolean | (() => void);
  sag?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const eylem = geri ?? kapat;
  const git = () => (typeof eylem === 'function' ? eylem() : router.back());
  const sol = eylem ? (
    <Pressable onPress={git} hitSlop={10} accessibilityRole="button" accessibilityLabel={kapat ? 'Kapat' : 'Geri'} style={styles.sol}>
      <Ikon ad={kapat ? 'kapat' : 'geriOk'} boyut={kapat ? 24 : 28} renk={c.text} />
    </Pressable>
  ) : null;
  if (tur === 'kucuk') {
    return (
      <View style={[styles.kucuk, { paddingTop: insets.top }, style]}>
        <View style={styles.kucukYan}>{sol}</View>
        <Text style={[styles.kucukBaslik, { color: c.text }]} numberOfLines={1} accessibilityRole="header">
          {baslik}
        </Text>
        <View style={[styles.kucukYan, { alignItems: 'flex-end' }]}>{sag}</View>
      </View>
    );
  }
  return (
    <View style={[styles.buyuk, { paddingTop: insets.top, paddingLeft: eylem ? 10 : 20 }, style]}>
      {sol}
      <Text style={[styles.buyukBaslik, { color: c.text, marginLeft: eylem ? 2 : 0 }]} numberOfLines={1} accessibilityRole="header">
        {baslik}
      </Text>
      <View style={styles.sagSimge}>{sag}</View>
    </View>
  );
}

/** Başlıktaki çerçevesiz simge düğmesi (ara, zil, ⋯ ...). */
export function BaslikSimgesi({ ad, onPress, etiket, renk, rozet }: { ad: IkonAdi; onPress: () => void; etiket: string; renk?: string; rozet?: boolean }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={etiket} style={styles.simge}>
      <Ikon ad={ad} boyut={23} renk={renk ?? c.text} />
      {rozet ? <View style={[styles.nokta, { backgroundColor: c.danger, borderColor: c.bg }]} /> : null}
    </Pressable>
  );
}

/** Alt çizgili sekmeler. `esit`: sekmeler eşit genişlikte, çizgi ortada dar. */
export function AltCizgiSekmeler<T extends string>({
  sekmeler,
  secili,
  onSec,
  esit = false,
  aralik = 24,
  kenar = 20,
  noktasiz = false,
  style,
}: {
  sekmeler: { id: T; ad: string; sayi?: number | string; /** Seçiliyken alt çizginin rengi (yoksa vurgu rengi). */ renk?: string }[];
  secili: T;
  onSec: (id: T) => void;
  esit?: boolean;
  /** Sekmeler arası boşluk ve kenar payı (kaydırmalı düzende). */
  aralik?: number;
  kenar?: number;
  /** Sayı "Garaj 2" biçiminde (noktasız) yazılır. */
  noktasiz?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const icerik = sekmeler.map((s) => {
    const on = s.id === secili;
    return (
      <Pressable
        key={s.id}
        onPress={() => onSec(s.id)}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={s.sayi != null ? `${s.ad}, ${s.sayi}` : s.ad}
        style={[styles.sekme, esit && { flex: 1, alignItems: 'center' }]}>
        <Text style={[styles.sekmeYazi, { color: on ? c.text : c.textMuted }]} numberOfLines={1}>
          {s.ad}
          {s.sayi != null && s.sayi !== '' ? <Text style={{ color: on ? c.primary : c.textMuted, fontWeight: '700' }}>{noktasiz ? `  ${s.sayi}` : ` · ${s.sayi}`}</Text> : null}
        </Text>
        {on ? <View style={[styles.cizgi, { backgroundColor: s.renk ?? c.primary }, esit ? { left: '28%', right: '28%' } : { left: 0, right: 0 }]} /> : null}
      </Pressable>
    );
  });
  return (
    <View style={[styles.sekmeler, { borderBottomColor: c.ayirac }, style]} accessibilityRole="tablist">
      {esit ? icerik : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: kenar, gap: aralik }}>
          {icerik}
        </ScrollView>
      )}
    </View>
  );
}

/** Bölüm başlığı: küçük, harf aralıklı, gri (BUGÜN, YORUMLAR · 2 ...). */
export function Bolum({ baslik, sag, rozet, style }: { baslik: string; sag?: ReactNode; /** Başlığın yanında sarı sayı. */ rozet?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View style={[styles.bolum, style]}>
      <View style={styles.bolumSol}>
        <Text style={[styles.bolumYazi, { color: c.textMuted }]} accessibilityRole="header">
          {baslik.toLocaleUpperCase('tr')}
        </Text>
        {rozet ? (
          <View style={[styles.bolumRozet, { backgroundColor: c.primary }]}>
            <Text style={styles.bolumRozetYazi}>{rozet}</Text>
          </View>
        ) : null}
      </View>
      {sag}
    </View>
  );
}

/**
 * Alttan açılan sayfa: arka plan kararır, üstte tutamaç, başlık ve sağda isteğe bağlı eylem; en altta tek ana düğme.
 * Selam verenler, filtre, şikâyet, ⋯ menüleri, tarih-saat seçimi hep bu kalıpla açılır.
 */
export function AltSayfa({
  gorunur,
  onKapat,
  baslik,
  sag,
  altBilgi,
  children,
  kaydir = true,
  kapatSimgesi = false,
}: {
  gorunur: boolean;
  onKapat: () => void;
  baslik?: ReactNode;
  sag?: ReactNode;
  /** Sayfanın en altındaki sabit alan (ana düğme). */
  altBilgi?: ReactNode;
  children: ReactNode;
  kaydir?: boolean;
  /** Başlığın sağında ✕ gösterir (sag yoksa). */
  kapatSimgesi?: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const sagIcerik = sag ?? (kapatSimgesi ? (
    <Pressable onPress={onKapat} hitSlop={10} accessibilityRole="button" accessibilityLabel="Kapat">
      <Ikon ad="kapat" boyut={20} renk={c.textMuted} />
    </Pressable>
  ) : null);
  return (
    <Modal visible={gorunur} transparent animationType="slide" onRequestClose={onKapat} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.perde}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onKapat} accessibilityRole="button" accessibilityLabel="Kapat" />
        <View style={[styles.sayfa, { backgroundColor: c.kart, paddingBottom: Math.max(insets.bottom, 16) + 14 }]}>
          <View style={[styles.tutamac, { backgroundColor: c.surfaceAlt }]} />
          {baslik != null || sagIcerik ? (
            <View style={styles.sayfaUst}>
              {typeof baslik === 'string' ? <Text style={[styles.sayfaBaslik, { color: c.text }]}>{baslik}</Text> : baslik}
              {sagIcerik}
            </View>
          ) : null}
          {kaydir ? (
            <ScrollView style={styles.sayfaKaydir} contentContainerStyle={{ paddingBottom: 4 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
          {altBilgi ? <View style={{ marginTop: 12 }}>{altBilgi}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Alt sayfadaki menü satırları (Profili paylaş, Şikâyet et...). Tehlikeli olanlar kırmızı. */
export function MenuListesi({ satirlar }: { satirlar: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] }) {
  const c = useTheme();
  return (
    <View style={[styles.menu, { backgroundColor: c.kartIc }]}>
      {satirlar.map((s, i) => (
        <Pressable
          key={s.ad}
          onPress={s.onPress}
          accessibilityRole="button"
          accessibilityLabel={s.ad}
          style={({ pressed }) => [styles.menuSatir, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }, pressed && { opacity: 0.7 }]}>
          <Ikon ad={s.ikon} boyut={21} renk={s.tehlikeli ? c.kirmizi : c.textMuted} />
          <Text style={[styles.menuYazi, { color: s.tehlikeli ? c.kirmizi : c.text }]}>{s.ad}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * ⋯ menüsü: alttan açılan sade liste ve en altta “Vazgeç”. Satıra dokununca menü kapanır, eylem
 * kapanış bittikten sonra çalışır (üst üste iki pencere açılmasın).
 */
export function EylemMenusu({
  gorunur,
  onKapat,
  baslik,
  satirlar,
}: {
  gorunur: boolean;
  onKapat: () => void;
  baslik?: string;
  satirlar: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[];
}) {
  const c = useTheme();
  return (
    <AltSayfa
      gorunur={gorunur}
      onKapat={onKapat}
      baslik={baslik}
      kaydir={false}
      altBilgi={
        <Pressable onPress={onKapat} accessibilityRole="button" accessibilityLabel="Vazgeç" style={({ pressed }) => [styles.vazgec, { backgroundColor: c.surfaceAlt }, pressed && { opacity: 0.8 }]}>
          <Text style={[styles.vazgecYazi, { color: c.text }]}>Vazgeç</Text>
        </Pressable>
      }>
      <MenuListesi
        satirlar={satirlar.map((s) => ({
          ...s,
          onPress: () => {
            onKapat();
            setTimeout(s.onPress, 380);
          },
        }))}
      />
    </AltSayfa>
  );
}

/** Üstünde küçük etiketi olan sade form alanı (Marka, Model, Görünen ad ...). */
export function EtiketliAlan({
  etiket,
  style,
  ...girdi
}: { etiket: string; style?: StyleProp<ViewStyle> } & ComponentProps<typeof TextInput>) {
  const c = useTheme();
  return (
    <View style={[styles.alan, { backgroundColor: c.kart }, style]}>
      <Text style={[styles.alanEtiket, { color: c.textMuted }]}>{etiket}</Text>
      <TextInput placeholderTextColor="#6A6A6A" {...girdi} style={[styles.alanGirdi, { color: c.text }, girdi.multiline && { minHeight: 60, textAlignVertical: 'top' }]} />
    </View>
  );
}

/** Ada göre sabit, sakin avatar rengi (fotoğrafı olmayanlar için). */
const AD_RENKLERI: [string, string][] = [
  ['#2F5D50', '#E8FFF5'],
  ['#1F3B4D', '#CFEFFF'],
  ['#3A2E1A', '#FFB800'],
  ['#3B2D4D', '#E9DDFF'],
  ['#4A2A26', '#FFD9D2'],
  ['#2B3A2A', '#DDF5D5'],
];
export function adRengi(ad: string): { renk: string; yazi: string } {
  let h = 0;
  for (const ch of ad) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [renk, yazi] = AD_RENKLERI[h % AD_RENKLERI.length];
  return { renk, yazi };
}

/** Sarı anahtar (Ligde görün, Anonim, Ana motorum ...). */
export function Anahtar({ deger, onDegis, etiket, kucuk }: { deger: boolean; onDegis: (d: boolean) => void; etiket: string; kucuk?: boolean }) {
  const c = useTheme();
  return (
    <Switch
      value={deger}
      onValueChange={onDegis}
      accessibilityLabel={etiket}
      trackColor={{ false: c.surfaceAlt, true: c.primary }}
      thumbColor="#F5F5F5"
      ios_backgroundColor={c.surfaceAlt}
      style={kucuk ? { transform: [{ scale: 0.78 }] } : undefined}
    />
  );
}

/** Kart kutusu: çerçevesiz, yuvarlak köşeli koyu zemin. */
export function Kutu({ children, style, ic }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** Kart içindeki ikinci kat blok. */ ic?: boolean }) {
  const c = useTheme();
  return <View style={[{ backgroundColor: ic ? c.kartIc : c.kart, borderRadius: ic ? 14 : 20 }, style]}>{children}</View>;
}

/** Yuvarlak avatar: fotoğraf ya da baş harf. */
export function BasHarf({ harf, boyut, renk, yazi, style }: { harf: string; boyut: number; renk?: string; yazi?: string; style?: StyleProp<TextStyle> }) {
  const c = useTheme();
  return (
    <View style={{ width: boyut, height: boyut, borderRadius: boyut / 2, backgroundColor: renk ?? c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[{ color: yazi ?? c.primary, fontSize: Math.round(boyut * 0.42), fontWeight: '700' }, style]}>{harf.toLocaleUpperCase('tr')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sol: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  kucuk: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 52 },
  kucukYan: { width: 72, paddingHorizontal: 6 },
  kucukBaslik: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  buyuk: { flexDirection: 'row', alignItems: 'center', paddingRight: 18, minHeight: 58 },
  buyukBaslik: { flex: 1, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  sagSimge: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  simge: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  nokta: { position: 'absolute', right: 3, top: 7, width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  sekmeler: { borderBottomWidth: 1, flexDirection: 'row' },
  sekme: { paddingTop: 9, paddingBottom: 11 },
  sekmeYazi: { fontSize: 14.5, fontWeight: '600' },
  cizgi: { position: 'absolute', bottom: -1, height: 2.5, borderRadius: 2 },
  alan: { borderRadius: 14, paddingHorizontal: 15, paddingTop: 9, paddingBottom: 8 },
  alanEtiket: { fontSize: 12, fontWeight: '500' },
  alanGirdi: { fontSize: 16, paddingVertical: 2, marginTop: 1 },
  vazgec: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  vazgecYazi: { fontSize: 15.5, fontWeight: '700' },
  bolum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 8, marginHorizontal: 4 },
  bolumSol: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bolumRozet: { minWidth: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  bolumRozetYazi: { color: '#111111', fontSize: 11, fontWeight: '800' },
  bolumYazi: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2 },
  perde: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.62)' },
  sayfa: { borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingHorizontal: 16, maxHeight: '88%' },
  tutamac: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  sayfaUst: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sayfaBaslik: { fontSize: 18, fontWeight: '800', flexShrink: 1 },
  sayfaKaydir: { flexGrow: 0 },
  menu: { borderRadius: 16, overflow: 'hidden', marginTop: 6 },
  menuSatir: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 54, paddingHorizontal: 16 },
  menuYazi: { fontSize: 15.5, fontWeight: '600' },
});
