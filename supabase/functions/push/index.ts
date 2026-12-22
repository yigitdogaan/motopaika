// Supabase Edge Function: alıcının cihazlarına Expo push gönderir. İki webhook aynı fonksiyonu çağırır:
//   1) public.notifications INSERT → selam, yorum, sürüş isteği, yönetim bildirimleri
//   2) public.chat_messages INSERT → sohbet mesajları (odadaki diğer üyelere; engelleme olanlara gitmez)
//      Grup (kulüp) sohbetinde: sessize alanlara ve grup sohbeti bildirimini kapatanlara gitmez; aynı kişiye
//      aynı sohbetten 2 dakikada en çok bir bildirim gider. Sistem mesajları ("Ali gruba katıldı") bildirim üretmez.
//      Etiketlenen (@ad, @herkes) ya da mesajına yanıt verilen kişiye sessizde olsa da gider; "Etiketlenme" tercihi kapalıysa gitmez.
// Dağıtım: supabase functions deploy push --no-verify-jwt
// Sır (isteğe bağlı güvenlik): supabase secrets set PUSH_WEBHOOK_SECRET=uzun-rastgele-bir-metin
//   ve webhook'a "Authorization: Bearer <aynı metin>" başlığı ekle.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Kayit = { id: string; user_id: string; type: string; actor_id: string | null; post_id: string | null; body: string | null; title?: string | null; group_id?: string | null };

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

function metin(tur: string, ad: string, govde: string | null, baslik?: string | null): { baslik: string; icerik: string } {
  // Grup bildirimlerinin başlığı ve metni sunucuda yazılır (notifications.title / body).
  if (tur.startsWith('group_')) return { baslik: baslik ?? 'Grup', icerik: govde ?? 'Grubunla ilgili yeni bir gelişme var' };
  switch (tur) {
    case 'announcement': return { baslik: baslik ?? 'Roteri', icerik: govde ?? '' };
    case 'ride_request': return { baslik: 'Katılma isteği', icerik: `${ad} sürüşüne katılmak istiyor` };
    case 'ride_accepted': return { baslik: 'İstek kabul edildi', icerik: `${ad} katılma isteğini kabul etti` };
    case 'ride_declined': return { baslik: 'İstek reddedildi', icerik: `${ad} katılma isteğini reddetti` };
    case 'salute': return { baslik: 'Selam!', icerik: `${ad} sana selam verdi` };
    case 'comment': return { baslik: 'Yeni yorum', icerik: `${ad} gönderine yorum yaptı` };
    case 'comment_reply': return { baslik: 'Yeni yorum', icerik: `${ad} yorum yazdığın gönderiye yorum yaptı` };
    case 'mention': return { baslik: 'Senden bahsetti', icerik: `${ad} senden bahsetti` };
    case 'follow_post': return { baslik: 'Yeni gönderi', icerik: `${ad} yeni bir gönderi paylaştı` };
    case 'new_follower': return { baslik: 'Yeni takipçi', icerik: `${ad} seni takip etmeye başladı` };
    case 'invite_joined': return { baslik: 'Arkadaşın Roteri’de', icerik: `${ad} davetinle katıldı` };
    case 'ride_cancelled': return { baslik: 'Sürüş iptal edildi', icerik: govde ? `Katılacağın sürüş iptal edildi: ${govde}` : 'Katılacağın sürüş iptal edildi' };
    case 'ride_updated': return { baslik: 'Sürüş planı değişti', icerik: govde ?? 'Katıldığın sürüşün saati ya da yeri değişti' };
    case 'ride_reminder': return { baslik: 'Sürüş yaklaşıyor', icerik: 'Sürüşün 1 saat içinde başlıyor' };
    case 'ride_feedback': return { baslik: 'Sürüş nasıldı?', icerik: `${ad} ile sürüşün nasıl geçti? Kısa bir geri bildirim bırak` };
    case 'ride_weather': return { baslik: 'Hava uyarısı', icerik: govde ?? 'Sürüşünün saatinde hava bozabilir' };
    case 'daily_weather': return { baslik: 'Günaydın', icerik: govde ?? 'Bugünün hava durumu hazır' };
    case 'staff_urgent': return { baslik: 'Acil şikâyet', icerik: govde ?? 'İnceleme bekleyen acil bir şikâyet var' };
    case 'staff_overdue': return { baslik: 'Geciken şikâyet', icerik: govde ?? '24 saati aşan şikâyet bekliyor' };
    case 'staff_digest': return { baslik: 'Yönetim özeti', icerik: govde ?? 'Bekleyen şikâyetler var' };
    case 'report_reviewed': return { baslik: 'Şikâyetin incelendi', icerik: govde ?? 'Şikâyetin incelendi. Teşekkürler.' };
    case 'new_ride': return { baslik: 'Şehrinde yeni sürüş', icerik: `${ad} şehrinde yeni bir sürüş açtı` };
    case 'warning': return { baslik: 'Roteri Ekibi: uyarı', icerik: govde ?? 'Hesabına bir uyarı eklendi.' };
    case 'post_removed': return { baslik: 'Gönderin kaldırıldı', icerik: govde ?? 'Gönderin topluluk kurallarına aykırı bulundu.' };
    case 'account_suspended': return { baslik: 'Hesabın askıya alındı', icerik: govde ?? 'Hesabın geçici olarak askıya alındı.' };
    case 'account_banned': return { baslik: 'Hesabın yasaklandı', icerik: govde ?? 'Hesabın yasaklandı.' };
    default: return { baslik: 'Roteri', icerik: 'Yeni bildirimin var' };
  }
}

