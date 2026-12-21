/** Ses kaydının dalga görünümü: mikrofon düzeyi (dB) örneklerinden balonda çizilecek çubuklar. */

/** Balondaki çubuk sayısı (sunucu en çok 64 kabul eder). */
export const DALGA_ADET = 36;

/** Mikrofon düzeyini (-160…0 dB) 0–100 arasına çevirir; konuşma aralığı (-50…-5 dB) görünür kalsın diye uçlar kırpılır. */
export function duzey(db: number | undefined): number {
  if (db == null || !Number.isFinite(db)) return 0;
  return Math.round(Math.max(0, Math.min(1, (db + 50) / 45)) * 100);
}

/** Örnekleri `adet` çubuğa indirger (her çubukta en yüksek değer); az örnek varsa aralık tekrarlanır. */
export function dalgaOzetle(ornekler: number[], adet = DALGA_ADET): number[] {
  if (!ornekler.length) return [];
  return Array.from({ length: adet }, (_, i) => {
    const bas = Math.floor((i * ornekler.length) / adet);
    const son = Math.max(bas + 1, Math.floor(((i + 1) * ornekler.length) / adet));
    return Math.max(...ornekler.slice(bas, son));
  });
}
