/** Kullanıcı metinlerindeki linkleri ve @etiketleri bulur; gönderi, yorum, mesaj, profil ve duyurularda ortak kullanılır. */

export type MetinParcasi =
  | { tur: 'yazi'; metin: string }
  | { tur: 'link'; metin: string; adres: string }
  | { tur: 'etiket'; metin: string; kullanici: string };

// Şemasız yazılan adreslerde yalnız bilinen uzantılar link sayılır ("Şile.Ağva" ya da "9.30" link olmasın).
const UZANTI = '(?:com|net|org|info|app|biz|gov|edu|shop|online|site|xyz|dev|tr)(?:\\.tr)?';
/** Kısa uzantılar (youtu.be, wa.me, goo.gl) yalnız ardından yol geliyorsa link sayılır. */
const KISA_UZANTI = '(?:be|me|gl|ly|co|io|tv|gg|link|page|to|eu|de|uk)';
const ALAN = '(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+';
const KALIP = new RegExp(
  `(https?:\\/\\/[^\\s<>"]+|(?<![\\p{L}\\p{N}@._/-])(?:www\\.[^\\s<>"]+|${ALAN}${UZANTI}(?![\\p{L}\\p{N}-])(?:[/?#][^\\s<>"]*)?|${ALAN}${KISA_UZANTI}\\/[^\\s<>"]+))|(?<![\\p{L}\\p{N}_@./])@([\\p{L}\\p{N}_]{3,30})`,
  'giu',
);

/** Linkin sonuna yapışan noktalama ("roteri.app." ya da "(roteri.app)") linke dahil edilmez. */
function sonuKirp(s: string): string {
  let t = s;
  for (;;) {
    const son = t[t.length - 1];
    if (/[.,;:!?'’”"…*]/.test(son)) t = t.slice(0, -1);
    else if (son === ')' && (t.match(/\(/g)?.length ?? 0) < (t.match(/\)/g)?.length ?? 0)) t = t.slice(0, -1);
    else if (son === ']' && !t.includes('[')) t = t.slice(0, -1);
    else return t;
  }
}

export function metniParcala(metin: string): MetinParcasi[] {
  const sonuc: MetinParcasi[] = [];
  let i = 0;
  const yazi = (s: string) => {
    if (s) sonuc.push({ tur: 'yazi', metin: s });
  };
  for (const m of metin.matchAll(KALIP)) {
    const bas = m.index;
    if (m[2]) {
      yazi(metin.slice(i, bas));
      sonuc.push({ tur: 'etiket', metin: m[0], kullanici: m[2] });
      i = bas + m[0].length;
      continue;
    }
    const link = sonuKirp(m[0]);
    const adres = /^https?:\/\//i.test(link) ? link : `https://${link}`;
    // "https://" tek başına ya da alan adı olmayan adresler düz yazı kalır.
    if (!/^https?:\/\/[^/?#]+\.[^/?#.]{2,}/i.test(adres)) continue;
    yazi(metin.slice(i, bas));
    sonuc.push({ tur: 'link', metin: link, adres });
    i = bas + link.length;
  }
  yazi(metin.slice(i));
  return sonuc;
}

/** Roteri'nin kendi bağlantısıysa uygulama içi yolu döner (tarayıcı açılmaz); değilse null. */
export function uygulamaIciYol(adres: string): string | null {
  const m = adres.match(/^https?:\/\/(?:www\.)?roteri\.app\/(g|p|d)\/([^/?#]+)\/?(?:[?#].*)?$/i);
  return m ? `/${m[1].toLowerCase()}/${m[2]}` : null;
}

/** Kendi uygulaması olan sitelerin linkleri doğrudan telefona bırakılır (Instagram, WhatsApp, harita...). */
export function disUygulamaMi(adres: string): boolean {
  return /^https?:\/\/(?:[\w-]+\.)*(?:instagram\.com|whatsapp\.com|wa\.me|t\.me|youtube\.com|youtu\.be|facebook\.com|x\.com|twitter\.com|tiktok\.com|maps\.app\.goo\.gl|goo\.gl|maps\.apple\.com|spotify\.com)(?:[/?#:]|$)|^https?:\/\/(?:www\.)?google\.[a-z.]+\/maps/i.test(adres);
}

/** İmlecin hemen solunda yazılmakta olan etiket: "@" ve ardındaki harfler; yoksa null. */
export function yazilanEtiket(metin: string, imlec: number): { bas: number; sorgu: string } | null {
  const m = metin.slice(0, imlec).match(/(?:^|[^\p{L}\p{N}_@./])@([\p{L}\p{N}_]{0,30})$/u);
  return m ? { bas: imlec - m[1].length - 1, sorgu: m[1] } : null;
}

/** Yazılmakta olan etiketi seçilen kullanıcı adıyla tamamlar; yeni metni ve imlecin yerini döner. */
export function etiketiTamamla(metin: string, imlec: number, kullanici: string): { metin: string; imlec: number } {
  const y = yazilanEtiket(metin, imlec);
  const bas = y ? y.bas : imlec;
  const ek = `@${kullanici} `;
  const kalan = metin.slice(imlec).replace(/^ /, '');
  return { metin: metin.slice(0, bas) + ek + kalan, imlec: bas + ek.length };
}

/** Metin `eski`den `yeni`ye değiştiğinde imlecin yeri: değişen parçanın sonu (ortak son kısımdan önce). */
export function imlecBul(eski: string, yeni: string): number {
  const enCok = Math.min(eski.length, yeni.length);
  let bas = 0;
  while (bas < enCok && eski[bas] === yeni[bas]) bas++;
  let son = 0;
  while (son < enCok - bas && eski[eski.length - 1 - son] === yeni[yeni.length - 1 - son]) son++;
  return yeni.length - son;
}
