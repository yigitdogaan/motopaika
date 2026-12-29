import { listeAnimasyonu } from '@/components/hareket';
import { Alert, AppState } from 'react-native';
import { gonderileriBirlestir, tekBirlestir, yeniyiBasa } from './akis-birlestir';
import { duzenlemeHatasi } from './duzenleme';
import { moderasyonUyarisi } from './moderasyon/uygula';
import { hizUyarisi, kisitUyarisi } from './yonetim';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ben, demoGonderiler, type Gonderi, type KategoriId } from '@/demo/akis';

import type { GonderiLinki } from './gonderi-link';
import { konumBilgisi, mesafeKm, mevcutKonum, type Konum } from './konum';
import { useOturum } from './oturum';
import { olay } from './analitik';
import { gorselKucult } from './gorsel';
import { videoYukle, type HazirVideo } from './video';
import type { UyariTuru } from './uyari';
import { avatarAdresi } from './profil';
import { zamanYazi } from './zaman';
import { odaSuzgecleri } from './oda-suzgeci';
import { sohbetPushuDinle } from './push';
import { istekGeriAl, istekGonder, odaKimlikleriniDinle, odaKimlikleriniUnut, type IstekDurumu } from './sohbet';
import { supabase } from './supabase';

/** Artçı ilanı: 'al' = motorcu yolcu arıyor, 'ol' = yolcu olmak isteyen motorcu arıyor. */
export type YolcuTuru = 'al' | 'ol';

/** Buluşma gönderileri (sürüş ve artçı ilanı): katılma isteği alır, kabulde sohbet odası açılır, 12 saat sonra biter. */
export const bulusmaMi = (kategori: string): boolean => kategori === 'surus' || kategori === 'yolcu';

export type AkisGonderisi = Gonderi & {
  selamVerdi: boolean;
  geliyorumDedi: boolean;
  enlem?: number;
  boylam?: number;
  fotoUrl?: string;
  /** Gönderideki tüm fotoğraflar (en çok 4); `fotoUrl` ilkidir. */
  fotoUrlleri?: string[];
  sehir?: string;
  benim?: boolean;
  yazarId?: string;
  /** Yönetimin Roteri adıyla paylaştığı gönderi: logo, onay işareti ve ince sarı çerçeve. */
  resmi?: boolean;
  /** Çekilişte 2. hak için paylaşılmış: akışta en altta durur. */
  cekilis?: boolean;
  /** Yazının altındaki link düğmesi. */
  link?: GonderiLinki;
  avatarUrl?: string;
  /** Oluşturulma zamanı (ISO); sürüşün 12 saatlik ömrü için. */
  olusturma?: string;
  /** Sürüş türü ve başlangıç zamanı (ISO). Anlıkta başlangıç = paylaşım anı. */
  surusTuru?: 'anlik' | 'planli';
  baslangic?: string;
  /** Yol / trafik uyarısının türü (haritada simge olur). */
  uyariTuru?: UyariTuru;
  /** Artçı ilanının türü (yalnız 'yolcu' kategorisinde). */
  yolcuTuru?: YolcuTuru;
  /** Artçı ilanında bir kişi kabul edilmiş (eşleşmiş): yeni istek alınmaz, haritadan kalkar. */
  yolcuEslesti?: boolean;
  /** Paylaşıldıktan sonra düzenlendi ("düzenlendi" etiketi). */
  duzenlendi?: boolean;
  /** Videolu gönderi: süresi. Kapağı `fotoUrl`'dir; süresi dolup silinen videoda `videoUrl` boştur. */
  videoSureMs?: number;
  videoUrl?: string;
};

/** Yazısız fotoğraflı yorumun gövdesi: eski sürümlerde bu yazı görünür, yenilerde yalnız fotoğraf. */
export const FOTO_YORUM = 'Fotoğraf';

/** Bir gönderiye eklenebilecek en çok fotoğraf sayısı (veritabanı kısıtıyla aynı). */
export const MAKS_FOTO = 4;

/** Akış sayfalaması: ilk yükte ve her "daha yükle"de çekilen gönderi sayısı, en çok yüklenebilecek toplam. */
// İlk yük, "Sana Özel" sıralaması yaklaşık son bir günü görebilsin diye geniştir (fotoğraflar yine kaydırdıkça iner).
const ILK_ADET = 100;
const SAYFA_ADET = 30;
const MAKS_ADET = 240;
/** Çekiliş için paylaşılanlardan en çok bu kadarı yüklenir; asıl sayfada yer kaplamazlar. */
const CEKILIS_ADET = 30;

/** Sürüş (buluşma) gönderisinin aktif kaldığı süre. */
export const SURUS_OMRU_SAAT = 12;

/** Başlangıcından 12 saat geçen sürüş gönderisi pasiftir: haritadan kalkar, katılma isteği alınmaz. */
export function pasifMi(g: { kategori: string; olusturma?: string; baslangic?: string }): boolean {
  const t = g.baslangic ?? g.olusturma;
  return bulusmaMi(g.kategori) && !!t && Date.now() - new Date(t).getTime() > SURUS_OMRU_SAAT * 3600_000;
}

export type YeniGonderi = {
  anonim: boolean;
  /** Roteri adıyla paylaş ve herkese bildir (yetkiyi sunucu denetler). */
  resmi?: boolean;
  link?: GonderiLinki;
  kategori: KategoriId;
  konum: string;
  metin: string;
  surusTuru?: 'anlik' | 'planli';
  baslangic?: string;
  /** Yol / trafik uyarısı türü (yalnız 'uyari' kategorisinde). */
  uyariTuru?: UyariTuru;
  /** Artçı ilanı türü (yalnız 'yolcu' kategorisinde). */
  yolcuTuru?: YolcuTuru;
  /** Telefondaki fotoğraf adresleri (yüklenir, en çok 4). */
  fotoUriler?: string[];
  /** Kısa video (yalnız Sohbet ve Teknik'te; fotoğrafla birlikte eklenmez). */
  video?: HazirVideo;
  enlem?: number;
  boylam?: number;
  sehir?: string;
};

/** Gönderide değiştirilebilen alanlar; saat ve yer yalnız başlamamış planlı sürüş ve artçı ilanında. */
export type GonderiDuzeltme = { metin: string; baslangic?: string; konum?: string; enlem?: number; boylam?: number; sehir?: string };

