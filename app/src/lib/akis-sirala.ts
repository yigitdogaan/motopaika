import { MESAFE_BILINMIYOR } from './akis-filtre';
import type { AkisGonderisi } from './akis';
import { uyariPasifMi } from './uyari';

/**
 * "Sana Özel" sıralaması. Bütün gönderiler görünür, yalnız sırası değişir; hesap telefonda yapılır.
 * Puan birimi: 1 puan ≈ 8 saatlik tazelik. Katsayılar buradan ayarlanır.
 */
const SAAT = 3600_000;
const TAZELIK_SAAT = 8;
const YEREL = new Set<string>(['surus', 'yolcu', 'uyari']);

export type SiralamaBaglami = { simdi: number; /** Takip edilenlerin kimlikleri. */ takipler: ReadonlySet<string>; /** Kullanıcının şehri (konumundan). */ sehir?: string };

const zamani = (iso?: string) => (iso ? new Date(iso).getTime() : NaN);

/** Yakınlık puanı: buluşma ve uyarıda etkisi büyük, sohbet ve teknikte küçük. Konum bilinmiyorsa şehre bakılır. */
function yakinlik(g: AkisGonderisi, sehir?: string): number {
  const yerel = YEREL.has(g.kategori);
  if (g.mesafeKm < MESAFE_BILINMIYOR) {
    if (g.mesafeKm <= 15) return yerel ? 2 : 0.5;
    if (g.mesafeKm <= 50) return yerel ? 1.4 : 0.4;
    if (g.mesafeKm <= 150) return yerel ? 0.3 : 0;
    return yerel ? -1.5 : 0;
  }
  if (!sehir || !g.sehir) return 0;
  if (g.sehir === sehir) return yerel ? 1.2 : 0.4;
  return yerel ? -1.5 : 0;
}

export function gonderiPuani(g: AkisGonderisi, b: SiralamaBaglami): number {
  const an = zamani(g.olusturma);
  const saat = Number.isNaN(an) ? 0 : Math.max(0, (b.simdi - an) / SAAT);
  const etkilesim = g.selam + 2.5 * g.yorumSayisi + 2 * (g.geliyorum ?? 0);
  let p = Math.log(1 + etkilesim) - saat / TAZELIK_SAAT + yakinlik(g, b.sehir);
  if (g.yazarId && b.takipler.has(g.yazarId)) p += 1.2;
  // Henüz ilgi görmemiş yeni gönderiye ilk saatlerde şans.
  if (etkilesim === 0 && saat < 6) p += 0.8;
  // Kendi yeni gönderisini paylaşan kişi onu üstte görsün.
  if (g.benim && saat < 1) p += 2.5;
  const bas = zamani(g.baslangic);
  if ((g.kategori === 'surus' || g.kategori === 'yolcu') && !Number.isNaN(bas)) {
    const kalan = (bas - b.simdi) / SAAT;
    // Planlı sürüş haftalar önce de paylaşılır: başlangıcı yaklaştıkça yükselir.
    if (kalan >= 0 && kalan <= 48) p += 0.3 + 1.2 * (1 - kalan / 48);
    else if (kalan < -2) p -= 1;
  }
  if (g.yolcuEslesti) p -= 2;
  if (g.kategori === 'uyari') p += uyariPasifMi(g) ? -2 : saat < 3 ? 1 : 0;
  return p;
}

/** Çekiliş için paylaşılıp ilgi görmemiş gönderi: listenin en altına iner. Paylaşan kendi gönderisini yerinde görür. */
export const cekilisGonderisiMi = (g: AkisGonderisi) => !!g.cekilis && !g.benim && g.selam + 2.5 * g.yorumSayisi < 8;

/** Roteri'nin son resmî gönderisini, ne kadar eski olursa olsun, listenin başına alır. `hepsi`: süzülmemiş gönderiler. */
export function sonResmiyiBasa(liste: AkisGonderisi[], hepsi: AkisGonderisi[]): AkisGonderisi[] {
  let son: AkisGonderisi | undefined;
  for (const g of hepsi) if (g.resmi && (!son || (g.olusturma ?? '') > (son.olusturma ?? ''))) son = g;
  if (!son || liste[0]?.id === son.id) return liste;
  return [son, ...liste.filter((g) => g.id !== son.id)];
}

const grup = (g?: AkisGonderisi) => (g?.kategori === 'yolcu' ? 'surus' : g?.kategori);

