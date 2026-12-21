import { denetle } from '../moderasyon';

describe('kişisel bilgi maskesi ve linkler', () => {
  it('linkteki numarayı bozmaz', () => {
    const m = 'https://www.sahibinden.com/ilan/vasita-motosiklet-5321234567/detay fiyat iyi';
    expect(denetle(m, 'forum')).toEqual({ karar: 'SERBEST', metin: m });
  });
  it('düz yazıdaki telefonu ve WhatsApp linkindeki numarayı gizler', () => {
    expect(denetle('Ara 0532 123 45 67', 'sohbet').metin).toBe('Ara ***');
    expect(denetle('https://wa.me/905321234567 yaz', 'sohbet').metin).toBe('https://wa.me/*** yaz');
    expect(denetle('ali@veli.com', 'sohbet').metin).toBe('***');
  });
  it('anonim gönderide etiket yazdırmaz', () => {
    expect(denetle('@elif dikkat', 'notDuvari').karar).toBe('ENGELLE');
  });
});
