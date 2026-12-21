import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { MDI, SIMGELER } from '@/components/mdi';

// Simgeler tasarımdakiyle birebir aynı: Material Design Icons yolları (react-native-svg), iOS ve Android'de aynı görünür.
export type IkonAdi = keyof typeof SIMGELER;

export function Ikon({
  ad,
  boyut = 24,
  renk,
  dolu = false,
  style,
}: {
  ad: IkonAdi;
  boyut?: number;
  renk: string;
  /** true: varsa dolu sürümü (ör. seçili sekme). Varsayılan çizgi (içi boş) sürüm. */
  dolu?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [normal, doluAd] = SIMGELER[ad];
  const d = MDI[dolu && doluAd ? doluAd : normal];
  return (
    <Svg width={boyut} height={boyut} viewBox="0 0 24 24" style={style}>
      <Path d={d} fill={renk} />
    </Svg>
  );
}
