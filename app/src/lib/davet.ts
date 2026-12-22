import { avatarAdresi } from './profil';
import { supabase } from './supabase';

export type Katilan = { id: string; ad: string; kullanici: string; avatarUrl?: string; zaman: string };
export type DavetOzeti = { kod: string; sayi: number; katilanlar: Katilan[]; davetEden: { id: string; ad: string } | null; kodGirilebilir: boolean };

/** Davet ekranı: kodum, davetimle gelenler, beni davet eden ve hâlâ kod girebilir miyim. Okunamazsa null. */
export async function davetOzeti(): Promise<DavetOzeti | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('davet_ozeti');
  type Satir = {
    kod: string;
    sayi: number;
    katilanlar: { id: string; ad: string; kullanici: string; avatar: string | null; zaman: string }[] | null;
    davet_eden: { id: string; ad: string } | null;
    kod_girilebilir: boolean;
  };
  const r = (Array.isArray(data) ? data[0] : data) as Satir | undefined;
  if (error || !r?.kod) return null;
  return {
    kod: r.kod,
    sayi: Number(r.sayi),
    katilanlar: (r.katilanlar ?? []).map((k) => ({ id: k.id, ad: k.ad, kullanici: k.kullanici, avatarUrl: avatarAdresi(k.avatar), zaman: k.zaman })),
    davetEden: r.davet_eden,
    kodGirilebilir: !!r.kod_girilebilir,
  };
}

/** uygun: kabul edilebilir · kendisi: kendi bağlantım · zaten: daha önce davetle geldim · gec: hesabım yeni değil. */
export type DavetDurumu = 'uygun' | 'kendisi' | 'zaten' | 'gec';
export type DavetEden = { id: string; ad: string; kullanici: string; avatarUrl?: string; durum: DavetDurumu; takipEdiyor: boolean };

export async function davetEdeniGetir(kod: string): Promise<DavetEden | 'yok' | 'hata'> {
  if (!supabase) return 'hata';
  try {
    const { data, error } = await supabase.rpc('davet_bilgisi', { p_kod: kod });
    if (error) return 'hata';
    const r = (data as { ad: string; id: string | null; kullanici: string; avatar: string | null; durum: DavetDurumu; takip_ediyor: boolean }[] | null)?.[0];
    if (!r?.id) return 'yok';
    return { id: r.id, ad: r.ad, kullanici: r.kullanici, avatarUrl: avatarAdresi(r.avatar), durum: r.durum, takipEdiyor: !!r.takip_ediyor };
  } catch {
    return 'hata';
  }
}

/** Daveti kabul eder; `takip` ise davet eden de takip edilir. Sunucuya ulaşılamazsa false. */
export async function davetKabul(kod: string, takip: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('davet_kabul', { p_kod: kod, p_takip: takip });
  return !error;
}
