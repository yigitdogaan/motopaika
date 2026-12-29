import { useEffect, useState } from 'react';

import { gorselKucult } from './gorsel';
import { supabase } from './supabase';
import { zamanYazi } from './zaman';

export type Profil = {
  id: string;
  kullaniciAdi: string;
  ad: string;
  bio: string;
  sehirId: number | null;
  sehir: string | null;
  avatarYol: string | null;
  avatarUrl?: string;
};
export type MotorFoto = { id: string; yol: string; url: string };
export type GarajMotor = { id: string; marka: string; model: string; yil: number | null; km: number | null; lakap: string | null; fotolar: MotorFoto[]; /** Eklenme zamanı (ISO); en eskisi ana motordur. */ olusturma?: string };
export type MotorAlanlari = { marka: string; model: string; yil: number | null; km: number | null; lakap: string };
export const MOTOR_FOTO_MAKS = 8;
export type GonderiOzeti = { id: string; metin: string; konum: string; zaman: string; selam: number; kategori: string; anonim: boolean };

export function avatarAdresi(yol: string | null | undefined): string | undefined {
  if (!yol || !supabase) return undefined;
  return supabase.storage.from('avatars').getPublicUrl(yol).data.publicUrl;
}

export async function profilGetir(id: string): Promise<Profil | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, bio, avatar_path, city_id, cities(name)')
    .eq('id', id)
    .maybeSingle();
  if (!data) return null;
  const sehir = (data.cities as unknown as { name: string } | null)?.name ?? null;
  return {
    id: data.id,
    kullaniciAdi: data.username,
    ad: data.display_name ?? data.username,
    bio: data.bio ?? '',
    sehirId: data.city_id,
    sehir,
    avatarYol: data.avatar_path,
    avatarUrl: avatarAdresi(data.avatar_path),
  };
}

export async function profilGuncelle(
  id: string,
  alanlar: { display_name?: string | null; bio?: string | null; city_id?: number | null; avatar_path?: string | null },
): Promise<string | null> {
  if (!supabase) return 'Supabase yapılandırılmamış.';
  const { error } = await supabase.from('profiles').update(alanlar).eq('id', id);
  return error ? error.message : null;
}

