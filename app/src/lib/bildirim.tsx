import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useOturum } from './oturum';
import { avatarAdresi } from './profil';
import { supabase } from './supabase';
import { zamanYazi } from './zaman';

export type BildirimTuru = 'ride_request' | 'ride_accepted' | 'ride_declined' | 'salute' | 'comment' | 'comment_reply' | 'follow_post' | 'new_follower' | 'warning' | 'post_removed' | 'account_suspended' | 'account_banned' | 'ride_cancelled' | 'ride_reminder' | 'ride_feedback' | 'new_ride' | 'ride_weather';
export type Bildirim = {
  id: string;
  tur: BildirimTuru;
  postId: string | null;
  aktorId: string | null;
  /** Eylemi yapan kişi (ad, @kullanıcı adı, fotoğraf). */
  aktorAd: string;
  aktorKullanici?: string;
  aktorAvatar?: string;
  /** İlgili gönderinin ilk satırı. */
  gonderiOzeti?: string;
  metin: string;
  /** Yönetim bildirimlerinde yetkilinin yazdığı neden. */
  govde?: string;
  zaman: string;
  olusturma: string;
  okundu: boolean;
};

type Baglam = {
  bildirimler: Bildirim[];
  okunmamis: number;
  /** İlk liste gelene kadar true. */
  yukleniyor: boolean;
  /** Listeyi sunucudan yeniden çeker (aşağı çekip yenile). */
  yenile: () => Promise<void>;
  okunduYap: (id: string) => void;
  hepsiniOkunduYap: () => void;
  sil: (id: string) => void;
};

const BildirimBaglami = createContext<Baglam | null>(null);

export const SISTEM_TURLERI: BildirimTuru[] = ['warning', 'post_removed', 'account_suspended', 'account_banned'];

function metinYap(tur: BildirimTuru, ad: string): string {
  switch (tur) {
    case 'warning': return 'Roteri Ekibi sana bir uyarı gönderdi';
    case 'post_removed': return 'Roteri Ekibi gönderini kaldırdı';
    case 'account_suspended': return 'Roteri Ekibi hesabını geçici olarak askıya aldı';
    case 'account_banned': return 'Roteri Ekibi hesabını yasakladı';
    case 'ride_request': return `${ad} sürüşüne katılmak istiyor`;
    case 'ride_accepted': return `${ad} katılma isteğini kabul etti`;
    case 'ride_declined': return `${ad} katılma isteğini reddetti`;
    case 'salute': return `${ad} sana selam verdi`;
    case 'comment': return `${ad} gönderine yorum yaptı`;
    case 'comment_reply': return `${ad} yorum yazdığın gönderiye yorum yaptı`;
    case 'follow_post': return `${ad} yeni bir gönderi paylaştı`;
    case 'new_follower': return `${ad} seni takip etmeye başladı`;
    case 'ride_cancelled': return `${ad} iptal edildi`;
    case 'ride_reminder': return `${ad}: sürüşün 1 saat içinde başlıyor`;
    case 'ride_feedback': return `${ad} ile yaptığın sürüş nasıldı?`;
    case 'new_ride': return `${ad} şehrinde yeni bir sürüş açtı`;
    case 'ride_weather': return `${ad}: sürüşünün saatinde hava bozabilir`;
  }
}

const simdi = Date.now();
const DEMO: Bildirim[] = [
  { id: 'd1', tur: 'ride_request', postId: null, aktorId: null, aktorAd: 'Elif D.', gonderiOzeti: 'Pazar Şile kahvaltı sürüşü', metin: 'Elif D. sürüşüne katılmak istiyor', zaman: '5 dk önce', olusturma: new Date(simdi - 5 * 60000).toISOString(), okundu: false },
  { id: 'd2', tur: 'salute', postId: null, aktorId: null, aktorAd: 'Mert S.', gonderiOzeti: 'Balatayı değiştirdim', metin: 'Mert S. sana selam verdi', zaman: '1 sa önce', olusturma: new Date(simdi - 3600000).toISOString(), okundu: false },
  { id: 'd3', tur: 'comment', postId: null, aktorId: null, aktorAd: 'Burak T.', gonderiOzeti: 'Gece sürüşü rotası', metin: 'Burak T. gönderine yorum yaptı', zaman: 'Dün', olusturma: new Date(simdi - 30 * 3600000).toISOString(), okundu: true },
];

