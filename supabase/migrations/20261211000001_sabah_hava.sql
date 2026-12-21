-- Sabah hava durumu bildirimi: isteyen kullanıcılara her sabah 07:30'da (TSİ) şehrinin o günkü havası push ile gider.
-- Kullanıcıya özel değil şehre özel çalışır: şehir başına tek hava sorgusu, o şehirde seçeneği açmış herkese aynı özet.
-- Varsayılan kapalıdır (kullanıcı Ayarlar → Bildirimler'den açar). Gönderimi `sabah-hava` Edge Function'ı yapar, push için mevcut `push` fonksiyonu kullanılır.

-- ───────────── Şehir koordinatları (il merkezi) ─────────────
alter table public.cities add column if not exists lat double precision, add column if not exists lng double precision;
update public.cities c set lat = v.lat, lng = v.lng
from (values
  ('Adana', 37.00, 35.32),
  ('Adıyaman', 37.76, 38.28),
  ('Afyonkarahisar', 38.76, 30.54),
  ('Ağrı', 39.72, 43.05),
  ('Aksaray', 38.37, 34.03),
  ('Amasya', 40.65, 35.83),
  ('Ankara', 39.93, 32.86),
  ('Antalya', 36.90, 30.70),
  ('Ardahan', 41.11, 42.70),
  ('Artvin', 41.18, 41.82),
  ('Aydın', 37.85, 27.84),
  ('Balıkesir', 39.65, 27.89),
  ('Bartın', 41.64, 32.34),
  ('Batman', 37.88, 41.13),
  ('Bayburt', 40.26, 40.23),
  ('Bilecik', 40.14, 29.98),
  ('Bingöl', 38.88, 40.50),
  ('Bitlis', 38.40, 42.11),
  ('Bolu', 40.74, 31.61),
  ('Burdur', 37.72, 30.29),
  ('Bursa', 40.19, 29.06),
  ('Çanakkale', 40.15, 26.41),
  ('Çankırı', 40.60, 33.62),
  ('Çorum', 40.55, 34.95),
  ('Denizli', 37.78, 29.09),
  ('Diyarbakır', 37.91, 40.24),
  ('Düzce', 40.84, 31.16),
  ('Edirne', 41.68, 26.56),
  ('Elazığ', 38.67, 39.22),
  ('Erzincan', 39.75, 39.49),
  ('Erzurum', 39.90, 41.27),
  ('Eskişehir', 39.78, 30.52),
  ('Gaziantep', 37.07, 37.38),
  ('Giresun', 40.91, 38.39),
  ('Gümüşhane', 40.46, 39.48),
  ('Hakkâri', 37.58, 43.74),
  ('Hatay', 36.40, 36.35),
  ('Iğdır', 39.92, 44.04),
  ('Isparta', 37.76, 30.55),
  ('İstanbul', 41.01, 28.98),
  ('İzmir', 38.42, 27.14),
  ('Kahramanmaraş', 37.58, 36.94),
  ('Karabük', 41.20, 32.63),
  ('Karaman', 37.18, 33.22),
  ('Kars', 40.60, 43.10),
  ('Kastamonu', 41.38, 33.78),
  ('Kayseri', 38.73, 35.49),
  ('Kırıkkale', 39.85, 33.52),
  ('Kırklareli', 41.74, 27.22),
  ('Kırşehir', 39.15, 34.17),
  ('Kilis', 36.72, 37.12),
  ('Kocaeli', 40.77, 29.92),
  ('Konya', 37.87, 32.48),
  ('Kütahya', 39.42, 29.98),
  ('Malatya', 38.35, 38.31),
  ('Manisa', 38.61, 27.43),
  ('Mardin', 37.31, 40.74),
  ('Mersin', 36.80, 34.64),
  ('Muğla', 37.22, 28.36),
  ('Muş', 38.75, 41.51),
  ('Nevşehir', 38.62, 34.71),
  ('Niğde', 37.97, 34.68),
  ('Ordu', 40.98, 37.88),
  ('Osmaniye', 37.07, 36.25),
  ('Rize', 41.02, 40.52),
  ('Sakarya', 40.76, 30.40),
  ('Samsun', 41.29, 36.33),
  ('Siirt', 37.93, 41.94),
  ('Sinop', 42.03, 35.15),
  ('Sivas', 39.75, 37.02),
  ('Şanlıurfa', 37.16, 38.79),
  ('Şırnak', 37.52, 42.46),
  ('Tekirdağ', 40.98, 27.51),
  ('Tokat', 40.31, 36.55),
  ('Trabzon', 41.00, 39.72),
  ('Tunceli', 39.11, 39.55),
  ('Uşak', 38.68, 29.41),
  ('Van', 38.49, 43.38),
  ('Yalova', 40.65, 29.27),
  ('Yozgat', 39.82, 34.81),
  ('Zonguldak', 41.46, 31.80)
) as v (name, lat, lng)
where c.name = v.name;

-- ───────────── Tercih ve bildirim türü ─────────────
alter table public.bildirim_tercihleri add column if not exists sabah_hava boolean not null default false;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
           'warning', 'post_removed', 'account_suspended', 'account_banned',
           'ride_cancelled', 'ride_reminder', 'ride_feedback', 'new_ride', 'ride_weather',
           'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed', 'announcement', 'daily_weather')
);

