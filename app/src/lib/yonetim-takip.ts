import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { GonderiLinki } from './gonderi-link';
import { useOturum } from './oturum';
import { supabase } from './supabase';

export type SikayetTuru = 'gonderi' | 'profil' | 'mesaj';
export type KuyrukDurumu = 'open' | 'handled';

export type Sayilar = { acik: number; acil: number; gecikmis: number; ortBeklemeDk: number };
export type KuyrukSatiri = {
  tur: SikayetTuru;
  id: string;
  kategori: string | null;
  onizleme: string;
  yazarId: string;
  yazarAd: string;
  yazarKullanici: string;
  anonim: boolean;
  sikayetSayisi: number;
  nedenler: Record<string, number>;
  acil: boolean;
  kaldirildi: boolean;
  ilkSikayet: string;
  sonIslem: string;
  ustlenenAd: string | null;
  ustlenenBen: boolean;
  oncekiYaptirim: number;
  geriAlinabilir: boolean;
};
export type SikayetDetayi = {
  icerik: { /** Şikâyet edilen mesajın türü ve dosyası (yalnız 'mesaj'). */ mesaj_turu?: string; medya?: string | null; kova?: string; metin: string | null; kategori: string | null; yer?: string | null; foto?: boolean; tarih: string; kaldirildi: boolean; kaldirmaNedeni?: string | null; anonim: boolean };
  sikayetler: { neden: string; not: string | null; kullanici: string; zaman: string; durum: string }[];
  yazar: { id: string; kullanici: string; ad: string | null; uyelik: string; gonderi: number; kaldirilan: number; sikayetAlinan: number; yaptirim: number; kisitli: boolean };
  ustlenen: { ad: string; ben: boolean } | null;
  geriAlinabilir: boolean;
};

/** Kuyruk gecikme eşiği: bu süreyi aşan açık şikâyet kırmızı gösterilir. */
export const GECIKME_SAAT = 24;

/* eslint-disable @typescript-eslint/no-explicit-any */
const kuyrukSatiri = (r: any): KuyrukSatiri => ({
  tur: r.tur,
  id: r.ref_id,
  kategori: r.kategori,
  onizleme: r.onizleme ?? '',
  yazarId: r.yazar_id,
  yazarAd: r.yazar_ad ?? r.yazar_kullanici,
  yazarKullanici: r.yazar_kullanici,
  anonim: !!r.anonim,
  sikayetSayisi: r.sikayet_sayisi,
  nedenler: r.nedenler ?? {},
  acil: !!r.acil,
  kaldirildi: !!r.kaldirildi,
  ilkSikayet: r.ilk_sikayet,
  sonIslem: r.son_islem,
  ustlenenAd: r.ustlenen_ad,
  ustlenenBen: !!r.ustlenen_ben,
  oncekiYaptirim: r.onceki_yaptirim ?? 0,
  geriAlinabilir: !!r.geri_alinabilir,
});

export async function yonetimKuyrugu(durum: KuyrukDurumu): Promise<KuyrukSatiri[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('yonetim_kuyruk', { p_durum: durum, p_limit: 60 });
  if (error) throw error;
  return ((data ?? []) as any[]).map(kuyrukSatiri);
}

export async function yonetimSayilari(): Promise<Sayilar | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('yonetim_sayilar');
  if (error) return null;
  const r = (data as any[] | null)?.[0];
  return r ? { acik: r.acik, acil: r.acil, gecikmis: r.gecikmis, ortBeklemeDk: r.ort_bekleme_dk } : null;
}

export async function yonetimDetayi(tur: SikayetTuru, id: string): Promise<SikayetDetayi> {
  if (!supabase) throw new Error('baglanti yok');
  const { data, error } = await supabase.rpc('yonetim_detay', { p_tur: tur, p_ref: id });
  if (error) throw error;
  const d = data as any;
  return {
    icerik: { ...d.icerik, kaldirmaNedeni: d.icerik.kaldirma_nedeni },
    sikayetler: d.sikayetler,
    yazar: { ...d.yazar, sikayetAlinan: d.yazar.sikayet_alinan },
    ustlenen: d.ustlenen,
    geriAlinabilir: d.geri_alinabilir,
  };
}

