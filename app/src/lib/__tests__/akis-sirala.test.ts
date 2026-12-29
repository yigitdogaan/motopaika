import type { AkisGonderisi } from '../akis';
import { donukSirayiUygula, sanaOzelSirala, yaklasanlar } from '../akis-sirala';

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
  it('Roteri gönderisi ilk 24 saat en üstte kalır, sonra normal sıraya döner', () => {
    const l = (saat: number) => [g({ id: 'konusulan', selam: 30, yorumSayisi: 20 }), g({ id: 'roteri', yazarId: undefined, resmi: true, olusturma: once(saat) })];
    expect(idler(sanaOzelSirala(l(23), b))).toEqual(['roteri', 'konusulan']);
    expect(idler(sanaOzelSirala(l(25), b))).toEqual(['konusulan', 'roteri']);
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
