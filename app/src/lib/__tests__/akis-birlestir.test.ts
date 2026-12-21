import type { AkisGonderisi } from '../akis';
import { gonderileriBirlestir } from '../akis-birlestir';

const g = (id: string, saat: number, ek: Partial<AkisGonderisi> = {}) =>
  ({ id, kategori: 'geyik', metin: id, olusturma: `2026-12-23T${String(saat).padStart(2, '0')}:00:00Z`, selam: 0, yorumlar: [], ...ek }) as unknown as AkisGonderisi;

describe('gonderileriBirlestir', () => {
  const liste = [g('c', 12), g('b', 11), g('a', 10)];
  it('yeni gönderi zamanına göre yerine girer', () => {
    expect(gonderileriBirlestir(liste, ['d'], [g('d', 13)]).map((x) => x.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(gonderileriBirlestir(liste, ['e'], [{ ...g('e', 10), olusturma: '2026-12-23T10:30:00Z' }]).map((x) => x.id)).toEqual(['c', 'b', 'e', 'a']);
  });
  it('istendiği hâlde gelmeyen gönderi listeden çıkar', () => {
    expect(gonderileriBirlestir(liste, ['b'], []).map((x) => x.id)).toEqual(['c', 'a']);
  });
  it('değişmeyen gönderide aynı liste döner (yeniden çizim olmaz)', () => {
    expect(gonderileriBirlestir(liste, ['b'], [g('b', 11)]) === liste).toBe(true);
    expect(gonderileriBirlestir(liste, ['x'], []) === liste).toBe(true);
  });
  it('güncellenen gönderide açık yorumlar korunur', () => {
    const acik = [g('b', 11, { yorumlar: [{ yazar: 'Elif', metin: 'selam' }] })];
    const [y] = gonderileriBirlestir(acik, ['b'], [g('b', 11, { metin: 'yeni', selam: 3 })]);
    expect(y.metin).toBe('yeni');
    expect(y.yorumlar).toHaveLength(1);
  });
});
