// Supabase Edge Function: sabah hava durumu bildirimi. Her gün 07:30'da (TSİ) çağrılır; seçeneği açmış kullanıcısı olan
// her şehir için o günün havasını (Open-Meteo, anahtarsız) özetler ve `sabah_hava_bildir` ile bildirim yazar (push ayrıca `push` fonksiyonuyla gider).
// Dağıtım (depo kökünden): npx supabase functions deploy sabah-hava --no-verify-jwt
// Sır: `hava` fonksiyonundaki HAVA_SECRET aynen kullanılır (zamanlayıcı Authorization: Bearer <HAVA_SECRET> gönderir).
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Sehir = { id: number; name: string; lat: number; lng: number };
export type Gun = {
  hourly: {
    time: string[]; precipitation_probability: (number | null)[]; precipitation: (number | null)[];
    weather_code: (number | null)[]; wind_gusts_10m: (number | null)[]; temperature_2m: (number | null)[];
  };
};

const KAR = new Set([71, 73, 75, 77, 85, 86]);
const BASLA = 7; // sürüş saatleri: 07:00-20:00 (yerel saat)
const BITIR = 20;

/** Bugünün 07-20 arası saatlerini değerlendirip tek cümlelik özet üretir. Saatler yerel (Europe/Istanbul) gelir. */
export function ozetle(sehir: string, g: Gun['hourly'], bugun: string): string | null {
  const idx = g.time.map((t, i) => ({ t, i })).filter(({ t }) => {
    const [gun, saat] = t.split('T');
    const s = Number(saat.slice(0, 2));
    return gun === bugun && s >= BASLA && s < BITIR;
  }).map((x) => x.i);
  if (!idx.length) return null;
  const al = (d: (number | null)[]) => idx.map((i) => d[i]).filter((v): v is number => typeof v === 'number');
  const sicak = al(g.temperature_2m);
  if (!sicak.length) return null;
  const enAz = Math.round(Math.min(...sicak));
  const enCok = Math.round(Math.max(...sicak));
  const olasilik = Math.max(0, ...al(g.precipitation_probability));
  const yagis = al(g.precipitation).reduce((t, v) => t + v, 0);
  const kodlar = al(g.weather_code);
  const ruzgar = Math.max(0, ...al(g.wind_gusts_10m));

  const sorun: string[] = [];
  if (kodlar.some((k) => k >= 95)) sorun.push('gök gürültülü fırtına var');
  else if (kodlar.some((k) => KAR.has(k))) sorun.push('kar var');
  else if (olasilik >= 60 || yagis >= 1) {
    const ilk = idx.find((i) => (g.precipitation_probability[i] ?? 0) >= 60 || (g.precipitation[i] ?? 0) >= 0.3);
    const saat = ilk !== undefined ? g.time[ilk].slice(11, 13) : null;
    sorun.push(saat ? `saat ${saat}:00 civarı yağmur ihtimali %${Math.round(olasilik)}` : `yağmur ihtimali %${Math.round(olasilik)}`);
  }
  if (ruzgar >= 50) sorun.push(`rüzgâr saatte ${Math.round(ruzgar)} km'ye çıkabilir`);
  if (enAz <= 3) sorun.push('yollarda buzlanma olabilir');

  const derece = enAz === enCok ? `${enCok}°C` : `${enAz}–${enCok}°C`;
  const son = sorun.length ? `Dikkat: ${sorun.join(', ')}.` : 'Sürüşe uygun bir gün.';
  return `${sehir} bugün ${derece}. ${son}`;
}

async function hava(grup: Sehir[]): Promise<(Gun | null)[]> {
  const url = 'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${grup.map((s) => s.lat).join(',')}&longitude=${grup.map((s) => s.lng).join(',')}` +
    '&hourly=precipitation_probability,precipitation,weather_code,wind_gusts_10m,temperature_2m' +
    '&wind_speed_unit=kmh&timezone=Europe%2FIstanbul&forecast_days=1';
  const r = await fetch(url);
  if (!r.ok) return grup.map(() => null);
  const j = await r.json();
  return (Array.isArray(j) ? j : [j]) as (Gun | null)[];
}

/** Silinen gönderi, hesap, motor ve mesajların dosyalarını depodan kaldırır (kuyruk: silinecek_dosyalar). */
async function dosyaTemizle(adet: number) {
  const { data, error } = await db.rpc('silinecek_dosyalar_al', { p_limit: adet });
  if (error) throw new Error(error.message);
  const liste = (data ?? []) as { id: number; kova: string; yol: string }[];
  for (const kova of new Set(liste.map((x) => x.kova))) {
    const grup = liste.filter((x) => x.kova === kova);
    const { error: hata } = await db.storage.from(kova).remove(grup.map((x) => x.yol));
    // Silinemeyenler kuyrukta kalır, sonraki çağrıda yeniden denenir.
    if (hata) console.error('dosya temizliği', kova, hata.message);
    else await db.rpc('silinecek_dosyalar_bitti', { p_idler: grup.map((x) => x.id) });
  }
}

Deno.serve(async (req) => {
  const sir = Deno.env.get('HAVA_SECRET');
  if (!sir) return new Response('HAVA_SECRET tanımlı değil', { status: 500 });
  if (req.headers.get('Authorization') !== `Bearer ${sir}`) return new Response('yetkisiz', { status: 401 });

  // Günlük bakım: süresi dolan tek seferlik sohbet fotoğrafları silinir (asıl silme fotoğraf açılınca olur; bu, kalanlar için).
  try {
    const { data: eski } = await db.rpc('anlik_temizlenecek', { p_limit: 1000 });
    const adlar = ((eski ?? []) as { ad: string }[]).map((x) => x.ad);
    if (adlar.length) await db.storage.from('chat-anlik').remove(adlar);
  } catch (e) {
    console.error('anlık temizlik', String(e));
  }
  // Silinen içeriğin depoda kalan dosyaları (gün içinde her yeni gönderide foto-moderasyon da siler; bu, kalanlar için).
  await dosyaTemizle(1000).catch((e) => console.error('dosya temizliği', String(e)));

  const { data, error } = await db.rpc('sabah_hava_sehirleri');
  if (error) return new Response(`hata: ${error.message}`, { status: 500 });
  const sehirler = (data ?? []) as Sehir[];
  const bugun = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date()); // YYYY-MM-DD

  let sehirSayisi = 0;
  let bildirim = 0;
  for (let i = 0; i < sehirler.length; i += 40) {
    const grup = sehirler.slice(i, i + 40);
    try {
      const sonuc = await hava(grup);
      for (const [k, s] of grup.entries()) {
        const g = sonuc[k]?.hourly;
        const ozet = g ? ozetle(s.name, g, bugun) : null;
        if (!ozet) continue;
        sehirSayisi++;
        const { data: n } = await db.rpc('sabah_hava_bildir', { p_sehir: s.id, p_ozet: ozet });
        bildirim += Number(n ?? 0);
      }
    } catch (e) {
      console.error('sabah-hava hatası', String(e));
    }
  }
  console.log(`sabah-hava: ${sehirSayisi} şehir, ${bildirim} bildirim yazıldı`);
  return Response.json({ sehirSayisi, bildirim });
});
