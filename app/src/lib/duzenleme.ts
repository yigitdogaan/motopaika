import { Alert } from 'react-native';

import { moderasyonUyarisi } from './moderasyon/uygula';
import { hizUyarisi, kisitUyarisi } from './yonetim';

/** Yorum ve mesajlar yalnız ilk 15 dakika içinde düzenlenebilir (sunucu da aynı kuralı uygular). */
export const DUZENLEME_SURESI_DK = 15;

/** Bu zamanda yazılan içerik hâlâ düzenlenebilir mi? */
export function duzenlenebilir(zaman: string | undefined, simdi = Date.now()): boolean {
  if (!zaman) return false;
  const t = Date.parse(zaman);
  return Number.isFinite(t) && simdi - t < DUZENLEME_SURESI_DK * 60_000;
}

/** Düzenleme/silme hatasını kullanıcıya açıklar. */
export async function duzenlemeHatasi(hata: { message?: string } | null | undefined, ne: 'yorum' | 'mesaj'): Promise<void> {
  if (!hata) return;
  if (hata.message?.includes('DUZENLEME_SURESI')) {
    Alert.alert('Düzenleme süresi doldu', `${ne === 'yorum' ? 'Yorumlar' : 'Mesajlar'} yalnızca ilk ${DUZENLEME_SURESI_DK} dakika içinde düzenlenebilir.`);
    return;
  }
  if (moderasyonUyarisi(hata) || hizUyarisi(hata)) return;
  if (await kisitUyarisi()) return;
  Alert.alert('İşlem yapılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
}
