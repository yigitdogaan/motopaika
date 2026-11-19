-- Hava uyarısı: planlı sürüşün saatinde yağmur, fırtına, kar, sert rüzgâr ya da buzlanma bekleniyorsa
-- sürüş sahibine ve kabul edilen katılımcılara bir kez bildirim gider.
-- Hava durumunu `hava` Edge Function çeker (Open-Meteo, anahtarsız); aşağıdaki iki fonksiyonu yalnız o çağırır.

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
           'warning', 'post_removed', 'account_suspended', 'account_banned',
           'ride_cancelled', 'ride_reminder', 'ride_feedback', 'new_ride', 'ride_weather')
);
-- Bir sürüş için kişi başına en çok bir hava bildirimi.
create unique index notifications_hava_tekil_idx on public.notifications (user_id, post_id) where type = 'ride_weather';

-- Kontrol edilecek sürüşler: konumu olan, başlamasına 1-24 saat kalan, daha önce hava bildirimi gitmemiş planlı sürüşler.
create function public.hava_adaylari() returns table (id uuid, lat double precision, lng double precision, starts_at timestamptz, place text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.lat, p.lng, p.starts_at, p.place
  from public.posts p
  where p.category = 'surus' and p.removed_at is null and p.ride_type = 'planned'
    and p.lat is not null and p.lng is not null
    and p.starts_at between now() + interval '1 hour' and now() + interval '24 hours'
    and not exists (select 1 from public.notifications n where n.post_id = p.id and n.type = 'ride_weather')
  order by p.starts_at
  limit 100;
$$;
revoke all on function public.hava_adaylari() from public, anon, authenticated;
grant execute on function public.hava_adaylari() to service_role;

-- Sürüş sahibine ve kabul edilmiş katılımcılara hava bildirimi yazar (push için `push` fonksiyonu bildirimi zaten dinler).
create function public.hava_bildir(p_post uuid, p_ozet text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  insert into public.notifications (user_id, type, post_id, body)
  select u.uid, 'ride_weather', p.id, left(p_ozet, 200)
  from public.posts p
  cross join lateral (
    select p.author_id as uid
    union
    select rr.user_id from public.ride_requests rr where rr.post_id = p.id and rr.status = 'accepted'
  ) u
  where p.id = p_post and p.category = 'surus' and p.removed_at is null and u.uid is not null
  on conflict (user_id, post_id) where type = 'ride_weather' do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.hava_bildir(uuid, text) from public, anon, authenticated;
grant execute on function public.hava_bildir(uuid, text) to service_role;

-- ───────────── Zamanlama (elle, bir kez) ─────────────
-- Edge Function'ı 30 dakikada bir çağırmak için panelden: Integrations → Cron → yeni iş → "Supabase Edge Function" → `hava`,
-- HTTP başlığı: Authorization: Bearer <HAVA_SECRET>. (Sırrı yalnız sen yaz; bu dosyaya ya da sohbete koyma.)
-- SQL ile kurmak istersen (pg_cron + pg_net açık olmalı), sırrı yerine koyup ayrıca çalıştır:
--   select cron.schedule('hava-kontrol', '*/30 * * * *', $$
--     select net.http_post(url := 'https://<PROJE>.supabase.co/functions/v1/hava',
--       headers := jsonb_build_object('Authorization', 'Bearer <HAVA_SECRET>', 'Content-Type', 'application/json'),
--       body := '{}'::jsonb) $$);