/** Puana göre sıralar; aynı kişinin ve aynı türün gönderileri art arda yığılmaz. Girdiyi değiştirmez. */
export function sanaOzelSirala(liste: AkisGonderisi[], b: SiralamaBaglami): AkisGonderisi[] {
  // Üstteki şeritte zaten görünen buluşma akışın başını da kaplamasın.
  const seritte = new Set(yaklasanlar(liste, b).map((g) => g.id));
  const kalan = liste.map((g) => ({ g, p: gonderiPuani(g, b) - (seritte.has(g.id) ? 2 : 0) })).sort((x, y) => y.p - x.p);
  const sonuc: AkisGonderisi[] = [];
  while (kalan.length) {
    const son3 = sonuc.slice(-3);
    const [s1, s2] = [sonuc[sonuc.length - 1], sonuc[sonuc.length - 2]];
    let en = 0;
    let enPuan = -Infinity;
    // Liste puana göre sıralı: cezasız puanı bile en iyiyi geçemeyenlere bakmaya gerek yok.
    for (let i = 0; i < kalan.length && kalan[i].p > enPuan; i++) {
      const { g, p } = kalan[i];
      let q = p;
      if (g.yazarId && son3.some((x) => x.yazarId === g.yazarId)) q -= 1.5;
      if (grup(s1) === grup(g)) q -= grup(s2) === grup(g) ? 1.7 : 0.7;
      if (q > enPuan) {
        en = i;
        enPuan = q;
      }
    }
    sonuc.push(kalan.splice(en, 1)[0].g);
  }
  return sonuc;
}

/** Belirli bir anda dondurulmuş sıra: okurken kartlar yer değiştirmez (selam verince, gönderiden dönünce). */
export type DonukSira = { idler: string[]; an: number };

/**
 * Dondurulmuş sırayı uygular. Sonradan düşen yeni gönderiler en üste, sonradan yüklenen eskiler en alta gelir
 * (ikisi de kendi içinde yeniden eskiye).
 */
export function donukSirayiUygula(liste: AkisGonderisi[], sira: DonukSira): AkisGonderisi[] {
  const yer = new Map(sira.idler.map((id, i) => [id, i]));
  const bilinen: AkisGonderisi[] = [];
  const yeni: AkisGonderisi[] = [];
  const eski: AkisGonderisi[] = [];
  for (const g of liste) {
    if (yer.has(g.id)) bilinen.push(g);
    else if (zamani(g.olusturma) >= sira.an - 60_000) yeni.push(g);
    else eski.push(g);
  }
  bilinen.sort((a, b) => yer.get(a.id)! - yer.get(b.id)!);
  const tarih = (a: AkisGonderisi, b: AkisGonderisi) => (b.olusturma ?? '').localeCompare(a.olusturma ?? '');
  return [...yeni.sort(tarih), ...bilinen, ...eski.sort(tarih)];
}

/** Şeritte gösterilen en çok buluşma sayısı ve en uzak mesafe (km). */
const SERIT_ADET = 5;
const SERIT_KM = 100;
/** Anlık sürüş paylaşıldıktan sonra şeritte kaldığı süre (saat). */
const ANLIK_SAAT = 2;

/** Akışın üstündeki şerit: bugün ve yarının yakındaki sürüşleri ve artçı ilanları, başlangıç saatine göre. */
export function yaklasanlar(liste: AkisGonderisi[], b: Pick<SiralamaBaglami, 'simdi' | 'sehir'>): AkisGonderisi[] {
  const gun = new Date(b.simdi);
  const yarinSonu = new Date(gun.getFullYear(), gun.getMonth(), gun.getDate() + 2).getTime();
  return liste
    .filter((g) => {
      if ((g.kategori !== 'surus' && g.kategori !== 'yolcu') || g.yolcuEslesti) return false;
      const bas = zamani(g.baslangic);
      if (Number.isNaN(bas) || bas >= yarinSonu) return false;
      if (g.surusTuru === 'anlik' ? b.simdi - bas > ANLIK_SAAT * SAAT : bas < b.simdi) return false;
      if (g.mesafeKm < MESAFE_BILINMIYOR) return g.mesafeKm <= SERIT_KM;
      return !b.sehir || !g.sehir || g.sehir === b.sehir;
    })
    .sort((x, y) => zamani(x.baslangic) - zamani(y.baslangic))
    .slice(0, SERIT_ADET);
}
