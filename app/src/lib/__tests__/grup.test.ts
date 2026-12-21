jest.mock('@/lib/supabase', () => ({ supabase: null }));

import { ETIKET_DESENI, etiketDuzelt } from '../grup';

describe('etiketDuzelt', () => {
  it('Türkçe harfleri koruyarak büyük harfe çevirir ve # işaretini atar', () => {
    expect(etiketDuzelt('#şile')).toBe('ŞİLE');
    expect(etiketDuzelt('  ızmır ')).toBe('IZMIR');
    expect(etiketDuzelt('mtk 34')).toBe('MTK34');
    expect(etiketDuzelt('ğüç')).toBe('ĞÜÇ');
  });
});

describe('ETIKET_DESENI', () => {
  it('2 ile 5 karakter arası harf ve rakam kabul eder', () => {
    expect(ETIKET_DESENI.test('ŞİLE')).toBe(true);
    expect(ETIKET_DESENI.test('MT07')).toBe(true);
    expect(ETIKET_DESENI.test('A')).toBe(false);
    expect(ETIKET_DESENI.test('ROTERI')).toBe(false);
    expect(ETIKET_DESENI.test('AB-C')).toBe(false);
  });
});