type Baglam = {
  gonderiler: AkisGonderisi[];
  /** Takip ettiklerimin kimlikleri ("Sana Özel" sıralaması için). */
  takipler: ReadonlySet<string>;
  /** Canlı düşen ama akışta henüz gösterilmeyen gönderilerin kimlikleri (haritada hemen görünürler). */
  yeniIdler: string[];
  /** Bekleyen yeni gönderileri akışta görünür yapar. */
  yenileriGoster: () => void;
  /** Gerçek modda ilk liste gelene kadar true (iskelet yükleme için). */
  yukleniyor: boolean;
  /** Akışı sunucudan yeniden çeker (aşağı çekip yenile). */
  yenile: () => Promise<void>;
  /** Sunucuda daha eski gönderi var mı (sayfalama). */
  dahaVar: boolean;
  dahaYukleniyor: boolean;
  /** Bir sonraki sayfayı (daha eski gönderileri) yükler. */
  dahaYukle: () => Promise<void>;
  /** Listede olmayan tek bir gönderiyi (ör. bildirimden açılan) getirir; bulunursa true. */
  gonderiGetir: (id: string) => Promise<boolean>;
  /** Paylaşır; olmazsa nedenini gösterir ve false döner. */
  ekle: (g: YeniGonderi) => Promise<boolean>;
  selamDegistir: (id: string) => void;
  geliyorumDegistir: (id: string) => void | Promise<void>;
  yorumlariYukle: (id: string) => Promise<void>;
  /** Açık gönderinin yorumlarını canlı dinler; dönen işlev dinlemeyi bırakır. */
  yorumlariDinle: (id: string) => () => void;
  /** Yorum yazar (isteğe bağlı bir fotoğrafla); olmazsa nedenini gösterir ve false döner. */
  yorumEkle: (id: string, metin: string, fotoUri?: string) => Promise<boolean>;
  /** Kendi yorumunu (ilk 15 dakika) düzenler; başarılıysa true. */
  yorumDuzenle: (postId: string, yorumId: string, metin: string) => Promise<boolean>;
  /** Yorumu kalıcı siler (yazan ya da gönderinin sahibi); başarılıysa true. */
  yorumSil: (postId: string, yorumId: string) => Promise<boolean>;
  /** Sürüş gönderisi başına benim katılma isteği durumum. */
  istekler: Record<string, IstekDurumu>;
  canli: { istek: number; mesaj: number };
  istekGonder: (id: string) => Promise<void>;
  istekGeriAl: (id: string) => Promise<void>;
  /** Kendi gönderini siler; başarılıysa true. */
  gonderiSil: (id: string) => Promise<boolean>;
  /** Kendi gönderini düzenler; başarılıysa true (hata kullanıcıya gösterilir). */
  gonderiDuzenle: (id: string, d: GonderiDuzeltme) => Promise<boolean>;
  /** Gönderiyi şikayet eder: 'tamam' | 'zaten' (daha önce bildirilmiş) | 'hata'. */
  gonderiSikayet: (id: string, neden: string, not?: string) => Promise<'tamam' | 'zaten' | 'hata'>;
  /** Kullanıcının konumu (GPS ya da elle seçilen); mesafe filtreleri buna göre çalışır. */
  konumum: Konum | null;
  /** Haritadan pinlenen noktayı konum yapar. */
  konumNokta: (lat: number, lng: number) => Promise<void>;
  /** GPS konumuna döner; izin yoksa false. */
  konumGps: () => Promise<boolean>;
};

const AkisBaglami = createContext<Baglam | null>(null);

/** Kartların kullandığı, kendisi nadiren değişen eylemler: liste verisi değişince kartlar bu yüzden yeniden çizilmez. */
type Eylemler = Pick<Baglam, 'selamDegistir' | 'geliyorumDegistir' | 'yorumlariYukle' | 'yorumlariDinle' | 'yorumEkle' | 'yorumDuzenle' | 'yorumSil' | 'istekGeriAl' | 'gonderiSil' | 'gonderiSikayet'>;
const AkisEylemBaglami = createContext<Eylemler | null>(null);

type Satir = {
  id: string;
  category: KategoriId;
  body: string;
  place: string | null;
  lat: number | null;
  lng: number | null;
  has_photo: boolean;
  photo_path: string | null;
  photo_paths: string[] | null;
  city: string | null;
  is_anonymous: boolean;
  created_at: string;
  author_name: string | null;
  author_username: string | null;
  motorcycle: string | null;
  salute_count: number;
  rsvp_count: number;
  comment_count: number;
  saluted: boolean;
  rsvped: boolean;
  is_mine: boolean;
  ride_type: 'instant' | 'planned' | null;
  starts_at: string | null;
  warning_type: UyariTuru | null;
  yolcu_turu?: YolcuTuru | null;
  yolcu_eslesti?: boolean | null;
  edited_at?: string | null;
  video_path?: string | null;
  video_sure_ms?: number | null;
  is_official?: boolean | null;
  cekilis_gonderisi?: boolean | null;
  link_url?: string | null;
  link_ad?: string | null;
  author_id: string | null;
  author_avatar: string | null;
};

function fotoAdresi(yol: string | null): string | undefined {
  if (!yol || !supabase) return undefined;
  return supabase.storage.from('post-photos').getPublicUrl(yol).data.publicUrl;
}

const rastgeleAd = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/** Resmî ya da linkli gönderi sunucuda reddedildiyse nedenini gösterir. */
function resmiUyarisi(hata: { message?: string }): boolean {
  const m = hata.message ?? '';
  if (m.includes('RESMI_SINIR')) Alert.alert('Bugünkü sınır doldu', 'Roteri adıyla günde en çok 5 gönderi paylaşılır. Yarın tekrar deneyebilirsin.');
  else if (m.includes('LINK_ENGEL') || m.includes('posts_link')) Alert.alert('Link paylaşılamadı', 'Bu link topluluk kurallarına uymuyor ya da geçersiz. Linki değiştirip tekrar dene.');
  else if (m.includes('RESMI_')) Alert.alert('Paylaşılamadı', 'Roteri adıyla yalnızca yönetim ekibi paylaşabilir.');
  else return false;
  return true;
}

/** Fotoğrafı küçültüp yükler; dosya adını, olmazsa null döner. */
async function fotoYukle(uri: string, ad = `${rastgeleAd()}.jpg`): Promise<string | null> {
  if (!supabase) return null;
  try {
    const buf = await (await fetch(await gorselKucult(uri))).arrayBuffer();
    const { error } = await supabase.storage.from('post-photos').upload(ad, buf, { contentType: 'image/jpeg' });
    return error ? null : ad;
  } catch {
    return null;
  }
}

