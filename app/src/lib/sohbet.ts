import { Alert } from 'react-native';

import { gorselKucult } from './gorsel';
import { avatarAdresi } from './profil';
import { supabase } from './supabase';
import { kapakYolu, videoDosyalari, videoYukle, type HazirVideo } from './video';
import { moderasyonUyarisi } from './moderasyon/uygula';
import { hizUyarisi } from './yonetim';

/** system: grup sohbetindeki gri bilgi mesajı ("Ali gruba katıldı"). */
export type MesajTuru = 'text' | 'image' | 'location' | 'system' | 'audio' | 'video';
export type Oda = {
  id: string;
  ad: string;
  /** grup: sürüş sohbeti; kulup: kalıcı grubun (kulübün) sohbeti. */
  tur: 'dm' | 'grup' | 'kulup';
  postId: string | null;
  uye: number;
  son: string;
  sonTur: MesajTuru | null;
  zaman: string | null;
  okunmamis: number;
  bekleyen: number;
  karsiId: string | null;
  karsiAvatar?: string;
  /** Sürüş grubunun fotoğrafı (sahibi ekler) ya da kulübün fotoğrafı. */
  foto?: string;
  grupId?: string;
  etiket?: string;
  sessiz?: boolean;
  /** Okunmamış mesajlarda etiketlendim, bana yanıt verildi ya da @herkes yazıldı. */
  bahsedildi?: boolean;
};
export type OdaUye = { id: string; kullaniciAdi: string; ad: string; avatarUrl?: string; sehir: string | null; motor: string | null; sahip: boolean };
export type IstekDurumu = 'pending' | 'accepted' | 'declined';
export type SahipIstek = { kullaniciId: string; kullaniciAdi: string; ad: string; sehir: string | null; motorlar: string | null; durum: IstekDurumu; /** İsteğin geldiği an (ISO). */ zaman?: string };
/** Yanıtlanan mesajın balonda görünen özeti. */
export type YanitOzeti = { id: string; yazarId: string; yazar: string; metin: string; tur: MesajTuru; tekSefer?: boolean; silindi?: boolean };
/** Tepki kodları (sunucudaki listeyle aynı) ve simgeleri. */
export const TEPKILER = { selam: '✌️', tamam: '👍', kalp: '❤️', gulme: '😂', vay: '😮', dua: '🙏' } as const;
export type TepkiKodu = keyof typeof TEPKILER;
export type Mesaj = {
  id: string; yazarId: string; yazar: string; metin: string; zaman: string; tur: MesajTuru; fotoUrl?: string; enlem?: number; boylam?: number;
  /** Gönderilirken geçici gösterilen mesaj. */ bekliyor?: boolean;
  /** Yazıldıktan sonra düzenlendi. */ duzenlendi?: boolean;
  /** Silindi: yazan mı sildi, grup yöneticisi/yetkili mi. Metin sunucuda yer tutucuyla değişmiştir. */ silindi?: 'sender' | 'admin';
  /** Yanıtlanan mesaj; kimlik var özet yoksa (katılmadan önceki mesaj) "görünmüyor" yazılır. */ yanitId?: string; yanit?: YanitOzeti;
  /** Kişi kimliği → tepki kodu. */ tepkiler?: Record<string, string>;
  /** @herkes yazıldı. */ herkes?: boolean;
  /** Sesli mesaj ve video: depodaki yol (30 gün sonra silinen videoda boş), süre; seste dalga (0–100). Videonun kapağı `fotoUrl`'dir. */ medyaYolu?: string; sureMs?: number; dalga?: number[];
  /** Tek seferlik fotoğraf: kaç kişi açtı, ben açtım mı. */ tekSefer?: boolean; acanSayisi?: number; actim?: boolean;
};

type MesajSatir = {
  id: string; sender_id: string; body: string; created_at: string; kind: MesajTuru;
  media_path: string | null; lat: number | null; lng: number | null;
  edited_at?: string | null; deleted_at?: string | null; deleted_by?: 'sender' | 'admin' | null;
  reply_to?: string | null; tepkiler?: Record<string, string> | null; herkes?: boolean | null; sure_ms?: number | null; dalga?: number[] | null;
  tek_sefer?: boolean | null; acan_sayisi?: number | null;
  profiles: { username: string; display_name: string | null } | null;
};
// Tüm sütunlar: düzenleme/silme sütunları henüz olmayan bir sunucuda da sorgu bozulmaz.
const MESAJ_ALANLARI = '*, profiles(username, display_name)';
/** chat-media özel kovadır: fotoğraflar 1 saatlik imzalı adreslerle gösterilir. */
async function imzaliAdresler(yollar: string[]): Promise<Map<string, string>> {
  const harita = new Map<string, string>();
  if (!supabase || !yollar.length) return harita;
  const { data } = await supabase.storage.from('chat-media').createSignedUrls([...new Set(yollar)], 3600);
  for (const d of data ?? []) if (d.path && d.signedUrl) harita.set(d.path, d.signedUrl);
  return harita;
}

