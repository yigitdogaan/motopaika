jest.mock('expo-application', () => ({ getInstallReferrerAsync: jest.fn() }));

import { baglantiEtiketi, etiketSade, grupBaglantisi, grupPaylasimMetni, referrerEtiketi } from '../grup-baglanti';
import { qrMatris } from '../qr';

describe('grup bağlantısı', () => {
  it('etiketi bağlantı biçimine getirir', () => {
    expect(etiketSade('#şile')).toBe('SILE');
    expect(etiketSade('ÇĞÖÜ')).toBe('CGOU');
    expect(grupBaglantisi('ŞİLE')).toBe('https://roteri.app/g/SILE');
    expect(grupPaylasimMetni('Şile Riders', 'ŞİLE')).toBe('Roteri’de Şile Riders (#ŞİLE) grubuna katıl: https://roteri.app/g/SILE');
  });

  it('bağlantıdaki etiketi doğrular', () => {
    expect(baglantiEtiketi('SILE')).toBe('SILE');
    expect(baglantiEtiketi('sile')).toBe('SILE');
    expect(baglantiEtiketi('%C5%9E%C4%B0LE')).toBe('SILE');
    expect(baglantiEtiketi('A')).toBeNull();
    expect(baglantiEtiketi('ABCDEF')).toBeNull();
    expect(baglantiEtiketi('S-LE')).toBeNull();
    expect(baglantiEtiketi('%E0%A4%A')).toBeNull();
    expect(baglantiEtiketi(undefined)).toBeNull();
  });

  it('Play yükleme kaynağından etiketi okur', () => {
    expect(referrerEtiketi('grup=SILE')).toBe('SILE');
    expect(referrerEtiketi('grup%3DSILE')).toBe('SILE');
    expect(referrerEtiketi('utm_source=google-play&grup=krt')).toBe('KRT');
    expect(referrerEtiketi('utm_source=google-play&utm_medium=organic')).toBeNull();
    expect(referrerEtiketi('')).toBeNull();
  });

  it('QR matrisi üretir', () => {
    const m = qrMatris(grupBaglantisi('SILE'));
    expect(m).not.toBeNull();
    expect(m!.length).toBe(25);
    expect(qrMatris('x'.repeat(300))).toBeNull();
  });
});
