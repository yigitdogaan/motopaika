import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from './supabase';
import { mevcutSurum } from './surum-kontrol';

/** Sunucu son 3 dakikada nabzı gelen üyeyi çevrim içi sayar. */
const ARALIK_MS = 120_000;

/** Yalnız sürüm ve güncelleme bilgisi gider; hata olursa sessizce geçer (SQL henüz çalıştırılmamış olabilir). */
export function nabizGonder(): void {
  if (!supabase || Platform.OS === 'web') return;
  const guncelleme = Updates.isEmbeddedLaunch ? null : (Updates.createdAt?.toISOString() ?? null);
  Promise.resolve(supabase.rpc('nabiz', { p_platform: Platform.OS, p_surum: mevcutSurum(), p_guncelleme: guncelleme })).catch(() => {});
}

/** Giriş yapılmış ve uygulama ekrandayken 2 dakikada bir nabız gönderir; arka planda durur. */
export function useNabiz(uid: string | undefined): void {
  useEffect(() => {
    if (!uid) return;
    let t: ReturnType<typeof setInterval> | null = null;
    const dur = () => {
      if (t) clearInterval(t);
      t = null;
    };
    const basla = () => {
      if (t) return;
      nabizGonder();
      t = setInterval(nabizGonder, ARALIK_MS);
    };
    if (AppState.currentState !== 'background') basla();
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active') basla();
      else if (d === 'background') dur();
    });
    return () => {
      abone.remove();
      dur();
    };
  }, [uid]);
}
