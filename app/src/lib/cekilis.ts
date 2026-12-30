import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useOturum } from './oturum';
import { supabase } from './supabase';

export type Cekilis = {
  id: string;
  baslik: string;
  vurgu: string | null;
  kurallar: string;
  reels_url: string | null;
  gorsel_yolu: string | null;
  son_katilim: string;
  sonuc_gunu: string;
  /** Yayına alınmamış; yalnız yönetici görür. */
  taslak: boolean;
  acik: boolean;
  instagram: string | null;
  katildi: boolean;
  hak: number;
  /** Katıldıktan sonra ikinci hakka yetecek bir gönderi paylaşmış. */
  gonderi_var: boolean;
};

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const ikiHane = (n: number) => String(n).padStart(2, '0');

/** Türkiye saatiyle "9 Ocak 23.59"; telefonun saat diliminden etkilenmez. */
export function sonKatilimYazi(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]} ${ikiHane(d.getUTCHours())}.${ikiHane(d.getUTCMinutes())}`;
}

/** "2027-01-10" → "10 Ocak" */
export function gunYazi(gun: string): string {
  const [, ay, g] = gun.split('-').map(Number);
  return `${g} ${AYLAR[ay - 1]}`;
}

/** Yazılanı Instagram adına çevirir (profil linki ya da @ ile yazılmış olabilir); geçersizse null. */
export function instagramAdi(ham: string): string | null {
  const ad = ham
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@/, '')
    .toLowerCase();
  return /^[a-z0-9_]([a-z0-9_.]{0,28}[a-z0-9_])?$/.test(ad) && !ad.includes('..') ? ad : null;
}

const HATALAR: [string, string][] = [
  ['CEKILIS_INSTAGRAM_ALINMIS', 'Bu Instagram hesabıyla başka biri katılmış. Hesap seninse destek@roteri.app adresine yaz.'],
  ['CEKILIS_INSTAGRAM', 'Instagram kullanıcı adını kontrol et.'],
  ['CEKILIS_BITTI', 'Çekilişe katılım sona erdi.'],
  ['CEKILIS_GONDERI_YOK', 'Uygun bir gönderi bulamadık. Katıldıktan sonra paylaşılmış, en az 20 karakterlik bir gönderi gerekiyor.'],
  ['CEKILIS_YOK', 'Bu çekiliş artık yayında değil.'],
];

export function cekilisHatasi(mesaj: string): string {
  return HATALAR.find(([k]) => mesaj.includes(k))?.[1] ?? 'Bağlantı kurulamadı. Biraz sonra tekrar dene.';
}

export const cekilisGorseli = (yol: string): string | null => supabase?.storage.from('cekilis').getPublicUrl(yol).data.publicUrl ?? null;

const EN_AZ_ARA_MS = 60_000;
/** İlk okuma başarısız olursa (zayıf internet) şu kadar sonra yeniden denenir. */
const TEKRAR_MS = [3_000, 10_000, 30_000, 60_000];

/** Yayındaki çekiliş ve üyenin durumu. SQL henüz çalıştırılmadıysa ya da çekiliş yoksa null kalır ve düğme görünmez. */
export function useCekilis() {
  const { kullanici } = useOturum();
  const uid = kullanici?.id;
  const [durum, setDurum] = useState<{ uid: string; cekilis: Cekilis | null } | null>(null);
  const son = useRef(0);

  // Son okuma sunucuya ulaşamadıysa true: öne gelince beklemeden yeniden sorulur.
  const okunamadi = useRef(false);

  const yenile = useCallback(async (): Promise<Cekilis | null> => {
    if (!supabase || !uid) return null;
    son.current = Date.now();
    okunamadi.current = true;
    const { data, error } = await supabase.rpc('cekilis_durum');
    // Bağlantı hatasında ekrandaki bilgi korunur.
    if (error) return null;
    okunamadi.current = false;
    const cekilis = (data as Cekilis | null) ?? null;
    setDurum({ uid, cekilis });
    return cekilis;
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    let deneme = 0;
    let iptal = false;
    const dene = async () => {
      t = null;
      await yenile().catch(() => {});
      if (!iptal && okunamadi.current && deneme < TEKRAR_MS.length) t = setTimeout(dene, TEKRAR_MS[deneme++]);
    };
    dene();
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active' && (okunamadi.current || Date.now() - son.current > EN_AZ_ARA_MS)) yenile().catch(() => {});
    });
    return () => {
      iptal = true;
      if (t) clearTimeout(t);
      abone.remove();
    };
  }, [uid, yenile]);

  const cagir = async (ad: 'cekilise_katil' | 'cekilis_ikinci_hak', arg: Record<string, unknown>): Promise<string | null> => {
    if (!supabase || !uid) return cekilisHatasi('');
    try {
      const { data, error } = await supabase.rpc(ad, arg);
      if (error) return cekilisHatasi(error.message);
      setDurum({ uid, cekilis: data as Cekilis });
      return null;
    } catch {
      return cekilisHatasi('');
    }
  };

  const cekilis = durum && durum.uid === uid ? durum.cekilis : null;
  return {
    cekilis,
    yenile,
    /** Başarılıysa null, değilse gösterilecek hata. */
    katil: (instagram: string) => cagir('cekilise_katil', { p_cekilis: cekilis?.id, p_instagram: instagram }),
    ikinciHak: () => cagir('cekilis_ikinci_hak', { p_cekilis: cekilis?.id }),
  };
}
