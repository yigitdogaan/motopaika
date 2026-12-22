import { davetBaglantisi, davetKodu, referrerDegeri } from '../davet-baglanti';

describe('davetKodu', () => {
  it('küçük harf ve boşlukla yazılan kodu düzeltir', () => {
    expect(davetKodu(' abc234 ')).toBe('ABC234');
  });
  it('eksik, uzun ya da karışan harfli kodu reddeder', () => {
    expect(davetKodu('ABC23')).toBeNull();
    expect(davetKodu('ABC2345')).toBeNull();
    expect(davetKodu('ABCI23')).toBeNull();
    expect(davetKodu('ABC0O1')).toBeNull();
    expect(davetKodu(undefined)).toBeNull();
  });
  it('bağlantı biçimi', () => {
    expect(davetBaglantisi('ABC234')).toBe('https://roteri.app/d/ABC234');
  });
});

describe('referrerDegeri', () => {
  it('yükleme kaynağından değeri okur', () => {
    expect(referrerDegeri('davet=ABC234', 'davet')).toBe('ABC234');
    expect(referrerDegeri('utm_source=x&davet=ABC234', 'davet')).toBe('ABC234');
    expect(referrerDegeri('davet%3DABC234', 'davet')).toBe('ABC234');
  });
  it('başka kaynakta null döner', () => {
    expect(referrerDegeri('utm_source=google-play&utm_medium=organic', 'davet')).toBeNull();
    expect(referrerDegeri(null, 'davet')).toBeNull();
    expect(referrerDegeri('grup=SILE', 'davet')).toBeNull();
  });
});
