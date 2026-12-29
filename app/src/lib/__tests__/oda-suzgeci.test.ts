import { odaSuzgecleri } from '../oda-suzgeci';

const oda = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('odaSuzgecleri', () => {
  it('oda yoksa dinleme kurulmaz', () => expect(odaSuzgecleri([])).toEqual([]));
  it('sıra ve yineleme sonucu değiştirmez', () => expect(odaSuzgecleri([oda(2), oda(1), oda(2)])).toEqual(odaSuzgecleri([oda(1), oda(2)])));
  it('tek odada tek süzgeç', () => expect(odaSuzgecleri([oda(1)])).toEqual([`room_id=in.(${oda(1)})`]));
  it('50 odada bir, 51 odada iki süzgeç; en çok dört', () => {
    const n = (k: number) => odaSuzgecleri(Array.from({ length: k }, (_, i) => oda(i))).length;
    expect([n(50), n(51), n(500)]).toEqual([1, 2, 4]);
  });
});
