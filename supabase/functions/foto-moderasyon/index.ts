// Supabase Edge Function: yüklenen fotoğrafları ve kısa videoları yapay zeka ile denetler.
// Webhook'lar aynı fonksiyonu çağırır:
//   1) public.posts INSERT         → gönderi fotoğrafları (photo_paths, bucket post-photos)
//   2) public.chat_messages INSERT → sohbet fotoğrafları (kind = image, media_path, bucket chat-media)
//      Tek seferlik fotoğrafın yolu mesajda durmaz; anlik_fotolar tablosundan okunur (bucket chat-anlik). Aynı çağrıda süresi dolan
//      tek seferlik dosyalar da silinir.
//      Video (kind = video) ve videolu gönderide uygulamanın yüklediği üç kare denetlenir ("X.mp4" için "X-k1.jpg", "X-k2.jpg", "X-k3.jpg").
//   3) public.post_comments INSERT → yorum fotoğrafı (photo_path, bucket post-photos); 20261225000001 dosyası kurar
//   4) public.groups UPDATE        → grup fotoğrafı (photo_path, bucket avatars); yalnız aktif grupta fotoğraf değişince
// Her yeni gönderide, silinmiş içeriğin depoda kalan dosyaları da kaldırılır (silinecek_dosyalar kuyruğu).
// Karar ENGELLE ise: gönderi `removed_at` ile kaldırılır (yönetim panelinden geri alınabilir),
// sohbet mesajı ya da yorum silinir; kullanıcıya bildirim gider. API hatasında içerik yayında kalır (fail-open) ve günlüğe HATA yazılır.
// Dağıtım: supabase functions deploy foto-moderasyon --no-verify-jwt
// Sırlar:  supabase secrets set ANTHROPIC_API_KEY=...   (anahtarı yalnız kendi terminaline yaz)
//          supabase secrets set MODERASYON_WEBHOOK_SECRET=uzun-rastgele-metin   (webhook'a "Authorization: Bearer <aynı metin>" ekle)
//          isteğe bağlı: supabase secrets set MODERASYON_MODEL=claude-haiku-4-5
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const MODEL = Deno.env.get('MODERASYON_MODEL') ?? 'claude-haiku-4-5';

type Kayit = {
  id: string;
  author_id?: string;
  photo_paths?: string[] | null;
  video_path?: string | null;
  sender_id?: string;
  kind?: string;
  media_path?: string | null;
  tek_sefer?: boolean | null;
  photo_path?: string | null;
  status?: string;
  owner_id?: string | null;
  chat_room_id?: string | null;
};
type Karar = { karar: 'ENGELLE' | 'SERBEST'; kategori?: string; neden?: string };

const ISTEM = `Bir motosiklet topluluğu uygulamasında kullanıcı fotoğraflarını denetliyorsun.
ENGELLE: çıplaklık veya cinsel içerik, çocukları tehlikeye atan içerik, çok kanlı/parçalanmış ceset ya da ağır yaralanma görüntüsü,
şiddet/işkence, nefret sembolleri veya terör propagandası, kendine zarar, silah tehdidi, yasa dışı madde satışı.
SERBEST: motosiklet, yol, manzara, kask/ekipman, hafif kaza sonrası hasarlı araç, normal insan fotoğrafı, meme/espri görselleri (sakıncasızsa).
Emin değilsen SERBEST de. Yalnızca şu JSON'u döndür: {"karar":"ENGELLE"|"SERBEST","kategori":"cinsel|siddet|nefret|cocuk|zarar|diger","neden":"kısa Türkçe açıklama"}`;

function base64(bayt: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bayt.length; i += 0x8000) s += String.fromCharCode(...bayt.subarray(i, i + 0x8000));
  return btoa(s);
}

async function indir(kova: string, yol: string): Promise<{ veri: string; tur: string } | null> {
  const { data, error } = await db.storage.from(kova).download(yol);
  if (error || !data) return null;
  const tur = data.type && data.type.startsWith('image/') ? data.type : 'image/jpeg';
  return { veri: base64(new Uint8Array(await data.arrayBuffer())), tur };
}

