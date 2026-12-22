export type PuanKaydi = {
  /** Uygulamanın açıldığı farklı gün sayısı ve son sayılan gün. */
  gun: number;
  sonGun: string;
  /** Uygunluğun en son denetlendiği gün (günde bir kez bakılır). */
  sonBakis: string;
  sonIstek: number | null;
  sonSorun: number | null;
};

const GUN = 86_400_000;
/** İki istek arası en az süre. */
export const PUAN_ARASI_GUN = 120;
/** "Sorun oldu" diyen kişiden bu süre istenmez. */
export const SORUN_BEKLEME_GUN = 14;

/**
 * Puan istemek için uygun mu? En az 3 farklı gün kullanmış ve bir sürüşü tamamlamış ya da 10 farklı gün kullanmış olmalı.
 * `surus` null ise sürüş sayısı henüz bilinmiyordur: sunucuya sormaya değer mi diye bakılır.
 */
export function puanUygunMu(k: PuanKaydi, surus: number | null, simdi = Date.now()): boolean {
  if (k.sonIstek && simdi - k.sonIstek < PUAN_ARASI_GUN * GUN) return false;
  if (k.sonSorun && simdi - k.sonSorun < SORUN_BEKLEME_GUN * GUN) return false;
  if (k.gun >= 10) return true;
  return k.gun >= 3 && (surus === null || surus >= 1);
}
