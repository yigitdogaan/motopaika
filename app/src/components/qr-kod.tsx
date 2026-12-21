import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { qrMatris, qrSvgYolu } from '@/lib/qr';

/** Okunabilirlik için tema ne olursa olsun beyaz zemin üzerine siyah çizilir. */
export function QrKod({ metin, boyut = 220, erisimEtiketi }: { metin: string; boyut?: number; erisimEtiketi?: string }) {
  const qr = useMemo(() => {
    const m = qrMatris(metin);
    return m ? qrSvgYolu(m) : null;
  }, [metin]);
  if (!qr) return null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={erisimEtiketi ?? 'QR kod'} style={{ width: boyut, height: boyut, borderRadius: 16, overflow: 'hidden' }}>
      <Svg width={boyut} height={boyut} viewBox={`0 0 ${qr.boyut} ${qr.boyut}`}>
        <Rect x={0} y={0} width={qr.boyut} height={qr.boyut} fill="#FFFFFF" />
        <Path d={qr.yol} fill="#000000" />
      </Svg>
    </View>
  );
}