async function denetle(resimler: { veri: string; tur: string }[], video = false): Promise<Karar> {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 200,
      system: ISTEM,
      messages: [{
        role: 'user',
        content: [
          ...resimler.map((x) => ({ type: 'image', source: { type: 'base64', media_type: x.tur, data: x.veri } })),
          { type: 'text', text: video ? 'Bu görseller kısa bir videodan alınan karelerdir; videoyu denetle.' : 'Bu fotoğraf(lar)ı denetle.' },
        ],
      }],
    }),
  });
  if (!r.ok) throw new Error(`Model hatası ${r.status}`);
  const j = await r.json();
  const metin = String(j.content?.[0]?.text ?? '');
  const m = metin.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Model çıktısı ayrıştırılamadı');
  const k = JSON.parse(m[0]) as Karar;
  return k.karar === 'ENGELLE' ? k : { karar: 'SERBEST' };
}

/** Açılmış, silinmiş ya da 14 günü dolmuş tek seferlik fotoğrafların dosyalarını siler (şikâyet edilenler incelenene kadar durur). */
async function anlikTemizle() {
  const { data } = await db.rpc('anlik_temizlenecek', { p_limit: 200 });
  const adlar = ((data ?? []) as { ad: string }[]).map((x) => x.ad);
  if (adlar.length) await db.storage.from('chat-anlik').remove(adlar);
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

async function gunluk(kind: string, refId: string, userId: string | null, decision: string, kategori?: string, neden?: string) {
  await db.from('auto_moderation_log').insert({ kind, ref_id: refId, user_id: userId, decision, category: kategori ?? null, reason: neden ?? null });
}

Deno.serve(async (req) => {
  const sir = Deno.env.get('MODERASYON_WEBHOOK_SECRET');
  if (sir && req.headers.get('authorization') !== `Bearer ${sir}`) return new Response('yetkisiz', { status: 401 });
  const govde = (await req.json().catch(() => ({}))) as { type?: string; table?: string; record?: Kayit; old_record?: Kayit };
  const k = govde.record;
  if (!k) return new Response('kayıt yok');

  // Grup fotoğrafı: başvuruda yönetim zaten bakıyor; onaylı grupta kurucunun yaptığı değişiklik denetlenir.
  if (govde.table === 'groups') {
    if (k.status !== 'active' || !k.photo_path || k.photo_path === govde.old_record?.photo_path) return new Response('foto yok');
    try {
      const resim = await indir('avatars', k.photo_path);
      if (!resim) throw new Error('Fotoğraf indirilemedi');
      const karar = await denetle([resim]);
      if (karar.karar === 'SERBEST') {
        await gunluk('group_photo', k.id, k.owner_id ?? null, 'SERBEST');
        return new Response('temiz');
      }
      await db.from('groups').update({ photo_path: null }).eq('id', k.id);
      if (k.chat_room_id) await db.from('chat_rooms').update({ photo_path: null }).eq('id', k.chat_room_id);
      if (k.owner_id) {
        await db.from('notifications').insert({
          user_id: k.owner_id, type: 'warning',
          body: `Grup fotoğrafı topluluk kurallarına aykırı bulunduğu için kaldırıldı (${karar.kategori ?? 'uygunsuz içerik'}). Yeni bir fotoğraf ekleyebilirsin.`,
        });
      }
      await gunluk('group_photo', k.id, k.owner_id ?? null, 'ENGELLE', karar.kategori, karar.neden);
      return new Response('engellendi');
    } catch (e) {
      console.error('foto-moderasyon hatası (grup)', e);
      await gunluk('group_photo', k.id, k.owner_id ?? null, 'HATA', undefined, String(e).slice(0, 300));
      return new Response('hata', { status: 200 });
    }
  }

  const gonderi = govde.table === 'posts';
  const yorum = govde.table === 'post_comments';
  // Mesaj satırı tepki, düzenleme ve silmede de güncellenir; yalnız yeni mesaj denetlenir.
  if (!gonderi && govde.type && govde.type !== 'INSERT') return new Response('atlandı');
  if (gonderi) await dosyaTemizle(200).catch((e) => console.error('dosya temizliği', String(e)));

  const video = gonderi ? k.video_path : !yorum && k.kind === 'video' ? k.media_path : null;
  const anlik = !gonderi && !yorum && k.kind === 'image' && !!k.tek_sefer;
  const kova = gonderi || yorum ? 'post-photos' : anlik ? 'chat-anlik' : 'chat-media';
  let yollar = gonderi ? (k.photo_paths ?? []) : yorum ? (k.photo_path ? [k.photo_path] : []) : k.kind === 'image' && k.media_path ? [k.media_path] : [];
  if (anlik) {
    const { data } = await db.from('anlik_fotolar').select('path').eq('message_id', k.id).maybeSingle();
    yollar = data?.path ? [data.path] : [];
    await anlikTemizle().catch((e) => console.error('anlık temizlik', String(e)));
  }
  const dosyalar = yollar.map((yol) => ({ kova, yol }));
  // Videoda uygulamanın çıkardığı üç kare (ve kapak) denetlenir; kareler denetimden sonra silinir.
  const kareler = video ? [1, 2, 3].map((i) => video.replace(/\.mp4$/, `-k${i}.jpg`)) : [];
  const videoKovasi = gonderi ? 'post-videos' : 'chat-media';
  if (video) dosyalar.push(...(gonderi ? [] : [video.replace(/\.mp4$/, '.jpg')]).concat(kareler).map((yol) => ({ kova: videoKovasi, yol })));
  if (dosyalar.length === 0) return new Response('foto yok');
  const kullanici = (gonderi || yorum ? k.author_id : k.sender_id) ?? null;
  const tur = yorum ? 'comment_photo' : `${gonderi ? 'post' : 'chat'}_${video ? 'video' : 'photo'}`;

  try {
    const resimler = (await Promise.all(dosyalar.map((d) => indir(d.kova, d.yol)))).filter((x): x is { veri: string; tur: string } => !!x);
    if (resimler.length === 0) throw new Error('Fotoğraf indirilemedi');
    const karar = await denetle(resimler, !!video);
    if (karar.karar === 'SERBEST') {
      await gunluk(tur, k.id, kullanici, 'SERBEST');
      return new Response('temiz');
    }
    const ne = video ? 'Videon' : yorum ? 'Yorumundaki fotoğraf' : 'Fotoğrafın';
    const neden = `${ne} topluluk kurallarına aykırı bulundu (${karar.kategori ?? 'uygunsuz içerik'}). Hatalı olduğunu düşünüyorsan destek@roteri.app adresine yaz.`;
    if (gonderi) {
      await db.from('posts').update({ removed_at: new Date().toISOString(), removed_reason: `Otomatik: uygunsuz ${video ? 'video' : 'fotoğraf'} (${karar.kategori ?? 'diğer'})` }).eq('id', k.id);
      if (kullanici) await db.from('notifications').insert({ user_id: kullanici, type: 'post_removed', post_id: k.id, body: neden });
    } else {
      await db.from(yorum ? 'post_comments' : 'chat_messages').delete().eq('id', k.id);
      await db.storage.from(kova).remove(video ? [video, video.replace(/\.mp4$/, '.jpg')] : yollar);
      if (kullanici) await db.from('notifications').insert({ user_id: kullanici, type: 'warning', body: neden });
    }
    await gunluk(tur, k.id, kullanici, 'ENGELLE', karar.kategori, karar.neden);
    return new Response('engellendi');
  } catch (e) {
    console.error('foto-moderasyon hatası', e);
    await gunluk(tur, k.id, kullanici, 'HATA', undefined, String(e).slice(0, 300));
    return new Response('hata', { status: 200 });
  } finally {
    if (kareler.length) await db.storage.from(videoKovasi).remove(kareler).catch(() => undefined);
  }
});