/** Yeni gönderide `photo_paths`, eski gönderilerde yalnız `photo_path` dolu olabilir. */
function fotoYollari(r: Pick<Satir, 'photo_path' | 'photo_paths'>): string[] {
  if (r.photo_paths?.length) return r.photo_paths;
  return r.photo_path ? [r.photo_path] : [];
}

function satirdanGonderi(r: Satir, konum: { lat: number; lng: number } | null): AkisGonderisi {
  const var_ = r.lat != null && r.lng != null;
  return {
    id: r.id,
    anonim: r.is_anonymous,
    yazar: r.is_anonymous ? 'Anonim Sürücü' : (r.author_name ?? r.author_username ?? 'Sürücü'),
    motor: r.motorcycle ?? '',
    konum: r.place || 'Konum belirtilmedi',
    zaman: zamanYazi(r.created_at),
    olusturma: r.created_at,
    surusTuru: r.ride_type === 'planned' ? 'planli' : r.ride_type === 'instant' ? 'anlik' : undefined,
    baslangic: r.starts_at ?? undefined,
    uyariTuru: r.warning_type ?? undefined,
    yolcuTuru: r.yolcu_turu ?? undefined,
    yolcuEslesti: r.yolcu_eslesti ?? undefined,
    duzenlendi: !!r.edited_at,
    kategori: r.category,
    metin: r.body,
    gorsel: r.has_photo,
    fotoUrl: fotoAdresi(r.photo_path),
    fotoUrlleri: fotoYollari(r).map((y) => fotoAdresi(y)!).filter(Boolean),
    videoSureMs: r.video_sure_ms ?? undefined,
    videoUrl: r.video_path && supabase ? supabase.storage.from('post-videos').getPublicUrl(r.video_path).data.publicUrl : undefined,
    sehir: r.city ?? undefined,
    benim: r.is_mine,
    resmi: !!r.is_official,
    cekilis: !!r.cekilis_gonderisi,
    link: r.link_url && r.link_ad ? { adres: r.link_url, ad: r.link_ad } : undefined,
    yazarId: r.author_id ?? undefined,
    avatarUrl: avatarAdresi(r.author_avatar),
    enlem: r.lat ?? undefined,
    boylam: r.lng ?? undefined,
    // Koordinatı olmayan ya da konumun bilinmediği gönderiler "Yakınımdakiler"e girmez.
    mesafeKm: var_ && konum ? mesafeKm(konum, { lat: r.lat!, lng: r.lng! }) : 9999,
    selam: Number(r.salute_count),
    geliyorum: bulusmaMi(r.category) ? Number(r.rsvp_count) : undefined,
    yorumSayisi: Number(r.comment_count),
    yorumlar: [],
    selamVerdi: r.saluted,
    geliyorumDedi: r.rsvped,
  };
}

/** Kimlikleri verilen gönderileri getirir (grup profilindeki Sürüşler sekmesi gibi akış dışı listeler için). */
export async function gonderileriGetirIdIle(idler: string[]): Promise<AkisGonderisi[]> {
  if (!supabase || !idler.length) return [];
  const { data } = await supabase.from('feed_posts').select('*').in('id', idler.slice(0, 50));
  const sira = new Map(idler.map((id, i) => [id, i]));
  return ((data ?? []) as Satir[]).map((r) => satirdanGonderi(r, null)).sort((a, b) => (sira.get(a.id) ?? 0) - (sira.get(b.id) ?? 0));
}

/** Sayfa dışında kalan son resmî gönderinin yeniden okunma aralığı. */
const RESMI_ARALIK_MS = 10 * 60_000;

