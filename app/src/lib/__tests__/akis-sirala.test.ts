import type { AkisGonderisi } from '../akis';
import { cekilisGonderisiMi, donukSirayiUygula, sanaOzelSirala, sonResmiyiBasa, yaklasanlar } from '../akis-sirala';

jest.mock('../supabase', () => ({ supabase: null }));

const SIMDI = new Date(2026, 11, 29, 18, 40).getTime();
const once = (saat: number) => new Date(SIMDI - saat * 3600_000).toISOString();
const sonra = (saat: number) => once(-saat);
const g = (o: Partial<AkisGonderisi>): AkisGonderisi =>
  ({ id: 'x', anonim: false, yazar: '', yazarId: o.id, motor: '', konum: '', zaman: '', kategori: 'geyik', metin: '', mesafeKm: 9999, selam: 0, yorumSayisi: 0, yorumlar: [], selamVerdi: false, geliyorumDedi: false, olusturma: once(1), ...o }) as AkisGonderisi;
const b = { simdi: SIMDI, takipler: new Set<string>(), sehir: 'İstanbul' };
const idler = (l: AkisGonderisi[]) => l.map((x) => x.id);

describe('sanaOzelSirala', () => {
  it('hiçbir gönderi kaybolmaz ya da çoğalmaz', () => {
    const l = Array.from({ length: 240 }, (_, i) => g({ id: String(i), selam: i % 7, yazarId: String(i % 9), olusturma: once(i / 4) }));
    const s = idler(sanaOzelSirala(l, b));
    expect(s).toHaveLength(240);
    expect(new Set(s).size).toBe(240);
  });
  it('konuşulan gönderi birkaç dakikalık ilgisiz gönderinin önüne geçer', () => {
    expect(idler(sanaOzelSirala([g({ id: 'yeni', selam: 1, olusturma: once(0.1) }), g({ id: 'konusulan', selam: 14, yorumSayisi: 23 })], b))).toEqual(['konusulan', 'yeni']);
  });
  it('çok beğenilmiş ama günler öncesinden kalan gönderi taze olanın önüne geçmez', () => {
    expect(idler(sanaOzelSirala([g({ id: 'eski', selam: 40, yorumSayisi: 20, olusturma: once(72) }), g({ id: 'taze' })], b))).toEqual(['taze', 'eski']);
  });
  it('yakındaki sürüş uzaktakinin, takip edilen edilmeyenin önünde', () => {
    const s = { kategori: 'surus' as const, baslangic: sonra(5) };
    expect(idler(sanaOzelSirala([g({ id: 'uzak', mesafeKm: 450, ...s }), g({ id: 'yakin', mesafeKm: 8, ...s })], b))).toEqual(['yakin', 'uzak']);
    expect(idler(sanaOzelSirala([g({ id: 'a' }), g({ id: 'b' })], { ...b, takipler: new Set(['b']) }))).toEqual(['b', 'a']);
  });
  it('aynı kişinin gönderileri art arda gelmez', () => {
    const l = [g({ id: 'a1', yazarId: 'a', selam: 5 }), g({ id: 'a2', yazarId: 'a', selam: 5 }), g({ id: 'b1', yazarId: 'b', selam: 3 })];
    expect(idler(sanaOzelSirala(l, b))).toEqual(['a1', 'b1', 'a2']);
  });
});

describe('cekilisGonderisiMi', () => {
  it('ilgi görmemiş çekiliş gönderisi alta iner; ilgi gören, kendi gönderim ve ötekiler inmez', () => {
    expect(cekilisGonderisiMi(g({ cekilis: true, selam: 2 }))).toBe(true);
    expect(cekilisGonderisiMi(g({ cekilis: true, selam: 3, yorumSayisi: 2 }))).toBe(false);
    expect(cekilisGonderisiMi(g({ cekilis: true, benim: true }))).toBe(false);
    expect(cekilisGonderisiMi(g({}))).toBe(false);
  });
});

describe('sonResmiyiBasa', () => {
  const eski = g({ id: 'r1', resmi: true, olusturma: once(20) });
  const yeni = g({ id: 'r2', resmi: true, olusturma: once(5) });
  it('yalnız son resmî gönderi en üste gelir, öbürü yerinde kalır', () => {
    const l = [g({ id: 'a' }), eski, g({ id: 'b' }), yeni];
    expect(idler(sonResmiyiBasa(l, l))).toEqual(['r2', 'a', 'r1', 'b']);
  });
  it('süzgecin dışında kalacak kadar eski olsa da en üstte durur', () => {
    const cokEski = g({ id: 'r0', resmi: true, olusturma: once(24 * 30) });
    expect(idler(sonResmiyiBasa([g({ id: 'a' })], [g({ id: 'a' }), cokEski]))).toEqual(['r0', 'a']);
  });
  it('resmî gönderi yoksa ya da zaten baştaysa liste aynı kalır', () => {
    const l = [g({ id: 'a' })];
    expect(sonResmiyiBasa(l, l)).toBe(l);
    const m = [yeni, g({ id: 'a' })];
    expect(sonResmiyiBasa(m, m)).toBe(m);
  });
});

describe('donukSirayiUygula', () => {
  it('sıra korunur; yeni düşen üste, sonradan yüklenen eski alta', () => {
    const l = [g({ id: 'a' }), g({ id: 'b' }), g({ id: 'taze', olusturma: sonra(0.1) }), g({ id: 'eski', olusturma: once(50) })];
    expect(idler(donukSirayiUygula(l, { idler: ['b', 'silinen', 'a'], an: SIMDI }))).toEqual(['taze', 'b', 'a', 'eski']);
  });
});

describe('yaklasanlar', () => {
  const s = (o: Partial<AkisGonderisi>) => g({ kategori: 'surus', surusTuru: 'planli', mesafeKm: 5, ...o });
  it('bugün ve yarının yakındaki buluşmaları, saatine göre', () => {
    const l = [
      s({ id: 'yarin', baslangic: sonra(15) }),
      s({ id: 'aksam', baslangic: sonra(2) }),
      s({ id: 'gecti', baslangic: once(1) }),
      s({ id: 'persembe', baslangic: sonra(39) }),
      s({ id: 'uzak', baslangic: sonra(2), mesafeKm: 300 }),
      s({ id: 'eslesti', kategori: 'yolcu', yolcuEslesti: true, baslangic: sonra(2) }),
      s({ id: 'anlik', surusTuru: 'anlik', baslangic: once(1) }),
      s({ id: 'anlikEski', surusTuru: 'anlik', baslangic: once(3) }),
      g({ id: 'sohbet' }),
    ];
    expect(idler(yaklasanlar(l, b))).toEqual(['anlik', 'aksam', 'yarin']);
  });
  it('mesafe bilinmiyorsa şehre bakar; en çok beş', () => {
    const l = [s({ id: 'ank', mesafeKm: 9999, sehir: 'Ankara', baslangic: sonra(2) }), s({ id: 'ist', mesafeKm: 9999, sehir: 'İstanbul', baslangic: sonra(2) })];
    expect(idler(yaklasanlar(l, b))).toEqual(['ist']);
    expect(yaklasanlar(Array.from({ length: 9 }, (_, i) => s({ id: String(i), baslangic: sonra(i + 1) })), b)).toHaveLength(5);
  });
});
