import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { Linking, Platform } from 'react-native';

import { olay } from './analitik';
import { puanUygunMu, type PuanKaydi } from './puan-kural';
import { surusOzeti } from './surus';

const ANAHTAR = 'roteri.puan.v1';
const BOS: PuanKaydi = { gun: 0, sonGun: '', sonBakis: '', sonIstek: null, sonSorun: null };

async function oku(): Promise<PuanKaydi> {
  try {
    const ham = await AsyncStorage.getItem(ANAHTAR);
    return ham ? { ...BOS, ...(JSON.parse(ham) as Partial<PuanKaydi>) } : BOS;
  } catch {
    return BOS;
  }
}
const yaz = (k: PuanKaydi) => AsyncStorage.setItem(ANAHTAR, JSON.stringify(k)).catch(() => {});

const bugun = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/** Uygulamanın açıldığı farklı günleri sayar. */
export async function puanGunSay(): Promise<void> {
  const k = await oku();
  const g = bugun();
  if (k.sonGun !== g) await yaz({ ...k, gun: k.gun + 1, sonGun: g });
}

/** Sürüşte sorun yaşadığını söyleyen kişiden bir süre puan istenmez. */
export async function puanSorunKaydet(): Promise<void> {
  await yaz({ ...(await oku()), sonSorun: Date.now() });
}

/**
 * Uygun bir andaysa telefonun kendi puanlama penceresini ister (pencereyi gösterip göstermeyeceğine Apple/Google karar verir).
 * Bir düğmeye bağlanmaz ve öncesinde soru sorulmaz: iki mağazanın da kuralı böyle.
 */
export async function puanDene(uid: string, hala: () => boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const k = await oku();
    const g = bugun();
    if (k.sonBakis === g || !puanUygunMu(k, null)) return;
    await yaz({ ...k, sonBakis: g });
    const ozet = await surusOzeti(uid);
    if (!puanUygunMu(k, ozet?.surus ?? 0) || !hala()) return;
    if (!(await StoreReview.isAvailableAsync()) || !hala()) return;
    await yaz({ ...k, sonBakis: g, sonIstek: Date.now() });
    await StoreReview.requestReview();
    olay('puan_istendi', false);
  } catch {
    // Puan penceresi açılamazsa kullanıcı hiçbir şey görmez.
  }
}

/** Ayarlar'daki "Roteri’yi puanla": mağazadaki yorum sayfasını açar. */
export async function magazadaPuanla(): Promise<void> {
  const web = Platform.OS === 'ios' ? 'https://apps.apple.com/app/id6834788440?action=write-review' : 'https://play.google.com/store/apps/details?id=app.roteri.mobil';
  if (Platform.OS === 'android') {
    try {
      await Linking.openURL('market://details?id=app.roteri.mobil');
      return;
    } catch {}
  }
  await Linking.openURL(web).catch(() => {});
}