export async function sehirleriGetir(): Promise<{ id: number; ad: string }[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('cities').select('id, name').order('name');
  return (data ?? []).map((s: { id: number; name: string }) => ({ id: s.id, ad: s.name })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
}

/** Fotoğrafı avatars deposuna yükler; yolu döner (hata olursa null). */
export async function avatarYukle(uid: string, uri: string): Promise<string | null> {
  if (!supabase) return null;
  try {
    // Avatar en çok indirilen görseldir ve listelerde küçük çizilir; 640 piksel tam ekranda da yeterlidir.
    const buf = await (await fetch(await gorselKucult(uri, 640))).arrayBuffer();
    const yol = `${uid}/${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(yol, buf, { contentType: 'image/jpeg' });
    return error ? null : yol;
  } catch {
    return null;
  }
}

const motorFotoAdresi = (yol: string) => supabase!.storage.from('motor-photos').getPublicUrl(yol).data.publicUrl;

export async function motorlariGetir(id: string): Promise<GarajMotor[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('motorcycles')
    .select('id, brand, model, year, km, nickname, created_at, motorcycle_photos(id, path, position, created_at)')
    .eq('owner_id', id)
    .order('created_at');
  type F = { id: string; path: string; position: number; created_at: string };
  const motorlar = (data ?? []).map((m: { id: string; brand: string; model: string; year: number | null; km: number | null; nickname: string | null; created_at?: string; motorcycle_photos: F[] | null }) => ({
    id: m.id,
    olusturma: m.created_at,
    marka: m.brand,
    model: m.model,
    yil: m.year,
    km: m.km,
    lakap: m.nickname,
    fotolar: [...(m.motorcycle_photos ?? [])]
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
      .map((f) => ({ id: f.id, yol: f.path, url: motorFotoAdresi(f.path) })),
  }));
  // Bozuk (neredeyse boş) dosyalar Android'de resim çözücüyü çökertebilir; boyutu küçük olanlar gösterilmez.
  await Promise.all(
    motorlar.map(async (m: GarajMotor) => {
      const saglam = await Promise.all(m.fotolar.map((f) => fotoSaglamMi(f.url)));
      m.fotolar = m.fotolar.filter((_, i) => saglam[i]);
    }),
  );
  return motorlar;
}

/** Yükleme sırasında boyut denetimi 6 Kasım 2026'da geldi; dosya adındaki zamana göre sonrakiler yeniden sorulmaz. */
const YUKLEME_DENETIMI = Date.UTC(2026, 10, 10);
export function fotoDenetimiGerekli(url: string): boolean {
  const an = Number(/\/(\d{13})-[^/]*$/.exec(url)?.[1]);
  return !(an >= YUKLEME_DENETIMI);
}

/** HEAD ile dosya boyutuna bakar; ağ hatasında fotoğrafı saklı tutar. Yalnız eski dosyalarda ağa gider. */
async function fotoSaglamMi(url: string): Promise<boolean> {
  if (!fotoDenetimiGerekli(url)) return true;
  try {
    const kontrol = new AbortController();
    const zamanAsimi = setTimeout(() => kontrol.abort(), 4000);
    const r = await fetch(url, { method: 'HEAD', signal: kontrol.signal }).finally(() => clearTimeout(zamanAsimi));
    if (!r.ok) return false;
    const baslik = r.headers.get('content-length');
    return baslik === null ? true : Number(baslik) >= 5 * 1024;
  } catch {
    return true;
  }
}

/** Fotoğrafı motor-photos deposuna yükleyip motora bağlar; hata mesajı ya da null döner. */
export async function motorFotoEkle(uid: string, motorId: string, uri: string): Promise<string | null> {
  if (!supabase) return 'Supabase yapılandırılmamış.';
  try {
    const buf = await (await fetch(await gorselKucult(uri))).arrayBuffer();
    // Boş ya da bozuk okunan dosya yüklenmesin (cihazdaki resim çözücüyü çökertebilir).
    if (buf.byteLength < 5 * 1024) return 'Fotoğraf okunamadı, başka bir fotoğraf dene.';
    const yol = `${uid}/${motorId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const { error: ue } = await supabase.storage.from('motor-photos').upload(yol, buf, { contentType: 'image/jpeg' });
    if (ue) return ue.message;
    const { error } = await supabase.from('motorcycle_photos').insert({ motorcycle_id: motorId, owner_id: uid, path: yol });
    if (error) {
      await supabase.storage.from('motor-photos').remove([yol]);
      return error.message;
    }
    return null;
  } catch {
    return 'Fotoğraf yüklenemedi.';
  }
}

export async function motorFotoSil(foto: MotorFoto): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('motorcycle_photos').delete().eq('id', foto.id);
  if (error) return false;
  await supabase.storage.from('motor-photos').remove([foto.yol]);
  return true;
}

/** Fotoğrafı kapak yapar (listede en öne alır). */
export async function motorKapakYap(motorId: string, fotoId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.from('motorcycle_photos').select('position').eq('motorcycle_id', motorId).order('position', { ascending: true }).limit(1).maybeSingle();
  const { error } = await supabase.from('motorcycle_photos').update({ position: (data?.position ?? 0) - 1 }).eq('id', fotoId);
  return !error;
}

export async function motorEkleDb(uid: string, a: MotorAlanlari): Promise<string | null> {
  if (!supabase) return 'Supabase yapılandırılmamış.';
  const { error } = await supabase.from('motorcycles').insert({
    owner_id: uid,
    brand: a.marka.trim(),
    model: a.model.trim(),
    year: a.yil,
    km: a.km,
    nickname: a.lakap.trim() || null,
  });
  return error ? error.message : null;
}

/** Motoru ekler; yeni motorun kimliğini (fotoğraf yüklemek için) ya da hatayı döner. */
export async function motorEkleIdli(uid: string, a: MotorAlanlari): Promise<{ id?: string; hata?: string }> {
  if (!supabase) return { hata: 'Supabase yapılandırılmamış.' };
  const { data, error } = await supabase
    .from('motorcycles')
    .insert({ owner_id: uid, brand: a.marka.trim(), model: a.model.trim(), year: a.yil, km: a.km, nickname: a.lakap.trim() || null })
    .select('id')
    .single();
  return error || !data ? { hata: error?.message ?? 'Motor eklenemedi.' } : { id: data.id as string };
}

/** Ana motor = garajdaki en eski motor; bu motoru en başa alır (eklenme zamanını en eskiden bir saniye önceye çeker). */
export async function anaMotorYap(motorId: string, motorlar: GarajMotor[]): Promise<boolean> {
  if (!supabase) return false;
  const enEski = motorlar.reduce<number | null>((t, m) => {
    const z = m.olusturma ? new Date(m.olusturma).getTime() : null;
    return z === null ? t : t === null ? z : Math.min(t, z);
  }, null);
  const yeni = new Date((enEski ?? Date.now()) - 1000).toISOString();
  const { error } = await supabase.from('motorcycles').update({ created_at: yeni }).eq('id', motorId);
  return !error;
}

export async function motorGuncelleDb(id: string, a: MotorAlanlari): Promise<string | null> {
  if (!supabase) return 'Supabase yapılandırılmamış.';
  const { error } = await supabase
    .from('motorcycles')
    .update({ brand: a.marka.trim(), model: a.model.trim(), year: a.yil, km: a.km, nickname: a.lakap.trim() || null })
    .eq('id', id);
  return error ? error.message : null;
}

export async function motorSilDb(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('motorcycles').delete().eq('id', id);
  return !error;
}

/** benim: kendi tüm gönderilerim (anonimler dahil); değilse yazarın anonim olmayan gönderileri. */
export async function gonderileriGetir(id: string, benim: boolean): Promise<GonderiOzeti[]> {
  if (!supabase) return [];
  let q = supabase.from('feed_posts').select('id, body, place, created_at, salute_count, category, is_anonymous').order('created_at', { ascending: false }).limit(100);
  q = benim ? q.eq('is_mine', true) : q.eq('author_id', id);
  const { data } = await q;
  return (data ?? []).map((r: { id: string; body: string; place: string | null; created_at: string; salute_count: number; category: string; is_anonymous: boolean }) => ({
    id: r.id, metin: r.body, konum: r.place || 'Konum belirtilmedi', zaman: zamanYazi(r.created_at), selam: Number(r.salute_count), kategori: r.category, anonim: r.is_anonymous,
  }));
}

export async function gonderiSil(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('posts').delete().eq('id', id);
  return !error;
}

export async function engelliMi(uid: string, hedef: string): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', uid).eq('blocked_id', hedef).maybeSingle();
  return !!data;
}

