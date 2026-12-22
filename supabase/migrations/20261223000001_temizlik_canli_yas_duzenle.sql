-- Reklam öncesi düzeltmeler:
--  1) Silinen gönderi, hesap, motor ve mesajların dosyaları da depodan silinir (kuyruk; işi foto-moderasyon ve sabah-hava yapar)
--  2) Yeni gönderi ve yol uyarıları açık uygulamalara canlı düşer (Realtime yayını; içerik değil yalnız kimlik gider)
--  3) 18 yaş onayı (doğum tarihi istenmez, yalnız onay zamanı saklanır)
--  4) Gönderi düzenleme: yazı ilk 24 saat; planlı sürüş ve artçı ilanında başlangıca kadar yazı, saat ve yer
-- Önce 20261222000001_mesajlasma.sql çalıştırılmış olmalı. Birden çok kez çalıştırılabilir.

-- ───────────────────────── 1) Dosya temizliği ─────────────────────────

create table if not exists public.silinecek_dosyalar (
  id bigint generated always as identity primary key,
  kova text not null,
  yol text not null,
  eklendi timestamptz not null default now(),
  unique (kova, yol)
);
alter table public.silinecek_dosyalar enable row level security;
revoke all on public.silinecek_dosyalar from anon, authenticated;

create index if not exists chat_messages_media_idx on public.chat_messages (media_path) where media_path is not null;

