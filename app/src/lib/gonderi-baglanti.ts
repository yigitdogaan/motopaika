import AsyncStorage from '@react-native-async-storage/async-storage';

import { SITE } from './grup-baglanti';

/**
 * Gönderi bağlantısı: https://roteri.app/p/KİMLİK gönderiyi uygulamada açar; uygulama yoksa site sayfası mağazaya götürür.
 * Giriş yapılmamışsa kimlik cihazda 7 gün bekletilir; giriş ve karşılama bitince gönderi açılır.
 */
const BEKLEYEN = 'roteri.bekleyen-gonderi.v1';
const BEKLEME_SURESI = 7 * 24 * 60 * 60 * 1000;
const KIMLIK = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const gonderiBaglantisi = (id: string) => `${SITE}/p/${id}`;

/** Bağlantıdan gelen kimliği doğrular; geçersizse null. */
export const gonderiKimligi = (ham: string | null | undefined): string | null => (ham && KIMLIK.test(ham) ? ham.toLowerCase() : null);

/** Paylaşılan metin: gönderinin başı ve bağlantısı. Anonim gönderide de yalnız metin gider; kimin yazdığı yazılmaz. */
export function gonderiPaylasimMetni(g: { id: string; metin: string; yazar: string; anonim: boolean; resmi?: boolean }): string {
  const ozet = g.metin.length > 160 ? `${g.metin.slice(0, 159).trimEnd()}…` : g.metin;
  return `${g.resmi ? 'Roteri' : `Roteri’de ${g.anonim ? 'bir sürücü' : g.yazar}`}: ${ozet}\n${gonderiBaglantisi(g.id)}`;
}

export async function bekleyenGonderiKaydet(id: string): Promise<void> {
  await AsyncStorage.setItem(BEKLEYEN, JSON.stringify({ id, zaman: Date.now() })).catch(() => {});
}

/** Bekleyen bağlantıyı bir kez verir (alındığında silinir); 7 günden eskiyse yok sayılır. */
export async function bekleyenGonderiAl(): Promise<string | null> {
  try {
    const ham = await AsyncStorage.getItem(BEKLEYEN);
    if (!ham) return null;
    await AsyncStorage.removeItem(BEKLEYEN);
    const { id, zaman } = JSON.parse(ham) as { id?: string; zaman?: number };
    return !zaman || Date.now() - zaman > BEKLEME_SURESI ? null : gonderiKimligi(id);
  } catch {
    return null;
  }
}
