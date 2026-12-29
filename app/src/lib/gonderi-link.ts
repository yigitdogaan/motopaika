import { denetle } from './moderasyon';

export type GonderiLinki = { adres: string; ad: string };

export const LINK_AD_EN_COK = 30;
const LINK_EN_COK = 500;
/** Sunucudaki posts_link_gecerli kuralıyla aynı: "@" ve özel harf içeren site adları (taklit için kullanılır) kabul edilmez. */
const GECERLI = /^https?:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(?::\d{1,5})?(?:[/?#]\S*)?$/i;

/** Yazılan ya da yapıştırılan adresin tam hâli ("roteri.app" → "https://roteri.app"); geçersizse null. */
export function linkOku(ham: string): string | null {
  const t = ham.trim();
  if (!t) return null;
  const adres = /^https?:\/\//i.test(t) ? t.replace(/^https?/i, (s) => s.toLowerCase()) : `https://${t}`;
  return adres.length <= LINK_EN_COK && GECERLI.test(adres) ? adres : null;
}

/** Düğmede her zaman görünen gerçek site adı: "https://www.roteri.app/d/1" → "roteri.app". */
export const siteAdi = (adres: string): string => adres.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '').toLowerCase();

/** Link ya da adı topluluk kurallarına takılıyorsa nedeni; uygunsa null. */
export function linkEngeli(l: GonderiLinki): string | null {
  if (/^https?:\/\/(?:www\.)?(?:wa\.me\/\+?\d|api\.whatsapp\.com\/)/i.test(l.adres)) return 'Telefon numarası içeren link gönderide paylaşılamaz.';
  for (const metin of [l.ad, l.adres]) {
    const s = denetle(metin, 'forum');
    if (s.karar === 'ENGELLE' || s.karar === 'MASKELE') return `${s.neden ?? 'Topluluk kurallarına aykırı içerik'} nedeniyle bu link paylaşılamaz.`;
  }
  return null;
}
