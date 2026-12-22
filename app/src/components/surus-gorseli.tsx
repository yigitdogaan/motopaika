import type { ComponentRef, Ref } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Ikon } from '@/components/ikon';
import { QrKod } from '@/components/qr-kod';
import { RoteriLogo } from '@/components/roteri-logo';
import { Perde } from '@/components/zemin';
import type { GorselYazilari } from '@/lib/surus-gorsel';

/** Hikâye oranı (9:16). Görüntü 1080 × 1920 olarak alınır. */
export const GORSEL_EN = 360;
export const GORSEL_BOY = 640;
const SARI = '#FFB800';
const ZEMIN = '#121212';

/**
 * Hikâyede paylaşılan sürüş görseli. Sabit ölçülüdür; temadan ve telefon yazı boyutundan etkilenmez.
 * Kişi adları yazılmaz. Üst ve alttaki boşluk, hikâye arayüzünün kapattığı alandır.
 * Fotoğrafta react-native Image kullanılır: expo-image'ın donanım bellekli görüntüsü Android'de resme alınamaz.
 */
export function SurusGorseli({
  ref,
  yazilar,
  yer,
  metin,
  sayi,
  foto,
  qr,
  onFotoHazir,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  yazilar: GorselYazilari;
  /** Boşsa yer yazılmaz. */
  yer: string;
  metin: string;
  /** Sürüşe gelenler (düzenleyen hariç). */
  sayi: number;
  foto?: string;
  qr: string;
  onFotoHazir?: () => void;
}) {
  const { bitti } = yazilar;
  const buyukYer = bitti && !!yer;
  const kisi = bitti ? (sayi ? `${sayi + 1} sürücü` : '') : sayi ? `${sayi} kişi geliyor` : '';
  const uzun = yazilar.buyuk.length;
  return (
    <View ref={ref} collapsable={false} style={styles.kap}>
      {foto ? (
        <>
          <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} onLoad={onFotoHazir} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,10,10,0.18)' }]} />
          <Perde renk="#0C0C0C" ust />
        </>
      ) : (
        <Svg width={GORSEL_EN} height={GORSEL_BOY} style={StyleSheet.absoluteFill}>
          <Path d="M-20 176 C 60 176, 76 122, 150 120 S 262 184, 390 126" stroke={SARI} strokeOpacity={0.9} strokeWidth={5} strokeLinecap="round" fill="none" />
          <Path d="M-20 188 C 64 188, 78 134, 150 132 S 260 196, 390 138" stroke="#FFFFFF" strokeOpacity={0.06} strokeWidth={22} fill="none" />
          <Circle cx={150} cy={120} r={14} fill={ZEMIN} stroke={SARI} strokeWidth={5} />
          <Circle cx={150} cy={120} r={4.5} fill={SARI} />
        </Svg>
      )}

      <View style={styles.ust}>
        <RoteriLogo yukseklik={19} renk="#FFFFFF" isaret={SARI} />
      </View>

      <View style={styles.govde}>
        <Text style={styles.etiket} allowFontScaling={false}>{yazilar.etiket}</Text>
        <Text style={[styles.buyuk, uzun > 14 ? { fontSize: 38, lineHeight: 46 } : uzun > 8 ? { fontSize: 52, lineHeight: 62 } : null]} numberOfLines={2} allowFontScaling={false}>
          {bitti && !yer ? yazilar.tarih.split(' ').pop() : yazilar.buyuk}
        </Text>
        <Text style={styles.tarih} allowFontScaling={false}>{yazilar.tarih}</Text>
        {metin ? (
          <Text style={styles.metin} numberOfLines={3} allowFontScaling={false}>
            {metin}
          </Text>
        ) : null}
        {(yer && !buyukYer) || kisi ? (
          <View style={styles.bilgiler}>
            {yer && !buyukYer ? (
              <View style={[styles.bilgi, { flexShrink: 1 }]}>
                <Ikon ad="konum" dolu boyut={16} renk={SARI} />
                <Text style={styles.bilgiYazi} numberOfLines={1} allowFontScaling={false}>{yer}</Text>
              </View>
            ) : null}
            {kisi ? (
              <View style={styles.bilgi}>
                <Ikon ad="grup" boyut={17} renk={SARI} />
                <Text style={styles.bilgiYazi} allowFontScaling={false}>{kisi}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.alt}>
          <View style={styles.qr}>
            <QrKod metin={qr} boyut={66} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cagri} allowFontScaling={false}>{yazilar.cagri}</Text>
            <Text style={styles.magaza} allowFontScaling={false}>Roteri · App Store ve Google Play</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { width: GORSEL_EN, height: GORSEL_BOY, backgroundColor: ZEMIN, overflow: 'hidden' },
  ust: { position: 'absolute', top: 70, left: 28 },
  govde: { position: 'absolute', left: 28, right: 28, bottom: 84 },
  etiket: { color: SARI, fontSize: 19, fontWeight: '800' },
  buyuk: { color: '#FFFFFF', fontSize: 80, lineHeight: 98, fontWeight: '800', letterSpacing: -2, marginLeft: -3 },
  tarih: { color: '#FFFFFF', fontSize: 19, fontWeight: '700' },
  metin: { color: '#D8D8D8', fontSize: 15.5, lineHeight: 21.5, marginTop: 12 },
  bilgiler: { flexDirection: 'row', gap: 16, marginTop: 14 },
  bilgi: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bilgiYazi: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', flexShrink: 1 },
  alt: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 22, backgroundColor: SARI, borderRadius: 20, padding: 10, paddingRight: 14 },
  qr: { borderRadius: 12, overflow: 'hidden' },
  cagri: { color: '#121212', fontSize: 17, lineHeight: 21, fontWeight: '800' },
  magaza: { color: '#3A2C00', fontSize: 12, fontWeight: '600', marginTop: 2 },
});
