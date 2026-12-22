-- Yorumlara fotoğraf; Sohbet ve Teknik gönderilerine ve mesajlara kısa video (en çok 15 saniye).
--  * Yer kaplamasın: mesaj videosu 30, gönderi videosu 90 gün sonra silinir (gönderi, kapak fotoğrafı ve yorumlar kalır).
--  * Depo dolmasın: kişi başına günlük sınır ve toplam alan sınırı vardır; ayarlar public.video_ayari tablosundadır.
--    Örnek: video yüklemeyi geçici kapatmak için   update public.video_ayari set acik = false;
--    Pro plana geçince                              update public.video_ayari set alan_siniri_mb = 50000;
-- Önce 20261223000001_temizlik_canli_yas_duzenle.sql çalıştırılmış olmalı. Birden çok kez çalıştırılabilir.
--
-- Dosya adları: video "X.mp4" ise kapağı "X.jpg", otomatik denetimin baktığı kareler "X-k1.jpg", "X-k2.jpg", "X-k3.jpg".
-- Gönderi videosunun kapağı ayrıca normal gönderi fotoğrafıdır (photo_path); eski sürümler videoyu fotoğraf olarak görür.

do $$ begin
  if to_regclass('public.silinecek_dosyalar') is null then
    raise exception 'Önce 20261223000001_temizlik_canli_yas_duzenle.sql dosyasını çalıştır.';
  end if;
end $$;

-- ───────────────────────── Sütunlar ─────────────────────────

alter table public.post_comments add column if not exists photo_path text;
alter table public.post_comments drop constraint if exists post_comments_photo_check;
alter table public.post_comments add constraint post_comments_photo_check check (photo_path ~ '^[A-Za-z0-9._-]{5,200}$');

-- Süresi dolan videoda video_path boşalır, video_sure_ms kalır (uygulama "Videonun süresi doldu" yazar).
alter table public.posts add column if not exists video_path text;
alter table public.posts add column if not exists video_sure_ms integer;
alter table public.posts drop constraint if exists posts_video_check;
alter table public.posts add constraint posts_video_check check (
  (video_path is null or (video_sure_ms is not null and video_path ~ '^[A-Za-z0-9_-]{5,200}\.mp4$'))
  and (video_sure_ms is null or (video_sure_ms between 500 and 16500 and category in ('geyik', 'teknik') and cardinality(photo_paths) <= 1))
);

alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('text', 'image', 'location', 'system', 'audio', 'video'));
alter table public.chat_messages drop constraint if exists chat_messages_icerik_check;
alter table public.chat_messages add constraint chat_messages_icerik_check check (
  char_length(body) <= 1000 and (
    (kind = 'text' and char_length(body) >= 1)
    or (kind = 'image' and (media_path is not null or tek_sefer))
    or (kind = 'location' and lat is not null and lng is not null)
    or (kind = 'system' and char_length(body) >= 1)
    or (kind = 'audio' and media_path is not null and sure_ms between 500 and 130000 and coalesce(cardinality(dalga), 0) <= 64)
    or (kind = 'video' and sure_ms between 500 and 16500)
  )
);

create index if not exists posts_video_idx on public.posts (video_path) where video_path is not null;
create index if not exists chat_messages_video_idx on public.chat_messages (created_at) where kind = 'video' and media_path is not null;
create index if not exists post_comments_photo_idx on public.post_comments (photo_path) where photo_path is not null;

alter table public.auto_moderation_log drop constraint if exists auto_moderation_log_kind_check;
alter table public.auto_moderation_log add constraint auto_moderation_log_kind_check
  check (kind in ('post_photo', 'chat_photo', 'group_photo', 'comment_photo', 'post_video', 'chat_video'));

-- ───────────────────────── Ayar ve yükleme sınırı ─────────────────────────

create table if not exists public.video_ayari (
  tek boolean primary key default true check (tek),
  acik boolean not null default true,
  gunluk_sinir integer not null default 20,
  -- Ücretsiz planda depo 1 GB; bu eşikten sonra yeni video alınmaz, fotoğraf ve ses için yer kalır.
  alan_siniri_mb integer not null default 800,
  sohbet_gun integer not null default 30 check (sohbet_gun > 0),
  gonderi_gun integer not null default 90 check (gonderi_gun > 0)
);
insert into public.video_ayari (tek) values (true) on conflict (tek) do nothing;
alter table public.video_ayari enable row level security;
revoke all on public.video_ayari from anon, authenticated;

