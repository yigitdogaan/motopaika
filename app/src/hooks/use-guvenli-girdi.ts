import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * iOS, gizli (secureTextEntry) bir alan yeniden odaklandığında ya da "göster/gizle"
 * değiştirildiğinde ilk tuşta tüm yazıyı siler. Bu kanca o ilk tuşu yakalar ve
 * önceki değeri korur: yeni harfi sona ekler, silme tuşunda yalnız son harfi siler.
 */
export function useGuvenliGirdi(deger: string, degis: (t: string) => void, gizli: boolean) {
  const yeniOturum = useRef(false);
  const oturumBaslat = useCallback(() => {
    if (Platform.OS === 'ios') yeniOturum.current = true;
  }, []);
  const onChangeText = useCallback(
    (t: string) => {
      if (Platform.OS === 'ios' && gizli && yeniOturum.current && deger.length > 0) {
        yeniOturum.current = false;
        if (t.length === 1) return degis(deger + t);
        if (t.length === 0) return degis(deger.slice(0, -1));
      }
      yeniOturum.current = false;
      degis(t);
    },
    [deger, degis, gizli],
  );
  return { onChangeText, oturumBaslat };
}
