/** Haritada pinlerin boyutu ve birleştirilmesi. Pinler kısmen üst üste binebilir; yalnız neredeyse aynı noktadakiler birleşir. */
export type Bolge = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
export type Kume<P> = { id: string; enlem: number; boylam: number; pinler: P[]; /** Halkanın solunda kalan pin: saat etiketi yanındaki pinin altında kalacağı için çizilmez. */ etiketsiz?: boolean };

/** Bu kadar yakınlaşınca birleştirme biter; aynı yerdekiler yan yana dizilir. */
const YAKIN_DELTA = 0.05;
/** Saat etiketleri yalnız bu yakınlıkta görünür (uzaktan kalabalığı karıştırır). */
export const ETIKET_DELTA = 0.4;

/** Pin çapı (px): uzaktan küçük, yakından büyük. */
export function pinBoyu(longitudeDelta: number): number {
  if (longitudeDelta > 3) return 28;
  if (longitudeDelta > ETIKET_DELTA) return 34;
  return 44;
}

export function kumele<P extends { id: string; enlem: number; boylam: number }>(pinler: P[], bolge: Bolge, en: number, boy: number, seciliId: string | null): Kume<P>[] {
  const pxLng = en / bolge.longitudeDelta;
  const pxLat = boy / bolge.latitudeDelta;
  const yakin = bolge.longitudeDelta < YAKIN_DELTA;
  // Pinin yarısından azı kadar aralık kaldıysa alttaki seçilemez: birleşir.
  const esik = yakin ? 16 : pinBoyu(bolge.longitudeDelta) * 0.45;
  type Nokta = { enlem: number; boylam: number };
  const uzaklik = (a: Nokta, b: Nokta) => Math.hypot((a.boylam - b.boylam) * pxLng, (a.enlem - b.enlem) * pxLat);
  const kat = (k: Kume<P>, yeni: P[]) => {
    k.pinler.push(...yeni);
    k.enlem = k.pinler.reduce((t, x) => t + x.enlem, 0) / k.pinler.length;
    k.boylam = k.pinler.reduce((t, x) => t + x.boylam, 0) / k.pinler.length;
    k.id = `k:${k.pinler.map((x) => x.id).join(',')}`;
  };
  const kumeler: Kume<P>[] = [];
  for (const p of pinler) {
    // Seçili pin uzaktan bakarken hep tek kalır; yakındayken aynı yerdekilerle birlikte dizilir.
    const tek = !yakin && p.id === seciliId;
    const k = tek
      ? undefined
      : kumeler.find((x) => (yakin || x.pinler[0].id !== seciliId) && uzaklik(x, p) < esik);
    if (k) kat(k, [p]);
    else kumeler.push({ id: p.id, enlem: p.enlem, boylam: p.boylam, pinler: [p] });
  }
  // Birleşen grubun ortası kayınca başka bir pinin üstüne gelebilir: çakışma kalmayana kadar birleştirilir.
  for (let i = 0; i < kumeler.length; i++) {
    const a = kumeler[i];
    if (!yakin && a.pinler[0].id === seciliId) continue;
    const j = kumeler.findIndex((x, n) => n > i && (yakin || x.pinler[0].id !== seciliId) && uzaklik(a, x) < esik);
    if (j < 0) continue;
    kat(a, kumeler.splice(j, 1)[0].pinler);
    i = -1;
  }
  if (!yakin) return kumeler;
  // Yakından bakınca aynı yerdeki pinler, hepsine dokunulabilsin diye küçük bir halkaya dizilir (gerçek konumları değişmez).
  return kumeler.flatMap((k) => {
    const n = k.pinler.length;
    if (n === 1) return [k];
    const yaricap = Math.max(26, (n * 48) / (2 * Math.PI));
    return k.pinler.map((p, i) => {
      const a = (2 * Math.PI * i) / n + Math.PI;
      return { id: p.id, enlem: k.enlem + (Math.sin(a) * yaricap) / pxLat, boylam: k.boylam + (Math.cos(a) * yaricap) / pxLng, pinler: [p], etiketsiz: Math.cos(a) < -0.1 };
    });
  });
}
