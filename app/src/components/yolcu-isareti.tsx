import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

/**
 * Yolcu ilanının minimal çizgi simgesi (haritada ve kartta).
 * 'al'  = motorcu yolcu arıyor: motor + arkada oturan kişi
 * 'ol'  = yolcu olmak isteyen: kask
 * Çizgi kalınlığı ve uçları uyarı simgeleriyle aynı dili taşır (yuvarlak uçlu, içi boş).
 */
export function YolcuIsareti({ tur, boyut = 22, renk = '#FFFFFF' }: { tur: 'al' | 'ol'; boyut?: number; renk?: string }) {
  const ortak = { stroke: renk, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: boyut, height: boyut }}>
      <Svg width={boyut} height={boyut} viewBox="0 0 24 24">
        {tur === 'ol' ? (
          <>
            <Path d="M3.5 15C3.5 9.2 7.2 5 12 5c4.8 0 8.5 4.2 8.5 9.5V17a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5z" {...ortak} />
            <Path d="M9.5 10.5h11M9.5 10.5v4.2h11" {...ortak} />
          </>
        ) : (
          <>
            <Circle cx={5} cy={17} r={3.2} {...ortak} />
            <Circle cx={19} cy={17} r={3.2} {...ortak} />
            <Path d="M8.2 17h7.2" {...ortak} />
            <Path d="M5 17l3-5.5h6.3l4.7 5.5" {...ortak} />
            <Path d="M14.3 11.5l-1.2-3.5h3.2" {...ortak} />
            <Path d="M8 11.5V9.2h3.6" {...ortak} />
            <Circle cx={8.3} cy={5.3} r={1.7} {...ortak} />
          </>
        )}
      </Svg>
    </View>
  );
}
