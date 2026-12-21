import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from './supabase';

const ANAHTAR = 'roteri.yas.v1.';
/** Sunucu bu sürede yanıt vermezse uygulama bekletilmez; soru sonraki açılışta yeniden denenir. */
const BEKLEME_MS = 5000;

/**
 * 18 yaş onayı verilmiş mi? Verildiyse cihazda da saklanır, sonraki açılışlarda sunucuya sorulmaz.
 * Yanıt alınamazsa (ağ yok, tablo henüz kurulmamış) 'bilinmiyor' döner: kullanıcı engellenmez.
 */
export async function yasOnayiOku(uid: string): Promise<'var' | 'yok' | 'bilinmiyor'> {
  const db = supabase;
  if (!db) return 'var';
  try {
    if ((await AsyncStorage.getItem(ANAHTAR + uid)) === '1') return 'var';
  } catch {}
  let t: ReturnType<typeof setTimeout> | undefined;
  const sure = new Promise<'bilinmiyor'>((r) => {
    t = setTimeout(() => r('bilinmiyor'), BEKLEME_MS);
  });
  const sor = async (): Promise<'var' | 'yok' | 'bilinmiyor'> => {
    try {
      const { data, error } = await db.from('yas_onaylari').select('onay_at').eq('user_id', uid).maybeSingle();
      if (error) return 'bilinmiyor';
      if (!data) return 'yok';
      AsyncStorage.setItem(ANAHTAR + uid, '1').catch(() => {});
      return 'var';
    } catch {
      return 'bilinmiyor';
    }
  };
  return Promise.race([sor(), sure]).finally(() => clearTimeout(t));
}

/** Onayı kaydeder; başarılıysa true. Doğum tarihi istenmez, yalnız onay zamanı saklanır. */
export async function yasOnayla(uid: string): Promise<boolean> {
  if (!supabase) return true;
  const { error } = await supabase.rpc('yas_onayla');
  if (error) return false;
  AsyncStorage.setItem(ANAHTAR + uid, '1').catch(() => {});
  return true;
}
