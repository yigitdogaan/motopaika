import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Arkadaş daveti bağlantısı: https://roteri.app/d/KOD. Uygulama yoksa site sayfası mağazaya götürür; Android'de kod kurulumdan
 * sonraya taşınır (Play yükleme kaynağı), iPhone'da kişi bağlantıya yeniden dokunur ya da kodu yazar.
 * Giriş yapılmamışsa kod cihazda 7 gün bekletilir; giriş ve karşılama bitince davet açılır.
 */
const BEKLEYEN = 'roteri.bekleyen-davet.v1';
const BEKLEME_SURESI = 7 * 24 * 60 * 60 * 1000;

export const davetBaglantisi = (kod: string) => `https://roteri.app/d/${kod}`;

export const davetMetni = (kod: string) => `Roteri’de birlikte sürelim! Sürüş arkadaşı bul, yoldaki uyarıları haritada gör: ${davetBaglantisi(kod)}`;

/** Yazılan ya da bağlantıdan gelen kodu doğrular (karışan I, O, 0, 1 kullanılmaz); geçersizse null. */
export function davetKodu(ham: string | null | undefined): string | null {
  const k = (ham ?? '').trim().toUpperCase();
  return /^[2-9A-HJ-NP-Z]{6}$/.test(k) ? k : null;
}

/** Play yükleme kaynağındaki ("davet=ABC234&…") bir değeri okur; kodlanmış hâli de olur. */
export function referrerDegeri(referrer: string | null | undefined, anahtar: string): string | null {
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
    const [ad, deger] = parca.split('=');
    if (ad === anahtar) return deger ?? null;
  }
  return null;
}

export async function bekleyenDavetKaydet(kod: string): Promise<void> {
  await AsyncStorage.setItem(BEKLEYEN, JSON.stringify({ kod, zaman: Date.now() })).catch(() => {});
}

/** Bekleyen daveti bir kez verir (alındığında silinir); 7 günden eskiyse yok sayılır. */
export async function bekleyenDavetAl(): Promise<string | null> {
  try {
    const ham = await AsyncStorage.getItem(BEKLEYEN);
    if (!ham) return null;
    await AsyncStorage.removeItem(BEKLEYEN);
    const { kod, zaman } = JSON.parse(ham) as { kod?: string; zaman?: number };
    return !zaman || Date.now() - zaman > BEKLEME_SURESI ? null : davetKodu(kod);
  } catch {
    return null;
  }
}
