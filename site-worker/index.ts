/**
 * roteri.app önündeki küçük Worker. Statik site (site/) olduğu gibi sunulur; Worker yalnız şu yollarda çalışır
 * (wrangler.jsonc → assets.run_worker_first):
 *   /g/ETIKET                                 grup bağlantısı sayfası (uygulama yoksa ya da masaüstünde açılır)
 *   /p/KİMLİK                                 gönderi bağlantısı sayfası (yalnız tür ve metnin başı; yazan ve konum görünmez)
 *   /d/KOD                                    arkadaş daveti sayfası (yalnız davet edenin adı görünür)
 *   /.well-known/apple-app-site-association   iOS Universal Links doğrulaması (/g/*, /p/* ve /d/*)
 *   /.well-known/assetlinks.json              Android App Links doğrulaması
 *
 * Gizli değerler dosyada durmaz: SUPABASE_URL ve SUPABASE_ANON_KEY `wrangler secret put` ile verilir.
 * APPLE_TEAM_ID ve ANDROID_SHA256 (virgülle ayrılmış imza parmak izleri) wrangler.jsonc → vars içindedir.
 */
import { qrMatris, qrSvgYolu } from '../app/src/lib/qr';

type Env = {
  ASSETS: { fetch: (r: Request) => Promise<Response> };
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  APPLE_TEAM_ID?: string;
  ANDROID_SHA256?: string;
};
type Baglam = { waitUntil: (p: Promise<unknown>) => void };
type Grup = { id: string; name: string | null; tag: string | null; photo_path: string | null; description: string | null; city: string | null; member_count: number | null; durum: 'active' | 'pasif'; eski: boolean };

const SITE = 'https://roteri.app';
const PAKET = 'app.roteri.mobil';
const APP_STORE_ID = '6834788440';
const APP_STORE = `https://apps.apple.com/tr/app/roteri-motorsiklet-platformu/id${APP_STORE_ID}`;
const ONBELLEK_SN = 300;

export default {
  async fetch(istek: Request, env: Env, ctx: Baglam): Promise<Response> {
    const url = new URL(istek.url);
    if (url.pathname === '/.well-known/apple-app-site-association') return aasa(env);
    if (url.pathname === '/.well-known/assetlinks.json') return assetlinks(env);
    const m = url.pathname.match(/^\/g\/([^/]{1,40})\/?$/);
    if (m && (istek.method === 'GET' || istek.method === 'HEAD')) return grupSayfasi(m[1], env, ctx);
    const p = url.pathname.match(/^\/p\/([0-9a-fA-F-]{36})\/?$/);
    if (p && (istek.method === 'GET' || istek.method === 'HEAD')) return gonderiSayfasi(p[1].toLowerCase(), env, ctx);
    const d = url.pathname.match(/^\/d\/([^/]{1,12})\/?$/);
    if (d && (istek.method === 'GET' || istek.method === 'HEAD')) return davetSayfasi(d[1], env, ctx);
    return env.ASSETS.fetch(istek);
  },
};

// ───────────────────────── Doğrulama dosyaları ─────────────────────────

const json = (veri: unknown) =>
  new Response(JSON.stringify(veri), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });

function aasa(env: Env): Response {
  const takim = (env.APPLE_TEAM_ID ?? '').trim();
  if (!/^[A-Z0-9]{10}$/.test(takim)) return new Response('Yapılandırılmadı', { status: 404 });
  return json({
    applinks: { details: [{ appIDs: [`${takim}.${PAKET}`], components: [{ '/': '/g/*', comment: 'Grup bağlantısı' }, { '/': '/p/*', comment: 'Gönderi bağlantısı' }, { '/': '/d/*', comment: 'Arkadaş daveti' }] }] },
  });
}

function assetlinks(env: Env): Response {
  const izler = (env.ANDROID_SHA256 ?? '')
    .split(/[\s,;]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  if (!izler.length) return new Response('Yapılandırılmadı', { status: 404 });
  return json([
    { relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: PAKET, sha256_cert_fingerprints: izler } },
  ]);
}

// ───────────────────────── Grup sayfası ─────────────────────────

