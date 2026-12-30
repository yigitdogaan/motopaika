import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { supabase } from './supabase';

export type SurumDurumu = { tur: 'zorunlu' | 'onerilen'; magazaUrl: string; son: string } | null;

const VARSAYILAN_MAGAZA = Platform.select({
  ios: 'https://apps.apple.com/app/id6834788440',
  default: 'https://play.google.com/store/apps/details?id=app.roteri.mobil',
});

/** "1.2.10" → [1, 2, 10]; sayı olmayan parçalar 0 sayılır. */
function parcala(s: string): number[] {
  return s.split('.').map((p) => parseInt(p, 10) || 0);
}

/** a < b ise true. */
export function surumKucukMu(a: string, b: string): boolean {
  const x = parcala(a);
  const y = parcala(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}

/** Yüklü uygulamanın mağaza sürümü (OTA güncellemesinden etkilenmez). */
export function mevcutSurum(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '0.0.0';
}

/**
 * Sunucudaki en düşük/son sürümle karşılaştırır. Bağlantı yoksa ya da ayar okunamazsa null döner:
 * kullanıcı hiçbir zaman bir hata yüzünden kilitlenmez.
 */
export async function surumKontrolEt(): Promise<SurumDurumu> {
  if (!supabase || Platform.OS === 'web') return null;
  try {
    const { data, error } = await supabase
      .from('uygulama_ayari')
      .select('min_surum, son_surum, magaza_url')
      .eq('platform', Platform.OS)
      .maybeSingle();
    if (error || !data) return null;
    const ben = mevcutSurum();
    const magazaUrl = data.magaza_url || VARSAYILAN_MAGAZA!;
    if (surumKucukMu(ben, data.min_surum)) return { tur: 'zorunlu', magazaUrl, son: data.son_surum };
    if (surumKucukMu(ben, data.son_surum)) return { tur: 'onerilen', magazaUrl, son: data.son_surum };
    return null;
  } catch {
    return null;
  }
}