-- Bu dosyayı hâlâ kullanan bir kayıt var mı? Aynı fotoğraf hem grupta hem grup sohbetinde durabilir.
create or replace function public._dosya_kullaniliyor(p_kova text, p_yol text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kova
    when 'post-photos' then exists (select 1 from public.posts where photo_path = p_yol or p_yol = any (photo_paths))
    when 'motor-photos' then exists (select 1 from public.motorcycle_photos where path = p_yol)
    when 'avatars' then exists (select 1 from public.profiles where avatar_path = p_yol)
      or exists (select 1 from public.groups where photo_path = p_yol)
      or exists (select 1 from public.chat_rooms where photo_path = p_yol)
    when 'chat-media' then exists (select 1 from public.chat_messages where media_path = p_yol)
    else true
  end;
$$;

-- Satır silinince ya da dosyası değişince eski dosyayı kuyruğa alır. Argümanlar: kova, dosya yolunu tutan sütun(lar).
-- Hata olursa asıl işlem (gönderi/hesap silme) durmaz.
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
    select distinct tg_argv[0], x from jsonb_array_elements_text(v_deger) as x
    where x <> '' and x not like 'http%' and not coalesce((v_yeni -> tg_argv[i]) ? x, false)
    on conflict (kova, yol) do update set eklendi = now();
  end loop;
  return null;
exception when others then
  raise warning 'dosya kuyruğu: %', sqlerrm;
  return null;
end $$;

drop trigger if exists posts_dosya_sil on public.posts;
create trigger posts_dosya_sil after delete on public.posts
  for each row when (old.photo_path is not null or cardinality(old.photo_paths) > 0) execute function public.dosya_birakildi('post-photos', 'photo_path', 'photo_paths');
drop trigger if exists posts_dosya_degisti on public.posts;
create trigger posts_dosya_degisti after update of photo_path, photo_paths on public.posts
  for each row when (old.photo_path is distinct from new.photo_path or old.photo_paths is distinct from new.photo_paths) execute function public.dosya_birakildi('post-photos', 'photo_path', 'photo_paths');

drop trigger if exists motor_foto_dosya_sil on public.motorcycle_photos;
create trigger motor_foto_dosya_sil after delete on public.motorcycle_photos
  for each row execute function public.dosya_birakildi('motor-photos', 'path');

drop trigger if exists profiles_dosya_sil on public.profiles;
create trigger profiles_dosya_sil after delete on public.profiles
  for each row when (old.avatar_path is not null) execute function public.dosya_birakildi('avatars', 'avatar_path');
drop trigger if exists profiles_dosya_degisti on public.profiles;
create trigger profiles_dosya_degisti after update of avatar_path on public.profiles
  for each row when (old.avatar_path is not null and old.avatar_path is distinct from new.avatar_path) execute function public.dosya_birakildi('avatars', 'avatar_path');

drop trigger if exists chat_rooms_dosya_sil on public.chat_rooms;
create trigger chat_rooms_dosya_sil after delete on public.chat_rooms
  for each row when (old.photo_path is not null) execute function public.dosya_birakildi('avatars', 'photo_path');
drop trigger if exists chat_rooms_dosya_degisti on public.chat_rooms;
create trigger chat_rooms_dosya_degisti after update of photo_path on public.chat_rooms
  for each row when (old.photo_path is not null and old.photo_path is distinct from new.photo_path) execute function public.dosya_birakildi('avatars', 'photo_path');

drop trigger if exists groups_dosya_sil on public.groups;
create trigger groups_dosya_sil after delete on public.groups
  for each row when (old.photo_path is not null) execute function public.dosya_birakildi('avatars', 'photo_path');
drop trigger if exists groups_dosya_degisti on public.groups;
create trigger groups_dosya_degisti after update of photo_path on public.groups
  for each row when (old.photo_path is not null and old.photo_path is distinct from new.photo_path) execute function public.dosya_birakildi('avatars', 'photo_path');

drop trigger if exists chat_messages_dosya_sil on public.chat_messages;
create trigger chat_messages_dosya_sil after delete on public.chat_messages
  for each row when (old.media_path is not null) execute function public.dosya_birakildi('chat-media', 'media_path');
drop trigger if exists chat_messages_dosya_degisti on public.chat_messages;
create trigger chat_messages_dosya_degisti after update of media_path on public.chat_messages
  for each row when (old.media_path is not null and old.media_path is distinct from new.media_path) execute function public.dosya_birakildi('chat-media', 'media_path');

-- Silinmeye hazır dosyalar. Yeniden kullanılan dosya kuyruktan düşer; şikâyeti incelenen (ya da son 2 saatte
-- sonuçlanıp geri alınabilecek) mesajın dosyası bekletilir.
create or replace function public.silinecek_dosyalar_al(p_limit integer default 200) returns table (id bigint, kova text, yol text)
language plpgsql security definer set search_path = '' as $$
declare
  v_adet integer := greatest(least(p_limit, 1000), 1);
begin
  delete from public.silinecek_dosyalar d
  using (select k.id from public.silinecek_dosyalar k where k.eklendi < now() - interval '1 minute' order by k.id limit v_adet) aday
  where d.id = aday.id and public._dosya_kullaniliyor(d.kova, d.yol);
  return query
    select d.id, d.kova, d.yol from public.silinecek_dosyalar d
    where d.eklendi < now() - interval '1 minute'
      -- Yukarıdaki elemeye girmeyen satır da silinmeden önce mutlaka denetlenir.
      and not public._dosya_kullaniliyor(d.kova, d.yol)
      and not exists (
        select 1 from public.message_reports r
        where d.kova = 'chat-media' and r.media_path = d.yol and (r.status = 'open' or r.handled_at > now() - interval '2 hours')
      )
    order by d.id
    limit v_adet;
end $$;

create or replace function public.silinecek_dosyalar_bitti(p_idler bigint[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.silinecek_dosyalar where id = any (p_idler);
$$;

-- ───────────────────────── 2) Canlı akış ─────────────────────────

alter table public.posts add column if not exists edited_at timestamptz;
-- Sürüşün saati ya da yeri kaç kez değişti (katılanlara bildirim yağmasın diye en çok 5).
alter table public.posts add column if not exists plan_degisim smallint not null default 0;

-- Yalnız giriş yapmış kullanıcılar dinleyebilir; kimse istemciden yayın yapamaz (ekleme izni verilmez).
-- Yayında gönderinin yalnız kimliği ve türü bulunur; içerik feed_posts üzerinden, engelleme kurallarıyla okunur.
create or replace function public.akis_yayinla() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform realtime.send(jsonb_build_object('gonderi', new.id, 'kategori', new.category), 'yeni', 'akis', true);
  else
    perform realtime.send(jsonb_build_object('gonderi', new.id), 'degisti', 'akis', true);
  end if;
  return null;
exception when others then
  raise warning 'akış yayını: %', sqlerrm;
  return null; -- yayın olmazsa gönderi yine paylaşılır
end $$;
drop trigger if exists posts_akis_yeni on public.posts;
create trigger posts_akis_yeni after insert on public.posts
  for each row when (new.removed_at is null) execute function public.akis_yayinla();
drop trigger if exists posts_akis_degisti on public.posts;
create trigger posts_akis_degisti after update of edited_at, removed_at on public.posts
  for each row when (old.edited_at is distinct from new.edited_at or old.removed_at is distinct from new.removed_at) execute function public.akis_yayinla();

do $$ begin
  drop policy if exists akis_dinler on realtime.messages;
  create policy akis_dinler on realtime.messages for select to authenticated
    using ((select realtime.topic()) = 'akis' and extension = 'broadcast');
exception when others then
  raise warning 'akış dinleme izni: %', sqlerrm;
end $$;

-- ───────────────────────── 3) 18 yaş onayı ─────────────────────────

create table if not exists public.yas_onaylari (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  onay_at timestamptz not null default now()
);
alter table public.yas_onaylari enable row level security;
revoke all on public.yas_onaylari from anon, authenticated;
grant select on public.yas_onaylari to authenticated;
drop policy if exists yas_onayi_kendi_okur on public.yas_onaylari;
create policy yas_onayi_kendi_okur on public.yas_onaylari for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.yas_onayla() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  insert into public.yas_onaylari (user_id) values ((select auth.uid())) on conflict (user_id) do nothing;
end $$;

-- ───────────────────────── 4) Gönderi düzenleme ─────────────────────────

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
  'warning', 'post_removed', 'account_suspended', 'account_banned', 'ride_cancelled', 'ride_reminder', 'ride_feedback',
  'new_ride', 'ride_weather', 'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed', 'announcement', 'daily_weather',
  'group_application', 'group_approved', 'group_rejected', 'group_change_result', 'group_join_request', 'group_join_accepted',
  'group_join_declined', 'group_removed', 'group_role', 'group_transfer', 'group_closed', 'mention', 'ride_updated', 'invite_joined'
));