type Mesaj = {
  id: string; room_id: string; sender_id: string; body: string; kind: 'text' | 'image' | 'location' | 'system' | 'audio' | 'video';
  bahsedilenler?: string[] | null; herkes?: boolean | null; reply_to?: string | null; tek_sefer?: boolean | null; sure_ms?: number | null;
};
type Webhook = { type?: string; table?: string; record?: Kayit & Partial<Mesaj> };

async function gonder(mesajlar: Record<string, unknown>[], jetonlar: { token: string }[]) {
  if (!mesajlar.length) return { gonderilen: 0, temizlenen: 0 };
  const yanit = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(mesajlar),
  });
  const sonuc = (await yanit.json()) as { data?: { status: string; details?: { error?: string } }[] };
  // Teşhis için: Expo'nun reddettiği bildirimleri (ör. InvalidCredentials = FCM/APNs anahtarı eksik) Edge Function loglarına yaz.
  for (const [i, x] of (sonuc.data ?? []).entries()) {
    if (x.status === 'error') console.error('push hata', jetonlar[i]?.token?.slice(0, 24), JSON.stringify(x));
  }
  console.log(`push gönderildi: ${mesajlar.length} istek, ${(sonuc.data ?? []).filter((x) => x.status === 'ok').length} kabul`);
  // Makbuz teşhisi: Expo bildirimi kabul etse bile FCM/APNs reddedebilir (ör. InvalidCredentials, MismatchSenderId).
  const biletler = (sonuc.data ?? []).flatMap((x, i) => ((x as { id?: string }).id ? [{ id: (x as { id: string }).id, jeton: jetonlar[i]?.token }] : []));
  if (biletler.length) {
    await new Promise((r) => setTimeout(r, 4000));
    try {
      const r = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ids: biletler.map((b) => b.id) }),
      });
      const mak = ((await r.json()) as { data?: Record<string, { status: string; message?: string; details?: { error?: string } }> }).data ?? {};
      for (const b of biletler) {
        const m = mak[b.id];
        if (m) console.log('push makbuz', b.jeton?.slice(0, 24), JSON.stringify(m));
        else console.log('push makbuz henüz yok', b.id);
      }
    } catch (e) {
      console.error('makbuz okunamadı', String(e));
    }
  }
  // Geçersiz (silinmiş uygulama) jetonları temizle
  const olu = (sonuc.data ?? []).flatMap((x, i) => (x.status === 'error' && x.details?.error === 'DeviceNotRegistered' ? [jetonlar[i].token] : []));
  if (olu.length) await db.from('push_tokens').delete().in('token', olu);
  return { gonderilen: mesajlar.length, temizlenen: olu.length };
}

