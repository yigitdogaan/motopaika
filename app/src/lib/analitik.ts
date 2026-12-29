import { supabase } from './supabase';

/** Sunucudaki izinli olay adları (supabase: olay_say). Kullanıcı kimliği tutulmaz, yalnız günlük sayaç artar. */
export type OlayAdi =
  | 'uygulama_acildi'
  | 'ekran_akis'
  | 'ekran_harita'
  | 'ekran_mesajlar'
  | 'ekran_profil'
  | 'gonderi_paylasildi'
  | 'surus_paylasildi'
  | 'uyari_paylasildi'
  | 'surus_istegi'
  | 'uyari_oyu'
  | 'karsilama_bitti'
  | 'sehir_secildi'
  | 'davet_paylasildi'
  | 'davet_kabul'
  | 'surus_gorseli_paylasildi'
  | 'puan_istendi'
  /** Akışın üstündeki yaklaşan sürüş şeridine dokunma (sunucu izin listesinde yoksa sayılmaz). */
  | 'serit_dokunus';

const son: Partial<Record<OlayAdi, number>> = {};

/**
 * Olay sayacını bir artırır; hata olursa sessizce geçer, uygulamayı hiç etkilemez.
 * `sinirla`: aynı ekran olayı 20 sn içinde bir kez sayılır (sekmeler arası hızlı geçiş şişirmesin). Eylemler (paylaşım, oy) her seferinde sayılır.
 */
export function olay(ad: OlayAdi, sinirla = true): void {
  if (!supabase) return;
  const simdi = Date.now();
  if (sinirla && simdi - (son[ad] ?? 0) < 20_000) return;
  son[ad] = simdi;
  Promise.resolve(supabase.rpc('olay_say', { p_ad: ad })).catch(() => {});
}
