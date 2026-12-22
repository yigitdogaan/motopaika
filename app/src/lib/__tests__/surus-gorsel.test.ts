import { gorselYazilari, yerAdi } from '../surus-gorsel';

const yerel = (g: number, s: number, d = 0) => new Date(2026, 11, g, s, d);

describe('gorselYazilari', () => {
  const g = { surusTuru: 'planli' as const, baslangic: yerel(27, 9, 30).toISOString(), konum: 'Şile, İstanbul' };
  it('başlamadan önce saat ve davet yazar', () => {
    const y = gorselYazilari(g, yerel(26, 12).getTime());
    expect(y.bitti).toBe(false);
    expect(y.buyuk).toBe('09:30');
    expect(y.tarih).toBe('27 Aralık Pazar');
  });
  it('başladıktan sonra anı olur ve yeri yazar', () => {
    const y = gorselYazilari(g, yerel(27, 15).getTime());
    expect(y.bitti).toBe(true);
    expect(y.buyuk).toBe('Şile');
  });
  it('anlık sürüş 3 saat boyunca sürüyor sayılır', () => {
    const a = { surusTuru: 'anlik' as const, baslangic: yerel(27, 9).toISOString(), konum: 'Kadıköy, İstanbul' };
    expect(gorselYazilari(a, yerel(27, 11).getTime()).bitti).toBe(false);
    expect(gorselYazilari(a, yerel(27, 13).getTime()).bitti).toBe(true);
  });
});

describe('yerAdi', () => {
  it('ilçeyi yazar, koordinatı ve boş yeri yazmaz', () => {
    expect(yerAdi('Şile, İstanbul')).toBe('Şile');
    expect(yerAdi('41.013, 28.950')).toBe('');
    expect(yerAdi('Konum belirtilmedi')).toBe('');
    expect(yerAdi(undefined)).toBe('');
  });
});