const kisalt = (m: string, n = 120) => (m.length > n ? `${m.slice(0, n - 1)}…` : m);

const GRUP_SOHBET_ARALIK_MS = 2 * 60_000;

function mesajOzeti(m: Mesaj): string {
  if (m.kind === 'image') return m.tek_sefer ? 'Tek seferlik fotoğraf gönderdi' : 'Fotoğraf gönderdi';
  if (m.kind === 'video') return 'Video gönderdi';
  if (m.kind === 'location') return 'Konum paylaştı';
  if (m.kind === 'audio') {
    const sn = Math.max(1, Math.round((m.sure_ms ?? 0) / 1000));
    return `Sesli mesaj gönderdi (${Math.floor(sn / 60)}:${String(sn % 60).padStart(2, '0')})`;
  }
  return kisalt(m.body);
}

async function sohbetMesaji(m: Mesaj) {
  if (m.kind === 'system') return { gonderilen: 0, temizlenen: 0 };
  const [{ data: oda }, { data: gonderen }, { data: uyeler }, { data: engeller }] = await Promise.all([
    db.from('chat_rooms').select('name, kind').eq('id', m.room_id).maybeSingle(),
    db.from('profiles').select('display_name, username').eq('id', m.sender_id).maybeSingle(),
    db.from('chat_members').select('user_id, muted_until, last_push_at').eq('room_id', m.room_id).neq('user_id', m.sender_id),
    db.from('user_blocks').select('blocker_id, blocked_id').or(`blocker_id.eq.${m.sender_id},blocked_id.eq.${m.sender_id}`),
  ]);
  const engelli = new Set((engeller ?? []).flatMap((e) => [e.blocker_id, e.blocked_id]));
  const kulup = oda?.kind === 'club';
  const simdi = Date.now();
  type Uye = { user_id: string; muted_until?: string | null; last_push_at?: string | null };
  const uygunlar = ((uyeler ?? []) as Uye[]).filter((u) => !engelli.has(u.user_id));
  // Etiketlenenler: grup sohbetinde sessize alma ve 2 dakika kuralı bunlara uygulanmaz.
  const etiketli = new Set(m.herkes ? uygunlar.map((u) => u.user_id) : uygunlar.map((u) => u.user_id).filter((id) => m.bahsedilenler?.includes(id)));
  if (etiketli.size) {
    const { data: istemeyen } = await db.from('bildirim_tercihleri').select('user_id').in('user_id', [...etiketli]).eq('bahsetme', false);
    for (const k of istemeyen ?? []) etiketli.delete(k.user_id);
  }
  let alicilar = uygunlar
    .filter((u) => !kulup || !u.muted_until || new Date(u.muted_until).getTime() <= simdi)
    .filter((u) => !kulup || !u.last_push_at || simdi - new Date(u.last_push_at).getTime() >= GRUP_SOHBET_ARALIK_MS)
    .map((u) => u.user_id)
    .filter((id) => !etiketli.has(id));
  if (kulup && alicilar.length) {
    // Grup sohbeti bildirimini kapatanlar atlanır.
    const { data: kapali } = await db.from('bildirim_tercihleri').select('user_id').in('user_id', alicilar).eq('grup_sohbet', false);
    const kapaliSet = new Set((kapali ?? []).map((k) => k.user_id));
    alicilar = alicilar.filter((id) => !kapaliSet.has(id));
  }
  const hepsi = [...alicilar, ...etiketli];
  if (!hepsi.length) return { gonderilen: 0, temizlenen: 0 };
  if (kulup) await db.from('chat_members').update({ last_push_at: new Date(simdi).toISOString() }).eq('room_id', m.room_id).in('user_id', hepsi);

  const { data: jetonlar } = await db.from('push_tokens').select('token, user_id').in('user_id', hepsi);
  if (!jetonlar?.length) return { gonderilen: 0, temizlenen: 0 };

  const ad = gonderen?.display_name ?? gonderen?.username ?? 'Bir sürücü';
  const icerik = mesajOzeti(m);
  const dm = oda?.kind === 'dm';
  const baslik = dm ? ad : (oda?.name ?? (kulup ? 'Grup' : 'Sürüş grubu'));
  const govde = dm ? icerik : `${ad}: ${icerik}`;
  const etiketEki = m.herkes ? 'herkese seslendi' : m.reply_to && !m.body?.includes('@') ? 'sana yanıt verdi' : 'senden bahsetti';
  const etiketGovde = `${ad} ${etiketEki}: ${icerik}`;
  const mesajlar = jetonlar.map((j) => ({
    to: j.token, title: baslik, body: !dm && etiketli.has(j.user_id) ? etiketGovde : govde, sound: 'default', channelId: 'default',
    // Aynı odanın mesajları bildirim panelinde tek satırda toplansın.
    data: { tur: 'message', odaId: m.room_id },
  }));
  return gonder(mesajlar, jetonlar);
}