/** Uygulamadaki etiketSade ile aynı: # atılır, büyük harf, Türkçe harfler sadeleşir. */
function etiketSade(ham: string): string | null {
  let t: string;
  try {
    t = decodeURIComponent(ham);
  } catch {
    return null;
  }
  const buyuk: Record<string, string> = { i: 'İ', ı: 'I', ş: 'Ş', ç: 'Ç', ğ: 'Ğ', ö: 'Ö', ü: 'Ü' };
  const sade: Record<string, string> = { Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' };
  const s = t
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '')
    .replace(/[iışçğöü]/g, (h) => buyuk[h] ?? h)
    .toUpperCase()
    .replace(/[ÇĞİÖŞÜ]/g, (h) => sade[h] ?? h);
  return /^[A-Z0-9]{2,5}$/.test(s) ? s : null;
}

async function grupBul(etiket: string, env: Env): Promise<Grup | null | 'hata'> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return 'hata';
  try {
    const r = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/grup_baglanti`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_etiket: etiket }),
    });
    if (!r.ok) return 'hata';
    const satirlar = (await r.json()) as Grup[];
    return satirlar[0] ?? null;
  } catch {
    return 'hata';
  }
}

async function grupSayfasi(ham: string, env: Env, ctx: Baglam): Promise<Response> {
  const etiket = etiketSade(ham);
  // Aynı etiketin sayfası 5 dk önbellekte tutulur: Supabase'e giden istek ve tarama yükü azalır.
  const anahtar = new Request(`${SITE}/g/${etiket ?? '_'}`);
  const onbellek = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  if (onbellek) {
    const eski = await onbellek.match(anahtar);
    if (eski) return eski;
  }
  const g = etiket ? await grupBul(etiket, env) : null;
  const cevap = new Response(sayfa(etiket, g, env), {
    status: g === null ? 404 : 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': g === 'hata' ? 'no-store' : `public, max-age=${ONBELLEK_SN}`,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    },
  });
  if (onbellek && g !== 'hata') ctx.waitUntil(onbellek.put(anahtar, cevap.clone()));
  return cevap;
}

const kacis = (s: string) => s.replace(/[&<>"']/g, (h) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[h] as string);

function sayfa(etiket: string | null, g: Grup | null | 'hata', env: Env): string {
  const aktif = g && g !== 'hata' && g.durum === 'active' ? g : null;
  // Eski etiketle gelindiyse bağlantılar grubun güncel etiketini kullanır.
  const guncel = aktif?.tag ? (etiketSade(aktif.tag) ?? etiket) : etiket;
  const adres = `${SITE}/g/${guncel ?? ''}`;
  const play = `https://play.google.com/store/apps/details?id=${PAKET}${guncel ? `&referrer=${encodeURIComponent(`grup=${guncel}`)}` : ''}`;
  const androidAc = `intent://g/${guncel}#Intent;scheme=roteri;package=${PAKET};S.browser_fallback_url=${encodeURIComponent(play)};end`;
  const foto = aktif?.photo_path && env.SUPABASE_URL ? `${env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/public/avatars/${aktif.photo_path.split('/').map(encodeURIComponent).join('/')}` : null;

  let baslik: string;
  let ust: string;
  let govde: string;
  let aciklama: string;
  if (aktif) {
    const ad = kacis(aktif.name ?? '');
    const tag = kacis(aktif.tag ?? '');
    const bilgi = [aktif.city, `${aktif.member_count ?? 0} üye`].filter(Boolean).map((s) => kacis(String(s))).join(' · ');
    baslik = `${ad} (#${tag}) · Roteri`;
    aciklama = `Roteri'de ${ad} grubuna katıl. ${bilgi}`;
    ust = `<div class="foto">${foto ? `<img src="${kacis(foto)}" alt="" width="104" height="104">` : `<span>#${tag}</span>`}</div>
  <h1>${ad}</h1>
  <p class="etiket">#${tag}</p>
  <p class="bilgi">${bilgi}</p>
  ${aktif.description ? `<p class="aciklama">${kacis(aktif.description)}</p>` : ''}`;
    govde = 'Katılmak için Roteri uygulamasında grup profilinden katılma isteği gönder. Kurucu ya da grup yöneticisi onaylayınca üye olursun.';
  } else if (g && g !== 'hata') {
    baslik = 'Grup aktif değil · Roteri';
    aciklama = 'Bu grup artık aktif değil.';
    ust = '<h1>Bu grup artık aktif değil</h1>';
    govde = 'Grup kapatılmış ya da askıya alınmış. Roteri uygulamasında Gruplar ekranından başka gruplara göz atabilirsin.';
  } else if (g === 'hata' && etiket) {
    baslik = `#${etiket} grubu · Roteri`;
    aciklama = `Roteri'de #${etiket} grubuna katıl.`;
    ust = `<div class="foto"><span>#${etiket}</span></div><h1>#${etiket} grubuna katıl</h1>`;
    govde = `Roteri uygulamasında grup profilinden katılma isteği gönder. Uygulamada Gruplar ekranında #${etiket} aratarak da bulabilirsin.`;
  } else {
    baslik = 'Grup bulunamadı · Roteri';
    aciklama = 'Bu bağlantıdaki grup bulunamadı.';
    ust = '<h1>Grup bulunamadı</h1>';
    govde = 'Grubun etiketi değişmiş olabilir. Roteri uygulamasında Gruplar ekranından arayabilirsin.';
  }
  const katil = Boolean(aktif || (g === 'hata' && etiket));
  return iskelet({
    baslik,
    aciklama,
    adres,
    ust,
    govde,
    foto,
    play,
    ac: katil ? { ios: `roteri://g/${guncel}`, android: androidAc } : null,
    iosNotu: katil ? `Uygulamayı kurup kaydolduktan sonra bu bağlantıya tekrar dokun ya da Gruplar'da #${guncel} ara.` : null,
  });
}

