-- Yolcu ilanı yaşam döngüsü: tek kişi kabul, bildirim metni, hatırlatma, iptal, geri bildirim (iki yönlü), lig puanı.
-- Önce 20261125000001 ve 20261125000002 çalıştırılmış olmalı.

-- ───────────────────────── 1) Bildirimde ilan türü ─────────────────────────
-- 'al' = ilan sahibi motorcu (yolcu arıyor), 'ol' = ilan sahibi yolcu (sürücü arıyor). Uygulama metni buna göre yazar.
alter table public.notifications add column ilan_turu text check (ilan_turu in ('al', 'ol'));

create or replace function public.bildirim_istek() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid; v_tur text;
begin
  select author_id, yolcu_turu into v_sahip, v_tur from public.posts where id = new.post_id;
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, type, actor_id, post_id, ilan_turu) values (v_sahip, 'ride_request', new.user_id, new.post_id, v_tur)
      on conflict (user_id, type, actor_id, post_id) where type in ('salute', 'ride_request', 'ride_accepted', 'ride_declined')
      do update set read_at = null, created_at = now(), ilan_turu = excluded.ilan_turu;
  elsif new.status <> old.status and new.status in ('accepted', 'declined') then
    insert into public.notifications (user_id, type, actor_id, post_id, ilan_turu)
      values (new.user_id, case when new.status = 'accepted' then 'ride_accepted' else 'ride_declined' end, v_sahip, new.post_id, v_tur)
      on conflict (user_id, type, actor_id, post_id) where type in ('salute', 'ride_request', 'ride_accepted', 'ride_declined')
      do update set read_at = null, created_at = now(), ilan_turu = excluded.ilan_turu;
  end if;
  return new;
end $$;

-- ───────────────────────── 2) Yolcu ilanında tek kişi kabul ─────────────────────────
-- Çok kişi başvurabilir; sahibi yalnız birini kabul edebilir. Eşleşen ilana yeni istek gönderilemez.
create or replace function public.answer_ride_request(p_post uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_room uuid; v_kat public.post_category;
begin
  -- Aynı anda iki kabulün yarışmaması için ilan satırı kilitlenir.
  select category into v_kat from public.posts where id = p_post and author_id = (select auth.uid()) for update;
  if not found then
    raise exception 'yetkisiz';
  end if;
  if exists (select 1 from public.posts where id = p_post and coalesce(starts_at, created_at) <= now() - interval '12 hours') then
    raise exception 'surus sona erdi';
  end if;
  if p_accept and v_kat = 'yolcu' and exists (
    select 1 from public.ride_requests where post_id = p_post and status = 'accepted' and user_id <> p_user
  ) then
    raise exception 'yolcu secildi';
  end if;
  update public.ride_requests set status = case when p_accept then 'accepted' else 'declined' end
    where post_id = p_post and user_id = p_user and status = 'pending';
  if not found then return; end if;
  if p_accept then
    select id into v_room from public.chat_rooms where post_id = p_post;
    insert into public.chat_members (room_id, user_id) values (v_room, p_user) on conflict do nothing;
  end if;
end $$;

create or replace function public.ride_request_ok(p_post uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post and p.category in ('surus', 'yolcu') and p.author_id <> p_user and p.removed_at is null
      and coalesce(p.starts_at, p.created_at) > now() - interval '12 hours'
      and (p.category <> 'yolcu' or not exists (select 1 from public.ride_requests q where q.post_id = p.id and q.status = 'accepted'))
  );
$$;

-- Akış görünümü: sonuna yolcu_eslesti (ilanda kabul edilmiş biri var mı) eklendi.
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
  (p.category = 'yolcu' and exists (select 1 from public.ride_requests q where q.post_id = p.id and q.status = 'accepted')) as yolcu_eslesti
from public.posts p
join public.profiles pr on pr.id = p.author_id
where p.removed_at is null
  and not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
       or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
  );

-- ───────────────────────── 3) İptal bildirimi ─────────────────────────
create or replace function public.surus_iptal_bildirimi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.category in ('surus', 'yolcu') and coalesce(old.starts_at, old.created_at) > now() - interval '12 hours' then
    begin
      insert into public.notifications (user_id, type, body, ilan_turu)
      select rr.user_id, 'ride_cancelled', left(coalesce(nullif(old.place, ''), old.body), 80), old.yolcu_turu
      from public.ride_requests rr
      where rr.post_id = old.id and rr.status = 'accepted' and rr.user_id <> old.author_id;
    exception when others then
      null;
    end;
  end if;
  return old;
end $$;

