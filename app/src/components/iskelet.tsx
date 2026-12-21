import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { useHareketAzalt } from '@/components/hareket';
import { useTheme } from '@/theme';

/**
 * İskelet: içerik gelene kadar gerçek düzenin silueti. Çerçeve ve parlayan şerit yok; tüm bloklar
 * birlikte yavaşça solup belirir (1,2 sn). Veri 300 ms içinde gelirse hiç görünmez (ekran titremesin).
 */
const IcIcerik = createContext(false);

function Nabiz({ children, style, etiket = 'Yükleniyor' }: { children: ReactNode; style?: StyleProp<ViewStyle>; etiket?: string }) {
  const azalt = useHareketAzalt();
  const [goster, setGoster] = useState(false);
  const [deger] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const t = setTimeout(() => setGoster(true), 300);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!goster || azalt) return;
    const d = Animated.loop(
      Animated.sequence([
        Animated.timing(deger, { toValue: 0.45, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(deger, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    d.start();
    return () => d.stop();
  }, [goster, azalt, deger]);
  if (!goster) return <View style={style} />;
  return (
    <Animated.View style={[style, { opacity: deger }]} accessible accessibilityLabel={etiket}>
      {children}
    </Animated.View>
  );
}

/** Tek blok. `w`/`h` ile boyut, `r` ile köşe. Kart içindeyse bir ton açık. */
export function IskeletBlok({ w, h = 12, r = 6, style }: { w?: DimensionValue; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const ic = useContext(IcIcerik);
  return <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: ic ? c.surfaceAlt : c.kartIc }, style]} />;
}

function KartZemin({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <IcIcerik.Provider value={false}>
      <View style={[styles.kart, { backgroundColor: c.kart }, style]}>{children}</View>
    </IcIcerik.Provider>
  );
}

/** Akış kartının silueti: avatar, ad, etiket, iki satır yazı, bilgi bloğu, alt satır. */
function KartSiluet({ bilgi = 1 }: { bilgi?: number }) {
  const c = useTheme();
  return (
    <KartZemin>
      <View style={styles.satir}>
        <IskeletBlok w={40} h={40} r={20} />
        <View style={styles.kimlik}>
          <IskeletBlok w="46%" h={13} />
          <IskeletBlok w="32%" h={10} />
        </View>
        <IskeletBlok w={78} h={24} r={12} />
      </View>
      <View style={{ gap: 8, marginTop: 14 }}>
        <IskeletBlok w="92%" h={13} />
        <IskeletBlok w="64%" h={13} />
      </View>
      <View style={[styles.bilgi, { backgroundColor: c.kartIc }]}>
        <IcIcerik.Provider value>
          {Array.from({ length: bilgi }, (_, i) => (
            <View key={i} style={[styles.bilgiSatir, i > 0 && { borderTopWidth: 1, borderTopColor: c.ayirac }]}>
              <IskeletBlok w={18} h={18} r={9} />
              <IskeletBlok w={i ? '58%' : '46%'} h={12} />
            </View>
          ))}
        </IcIcerik.Provider>
      </View>
      <View style={[styles.satir, { marginTop: 12, gap: 16 }]}>
        <IskeletBlok w={38} h={14} />
        <IskeletBlok w={38} h={14} />
        <View style={{ flex: 1 }} />
        <IskeletBlok w={22} h={14} />
      </View>
    </KartZemin>
  );
}

/** Akış yüklenirken: üç kart silueti. */
export function IskeletKart() {
  return (
    <Nabiz style={{ gap: 10 }}>
      <KartSiluet bilgi={2} />
      <KartSiluet />
      <KartSiluet />
    </Nabiz>
  );
}

/** Liste satırı silueti (sohbet, bildirim, takip): 48'lik avatar ve iki satır. */
export function IskeletSatir() {
  return (
    <View style={[styles.satir, { paddingVertical: 10, paddingHorizontal: 4, gap: 13 }]}>
      <IskeletBlok w={48} h={48} r={24} />
      <View style={styles.kimlik}>
        <IskeletBlok w="52%" h={13} />
        <IskeletBlok w="72%" h={11} />
      </View>
      <IskeletBlok w={34} h={10} />
    </View>
  );
}

export function IskeletListe({ adet = 6 }: { adet?: number }) {
  return (
    <Nabiz style={{ paddingHorizontal: 14 }}>
      {Array.from({ length: adet }, (_, i) => (
        <IskeletSatir key={i} />
      ))}
    </Nabiz>
  );
}

/** Mesajlar yüklenirken: istek kartı ve sohbet satırları. */
export function IskeletMesajlar() {
  const c = useTheme();
  return (
    <Nabiz style={{ paddingHorizontal: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10, overflow: 'hidden' }}>
        {[0, 1].map((i) => (
          <KartZemin key={i} style={{ width: 296 }}>
            <View style={styles.satir}>
              <IskeletBlok w={42} h={42} r={21} />
              <View style={styles.kimlik}>
                <IskeletBlok w="50%" h={13} />
                <IskeletBlok w="35%" h={10} />
              </View>
            </View>
            <IskeletBlok w="70%" h={13} style={{ marginTop: 14 }} />
            <View style={[styles.bilgi, { backgroundColor: c.kartIc }]}>
              <IcIcerik.Provider value>
                <View style={styles.bilgiSatir}>
                  <IskeletBlok w={18} h={18} r={9} />
                  <IskeletBlok w="55%" h={12} />
                </View>
              </IcIcerik.Provider>
            </View>
            <View style={[styles.satir, { marginTop: 12, gap: 8 }]}>
              <IskeletBlok w="38%" h={38} r={19} />
              <IskeletBlok w="58%" h={38} r={19} />
            </View>
          </KartZemin>
        ))}
      </View>
      <View style={{ height: 18 }} />
      {Array.from({ length: 4 }, (_, i) => (
        <IskeletSatir key={i} />
      ))}
    </Nabiz>
  );
}

/** Profil yüklenirken: kapak, avatar, ad, lig şeridi ve yol karnesi. */
export function IskeletProfil() {
  const c = useTheme();
  return (
    <Nabiz etiket="Profil yükleniyor">
      <View style={{ height: 300, backgroundColor: c.kart }} />
      <View style={{ marginTop: -74, paddingHorizontal: 18 }}>
        <View style={[styles.satir, { alignItems: 'flex-end', gap: 14 }]}>
          <IskeletBlok w={84} h={84} r={42} style={{ borderWidth: 3, borderColor: c.bg }} />
          <View style={[styles.kimlik, { paddingBottom: 10 }]}>
            <IskeletBlok w="62%" h={20} r={8} />
            <IskeletBlok w="48%" h={12} />
          </View>
        </View>
        <IskeletBlok w="80%" h={13} style={{ marginTop: 18 }} />
        <IskeletBlok w="42%" h={12} style={{ marginTop: 8 }} />
        <IskeletBlok w="100%" h={50} r={16} style={{ marginTop: 14 }} />
        <View style={styles.karne}>
          {[0, 1, 2, 3].map((i) => (
            <KartZemin key={i} style={styles.karneKutu}>
              <View style={[styles.satir, { gap: 11 }]}>
                <IskeletBlok w={34} h={34} r={11} />
                <View style={styles.kimlik}>
                  <IskeletBlok w="40%" h={16} />
                  <IskeletBlok w="70%" h={10} />
                </View>
              </View>
            </KartZemin>
          ))}
        </View>
      </View>
    </Nabiz>
  );
}

const styles = StyleSheet.create({
  kart: { borderRadius: 22, paddingTop: 15, paddingHorizontal: 16, paddingBottom: 12 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  kimlik: { flex: 1, gap: 7 },
  bilgi: { borderRadius: 14, marginTop: 12, paddingVertical: 4, paddingHorizontal: 12 },
  bilgiSatir: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 36 },
  karne: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 28 },
  karneKutu: { width: '48.5%', height: 60, borderRadius: 16, paddingTop: 0, paddingBottom: 0, justifyContent: 'center', paddingHorizontal: 12 },
});