// ───────────────────────── Gönderi sayfası ─────────────────────────

type Gonderi = { id: string; kategori: string; ozet: string };
const KATEGORI: Record<string, string> = { uyari: 'Yol uyarısı', surus: 'Sürüş buluşması', geyik: 'Sohbet', teknik: 'Teknik soru', yolcu: 'Artçı ilanı' };

async function gonderiBul(id: string, env: Env): Promise<Gonderi | null | 'hata'> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return 'hata';
  try {
    const r = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/gonderi_baglantisi`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_id: id }),
    });
    if (!r.ok) return 'hata';
    return ((await r.json()) as Gonderi[])[0] ?? null;
  } catch {
    return 'hata';
  }
}

async function gonderiSayfasi(id: string, env: Env, ctx: Baglam): Promise<Response> {
  const adres = `${SITE}/p/${id}`;
  const anahtar = new Request(adres);
  const onbellek = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  if (onbellek) {
    const eski = await onbellek.match(anahtar);
    if (eski) return eski;
  }
  const g = await gonderiBul(id, env);
  const play = `https://play.google.com/store/apps/details?id=${PAKET}`;
  const tur = g && g !== 'hata' ? (KATEGORI[g.kategori] ?? 'Gönderi') : null;
  const ozet = g && g !== 'hata' ? kacis(g.ozet.length >= 180 ? `${g.ozet.trimEnd()}…` : g.ozet) : '';
  const cevap = new Response(
    iskelet({
      baslik: g === null ? 'Gönderi bulunamadı · Roteri' : `${tur ?? "Roteri'de bir gönderi"} · Roteri`,
      aciklama: g === null ? 'Bu gönderi silinmiş ya da kaldırılmış.' : ozet.replace(/\s+/g, ' ') || "Roteri'de paylaşılan gönderiyi uygulamada aç.",
      adres,
      ust:
        g === null
          ? '<h1>Gönderi bulunamadı</h1>'
          : tur
            ? `<p class="etiket">${tur}</p><p class="aciklama" style="font-size:19px;white-space:pre-line;overflow-wrap:anywhere">${ozet}</p>`
            : "<h1>Roteri'de bir gönderi</h1>",
      govde: g === null ? 'Paylaşan kişi silmiş ya da kaldırılmış olabilir. Roteri uygulamasında güncel gönderilere bakabilirsin.' : 'Yorumları görmek ve yazmak için gönderiyi Roteri uygulamasında aç.',
      foto: null,
      play,
      ac: g === null ? null : { ios: `roteri://p/${id}`, android: `intent://p/${id}#Intent;scheme=roteri;package=${PAKET};S.browser_fallback_url=${encodeURIComponent(play)};end` },
      iosNotu: g === null ? null : 'Uygulamayı kurup kaydolduktan sonra bu bağlantıya tekrar dokun.',
    }),
    {
      status: g === null ? 404 : 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': g === 'hata' ? 'no-store' : `public, max-age=${ONBELLEK_SN}`,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin',
      },
    },
  );
  if (onbellek && g !== 'hata') ctx.waitUntil(onbellek.put(anahtar, cevap.clone()));
  return cevap;
}