-- ───────────────────────── 4) Hatırlatma ve geri bildirim isteği ─────────────────────────
-- Yolcu ilanında eşleşen iki kişi de (ilan sahibi ve kabul edilen) hatırlatma ve geri bildirim isteği alır.
create or replace function public.surus_zamanli_bildirimler() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_k integer;
begin
  insert into public.notifications (user_id, type, post_id, ilan_turu)
  select u.uid, 'ride_reminder', p.id, p.yolcu_turu
  from public.posts p
  cross join lateral (
    select p.author_id as uid
    union
    select rr.user_id from public.ride_requests rr where rr.post_id = p.id and rr.status = 'accepted'
  ) u
  where p.category in ('surus', 'yolcu') and p.removed_at is null and p.ride_type = 'planned'
    and p.starts_at > now() and p.starts_at <= now() + interval '60 minutes'
    and p.created_at <= p.starts_at - interval '90 minutes'
    and (p.category = 'surus' or exists (select 1 from public.ride_requests q where q.post_id = p.id and q.status = 'accepted'))
  on conflict (user_id, type, post_id) where type in ('ride_reminder', 'ride_feedback', 'new_ride') do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  -- Kabul edilen kişiden ilan sahibine geri bildirim isteği
  insert into public.notifications (user_id, type, actor_id, post_id, ilan_turu)
  select rr.user_id, 'ride_feedback', p.author_id, p.id, p.yolcu_turu
  from public.posts p
  join public.ride_requests rr on rr.post_id = p.id and rr.status = 'accepted'
  where p.category in ('surus', 'yolcu') and p.removed_at is null
    and coalesce(p.starts_at, p.created_at) <= now() - interval '3 hours'
    and coalesce(p.starts_at, p.created_at) > now() - interval '12 hours'
    and rr.user_id <> p.author_id
  on conflict (user_id, type, post_id) where type in ('ride_reminder', 'ride_feedback', 'new_ride') do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  -- Yolcu ilanında ilan sahibinden kabul ettiği kişiye geri bildirim isteği
  insert into public.notifications (user_id, type, actor_id, post_id, ilan_turu)
  select p.author_id, 'ride_feedback', rr.user_id, p.id, p.yolcu_turu
  from public.posts p
  join public.ride_requests rr on rr.post_id = p.id and rr.status = 'accepted'
  where p.category = 'yolcu' and p.removed_at is null
    and coalesce(p.starts_at, p.created_at) <= now() - interval '3 hours'
    and coalesce(p.starts_at, p.created_at) > now() - interval '12 hours'
  on conflict (user_id, type, post_id) where type in ('ride_reminder', 'ride_feedback', 'new_ride') do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  return v_n;
end $$;
revoke all on function public.surus_zamanli_bildirimler() from public, anon, authenticated;

-- ───────────────────────── 5) Geri bildirim ─────────────────────────
-- Sürüşte kabul edilen katılımcı; yolcu ilanında ise hem kabul edilen kişi hem ilan sahibi geri bildirim verebilir.
create or replace function public.surus_geri_bildirim(p_post uuid, p_iyi boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ben uuid := (select auth.uid());
begin
  if v_ben is null then return false; end if;
  if not exists (
    select 1 from public.posts p
    where p.id = p_post and p.removed_at is null and coalesce(p.starts_at, p.created_at) <= now()
      and (
        (p.category in ('surus', 'yolcu') and exists (
          select 1 from public.ride_requests rr where rr.post_id = p.id and rr.user_id = v_ben and rr.status = 'accepted'))
        or (p.category = 'yolcu' and p.author_id = v_ben and exists (
          select 1 from public.ride_requests rr where rr.post_id = p.id and rr.status = 'accepted'))
      )
  ) then
    return false;
  end if;
  insert into public.ride_feedback (post_id, user_id, iyi) values (p_post, v_ben, p_iyi)
    on conflict (post_id, user_id) do update set iyi = excluded.iyi, created_at = now();
  update public.notifications set read_at = now() where user_id = v_ben and type = 'ride_feedback' and post_id = p_post and read_at is null;
  return true;
end $$;

-- Profildeki sürüş özeti yolcu ilanlarını da sayar.
create or replace function public.surus_ozeti(p_user uuid) returns table (surus integer, iyi integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::int from public.posts p
      where p.category in ('surus', 'yolcu') and p.removed_at is null and coalesce(p.starts_at, p.created_at) <= now()
        and (p.author_id = p_user or exists (select 1 from public.ride_requests rr where rr.post_id = p.id and rr.user_id = p_user and rr.status = 'accepted'))),
    (select count(*)::int from public.ride_feedback f join public.posts p on p.id = f.post_id
      where p.author_id = p_user and f.iyi);
$$;

-- ───────────────────────── 6) Lig puanı ─────────────────────────
-- Yolcu ilanı açmak sürüş kurmakla aynı puanı ve aynı günlük tavanı kullanır (10 puan, günde en çok 2).
create or replace function public.puan_gonderi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.category in ('surus', 'yolcu') then
    perform public.puan_ver(new.author_id, 'surus_kur', 10, new.id, null, 20);
  elsif new.category = 'uyari' and new.warning_type is not null then
    perform public.puan_ver(new.author_id, 'uyari', 5, new.id, null, 15);
  else
    perform public.puan_ver(new.author_id, 'gonderi', 3, new.id, null, 9);
  end if;
  return new;
end $$;

-- Geri bildirim veren 5 puan alır. "İyiydi" denen kişi 3 puan alır:
-- sürüşte ve yolcu ilanında ilan sahibi; yolcu ilanında sahibi değerlendirirse kabul ettiği kişi.
create or replace function public.puan_geri_bildirim() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid; v_kat public.post_category; v_diger uuid;
begin
  select author_id, category into v_sahip, v_kat from public.posts where id = new.post_id;
  perform public.puan_ver(new.user_id, 'surus_katil', 5, new.post_id, null, null);
  if new.iyi then
    if v_sahip is not null and v_sahip <> new.user_id then
      perform public.puan_ver(v_sahip, 'surus_iyi', 3, new.post_id, new.user_id, null);
    elsif v_kat = 'yolcu' and v_sahip = new.user_id then
      select rr.user_id into v_diger from public.ride_requests rr
        where rr.post_id = new.post_id and rr.status = 'accepted' limit 1;
      perform public.puan_ver(v_diger, 'surus_iyi', 3, new.post_id, new.user_id, null);
    end if;
  end if;
  return new;
end $$;