// Bildirim türü → tercih sütunu. Listede olmayan türler (yönetim bildirimleri) her zaman gider.
const TERCIH: Record<string, string> = {
  salute: 'selam', comment: 'yorum', comment_reply: 'yorum', mention: 'bahsetme',
  ride_request: 'surus', ride_accepted: 'surus', ride_declined: 'surus', ride_cancelled: 'surus', ride_updated: 'surus', ride_reminder: 'surus', ride_feedback: 'surus', ride_weather: 'surus',
  follow_post: 'takip', new_follower: 'takip', invite_joined: 'takip', new_ride: 'yeni_surus', daily_weather: 'sabah_hava',
  // Grup bildirimleri; yetkililere giden başvuru bildirimi (group_application) her zaman gider.
  group_approved: 'grup', group_rejected: 'grup', group_change_result: 'grup', group_join_request: 'grup', group_join_accepted: 'grup',
  group_join_declined: 'grup', group_removed: 'grup', group_role: 'grup', group_transfer: 'grup', group_closed: 'grup',
};

async function uygulamaBildirimi(record: Kayit) {
  const sutun = TERCIH[record.type];
  if (sutun) {
    const { data: tercih } = await db.from('bildirim_tercihleri').select('*').eq('user_id', record.user_id).maybeSingle();
    if (tercih && tercih[sutun] === false) return { gonderilen: 0, temizlenen: 0 };
  }
  const [{ data: jetonlar }, aktor] = await Promise.all([
    db.from('push_tokens').select('token').eq('user_id', record.user_id),
    record.actor_id ? db.from('profiles').select('display_name, username').eq('id', record.actor_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!jetonlar?.length) return { gonderilen: 0, temizlenen: 0 };

  const ad = aktor.data?.display_name ?? aktor.data?.username ?? 'Bir sürücü';
  const { baslik, icerik } = metin(record.type, ad, record.body, record.title);
  const mesajlar = jetonlar.map((j) => ({
    to: j.token, title: baslik, body: icerik, sound: 'default', channelId: 'default',
    data: { bildirimId: record.id, tur: record.type, postId: record.post_id, aktorId: record.actor_id, grupId: record.group_id ?? null },
  }));
  return gonder(mesajlar, jetonlar);
}

Deno.serve(async (req) => {
  const sir = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (sir && req.headers.get('Authorization') !== `Bearer ${sir}`) return new Response('yetkisiz', { status: 401 });

  const { type, table, record } = (await req.json()) as Webhook;
  if (!record) return new Response('kayıt yok', { status: 400 });
  // Mesaj güncellemeleri (düzenleme, silme, tepki) bildirim üretmez; webhook yanlışlıkla Update'e açılsa bile.
  if (type && type !== 'INSERT') return new Response('atlandı');

  let sonuc;
  if (table === 'chat_messages') {
    if (!record.room_id || !record.sender_id) return new Response('eksik mesaj', { status: 400 });
    sonuc = await sohbetMesaji(record as Mesaj);
  } else {
    if (!record.user_id) return new Response('kayıt yok', { status: 400 });
    sonuc = await uygulamaBildirimi(record as Kayit);
  }
  return new Response(JSON.stringify(sonuc), { headers: { 'Content-Type': 'application/json' } });
});
