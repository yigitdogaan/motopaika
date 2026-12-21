import type { AkisGonderisi } from './akis';

/** Değişmemiş gönderi için eski nesneyi korumak amacıyla alan alan karşılaştırır (yorumlar hariç). */
export function ayniGonderi(a: AkisGonderisi, b: AkisGonderisi): boolean {
  const ka = Object.keys(a) as (keyof AkisGonderisi)[];
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    if (k === 'yorumlar') continue;
    const x = a[k];
    const y = b[k];
    if (x === y) continue;
    if (Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((v, i) => v === y[i])) continue;
    return false;
  }
  return true;
}

export function yeniyiBasa(a: AkisGonderisi, b: AkisGonderisi): number {
  return (b.olusturma ?? '').localeCompare(a.olusturma ?? '');
}

/** Değişmediyse eski nesne korunur (kartlar yeniden çizilmez); açık yorum listesi silinmez. */
export function tekBirlestir(eski: AkisGonderisi | undefined, g: AkisGonderisi): AkisGonderisi {
  if (!eski) return g;
  if (ayniGonderi(eski, g)) return eski;
  return eski.yorumlar.length ? { ...g, yorumlar: eski.yorumlar } : g;
}

/**
 * Sunucudan tek tek istenen gönderileri listeye işler: gelenler eklenir ya da güncellenir; istendiği hâlde
 * gelmeyenler (silinmiş, kaldırılmış, engellenmiş) listeden çıkar. Hiçbir şey değişmediyse aynı liste döner.
 */
export function gonderileriBirlestir(onceki: AkisGonderisi[], istenen: string[], gelen: AkisGonderisi[]): AkisGonderisi[] {
  const kume = new Set(istenen);
  const harita = new Map(gelen.map((g) => [g.id, g]));
  let degisti = false;
  const sonuc: AkisGonderisi[] = [];
  for (const eski of onceki) {
    if (!kume.has(eski.id)) {
      sonuc.push(eski);
      continue;
    }
    const g = harita.get(eski.id);
    harita.delete(eski.id);
    const yeni = g ? tekBirlestir(eski, g) : null;
    if (yeni !== eski) degisti = true;
    if (yeni) sonuc.push(yeni);
  }
  if (!degisti && !harita.size) return onceki;
  return harita.size ? [...sonuc, ...harita.values()].sort(yeniyiBasa) : sonuc;
}
