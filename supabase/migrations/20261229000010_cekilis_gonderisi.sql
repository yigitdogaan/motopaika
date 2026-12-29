-- Çekilişte 2. hak için paylaşılan gönderiler akışta en alta iner: görünüme `cekilis_gonderisi` bilgisi eklenir.
-- 20261229000008_cekilis.sql'den sonra çalıştırılır. Yeniden çalıştırılabilir; SQL Editor'da tek başına çalıştırılır.
-- Görünümün en güncel hâli artık bu dosyadadır; 0003 ve 0007 yeniden çalıştırılmaz.
begin;

-- 0007'deki ile aynı, sonuna bir sütun eklendi.
create or replace view public.feed_posts as
select
  p.id, p.category, p.body, p.place, p.lat, p.lng, p.has_photo, p.is_anonymous, p.created_at,
  case when p.is_anonymous or p.is_official then null else pr.username end as author_username,
  case when p.is_anonymous then null when p.is_official then 'Roteri' else pr.display_name end as author_name,
  case when p.is_anonymous or p.is_official then null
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
  case when p.is_anonymous or p.is_official then null else p.author_id end as author_id,
  case when p.is_anonymous or p.is_official then null else pr.avatar_path end as author_avatar,
  p.ride_type,
  p.starts_at,
  p.photo_paths,
  p.warning_type,
  p.yolcu_turu,
  (p.category = 'yolcu' and exists (select 1 from public.ride_requests q where q.post_id = p.id and q.status = 'accepted')) as yolcu_eslesti,
  p.edited_at,
  p.video_path,
  p.video_sure_ms,
  p.is_official,
  p.link_url,
  p.link_ad,
  -- Yalnız 2. çekiliş hakkı alınırken sayılan gönderi. Sohbet ve teknik dışındakiler (buluşma, yol uyarısı) yerinde kalır.
  (p.category in ('geyik', 'teknik') and exists (
    select 1 from public.cekilis_katilimlari k where k.ikinci_post = p.id)) as cekilis_gonderisi
from public.posts p
join public.profiles pr on pr.id = p.author_id
where p.removed_at is null
  and (p.is_official or not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
       or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
  ));

commit;
notify pgrst, 'reload schema';

select 'Çekiliş gönderileri' as bolum,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'feed_posts' and column_name = 'cekilis_gonderisi') then 'tamam' else 'EKSİK' end as durum;
