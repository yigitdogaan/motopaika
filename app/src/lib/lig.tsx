import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { avatarAdresi } from './profil';
import { useOturum } from './oturum';
import { supabase } from './supabase';

export type LigDonemi = 'hafta' | 'tum';
export type LigKisisi = { sira: number; id: string; ad: string; kullaniciAdi: string; avatarUrl?: string; puan: number };
export type LigDurumum = { puan: number; sira: number | null; gorunur: boolean; kalan: number; paylasti: boolean };

/** Puan kuralları: ekranda "Nasıl puan kazanırım?" bölümünde gösterilir (sunucudaki tetikleyicilerle aynı). */
export const PUAN_KURALLARI: { ad: string; puan: string; not: string }[] = [
  { ad: 'Sürüş kurmak', puan: '+10', not: 'Günde en çok 2 sürüş' },
  { ad: 'Sürüş geri bildirimi vermek', puan: '+5', not: 'Katıldığın sürüş başına' },
  { ad: 'Sürüşün "iyiydi" alırsa', puan: '+3', not: 'Katılımcı başına' },
  { ad: 'Yol uyarısı paylaşmak', puan: '+5', not: 'Günde en çok 3 uyarı' },
  { ad: 'Gönderi paylaşmak', puan: '+3', not: 'Günde en çok 3 gönderi' },
  { ad: 'Aldığın selam', puan: '+1', not: 'Farklı kişilerden, günde en çok 30' },
  { ad: 'Başkasının gönderisine yorum', puan: '+1', not: 'Günde en çok 10' },
  { ad: 'Yol uyarısına oy vermek', puan: '+1', not: 'Günde en çok 5' },
  { ad: 'Uyarın "hâlâ orada" diye doğrulanırsa', puan: '+1', not: 'Farklı kişilerden, günde en çok 20' },
];

type Satir = { sira: number; user_id: string; display_name: string | null; username: string; avatar_path: string | null; puan: number };

export async function ligListesi(donem: LigDonemi): Promise<LigKisisi[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('lig_listesi', { p_donem: donem });
  if (error || !Array.isArray(data)) return null;
  return (data as Satir[]).map((r) => ({
    sira: Number(r.sira),
    id: r.user_id,
    ad: r.display_name?.trim() || r.username,
    kullaniciAdi: r.username,
    avatarUrl: avatarAdresi(r.avatar_path),
    puan: Number(r.puan),
  }));
}

export async function ligBenim(donem: LigDonemi): Promise<LigDurumum | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('lig_benim', { p_donem: donem });
  const r = (Array.isArray(data) ? data[0] : data) as { puan: number; sira: number | null; gorunur: boolean; kalan: number; paylasti?: boolean } | undefined;
  if (error || !r) return null;
  return { puan: Number(r.puan), sira: r.sira === null ? null : Number(r.sira), gorunur: !!r.gorunur, kalan: Number(r.kalan), paylasti: r.paylasti !== false };
}

export async function ligdeGorunAyarla(gorunur: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('ligde_gorun', { p_gorunur: gorunur });
  return !error && data === true;
}

/** Kullanıcının bu hafta ilk 10'daki sırası (rozet için); yoksa null. */
const SiraBaglami = createContext<{ sira: (kullaniciId?: string | null) => number | null; paylasti: boolean | null; yenile: () => void }>({
  sira: () => null,
  paylasti: null,
  yenile: () => {},
});

/** Haftalık ilk 10'u bir kez çekip (uygulama öne gelince ve 5 dakikada bir yeniler) akış kartları ile profilde rozet gösterir. */
export function LigSaglayici({ children }: { children: ReactNode }) {
  const { kullanici } = useOturum();
  const uid = supabase ? kullanici?.id : undefined;
  const [harita, setHarita] = useState<Map<string, number>>(() => new Map());
  const [paylasti, setPaylasti] = useState<boolean | null>(null);
  const son = useRef(0);

  const yenile = useCallback(() => {
    if (!uid) return;
    son.current = Date.now();
    ligListesi('hafta')
      .then((l) => {
        if (l) setHarita(new Map(l.map((k) => [k.id, k.sira])));
      })
      .catch(() => {});
    ligBenim('tum')
      .then((b) => setPaylasti(b ? b.paylasti : null))
      .catch(() => {});
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      setHarita(new Map());
      setPaylasti(null);
      return;
    }
    yenile();
    const aralik = setInterval(yenile, 5 * 60_000);
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active' && Date.now() - son.current > 5 * 60_000) yenile();
    });
    return () => {
      clearInterval(aralik);
      abone.remove();
    };
  }, [uid, yenile]);

  const deger = useMemo(() => ({ sira: (id?: string | null) => (id ? (harita.get(id) ?? null) : null), paylasti, yenile }), [harita, paylasti, yenile]);
  return <SiraBaglami.Provider value={deger}>{children}</SiraBaglami.Provider>;
}

export function useLigSirasi(kullaniciId?: string | null): number | null {
  return useContext(SiraBaglami).sira(kullaniciId);
}

export function useLigYenile(): () => void {
  return useContext(SiraBaglami).yenile;
}

/** Kullanıcı en az bir gönderi paylaştı mı? (Lig bunu şart koşar.) Bilinmiyorsa null. */
export function useLigPaylasti(): boolean | null {
  return useContext(SiraBaglami).paylasti;
}
