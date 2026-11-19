// Supabase Edge Function: planlı sürüşlerin saatindeki hava tahminini (Open-Meteo, anahtarsız) kontrol eder;
// kötü hava bekleniyorsa sürüş sahibine ve katılımcılara bildirim yazar (push ayrıca `push` fonksiyonuyla gider).
// Dağıtım (depo kökünden): npx supabase functions deploy hava --no-verify-jwt
// Sır: npx supabase secrets set HAVA_SECRET=uzun-rastgele-bir-metin  (aynı metin zamanlayıcının Authorization başlığında)
// Çağrı: 30 dakikada bir (migration dosyasındaki "Zamanlama" bölümüne bak).
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Aday = { id: string; lat: number; lng: number; starts_at: string; place: string | null };
type Saatlik = {
  time: string[]; precipitation_probability: (number | null)[]; precipitation: (number | null)[];
  weather_code: (number | null)[]; wind_gusts_10m: (number | null)[]; temperature_2m: (number | null)[];
};

const KAR = new Set([71, 73, 75, 77, 85, 86]);

/** Sürüşün başladığı saatten sonraki 4 saatlik pencereyi değerlendirir; sorun yoksa null döner. */
export function degerlendir(h: Saatlik, baslangic: Date): string | null {
  const ilk = Math.floor(baslangic.getTime() / 3_600_000) * 3_600_000;
  const idx = h.time.map((t, i) => ({ i, ms: Date.parse(`${t}:00Z`) })).filter((x) => x.ms >= ilk && x.ms < ilk + 4 * 3_600_000).map((x) => x.i);
  if (!idx.length) return null;
  const al = (d: (number | null)[]) => idx.map((i) => d[i]).filter((v): v is number => typeof v === 'number');
  const olasilik = Math.max(0, ...al(h.precipitation_probability));
  const yagis = al(h.precipitation).reduce((t, v) => t + v, 0);
  const kodlar = al(h.weather_code);
  const ruzgar = Math.max(0, ...al(h.wind_gusts_10m));
  const sicak = al(h.temperature_2m);
  const enDusuk = sicak.length ? Math.min(...sicak) : null;

  const s: string[] = [];
  if (kodlar.some((k) => k >= 95)) s.push('Gök gürültülü fırtına bekleniyor');
  else if (kodlar.some((k) => KAR.has(k))) s.push('Kar bekleniyor');
  else if (olasilik >= 60 || yagis >= 1) s.push(olasilik >= 60 ? `Yağmur ihtimali %${Math.round(olasilik)}` : 'Yağmur bekleniyor');
  if (ruzgar >= 55) s.push(`Rüzgâr saatte ${Math.round(ruzgar)} km'ye çıkabilir`);
  if (enDusuk !== null && enDusuk <= 3) s.push(`Hava ${Math.round(enDusuk)}°C, yolda buzlanma olabilir`);
  return s.length ? s.join(' · ') : null;
}

async function tahmin(a: Aday): Promise<Saatlik | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${a.lat}&longitude=${a.lng}` +
    '&hourly=precipitation_probability,precipitation,weather_code,wind_gusts_10m,temperature_2m&wind_speed_unit=kmh&timezone=UTC&forecast_days=3';
  const r = await fetch(url);
  if (!r.ok) return null;
  return ((await r.json()) as { hourly?: Saatlik }).hourly ?? null;
}

Deno.serve(async (req) => {
  const sir = Deno.env.get('HAVA_SECRET');
  if (!sir) return new Response('HAVA_SECRET tanımlı değil', { status: 500 });
  if (req.headers.get('Authorization') !== `Bearer ${sir}`) return new Response('yetkisiz', { status: 401 });

  const { data: adaylar, error } = await db.rpc('hava_adaylari');
  if (error) return new Response(`hata: ${error.message}`, { status: 500 });

  let kontrol = 0;
  let bildirim = 0;
  for (const a of (adaylar ?? []) as Aday[]) {
    try {
      const h = await tahmin(a);
      if (!h) continue;
      kontrol++;
      const ozet = degerlendir(h, new Date(a.starts_at));
      if (!ozet) continue;
      const yer = a.place ? `${a.place.slice(0, 40)}: ` : '';
      const { data: n } = await db.rpc('hava_bildir', { p_post: a.id, p_ozet: `${yer}${ozet}` });
      bildirim += Number(n ?? 0);
    } catch (e) {
      console.error('hava kontrol hatası', a.id, String(e));
    }
  }
  console.log(`hava: ${kontrol} sürüş kontrol edildi, ${bildirim} bildirim yazıldı`);
  return Response.json({ kontrol, bildirim });
});
