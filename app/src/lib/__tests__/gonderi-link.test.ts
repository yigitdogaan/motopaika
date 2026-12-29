import { linkEngeli, linkOku, siteAdi } from '../gonderi-link';

describe('linkOku', () => {
  it('şemasız ve şemalı adresleri tamamlar', () => {
    expect(linkOku(' roteri.app/etkinlik ')).toBe('https://roteri.app/etkinlik');
    expect(linkOku('HTTPS://Roteri.app')).toBe('https://Roteri.app');
    expect(linkOku('http://alt.site.com.tr:8080/a?b=1#c')).toBe('http://alt.site.com.tr:8080/a?b=1#c');
    expect(linkOku('motor.istanbul')).toBe('https://motor.istanbul');
  });
  it('geçersiz ve yanıltıcı adresleri reddeder', () => {
    for (const x of ['', 'merhaba', 'iki kelime.com', 'javascript:alert(1)', 'ftp://a.com', 'https://', 'https://a', 'https://instagram.com@kotu.com', 'https://rоteri.app', 'https://1.2.3.4', 'https://a.com\\@b.com', `https://a.com/${'x'.repeat(500)}`]) expect([x, linkOku(x)]).toEqual([x, null]);
  });
});
it('siteAdi gerçek alan adını gösterir', () => {
  expect(siteAdi('https://www.Roteri.app/d/1?x=instagram.com')).toBe('roteri.app');
  expect(siteAdi('https://instagram.com.kotu.net/giris')).toBe('instagram.com.kotu.net');
});
it('linkEngeli kurallara takılanı söyler', () => {
  expect(linkEngeli({ adres: 'https://roteri.app', ad: 'Etkinliğe katıl' })).toBeNull();
  expect(linkEngeli({ adres: 'https://bit.ly/abc', ad: 'Tıkla' })).toMatch(/Ödeme linki/);
  expect(linkEngeli({ adres: 'https://wa.me/905321234567', ad: 'Yaz' })).toMatch(/Telefon/);
  expect(linkEngeli({ adres: 'https://chat.whatsapp.com/AbC123', ad: 'Gruba katıl' })).toBeNull();
  expect(linkEngeli({ adres: 'https://site.com', ad: '0532 123 45 67' })).toMatch(/Telefon/);
  expect(linkEngeli({ adres: 'https://site.com', ad: 'casino' })).toMatch(/Bahis/);
});
