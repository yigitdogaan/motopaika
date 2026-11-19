-- Yol uyarısı türü: "Yol / Trafik Uyarısı" gönderilerinde detay seçilir; haritada türe göre simge çıkar.
alter table public.posts add column warning_type text
  check (warning_type in ('polis', 'kaza', 'yol_calismasi'));
alter table public.posts add constraint posts_uyari_turu_yalniz_uyari check (warning_type is null or category = 'uyari');
-- Haritada aktif uyarıları hızlı çekmek için.
create index posts_uyari_idx on public.posts (created_at desc) where category = 'uyari' and warning_type is not null;

-- Akış görünümü: aynı tanım, sonuna warning_type eklendi.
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
  p.warning_type
from public.posts p
join public.profiles pr on pr.id = p.author_id
where p.removed_at is null
  and not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
       or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
  );
