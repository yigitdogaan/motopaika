import * as Location from 'expo-location';

export type Konum = { lat: number; lng: number; yer: string; sehir?: string };

type Adres = Partial<Record<'district' | 'subregion' | 'city' | 'region' | 'name', string | null>>;

/**
 * Adresten "İlçe, Şehir" yazar. Türkiye'de `subregion` ilçe, `region` il, `district` mahalledir; `city` telefona göre
 * ilçe ya da il olabilir. Mahalle yalnız ilçe de il de bilinmiyorsa yazılır.
 */
export function yerAdiYaz(a: Adres): string {
  const il = a.region || a.city || a.subregion || '';
  const ilce = [a.subregion, a.city].find((x) => x && x !== il) ?? '';
  return [ilce, il].filter(Boolean).join(', ') || a.district || a.name || '';
}

/** Koordinatın "İlçe, Şehir" adını bulur; bulunamazsa koordinatı yazar. */
export async function konumBilgisi(lat: number, lng: number): Promise<Konum> {
  let yer = '';
  let sehir: string | undefined;
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    sehir = a?.region ?? a?.city ?? a?.subregion ?? undefined;
    if (a) yer = yerAdiYaz(a);
  } catch {}
  return { lat, lng, yer: yer || `${lat.toFixed(3)}, ${lng.toFixed(3)}`, sehir };
}

/** Yalnız koordinat (adres aramadan, hızlı): harita "konumuma git" düğmesi için. İzin yoksa null. */
export async function anlikKoordinat(): Promise<{ lat: number; lng: number } | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return null;
  }
}

/** Konum izni ister, mevcut konumu ve "İlçe, Şehir" adını döner. İzin yoksa null. */
export async function mevcutKonum(): Promise<Konum | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude: lat, longitude: lng } = p.coords;
    return await konumBilgisi(lat, lng);
  } catch {
    return null;
  }
}

/** Yazılı yer adını koordinata çevirir (harita pini için). Bulunamazsa null. */
export async function yerAdindanKonum(yer: string): Promise<{ lat: number; lng: number; sehir?: string } | null> {
  try {
    const [s] = await Location.geocodeAsync(yer);
    if (!s) return null;
    let sehir: string | undefined;
    try {
      const [a] = await Location.reverseGeocodeAsync({ latitude: s.latitude, longitude: s.longitude });
      sehir = a?.region ?? a?.city ?? undefined;
    } catch {}
    return { lat: s.latitude, lng: s.longitude, sehir };
  } catch {
    return null;
  }
}

/** İki nokta arası km (haversine). */
export function mesafeKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