/** Kullanıcı adından profil kimliğini bulur (şikâyet edenin profiline gitmek için); bulunamazsa null. */
export async function kullaniciIdBul(kullanici: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.from('profiles').select('id').eq('username', kullanici).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

async function rpc(ad: string, args: Record<string, unknown>) {
  if (!supabase) throw new Error('baglanti yok');
  const { data, error } = await supabase.rpc(ad, args);
  if (error) throw error;
  return data;
}

export const sikayetUstlen = (tur: SikayetTuru, id: string, birak = false) => rpc('yonetim_ustlen', { p_tur: tur, p_ref: id, p_birak: birak });
export const sikayetReddet = (tur: SikayetTuru, id: string) =>
  tur === 'gonderi'
    ? rpc('admin_dismiss_reports', { p_post: id, p_note: null })
    : tur === 'mesaj'
      ? rpc('admin_dismiss_message_reports', { p_message: id, p_note: null })
      : rpc('admin_dismiss_user_reports', { p_user: id, p_note: null });
export const sikayetKaldir = (tur: SikayetTuru, id: string, neden: string) =>
  tur === 'mesaj' ? rpc('admin_remove_message', { p_message: id, p_reason: neden }) : rpc('admin_remove_post', { p_post: id, p_reason: neden });

/** Şikâyet edilen mesajdaki fotoğraf ya da sesin geçici adresi (yalnız yetkili ve yalnız şikâyet açıkken). */
export async function sikayetMedyaAdresi(kova: string, yol: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.storage.from(kova).createSignedUrl(yol, 600);
  return data?.signedUrl ?? null;
}
export const sikayetUyar = (tur: SikayetTuru, id: string, neden: string) => rpc('yonetim_uyar', { p_tur: tur, p_ref: id, p_neden: neden });
export const sikayetGeriAl = async (tur: SikayetTuru, id: string): Promise<boolean> => !!(await rpc('yonetim_geri_al', { p_tur: tur, p_ref: id }));

/** Şikâyet edilen gönderinin linki (kaldırılmış gönderide de); yoksa null. */
export async function gonderiLinki(id: string): Promise<GonderiLinki | null> {
  if (!supabase) return null;
  const { data } = await supabase.rpc('admin_gonderi_linki', { p_post: id });
  const r = data as { url?: string; ad?: string } | null;
  return r?.url && r.ad ? { adres: r.url, ad: r.ad } : null;
}

/** Oturumdaki hesap yönetim ekibinde mi? (staff tablosunda kendi satırı okunabilir.) */
export function useYetkili(): boolean {
  const { kullanici } = useOturum();
  const uid = supabase ? kullanici?.id : undefined;
  const [yetkili, setYetkili] = useState(false);
  useEffect(() => {
    if (!supabase || !uid) {
      setYetkili(false);
      return;
    }
    let iptal = false;
    supabase
      .from('staff')
      .select('role')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data }) => {
        if (!iptal) setYetkili(!!data);
      });
    return () => {
      iptal = true;
    };
  }, [uid]);
  return yetkili;
}

/** Yetkili hesaplar için açık şikâyet sayaçları: açılışta, uygulama öne gelince ve her dakika yenilenir. */
export function useYonetimSayilari(yetkili: boolean, tetik?: unknown) {
  const [sayilar, setSayilar] = useState<Sayilar | null>(null);
  const yenile = useCallback(async () => {
    if (!yetkili) return;
    setSayilar(await yonetimSayilari());
  }, [yetkili]);
  useEffect(() => {
    if (!yetkili) {
      setSayilar(null);
      return;
    }
    yenile();
    const t = setInterval(yenile, 60000);
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active') yenile();
    });
    return () => {
      clearInterval(t);
      abone.remove();
    };
  }, [yetkili, yenile, tetik]);
  return { sayilar, yenile };
}

export function beklemeMetni(iso: string): string {
  const dk = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (dk < 60) return `${dk} dk`;
  const sa = Math.round(dk / 60);
  return sa < 48 ? `${sa} sa` : `${Math.round(sa / 24)} gün`;
}
export const gecikmisMi = (iso: string) => Date.now() - new Date(iso).getTime() > GECIKME_SAAT * 3600000;

/** Detay ekranında yapılan son işlem: kuyruğa dönünce "Geri al" çubuğu bununla gösterilir. */
export type SonIslem = { tur: SikayetTuru; id: string; metin: string; zaman: number };
let sonIslem: SonIslem | null = null;
export const sonIslemKaydet = (m: Omit<SonIslem, 'zaman'>) => {
  sonIslem = { ...m, zaman: Date.now() };
};
export function sonIslemAl(): SonIslem | null {
  const s = sonIslem;
  sonIslem = null;
  return s && Date.now() - s.zaman < 60000 ? s : null;
}
