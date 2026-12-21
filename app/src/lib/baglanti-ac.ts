import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking } from 'react-native';

import { disUygulamaMi, uygulamaIciYol } from './metin';
import { kullaniciAdindanId } from './surucu-ara';

/** Metindeki linke dokunulunca: Roteri linki uygulamada, kendi uygulaması olan siteler o uygulamada, kalanı uygulama içi tarayıcıda açılır. */
export async function baglantiAc(adres: string): Promise<void> {
  const ic = uygulamaIciYol(adres);
  if (ic) {
    router.push(ic as never);
    return;
  }
  try {
    if (disUygulamaMi(adres)) await Linking.openURL(adres);
    else await WebBrowser.openBrowserAsync(adres);
  } catch {
    await Linking.openURL(adres).catch(() => Alert.alert('Bağlantı açılamadı', 'Bu adres geçersiz olabilir.'));
  }
}

/** @etikete dokunulunca o kişinin profilini açar. */
export async function etiketAc(kullanici: string): Promise<void> {
  const id = await kullaniciAdindanId(kullanici);
  if (id) router.push({ pathname: '/profil/[id]', params: { id } } as never);
  else Alert.alert('Sürücü bulunamadı', `@${kullanici} adında bir sürücü yok ya da kullanıcı adını değiştirmiş.`);
}
