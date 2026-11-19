import type { IkonAdi } from '@/components/ikon';
import { supabase } from './supabase';

/** Yol / trafik uyarısı türleri: gönderi formunda seçilir, haritada türe göre simgeyle gösterilir. */
export type UyariTuru = 'polis' | 'kaza' | 'yol_calismasi';

export type UyariBilgisi = {
  id: UyariTuru;
  ad: string;
  /** Formda ve haritadaki pinde gösterilen sade simge. */
  ikon: IkonAdi;
  /** Haritada kaç saat görünür kalır (gönderi akışta kalmaya devam eder). */
  omurSaat: number;
};

export const UYARI_TURLERI: UyariBilgisi[] = [
  { id: 'polis', ad: 'Polis / Radar', ikon: 'polis', omurSaat: 6 },
  { id: 'kaza', ad: 'Kaza', ikon: 'kaza', omurSaat: 3 },
  { id: 'yol_calismasi', ad: 'Yol çalışması', ikon: 'yolCalismasi', omurSaat: 48 },
];

export function uyariBilgisi(id: string | undefined | null): UyariBilgisi | undefined {
  return UYARI_TURLERI.find((t) => t.id === id);
}

/** Uyarının haritadaki ömrü dolduysa true. */
export function uyariPasifMi(g: { kategori: string; uyariTuru?: UyariTuru; olusturma?: string }): boolean {
  const b = uyariBilgisi(g.uyariTuru);
  if (g.kategori !== 'uyari' || !b || !g.olusturma) return false;
  return Date.now() - new Date(g.olusturma).getTime() > b.omurSaat * 3600_000;
}

export type UyariOyu = { orada: number; gecti: number; /** Benim oyum: true = hâlâ orada, false = geçti, null = oy vermedim. */ benim: boolean | null };

/** Bir uyarı, "geçti" diyenler en az 3 kişi ve "hâlâ orada" diyenlerden fazlaysa haritadan kalkar. */
export function oylaPasifMi(o: UyariOyu | undefined): boolean {
  return !!o && o.gecti >= 3 && o.gecti > o.orada;
}

/** Verilen uyarıların oy sayıları ve benim oylarım (kimliğe göre). Oy yoksa kayıt gelmez. */
export async function uyariOyOzeti(postIdleri: string[]): Promise<Record<string, UyariOyu>> {
  if (!supabase || !postIdleri.length) return {};
  const { data } = await supabase.rpc('uyari_oy_ozeti', { p_posts: postIdleri });
  const harita: Record<string, UyariOyu> = {};
  for (const r of (data ?? []) as { post_id: string; orada: number; gecti: number; benim: boolean | null }[]) {
    harita[r.post_id] = { orada: Number(r.orada), gecti: Number(r.gecti), benim: r.benim };
  }
  return harita;
}

/** "Hâlâ orada" (true) ya da "Geçti" (false) oyu verir; başarılıysa true. */
export async function uyariOyla(postId: string, orada: boolean): Promise<boolean> {
  if (!supabase) return true;
  const { data, error } = await supabase.rpc('uyari_oyla', { p_post: postId, p_orada: orada });
  return !error && data === true;
}
