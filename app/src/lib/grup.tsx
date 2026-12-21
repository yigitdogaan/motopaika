import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { gorselKucult } from './gorsel';
import { useOturum } from './oturum';
import { avatarAdresi } from './profil';
import { supabase } from './supabase';

/**
 * Gruplar (kulüpler): başvuru, katılma, üyelik, görünen etiket, grup ligi.
 * Yazım sunucudaki security definer fonksiyonlarla yapılır (supabase/migrations/…_gruplar.sql).
 */

export const GRUP_SINIRI = 3;
export const ETIKET_DESENI = /^[A-ZÇĞİÖŞÜ0-9]{2,5}$/;
export const GRUP_AD_EN_AZ = 3;
export const GRUP_AD_EN_COK = 30;
export const GRUP_ACIKLAMA_EN_COK = 160;

export type GrupRol = 'owner' | 'admin' | 'member';
export type GrupDurumu = 'pending' | 'active' | 'rejected' | 'suspended' | 'closed';
export type EtiketDurumu = 'musait' | 'gecersiz' | 'uygunsuz' | 'ayrilmis' | 'alinmis';
export type GrupSiralama = 'puan' | 'uye' | 'yeni';

export type GrupOzeti = {
  id: string; ad: string; etiket: string; fotoUrl?: string; sehir: string | null; sehirId: number | null;
  uyeSayisi: number; sira: number | null; puan: number; durum: 'uye' | 'istek' | null;
};
export type GrupDetayi = {
  id: string; ad: string; etiket: string; fotoYol: string | null; fotoUrl?: string; aciklama: string | null;
  sehirId: number | null; sehir: string | null; uyeSayisi: number; enCokUye: number; durum: GrupDurumu; kurulus: string;
  kurucuId: string | null; kurucuAd: string | null; kurucuKullanici: string | null; rolum: GrupRol | null;
  istekBekliyor: boolean; beklemeBitis: string | null; yerDolu: boolean; sira: number | null; puan: number;
  sohbetId: string | null; bekleyenIstek: number; devirBana: boolean; devirKime: string | null; gorunen: boolean;
  degisiklikAd: string | null; degisiklikEtiket: string | null;
};
export type GrupUyesi = { id: string; kullaniciAdi: string; ad: string; avatarUrl?: string; sehir: string | null; rol: GrupRol; katilma: string; katki: number | null };
export type Grubum = {
  id: string; ad: string; etiket: string; fotoUrl?: string; rol: GrupRol; gorunen: boolean; katilma: string;
  uyeSayisi: number; durum: GrupDurumu; sohbetId: string | null; kilitBitis: string | null;
};
export type GrupIstegi = {
  id: string; kullaniciId: string; kullaniciAdi: string; ad: string; avatarUrl?: string; sehir: string | null;
  motor: string | null; not: string | null; zaman: string; grupSayisi: number;
};
export type GrupLigSatiri = { sira: number; id: string; ad: string; etiket: string; fotoUrl?: string; uyeSayisi: number; puan: number };
export type GrupKatkisi = { id: string; ad: string; avatarUrl?: string; puan: number };
export type GrupLigDurumum = {
  id: string; ad: string; etiket: string; fotoUrl?: string; uyeSayisi: number; sira: number | null; puan: number;
  kalan: number; benimKatki: number; katkilar: GrupKatkisi[];
};
export type Basvurum = {
  id: string; ad: string; etiket: string; fotoYol: string | null; fotoUrl?: string; aciklama: string | null;
  sehirId: number | null; durum: 'pending' | 'rejected'; redNedeni: string | null; zaman: string;
};
export type Sonuc<T = true> = { veri?: T; hata?: string };

/** Etiketi sunucudaki biçime getirir: # atılır, Türkçe harfler korunarak büyük harf (şile → ŞİLE). */
export function etiketDuzelt(t: string): string {
  const harita: Record<string, string> = { i: 'İ', ı: 'I', ş: 'Ş', ç: 'Ç', ğ: 'Ğ', ö: 'Ö', ü: 'Ü' };
  return t
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '')
    .replace(/[iışçğöü]/g, (h) => harita[h] ?? h)
    .toUpperCase();
}