const adi = (p: MesajSatir['profiles']) => p?.display_name ?? p?.username ?? 'Sürücü';
/** Gönderen adları: canlı gelen mesajda profil için ek sorgu atmamak için bilinenler burada tutulur. */
const adOnbellek = new Map<string, string>();
export const bilinenAd = (kullaniciId: string): string | undefined => adOnbellek.get(kullaniciId);
/** Alıntı özetleri: yanıtlanan mesaj ekranda yoksa bile yeniden sorgulanmasın. */
const ozetler = new Map<string, YanitOzeti>();
const ozetle = (m: Mesaj): YanitOzeti => ({ id: m.id, yazarId: m.yazarId, yazar: m.yazar, metin: m.metin, tur: m.tur, tekSefer: m.tekSefer, silindi: !!m.silindi });
/** Alıntıda ve sohbet listesinde görünen kısa metin. */
export function ozetMetni(m: { tur: MesajTuru; metin: string; tekSefer?: boolean; silindi?: unknown }): string {
  if (m.silindi) return 'Silinen mesaj';
  if (m.tur === 'image') return m.tekSefer ? 'Tek seferlik fotoğraf' : 'Fotoğraf';
  if (m.tur === 'audio') return 'Sesli mesaj';
  if (m.tur === 'video') return 'Video';
  if (m.tur === 'location') return m.metin ? `Konum: ${m.metin}` : 'Konum';
  return m.metin;
}
/** "0:07", "1:42" */
export const sureYazi = (ms: number): string => {
  const sn = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sn / 60)}:${String(sn % 60).padStart(2, '0')}`;
};
/** Balonda gösterilecek görselin yolu: fotoğrafın kendisi ya da videonun kapağı. */
const gorselYolu = (m: { kind: MesajTuru | null; media_path: string | null }): string[] =>
  !m.media_path ? [] : m.kind === 'image' ? [m.media_path] : m.kind === 'video' ? [kapakYolu(m.media_path)] : [];
const donustur = (m: MesajSatir, adresler: Map<string, string>): Mesaj => ({
  id: m.id, yazarId: m.sender_id, yazar: ((): string => { const a = adi(m.profiles); if (m.profiles) adOnbellek.set(m.sender_id, a); return a; })(), metin: m.body, zaman: m.created_at,
  tur: m.kind ?? 'text', fotoUrl: gorselYolu(m).map((y) => adresler.get(y))[0], enlem: m.lat ?? undefined, boylam: m.lng ?? undefined,
  duzenlendi: !!m.edited_at, silindi: m.deleted_by ?? (m.deleted_at ? 'sender' : undefined),
  yanitId: m.reply_to ?? undefined, tepkiler: m.tepkiler ?? undefined, herkes: !!m.herkes, medyaYolu: m.media_path ?? undefined,
  sureMs: m.sure_ms ?? undefined, dalga: m.dalga ?? undefined, tekSefer: !!m.tek_sefer, acanSayisi: m.acan_sayisi ?? 0,
});
/** Yanıtlanan mesajların özetini ekler: önce eldekilerden, eksikler tek sorguyla. */
async function yanitlariEkle(mesajlar: Mesaj[]): Promise<Mesaj[]> {
  for (const m of mesajlar) if (!m.bekliyor) ozetler.set(m.id, ozetle(m));
  const eksik = [...new Set(mesajlar.flatMap((m) => (m.yanitId && !ozetler.has(m.yanitId) ? [m.yanitId] : [])))];
  if (eksik.length && supabase) {
    const { data } = await supabase.from('chat_messages').select(MESAJ_ALANLARI).in('id', eksik);
    for (const r of (data ?? []) as unknown as MesajSatir[]) ozetler.set(r.id, ozetle(donustur(r, new Map())));
  }
  return mesajlar.map((m) => (m.yanitId ? { ...m, yanit: ozetler.get(m.yanitId) } : m));
}
/** Tek seferlik fotoğraflardan hangilerini daha önce açtığımı işaretler. */
async function acilanlariIsaretle(mesajlar: Mesaj[]): Promise<Mesaj[]> {
  const idler = mesajlar.filter((m) => m.tekSefer).map((m) => m.id);
  if (!idler.length || !supabase) return mesajlar;
  const { data } = await supabase.from('anlik_foto_acilan').select('message_id').in('message_id', idler);
  const acilan = new Set(((data ?? []) as { message_id: string }[]).map((r) => r.message_id));
  return mesajlar.map((m) => (acilan.has(m.id) ? { ...m, actim: true } : m));
}
async function donusturHepsi(satirlar: MesajSatir[]): Promise<Mesaj[]> {
  // Ses ve video dosyalarının adresi oynatılırken alınır.
  const adresler = await imzaliAdresler(satirlar.flatMap(gorselYolu));
  return acilanlariIsaretle(await yanitlariEkle(satirlar.map((m) => donustur(m, adresler))));
}

type OdaDinleyici = (idler: string[]) => void;
let odaKimlikleri: string[] = [];
const odaDinleyiciler = new Set<OdaDinleyici>();
function odaKimlikleriniDuyur(idler: string[]) {
  odaKimlikleri = idler;
  odaDinleyiciler.forEach((d) => d(idler));
}
/** Üyesi olunan sohbetler (en yeni önce) her yüklendiğinde haber verir; elde liste varsa hemen çağırır. */
export function odaKimlikleriniDinle(d: OdaDinleyici): () => void {
  odaDinleyiciler.add(d);
  if (odaKimlikleri.length) d(odaKimlikleri);
  return () => {
    odaDinleyiciler.delete(d);
  };
}
/** Çıkışta önceki hesabın listesi kalmasın. */
export function odaKimlikleriniUnut() {
  odaKimlikleri = [];
}

export async function odalarim(): Promise<Oda[]> {
  if (!supabase) return [];
  const { data } = await supabase.rpc('my_rooms');
  type R = {
    id: string; name: string; kind: 'group' | 'dm' | 'club'; post_id: string | null; member_count: number;
    last_body: string | null; last_kind: MesajTuru | null; last_at: string | null; unread: number; pending: number;
    peer_id: string | null; peer_avatar: string | null; photo_path?: string | null; group_id?: string | null; group_tag?: string | null; muted_until?: string | null; bahsedildi?: boolean | null;
  };
  const satirlar = (data ?? []) as R[];
  if (data) odaKimlikleriniDuyur(satirlar.map((r) => r.id));
  // Eski sunucuda my_rooms fotoğraf döndürmez; o durumda sürüş grubu fotoğrafları ayrıca okunur.
  const fotolar = new Map<string, string>();
  if (satirlar.length && !('photo_path' in satirlar[0])) {
    try {
      const grupIdleri = satirlar.filter((r) => r.kind !== 'dm').map((r) => r.id);
      if (grupIdleri.length) {
        const { data: f } = await supabase.from('chat_rooms').select('id, photo_path').in('id', grupIdleri);
        for (const r of (f ?? []) as { id: string; photo_path: string | null }[]) if (r.photo_path) fotolar.set(r.id, avatarAdresi(r.photo_path) ?? '');
      }
    } catch {
      // yok say
    }
  }
  const simdi = Date.now();
  return satirlar.map((r) => ({
    id: r.id, ad: r.name, tur: r.kind === 'dm' ? 'dm' : r.kind === 'club' ? 'kulup' : 'grup', postId: r.post_id, uye: Number(r.member_count),
    son: r.last_body ?? '', sonTur: r.last_kind, zaman: r.last_at, okunmamis: Number(r.unread), bekleyen: Number(r.pending),
    karsiId: r.peer_id, karsiAvatar: avatarAdresi(r.peer_avatar),
    foto: (r.photo_path !== undefined ? avatarAdresi(r.photo_path) : fotolar.get(r.id)) || undefined,
    grupId: r.group_id ?? undefined, etiket: r.group_tag ?? undefined,
    sessiz: !!r.muted_until && new Date(r.muted_until).getTime() > simdi, bahsedildi: !!r.bahsedildi,
  }));
}

/** Birebir sohbeti açar (yoksa oluşturur); oda id'sini ya da hata mesajını döner. */
export async function dmAc(karsiId: string): Promise<{ id?: string; hata?: string }> {
  if (!supabase) return { hata: 'Supabase yapılandırılmamış.' };
  const { data, error } = await supabase.rpc('get_or_create_dm', { p_other: karsiId });
  if (error) return { hata: error.message.includes('engelli') ? 'Bu sürücüyle mesajlaşamazsın (engel var).' : error.message };
  return { id: data as string };
}

export async function odaUyeleri(odaId: string): Promise<OdaUye[]> {
  if (!supabase) return [];
  const { data } = await supabase.rpc('room_members', { p_room: odaId });
  for (const u of (data ?? []) as { user_id: string; username: string; display_name: string | null }[]) adOnbellek.set(u.user_id, u.display_name ?? u.username);
  return (data ?? []).map((u: { user_id: string; username: string; display_name: string | null; avatar_path: string | null; city: string | null; role: string; motorcycle: string | null }) => ({
    id: u.user_id, kullaniciAdi: u.username, ad: u.display_name ?? u.username, avatarUrl: avatarAdresi(u.avatar_path),
    sehir: u.city, motor: u.motorcycle, sahip: u.role === 'owner',
  }));
}

/** Sürüş gönderisinin grup odası (yalnız üyesi olan görür); yoksa null. */
export async function odaIdBul(postId: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.from('chat_rooms').select('id').eq('post_id', postId).maybeSingle();
  return data?.id ?? null;
}

export type OdaBilgisi = {
  postId: string | null; sahipId: string | null; tur: 'dm' | 'grup' | 'kulup'; ad: string; foto?: string;
  /** Kulüp sohbeti: grubun kimliği, etiketi, durumu ve benim sessize alma bitişim. */
  grupId?: string; etiket?: string; grupDurumu?: string; sessizBitis?: string | null;
};

export async function odaBilgisi(odaId: string): Promise<OdaBilgisi | null> {
  if (!supabase) return null;
  const { data } = await supabase.from('chat_rooms').select('post_id, owner_id, kind, name, photo_path').eq('id', odaId).maybeSingle();
  if (data && data.kind === 'club') {
    const [{ data: gr }, { data: ben }] = await Promise.all([
      supabase.from('groups').select('id, name, tag, photo_path, status').eq('chat_room_id', odaId).maybeSingle(),
      supabase.from('chat_members').select('muted_until').eq('room_id', odaId).eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '').maybeSingle(),
    ]);
    return {
      postId: null, sahipId: data.owner_id, tur: 'kulup', ad: gr?.name ?? data.name, foto: avatarAdresi(gr?.photo_path ?? data.photo_path),
      grupId: gr?.id, etiket: gr?.tag, grupDurumu: gr?.status, sessizBitis: ben?.muted_until ?? null,
    };
  }
  if (data) return { postId: data.post_id, sahipId: data.owner_id, tur: data.kind === 'dm' ? 'dm' : 'grup', ad: data.name, foto: avatarAdresi(data.photo_path) };
  // Sütun henüz yoksa fotoğrafsız oku.
  const { data: d2 } = await supabase.from('chat_rooms').select('post_id, owner_id, kind, name').eq('id', odaId).maybeSingle();
  return d2 ? { postId: d2.post_id, sahipId: d2.owner_id, tur: d2.kind === 'dm' ? 'dm' : 'grup', ad: d2.name } : null;
}

/** Grup fotoğrafını yükler ve kaydeder (yalnız grubu açan kişi); yeni adresi ya da hata nedenini döner. */
export async function grupFotoKaydet(odaId: string, kullaniciId: string, uri: string): Promise<{ adres?: string; hata?: string }> {
  if (!supabase) return { hata: 'Sunucu bağlantısı yok.' };
  try {
    const buf = await (await fetch(await gorselKucult(uri, 800))).arrayBuffer();
    const yol = `${kullaniciId}/grup-${odaId}-${Date.now()}.jpg`;
    const { error: ue } = await supabase.storage.from('avatars').upload(yol, buf, { contentType: 'image/jpeg' });
    if (ue) return { hata: `Yükleme: ${ue.message}` };
    const { error } = await supabase.rpc('set_room_photo', { p_room: odaId, p_path: yol });
    if (error) return { hata: /set_room_photo|schema cache|function/i.test(error.message) ? 'Sunucu güncellemesi (veritabanı değişikliği) henüz uygulanmamış.' : `Kayıt: ${error.message}` };
    return { adres: avatarAdresi(yol) ?? undefined };
  } catch (e) {
    return { hata: e instanceof Error ? e.message : 'Bilinmeyen hata.' };
  }
}

/** Başarılıysa null, değilse hata mesajı döner. */
export async function istekGonder(postId: string, kullaniciId: string): Promise<string | null> {
  if (!supabase) return 'Supabase yapılandırılmamış.';
  const { error } = await supabase.from('ride_requests').insert({ post_id: postId, user_id: kullaniciId });
  return error ? error.message : null;
}

export async function istekGeriAl(postId: string, kullaniciId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('ride_requests').delete().eq('post_id', postId).eq('user_id', kullaniciId);
  return !error;
}

/**
 * Buluşmaya gelenler (kabul edilmiş katılımcılar). Sahibi istek listesinden, grup üyesi oda üyelerinden görür;
 * diğerleri için boş döner (gizlilik: kimin geldiği yalnız gruba açık).
 */
export async function gelenler(postId: string, benimMi: boolean): Promise<{ id: string; ad: string; avatarUrl?: string }[]> {
  if (!supabase) return [];
  if (benimMi) {
    const { data } = await supabase.rpc('my_ride_requests', { p_post: postId });
    return ((data ?? []) as { user_id: string; username: string; display_name: string | null; status: string }[])
      .filter((r) => r.status === 'accepted')
      .map((r) => ({ id: r.user_id, ad: r.display_name ?? r.username }));
  }
  const oda = await odaIdBul(postId);
  if (!oda) return [];
  return (await odaUyeleri(oda)).filter((u) => !u.sahip).map((u) => ({ id: u.id, ad: u.ad, avatarUrl: u.avatarUrl }));
}

/** Sürüş sahibi için bekleyen istekler ve istekçi profilleri. */
export async function sahipIstekleri(postId: string): Promise<SahipIstek[]> {
  if (!supabase) return [];
  const { data } = await supabase.rpc('my_ride_requests', { p_post: postId });
  return (data ?? [])
    .filter((r: { status: string }) => r.status === 'pending')
    .map((r: { user_id: string; username: string; display_name: string | null; city: string | null; motorcycles: string | null; status: IstekDurumu; created_at?: string }) => ({
      kullaniciId: r.user_id, kullaniciAdi: r.username, ad: r.display_name ?? r.username, sehir: r.city, motorlar: r.motorcycles, durum: r.status, zaman: r.created_at,
    }));
}

export type IstekSonucu = 'tamam' | 'yolcu_secildi' | 'hata';

/** İstek yanıtı; artçı ilanında bir kişi zaten kabul edildiyse 'yolcu_secildi' döner. */
export async function istekYanitlaSonuc(postId: string, kullaniciId: string, kabul: boolean): Promise<IstekSonucu> {
  if (!supabase) return 'hata';
  const { error } = await supabase.rpc('answer_ride_request', { p_post: postId, p_user: kullaniciId, p_accept: kabul });
  if (!error) return 'tamam';
  return /yolcu secildi/i.test(error.message ?? '') ? 'yolcu_secildi' : 'hata';
}

export async function istekYanitla(postId: string, kullaniciId: string, kabul: boolean): Promise<boolean> {
  return (await istekYanitlaSonuc(postId, kullaniciId, kabul)) === 'tamam';
}

/** Bir sayfadaki mesaj sayısı; sayfa doluysa daha eskisi de vardır. */
export const MESAJ_SAYFASI = 50;

/** En yeni mesajlar; `once` verilirse o andan öncekiler (yukarı kaydırdıkça). Ağ hatasında null. */
export async function mesajlariGetir(odaId: string, once?: string): Promise<Mesaj[] | null> {
  if (!supabase) return [];
  let s = supabase.from('chat_messages').select(MESAJ_ALANLARI).eq('room_id', odaId);
  if (once) s = s.lt('created_at', once);
  const { data, error } = await s.order('created_at', { ascending: false }).limit(MESAJ_SAYFASI);
  if (error) return null;
  return donusturHepsi((data ?? []) as unknown as MesajSatir[]);
}

/** Eski bir mesaja gitmek için: o mesajdan elimdeki en eski mesaja kadar olan aralığı getirir (en çok 500). */
export async function mesajaKadarGetir(odaId: string, hedefId: string, enEski: string): Promise<Mesaj[]> {
  if (!supabase) return [];
  const { data: h } = await supabase.from('chat_messages').select('created_at').eq('id', hedefId).maybeSingle();
  if (!h) return [];
  const { data } = await supabase
    .from('chat_messages')
    .select(MESAJ_ALANLARI)
    .eq('room_id', odaId)
    .gte('created_at', (h as { created_at: string }).created_at)
    .lt('created_at', enEski)
    .order('created_at', { ascending: false })
    .limit(500);
  return donusturHepsi((data ?? []) as unknown as MesajSatir[]);
}

/** Mesajı ekler ve eklenen satırı aynı istekte geri alır (ekranda hemen göstermek için); başarısızsa null. */
export async function mesajGonder(odaId: string, kullaniciId: string, metin: string, yanitId?: string): Promise<Mesaj | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({ room_id: odaId, sender_id: kullaniciId, body: metin.trim(), ...(yanitId ? { reply_to: yanitId } : {}) })
    .select(MESAJ_ALANLARI)
    .single();
  if (error || !data) {
    if (/HERKES_SINIRI/.test(error?.message ?? '')) Alert.alert('@herkes sınırı doldu', '@herkes bir sohbette günde en çok 3 kez kullanılabilir. Mesajını @herkes olmadan gönderebilirsin.');
    else if (!moderasyonUyarisi(error)) hizUyarisi(error);
    return null;
  }
  return (await yanitlariEkle([donustur(data as unknown as MesajSatir, new Map())]))[0];
}

const dosyaAdi = (kullaniciId: string, uzanti: string) => `${kullaniciId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${uzanti}`;

/** Sesli mesaj: kaydı yükler, sonra mesajı ekler. Dalga 0–100 arası değerlerdir. */
export async function sesMesajiGonder(odaId: string, kullaniciId: string, ses: { uri: string; sureMs: number; dalga: number[] }, yanitId?: string): Promise<Mesaj | null> {
  if (!supabase) return null;
  try {
    const buf = await (await fetch(ses.uri)).arrayBuffer();
    if (!buf.byteLength) return null;
    const yol = dosyaAdi(kullaniciId, 'm4a');
    const { error: ue } = await supabase.storage.from('chat-media').upload(yol, buf, { contentType: 'audio/mp4' });
    if (ue) return null;
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({ room_id: odaId, sender_id: kullaniciId, kind: 'audio', media_path: yol, sure_ms: Math.round(ses.sureMs), dalga: ses.dalga, body: '', ...(yanitId ? { reply_to: yanitId } : {}) })
      .select(MESAJ_ALANLARI)
      .single();
    if (error || !data) {
      await supabase.storage.from('chat-media').remove([yol]).catch(() => undefined);
      return null;
    }
    return (await yanitlariEkle([donustur(data as unknown as MesajSatir, new Map())]))[0];
  } catch {
    return null;
  }
}

/** Video mesajı: küçültülmüş videoyu, kapağını ve denetim karelerini yükler, sonra mesajı ekler. */
export async function videoMesajiGonder(odaId: string, kullaniciId: string, video: HazirVideo, yanitId?: string): Promise<Mesaj | null> {
  if (!supabase) return null;
  try {
    const yol = dosyaAdi(kullaniciId, 'mp4');
    if (!(await videoYukle('chat-media', yol.replace(/\.mp4$/, ''), video))) return null;
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({ room_id: odaId, sender_id: kullaniciId, kind: 'video', media_path: yol, sure_ms: video.sureMs, body: 'Video', ...(yanitId ? { reply_to: yanitId } : {}) })
      .select(MESAJ_ALANLARI)
      .single();
    if (error || !data) {
      await supabase.storage.from('chat-media').remove(videoDosyalari(yol)).catch(() => undefined);
      return null;
    }
    return (await donusturHepsi([data as unknown as MesajSatir]))[0];
  } catch {
    return null;
  }
}

/** Sesli mesajın ya da videonun oynatma adresi (1 saatlik). */
export async function sesAdresi(yol: string): Promise<string | null> {
  return (await imzaliAdresler([yol])).get(yol) ?? null;
}

/** Tek seferlik fotoğraf: ayrı, kapalı bir kovaya yüklenir; yolu mesajda görünmez, alıcı bir kez açabilir. */
export async function anlikFotoGonder(odaId: string, kullaniciId: string, uri: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const buf = await (await fetch(await gorselKucult(uri))).arrayBuffer();
    const yol = dosyaAdi(kullaniciId, 'jpg');
    const { error: ue } = await supabase.storage.from('chat-anlik').upload(yol, buf, { contentType: 'image/jpeg' });
    if (ue) return false;
    const { error } = await supabase.from('chat_messages').insert({ room_id: odaId, sender_id: kullaniciId, kind: 'image', tek_sefer: true, media_path: yol, body: '' });
    if (error) hizUyarisi(error);
    return !error;
  } catch {
    return false;
  }
}

export type AnlikFoto = { adres: string; yol: string } | 'acildi' | 'yok' | 'hata';

/** Tek seferlik fotoğrafı açar; bundan sonra yeniden açılamaz (bağlantı koparsa 60 saniye içinde yeniden denenebilir). */
export async function anlikFotoAc(mesajId: string): Promise<AnlikFoto> {
  if (!supabase) return 'hata';
  try {
    const { data, error } = await supabase.rpc('anlik_foto_ac', { p_id: mesajId });
    if (error) return /ANLIK_ACILDI/.test(error.message) ? 'acildi' : /ANLIK_YOK|yetki/.test(error.message) ? 'yok' : 'hata';
    const yol = String(data);
    const { data: imza } = await supabase.storage.from('chat-anlik').createSignedUrl(yol, 60);
    return imza?.signedUrl ? { adres: imza.signedUrl, yol } : 'hata';
  } catch {
    return 'hata';
  }
}

/** Bu oturumda açtığım tek seferlik fotoğraflar: sohbete dönünce balon "Açıldı" olur. */
const gorulenler = new Set<string>();
export const anlikGoruldu = (mesajId: string) => void gorulenler.add(mesajId);
export const anlikGorulduMu = (mesajId: string) => gorulenler.has(mesajId);

/** Fotoğraf kapatılınca dosya silinir (herkes açtıysa; sunucu kuralı izin vermezse sessizce geçilir, kalanı günlük temizlik siler). */
export async function anlikFotoKapat(yol: string): Promise<void> {
  await supabase?.storage.from('chat-anlik').remove([yol]).catch(() => undefined);
}

/** Tepki verir, değiştirir; aynı tepki ya da null kaldırır. Başarılıysa true. */
export async function tepkiVer(mesajId: string, kod: TepkiKodu | null): Promise<boolean> {
  if (!supabase) return true;
  const { error } = await supabase.rpc('mesaj_tepki', { p_id: mesajId, p_kod: kod });
  return !error;
}

/** Mesajı sohbetin üstüne sabitler ya da kaldırır (grup kurucusu/yöneticisi, sürüşü açan). */
export async function mesajSabitle(mesajId: string, sabitle: boolean): Promise<boolean> {
  if (!supabase) return true;
  const { error } = await supabase.rpc('mesaj_sabitle', { p_id: mesajId, p_sabitle: sabitle });
  return !error;
}

/** Sohbette sabitlenen mesajın özeti; yoksa (ya da göremiyorsam) null. */
export async function sabitMesaj(odaId: string, bilinenId?: string | null): Promise<YanitOzeti | null> {
  if (!supabase) return null;
  let id = bilinenId;
  if (id === undefined) {
    const { data, error } = await supabase.from('chat_rooms').select('pinned_message_id').eq('id', odaId).maybeSingle();
    if (error) return null;
    id = (data as { pinned_message_id: string | null } | null)?.pinned_message_id;
  }
  if (!id) return null;
  const { data: m } = await supabase.from('chat_messages').select(MESAJ_ALANLARI).eq('id', id).maybeSingle();
  if (!m) return null;
  const o = ozetle(donustur(m as unknown as MesajSatir, new Map()));
  return o.silindi ? null : o;
}

/** Mesajı şikâyet eder; yönetim yalnız bu mesajın içeriğini görür. */
export async function mesajSikayet(mesajId: string, neden: string, not: string): Promise<'tamam' | 'zaten' | 'hata'> {
  if (!supabase) return 'tamam';
  const { data, error } = await supabase.rpc('mesaj_sikayet', { p_id: mesajId, p_neden: neden, p_not: not || null });
  return error ? 'hata' : data === 'zaten' ? 'zaten' : 'tamam';
}

/** Fotoğraf mesajı: chat-media deposuna yükler, sonra mesajı ekler. */
export async function fotoMesajiGonder(odaId: string, kullaniciId: string, uri: string, yanitId?: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const buf = await (await fetch(await gorselKucult(uri))).arrayBuffer();
    const yol = `${kullaniciId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error: ue } = await supabase.storage.from('chat-media').upload(yol, buf, { contentType: 'image/jpeg' });
    if (ue) return false;
    const { error } = await supabase.from('chat_messages').insert({ room_id: odaId, sender_id: kullaniciId, kind: 'image', media_path: yol, body: '', ...(yanitId ? { reply_to: yanitId } : {}) });
    return !error;
  } catch {
    return false;
  }
}

