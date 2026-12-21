import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { Platform } from 'react-native';

import { etiketDuzelt } from './grup';
import { supabase } from './supabase';

/**
 * Grup bağlantısı: https://roteri.app/g/ETIKET grubun profilini açar, kişi katılma isteği gönderir.
 * Uygulama yoksa site sayfası açılır; Android'de mağaza bağlantısı etiketi kurulum sonrasına taşır (Play yükleme kaynağı).
 * Giriş yapılmamışsa etiket cihazda 7 gün bekletilir; giriş ve karşılama bitince profil açılır.
 */

export const SITE = 'https://roteri.app';
const BEKLEYEN = 'roteri.bekleyen-grup.v1';
const REFERRER_OKUNDU = 'roteri.referrer-okundu.v1';
const BEKLEME_SURESI = 7 * 24 * 60 * 60 * 1000;

/** Bağlantıdaki biçim: Türkçe harfler sadeleşir (ŞİLE → SILE); sunucudaki tag_norm ile aynı. */
export function etiketSade(t: string): string {
  return etiketDuzelt(t).replace(/[ÇĞİÖŞÜ]/g, (h) => ({ Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' })[h] ?? h);
}

export const grupBaglantisi = (etiket: string) => `${SITE}/g/${etiketSade(etiket)}`;

export const grupPaylasimMetni = (ad: string, etiket: string) => `Roteri’de ${ad} (#${etiket}) grubuna katıl: ${grupBaglantisi(etiket)}`;

/** Bağlantıdan gelen ham etiketi doğrular; geçersizse null. */
export function baglantiEtiketi(ham: string | null | undefined): string | null {
  if (!ham) return null;
  let t = ham;
  try {
    t = decodeURIComponent(ham);
  } catch {
    return null;
  }
  const sade = etiketSade(t);
  return /^[A-Z0-9]{2,5}$/.test(sade) ? sade : null;
}

/** Play yükleme kaynağından etiketi okur: "grup=SILE" (kodlanmış hâli de olur). */
export function referrerEtiketi(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  let r = referrer;
  if (!r.includes('=')) {
    try {
      r = decodeURIComponent(r);
    } catch {
      return null;
    }
  }
  for (const parca of r.split('&')) {
    const [anahtar, deger] = parca.split('=');
    if (anahtar === 'grup') return baglantiEtiketi(deger);
  }
  return null;
}

export async function bekleyenKaydet(etiket: string): Promise<void> {
  await AsyncStorage.setItem(BEKLEYEN, JSON.stringify({ etiket, zaman: Date.now() })).catch(() => {});
}

let referrerSozu: Promise<void> | null = null;

/** Android: ilk açılışta bir kez yükleme kaynağına bakar; grup etiketi varsa bekleyen bağlantı olarak saklar. */
export function referrerOku(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  referrerSozu ??= (async () => {
    try {
      if ((await AsyncStorage.getItem(REFERRER_OKUNDU)) === '1') return;
      const etiket = referrerEtiketi(await Application.getInstallReferrerAsync());
      await AsyncStorage.setItem(REFERRER_OKUNDU, '1');
      if (etiket) await bekleyenKaydet(etiket);
    } catch {
      // Yükleme kaynağı okunamazsa kişi bağlantıya yeniden dokunabilir ya da etiketi arayabilir.
    }
  })();
  return referrerSozu;
}

/** Bekleyen bağlantıyı bir kez verir (alındığında silinir); 7 günden eskiyse yok sayılır. */
export async function bekleyenAl(): Promise<string | null> {
  await referrerOku();
  try {
    const ham = await AsyncStorage.getItem(BEKLEYEN);
    if (!ham) return null;
    await AsyncStorage.removeItem(BEKLEYEN);
    const { etiket, zaman } = JSON.parse(ham) as { etiket?: string; zaman?: number };
    if (!zaman || Date.now() - zaman > BEKLEME_SURESI) return null;
    return baglantiEtiketi(etiket);
  } catch {
    return null;
  }
}

export type BaglantiSonucu = { id: string; durum: 'active' | 'pasif' } | 'yok' | 'hata';

/** Etiketi gruba çevirir (eski etiketler 90 gün yeni etikete yönlenir). */
export async function grupBaglantisiCoz(etiket: string): Promise<BaglantiSonucu> {
  if (!supabase) return 'hata';
  try {
    const { data, error } = await supabase.rpc('grup_baglanti', { p_etiket: etiket });
    if (error) return 'hata';
    const x = (data as { id: string; durum: string }[] | null)?.[0];
    if (!x) return 'yok';
    return { id: String(x.id), durum: x.durum === 'active' ? 'active' : 'pasif' };
  } catch {
    return 'hata';
  }
}
