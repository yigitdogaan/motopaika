import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Anlık bildirim jetonunu alır ve Supabase'e kaydeder.
 * `expo-notifications` yüklü değilse ya da ortam desteklemiyorsa (Expo Go Android, simülatör) sessizce atlar.
 * Gerçek test için development build + gerçek cihaz gerekir.
 */
export const PUSH_AYAR = 'roteri.ayar.push';
const PUSH_JETON = 'roteri.pushToken';

export async function pushKaydet(zorla = false): Promise<string | null> {
  try {
    if (!supabase || !Device.isDevice) return null;
    if (!zorla && (await AsyncStorage.getItem(PUSH_AYAR)) === 'kapali') return null;
    const N = bildirimModulu();
    if (!N) return null;

    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'Genel', importance: N.AndroidImportance.MAX, lightColor: '#FFB800' });
    }
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    await AsyncStorage.setItem(PUSH_JETON, token);
    return token;
  } catch {
    return null;
  }
}

export async function pushSil(token: string | null) {
  if (!supabase || !token) return;
  try {
    await supabase.rpc('unregister_push_token', { p_token: token });
  } catch {}
}

/**
 * `expo-notifications` yalnızca yerel modülleri (ExpoApplication, ExpoPushTokenManager) varsa yüklenir.
 * Expo Go'da ya da eski bir geliştirme sürümünde yoksa modülü hiç içeri almayıp null döner; böylece kırmızı hata ekranı çıkmaz.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function bildirimModulu(): any {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    if (!requireOptionalNativeModule?.('ExpoApplication') || !requireOptionalNativeModule?.('ExpoPushTokenManager')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications');
  } catch {
    return null;
  }
}

const islenen = new Set<string>();
type PushVeri = { tur?: string; postId?: string | null; odaId?: string | null; aktorId?: string | null; grupId?: string | null };

/** Bildirimin taşıdığı veriye göre doğru ekranı seçer: mesaj → sohbet, selam/yorum/takip edilenin gönderisi → gönderi, yeni takipçi → profil, gerisi → bildirimler. */
export function pushHedef(veri: PushVeri | null | undefined): string {
  if (veri?.odaId) return `/sohbet/${veri.odaId}`;
  if (veri?.postId && (veri.tur === 'salute' || veri.tur === 'comment' || veri.tur === 'comment_reply' || veri.tur === 'mention' || veri.tur === 'follow_post' || veri.tur === 'ride_updated' || veri.tur === 'announcement')) return `/gonderi/${veri.postId}`;
  if (veri?.tur === 'staff_urgent' || veri?.tur === 'staff_overdue' || veri?.tur === 'staff_digest') return '/yonetim';
  if ((veri?.tur === 'new_follower' || veri?.tur === 'invite_joined') && veri.aktorId) return `/profil/${veri.aktorId}`;
  if (veri?.tur === 'group_application') return '/yonetim';
  if (veri?.tur === 'group_join_request' && veri.grupId) return `/grup/${veri.grupId}/yonet`;
  if (veri?.tur?.startsWith('group_') && veri.grupId) return `/grup/${veri.grupId}`;
  return '/bildirimler';
}

/**
 * Uygulama açıkken de bildirimin banner olarak görünmesini sağlar; bildirime dokununca ilgili ekrana gider.
 * Uygulama kapalıyken bildirime dokunarak açıldıysa o bildirimin hedefine de gider.
 */
export function pushDinleyicileriKur(git: (yol: string) => void): () => void {
  try {
    const N = bildirimModulu();
    if (!N) return () => {};
    N.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    const ac = (yanit: { notification?: { request?: { identifier?: string; content?: { data?: PushVeri } } } } | null) => {
      if (!yanit) return;
      // Aynı bildirime (soğuk açılış yanıtı) birden fazla kez yönlenmeyi önle.
      const kimlik = yanit.notification?.request?.identifier;
      if (kimlik) {
        if (islenen.has(kimlik)) return;
        islenen.add(kimlik);
      }
      git(pushHedef(yanit.notification?.request?.content?.data));
    };
    N.getLastNotificationResponseAsync?.().then(ac).catch(() => {});
    const abone = N.addNotificationResponseReceivedListener(ac);
    return () => abone.remove();
  } catch {
    return () => {};
  }
}

/** Uygulama açıkken bir sohbet mesajının bildirimi düşünce haber verir (yeni açılan sohbetin ilk mesajı böyle yakalanır). */
export function sohbetPushuDinle(geldi: () => void): () => void {
  try {
    const abone = bildirimModulu()?.addNotificationReceivedListener?.((b: { request?: { content?: { data?: PushVeri } } }) => {
      if (b?.request?.content?.data?.odaId) geldi();
    });
    return () => abone?.remove?.();
  } catch {
    return () => {};
  }
}

/** Ayarlardan anlık bildirimi kapatır: bu cihazın jetonu sunucudan silinir. */
export async function pushKapat() {
  await AsyncStorage.setItem(PUSH_AYAR, 'kapali');
  await pushSil(await AsyncStorage.getItem(PUSH_JETON));
}

/** Ayarlardan açar; izin verilmediyse ya da ortam desteklemiyorsa false döner. */
export async function pushAc(): Promise<boolean> {
  await AsyncStorage.setItem(PUSH_AYAR, 'acik');
  return !!(await pushKaydet(true));
}
