/**
 * Bağımlılıksız QR kod üretici (bayt kipi, M hata düzeltme, sürüm 1–10: en çok 211 bayt).
 * Uygulamadaki paylaşım QR'ı ve roteri.app/g sayfası aynı kodu kullanır.
 * Algoritma ISO/IEC 18004'ü izler (Nayuki'nin açık kaynak QR üreticisinin sadeleştirilmiş hâli).
 */

// Sürüm 1–10, M seviyesi: blok başına hata düzeltme kod sözcüğü ve blok sayısı.
const ECC_BLOK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOK_SAYISI = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const M_BICIM = 0; // biçim bitlerinde M seviyesi

const hamModul = (s: number) => {
  let r = (16 * s + 128) * s + 64;
  if (s >= 2) {
    const n = Math.floor(s / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (s >= 7) r -= 36;
  }
  return r;
};
const veriKodSozcugu = (s: number) => Math.floor(hamModul(s) / 8) - ECC_BLOK[s] * BLOK_SAYISI[s];

function gfCarp(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsBolen(derece: number): number[] {
  const r = new Array<number>(derece).fill(0);
  r[derece - 1] = 1;
  let kok = 1;
  for (let i = 0; i < derece; i++) {
    for (let j = 0; j < derece; j++) {
      r[j] = gfCarp(r[j], kok);
      if (j + 1 < derece) r[j] ^= r[j + 1];
    }
    kok = gfCarp(kok, 0x02);
  }
  return r;
}

function rsKalan(veri: number[], bolen: number[]): number[] {
  const r = new Array<number>(bolen.length).fill(0);
  for (const b of veri) {
    const carpan = b ^ (r.shift() as number);
    r.push(0);
    bolen.forEach((d, i) => (r[i] ^= gfCarp(d, carpan)));
  }
  return r;
}

function utf8(metin: string): number[] {
  const r: number[] = [];
  for (const h of metin) {
    const c = h.codePointAt(0) as number;
    if (c < 0x80) r.push(c);
    else if (c < 0x800) r.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) r.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else r.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return r;
}

/** Metni QR matrisine çevirir (true: koyu). Sığmazsa null. */
export function qrMatris(metin: string): boolean[][] | null {
  const baytlar = utf8(metin);
  let surum = 0;
  for (let s = 1; s <= 10; s++) {
    if (4 + (s < 10 ? 8 : 16) + baytlar.length * 8 <= veriKodSozcugu(s) * 8) {
      surum = s;
      break;
    }
  }
  if (!surum) return null;

  // Veri bitleri: kip (bayt), uzunluk, içerik, sonlandırıcı, dolgu.
  const bitler: number[] = [];
  const ekle = (deger: number, uzunluk: number) => {
    for (let i = uzunluk - 1; i >= 0; i--) bitler.push((deger >>> i) & 1);
  };
  ekle(4, 4);
  ekle(baytlar.length, surum < 10 ? 8 : 16);
  baytlar.forEach((b) => ekle(b, 8));
  const kapasite = veriKodSozcugu(surum) * 8;
  ekle(0, Math.min(4, kapasite - bitler.length));
  ekle(0, (8 - (bitler.length % 8)) % 8);
  for (let dolgu = 0xec; bitler.length < kapasite; dolgu ^= 0xec ^ 0x11) ekle(dolgu, 8);
  const veri: number[] = [];
  for (let i = 0; i < bitler.length; i += 8) veri.push(parseInt(bitler.slice(i, i + 8).join(''), 2));

  // Bloklara böl, hata düzeltme ekle, iç içe diz.
  const blokSayisi = BLOK_SAYISI[surum];
  const eccUzunluk = ECC_BLOK[surum];
  const ham = Math.floor(hamModul(surum) / 8);
  const kisaBlok = blokSayisi - (ham % blokSayisi);
  const kisaUzunluk = Math.floor(ham / blokSayisi);
  const bolen = rsBolen(eccUzunluk);
  const bloklar: number[][] = [];
  for (let i = 0, k = 0; i < blokSayisi; i++) {
    const d = veri.slice(k, k + kisaUzunluk - eccUzunluk + (i < kisaBlok ? 0 : 1));
    k += d.length;
    const ecc = rsKalan(d, bolen);
    if (i < kisaBlok) d.push(0);
    bloklar.push(d.concat(ecc));
  }
  const sozcukler: number[] = [];
  for (let i = 0; i < bloklar[0].length; i++) {
    bloklar.forEach((b, j) => {
      if (i !== kisaUzunluk - eccUzunluk || j >= kisaBlok) sozcukler.push(b[i]);
    });
  }

  const boyut = surum * 4 + 17;
  const m: boolean[][] = Array.from({ length: boyut }, () => new Array<boolean>(boyut).fill(false));
  const islev: boolean[][] = Array.from({ length: boyut }, () => new Array<boolean>(boyut).fill(false));
  const koy = (x: number, y: number, koyu: boolean) => {
    m[y][x] = koyu;
    islev[y][x] = true;
  };

  // Zamanlama, bulucu ve hizalama desenleri.
  for (let i = 0; i < boyut; i++) {
    koy(6, i, i % 2 === 0);
    koy(i, 6, i % 2 === 0);
  }
  const bulucu = (x: number, y: number) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const u = Math.max(Math.abs(dx), Math.abs(dy));
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && xx < boyut && yy >= 0 && yy < boyut) koy(xx, yy, u !== 2 && u !== 4);
      }
  };
  bulucu(3, 3);
  bulucu(boyut - 4, 3);
  bulucu(3, boyut - 4);
  if (surum > 1) {
    const n = Math.floor(surum / 7) + 2;
    const adim = Math.ceil((surum * 4 + 4) / (n * 2 - 2)) * 2;
    const konum = [6];
    for (let p = boyut - 7; konum.length < n; p -= adim) konum.splice(1, 0, p);
    konum.forEach((x, i) =>
      konum.forEach((y, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) koy(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }),
    );
  }
  const bicimCiz = (maske: number) => {
    const d = (M_BICIM << 3) | maske;
    let k = d;
    for (let i = 0; i < 10; i++) k = (k << 1) ^ ((k >>> 9) * 0x537);
    const b = ((d << 10) | k) ^ 0x5412;
    const bit = (i: number) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) koy(8, i, bit(i));
    koy(8, 7, bit(6));
    koy(8, 8, bit(7));
    koy(7, 8, bit(8));
    for (let i = 9; i < 15; i++) koy(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) koy(boyut - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) koy(8, boyut - 15 + i, bit(i));
    koy(8, boyut - 8, true);
  };
  bicimCiz(0);
  if (surum >= 7) {
    let k = surum;
    for (let i = 0; i < 12; i++) k = (k << 1) ^ ((k >>> 11) * 0x1f25);
    const b = (surum << 12) | k;
    for (let i = 0; i < 18; i++) {
      const koyu = ((b >>> i) & 1) === 1;
      const a = boyut - 11 + (i % 3);
      const c = Math.floor(i / 3);
      koy(a, c, koyu);
      koy(c, a, koyu);
    }
  }

  // Kod sözcüklerini zikzakla yerleştir.
  let i = 0;
  for (let sag = boyut - 1; sag >= 1; sag -= 2) {
    if (sag === 6) sag = 5;
    for (let dikey = 0; dikey < boyut; dikey++) {
      for (let j = 0; j < 2; j++) {
        const x = sag - j;
        const yukari = ((sag + 1) & 2) === 0;
        const y = yukari ? boyut - 1 - dikey : dikey;
        if (!islev[y][x] && i < sozcukler.length * 8) {
          m[y][x] = ((sozcukler[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }

  // En az cezalı maskeyi seç.
  const maskeKosulu = (maske: number, x: number, y: number) => {
    switch (maske) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  };
  const maskele = (maske: number) => {
    for (let y = 0; y < boyut; y++) for (let x = 0; x < boyut; x++) if (!islev[y][x] && maskeKosulu(maske, x, y)) m[y][x] = !m[y][x];
  };
  let enIyi = 0;
  let enAz = Infinity;
  for (let maske = 0; maske < 8; maske++) {
    maskele(maske);
    bicimCiz(maske);
    const c = ceza(m);
    if (c < enAz) {
      enAz = c;
      enIyi = maske;
    }
    maskele(maske);
  }
  maskele(enIyi);
  bicimCiz(enIyi);
  return m;
}

function ceza(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  const desen1 = [true, false, true, true, true, false, true, false, false, false, false];
  const desen2 = [false, false, false, false, true, false, true, true, true, false, true];
  const satir = (al: (i: number) => boolean) => {
    let uzunluk = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && al(i) === al(i - 1)) uzunluk++;
      else {
        if (uzunluk >= 5) p += uzunluk - 2;
        uzunluk = 1;
      }
    }
    for (let i = 0; i + 11 <= n; i++) {
      if (desen1.every((d, k) => al(i + k) === d) || desen2.every((d, k) => al(i + k) === d)) p += 40;
    }
  };
  let koyu = 0;
  for (let a = 0; a < n; a++) {
    satir((i) => m[a][i]);
    satir((i) => m[i][a]);
    for (let b = 0; b < n; b++) {
      if (m[a][b]) koyu++;
      if (a + 1 < n && b + 1 < n && m[a][b] === m[a][b + 1] && m[a][b] === m[a + 1][b] && m[a][b] === m[a + 1][b + 1]) p += 3;
    }
  }
  const toplam = n * n;
  p += Math.max(0, Math.ceil(Math.abs(koyu * 20 - toplam * 10) / toplam) - 1) * 10;
  return p;
}

/** Matrisi tek bir SVG yolu olarak verir (kenarda 4 modül boşluk). */
export function qrSvgYolu(m: boolean[][], bosluk = 4): { yol: string; boyut: number } {
  let yol = '';
  m.forEach((satir, y) =>
    satir.forEach((koyu, x) => {
      if (koyu) yol += `M${x + bosluk} ${y + bosluk}h1v1h-1z`;
    }),
  );
  return { yol, boyut: m.length + bosluk * 2 };
}
