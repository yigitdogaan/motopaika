import { mp4Temizle } from '../mp4';
import { kapakYolu, dosyaAdresi, sikistirmaOlcusu, videoDosyalari, videoluKategori } from '../video';

const kutu = (tur: string, ...ic: (number[] | string)[]): number[] => {
  const govde = ic.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : x));
  const boy = govde.length + 8;
  return [(boy >> 24) & 255, (boy >> 16) & 255, (boy >> 8) & 255, boy & 255, ...[...tur].map((c) => c.charCodeAt(0)), ...govde];
};
const iz = (kodek: string) => kutu('trak', kutu('udta', 'iz bilgisi'), kutu('mdia', kutu('minf', kutu('stbl', kutu('stsd', [0, 0, 0, 0, 0, 0, 0, 1], kutu(kodek, 'x'))))));
const mp4 = (...izler: number[][]) => new Uint8Array([...kutu('ftyp', 'isom'), ...kutu('mdat', 'udta goruntu verisi'), ...kutu('moov', ...izler, kutu('udta', kutu('loci', '+41.0082+028.9784')), kutu('meta', 'iPhone'))]);
const yazi = (b: Uint8Array) => String.fromCharCode(...b);

describe('mp4Temizle', () => {
  it('konumu ve cihaz bilgisini siler, dosyanın boyunu ve görüntüyü değiştirmez', () => {
    const b = mp4(iz('mp4a'), iz('avc1'));
    const boy = b.length;
    expect(mp4Temizle(b)).toBe('avc1');
    expect(b.length).toBe(boy);
    expect(yazi(b)).not.toMatch(/41\.0082|loci|iPhone|iz bilgisi/);
    expect(yazi(b)).toContain('udta goruntu verisi');
  });
  it('kodeği bulur; bozuk dosyada null döner', () => {
    expect(mp4Temizle(mp4(iz('mp4v')))).toBe('mp4v');
    expect(mp4Temizle(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(mp4Temizle(new Uint8Array(kutu('ftyp', 'isom')))).toBeNull();
  });
});

describe('video ölçüsü ve dosya adları', () => {
  it('kısa kenarı 540 yapar, küçük videoyu büyütmez, tek sayı vermez', () => {
    expect(sikistirmaOlcusu(1920, 1080)).toEqual({ height: 540 });
    expect(sikistirmaOlcusu(1080, 1920)).toEqual({ width: 540 });
    expect(sikistirmaOlcusu(720, 720)).toEqual({ width: 540 });
    expect(sikistirmaOlcusu(640, 361)).toEqual({ height: 360 });
    expect(sikistirmaOlcusu(0, 0)).toEqual({ width: 540 });
  });
  it('kapak ve denetim karelerinin adı videodan çıkar', () => {
    expect(kapakYolu('u/1-a.mp4')).toBe('u/1-a.jpg');
    expect(videoDosyalari('u/1-a.mp4')).toEqual(['u/1-a.mp4', 'u/1-a.jpg', 'u/1-a-k1.jpg', 'u/1-a-k2.jpg', 'u/1-a-k3.jpg']);
    expect([dosyaAdresi('/data/x.mp4'), dosyaAdresi('file:///x.mp4')]).toEqual(['file:///data/x.mp4', 'file:///x.mp4']);
  });
  it('yalnız Sohbet ve Teknik video alır', () => {
    expect(['geyik', 'teknik', 'uyari', 'surus', 'yolcu'].filter(videoluKategori)).toEqual(['geyik', 'teknik']);
  });
});
