-- Yolcu ilanı 2/2: "Yolcu arıyorum" (al) ve "Yolcu olmak istiyorum" (ol) ilanları.
-- Sürüşle aynı altyapıyı kullanır: katılma isteği (ride_requests), kabulde sohbet odası, 12 saatlik ömür.
-- Önce 20261125000001_yolcu_kategori.sql çalıştırılmış olmalı.

alter table public.posts add column yolcu_turu text check (yolcu_turu in ('al', 'ol'));
alter table public.posts add constraint posts_yolcu_turu_yalniz_yolcu check (yolcu_turu is null or category = 'yolcu');
-- Yolcu ilanında tür, zaman ve buluşma konumu şart; anonim olamaz. Eski kayıtları etkilemez.
alter table public.posts add constraint posts_yolcu_zorunlu check (
  category <> 'yolcu'
  or (yolcu_turu is not null and starts_at is not null and lat is not null and lng is not null and not is_anonymous)
) not valid;

-- İlan atılınca sohbet odası + sahibi üye (sürüşteki gibi).
drop trigger if exists posts_create_ride_room on public.posts;
create trigger posts_create_ride_room after insert on public.posts
  for each row when (new.category in ('surus', 'yolcu')) execute function public.create_ride_room();

-- Yolcu ilanına da istek gönderilebilir (kaldırılmış ya da 12 saati geçmiş ilana gönderilemez).
create or replace function public.ride_request_ok(p_post uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts
    where id = p_post and category in ('surus', 'yolcu') and author_id <> p_user and removed_at is null
      and coalesce(starts_at, created_at) > now() - interval '12 hours'
  );
$$;

-- Akış görünümü: aynı tanım, sonuna yolcu_turu eklendi.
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
  p.yolcu_turu
from public.posts p
join public.profiles pr on pr.id = p.author_id
where p.removed_at is null
  and not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
       or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
  );
