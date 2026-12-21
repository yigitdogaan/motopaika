import { disUygulamaMi, etiketiTamamla, imlecBul, metniParcala, uygulamaIciYol, yazilanEtiket } from '../metin';

const linkler = (m: string) => metniParcala(m).flatMap((p) => (p.tur === 'link' ? [p.adres] : []));
const etiketler = (m: string) => metniParcala(m).flatMap((p) => (p.tur === 'etiket' ? [p.kullanici] : []));

describe('metniParcala', () => {
  it('linkleri bulur, sondaki noktalamayı dışarıda bırakır', () => {
    expect(linkler('Bak: https://roteri.app/g/SILE.')).toEqual(['https://roteri.app/g/SILE']);
    expect(linkler('(www.sahibinden.com/ilan/123)')).toEqual(['https://www.sahibinden.com/ilan/123']);
    expect(linkler('roteri.app ve youtu.be/abc123, tamam')).toEqual(['https://roteri.app', 'https://youtu.be/abc123']);
    expect(linkler('https://tr.wikipedia.org/wiki/Şile_(ilçe)')).toEqual(['https://tr.wikipedia.org/wiki/Şile_(ilçe)']);
    expect(linkler('ibb.gov.tr/duyuru')).toEqual(['https://ibb.gov.tr/duyuru']);
  });
  it('link olmayanı link yapmaz', () => {
    expect(linkler('Saat 9.30 gibi, Şile.Ağva yolu. Geldim.Hadi beni.me ali@veli.com https://')).toEqual([]);
  });
  it('etiketleri bulur; e-posta ve link içindekini saymaz', () => {
    expect(etiketler('@Çağrı_34 ve (@elif), a@deniz.com https://instagram.com/@mert')).toEqual(['Çağrı_34', 'elif']);
    expect(etiketler('@ab kısa')).toEqual([]);
  });
  it('parçalar birleşince özgün metin çıkar', () => {
    const m = 'Selam @mert! roteri.app, (https://a.com/x) son.\nYeni satır @elif';
    expect(metniParcala(m).map((p) => p.metin).join('')).toBe(m);
  });
});

describe('etiket yazma', () => {
  it('yazılan etiketi bulur ve tamamlar', () => {
    expect(yazilanEtiket('Selam @el', 9)).toEqual({ bas: 6, sorgu: 'el' });
    expect(yazilanEtiket('Selam @', 7)).toEqual({ bas: 6, sorgu: '' });
    expect(imlecBul('Selam ', 'Selam @')).toBe(7);
    expect(imlecBul('Selam nasılsın', 'Selam @nasılsın')).toBe(7);
    expect(imlecBul('Selam @el', 'Selam @e')).toBe(8);
    expect(yazilanEtiket('a@el', 4)).toBeNull();
    expect(yazilanEtiket('@elif geldi', 11)).toBeNull();
    expect(etiketiTamamla('Selam @el nasılsın', 9, 'elif')).toEqual({ metin: 'Selam @elif nasılsın', imlec: 12 });
  });
});

it('adres hedefleri', () => {
  expect(uygulamaIciYol('https://roteri.app/g/SILE')).toBe('/g/SILE');
  expect(uygulamaIciYol('https://www.roteri.app/p/abc?x=1')).toBe('/p/abc');
  expect(uygulamaIciYol('https://roteri.app/indir')).toBeNull();
  expect(uygulamaIciYol('https://kotu-roteri.app/g/X')).toBeNull();
  expect(disUygulamaMi('https://www.instagram.com/roteri')).toBe(true);
  expect(disUygulamaMi('https://sahte-instagram.com.tr/x')).toBe(false);
  expect(disUygulamaMi('https://www.google.com/maps/search/?q=1')).toBe(true);
});