export async function engelle(uid: string, hedef: string, engel: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { error } = engel
    ? await supabase.from('user_blocks').insert({ blocker_id: uid, blocked_id: hedef })
    : await supabase.from('user_blocks').delete().eq('blocker_id', uid).eq('blocked_id', hedef);
  return !error;
}

/** Profili şikâyet eder. Aynı kişiyi ikinci kez bildirmek 'zaten' döner. */
export async function profilSikayet(uid: string, hedef: string, neden: string, not?: string): Promise<'tamam' | 'zaten' | 'hata'> {
  if (!supabase) return 'tamam';
  const { error } = await supabase
    .from('user_reports')
    .insert({ reported_id: hedef, reporter_id: uid, reason: neden.slice(0, 100), detail: not?.trim() ? not.trim().slice(0, 300) : null });
  if (!error) return 'tamam';
  return error.code === '23505' ? 'zaten' : 'hata';
}

export type TakipOzeti = { takipci: number; takip: number; takipEdiyor: boolean; karsilikli: boolean };

/** Takipçi sayısı, takip ettikleri ve ben bu kişiyi takip ediyor muyum. */
export async function takipOzeti(id: string): Promise<TakipOzeti | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('takip_ozeti', { p_user: id });
  const r = Array.isArray(data) ? data[0] : data;
  if (error || !r) return null;
  return { takipci: Number(r.takipci), takip: Number(r.takip), takipEdiyor: !!r.takip_ediyor, karsilikli: !!r.karsilikli };
}

export type TakipKisisi = { id: string; ad: string; kullaniciAdi: string; avatarUrl?: string };

