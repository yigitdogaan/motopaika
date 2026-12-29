import { denetle } from '../moderasyon';

describe('kişisel bilgi maskesi ve linkler', () => {
  it('linkteki numarayı bozmaz', () => {
    const m = 'https://www.sahibinden.com/ilan/vasita-motosiklet-5321234567/detay fiyat iyi';
    expect(denetle(m, 'forum')).toEqual({ karar: 'SERBEST', metin: m });
  });
  it('gönderi ve yorumda telefonu ve WhatsApp linkindeki numarayı gizler', () => {
    expect(denetle('Ara 0532 123 45 67', 'forum').metin).toBe('Ara ***');
    expect(denetle('https://wa.me/905321234567 yaz', 'forum').metin).toBe('https://wa.me/*** yaz');
  });
  it('mesajlaşmada telefon paylaşılabilir; IBAN yine gizlenir', () => {
    for (const m of ['Ara 0532 123 45 67', '+90 532 123 45 67', '05321234567', 'https://wa.me/905321234567 yaz']) expect(denetle(m, 'sohbet').metin).toBe(m);
    expect(denetle('TR12 3456 7890 1234 5678 9012 34', 'sohbet').metin).toBe('***');
  });
  it('plaka her yerde paylaşılabilir', () => {
    for (const b of ['forum', 'sohbet', 'notDuvari', 'ilan'] as const) expect(denetle('Plakam 34 ABC 123', b)).toMatchObject({ karar: 'SERBEST', metin: 'Plakam 34 ABC 123' });
    expect(denetle('ali@veli.com', 'sohbet').metin).toBe('***');
  });
  it('anonim gönderide etiket yazdırmaz', () => {
    expect(denetle('@elif dikkat', 'notDuvari').karar).toBe('ENGELLE');
  });
});