-- Şu an video yükleyebilir miyim: 'tamam', 'kapali', 'gunluk' (günlük sınır), 'dolu' (depo), 'kisitli'.
create or replace function public.video_durumu() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.video_ayari;
begin
  if v_uid is null then return 'kapali'; end if;
  select * into v from public.video_ayari limit 1;
  if not found or not v.acik then return 'kapali'; end if;
  if public.is_restricted() then return 'kisitli'; end if;
  if (select count(*) from storage.objects o
      where o.bucket_id in ('post-videos', 'chat-media') and o.name like '%.mp4' and o.owner_id = v_uid::text
        and o.created_at > now() - interval '24 hours') >= v.gunluk_sinir then
    return 'gunluk';
  end if;
  if (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o) >= v.alan_siniri_mb::bigint * 1048576 then
    return 'dolu';
  end if;
  return 'tamam';
end $$;

-- ───────────────────────── Depo ─────────────────────────

-- Gönderi videoları herkese açık kovada, rastgele adla durur (anonim gönderide yazar belli olmasın diye adda kimlik yok).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-videos', 'post-videos', true, 10485760, array['video/mp4', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
update storage.buckets set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'video/mp4']
  where id = 'chat-media';

drop policy if exists post_videos_giris_yapan_yukler on storage.objects;
create policy post_videos_giris_yapan_yukler on storage.objects for insert to authenticated
  with check (bucket_id = 'post-videos' and (name ~ '-k[1-3]\.jpg$' or (name ~ '\.mp4$' and (select public.video_durumu()) = 'tamam')));

drop policy if exists chat_media_kendi_yukler on storage.objects;
create policy chat_media_kendi_yukler on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (name !~* '\.mp4$' or (select public.video_durumu()) = 'tamam'));

-- Odadaki üye videonun kapağını da okuyabilir (kapağın yolu mesajda ayrıca yazmaz).
drop policy if exists chat_media_uye_okur on storage.objects;
create policy chat_media_uye_okur on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.chat_messages m
        join public.chat_members cm on cm.room_id = m.room_id
        where m.media_path in (storage.objects.name, regexp_replace(storage.objects.name, '\.jpg$', '.mp4')) and cm.user_id = (select auth.uid())
      )
    )
  );

-- ───────────────────────── Dosya temizliği ─────────────────────────

