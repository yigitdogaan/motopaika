import { useEffect, useState } from 'react';

import { useOturum } from './oturum';
import { supabase } from './supabase';

export type GonderilenDuyuru = { id: string; baslik: string; metin: string; sayi: number; zaman: string; gonderen: string | null };

/** Genel duyuru göndermeye yalnız admin ve üstü yetkili olanlar. */
export function useDuyuruYetkisi(): boolean {
  const { kullanici } = useOturum();
  const [var_, setVar] = useState(false);
  useEffect(() => {
    const db = supabase;
    if (!db || !kullanici) return setVar(false);
    let iptal = false;
    Promise.resolve(db.from('staff').select('role').eq('user_id', kullanici.id).maybeSingle()).then(({ data }) => {
      if (!iptal) setVar(data?.role === 'admin' || data?.role === 'super_admin');
    });
    return () => {
      iptal = true;
    };
  }, [kullanici]);
  return var_;
}

/** Duyuruyu tüm kullanıcılara bildirim olarak gönderir. Başarılıysa ulaşan kişi sayısını, değilse hata metnini döner. */
export async function duyuruGonder(baslik: string, metin: string): Promise<{ sayi?: number; hata?: string }> {
  if (!supabase) return { hata: 'Sunucu bağlantısı yok.' };
  const { data, error } = await supabase.rpc('admin_duyuru_gonder', { p_baslik: baslik, p_metin: metin });
  if (error) {
    const m = error.message ?? '';
    if (/cok sik/i.test(m)) return { hata: 'Az önce bir duyuru gönderildi. Bir dakika bekleyip tekrar dene.' };
    if (/yetki/i.test(m)) return { hata: 'Bu işlem için yetkin yok.' };
    if (/admin_duyuru_gonder|schema cache|function/i.test(m)) return { hata: 'Sunucu güncellemesi (veritabanı değişikliği) henüz uygulanmamış.' };
    return { hata: m };
  }
  return { sayi: Number(data) };
}

export async function duyuruListesi(): Promise<GonderilenDuyuru[]> {
  if (!supabase) return [];
  const { data } = await supabase.rpc('admin_duyuru_listesi', { p_limit: 20 });
  return ((data ?? []) as { id: string; title: string; body: string; sent_count: number; created_at: string; sender: string | null }[]).map((d) => ({
    id: d.id, baslik: d.title, metin: d.body, sayi: d.sent_count, zaman: d.created_at, gonderen: d.sender,
  }));
}
