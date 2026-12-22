-- Sahibi kalmamış eski dosyaları SAYAR, hiçbir şey silmez.
-- Önce 20261223000001_temizlik_canli_yas_duzenle.sql çalıştırılmış olmalı. Son 2 günde yüklenenler sayılmaz.
with kullanilan as (
  select 'post-photos' as kova, photo_path as yol from public.posts where photo_path is not null
  union select 'post-photos', unnest(photo_paths) from public.posts
  union select 'post-photos', to_jsonb(y) ->> 'photo_path' from public.post_comments y where to_jsonb(y) ->> 'photo_path' is not null
  union select 'motor-photos', path from public.motorcycle_photos
  union select 'avatars', avatar_path from public.profiles where avatar_path is not null
  union select 'avatars', photo_path from public.groups where photo_path is not null
  union select 'avatars', photo_path from public.chat_rooms where photo_path is not null
  union select 'chat-media', media_path from public.chat_messages where media_path is not null
  union select 'chat-media', regexp_replace(media_path, '\.mp4$', ek) from public.chat_messages, unnest(array['.jpg', '-k1.jpg', '-k2.jpg', '-k3.jpg']) ek where media_path like '%.mp4'
  union select 'chat-media', media_path from public.message_reports where media_path is not null
)
select o.bucket_id as kova,
  count(*) as toplam_dosya,
  count(*) filter (where k.yol is null and o.created_at < now() - interval '2 days') as sahipsiz_dosya,
  round(coalesce(sum((o.metadata ->> 'size')::bigint) filter (where k.yol is null and o.created_at < now() - interval '2 days'), 0) / 1048576.0, 1) as sahipsiz_mb
from storage.objects o
left join kullanilan k on k.kova = o.bucket_id and k.yol = o.name
where o.bucket_id in ('post-photos', 'motor-photos', 'avatars', 'chat-media')
group by 1 order by 1;
