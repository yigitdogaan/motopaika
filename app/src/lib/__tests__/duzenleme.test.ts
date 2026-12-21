import { duzenlenebilir, DUZENLEME_SURESI_DK, gonderiDuzenlenebilir, planDuzenlenebilir } from '../duzenleme';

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

describe('gonderiDuzenlenebilir', () => {
  const simdi = Date.parse('2026-12-23T12:00:00Z');
  const g = { benim: true, kategori: 'geyik', olusturma: '2026-12-22T12:30:00Z' };
  it('kendi gönderim ilk 24 saat düzenlenebilir', () => {
    expect(gonderiDuzenlenebilir(g, simdi)).toBe(true);
    expect(gonderiDuzenlenebilir({ ...g, olusturma: '2026-12-22T12:00:00Z' }, simdi)).toBe(false);
  });
  it('başkasının gönderisi düzenlenemez', () => {
    expect(gonderiDuzenlenebilir({ ...g, benim: false }, simdi)).toBe(false);
    expect(planDuzenlenebilir({ benim: false, kategori: 'surus', surusTuru: 'planli', baslangic: '2026-12-24T09:00:00Z' }, simdi)).toBe(false);
  });
  it('başlamamış planlı buluşma 24 saatten sonra da düzenlenebilir', () => {
    const surus = { benim: true, kategori: 'surus', surusTuru: 'planli' as const, olusturma: '2026-12-20T09:00:00Z', baslangic: '2026-12-24T09:00:00Z' };
    expect(gonderiDuzenlenebilir(surus, simdi)).toBe(true);
    expect(planDuzenlenebilir(surus, simdi)).toBe(true);
    expect(gonderiDuzenlenebilir({ ...surus, baslangic: '2026-12-23T11:00:00Z' }, simdi)).toBe(false);
  });
  it('anlık sürüşün planı değişmez', () => {
    expect(planDuzenlenebilir({ benim: true, kategori: 'surus', surusTuru: 'anlik', baslangic: '2026-12-24T09:00:00Z' }, simdi)).toBe(false);
  });
});