export const grupFotoAdresi = (yol: string | null | undefined) => avatarAdresi(yol);

const HATALAR: [string, string][] = [
  ['bekleyen basvuru var', 'Zaten incelemede bir grup başvurun var.'],
  ['grup siniri', 'En çok 3 gruba üye olabilirsin. Yeni bir gruba katılmak için önce birinden ayrıl ya da bekleyen isteğini geri çek.'],
  ['etiket alinmis', 'Bu etiket başka bir grupta. Başka bir etiket dene.'],
  ['etiket ayrilmis', 'Bu etiket kullanılamaz. Başka bir etiket dene.'],
  ['etiket gecersiz', 'Etiket 2 ile 5 karakter olmalı; yalnızca harf ve rakam.'],
  ['etiket uygunsuz', 'Bu etiket topluluk kurallarına uygun değil.'],
  ['uygunsuz icerik', 'Yazdıkların topluluk kurallarına uygun değil.'],
  ['gecersiz ad', 'Grup adı 3 ile 30 karakter olmalı.'],
  ['gecersiz foto', 'Fotoğraf yüklenemedi, tekrar dene.'],
  ['foto gerekli', 'Grubun bir fotoğrafı olmalı.'],
  ['aciklama uzun', 'Açıklama en çok 160 karakter olabilir.'],
  ['kisitli', 'Hesabın kısıtlı olduğu için bu işlemi şu an yapamazsın.'],
  ['grup dolu', 'Grup üye sınırına ulaştı.'],
  ['bekleme suresi', 'Bu gruba bir süre yeniden istek gönderemezsin.'],
  ['istek zaten var', 'İsteğin zaten gönderildi.'],
  ['istek yok', 'Bu istek artık geçerli değil.'],
  ['zaten uye', 'Zaten bu grubun üyesisin.'],
  ['kisi 3 grupta', 'Bu sürücü 3 gruba üye; şu an kabul edilemiyor.'],
  ['kurucu once devretmeli', 'Ayrılmadan önce kuruculuğu bir üyeye devretmelisin.'],
  ['kurucu grubu kapatmali', 'Grupta senden başka üye yok. Ayrılmak yerine grubu kapatabilirsin.'],
  ['yonetici siniri', 'Bir grupta en çok 3 grup yöneticisi olabilir.'],
  ['bekleyen talep var', 'Önceki ad ya da etiket talebin hâlâ inceleniyor.'],
  ['degisiklik yok', 'Ad ya da etikette bir değişiklik yok.'],
  ['grup aktif degil', 'Bu grup artık aktif değil.'],
  ['teklif yok', 'Bu teklif artık geçerli değil.'],
  ['uye degil', 'Bu grubun üyesi değilsin.'],
  ['cikarilamaz', 'Bu üye gruptan çıkarılamaz.'],
  ['gecersiz uye', 'Bu üye için bu işlem yapılamaz.'],
  ['yetki yok', 'Bu işlem için yetkin yok.'],
  ['giris gerekli', 'Önce giriş yapmalısın.'],
];

