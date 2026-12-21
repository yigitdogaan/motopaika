import { duzenlenebilir, DUZENLEME_SURESI_DK } from '../duzenleme';

describe('duzenlenebilir', () => {
  const simdi = Date.parse('2026-12-16T12:00:00Z');
  it('ilk 15 dakika içinde düzenlenebilir', () => {
    expect(duzenlenebilir('2026-12-16T11:46:00Z', simdi)).toBe(true);
  });
  it('15 dakika dolunca düzenlenemez', () => {
    expect(duzenlenebilir('2026-12-16T11:45:00Z', simdi)).toBe(false);
    expect(duzenlenebilir('2026-12-15T12:00:00Z', simdi)).toBe(false);
  });
  it('zamanı olmayan ya da bozuk değer düzenlenemez', () => {
    expect(duzenlenebilir(undefined, simdi)).toBe(false);
    expect(duzenlenebilir('dün', simdi)).toBe(false);
  });
  it('süre 15 dakika', () => {
    expect(DUZENLEME_SURESI_DK).toBe(15);
  });
});