/**
 * Takipçi ('takipci') ya da takip edilen ('takip') listesi. Yalnız kendi profilinde ya da karşılıklı takipleşilen kişilerin
 * profilinde dolu döner (sunucu denetler); aksi halde boş liste gelir.
 */
export async function takipListesi(id: string, tur: 'takipci' | 'takip'): Promise<TakipKisisi[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('takip_listesi', { p_user: id, p_tur: tur });
  if (error || !Array.isArray(data)) return null;
  return data.map((r: { id: string; display_name: string | null; username: string; avatar_path: string | null }) => ({
    id: r.id,
    ad: r.display_name?.trim() || r.username,
    kullaniciAdi: r.username,
    avatarUrl: avatarAdresi(r.avatar_path),
  }));
}

export type TakipSatiri = TakipKisisi & { motor?: string; sehir?: string; takipEdiyorum: boolean; beniTakipEdiyor: boolean };

/** Takip listesi, satır başına motor, şehir ve iki yönlü takip bilgisiyle (Takip et / Takiptesin, Karşılıklı). */
export async function takipListesiAyrintili(id: string, tur: 'takipci' | 'takip', benId?: string | null): Promise<TakipSatiri[] | null> {
  const liste = await takipListesi(id, tur);
  if (!liste || !supabase) return liste ? liste.map((k) => ({ ...k, takipEdiyorum: false, beniTakipEdiyor: false })) : null;
  const idler = liste.map((k) => k.id);
  if (!idler.length) return [];
  const [ayr, benden, bana] = await Promise.all([
    supabase.from('profiles').select('id, cities(name), motorcycles(brand, model, created_at)').in('id', idler),
    benId ? supabase.from('follows').select('followed_id').eq('follower_id', benId).in('followed_id', idler) : Promise.resolve({ data: [] }),
    benId ? supabase.from('follows').select('follower_id').eq('followed_id', benId).in('follower_id', idler) : Promise.resolve({ data: [] }),
  ]);
  type A = { id: string; cities?: { name: string } | null; motorcycles?: { brand: string; model: string; created_at: string }[] | null };
  const harita = new Map(((ayr.data ?? []) as unknown as A[]).map((a) => [a.id, a]));
  const takipEttiklerim = new Set(((benden.data ?? []) as { followed_id: string }[]).map((r) => r.followed_id));
  const takipcilerim = new Set(((bana.data ?? []) as { follower_id: string }[]).map((r) => r.follower_id));
  return liste.map((k) => {
    const a = harita.get(k.id);
    const m = [...(a?.motorcycles ?? [])].sort((x, y) => x.created_at.localeCompare(y.created_at))[0];
    return { ...k, motor: m ? `${m.brand} ${m.model}` : undefined, sehir: a?.cities?.name ?? undefined, takipEdiyorum: takipEttiklerim.has(k.id), beniTakipEdiyor: takipcilerim.has(k.id) };
  });
}

/** Takip eder / takibi bırakır; başarılıysa true. */
export async function takipDegistir(uid: string, hedef: string, takipEt: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { error } = takipEt
    ? await supabase.from('follows').insert({ follower_id: uid, followed_id: hedef })
    : await supabase.from('follows').delete().eq('follower_id', uid).eq('followed_id', hedef);
  // Zaten takip ediyorsa (çift dokunuş) başarılı sayılır.
  return !error || error.code === '23505';
}

/** Oturumdaki kullanıcının avatar adresi (yorum ve mesaj yazma alanında). Bir kez okunur, bellekte tutulur. */
let benimAvatar: { id: string; url?: string } | null = null;
export function useBenimAvatarim(kullaniciId?: string | null): string | undefined {
  const [url, setUrl] = useState<string | undefined>(benimAvatar && benimAvatar.id === kullaniciId ? benimAvatar.url : undefined);
  useEffect(() => {
    if (!kullaniciId || (benimAvatar && benimAvatar.id === kullaniciId)) return;
    let iptal = false;
    profilGetir(kullaniciId).then((p) => {
      benimAvatar = { id: kullaniciId, url: p?.avatarUrl };
      if (!iptal) setUrl(p?.avatarUrl);
    });
    return () => {
      iptal = true;
    };
  }, [kullaniciId]);
  return url;
}
