import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHareketAzalt } from '@/components/hareket';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { useTheme } from '@/theme';

/** Sayfa kapandıktan sonra ikinci bir pencere açmak ya da ekran değiştirmek için beklenen süre. */
export const KAPANMA_MS = 380;
const KENAR = 10;
const IC = 14;

/** Kapanırken içeriği dondurur: seçili öğe boşalınca liste, pencere daha kaymadan yok olmasın. */
const Dondur = memo(
  function Dondur({ children }: { acik: boolean; children: ReactNode }) {
    return <>{children}</>;
  },
  (_, yeni) => !yeni.acik,
);

type Props = {
  gorunur: boolean;
  onKapat: () => void;
  /** Yazıysa sondaki " · 12" sayısı soluk çizilir. */
  baslik?: ReactNode;
  sag?: ReactNode;
  /** Sayfanın en altındaki sabit alan (ana düğme). */
  altBilgi?: ReactNode;
  children: ReactNode;
  kaydir?: boolean;
  /** Başlığın sağında ✕ gösterir (sag yoksa). */
  kapatSimgesi?: boolean;
  /** Yalnız tutamaçtan değil, her yerinden aşağı çekilerek kapanır (kısa menüler). */
  heryerdenCek?: boolean;
};

/**
 * Alttan açılan sayfa: alt menü gibi kenarlardan ayrık, yuvarlak köşeli yüzer kart. Arka plan yerinde kararır, kart
 * yaylanarak gelir; tutamaçtan aşağı çekince, dışına dokununca ya da geri tuşuyla kapanır.
 * Selam verenler, filtre, şikâyet, ⋯ menüleri, tarih-saat seçimi hep bu kalıpla açılır.
 */
