import { dalgaOzetle, duzey } from '../dalga';

describe('ses dalgası', () => {
  it('desibeli 0–100 arasına çevirir', () => {
    expect([duzey(-160), duzey(-50), duzey(-5), duzey(0), duzey(undefined)]).toEqual([0, 0, 100, 100, 0]);
  });
  it('her zaman istenen sayıda, sınır içinde çubuk üretir', () => {
    expect(dalgaOzetle([1, 9, 2, 8], 2)).toEqual([9, 8]);
    expect(dalgaOzetle([5], 3)).toEqual([5, 5, 5]);
    expect(dalgaOzetle(Array.from({ length: 1200 }, (_, i) => i % 100))).toHaveLength(36);
    expect(dalgaOzetle([])).toEqual([]);
  });
});
