const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** Anlık sürüş bu kadar saat sonra "anı" sayılır. */
const ANLIK_SURE_SAAT = 3;

export type GorselYazilari = {
  /** true: sürüş geride kaldı, görsel anı olarak hazırlanır. */
  bitti: boolean;
  etiket: string;
  /** En büyük yazı: buluşmada saat, anıda yer. */
  buyuk: string;
  tarih: string;
  cagri: string;
};

/** Sürüş görselindeki yazılar: başlamadan önce davet ("PAZAR 09:30"), sonra anı ("Şile"). Yer ilçe düzeyindedir. */
export function gorselYazilari(g: { surusTuru?: 'anlik' | 'planli'; baslangic?: string; olusturma?: string; konum?: string }, simdi = Date.now()): GorselYazilari {
  const planli = g.surusTuru === 'planli' && !!g.baslangic;
  const d = new Date((planli ? g.baslangic : (g.baslangic ?? g.olusturma)) ?? simdi);
  const bitti = simdi > d.getTime() + (planli ? 0 : ANLIK_SURE_SAAT * 3_600_000);
  const tarih = `${d.getDate()} ${AYLAR[d.getMonth()]} ${GUNLER[d.getDay()]}`;
  const saat = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (bitti) return { bitti, etiket: 'Yoldaydık', buyuk: yerAdi(g.konum) || GUNLER[d.getDay()], tarih, cagri: 'Bir sonrakine sen de gel' };
  return { bitti, etiket: planli ? 'Birlikte sürüyoruz' : 'Şu an yoldayız', buyuk: saat, tarih, cagri: 'Sen de katıl' };
}

/** "Şile, İstanbul" → "Şile"; koordinat ya da boş yer adı yazılmaz. */
export function yerAdi(konum: string | undefined): string {
  const y = (konum ?? '').split(',')[0].trim();
  return !y || y === 'Konum belirtilmedi' || /^-?\d+([.,]\d+)?$/.test(y) ? '' : y;
}