/** Akış durumu tüm ekranlarda ortak: gönderi, selam, "Ben de geliyorum" ve yorumlar tek yerde tutulur. */
export function AkisSaglayici({ children }: { children: ReactNode }) {
  const [gonderiler, setGonderiler] = useState<AkisGonderisi[]>(() =>
    (supabase ? [] : demoGonderiler).map((g) => ({ ...g, sehir: 'İstanbul', selamVerdi: false, geliyorumDedi: false })),
  );
  const { kullanici } = useOturum();
  const son = useRef(gonderiler);
  son.current = gonderiler;
  const uid = supabase ? kullanici?.id : undefined;
  const uidRef = useRef(uid);
  uidRef.current = uid;
  const [istekler, setIstekler] = useState<Record<string, IstekDurumu>>({});
  const istekRef = useRef(istekler);
  istekRef.current = istekler;
  // Canlı olay sayaçları: ekranlar değişince listelerini yeniler.
  const [canli, setCanli] = useState({ istek: 0, mesaj: 0 });
  const [takipler, setTakipler] = useState<ReadonlySet<string>>(() => new Set());
  const konumRef = useRef<{ lat: number; lng: number } | null>(null);
  const [konumum, setKonumum] = useState<Konum | null>(null);
  const elleRef = useRef(false);

  const [yukleniyor, setYukleniyor] = useState(!!supabase);
  const adetRef = useRef(ILK_ADET);
  const [dahaVar, setDahaVar] = useState(false);
  const dahaVarRef = useRef(false);
  const [dahaYukleniyor, setDahaYukleniyor] = useState(false);
  const dahaYukleniyorRef = useRef(false);
  // Bildirimden vb. tek tek getirilen, sayfa dışında kalan gönderiler yenilemede kaybolmasın.
  const ekstraRef = useRef(new Set<string>());
  const [yeniIdler, setYeniIdler] = useState<string[]>([]);
  const sonYenileme = useRef(0);
  // Akışın başında duran son resmî gönderi sayfanın dışında kalınca ayrıca okunur; sunucuyu yormamak için seyrek.
  const resmiRef = useRef<{ an: number; id?: string }>({ an: 0 });

  // Çekiliş gönderileri sayfayı doldurup asıl paylaşımları dışarıda bırakmasın diye ayrı okunur.
  // Sunucuda sütun henüz yoksa (SQL çalıştırılmamış) eski usul tek sorguya dönülür.
  const cekilisAyriRef = useRef(true);
  const sayfaOku = useCallback(async (adet: number): Promise<{ data: Satir[] | null; cekilis: Satir[] }> => {
    const son = () => supabase!.from('feed_posts').select('*').order('created_at', { ascending: false });
    if (cekilisAyriRef.current) {
      const [asil, cekilis] = await Promise.all([
        son().eq('cekilis_gonderisi', false).limit(adet),
        son().eq('cekilis_gonderisi', true).gte('created_at', new Date(Date.now() - 7 * 24 * 3600_000).toISOString()).limit(CEKILIS_ADET),
      ]);
      if (!asil.error) return { data: asil.data as Satir[], cekilis: (cekilis.data ?? []) as Satir[] };
      if (asil.error.code !== '42703') return { data: null, cekilis: [] };
      cekilisAyriRef.current = false;
    }
    const { data } = await son().limit(adet);
    return { data: data as Satir[] | null, cekilis: [] };
  }, []);

  const yenile = useCallback(async () => {
    // Giriş yapılmadan akış okunamaz; sunucuya boşuna sorulmaz (ör. konum izni girişten önce verilince).
    if (!supabase || !uidRef.current) return;
    sonYenileme.current = Date.now();
    try {
      const adet = adetRef.current;
      const sinir = new Date(Date.now() - SURUS_OMRU_SAAT * 3600_000).toISOString();
      const uyariSinir = new Date(Date.now() - 48 * 3600_000).toISOString();
      const [{ data, cekilis }, { data: surus }, { data: ist }, { data: uyarilar }, { data: takip }] = await Promise.all([
        sayfaOku(adet),
        // Haritadaki aktif sürüşler sayfalamadan bağımsız, her zaman gelir.
        supabase
          .from('feed_posts')
          .select('*')
          .in('category', ['surus', 'yolcu'])
          .or(`starts_at.gte.${sinir},and(starts_at.is.null,created_at.gte.${sinir})`)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase.from('ride_requests').select('post_id, status'),
        // Haritadaki yol uyarıları (en uzun ömürlü tür 48 saat) sayfalamadan bağımsız gelir.
        supabase
          .from('feed_posts')
          .select('*')
          .eq('category', 'uyari')
          .not('warning_type', 'is', null)
          .not('lat', 'is', null)
          .gte('created_at', uyariSinir)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase.from('follows').select('followed_id').eq('follower_id', uidRef.current).limit(1000),
      ]);
      // Gönderilerden önce işlenir: ilk sıralama takip bilgisiyle yapılsın.
      if (takip) setTakipler(new Set((takip as { followed_id: string }[]).map((t) => t.followed_id)));
      if (data) {
        const sayfa = data;
        dahaVarRef.current = sayfa.length >= adet && adet < MAKS_ADET;
        setDahaVar(dahaVarRef.current);
        const tekil = new Map<string, Satir>();
        let resmi: Satir[] = [];
        if (!sayfa.some((r) => r.is_official) && Date.now() - resmiRef.current.an > RESMI_ARALIK_MS) {
          // Aynı anda iki yenileme gelirse yalnız ilki sorar.
          resmiRef.current.an = Date.now();
          const { data: d, error } = await supabase.from('feed_posts').select('*').eq('is_official', true).order('created_at', { ascending: false }).limit(1);
          if (!error) {
            resmi = (d ?? []) as Satir[];
            if (resmiRef.current.id) ekstraRef.current.delete(resmiRef.current.id);
            resmiRef.current = { an: Date.now(), id: resmi[0]?.id };
            if (resmi[0]) ekstraRef.current.add(resmi[0].id);
          } else resmiRef.current.an = 0;
        }
        for (const r of [...sayfa, ...cekilis, ...resmi, ...((surus ?? []) as Satir[]), ...((uyarilar ?? []) as Satir[])]) tekil.set(r.id, r);
        setGonderiler((onceki) => {
          const eskiler = new Map(onceki.map((x) => [x.id, x]));
          const yeni = [...tekil.values()].map((r) => {
            const g = satirdanGonderi(r, konumRef.current);
            return tekBirlestir(eskiler.get(g.id), g);
          });
          for (const id of ekstraRef.current) {
            const eski = eskiler.get(id);
            if (eski && !tekil.has(id)) yeni.push(eski);
          }
          return yeni.sort(yeniyiBasa);
        });
        setYeniIdler((o) => (o.length ? [] : o));
      }
      if (ist) setIstekler(Object.fromEntries(ist.map((i: { post_id: string; status: IstekDurumu }) => [i.post_id, i.status])));
    } finally {
      setYukleniyor(false);
    }
  }, [sayfaOku]);

  const dahaYukle = useCallback(async () => {
    if (dahaYukleniyorRef.current || !dahaVarRef.current) return;
    dahaYukleniyorRef.current = true;
    setDahaYukleniyor(true);
    adetRef.current = Math.min(MAKS_ADET, adetRef.current + SAYFA_ADET);
    try {
      await yenile();
    } finally {
      dahaYukleniyorRef.current = false;
      setDahaYukleniyor(false);
    }
  }, [yenile]);

  const gonderiGetir = useCallback(async (id: string) => {
    if (!supabase) return false;
    if (son.current.some((g) => g.id === id)) return true;
    const { data } = await supabase.from('feed_posts').select('*').eq('id', id).maybeSingle();
    if (!data) return false;
    ekstraRef.current.add(id);
    const g = satirdanGonderi(data as Satir, konumRef.current);
    setGonderiler((o) => (o.some((x) => x.id === id) ? o : [...o, g].sort(yeniyiBasa)));
    return true;
  }, []);

  useEffect(() => {
    if (!supabase) return;
    if (!uid) {
      adetRef.current = ILK_ADET;
      ekstraRef.current.clear();
      resmiRef.current = { an: 0 };
      setGonderiler([]);
      setTakipler(new Set());
      setYeniIdler([]);
      setYukleniyor(false);
      return;
    }
    yenile();
  }, [uid, yenile]);

  const konumAyarla = useCallback(
    (k: Konum) => {
      konumRef.current = { lat: k.lat, lng: k.lng };
      setKonumum(k);
      yenile();
    },
    [yenile],
  );

  // Konumu bir kez al (izin istenir); kullanıcı elle seçtiyse üzerine yazma.
  useEffect(() => {
    mevcutKonum().then((k) => {
      if (k && !elleRef.current) konumAyarla(k);
    });
  }, [uid, konumAyarla]);

  const konumNokta = useCallback(
    async (lat: number, lng: number) => {
      const k = await konumBilgisi(lat, lng);
      elleRef.current = true;
      konumAyarla(k);
    },
    [konumAyarla],
  );

  const konumGps = useCallback(async () => {
    const k = await mevcutKonum();
    if (!k) return false;
    elleRef.current = false;
    konumAyarla(k);
    return true;
  }, [konumAyarla]);

  const yenileriGoster = useCallback(() => setYeniIdler((o) => (o.length ? [] : o)), []);

  /** Yalnız verilen gönderileri sunucudan okuyup listeye işler (tüm akışı yeniden çekmek yerine). */
  const gonderileriTazele = useCallback(async (idler: string[]) => {
    if (!supabase || !idler.length) return;
    const { data, error } = await supabase.from('feed_posts').select('*').in('id', idler);
    if (error || !data) return;
    const gelen = (data as Satir[]).map((r) => satirdanGonderi(r, konumRef.current));
    const mevcut = new Set(son.current.map((g) => g.id));
    const yeni = gelen.filter((g) => !mevcut.has(g.id) && !g.benim).map((g) => g.id);
    setGonderiler((o) => gonderileriBirlestir(o, idler, gelen));
    if (yeni.length) setYeniIdler((o) => [...new Set([...yeni, ...o])]);
  }, []);

  // Canlı olaylarda istenen gönderiler kısa bir gecikmeyle toplanıp tek sorguda okunur.
  const siradakiler = useRef<{ idler: Set<string>; t: ReturnType<typeof setTimeout> | null; an: number }>({ idler: new Set(), t: null, an: 0 });
  const tazeleSirala = useCallback(
    (id: string, gecikme: number) => {
      const s = siradakiler.current;
      s.idler.add(id);
      const an = Date.now() + gecikme;
      if (s.t && s.an <= an) return;
      if (s.t) clearTimeout(s.t);
      s.an = an;
      s.t = setTimeout(() => {
        s.t = null;
        const idler = [...s.idler].slice(0, 50);
        s.idler.clear();
        gonderileriTazele(idler).catch(() => {});
      }, gecikme);
    },
    [gonderileriTazele],
  );

  // Canlı akış: başkalarının yeni gönderileri ve yol uyarıları. Sunucu yalnız gönderinin kimliğini yayınlar; içerik
  // engelleme kurallarıyla feed_posts'tan okunur. Herkes aynı anda sormasın diye okuma rastgele geciktirilir.
  useEffect(() => {
    const db = supabase;
    if (!db || !uid) return;
    let iptal = false;
    const s = siradakiler.current;
    const arasi = (enAz: number, enCok: number) => enAz + Math.random() * (enCok - enAz);
    type Yayin = { gonderi?: string; kategori?: string } | undefined;
    const kanal = db
      .channel('akis', { config: { private: true } })
      .on('broadcast', { event: 'yeni' }, (m) => {
        const p = m.payload as Yayin;
        // Arka plandayken okunmaz; öne gelince akış zaten yenilenir.
        if (!p?.gonderi || AppState.currentState === 'background') return;
        tazeleSirala(p.gonderi, p.kategori === 'uyari' ? arasi(300, 2000) : arasi(1000, 6000));
      })
      .on('broadcast', { event: 'degisti' }, (m) => {
        const id = (m.payload as Yayin)?.gonderi;
        if (id && son.current.some((g) => g.id === id)) tazeleSirala(id, arasi(300, 3000));
      });
    // Kapalı kanala katılmadan önce oturum jetonu bağlantıya verilmiş olmalı.
    db.realtime
      .setAuth()
      .catch(() => {})
      .finally(() => {
        if (!iptal) kanal.subscribe();
      });
    return () => {
      iptal = true;
      if (s.t) clearTimeout(s.t);
      s.t = null;
      s.idler.clear();
      db.removeChannel(kanal);
    };
  }, [uid, tazeleSirala]);

  // Anlık: katılma istekleri (RLS: yalnız ilgili satırlar gelir), silinen gönderiler.
  // Silme olaylarını sunucu süzemez, herkese yalnız kimlikle gelir; ilgisiz olanlar sorgu yapmadan burada elenir.
  useEffect(() => {
    const db = supabase;
    if (!db || !uid) return;
    let baglandi = false;
    let t: ReturnType<typeof setTimeout> | null = null;
    const kanal = db
      .channel(`canli-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ride_requests' }, (p) => {
        const silindi = p.eventType === 'DELETE';
        const y = (silindi ? p.old : p.new) as { post_id?: string; user_id?: string; status?: IstekDurumu };
        const benim = y.user_id === uid;
        if (silindi && !benim && !son.current.some((g) => g.id === y.post_id && g.benim)) return;
        if (benim && y.post_id) {
          const postId = y.post_id;
          setIstekler((o) => {
            const { [postId]: _, ...kalan } = o;
            return !silindi && y.status ? { ...kalan, [postId]: y.status } : kalan;
          });
        }
        setCanli((o) => ({ ...o, istek: o.istek + 1 }));
        // Katılan sayısı ve ilanın eşleşme durumu.
        if (y.post_id && son.current.some((g) => g.id === y.post_id)) tazeleSirala(y.post_id, 700);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'posts' }, (p) => {
        const id = (p.old as { id?: string }).id;
        if (!id) return;
        ekstraRef.current.delete(id);
        setGonderiler((o) => (o.some((g) => g.id === id) ? o.filter((g) => g.id !== id) : o));
        setYeniIdler((o) => (o.includes(id) ? o.filter((x) => x !== id) : o));
      })
      .subscribe((durum) => {
        if (durum !== 'SUBSCRIBED') return;
        // Bağlantı kopup geri geldiyse arada kaçan gönderiler için akış bir kez yenilenir.
        if (baglandi && Date.now() - sonYenileme.current > 60_000 && AppState.currentState !== 'background') {
          if (t) clearTimeout(t);
          t = setTimeout(() => yenile(), Math.random() * 5000);
        }
        baglandi = true;
      });
    return () => {
      if (t) clearTimeout(t);
      db.removeChannel(kanal);
    };
  }, [uid, yenile, tazeleSirala]);

  // Yeni mesajlar: yalnız üyesi olunan sohbetler dinlenir. Sohbet listesi değişince (yeni grup, yeni kişi) dinleme güncellenir.
  const [suzgecler, setSuzgecler] = useState('');
  useEffect(() => {
    if (!uid) {
      odaKimlikleriniUnut();
      setSuzgecler('');
      return;
    }
    return odaKimlikleriniDinle((idler) => setSuzgecler(odaSuzgecleri(idler).join('|')));
  }, [uid]);
  const mesajKanalNo = useRef(0);
  useEffect(() => {
    const db = supabase;
    if (!db || !uid || !suzgecler) return;
    const kanal = db.channel(`mesajlar-${uid}-${++mesajKanalNo.current}`);
    for (const filter of suzgecler.split('|'))
      kanal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter }, () => {
        setCanli((o) => ({ ...o, mesaj: o.mesaj + 1 }));
      });
    kanal.subscribe();
    return () => {
      db.removeChannel(kanal);
    };
  }, [uid, suzgecler]);
  // Listede henüz olmayan bir sohbetten gelen ilk mesaj: bildirimi düşünce liste yenilenir, dinleme de güncellenir.
  useEffect(() => {
    if (!uid) return;
    return sohbetPushuDinle(() => setCanli((o) => ({ ...o, mesaj: o.mesaj + 1 })));
  }, [uid]);

  const gonderiSil = useCallback(
    async (id: string) => {
      if (supabase) {
        const { error } = await supabase.from('posts').delete().eq('id', id);
        if (error) return false;
      }
      listeAnimasyonu();
      setGonderiler((o) => o.filter((g) => g.id !== id));
      return true;
    },
    [],
  );

  const gonderiSikayet = useCallback(
    async (id: string, neden: string, not?: string): Promise<'tamam' | 'zaten' | 'hata'> => {
      if (!supabase || !uid) {
        setGonderiler((o) => o.filter((g) => g.id !== id));
        return 'tamam';
      }
      const { error } = await supabase
        .from('post_reports')
        .insert({ post_id: id, reporter_id: uid, reason: neden.slice(0, 300), detail: not?.trim() ? not.trim().slice(0, 300) : null });
      const sonuc = !error ? 'tamam' : error.code === '23505' ? 'zaten' : 'hata';
      // Şikâyet eden kişiye gönderi hemen gizlenir.
      if (sonuc !== 'hata') setGonderiler((o) => o.filter((g) => g.id !== id));
      return sonuc;
    },
    [uid],
  );

  const ekle = useCallback(
    async (g: YeniGonderi) => {
      if (supabase && uid) {
        const secilen = g.video ? [] : (g.fotoUriler ?? []).slice(0, MAKS_FOTO);
        // Fotoğraflar sırayla değil birlikte yüklenir; başarısız olanlar atlanır ve kullanıcıya bildirilir.
        const yuklenen = await Promise.all(secilen.map((uri) => fotoYukle(uri)));
        const yollar = yuklenen.filter((y): y is string => !!y);
        // Videonun kapağı normal gönderi fotoğrafıdır; adları aynıdır (X.mp4 ve X.jpg).
        const videoAdi = g.video ? rastgeleAd() : null;
        if (g.video && videoAdi) {
          const [video, kapak] = await Promise.all([videoYukle('post-videos', videoAdi, g.video).catch(() => false), fotoYukle(g.video.kapakUri, `${videoAdi}.jpg`)]);
          if (!video || !kapak) {
            Alert.alert('Video yüklenemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
            return false;
          }
          yollar.push(kapak);
        }
        const yol = yollar[0] ?? null;
        if (yollar.length < secilen.length) {
          Alert.alert('Bazı fotoğraflar yüklenemedi', `${secilen.length - yollar.length} fotoğraf eklenemedi. Gönderin diğerleriyle paylaşıldı.`);
        }
        const { error: yazHata } = await supabase.from('posts').insert({
          author_id: uid,
          is_anonymous: g.anonim,
          category: g.kategori,
          body: g.metin.trim(),
          place: g.konum.trim() || null,
          lat: g.enlem ?? null,
          lng: g.boylam ?? null,
          city: g.sehir ?? null,
          ride_type: g.surusTuru ? (g.surusTuru === 'planli' ? 'planned' : 'instant') : null,
          starts_at: g.baslangic ?? null,
          warning_type: g.kategori === 'uyari' ? (g.uyariTuru ?? null) : null,
          yolcu_turu: g.kategori === 'yolcu' ? (g.yolcuTuru ?? null) : null,
          has_photo: yollar.length > 0,
          photo_path: yol,
          photo_paths: yollar,
          ...(g.resmi ? { is_official: true } : {}),
          ...(g.link ? { link_url: g.link.adres, link_ad: g.link.ad } : {}),
          ...(g.video && videoAdi ? { video_path: `${videoAdi}.mp4`, video_sure_ms: g.video.sureMs } : {}),
        });
        if (!yazHata) olay(g.kategori === 'surus' ? 'surus_paylasildi' : g.kategori === 'uyari' ? 'uyari_paylasildi' : 'gonderi_paylasildi', false);
        if (yazHata && !resmiUyarisi(yazHata) && !moderasyonUyarisi(yazHata) && !hizUyarisi(yazHata) && !(await kisitUyarisi())) Alert.alert('Paylaşılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
        await yenile();
        return !yazHata;
      }
      const yeni: AkisGonderisi = {
        id: `y${Date.now()}`,
        anonim: g.anonim,
        yazar: g.resmi ? 'Roteri' : g.anonim ? 'Anonim Sürücü' : ben.ad,
        resmi: g.resmi,
        link: g.link,
        motor: g.resmi ? '' : ben.motor,
        konum: g.konum.trim() || 'Konum belirtilmedi',
        zaman: 'Şimdi',
        olusturma: new Date().toISOString(),
        surusTuru: g.surusTuru,
        baslangic: g.baslangic,
        uyariTuru: g.uyariTuru,
        yolcuTuru: g.yolcuTuru,
        kategori: g.kategori,
        metin: g.metin.trim(),
        gorsel: !!g.fotoUriler?.length || !!g.video,
        fotoUrl: g.video?.kapakUri ?? g.fotoUriler?.[0],
        fotoUrlleri: g.video ? [g.video.kapakUri] : g.fotoUriler,
        videoSureMs: g.video?.sureMs,
        videoUrl: g.video?.uri,
        enlem: g.enlem,
        boylam: g.boylam,
        sehir: g.sehir,
        mesafeKm: 0,
        selam: 0,
        geliyorum: bulusmaMi(g.kategori) ? 0 : undefined,
        yorumSayisi: 0,
        yorumlar: [],
        selamVerdi: false,
        geliyorumDedi: false,
      };
      setGonderiler((o) => [yeni, ...o]);
      return true;
    },
    [uid, yenile],
  );

  const selamDegistir = useCallback(
    (id: string) => {
      if (supabase && uid) {
        const g = son.current.find((x) => x.id === id);
        if (g) {
          (g.selamVerdi
            ? supabase.from('post_salutes').delete().eq('post_id', id).eq('user_id', uid)
            : supabase.from('post_salutes').insert({ post_id: id, user_id: uid })
          ).then(() => {});
        }
      }
      setGonderiler((o) =>
        o.map((g) => (g.id === id ? { ...g, selamVerdi: !g.selamVerdi, selam: g.selam + (g.selamVerdi ? -1 : 1) } : g)),
      );
    },
    [uid],
  );

  const istekGonderFn = useCallback(
    async (id: string) => {
      if (!uid) return;
      const hata = await istekGonder(id, uid);
      if (hata) {
        if (hizUyarisi(hata) || (await kisitUyarisi())) return;
        Alert.alert('İstek gönderilemedi', `${hata}\n\nSupabase'de tüm migration dosyaları çalıştırıldı mı?`);
        return;
      }
      setIstekler((o) => ({ ...o, [id]: 'pending' }));
      olay('surus_istegi', false);
    },
    [uid],
  );
  const istekGeriAlFn = useCallback(
    async (id: string) => {
      if (uid && (await istekGeriAl(id, uid))) {
        setIstekler((o) => {
          const { [id]: _, ...kalan } = o;
          return kalan;
        });
      }
    },
    [uid],
  );

  const geliyorumDegistir = useCallback(
    async (id: string) => {
      if (supabase && uid) {
        const g = son.current.find((x) => x.id === id);
        if (g && pasifMi(g)) return;
        // Sürüş ve artçı ilanında "Ben de Geliyorum!" / "Artçı ol" / "Artçı al" = katılma isteği (sahibi kabul eder).
        if (g && bulusmaMi(g.kategori) && !g.benim) {
          const d = istekRef.current[id];
          if (d === 'accepted' || d === 'declined') return;
          const bekliyor = d === 'pending';
          if (bekliyor) await istekGeriAlFn(id);
          else {
            await istekGonderFn(id);
            if (!istekRef.current[id]) return;
          }
          (bekliyor
            ? supabase.from('post_rsvps').delete().eq('post_id', id).eq('user_id', uid)
            : supabase.from('post_rsvps').insert({ post_id: id, user_id: uid })
          ).then(() => {});
          setGonderiler((o) =>
            o.map((x) => (x.id === id ? { ...x, geliyorumDedi: !bekliyor, geliyorum: (x.geliyorum ?? 0) + (bekliyor ? -1 : 1) } : x)),
          );
          return;
        }
        if (g) {
          (g.geliyorumDedi
            ? supabase.from('post_rsvps').delete().eq('post_id', id).eq('user_id', uid)
            : supabase.from('post_rsvps').insert({ post_id: id, user_id: uid })
          ).then(() => {});
        }
      }
      setGonderiler((o) =>
        o.map((g) =>
          g.id === id
            ? { ...g, geliyorumDedi: !g.geliyorumDedi, geliyorum: (g.geliyorum ?? 0) + (g.geliyorumDedi ? -1 : 1) }
            : g,
        ),
      );
    },
    [uid, istekGonderFn, istekGeriAlFn, gonderiSil, gonderiSikayet, konumum, konumNokta, konumGps],
  );

  // Canlı silme olayı yalnız yorumun kimliğini taşır: hangi gönderiye ait olduğu buradan bulunur.
  const yorumGonderisi = useRef(new Map<string, string>());
  const yorumlariYukle = useCallback(async (id: string) => {
    if (!supabase) return;
    type YSatir = {
      id: string;
      body: string;
      edited_at?: string | null;
      photo_path?: string | null;
      created_at: string;
      author_id: string | null;
      profiles: { username: string; display_name: string | null; avatar_path?: string | null; motorcycles?: { model: string; created_at: string }[] | null } | null;
    };
    // Yorumcunun avatarı ve motoru da gelir; bu ek alanlar okunamazsa sade sorguya düşülür.
    const ilk = await supabase
      .from('post_comments')
      .select('id, body, created_at, edited_at, photo_path, author_id, profiles(username, display_name, avatar_path, motorcycles(model, created_at))')
      .eq('post_id', id)
      .order('created_at', { ascending: true });
    let data: unknown[] | null = ilk.data;
    if (ilk.error) {
      const sade = await supabase
        .from('post_comments')
        .select('id, body, created_at, author_id, profiles(username, display_name)')
        .eq('post_id', id)
        .order('created_at', { ascending: true });
      data = sade.data;
    }
    const yorumlar = ((data ?? []) as YSatir[]).map((y) => {
      const motorlar = [...(y.profiles?.motorcycles ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
      yorumGonderisi.current.set(y.id, id);
      return {
        id: y.id,
        duzenlendi: !!y.edited_at,
        yazar: y.profiles?.display_name ?? y.profiles?.username ?? 'Sürücü',
        metin: y.photo_path && y.body === FOTO_YORUM ? '' : y.body,
        fotoUrl: fotoAdresi(y.photo_path ?? null),
        kullanici: y.profiles?.username,
        yazarId: y.author_id ?? undefined,
        zaman: y.created_at,
        avatarUrl: avatarAdresi(y.profiles?.avatar_path),
        motor: motorlar[0]?.model,
      };
    });
    setGonderiler((o) => o.map((g) => (g.id === id ? { ...g, yorumlar, yorumSayisi: yorumlar.length } : g)));
  }, []);

  const yorumEkle = useCallback(
    async (id: string, metin: string, fotoUri?: string) => {
      const t = metin.trim();
      if (!t && !fotoUri) return false;
      if (supabase && uid) {
        const yol = fotoUri ? await fotoYukle(fotoUri) : null;
        if (fotoUri && !yol) {
          Alert.alert('Fotoğraf yüklenemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
          return false;
        }
        const { error: yorumHata } = await supabase.from('post_comments').insert({ post_id: id, author_id: uid, body: t || FOTO_YORUM, ...(yol ? { photo_path: yol } : {}) });
        if (yorumHata && !moderasyonUyarisi(yorumHata) && !hizUyarisi(yorumHata) && !(await kisitUyarisi())) Alert.alert('Yorum gönderilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
        await yorumlariYukle(id);
        return !yorumHata;
      }
      setGonderiler((o) =>
        o.map((g) =>
          g.id === id ? { ...g, yorumlar: [...g.yorumlar, { yazar: ben.ad, metin: t, fotoUrl: fotoUri, yazarId: uid, zaman: new Date().toISOString() }], yorumSayisi: g.yorumSayisi + 1 } : g,
        ),
      );
      return true;
    },
    [uid, yorumlariYukle],
  );

  const yorumDuzenle = useCallback(
    async (postId: string, yorumId: string, metin: string) => {
      const t = metin.trim();
      if (!t || !supabase) return false;
      const { error } = await supabase.rpc('yorum_duzenle', { p_id: yorumId, p_body: t });
      if (error) {
        await duzenlemeHatasi(error, 'yorum');
        return false;
      }
      setGonderiler((o) =>
        o.map((g) => (g.id === postId ? { ...g, yorumlar: g.yorumlar.map((y) => (y.id === yorumId ? { ...y, metin: t, duzenlendi: true } : y)) } : g)),
      );
      return true;
    },
    [],
  );

  const yorumSil = useCallback(async (postId: string, yorumId: string) => {
    if (!supabase) return false;
    const { data, error } = await supabase.from('post_comments').delete().eq('id', yorumId).select('id');
    if (error || !data?.length) {
      if (error) await duzenlemeHatasi(error, 'yorum');
      else Alert.alert('Silinemedi', 'Bu yorumu silme yetkin yok ya da yorum zaten silinmiş.');
      await yorumlariYukle(postId);
      return false;
    }
    yorumGonderisi.current.delete(yorumId);
    setGonderiler((o) =>
      o.map((g) => (g.id === postId ? { ...g, yorumlar: g.yorumlar.filter((y) => y.id !== yorumId), yorumSayisi: Math.max(0, g.yorumSayisi - 1) } : g)),
    );
    return true;
  }, [yorumlariYukle]);

  // Yorumlar yalnız açık gönderi için dinlenir: başka gönderilere gelen yorumlar bu telefonda sorgu üretmez.
  const yorumlariDinle = useCallback(
    (id: string) => {
      const db = supabase;
      if (!db || !uid) return () => {};
      let t: ReturnType<typeof setTimeout> | null = null;
      const tazele = () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => yorumlariYukle(id), 400);
      };
      const filter = `post_id=eq.${id}`;
      const kanal = db
        .channel(`yorum-${id}-${uid}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments', filter }, tazele)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'post_comments', filter }, tazele)
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'post_comments' }, (p) => {
          const yorumId = (p.old as { id?: string }).id;
          if (!yorumId || yorumGonderisi.current.get(yorumId) !== id) return;
          yorumGonderisi.current.delete(yorumId);
          setGonderiler((o) =>
            o.map((g) => {
              if (g.id !== id || !g.yorumlar.some((y) => y.id === yorumId)) return g;
              return { ...g, yorumlar: g.yorumlar.filter((y) => y.id !== yorumId), yorumSayisi: Math.max(0, g.yorumSayisi - 1) };
            }),
          );
        })
        .subscribe();
      return () => {
        if (t) clearTimeout(t);
        db.removeChannel(kanal);
      };
    },
    [uid, yorumlariYukle],
  );

  const gonderiDuzenle = useCallback(
    async (id: string, d: GonderiDuzeltme) => {
      const metin = d.metin.trim();
      if (!metin) return false;
      if (supabase) {
        const { error } = await supabase.rpc('gonderi_duzenle', {
          p_id: id,
          p_metin: metin,
          p_baslangic: d.baslangic ?? null,
          p_yer: d.konum ?? null,
          p_enlem: d.enlem ?? null,
          p_boylam: d.boylam ?? null,
          p_sehir: d.sehir ?? null,
        });
        if (error) {
          await duzenlemeHatasi(error, 'gonderi');
          return false;
        }
        await gonderileriTazele([id]).catch(() => {});
        return true;
      }
      setGonderiler((o) =>
        o.map((g) =>
          g.id === id
            ? { ...g, metin, duzenlendi: true, baslangic: d.baslangic ?? g.baslangic, konum: d.konum ?? g.konum, enlem: d.enlem ?? g.enlem, boylam: d.boylam ?? g.boylam, sehir: d.konum ? d.sehir : g.sehir }
            : g,
        ),
      );
      return true;
    },
    [gonderileriTazele],
  );

  const deger = useMemo<Baglam>(
    () => ({
      gonderiler,
      takipler,
      yeniIdler,
      yenileriGoster,
      yukleniyor,
      yenile,
      dahaVar,
      dahaYukleniyor,
      dahaYukle,
      gonderiGetir,
      ekle,
      selamDegistir,
      geliyorumDegistir,
      yorumlariYukle,
      yorumlariDinle,
      yorumEkle,
      yorumDuzenle,
      yorumSil,
      istekler,
      canli,
      istekGonder: istekGonderFn,
      istekGeriAl: istekGeriAlFn,
      gonderiSil,
      gonderiDuzenle,
      gonderiSikayet,
      konumum,
      konumNokta,
      konumGps,
    }),
    [gonderiler, takipler, yeniIdler, yenileriGoster, yukleniyor, yenile, dahaVar, dahaYukleniyor, dahaYukle, gonderiGetir, ekle, selamDegistir, geliyorumDegistir, yorumlariYukle, yorumlariDinle, yorumEkle, yorumDuzenle, yorumSil, istekler, canli, istekGonderFn, istekGeriAlFn, gonderiSil, gonderiDuzenle, gonderiSikayet, konumum, konumNokta, konumGps],
  );
  const eylemler = useMemo<Eylemler>(
    () => ({ selamDegistir, geliyorumDegistir, yorumlariYukle, yorumlariDinle, yorumEkle, yorumDuzenle, yorumSil, istekGeriAl: istekGeriAlFn, gonderiSil, gonderiSikayet }),
    [selamDegistir, geliyorumDegistir, yorumlariYukle, yorumlariDinle, yorumEkle, yorumDuzenle, yorumSil, istekGeriAlFn, gonderiSil, gonderiSikayet],
  );
  return (
    <AkisBaglami.Provider value={deger}>
      <AkisEylemBaglami.Provider value={eylemler}>{children}</AkisEylemBaglami.Provider>
    </AkisBaglami.Provider>
  );
}

export function useAkisEylemleri(): Eylemler {
  const b = useContext(AkisEylemBaglami);
  if (!b) throw new Error('AkisSaglayici eksik');
  return b;
}

export function useAkis(): Baglam {
  const b = useContext(AkisBaglami);
  if (!b) throw new Error('AkisSaglayici eksik');
  return b;
}
