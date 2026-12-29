import { cekilisHatasi, gunYazi, instagramAdi, sonKatilimYazi } from '../cekilis';

jest.mock('../supabase', () => ({ supabase: null }));
jest.mock('../oturum', () => ({ useOturum: () => ({ kullanici: null }) }));

describe('çekiliş', () => {
  it('Instagram adını @, link ve büyük harften arındırır', () => {
    expect(instagramAdi(' @Kaan.Rides ')).toBe('kaan.rides');
    expect(instagramAdi('https://www.instagram.com/kaan_r/?hl=tr')).toBe('kaan_r');
    expect(instagramAdi('a')).toBe('a');
  });
  it('geçersiz adı reddeder', () => {
    for (const k of ['', '@', 'kaan er', 'çağrı', '.kaan', 'kaan.', 'ka..an', 'a'.repeat(31)]) expect(instagramAdi(k)).toBeNull();
  });
  it('tarihi Türkiye saatiyle yazar', () => {
    expect(sonKatilimYazi('2027-01-09T20:59:59+00:00')).toBe('9 Ocak 23.59');
    expect(sonKatilimYazi('2026-12-31T21:30:00Z')).toBe('1 Ocak 00.30');
    expect(gunYazi('2027-01-10')).toBe('10 Ocak');
  });
  it('sunucu hatasını doğru metne çevirir', () => {
    expect(cekilisHatasi('CEKILIS_INSTAGRAM_ALINMIS')).toMatch(/başka biri/);
    expect(cekilisHatasi('CEKILIS_INSTAGRAM')).toMatch(/kontrol et/);
    expect(cekilisHatasi('fetch failed')).toMatch(/Bağlantı/);
  });
});
