import { avatarAdresi } from './profil';
import { supabase } from './supabase';

export type SurucuSonucu = { id: string; kullanici: string; ad: string; avatarUrl?: string };

/** PostgREST `or` süzgecinde özel anlamı olan karakterleri ve LIKE joker karakterlerini temizler. */
export function sorguyuTemizle(q: string): string {
  return q.replace(/[%_\\,()*"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
}

/** Kullanıcı adı ya da görünen ada göre sürücü arar. En çok 8 sonuç; Supabase yoksa (demo) boş döner. */
export async function surucuAra(q: string): Promise<SurucuSonucu[]> {
  const t = sorguyuTemizle(q);
  if (!supabase || t.length < 2) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_path')
    .or(`username.ilike.%${t}%,display_name.ilike.%${t}%`)
    .limit(8);
  if (error || !data) return [];
  return data.map((p) => ({
    id: p.id,
    kullanici: p.username,
    ad: p.display_name ?? p.username,
    avatarUrl: avatarAdresi(p.avatar_path),
  }));
}

export type SurucuAyrinti = SurucuSonucu & { motor?: string; sehir?: string; takipEdiyor: boolean };

/**
 * Arama ekranı için sürücüler: motoru, şehri ve onu takip edip etmediğim de gelir. Ek alanlar okunamazsa
 * sade aramaya düşer (sonuç yine gelir).
 */
export async function surucuAraAyrintili(q: string, benId?: string | null): Promise<SurucuAyrinti[]> {
  const t = sorguyuTemizle(q);
  if (!supabase || t.length < 2) return [];
  type S = { id: string; username: string; display_name: string | null; avatar_path: string | null; cities?: { name: string } | null; motorcycles?: { brand: string; model: string; created_at: string }[] | null };
  let satirlar: S[] = [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_path, cities(name), motorcycles(brand, model, created_at)')
    .or(`username.ilike.%${t}%,display_name.ilike.%${t}%`)
    .limit(12);
  if (!error && data) satirlar = data as unknown as S[];
  else return (await surucuAra(q)).map((s) => ({ ...s, takipEdiyor: false }));
  satirlar = satirlar.filter((s) => s.id !== benId);
  let takip = new Set<string>();
  if (benId && satirlar.length) {
    const { data: f } = await supabase.from('follows').select('followed_id').eq('follower_id', benId).in('followed_id', satirlar.map((s) => s.id));
    takip = new Set(((f ?? []) as { followed_id: string }[]).map((r) => r.followed_id));
  }
  return satirlar.map((p) => {
    const m = [...(p.motorcycles ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    return {
      id: p.id,
      kullanici: p.username,
      ad: p.display_name ?? p.username,
      avatarUrl: avatarAdresi(p.avatar_path),
      motor: m ? `${m.brand} ${m.model}` : undefined,
      sehir: p.cities?.name ?? undefined,
      takipEdiyor: takip.has(p.id),
    };
  });
}

/** @etiketteki kullanıcı adının profil kimliği (büyük/küçük harf fark etmez); yoksa null. */
export async function kullaniciAdindanId(ad: string): Promise<string | null> {
  if (!supabase) return null;
  // ilike'ta _ ve % joker sayılır; kaçırılır ki yalnız birebir ad eşleşsin.
  const { data } = await supabase.from('profiles').select('id').ilike('username', ad.replace(/[\\%_]/g, '\\$&')).limit(1);
  return (data as { id: string }[] | null)?.[0]?.id ?? null;
}
