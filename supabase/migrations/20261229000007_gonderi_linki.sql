-- Gönderiye link düğmesi: yazının altında verilen ad ve gerçek site adıyla görünür. Gönderi başına bir link.
-- 20261229000003_resmi_gonderi.sql'den sonra çalıştırılır. Yeniden çalıştırılabilir; SQL Editor'da tek başına çalıştırılır.
begin;

alter table public.posts add column if not exists link_url text;
alter table public.posts add column if not exists link_ad text;

-- Uygulamadaki gonderi-link.ts ile aynı kural: "@" ve özel harf içeren site adları (taklit için kullanılır) kabul edilmez.
-- Kimin paylaştığı görünmediği için anonim gönderide link olmaz.
alter table public.posts drop constraint if exists posts_link_gecerli;
alter table public.posts add constraint posts_link_gecerli check (
  (link_url is null and link_ad is null)
  or (link_url is not null and link_ad is not null and not is_anonymous
      and char_length(link_url) <= 500
      and link_url ~* '^https?://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
      and char_length(link_ad) between 1 and 30 and link_ad = btrim(link_ad) and link_ad !~ '[[:cntrl:]]')
);

-- Uygulamadaki süzgeci atlayan istekler için: küfür, bahis, kısaltılmış ödeme linki ve telefon numarası taşıyan WhatsApp linki.
create or replace function public.gonderi_link_denetle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.moderasyon_kufur_var(new.link_ad) or public.moderasyon_kufur_var(new.link_url)
     or public.moderasyon_normallestir(new.link_ad || ' ' || new.link_url) ~ '\y(bahis|casino)\y|bit\.ly|odeme linki'
     or new.link_url ~* '^https?://(www\.)?(wa\.me/\+?[0-9]|api\.whatsapp\.com/)' then
    raise exception 'LINK_ENGEL' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.gonderi_link_denetle() from public, anon, authenticated;
drop trigger if exists posts_link_denetle on public.posts;
create trigger posts_link_denetle before insert or update of link_url, link_ad on public.posts
  for each row when (new.link_url is not null) execute function public.gonderi_link_denetle();

-- Yönetim: şikâyet edilen ya da kaldırılan gönderinin linki.
create or replace function public.admin_gonderi_linki(p_post uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return (select jsonb_build_object('url', p.link_url, 'ad', p.link_ad) from public.posts p where p.id = p_post and p.link_url is not null);
end $$;
revoke all on function public.admin_gonderi_linki(uuid) from public, anon;
grant execute on function public.admin_gonderi_linki(uuid) to authenticated;

-- Akış görünümü: 0003'teki ile aynı, sonuna link eklendi.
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
  p.link_ad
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

select 'Gönderi linki' as bolum,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'feed_posts' and column_name = 'link_ad')
        and to_regprocedure('public.admin_gonderi_linki(uuid)') is not null then 'tamam' else 'EKSİK' end as durum;
