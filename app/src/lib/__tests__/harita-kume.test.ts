import { kumele, pinBoyu } from '../harita-kume';

const EN = 390;
const BOY = 844;
const bolge = (d: number) => ({ latitude: 41, longitude: 29, latitudeDelta: d * 0.8, longitudeDelta: d });
const pin = (id: string, boylam: number, enlem = 41) => ({ id, enlem, boylam });
/** Verilen piksel kadar sağda bir boylam. */
const px = (n: number, d: number) => 29 + (n * d) / EN;

describe('kumele', () => {
  it('kısmen üst üste binen pinler ayrı kalır, neredeyse aynı noktadakiler birleşir', () => {
    expect(kumele([pin('a', 29), pin('b', px(20, 1))], bolge(1), EN, BOY, null)).toHaveLength(2);
    const k = kumele([pin('a', 29), pin('b', px(8, 1))], bolge(1), EN, BOY, null);
    expect(k).toHaveLength(1);
    expect(k[0].pinler).toHaveLength(2);
  });
  it('seçili pin uzaktan bakarken birleşmez', () => {
    expect(kumele([pin('a', 29), pin('b', 29)], bolge(1), EN, BOY, 'a')).toHaveLength(2);
    expect(kumele([pin('a', 29), pin('b', 29)], bolge(1), EN, BOY, 'b')).toHaveLength(2);
  });
  it('yakından aynı noktadakiler birbirine değmeden dizilir, hiçbiri kaybolmaz', () => {
    const d = 0.03;
    for (const n of [2, 3, 7]) {
      const s = kumele(Array.from({ length: n }, (_, i) => pin(String(i), 29)), bolge(d), EN, BOY, '1');
      expect(new Set(s.map((x) => x.id)).size).toBe(n);
      for (const a of s)
        for (const b of s)
          if (a !== b) expect(Math.hypot(((a.boylam - b.boylam) * EN) / d, ((a.enlem - b.enlem) * BOY) / (d * 0.8))).toBeGreaterThan(40);
    }
  });
  it('kalabalıkta hiçbir pin kaybolmaz, hiçbiri diğerinin tam altında kalmaz', () => {
    const l = Array.from({ length: 200 }, (_, i) => pin(String(i), 29 + ((i * 37) % 100) / 220, 41 + ((i * 61) % 97) / 260));
    for (const d of [8, 1, 0.3]) {
      const s = kumele(l, bolge(d), EN, BOY, null);
      expect(s.reduce((t, k) => t + k.pinler.length, 0)).toBe(200);
      for (const a of s)
        for (const b of s)
          if (a !== b) expect(Math.hypot(((a.boylam - b.boylam) * EN) / d, ((a.enlem - b.enlem) * BOY) / (d * 0.8))).toBeGreaterThanOrEqual(pinBoyu(d) * 0.45);
    }
  });
  it('uzaklaştıkça pin küçülür', () => {
    expect([pinBoyu(8), pinBoyu(1), pinBoyu(0.1)]).toEqual([28, 34, 44]);
  });
});
