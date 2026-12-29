import { yerAdiYaz } from '../konum';

jest.mock('expo-location', () => ({}));

describe('yerAdiYaz', () => {
  it('mahalle yerine ilçe yazar (iPhone: city ilçe olabilir)', () => {
    expect(yerAdiYaz({ district: 'Caferağa', subregion: 'Kadıköy', city: 'Kadıköy', region: 'İstanbul' })).toBe('Kadıköy, İstanbul');
  });
  it('Android: city il ya da boş gelebilir', () => {
    expect(yerAdiYaz({ district: 'Alsancak', subregion: 'Konak', city: 'İzmir', region: 'İzmir' })).toBe('Konak, İzmir');
    expect(yerAdiYaz({ district: 'Caferağa', subregion: 'Kadıköy', city: null, region: 'İstanbul' })).toBe('Kadıköy, İstanbul');
  });
  it('ilçe bilinmiyorsa yalnız il; hiçbiri yoksa mahalle', () => {
    expect(yerAdiYaz({ district: 'Pirimehmet', subregion: 'Isparta', city: 'Isparta', region: 'Isparta' })).toBe('Isparta');
    expect(yerAdiYaz({ subregion: null, city: 'Şile', region: 'İstanbul' })).toBe('Şile, İstanbul');
    expect(yerAdiYaz({ district: 'Caferağa' })).toBe('Caferağa');
    expect(yerAdiYaz({})).toBe('');
  });
});
