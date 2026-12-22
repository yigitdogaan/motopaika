import { puanUygunMu, type PuanKaydi } from '../puan-kural';

const simdi = Date.parse('2026-12-23T12:00:00Z');
const gunOnce = (n: number) => simdi - n * 86_400_000;
const k = (ek: Partial<PuanKaydi>): PuanKaydi => ({ gun: 5, sonGun: '', sonBakis: '', sonIstek: null, sonSorun: null, ...ek });

describe('puanUygunMu', () => {
  it('sürüş tamamlayan ve 3 gün kullanan uygundur', () => {
    expect(puanUygunMu(k({ gun: 3 }), 1, simdi)).toBe(true);
    expect(puanUygunMu(k({ gun: 2 }), 5, simdi)).toBe(false);
    expect(puanUygunMu(k({ gun: 3 }), 0, simdi)).toBe(false);
  });
  it('sürüşü olmayan 10 günden sonra uygundur', () => {
    expect(puanUygunMu(k({ gun: 9 }), 0, simdi)).toBe(false);
    expect(puanUygunMu(k({ gun: 10 }), 0, simdi)).toBe(true);
  });
  it('120 gün içinde yeniden istenmez', () => {
    expect(puanUygunMu(k({ gun: 50, sonIstek: gunOnce(119) }), 9, simdi)).toBe(false);
    expect(puanUygunMu(k({ gun: 50, sonIstek: gunOnce(121) }), 9, simdi)).toBe(true);
  });
  it('sorun bildirenden 14 gün istenmez', () => {
    expect(puanUygunMu(k({ gun: 50, sonSorun: gunOnce(3) }), 9, simdi)).toBe(false);
    expect(puanUygunMu(k({ gun: 50, sonSorun: gunOnce(15) }), 9, simdi)).toBe(true);
  });
  it('sürüş sayısı bilinmiyorken yalnız olasılığa bakar', () => {
    expect(puanUygunMu(k({ gun: 3 }), null, simdi)).toBe(true);
    expect(puanUygunMu(k({ gun: 1 }), null, simdi)).toBe(false);
  });
});
