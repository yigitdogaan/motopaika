import { Alert } from 'react-native';

import { moderasyonUyarisi } from './moderasyon/uygula';
import { hizUyarisi, kisitUyarisi } from './yonetim';

/** Yorum ve mesajlar yalnız ilk 15 dakika içinde düzenlenebilir (sunucu da aynı kuralı uygular). */
export const DUZENLEME_SURESI_DK = 15;
/** Gönderinin yazısı ilk 24 saat düzenlenebilir (sunucu da aynı kuralı uygular). */
export const GONDERI_DUZENLEME_SAAT = 24;

/** Bu zamanda yazılan içerik hâlâ düzenlenebilir mi? */
export function duzenlenebilir(zaman: string | undefined, simdi = Date.now(), dakika = DUZENLEME_SURESI_DK): boolean {
  if (!zaman) return false;
  const t = Date.parse(zaman);
  return Number.isFinite(t) && simdi - t < dakika * 60_000;
}

type DuzenlenecekGonderi = { benim?: boolean; kategori: string; surusTuru?: 'anlik' | 'planli'; baslangic?: string; olusturma?: string };

/** Saat ve buluşma yeri yalnız başlamamış planlı sürüş ve artçı ilanında değişir. */
export function planDuzenlenebilir(g: DuzenlenecekGonderi, simdi = Date.now()): boolean {
  return !!g.benim && (g.kategori === 'surus' || g.kategori === 'yolcu') && g.surusTuru === 'planli' && !!g.baslangic && Date.parse(g.baslangic) > simdi;
}

/** Kendi gönderimi düzenleyebilir miyim? İlk 24 saat; başlamamış planlı buluşmada başlangıca kadar. */
export function gonderiDuzenlenebilir(g: DuzenlenecekGonderi, simdi = Date.now()): boolean {
  return !!g.benim && (duzenlenebilir(g.olusturma, simdi, GONDERI_DUZENLEME_SAAT * 60) || planDuzenlenebilir(g, simdi));
}

/** Düzenleme/silme hatasını kullanıcıya açıklar. */
export async function duzenlemeHatasi(hata: { message?: string } | null | undefined, ne: 'yorum' | 'mesaj' | 'gonderi'): Promise<void> {
  if (!hata) return;
  const m = hata.message ?? '';
  if (m.includes('DUZENLEME_SURESI')) {
    Alert.alert(
      'Düzenleme süresi doldu',
      ne === 'gonderi'
        ? `Gönderiler yalnızca ilk ${GONDERI_DUZENLEME_SAAT} saat içinde düzenlenebilir.`
        : `${ne === 'yorum' ? 'Yorumlar' : 'Mesajlar'} yalnızca ilk ${DUZENLEME_SURESI_DK} dakika içinde düzenlenebilir.`,
    );
    return;
  }
  if (m.includes('DUZENLEME_KAPALI')) return Alert.alert('Şu an düzenlenemiyor', 'Bu gönderi şu an düzenlenemiyor. Daha sonra yeniden deneyebilirsin.');
  if (m.includes('SURUS_BASLADI')) return Alert.alert('Buluşma başladı', 'Başlayan buluşmanın saati ve yeri değiştirilemez.');
  if (m.includes('PLAN_SINIRI')) return Alert.alert('Değişiklik sınırı doldu', 'Bir buluşmanın saati ve yeri en çok 5 kez değiştirilebilir. Yazıyı düzenleyebilir ya da katılanlara sohbetten haber verebilirsin.');
  if (m.includes('gecersiz saat')) return Alert.alert('Saat uygun değil', 'Başlangıç saati en az 10 dakika sonrası olmalı.');
  if (moderasyonUyarisi(hata) || hizUyarisi(hata)) return;
  if (await kisitUyarisi()) return;
  Alert.alert('İşlem yapılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
}