-- Düzenlenen metin de küfür süzgecinden geçer.
drop trigger if exists posts_moderasyon_duzenle on public.posts;
create trigger posts_moderasyon_duzenle before update of body, place on public.posts
  for each row when (new.body is distinct from old.body or new.place is distinct from old.place)
  execute function public.moderasyon_metin_kontrol();

-- "24 Aralık Perşembe 14:00" (Türkiye saati)
create or replace function public._tarih_yazi(p timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(t, 'FMDD') || ' '
    || (array['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'])[extract(month from t)::int] || ' '
    || (array['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'])[extract(dow from t)::int + 1] || ' '
    || to_char(t, 'HH24:MI')
  from (select p at time zone 'Europe/Istanbul' as t) x;
$$;

-- p_baslangic ve p_enlem/p_boylam boşsa o alan değişmez. Yazan dışında kimse düzenleyemez; açık şikâyeti olan gönderi
-- inceleme bitene kadar değişmez. Saat ya da yer değişince istek gönderenlere bildirim gider, sohbete bilgi satırı düşer.
create or replace function public.gonderi_duzenle(
  p_id uuid, p_metin text, p_baslangic timestamptz default null,
  p_yer text default null, p_enlem double precision default null, p_boylam double precision default null, p_sehir text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.posts;
  v_metin text := btrim(coalesce(p_metin, ''));
  v_yer text := nullif(btrim(coalesce(p_yer, '')), '');
  v_plan boolean;
  v_saat_degisti boolean;
  v_yer_degisti boolean;
  v_bilgi text;
  v_oda uuid;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  if char_length(v_metin) < 1 or char_length(v_metin) > 280 then raise exception 'gecersiz metin' using errcode = '22023'; end if;
  if public.is_restricted() then raise exception 'kisitli' using errcode = '42501'; end if;

  select * into v from public.posts where id = p_id and author_id = v_uid for update;
  if not found or v.removed_at is not null then raise exception 'gonderi yok' using errcode = 'P0002'; end if;
  if exists (select 1 from public.post_reports where post_id = p_id and status = 'open') then
    raise exception 'DUZENLEME_KAPALI' using errcode = 'P0001';
  end if;

  v_plan := v.category in ('surus', 'yolcu') and v.ride_type = 'planned' and v.starts_at > now();
  if not v_plan and v.created_at <= now() - interval '24 hours' then
    raise exception 'DUZENLEME_SURESI' using errcode = 'P0001';
  end if;
  v_saat_degisti := p_baslangic is not null and p_baslangic is distinct from v.starts_at;
  v_yer_degisti := p_enlem is not null and p_boylam is not null and v_yer is not null
    and (p_enlem, p_boylam, v_yer) is distinct from (v.lat, v.lng, v.place);

  if v_saat_degisti or v_yer_degisti then
    if not v_plan then raise exception 'SURUS_BASLADI' using errcode = 'P0001'; end if;
    if v_saat_degisti and (p_baslangic < now() + interval '5 minutes' or p_baslangic > now() + interval '8 days') then
      raise exception 'gecersiz saat' using errcode = '22023';
    end if;
    if v_yer_degisti and (p_enlem not between -90 and 90 or p_boylam not between -180 and 180 or char_length(v_yer) > 200) then
      raise exception 'gecersiz yer' using errcode = '22023';
    end if;
    if v.plan_degisim >= 5 then raise exception 'PLAN_SINIRI' using errcode = 'P0001'; end if;
  elsif v_metin = v.body then
    return;
  end if;
  if v.edited_at > now() - interval '3 seconds' then raise exception 'cok hizli' using errcode = 'P0001'; end if;

  update public.posts set
    body = v_metin,
    edited_at = now(),
    starts_at = case when v_saat_degisti then p_baslangic else starts_at end,
    place = case when v_yer_degisti then v_yer else place end,
    lat = case when v_yer_degisti then p_enlem else lat end,
    lng = case when v_yer_degisti then p_boylam else lng end,
    city = case when v_yer_degisti then nullif(btrim(coalesce(p_sehir, '')), '') else city end,
    plan_degisim = plan_degisim + case when v_saat_degisti or v_yer_degisti then 1 else 0 end
  where id = p_id;

  if not (v_saat_degisti or v_yer_degisti) then return; end if;

  -- Eski saate göre gönderilmiş hatırlatma ve hava uyarısı geçersiz; yenisi zamanı gelince yeniden gider.
  delete from public.notifications where post_id = p_id and type in ('ride_reminder', 'ride_weather');

  v_bilgi := concat_ws(' ',
    case when v_saat_degisti then 'Yeni saat: ' || public._tarih_yazi(p_baslangic) || '.' end,
    case when v_yer_degisti then 'Yeni buluşma yeri: ' || left(v_yer, 80) || '.' end);

  select id into v_oda from public.chat_rooms where post_id = p_id;
  if v_oda is not null then
    if v_yer_degisti then
      -- Sohbetin adı buluşma yerinden gelir.
      update public.chat_rooms set name = left(v_yer, 60) where id = v_oda and name = left(coalesce(nullif(v.place, ''), v.body), 60);
    end if;
    insert into public.chat_messages (room_id, sender_id, body, kind) values (v_oda, v_uid, v_bilgi, 'system');
  end if;

  delete from public.notifications where post_id = p_id and type = 'ride_updated';
  insert into public.notifications (user_id, type, actor_id, post_id, body, ilan_turu)
  select rr.user_id, 'ride_updated', case when v.is_anonymous then null else v_uid end, p_id, v_bilgi, v.yolcu_turu
  from public.ride_requests rr
  where rr.post_id = p_id and rr.status in ('accepted', 'pending') and rr.user_id <> v_uid;
end $$;

-- Akış görünümü: aynı tanım, sonuna edited_at eklendi.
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
  p.edited_at
from public.posts p
join public.profiles pr on pr.id = p.author_id
where p.removed_at is null
  and not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
       or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
  );

-- ───────────────────────── Yetkiler ─────────────────────────

do $$
declare f text;
begin
  foreach f in array array['_dosya_kullaniliyor(text, text)', 'dosya_birakildi()', 'silinecek_dosyalar_al(integer)', 'silinecek_dosyalar_bitti(bigint[])',
    'akis_yayinla()', '_tarih_yazi(timestamptz)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['yas_onayla()', 'gonderi_duzenle(uuid, text, timestamptz, text, double precision, double precision, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function public.silinecek_dosyalar_al(integer) to service_role;
grant execute on function public.silinecek_dosyalar_bitti(bigint[]) to service_role;

notify pgrst, 'reload schema';

-- Sonuç: üç satırda da "tamam" yazmalı.
select 'Dosya temizliği' as bolum, case when to_regclass('public.silinecek_dosyalar') is not null then 'tamam' else 'EKSİK' end as durum
union all
select 'Canlı akış', case when to_regprocedure('realtime.send(jsonb, text, text, boolean)') is not null
    and exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'akis_dinler') then 'tamam' else 'EKSİK' end
union all
select 'Düzenleme ve yaş onayı', case when to_regclass('public.yas_onaylari') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'feed_posts' and column_name = 'edited_at') then 'tamam' else 'EKSİK' end;
