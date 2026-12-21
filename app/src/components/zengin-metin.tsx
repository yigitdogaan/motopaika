import { useMemo } from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { baglantiAc, etiketAc } from '@/lib/baglanti-ac';
import { metniParcala } from '@/lib/metin';
import { useTheme } from '@/theme';

type Props = Omit<TextProps, 'style' | 'children'> & {
  metin: string;
  style?: StyleProp<TextStyle>;
  /** Link ve etiket rengi; verilmezse marka sarısı. */
  vurgu?: string;
  /** Vurgu altı çizili olsun (sarı mesaj balonu gibi rengin ayırt edilmediği zeminlerde). */
  altiCizili?: boolean;
  /** Etiketler tıklanmaz ve renklenmez (anonim gönderi). */
  etiketsiz?: boolean;
};

/** İçindeki linkler ve @etiketler tıklanabilen metin. Kalan özellikler `Text` ile aynıdır. */
export function ZenginMetin({ metin, style, vurgu, altiCizili, etiketsiz, ...kalan }: Props) {
  const c = useTheme();
  const parcalar = useMemo(() => metniParcala(metin), [metin]);
  const renk = vurgu ?? c.primary;
  return (
    <Text style={style} {...kalan}>
      {parcalar.map((p, i) => {
        if (p.tur === 'yazi' || (p.tur === 'etiket' && etiketsiz)) return p.metin;
        const link = p.tur === 'link';
        return (
          <Text
            key={i}
            onPress={() => (link ? baglantiAc(p.adres) : etiketAc(p.kullanici))}
            onLongPress={kalan.onLongPress}
            suppressHighlighting={false}
            accessibilityRole="link"
            style={{ color: renk, fontWeight: link ? undefined : '700', textDecorationLine: link || altiCizili ? 'underline' : 'none' }}>
            {p.metin}
          </Text>
        );
      })}
    </Text>
  );
}