/** Konum mesajı: koordinat + yer adı (body). */
export async function konumMesajiGonder(odaId: string, kullaniciId: string, enlem: number, boylam: number, yer: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('chat_messages').insert({ room_id: odaId, sender_id: kullaniciId, kind: 'location', lat: enlem, lng: boylam, body: yer.slice(0, 200) });
  return !error;
}

/** Kendi metin mesajını (ilk 15 dakika) düzenler; hata varsa hatayı döner. */
export async function mesajDuzenle(mesajId: string, metin: string): Promise<{ message?: string } | null> {
  if (!supabase) return { message: 'yapılandırılmamış' };
  const { error } = await supabase.rpc('mesaj_duzenle', { p_id: mesajId, p_body: metin.trim() });
  return error;
}

/** Mesajı herkes için siler (yazan ya da grup kurucusu/yöneticisi); yazanın fotoğraf dosyası da kaldırılır. */
export async function mesajSil(mesajId: string, tekSefer?: boolean): Promise<{ message?: string } | null> {
  if (!supabase) return { message: 'yapılandırılmamış' };
  const { data, error } = await supabase.rpc('mesaj_sil', { p_id: mesajId });
  if (error) return error;
  if (typeof data === 'string' && data) await supabase.storage.from(tekSefer ? 'chat-anlik' : 'chat-media').remove(data.endsWith('.mp4') ? videoDosyalari(data) : [data]).catch(() => undefined);
  return null;
}

