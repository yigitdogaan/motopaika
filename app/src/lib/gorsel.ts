import { Image } from 'react-native';

// Yüklemeden önce fotoğrafı küçültür: telefon kamerasının 4000+ piksellik görüntüsü akışta küçük bir kartta gösterilir,
// tam boyutu gereksiz yere yüklenir ve indirilir. `expo-image-manipulator` kurulu değilse ya da bir hata olursa
// özgün adres aynen döner; yükleme hiçbir koşulda bozulmaz.
type Sonuc = { uri: string };
type ManipulatorModu = {
  SaveFormat?: { JPEG: string };
  ImageManipulator?: {
    manipulate: (uri: string) => {
      resize: (o: { width?: number; height?: number }) => unknown;
      renderAsync: () => Promise<{ saveAsync: (o: { compress: number; format: string }) => Promise<Sonuc> }>;
    };
  };
  manipulateAsync?: (uri: string, eylemler: { resize: { width?: number; height?: number } }[], o: { compress: number; format: string }) => Promise<Sonuc>;
};

let modul: ManipulatorModu | null | undefined;
function yukle(): ManipulatorModu | null {
  if (modul !== undefined) return modul;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modul = require('expo-image-manipulator') as ManipulatorModu;
  } catch {
    modul = null;
  }
  return modul;
}

function boyut(uri: string): Promise<{ w: number; h: number } | null> {
  return new Promise((coz) => Image.getSize(uri, (w, h) => coz({ w, h }), () => coz(null)));
}

/**
 * Özel depodaki dosyanın adresi her açılışta yeniden imzalanır. Telefon aynı fotoğrafı yeniden indirmesin diye
 * önbellek anahtarı imzasız adres olur. Tek seferlik fotoğrafta kullanılmaz (o hiç saklanmaz).
 */
export function medyaKaynagi(uri: string): { uri: string; cacheKey?: string } {
  return uri.includes('/object/sign/') ? { uri, cacheKey: uri.split('?')[0] } : { uri };
}

/** Uzun kenarı `maks` pikselden büyükse küçültür (JPEG, %80). Küçültülemezse özgün adresi döner. */
export async function gorselKucult(uri: string, maks = 1280): Promise<string> {
  try {
    const m = yukle();
    if (!m) return uri;
    const b = await boyut(uri);
    if (!b || Math.max(b.w, b.h) <= maks) return uri;
    const olcu = b.w >= b.h ? { width: maks } : { height: maks };
    const format = m.SaveFormat?.JPEG ?? 'jpeg';
    if (m.ImageManipulator?.manipulate) {
      const ctx = m.ImageManipulator.manipulate(uri);
      ctx.resize(olcu);
      const cikti = await (await ctx.renderAsync()).saveAsync({ compress: 0.8, format });
      return cikti.uri;
    }
    if (m.manipulateAsync) return (await m.manipulateAsync(uri, [{ resize: olcu }], { compress: 0.8, format })).uri;
    return uri;
  } catch {
    return uri;
  }
}
