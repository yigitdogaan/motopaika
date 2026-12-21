import { gonderiKimligi, gonderiPaylasimMetni } from '../gonderi-baglanti';

const ID = '0a1b2c3d-1111-4222-8333-abcdefabcdef';

describe('gönderi bağlantısı', () => {
  it('yalnız geçerli kimliği kabul eder', () => {
    expect(gonderiKimligi(ID.toUpperCase())).toBe(ID);
    expect(gonderiKimligi('abc')).toBeNull();
    expect(gonderiKimligi(`${ID}/..`)).toBeNull();
  });
  it('anonim gönderide adı yazmaz, uzun metni kısaltır, linki sona koyar', () => {
    const m = gonderiPaylasimMetni({ id: ID, metin: 'a'.repeat(300), yazar: 'Elif', anonim: true });
    expect(m.includes('Elif')).toBe(false);
    expect(m.endsWith(`https://roteri.app/p/${ID}`)).toBe(true);
    expect(m.length < 250).toBe(true);
  });
});