function hataMetni(m: string | undefined): string {
  const t = m ?? '';
  const bekleme = t.match(/bekleme (\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (bekleme) {
    const [y, a, g] = bekleme[1].split('-');
    return `Görünen etiketini ${g}.${a}.${y} ${bekleme[2]} sonrasında değiştirebilirsin.`;
  }
  for (const [k, v] of HATALAR) if (t.includes(k)) return v;
  if (/network|fetch|timeout/i.test(t)) return 'İnternet bağlantını kontrol edip tekrar dene.';
  return 'Bir sorun oluştu. Biraz sonra tekrar dene.';
}

async function cagir<T = unknown>(ad: string, args?: Record<string, unknown>): Promise<Sonuc<T>> {
  if (!supabase) return { hata: 'Gruplar için internet bağlantısı gerekli.' };
  try {
    const { data, error } = await supabase.rpc(ad, args);
    if (error) return { hata: hataMetni(error.message) };
    return { veri: data as T };
  } catch (e) {
    return { hata: hataMetni(String(e)) };
  }
}

const sayi = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const sayiYaDaBos = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// ───────────────────────── Başvuru ─────────────────────────

export async function etiketMusait(etiket: string, grupId?: string): Promise<EtiketDurumu | null> {
  const r = await cagir<string>('grup_etiket_musait', { p_tag: etiket, p_grup: grupId ?? null });
  return (r.veri as EtiketDurumu) ?? null;
}

/** Grup fotoğrafı kişinin kendi avatar klasörüne yüklenir (sunucu yolu doğrular). */
export async function grupFotoYukle(uid: string, uri: string): Promise<string | null> {
  if (!supabase) return null;
  try {
    const buf = await (await fetch(await gorselKucult(uri, 1080))).arrayBuffer();
    if (buf.byteLength < 2 * 1024) return null;
    const yol = `${uid}/grup-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(yol, buf, { contentType: 'image/jpeg' });
    return error ? null : yol;
  } catch {
    return null;
  }
}

export async function grupBasvur(b: { ad: string; etiket: string; fotoYol: string; aciklama: string; sehirId: number | null }): Promise<Sonuc<string>> {
  return cagir<string>('grup_basvur', { p_ad: b.ad.trim(), p_etiket: etiketDuzelt(b.etiket), p_foto: b.fotoYol, p_aciklama: b.aciklama.trim(), p_sehir: b.sehirId });
}

export const basvuruGeriAl = () => cagir('grup_basvuru_geri_al');

export async function benimBasvurum(): Promise<Basvurum | null> {
  const r = await cagir<Record<string, unknown>[]>('benim_grup_basvurum');
  const x = r.veri?.[0];
  if (!x) return null;
  return {
    id: String(x.id), ad: String(x.name), etiket: String(x.tag), fotoYol: (x.photo_path as string) ?? null,
    fotoUrl: grupFotoAdresi(x.photo_path as string), aciklama: (x.description as string) ?? null,
    sehirId: sayiYaDaBos(x.city_id), durum: x.status as 'pending' | 'rejected', redNedeni: (x.reject_reason as string) ?? null, zaman: String(x.created_at),
  };
}

// ───────────────────────── Listeleme ve profil ─────────────────────────

export async function grupListesi(o: { arama?: string; sehirId?: number | null; siralama?: GrupSiralama; sayfa?: number }): Promise<Sonuc<GrupOzeti[]>> {
  const r = await cagir<Record<string, unknown>[]>('grup_listesi', {
    p_arama: o.arama?.trim() || null, p_sehir: o.sehirId ?? null, p_siralama: o.siralama ?? 'puan', p_limit: 30, p_offset: (o.sayfa ?? 0) * 30,
  });
  if (r.hata) return { hata: r.hata };
  return {
    veri: (r.veri ?? []).map((x) => ({
      id: String(x.id), ad: String(x.name), etiket: String(x.tag), fotoUrl: grupFotoAdresi(x.photo_path as string),
      sehir: (x.city as string) ?? null, sehirId: sayiYaDaBos(x.city_id), uyeSayisi: sayi(x.member_count),
      sira: sayiYaDaBos(x.sira), puan: sayi(x.puan), durum: (x.durum as 'uye' | 'istek' | null) ?? null,
    })),
  };
}

export async function grupDetay(id: string): Promise<Sonuc<GrupDetayi | null>> {
  const r = await cagir<Record<string, unknown>[]>('grup_detay', { p_id: id });
  if (r.hata) return { hata: r.hata };
  const x = r.veri?.[0];
  if (!x) return { veri: null };
  return {
    veri: {
      id: String(x.id), ad: String(x.name), etiket: String(x.tag), fotoYol: (x.photo_path as string) ?? null,
      fotoUrl: grupFotoAdresi(x.photo_path as string), aciklama: (x.description as string) ?? null,
      sehirId: sayiYaDaBos(x.city_id), sehir: (x.city as string) ?? null, uyeSayisi: sayi(x.member_count), enCokUye: sayi(x.max_members),
      durum: x.status as GrupDurumu, kurulus: String(x.kurulus), kurucuId: (x.owner_id as string) ?? null,
      kurucuAd: (x.owner_ad as string) ?? null, kurucuKullanici: (x.owner_kullanici as string) ?? null,
      rolum: (x.benim_rol as GrupRol) ?? null, istekBekliyor: x.istek_durumu === 'pending', beklemeBitis: (x.bekleme_bitis as string) ?? null,
      yerDolu: !!x.yer_dolu, sira: sayiYaDaBos(x.sira), puan: sayi(x.puan), sohbetId: (x.chat_room_id as string) ?? null,
      bekleyenIstek: sayi(x.bekleyen_istek), devirBana: !!x.devir_bana, devirKime: (x.devir_kime as string) ?? null,
      gorunen: !!x.gorunen, degisiklikAd: (x.degisiklik_ad as string) ?? null, degisiklikEtiket: (x.degisiklik_etiket as string) ?? null,
    },
  };
}

export async function grupUyeleri(id: string): Promise<GrupUyesi[]> {
  const r = await cagir<Record<string, unknown>[]>('grup_uyeleri', { p_id: id });
  return (r.veri ?? []).map((x) => ({
    id: String(x.user_id), kullaniciAdi: String(x.username), ad: (x.display_name as string)?.trim() || String(x.username),
    avatarUrl: avatarAdresi(x.avatar_path as string), sehir: (x.city as string) ?? null, rol: x.role as GrupRol,
    katilma: String(x.joined_at), katki: sayiYaDaBos(x.katki),
  }));
}

export async function gruplarim(kullaniciId?: string): Promise<Grubum[] | null> {
  const r = await cagir<Record<string, unknown>[]>('gruplarim', { p_user: kullaniciId ?? null });
  if (r.hata) return null;
  return (r.veri ?? []).map((x) => ({
    id: String(x.id), ad: String(x.name), etiket: String(x.tag), fotoUrl: grupFotoAdresi(x.photo_path as string),
    rol: x.role as GrupRol, gorunen: !!x.gorunen, katilma: String(x.joined_at), uyeSayisi: sayi(x.member_count),
    durum: x.status as GrupDurumu, sohbetId: (x.chat_room_id as string) ?? null, kilitBitis: (x.kilit_bitis as string) ?? null,
  }));
}

export async function grupIstekleri(id: string): Promise<GrupIstegi[]> {
  const r = await cagir<Record<string, unknown>[]>('grup_istekleri', { p_id: id });
  return (r.veri ?? []).map((x) => ({
    id: String(x.id), kullaniciId: String(x.user_id), kullaniciAdi: String(x.username),
    ad: (x.display_name as string)?.trim() || String(x.username), avatarUrl: avatarAdresi(x.avatar_path as string),
    sehir: (x.city as string) ?? null, motor: (x.motor as string) ?? null, not: (x.note as string) ?? null,
    zaman: String(x.created_at), grupSayisi: sayi(x.grup_sayisi),
  }));
}

export async function grupSurusIdleri(id: string): Promise<string[]> {
  const r = await cagir<string[]>('grup_surus_idleri', { p_id: id });
  return (r.veri ?? []).map(String);
}

export async function bekleyenIstekSayisi(): Promise<number> {
  const r = await cagir<number>('grup_bekleyen_istekler');
  return sayi(r.veri);
}

// ───────────────────────── Katılma ve üyelik ─────────────────────────

export const istekGonder = (id: string, not?: string) => cagir('grup_istek_gonder', { p_id: id, p_not: not?.trim() || null });
export const istekGeriAl = (id: string) => cagir('grup_istek_geri_al', { p_id: id });
export const istekYanitla = (istekId: string, kabul: boolean) => cagir('grup_istek_yanitla', { p_istek: istekId, p_kabul: kabul });
export const grupAyril = (id: string) => cagir('grup_ayril', { p_id: id });
export const uyeCikar = (id: string, uye: string) => cagir('grup_uye_cikar', { p_id: id, p_uye: uye });
export const rolDegistir = (id: string, uye: string, rol: 'admin' | 'member') => cagir('grup_rol_degistir', { p_id: id, p_uye: uye, p_rol: rol });
export const gorunenGrupSec = (id: string) => cagir('gorunen_grup_sec', { p_id: id });

// ───────────────────────── Kurucu işlemleri ─────────────────────────

export const grupGuncelle = (id: string, g: { fotoYol: string; aciklama: string; sehirId: number | null }) =>
  cagir('grup_guncelle', { p_id: id, p_foto: g.fotoYol, p_aciklama: g.aciklama.trim(), p_sehir: g.sehirId });
export const degisiklikTalebi = (id: string, ad: string, etiket: string) =>
  cagir('grup_degisiklik_talebi', { p_id: id, p_ad: ad.trim(), p_etiket: etiketDuzelt(etiket) });
export const grupDevret = (id: string, uye: string | null) => cagir('grup_devret', { p_id: id, p_uye: uye });
export const devirYanitla = (id: string, kabul: boolean) => cagir('grup_devir_yanitla', { p_id: id, p_kabul: kabul });
export const grupKapat = (id: string) => cagir('grup_kapat', { p_id: id });
export const grupSikayet = (id: string, neden: string, detay?: string) => cagir('grup_sikayet_et', { p_id: id, p_neden: neden, p_detay: detay ?? null });

/** Grup sohbetini sessize alır: saat sayısı; null kaldırır, 0 "her zaman". */
export async function sohbetiSessizeAl(odaId: string, saat: number | null): Promise<boolean> {
  if (!supabase) return false;
  const { data: oturum } = await supabase.auth.getUser();
  const uid = oturum.user?.id;
  if (!uid) return false;
  const bitis = saat === null ? null : saat === 0 ? '9999-12-31T00:00:00Z' : new Date(Date.now() + saat * 3600_000).toISOString();
  const { error } = await supabase.from('chat_members').update({ muted_until: bitis }).eq('room_id', odaId).eq('user_id', uid);
  return !error;
}

// ───────────────────────── Grup ligi ─────────────────────────

export async function grupLigListesi(donem: 'hafta' | 'tum'): Promise<GrupLigSatiri[] | null> {
  const r = await cagir<Record<string, unknown>[]>('grup_lig_listesi', { p_donem: donem });
  if (r.hata) return null;
  return (r.veri ?? []).map((x) => ({
    sira: sayi(x.sira), id: String(x.group_id), ad: String(x.name), etiket: String(x.tag),
    fotoUrl: grupFotoAdresi(x.photo_path as string), uyeSayisi: sayi(x.member_count), puan: sayi(x.puan),
  }));
}

export async function grupLigBenim(donem: 'hafta' | 'tum'): Promise<GrupLigDurumum | null> {
  const r = await cagir<Record<string, unknown>[]>('grup_lig_benim', { p_donem: donem });
  const x = r.veri?.[0];
  if (!x) return null;
  return {
    id: String(x.group_id), ad: String(x.name), etiket: String(x.tag), fotoUrl: grupFotoAdresi(x.photo_path as string),
    uyeSayisi: sayi(x.member_count), sira: sayiYaDaBos(x.sira), puan: sayi(x.puan), kalan: sayi(x.kalan), benimKatki: sayi(x.benim_katki),
    katkilar: ((x.katkilar as { user_id: string; ad: string; avatar_path: string | null; puan: number }[]) ?? []).map((k) => ({
      id: k.user_id, ad: k.ad, avatarUrl: avatarAdresi(k.avatar_path), puan: Number(k.puan),
    })),
  };
}

// ───────────────────────── Sağlayıcı: etiket önbelleği ve gruplarım ─────────────────────────

type EtiketBilgisi = { grupId: string; etiket: string } | null;
type Baglam = {
  etiket: (kullaniciId: string) => EtiketBilgisi | undefined;
  iste: (kullaniciId: string) => void;
  gruplar: Grubum[];
  bekleyen: number;
  yenile: () => void;
};

const GrupBaglami = createContext<Baglam>({ etiket: () => undefined, iste: () => {}, gruplar: [], bekleyen: 0, yenile: () => {} });

/**
 * Ad yanındaki etiketler: ekrandaki kişilerin etiketleri tek `grup_etiketleri` çağrısıyla toplanıp uygulama boyunca saklanır.
 * Ayrıca kendi gruplarım ve kurucusu/yöneticisi olduğum gruplardaki bekleyen istek sayısı burada tutulur.
 */
export function GrupSaglayici({ children }: { children: ReactNode }) {
  const { kullanici } = useOturum();
  const uid = supabase ? kullanici?.id : undefined;
  const onbellek = useRef(new Map<string, EtiketBilgisi>());
  const kuyruk = useRef(new Set<string>());
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [surum, setSurum] = useState(0);
  const [gruplar, setGruplar] = useState<Grubum[]>([]);
  const [bekleyen, setBekleyen] = useState(0);
  const son = useRef(0);

  const topla = useCallback(async () => {
    zamanlayici.current = null;
    const idler = [...kuyruk.current].filter((id) => !onbellek.current.has(id)).slice(0, 200);
    kuyruk.current.clear();
    if (!idler.length || !supabase) return;
    for (const id of idler) onbellek.current.set(id, null);
    const { data } = await supabase.rpc('grup_etiketleri', { p_kullanicilar: idler });
    for (const r of (data ?? []) as { user_id: string; group_id: string; tag: string }[]) {
      onbellek.current.set(r.user_id, { grupId: r.group_id, etiket: r.tag });
    }
    setSurum((s) => s + 1);
  }, []);

  const iste = useCallback(
    (id: string) => {
      if (!uid || !id || onbellek.current.has(id) || kuyruk.current.has(id)) return;
      kuyruk.current.add(id);
      if (!zamanlayici.current) zamanlayici.current = setTimeout(topla, 60);
    },
    [uid, topla],
  );

  const yenile = useCallback(() => {
    if (!uid) return;
    son.current = Date.now();
    // Etiketler grup değişince eskiyebilir; önbellek yenilemede boşaltılır.
    onbellek.current.clear();
    setSurum((s) => s + 1);
    gruplarim()
      .then((g) => {
        if (g) setGruplar(g);
      })
      .catch(() => {});
    bekleyenIstekSayisi()
      .then(setBekleyen)
      .catch(() => {});
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      onbellek.current.clear();
      setGruplar([]);
      setBekleyen(0);
      return;
    }
    yenile();
    const aralik = setInterval(yenile, 5 * 60_000);
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active' && Date.now() - son.current > 60_000) yenile();
    });
    return () => {
      clearInterval(aralik);
      abone.remove();
    };
  }, [uid, yenile]);

  const deger = useMemo<Baglam>(
    () => ({ etiket: (id) => onbellek.current.get(id), iste, gruplar, bekleyen, yenile }),
    // surum değişince tüketiciler yeniden çizilsin
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [iste, gruplar, bekleyen, yenile, surum],
  );
  return <GrupBaglami.Provider value={deger}>{children}</GrupBaglami.Provider>;
}

/** Kişinin görünen grubunun etiketi (yoksa null). Anonim içerikte çağırmayın. */
export function useGrupEtiketi(kullaniciId?: string | null): EtiketBilgisi {
  const b = useContext(GrupBaglami);
  const deger = kullaniciId ? b.etiket(kullaniciId) : null;
  useEffect(() => {
    if (kullaniciId && deger === undefined) b.iste(kullaniciId);
  }, [kullaniciId, deger, b]);
  return deger ?? null;
}

export function useGruplarim(): { gruplar: Grubum[]; bekleyen: number; yenile: () => void } {
  const b = useContext(GrupBaglami);
  return { gruplar: b.gruplar, bekleyen: b.bekleyen, yenile: b.yenile };
}

/** Grup kurarken onaylanan kurallar (form içindeki "Grup kuralları" sayfasında gösterilir). */
export const GRUP_KURALLARI: string[] = [
  'Grup adı, etiketi, fotoğrafı ve açıklaması topluluk kurallarına uygun olmalı; küfür, hakaret ve nefret içeremez.',
  'Resmî bir kulübü, markayı ya da başka bir grubu taklit eden ad ve etiket kullanılamaz.',
  'Grup sohbetinde ve etkinliklerde trafikte tehlikeli davranış özendirilmez.',
  'Kurucu ve grup yöneticileri üyelerin katılma isteklerini adil biçimde değerlendirir.',
  'Ad ve etiket değişiklikleri Roteri yönetiminin onayından sonra yayına girer. Eski etiket 90 gün boyunca grubun bağlantısına yönlenir.',
  'Aktif grubun adı, etiketi, fotoğrafı, şehri, açıklaması ve üye sayısı grup bağlantısında (roteri.app/g) herkese açık görünür.',
  'Kurallara aykırı gruplar yönetim tarafından askıya alınabilir ya da kapatılabilir.',
];