create or replace function public._dosya_kullaniliyor(p_kova text, p_yol text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kova
    when 'post-photos' then exists (select 1 from public.posts where photo_path = p_yol or p_yol = any (photo_paths))
      or exists (select 1 from public.post_comments where photo_path = p_yol)
    when 'post-videos' then exists (select 1 from public.posts where video_path = regexp_replace(p_yol, '(-k[1-3])?\.jpg$', '.mp4'))
    when 'motor-photos' then exists (select 1 from public.motorcycle_photos where path = p_yol)
    when 'avatars' then exists (select 1 from public.profiles where avatar_path = p_yol)
      or exists (select 1 from public.groups where photo_path = p_yol)
      or exists (select 1 from public.chat_rooms where photo_path = p_yol)
    when 'chat-media' then exists (select 1 from public.chat_messages where media_path in (p_yol, regexp_replace(p_yol, '(-k[1-3])?\.jpg$', '.mp4')))
    else true
  end;
$$;

-- Satır silinince ya da dosyası değişince eski dosyayı kuyruğa alır; videoda kapağı ve denetim karelerini de.
create or replace function public.dosya_birakildi() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_eski jsonb := to_jsonb(old);
  v_yeni jsonb := '{}'::jsonb;
  v_deger jsonb;
begin
  if tg_op = 'UPDATE' then v_yeni := to_jsonb(new); end if;
  for i in 1 .. tg_nargs - 1 loop
    v_deger := v_eski -> tg_argv[i];
    if jsonb_typeof(v_deger) = 'string' then v_deger := jsonb_build_array(v_deger); end if;
    if jsonb_typeof(v_deger) is distinct from 'array' then continue; end if;
    insert into public.silinecek_dosyalar (kova, yol)
    select distinct tg_argv[0], case when e.ek = '' then x.yol else regexp_replace(x.yol, '\.mp4$', e.ek) end
    from jsonb_array_elements_text(v_deger) as x(yol)
    cross join (values (''), ('.jpg'), ('-k1.jpg'), ('-k2.jpg'), ('-k3.jpg')) as e(ek)
    where x.yol <> '' and x.yol not like 'http%' and not coalesce((v_yeni -> tg_argv[i]) ? x.yol, false)
      and (e.ek = '' or x.yol like '%.mp4')
    on conflict (kova, yol) do update set eklendi = now();
  end loop;
  return null;
exception when others then
  raise warning 'dosya kuyruğu: %', sqlerrm;
  return null;
end $$;

drop trigger if exists posts_video_sil on public.posts;
create trigger posts_video_sil after delete on public.posts
  for each row when (old.video_path is not null) execute function public.dosya_birakildi('post-videos', 'video_path');
drop trigger if exists posts_video_degisti on public.posts;
create trigger posts_video_degisti after update of video_path on public.posts
  for each row when (old.video_path is not null and old.video_path is distinct from new.video_path) execute function public.dosya_birakildi('post-videos', 'video_path');

drop trigger if exists post_comments_dosya_sil on public.post_comments;
create trigger post_comments_dosya_sil after delete on public.post_comments
  for each row when (old.photo_path is not null) execute function public.dosya_birakildi('post-photos', 'photo_path');
drop trigger if exists post_comments_dosya_degisti on public.post_comments;
create trigger post_comments_dosya_degisti after update of photo_path on public.post_comments
  for each row when (old.photo_path is not null and old.photo_path is distinct from new.photo_path) execute function public.dosya_birakildi('post-photos', 'photo_path');

-- Her gece: süresi dolan videolar bırakılır, gönderilememiş (sahipsiz) videolar kuyruğa alınır.
-- Asıl silmeyi foto-moderasyon (her yeni gönderide) ve sabah-hava (her sabah) yapar.
create or replace function public.video_temizlik() returns void
language plpgsql security definer set search_path = '' as $$
declare v public.video_ayari;
begin
  select * into v from public.video_ayari limit 1;
  if not found then return; end if;
  update public.chat_messages set media_path = null
    where kind = 'video' and media_path is not null and created_at < now() - make_interval(days => v.sohbet_gun);
  update public.posts set video_path = null
    where video_path is not null and created_at < now() - make_interval(days => v.gonderi_gun);
  insert into public.silinecek_dosyalar (kova, yol)
  select o.bucket_id, o.name from storage.objects o
  where (o.bucket_id = 'post-videos' or (o.bucket_id = 'chat-media' and o.name ~ '(\.mp4|-k[1-3]\.jpg)$'))
    and o.created_at < now() - interval '1 day' and not public._dosya_kullaniliyor(o.bucket_id, o.name)
  on conflict (kova, yol) do nothing;
end $$;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule('video-temizlik') where exists (select 1 from cron.job where jobname = 'video-temizlik');
  perform cron.schedule('video-temizlik', '23 3 * * *', 'select public.video_temizlik()');
exception when others then
  raise notice 'pg_cron kurulamadı (%). Panel → Database → Extensions bölümünden pg_cron''u açıp bu bloğu yeniden çalıştırın.', sqlerrm;
end $$;

-- ───────────────────────── Mesaj eklenirken (video eklendi) ─────────────────────────

create or replace function public.sohbet_mesaji_hazirla() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_oda text;
  v_yanit public.chat_messages;
begin
  new.tepkiler := '{}'::jsonb;
  new.acan_sayisi := 0;
  new.edited_at := null;
  new.deleted_at := null;
  new.deleted_by := null;
  new.bahsedilenler := '{}';
  new.herkes := false;
  if (select auth.uid()) is not null then new.created_at := now(); end if;
  if new.kind not in ('audio', 'video') then new.sure_ms := null; end if;
  if new.kind <> 'audio' then new.dalga := null; end if;
  if new.kind = 'system' then new.reply_to := null; new.tek_sefer := false; return new; end if;

  -- Medya yalnız gönderenin kendi klasöründen eklenir.
  if new.media_path is not null and split_part(new.media_path, '/', 1) <> new.sender_id::text then
    raise exception 'gecersiz dosya' using errcode = '22023';
  end if;
  if new.kind = 'audio' then new.body := ''; end if;
  if new.kind = 'video' then
    if new.media_path is null or new.media_path not like '%.mp4' then raise exception 'gecersiz video' using errcode = '22023'; end if;
    new.body := 'Video'; -- eski sürümlerin sohbet listesinde görünür
  end if;

  if new.tek_sefer then
    if new.kind <> 'image' or new.media_path is null then raise exception 'gecersiz tek seferlik foto' using errcode = '22023'; end if;
    insert into public.anlik_fotolar (message_id, room_id, sender_id, path) values (new.id, new.room_id, new.sender_id, new.media_path);
    new.media_path := null;
    new.body := 'Tek seferlik fotoğraf';
  end if;

  select kind into v_oda from public.chat_rooms where id = new.room_id;

  if new.reply_to is not null then
    select * into v_yanit from public.chat_messages where id = new.reply_to and room_id = new.room_id and kind <> 'system';
    if not found then
      new.reply_to := null;
    elsif v_oda <> 'dm' and v_yanit.sender_id <> new.sender_id then
      new.bahsedilenler := array[v_yanit.sender_id];
    end if;
  end if;

  if v_oda <> 'dm' and new.kind = 'text' and position('@' in new.body) > 0 then
    if new.body ~* '(^|[^[:alnum:]_@./])@herkes($|[^[:alnum:]_])' and public._oda_yoneticisi(new.room_id, new.sender_id) then
      if (select count(*) from public.chat_messages m where m.room_id = new.room_id and m.herkes and m.created_at > now() - interval '24 hours') >= 3 then
        raise exception 'HERKES_SINIRI' using errcode = 'P0001', hint = '@herkes bir sohbette günde en çok 3 kez kullanılabilir.';
      end if;
      new.herkes := true;
    end if;
    new.bahsedilenler := new.bahsedilenler || public._bahsedilenler(new.body);
  end if;
  if cardinality(new.bahsedilenler) > 0 then
    -- Yalnız odadaki kişiler; kendisi ve engelli olanlar hariç.
    select coalesce(array_agg(cm.user_id), '{}') into new.bahsedilenler
    from public.chat_members cm
    where cm.room_id = new.room_id and cm.user_id = any (new.bahsedilenler) and cm.user_id <> new.sender_id
      and not public._engelli_mi(cm.user_id, new.sender_id);
  end if;
  return new;
end $$;

create or replace function public._mesaj_sikayet_ozeti(p_tur text, p_govde text, p_tek boolean) returns text
language sql immutable set search_path = '' as $$
  select case when p_tur = 'audio' then 'Sesli mesaj'
              when p_tur = 'video' then 'Video'
              when p_tur = 'image' and p_tek then 'Tek seferlik fotoğraf'
              when p_tur = 'image' then 'Fotoğraf'
              when p_tur = 'location' then 'Konum: ' || coalesce(p_govde, '')
              else coalesce(nullif(p_govde, ''), 'Boş mesaj') end;
$$;

-- ───────────────────────── Akış görünümü: sonuna video eklendi ─────────────────────────

create or replace view public.feed_posts as
select
  p.id, p.category, p.body, p.place, p.lat, p.lng, p.has_photo, p.is_anonymous, p.created_at,
  case when p.is_anonymous then null else pr.username end as author_username,
  case when p.is_anonymous then null else pr.display_name end as author_name,
  case when p.is_anonymous then null
       else coalesce(
         (select m2.brand || ' ' || m2.model from public.motorcycles m2 where m2.id = p.motorcycle_id),
         (select m3.brand || ' ' || m3.model from public.motorcycles m3 where m3.owner_id = p.author_id order by m3.created_at limit 1)
       ) end as motorcycle,
  (select count(*) from public.post_salutes s where s.post_id = p.id) as salute_count,
  (select count(*) from (
     select r.user_id from public.post_rsvps r where r.post_id = p.id
     union
     select q.user_id from public.ride_requests q where q.post_id = p.id and q.status = 'accepted'
   ) katilan) as rsvp_count,
  (select count(*) from public.post_comments c where c.post_id = p.id) as comment_count,
  exists (select 1 from public.post_salutes s where s.post_id = p.id and s.user_id = (select auth.uid())) as saluted,
  exists (select 1 from public.post_rsvps r where r.post_id = p.id and r.user_id = (select auth.uid())) as rsvped,
  (p.author_id = (select auth.uid())) as is_mine,
  p.photo_path,
  p.city,
  case when p.is_anonymous then null else p.author_id end as author_id,
  case when p.is_anonymous then null else pr.avatar_path end as author_avatar,
  p.ride_type,
  p.starts_at,
  p.photo_paths,
  p.warning_type,
  p.yolcu_turu,
  (p.category = 'yolcu' and exists (select 1 from public.ride_requests q where q.post_id = p.id and q.status = 'accepted')) as yolcu_eslesti,
  p.edited_at,
  p.video_path,
  p.video_sure_ms
from public.posts p
join public.profiles pr on pr.id = p.author_id
where p.removed_at is null
  and not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
       or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
  );

