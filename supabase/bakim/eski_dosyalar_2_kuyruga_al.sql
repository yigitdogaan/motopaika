-- 1. dosyada sayılan sahipsiz dosyaları silme kuyruğuna alır. Silinen dosya GERİ GELMEZ; önce 1. dosyanın sonucuna bak.
-- Asıl silmeyi foto-moderasyon (her yeni gönderide 200) ve sabah-hava (her sabah 1000) yapar; her dosya silinmeden önce yeniden denetlenir.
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
), eklenen as (
  insert into public.silinecek_dosyalar (kova, yol)
  select o.bucket_id, o.name
  from storage.objects o
  left join kullanilan k on k.kova = o.bucket_id and k.yol = o.name
  where o.bucket_id in ('post-photos', 'motor-photos', 'avatars', 'chat-media')
    and k.yol is null and o.created_at < now() - interval '2 days'
  on conflict (kova, yol) do nothing
  returning kova
)
select kova, count(*) as kuyruga_alinan from eklenen group by 1 order by 1;