export async function okunduYap(odaId: string, kullaniciId: string) {
  await supabase?.from('chat_members').update({ last_read_at: new Date().toISOString() }).eq('room_id', odaId).eq('user_id', kullaniciId);
}

type OlaySatiri = Omit<MesajSatir, 'body' | 'kind' | 'profiles'> & { body: string | null; kind: MesajTuru | null };

/** Yeni mesajları, düzenleme/silme/tepkileri ve sabitlenen mesajı canlı dinler; çağrılınca aboneliği kapatan fonksiyon döner. */
export function mesajlariDinle(odaId: string, yeni: (m: Mesaj) => void, degisti?: (m: Mesaj) => void, sabitDegisti?: (mesajId: string | null) => void): () => void {
  const db = supabase;
  if (!db) return () => {};
  const kanal = db
    .channel(`oda-${odaId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${odaId}` }, async (p) => {
      // Olayın taşıdığı satırdan doğrudan çizilir; yalnız gönderen adı bilinmiyorsa (bir kez) profil sorgulanır, fotoğrafta imzalı adres alınır.
      const r = p.new as OlaySatiri;
      let ad = adOnbellek.get(r.sender_id);
      if (!ad) {
        const { data: pr } = await db.from('profiles').select('username, display_name').eq('id', r.sender_id).maybeSingle();
        ad = adi(pr as MesajSatir['profiles']);
        adOnbellek.set(r.sender_id, ad);
      }
      const adresler = await imzaliAdresler(gorselYolu(r));
      yeni((await yanitlariEkle([donustur({ ...r, body: r.body ?? '', kind: r.kind ?? 'text', profiles: { username: ad, display_name: ad } }, adresler)]))[0]);
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${odaId}` }, async (p) => {
      if (!degisti) return;
      let r = p.new as OlaySatiri;
      // Çok büyük satırlarda olay değişmeyen sütunları taşımayabilir; o zaman satır yeniden okunur.
      if (r.body == null || r.tepkiler === undefined) {
        const { data } = await db.from('chat_messages').select('*').eq('id', r.id).maybeSingle();
        if (data) r = data as OlaySatiri;
      }
      // Fotoğrafın adresi ekranda zaten var (tepki gelince yeniden imzalanıp yüklenmesin).
      const ad = adOnbellek.get(r.sender_id);
      const m = donustur({ ...r, body: r.body ?? '', kind: r.kind ?? 'text', profiles: ad ? { username: ad, display_name: ad } : null }, new Map());
      if (ad) ozetler.set(m.id, ozetle(m));
      degisti(m);
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_rooms', filter: `id=eq.${odaId}` }, (p) => {
      const r = p.new as { pinned_message_id?: string | null };
      if (sabitDegisti && 'pinned_message_id' in r) sabitDegisti(r.pinned_message_id ?? null);
    })
    .subscribe();
  return () => {
    db.removeChannel(kanal);
  };
}

/**
 * "Yazıyor..." bilgisi: Supabase Realtime broadcast ile odadaki diğer üyelere anlık gider (veritabanına yazılmaz).
 * `degisti(kullaniciId, yaziyor)` başkası yazmaya başlayınca/bırakınca çağrılır.
 */
export function yaziyorKanali(odaId: string, benId: string, degisti: (kullaniciId: string, yaziyor: boolean) => void): { bildir: (yaziyor: boolean) => void; kapat: () => void } {
  const db = supabase;
  if (!db) return { bildir: () => {}, kapat: () => {} };
  let hazir = false;
  const kanal = db
    .channel(`yaziyor-${odaId}`, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'yaziyor' }, ({ payload }) => {
      const p = payload as { uid?: string; on?: boolean };
      if (p?.uid && p.uid !== benId) degisti(p.uid, !!p.on);
    })
    .subscribe((durum) => {
      hazir = durum === 'SUBSCRIBED';
    });
  return {
    bildir: (yaziyor) => {
      if (hazir) kanal.send({ type: 'broadcast', event: 'yaziyor', payload: { uid: benId, on: yaziyor } });
    },
    kapat: () => {
      db.removeChannel(kanal);
    },
  };
}