// ───────────────────────── Davet sayfası ─────────────────────────

async function davetEden(kod: string, env: Env): Promise<string | null | 'hata'> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return 'hata';
  try {
    const r = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/davet_bilgisi`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_kod: kod }),
    });
    if (!r.ok) return 'hata';
    return ((await r.json()) as { ad: string }[])[0]?.ad ?? null;
  } catch {
    return 'hata';
  }
}

async function davetSayfasi(ham: string, env: Env, ctx: Baglam): Promise<Response> {
  const buyuk = ham.toUpperCase();
  const kod = /^[2-9A-HJ-NP-Z]{6}$/.test(buyuk) ? buyuk : null;
  const adres = `${SITE}/d/${kod ?? '_'}`;
  const anahtar = new Request(adres);
  const onbellek = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  if (onbellek) {
    const eski = await onbellek.match(anahtar);
    if (eski) return eski;
  }
  const eden = kod ? await davetEden(kod, env) : null;
  const ad = eden && eden !== 'hata' ? kacis(eden) : null;
  // Davet geçersiz olsa da sayfa Roteri'yi tanıtır ve mağazaya götürür.
  const gecerli = Boolean(kod && eden !== null);
  const play = `https://play.google.com/store/apps/details?id=${PAKET}${gecerli ? `&referrer=${encodeURIComponent(`davet=${kod}`)}` : ''}`;
  const baslik = ad ? `${ad} seni Roteri'ye davet etti` : "Roteri'ye katıl";
  const cevap = new Response(
    iskelet({
      baslik: `${baslik} · Roteri`,
      aciklama: "Türkiye'nin motosiklet topluluğu. Sürüş arkadaşı bul, yoldaki uyarıları gör, birlikte sür.",
      adres,
      ust: `<h1>${baslik}</h1><p class="aciklama">Sürüş arkadaşı bul, yoldaki uyarıları haritada gör, birlikte sür.</p>${gecerli ? `<p class="kod">Davet kodu<b>${kod}</b></p>` : ''}`,
      govde: gecerli ? 'Ücretsiz. Uygulamayı kurup kaydol, arkadaşınla yolda buluş.' : 'Bu davet bağlantısı artık geçerli değil ama Roteri\'ye yine de katılabilirsin.',
      foto: null,
      play,
      ac: gecerli ? { ios: `roteri://d/${kod}`, android: `intent://d/${kod}#Intent;scheme=roteri;package=${PAKET};S.browser_fallback_url=${encodeURIComponent(play)};end` } : null,
      iosNotu: gecerli ? `Kaydolduktan sonra bu bağlantıya tekrar dokun ya da Ayarlar > Arkadaşını davet et ekranında ${kod} kodunu yaz.` : null,
    }),
    {
      status: kod && eden !== null ? 200 : 404,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': eden === 'hata' ? 'no-store' : `public, max-age=${ONBELLEK_SN}`,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin',
      },
    },
  );
  if (onbellek && eden !== 'hata') ctx.waitUntil(onbellek.put(anahtar, cevap.clone()));
  return cevap;
}

// ───────────────────────── Ortak sayfa ─────────────────────────