-- ───────────── Edge Function'ın çağırdığı iki fonksiyon (yalnız service_role) ─────────────
-- Sabah havasını isteyen en az bir kullanıcısı olan şehirler.
create function public.sabah_hava_sehirleri() returns table (id smallint, name text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.lat, c.lng
  from public.cities c
  where c.lat is not null and c.lng is not null
    and exists (
      select 1 from public.profiles p
      join public.bildirim_tercihleri t on t.user_id = p.id and t.sabah_hava
      where p.city_id = c.id
    );
$$;
revoke all on function public.sabah_hava_sehirleri() from public, anon, authenticated;
grant execute on function public.sabah_hava_sehirleri() to service_role;

-- O şehirde seçeneği açmış kullanıcılara bildirim yazar; aynı gün ikinci kez yazmaz (cron yeniden denerse çift gitmesin).
create function public.sabah_hava_bildir(p_sehir smallint, p_ozet text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  insert into public.notifications (user_id, type, body)
  select p.id, 'daily_weather', left(p_ozet, 200)
  from public.profiles p
  join public.bildirim_tercihleri t on t.user_id = p.id and t.sabah_hava
  where p.city_id = p_sehir
    and not exists (
      select 1 from public.notifications n
      where n.user_id = p.id and n.type = 'daily_weather'
        and (n.created_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date
    );
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.sabah_hava_bildir(smallint, text) from public, anon, authenticated;
grant execute on function public.sabah_hava_bildir(smallint, text) to service_role;

-- ───────────── Zamanlama (elle, bir kez) ─────────────
-- Her gün 07:30 TSİ = 04:30 UTC. Panelden: Integrations → Cron → "Supabase Edge Function" → `sabah-hava`,
-- HTTP başlığı: Authorization: Bearer <HAVA_SECRET> (mevcut `hava` fonksiyonunun sırrı aynen kullanılır; sırrı bu dosyaya ya da sohbete yazma).
-- SQL ile (pg_cron + pg_net açık olmalı), sırrı yerine koyup ayrıca çalıştır:
--   select cron.schedule('sabah-hava', '30 4 * * *', $$
--     select net.http_post(url := 'https://<PROJE>.supabase.co/functions/v1/sabah-hava',
--       headers := jsonb_build_object('Authorization', 'Bearer <HAVA_SECRET>', 'Content-Type', 'application/json'),
--       body := '{}'::jsonb) $$);
