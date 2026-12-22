/**
 * MP4 dosyasını yüklemeden önce yerinde düzeltir: telefonun videoya yazdığı çekim konumu (GPS) ve cihaz bilgileri silinir.
 * Bilgi kutuları (udta, meta, uuid) aynı boyda "free" (boş) kutuya çevrildiği için dosyanın geri kalanı kaymaz.
 */
type Kutu = { tur: string; /** Kutunun başladığı yer. */ bas: number; /** İçeriğin başladığı yer. */ ic: number; son: number };

const BILGI = new Set(['udta', 'meta', 'uuid']);
const VIDEO_KODEKLERI = new Set(['avc1', 'avc3', 'hvc1', 'hev1', 'mp4v', 'vp09', 'av01']);

const sayi = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const tur = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

function kutular(b: Uint8Array, bas: number, son: number): Kutu[] {
  const liste: Kutu[] = [];
  let i = bas;
  while (i + 8 <= son) {
    let boy = sayi(b, i);
    let baslik = 8;
    if (boy === 1 && i + 16 <= son) {
      boy = sayi(b, i + 8) * 4294967296 + sayi(b, i + 12);
      baslik = 16;
    } else if (boy === 0) boy = son - i;
    if (boy < baslik || i + boy > son) break;
    liste.push({ tur: tur(b, i + 4), bas: i, ic: i + baslik, son: i + boy });
    i += boy;
  }
  return liste;
}

function bilgiSil(b: Uint8Array, liste: Kutu[]): void {
  for (const k of liste) {
    if (!BILGI.has(k.tur)) continue;
    b.fill(0, k.ic, k.son);
    for (let i = 0; i < 4; i++) b[k.bas + 4 + i] = 'free'.charCodeAt(i);
  }
}

/** Bilgileri siler, görüntü kodeğini döner ("avc1" = H.264). Geçerli bir MP4 değilse null. */
export function mp4Temizle(b: Uint8Array): string | null {
  const ust = kutular(b, 0, b.length);
  const moov = ust.find((k) => k.tur === 'moov');
  if (!moov) return null;
  bilgiSil(b, ust);
  const ic = kutular(b, moov.ic, moov.son);
  bilgiSil(b, ic);
  let kodek: string | null = null;
  for (const iz of ic.filter((k) => k.tur === 'trak')) {
    let k: Kutu | undefined = iz;
    bilgiSil(b, kutular(b, iz.ic, iz.son));
    for (const ad of ['mdia', 'minf', 'stbl', 'stsd']) {
      const ust_: Kutu | undefined = k;
      k = ust_ && kutular(b, ust_.ic, ust_.son).find((x) => x.tur === ad);
    }
    // stsd: 4 bayt sürüm, 4 bayt adet, sonra ilk kaydın boyu ve türü.
    if (k && k.ic + 16 <= k.son) {
      const t = tur(b, k.ic + 12);
      if (VIDEO_KODEKLERI.has(t)) kodek = t;
    }
  }
  return kodek;
}