/** Bağlantı sayfalarının iskeleti; metinler buraya kaçışlanmış (HTML güvenli) gelir. `ac` yoksa yalnız mağaza düğmeleri çıkar. */
function iskelet(v: {
  baslik: string; aciklama: string; adres: string; ust: string; govde: string; foto: string | null; play: string;
  ac: { ios: string; android: string } | null; iosNotu: string | null;
}): string {
  const qr = v.ac ? qrMatris(v.adres) : null;
  const qrSvg = qr
    ? (() => {
        const { yol, boyut } = qrSvgYolu(qr);
        return `<svg viewBox="0 0 ${boyut} ${boyut}" width="176" height="176" role="img" aria-label="Bu sayfanın QR kodu"><rect width="${boyut}" height="${boyut}" fill="#fff"/><path d="${yol}" fill="#000"/></svg>`;
      })()
    : '';

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${v.baslik}</title>
<meta name="description" content="${v.aciklama}">
<meta name="theme-color" content="#0B0B0C">
<meta name="robots" content="noindex">
<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}${v.ac ? `, app-argument=${v.adres}` : ''}">
<meta property="og:title" content="${v.baslik.replace(' · Roteri', '')}">
<meta property="og:description" content="${v.aciklama}">
<meta property="og:url" content="${v.adres}">
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="Roteri">
<meta property="og:image" content="${v.foto ? kacis(v.foto) : `${SITE}/img/og.png`}">
<meta name="twitter:card" content="${v.foto ? 'summary' : 'summary_large_image'}">
<link rel="icon" type="image/svg+xml" href="/img/favicon.svg">
<style>
*{box-sizing:border-box;margin:0}
body{min-height:100vh;display:grid;place-items:center;background:#0B0B0C;color:#F4F2EE;font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;padding:28px 20px;text-align:center}
main{max-width:360px;width:100%}
.foto{width:104px;height:104px;margin:0 auto 18px;border-radius:28px;overflow:hidden;background:#1C1C1F;border:1px solid #2C2C31;display:grid;place-items:center}
.foto img{width:100%;height:100%;object-fit:cover}
.foto span{color:#FFB800;font-weight:800;font-size:22px}
h1{font-size:26px;letter-spacing:-.02em;line-height:1.2}
.etiket{color:#FFB800;font-weight:700;margin-top:6px}
.bilgi{color:#A3A09A;font-size:15px;margin-top:2px}
.aciklama{color:#D6D3CD;font-size:15px;margin-top:12px}
.kod{color:#A3A09A;font-size:13px;margin-top:20px}
.kod b{display:block;color:#FFB800;font-size:28px;letter-spacing:.18em;margin-top:2px;padding-left:.18em}
.govde{color:#A3A09A;font-size:14px;margin:20px 0 22px}
.s{display:flex;flex-direction:column;gap:12px}
a.b{display:flex;align-items:center;justify-content:center;gap:10px;height:54px;border-radius:16px;background:#000;border:1px solid #3a3a40;color:#fff;text-decoration:none;font-weight:600;font-size:17px}
a.b.ana{background:#FFB800;border-color:#FFB800;color:#121212}
a.b:hover{border-color:#FFB800}
.not{color:#A3A09A;font-size:13px;margin-top:14px}
.qr{margin-top:26px}
.qr svg{border-radius:14px;display:block;margin:0 auto 10px}
.ios .sadece-android,.ios .sadece-masaustu,.android .sadece-ios,.android .sadece-masaustu,.masaustu .sadece-ios,.masaustu .sadece-android{display:none}
a.k{display:inline-block;margin-top:24px;color:#A3A09A;font-size:14px}
</style>
</head>
<body>
<main>
  ${v.ust}
  <p class="govde">${v.govde}</p>
  <div class="s">
    <a class="b ana sadece-ios" href="${APP_STORE}">App Store'dan indir</a>
    ${v.ac ? `<a class="b sadece-ios" href="${v.ac.ios}">Uygulama yüklüyse aç</a>
    <a class="b ana sadece-android" href="${kacis(v.ac.android)}">Uygulamada aç</a>` : ''}
    <a class="b sadece-android" href="${kacis(v.play)}">Google Play'den indir</a>
    <a class="b sadece-masaustu" href="${APP_STORE}">App Store'dan indir</a>
    <a class="b sadece-masaustu" href="${kacis(v.play)}">Google Play'den indir</a>
  </div>
  ${v.iosNotu ? `<p class="not sadece-ios">${v.iosNotu}</p>` : ''}
  ${qrSvg ? `<div class="qr sadece-masaustu">${qrSvg}<p class="not">Telefonunun kamerasıyla okut.</p></div>` : ''}
  <a class="k" href="/">roteri.app</a>
</main>
<script>
(function(){
  var ua=navigator.userAgent||'';
  var ios=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  var android=/Android/i.test(ua);
  document.body.className=ios?'ios':android?'android':'masaustu';
})();
</script>
</body>
</html>`;
}