-- ───────────────────────── Yönetim paneli ─────────────────────────

drop function if exists public.admin_post_comments(uuid);
create function public.admin_post_comments(p_post uuid)
returns table (id uuid, author_id uuid, author_username text, author_name text, body text, created_at timestamptz, photo_path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return query
  select c.id, c.author_id, pr.username, pr.display_name, c.body, c.created_at, c.photo_path
  from public.post_comments c join public.profiles pr on pr.id = c.author_id
  where c.post_id = p_post order by c.created_at;
end $$;

-- Gönderinin videosu (kaldırılmış gönderide de; inceleme için).
create or replace function public.admin_gonderi_videosu(p_post uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return (select p.video_path from public.posts p where p.id = p_post);
end $$;

-- ───────────────────────── Otomatik denetim: yorum fotoğrafı ─────────────────────────

-- Gönderi ve mesaj için kurulu olan webhook'un aynısı (adres ve gizli başlık veritabanı içinde kopyalanır, ekrana yazılmaz).
do $$
declare v_islev text;
begin
  select substring(pg_get_triggerdef(t.oid) from 'EXECUTE FUNCTION .*$') into v_islev
  from pg_trigger t join pg_proc p on p.oid = t.tgfoid
  where not t.tgisinternal and p.proname = 'http_request'
    and t.tgrelid in ('public.posts'::regclass, 'public.chat_messages'::regclass)
    and pg_get_triggerdef(t.oid) like '%/foto-moderasyon%'
  order by (t.tgrelid = 'public.posts'::regclass) desc limit 1;
  if v_islev is null then return; end if;
  drop trigger if exists foto_moderasyon_yorum on public.post_comments;
  execute 'create trigger foto_moderasyon_yorum after insert on public.post_comments for each row when (new.photo_path is not null) ' || v_islev;
exception when others then
  raise notice 'Yorum fotoğrafı denetimi kurulamadı: %', sqlerrm;
end $$;

-- ───────────────────────── Yetkiler ─────────────────────────

do $$
declare f text;
begin
  foreach f in array array['_dosya_kullaniliyor(text, text)', 'dosya_birakildi()', 'video_temizlik()', 'sohbet_mesaji_hazirla()', '_mesaj_sikayet_ozeti(text, text, boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['video_durumu()', 'admin_post_comments(uuid)', 'admin_gonderi_videosu(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Sonuç: üç satırda da "tamam" yazmalı.
select 'Yorum fotoğrafı ve video' as bolum, case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'feed_posts' and column_name = 'video_path')
    and exists (select 1 from storage.buckets where id = 'post-videos') then 'tamam' else 'EKSİK' end as durum
union all
select 'Eski videoların silinmesi', case when exists (select 1 from pg_extension where extname = 'pg_cron') then 'tamam' else 'EKSİK (pg_cron kapalı)' end
union all
select 'Yorum fotoğrafı denetimi', case when exists (select 1 from pg_trigger where tgname = 'foto_moderasyon_yorum' and tgrelid = 'public.post_comments'::regclass) then 'tamam' else 'EKSİK' end;