export function AltSayfa({ gorunur, onKapat, baslik, sag, altBilgi, children, kaydir = true, kapatSimgesi = false, heryerdenCek = false }: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const azalt = useHareketAzalt();
  // Kapanış hareketi bitene kadar pencere ekranda kalır.
  const [ekranda, setEkranda] = useState(gorunur);
  if (gorunur && !ekranda) setEkranda(true);

  const [y] = useState(() => new Animated.Value(2000));
  const [karart] = useState(() => new Animated.Value(0));
  const yol = useRef(0);

  const ac = useCallback(() => {
    Animated.parallel([
      Animated.timing(karart, { toValue: 1, duration: azalt ? 1 : 200, useNativeDriver: true }),
      azalt ? Animated.timing(y, { toValue: 0, duration: 1, useNativeDriver: true }) : Animated.spring(y, { toValue: 0, damping: 26, stiffness: 300, mass: 0.9, useNativeDriver: true }),
    ]).start();
  }, [azalt, karart, y]);

  useEffect(() => {
    if (gorunur) {
      // Kapanırken yeniden açıldıysa boyu zaten biliniyor; ilk açılışta hareketi onLayout başlatır.
      if (yol.current) ac();
      return;
    }
    if (!ekranda) return;
    Animated.parallel([
      Animated.timing(karart, { toValue: 0, duration: azalt ? 1 : 180, useNativeDriver: true }),
      Animated.timing(y, { toValue: yol.current || height, duration: azalt ? 1 : 180, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (!finished) return;
      yol.current = 0;
      y.setValue(2000);
      setEkranda(false);
    });
  }, [gorunur, ekranda, ac, azalt, karart, y, height]);

  // Çekerken ekran yeniden çizilirse hareket kopmasın diye güncel kapatma işlevi ayrı tutulur.
  const kapat = useRef(onKapat);
  useEffect(() => {
    kapat.current = onKapat;
  });
  const cekme = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx) * 1.3,
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 90 || (g.dy > 20 && g.vy > 0.7)) kapat.current();
          else ac();
        },
        onPanResponderTerminate: () => ac(),
      }),
    [y, ac],
  );

  // Klavye açılınca sayfa kısalır; yazılan kutu sabit düğmenin altında kalmasın diye görünen alana kaydırılır.
  const kaydirma = useRef<ComponentRef<typeof ScrollView>>(null);
  const icerik = useRef<ComponentRef<typeof View>>(null);
  const [klavye, setKlavye] = useState(false);
  const odagiGoster = useCallback(() => {
    const kutu = TextInput.State.currentlyFocusedInput();
    if (!kutu || !icerik.current) return;
    kutu.measureLayout(
      icerik.current,
      (_x, ust) => kaydirma.current?.scrollTo({ y: Math.max(0, ust - 16), animated: true }),
      () => {},
    );
  }, []);
  useEffect(() => {
    if (!ekranda) return;
    const acildi = Keyboard.addListener('keyboardDidShow', () => {
      setKlavye(true);
      // Kısalan yerleşim yerine otursun.
      setTimeout(odagiGoster, 60);
    });
    const kapandi = Keyboard.addListener('keyboardDidHide', () => setKlavye(false));
    return () => {
      acildi.remove();
      kapandi.remove();
      setKlavye(false);
    };
  }, [ekranda, odagiGoster]);

  if (!ekranda) return null;

  const sayi = typeof baslik === 'string' ? /^(.*) · (\d+)$/.exec(baslik) : null;
  const sagIcerik = sag ?? (kapatSimgesi ? (
    <Pressable onPress={onKapat} hitSlop={10} accessibilityRole="button" accessibilityLabel="Kapat" style={({ pressed }) => [styles.kapat, { backgroundColor: c.surfaceAlt }, pressed && { opacity: 0.7 }]}>
      <Ikon ad="kapat" boyut={17} renk={c.textMuted} />
    </Pressable>
  ) : null);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onKapat} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.perde, { opacity: karart }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onKapat} accessibilityRole="button" accessibilityLabel="Kapat" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={[styles.kap, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <Animated.View
          onLayout={(e) => {
            const ilk = !yol.current;
            yol.current = e.nativeEvent.layout.height + insets.bottom + KENAR * 2;
            if (!ilk || !gorunur) return;
            y.setValue(yol.current);
            ac();
          }}
          {...(heryerdenCek ? cekme.panHandlers : null)}
          style={[styles.sayfa, { backgroundColor: c.kart, borderColor: c.border, marginBottom: klavye ? KENAR : Math.max(insets.bottom, KENAR), maxHeight: height * 0.86, transform: [{ translateY: y }] }]}>
          <Dondur acik={gorunur}>
            <View {...(heryerdenCek ? null : cekme.panHandlers)} style={styles.cekme}>
              <View style={[styles.tutamac, { backgroundColor: c.border }]} />
              {baslik != null || sagIcerik ? (
                <View style={styles.ust}>
                  {typeof baslik === 'string' ? (
                    <Text style={[styles.baslik, { color: c.text }]} numberOfLines={2} accessibilityRole="header">
                      {sayi ? sayi[1] : baslik}
                      {sayi ? <Text style={{ color: c.textMuted }}>{`  ${sayi[2]}`}</Text> : null}
                    </Text>
                  ) : (
                    baslik ?? <View />
                  )}
                  {sagIcerik}
                </View>
              ) : null}
            </View>
            {kaydir ? (
              <ScrollView ref={kaydirma} style={styles.kaydir} contentContainerStyle={{ paddingBottom: 2 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <View ref={icerik} collapsable={false}>{children}</View>
              </ScrollView>
            ) : (
              children
            )}
            {altBilgi ? <View style={{ marginTop: 14 }}>{altBilgi}</View> : null}
          </Dondur>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export type MenuSatiri = { ikon: IkonAdi; ad: string; /** Sağdaki küçük not ("en fazla 4"). */ not?: string; tehlikeli?: boolean; onPress: () => void };

/** Alt sayfadaki menü satırları: simge yuvarlak içinde; tehlikeli olanlar (şikâyet, sil, engelle) ayrı ve kırmızı grupta. */
export function MenuListesi({ satirlar }: { satirlar: MenuSatiri[] }) {
  const c = useTheme();
  const gruplar = [satirlar.filter((s) => !s.tehlikeli), satirlar.filter((s) => s.tehlikeli)].filter((g) => g.length);
  return (
    <View style={{ gap: 8 }}>
      {gruplar.map((g) => {
        const kirmizi = !!g[0].tehlikeli;
        return (
          <View key={kirmizi ? 'k' : 'n'} style={[styles.menu, { backgroundColor: kirmizi ? `${c.kirmizi}14` : c.kartIc }]}>
            {g.map((s) => (
              <Pressable
                key={s.ad}
                onPress={s.onPress}
                accessibilityRole="button"
                accessibilityLabel={s.not ? `${s.ad}, ${s.not}` : s.ad}
                style={({ pressed }) => [styles.menuSatir, pressed && { backgroundColor: kirmizi ? `${c.kirmizi}1F` : c.surfaceAlt }]}>
                <View style={[styles.menuSimge, { backgroundColor: kirmizi ? `${c.kirmizi}24` : 'rgba(127,127,127,0.16)' }]}>
                  <Ikon ad={s.ikon} boyut={19} renk={kirmizi ? c.kirmizi : c.text} />
                </View>
                <Text style={[styles.menuYazi, { color: kirmizi ? c.kirmizi : c.text }]} numberOfLines={1}>
                  {s.ad}
                </Text>
                {s.not ? <Text style={[styles.menuNot, { color: c.textMuted }]}>{s.not}</Text> : null}
              </Pressable>
            ))}
          </View>
        );
      })}
    </View>
  );
}

/** Satıra dokununca önce menü kapanır, eylem kapanış bittikten sonra çalışır (üst üste iki pencere açılmasın). */
export const kapatipCalistir = (satirlar: MenuSatiri[], onKapat: () => void): MenuSatiri[] =>
  satirlar.map((s) => ({
    ...s,
    onPress: () => {
      onKapat();
      setTimeout(s.onPress, KAPANMA_MS);
    },
  }));

/** ⋯ menüsü. Başlıktaki " · " sonrası küçük açıklama satırı olur; `onizleme` verilirse başlık yerine o gösterilir. */
export function EylemMenusu({ gorunur, onKapat, baslik, onizleme, satirlar }: { gorunur: boolean; onKapat: () => void; baslik?: string; /** Üzerinde işlem yapılan yorum ya da mesaj. */ onizleme?: ReactNode; satirlar: MenuSatiri[] }) {
  const c = useTheme();
  const [ad, ...kalan] = (baslik ?? '').split(' · ');
  const aciklama = kalan.join(' · ');
  return (
    <AltSayfa
      gorunur={gorunur}
      onKapat={onKapat}
      kaydir={false}
      heryerdenCek
      kapatSimgesi={!!baslik && !onizleme}
      baslik={
        baslik && !onizleme ? (
          <View style={{ flex: 1 }}>
            <Text style={[styles.baslik, { color: c.text }]} numberOfLines={1} accessibilityRole="header">
              {ad}
            </Text>
            {aciklama ? <Text style={[styles.aciklama, { color: c.textMuted }]}>{aciklama.charAt(0).toLocaleUpperCase('tr-TR') + aciklama.slice(1)}</Text> : null}
          </View>
        ) : undefined
      }>
      {onizleme ? <View style={{ marginBottom: 12 }}>{onizleme}</View> : null}
      <MenuListesi satirlar={kapatipCalistir(satirlar, onKapat)} />
    </AltSayfa>
  );
}

const styles = StyleSheet.create({
  perde: { backgroundColor: 'rgba(0,0,0,0.6)' },
  kap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: KENAR },
  // flexShrink: klavye açılınca ekrandan taşmak yerine kısalır, içerik kayar.
  sayfa: { flexShrink: 1, width: '100%', maxWidth: 560, alignSelf: 'center', borderRadius: 32, borderWidth: 1, paddingHorizontal: IC, paddingBottom: IC, overflow: 'hidden' },
  cekme: { paddingTop: 10 },
  tutamac: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  ust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32, marginBottom: 14, paddingLeft: 6, paddingRight: 2 },
  baslik: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
  aciklama: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  kapat: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  kaydir: { flexGrow: 0, flexShrink: 1 },
  menu: { borderRadius: 18, overflow: 'hidden', paddingVertical: 4 },
  menuSatir: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 54, paddingHorizontal: 12 },
  menuSimge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  menuYazi: { flex: 1, fontSize: 15.5, fontWeight: '600' },
  menuNot: { fontSize: 13 },
});