type Satir = {
  id: string;
  type: BildirimTuru;
  post_id: string | null;
  actor_id: string | null;
  read_at: string | null;
  created_at: string;
  actor: { username: string; display_name: string | null; avatar_path: string | null } | null;
  post: { body: string } | null;
  body: string | null;
};

/** Bildirimler: Supabase Realtime ile anında düşer; çan simgesindeki kırmızı sayı okunmamış sayısıdır. */
export function BildirimSaglayici({ children }: { children: ReactNode }) {
  const { kullanici } = useOturum();
  const uid = supabase ? kullanici?.id : undefined;
  const [bildirimler, setBildirimler] = useState<Bildirim[]>(supabase ? [] : DEMO);
  const [yukleniyor, setYukleniyor] = useState(!!supabase);

  const yukle = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from('notifications')
      .select('id, type, post_id, actor_id, body, read_at, created_at, actor:profiles!notifications_actor_id_fkey(username, display_name, avatar_path), post:posts(body)')
      .order('created_at', { ascending: false })
      .limit(50);
    setYukleniyor(false);
    setBildirimler(
      ((data ?? []) as unknown as Satir[]).map((r) => {
        const sistem = SISTEM_TURLERI.includes(r.type);
        // Sürüş iptali ve hatırlatmasında kişi yok; satırın başındaki kalın ad yerine konu yazılır.
        const ad = sistem ? 'Roteri Ekibi' : r.type === 'ride_cancelled' ? 'Sürüş' : r.type === 'ride_reminder' ? 'Hatırlatma' : r.type === 'ride_weather' ? 'Hava uyarısı' : (r.actor?.display_name ?? r.actor?.username ?? 'Bir sürücü');
        return {
          id: r.id,
          tur: r.type,
          postId: r.post_id,
          aktorId: r.actor_id,
          aktorAd: ad,
          aktorKullanici: r.actor?.username,
          aktorAvatar: avatarAdresi(r.actor?.avatar_path),
          gonderiOzeti: r.post?.body ? r.post.body.split('\n')[0].slice(0, 90) : undefined,
          metin: metinYap(r.type, ad),
          govde: r.body ?? undefined,
          zaman: zamanYazi(r.created_at),
          olusturma: r.created_at,
          okundu: !!r.read_at,
        };
      }),
    );
  }, []);

  useEffect(() => {
    const db = supabase;
    if (!db) return;
    if (!uid) {
      setBildirimler([]);
      return;
    }
    setYukleniyor(true);
    // Biten sürüşlerin alınan davetlerini sunucuda temizle, sonra listeyi çek (sunucuda ayrıca yarım saatte bir de çalışır).
    Promise.resolve(db.rpc('biten_surus_davetlerini_temizle'))
      .catch(() => {})
      .finally(() => yukle());
    const kanal = db
      .channel(`bildirim-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => yukle())
      .subscribe();
    return () => {
      db.removeChannel(kanal);
    };
  }, [uid, yukle]);

  const okunduYap = useCallback(
    (id: string) => {
      setBildirimler((o) => o.map((b) => (b.id === id ? { ...b, okundu: true } : b)));
      supabase?.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).then(() => {});
    },
    [],
  );

  const hepsiniOkunduYap = useCallback(() => {
    setBildirimler((o) => o.map((b) => ({ ...b, okundu: true })));
    if (supabase && uid) {
      supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null).then(() => {});
    }
  }, [uid]);

  const sil = useCallback((id: string) => {
    setBildirimler((o) => o.filter((b) => b.id !== id));
    supabase?.from('notifications').delete().eq('id', id).then(() => {});
  }, []);

  const okunmamis = bildirimler.filter((b) => !b.okundu).length;
  const deger = useMemo<Baglam>(() => ({ bildirimler, okunmamis, yukleniyor, yenile: yukle, okunduYap, hepsiniOkunduYap, sil }), [bildirimler, okunmamis, yukleniyor, yukle, okunduYap, hepsiniOkunduYap, sil]);
  return <BildirimBaglami.Provider value={deger}>{children}</BildirimBaglami.Provider>;
}

export function useBildirim(): Baglam {
  const b = useContext(BildirimBaglami);
  if (!b) throw new Error('BildirimSaglayici eksik');
  return b;
}
