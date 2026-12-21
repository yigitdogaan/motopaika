import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Klavye açık mı? iOS'ta açılmadan hemen önce, Android'de açıldıktan sonra güncellenir. */
export function useKlavyeAcik(): boolean {
  const [acik, setAcik] = useState(() => Keyboard.isVisible?.() ?? false);
  useEffect(() => {
    const goster = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const gizle = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(goster, () => setAcik(true));
    const b = Keyboard.addListener(gizle, () => setAcik(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return acik;
}
