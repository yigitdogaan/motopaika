import { supabase } from './supabase';

/** Katıldığın bitmiş sürüş için "iyiydi / sorun oldu" geri bildirimi. Başarılıysa true. */
export async function geriBildirimVer(postId: string, iyi: boolean): Promise<boolean> {
  if (!supabase) return true;
  const { data, error } = await supabase.rpc('surus_geri_bildirim', { p_post: postId, p_iyi: iyi });
  return !error && data === true;
}

/** Verilen sürüşler için daha önce verdiğim geri bildirimler (gönderi kimliği → iyi mi). */
export async function geriBildirimlerim(postIdleri: string[]): Promise<Record<string, boolean>> {
  if (!supabase || !postIdleri.length) return {};
  const { data } = await supabase.rpc('benim_geri_bildirimlerim', { p_posts: postIdleri });
  const harita: Record<string, boolean> = {};
  for (const r of (data ?? []) as { post_id: string; iyi: boolean }[]) harita[r.post_id] = r.iyi;
  return harita;
}

export type SurusOzeti = { surus: number; iyi: number };

/** Profildeki sürüş özeti: biten sürüşlerden kaçına katıldı/açtı, açtıklarında kaç kişi "iyiydi" dedi. */
export async function surusOzeti(kullaniciId: string): Promise<SurusOzeti | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('surus_ozeti', { p_user: kullaniciId });
  const satir = (Array.isArray(data) ? data[0] : data) as SurusOzeti | undefined;
  return error || !satir ? null : { surus: Number(satir.surus), iyi: Number(satir.iyi) };
}

export type BildirimTercihleri = { selam: boolean; yorum: boolean; surus: boolean; takip: boolean; yeniSurus: boolean; sabahHava: boolean; grup: boolean; grupSohbet: boolean; bahsetme: boolean };
export const VARSAYILAN_TERCIH: BildirimTercihleri = { selam: true, yorum: true, surus: true, takip: true, yeniSurus: false, sabahHava: false, grup: true, grupSohbet: true, bahsetme: true };

export async function tercihleriOku(uid: string): Promise<BildirimTercihleri> {
  if (!supabase) return VARSAYILAN_TERCIH;
  const { data } = await supabase.from('bildirim_tercihleri').select('*').eq('user_id', uid).maybeSingle();
  if (!data) return VARSAYILAN_TERCIH;
  return {
    selam: data.selam, yorum: data.yorum, surus: data.surus, takip: data.takip, yeniSurus: data.yeni_surus, sabahHava: data.sabah_hava ?? false,
    grup: data.grup ?? true, grupSohbet: data.grup_sohbet ?? true, bahsetme: data.bahsetme ?? true,
  };
}

export async function tercihleriKaydet(uid: string, t: BildirimTercihleri): Promise<boolean> {
  if (!supabase) return true;
  const { error } = await supabase
    .from('bildirim_tercihleri')
    .upsert({ user_id: uid, selam: t.selam, yorum: t.yorum, surus: t.surus, takip: t.takip, yeni_surus: t.yeniSurus, sabah_hava: t.sabahHava, grup: t.grup, grup_sohbet: t.grupSohbet, bahsetme: t.bahsetme, updated_at: new Date().toISOString() });
  return !error;
}
