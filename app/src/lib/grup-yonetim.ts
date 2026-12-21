import { avatarAdresi } from './profil';
import { supabase } from './supabase';

/** Mobil yönetim: grup başvuruları ve ad/etiket değişikliği talepleri (sunucuda admin_grup_* fonksiyonları). */
export type GrupBasvurusu = {
  tur: 'basvuru' | 'degisiklik';
  id: string;
  grupId: string;
  ad: string;
  etiket: string;
  eskiAd: string | null;
  eskiEtiket: string | null;
  fotoUrl?: string;
  aciklama: string | null;
  sehir: string | null;
  zaman: string;
  basvuranId: string | null;
  basvuranKullanici: string | null;
  basvuranAd: string | null;
  basvuranAvatar?: string;
  hesapTarihi: string | null;
  gonderiSayisi: number;
  acikSikayet: number;
  yaptirimSayisi: number;
};

/** Ret için hazır gerekçeler (panelde de aynı liste). */
export const GRUP_RED_GEREKCELERI = ['Uygunsuz ad', 'Uygunsuz fotoğraf', 'Etiket başka bir grubu ya da markayı taklit ediyor', 'Eksik bilgi', 'Diğer'];

export async function grupBasvurulari(): Promise<GrupBasvurusu[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('admin_grup_basvurulari');
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((x) => ({
    tur: x.tur as 'basvuru' | 'degisiklik',
    id: String(x.id),
    grupId: String(x.group_id),
    ad: String(x.name),
    etiket: String(x.tag),
    eskiAd: (x.eski_ad as string) ?? null,
    eskiEtiket: (x.eski_etiket as string) ?? null,
    fotoUrl: avatarAdresi(x.photo_path as string),
    aciklama: (x.description as string) ?? null,
    sehir: (x.city as string) ?? null,
    zaman: String(x.created_at),
    basvuranId: (x.basvuran_id as string) ?? null,
    basvuranKullanici: (x.basvuran_kullanici as string) ?? null,
    basvuranAd: (x.basvuran_ad as string) ?? null,
    basvuranAvatar: avatarAdresi(x.basvuran_avatar as string),
    hesapTarihi: (x.hesap_tarihi as string) ?? null,
    gonderiSayisi: Number(x.gonderi_sayisi ?? 0),
    acikSikayet: Number(x.acik_sikayet ?? 0),
    yaptirimSayisi: Number(x.yaptirim_sayisi ?? 0),
  }));
}

export async function grupKarar(tur: 'basvuru' | 'degisiklik', id: string, onay: boolean, neden?: string, fotoKaldir = false): Promise<string | null> {
  if (!supabase) return 'Sunucu bağlantısı yok.';
  const { error } = await supabase.rpc('admin_grup_karar', { p_tur: tur, p_id: id, p_onay: onay, p_neden: neden ?? null, p_foto_kaldir: fotoKaldir });
  if (!error) return null;
  const m = error.message;
  if (m.includes('basvuran 3 grupta')) return 'Başvuran şu an 3 gruba üye; onaylanamaz.';
  if (m.includes('etiket alinmis')) return 'Bu etiket artık başka bir grupta.';
  if (m.includes('gerekce gerekli')) return 'Reddederken bir gerekçe seç.';
  if (m.includes('basvuru yok') || m.includes('talep yok')) return 'Bu başvuru başka bir yetkili tarafından sonuçlandırılmış.';
  if (m.includes('yetki yok')) return 'Bu işlem için yetkin yok.';
  return 'İşlem yapılamadı. Biraz sonra tekrar dene.';
}
