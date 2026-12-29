-- Yönetim paneli "Büyüme" sayfası: saatlik yeni üye, reels/reklam işaretleri, yeni üye adımları ve geri dönüş oranı.
-- Önce 20261229000004_nabiz.sql çalıştırılmış olmalıdır. Yeniden çalıştırılabilir; SQL Editor'da tek başına çalıştırılır.
begin;

do $$ begin
  if to_regclass('public.uygulama_nabzi') is null then
    raise exception 'Önce 20261229000004_nabiz.sql dosyasını çalıştırın.';
  end if;
end $$;

-- ───────────────────────── 1) Günlük kullanım: kişi ve gün başına tek satır ─────────────────────────

create table if not exists public.uygulama_gunluk (
  gun date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (gun, user_id)
);
create index if not exists uygulama_gunluk_user_idx on public.uygulama_gunluk (user_id);
alter table public.uygulama_gunluk enable row level security;
revoke all on public.uygulama_gunluk from public, anon, authenticated;

-- nabiz: 0004'teki ile aynı, sonuna günlük satır eklendi.
create or replace function public.nabiz(p_platform text, p_surum text, p_guncelleme timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or p_platform not in ('ios', 'android') or p_surum !~ '^\d{1,4}(\.\d{1,4}){1,3}$' then return; end if;
  -- Saati ileri uydurulmuş güncelleme "en yeni" sayılmasın.
  if p_guncelleme > now() + interval '5 minutes' then p_guncelleme := null; end if;
  insert into public.uygulama_nabzi as n (user_id, platform, surum, guncelleme)
  select p.id, p_platform, p_surum, p_guncelleme from public.profiles p where p.id = v_uid
  on conflict (user_id) do update
    set son_gorulme = now(), platform = excluded.platform, surum = excluded.surum, guncelleme = excluded.guncelleme
    where n.son_gorulme < now() - interval '30 seconds' or n.guncelleme is distinct from excluded.guncelleme or n.surum <> excluded.surum;
  insert into public.uygulama_gunluk (gun, user_id)
  select (now() at time zone 'Europe/Istanbul')::date, p.id from public.profiles p where p.id = v_uid
  on conflict do nothing;
end $$;

-- ───────────────────────── 2) İşaretler (reels, reklam, duyuru saatleri) ─────────────────────────

create table if not exists public.buyume_isaretleri (
  id uuid primary key default gen_random_uuid(),
  zaman timestamptz not null,
  ad text not null check (char_length(btrim(ad)) between 1 and 40),
  tur text not null check (tur in ('reels', 'reklam', 'duyuru', 'diger')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists buyume_isaretleri_zaman_idx on public.buyume_isaretleri (zaman);
alter table public.buyume_isaretleri enable row level security;
revoke all on public.buyume_isaretleri from public, anon, authenticated;

create or replace function public.admin_isaret_ekle(p_zaman timestamptz, p_ad text, p_tur text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public._need('admin');
  if p_zaman is null or p_zaman > now() + interval '60 days' or p_zaman < now() - interval '2 years' then
    raise exception 'gecersiz zaman' using errcode = '22023';
  end if;
  insert into public.buyume_isaretleri (zaman, ad, tur, created_by) values (p_zaman, btrim(p_ad), p_tur, (select auth.uid())) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_isaret_sil(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._need('admin');
  delete from public.buyume_isaretleri where id = p_id;
end $$;

-- ───────────────────────── 3) Saatlik yeni üye ─────────────────────────

-- Seçilen gün ve bir önceki gün, İstanbul saatine göre 24'er sayı. İşaretin etkisi: sonraki 3 saatte gelen üye ile
-- bir gün önce aynı saatlerde gelen üye. 3 saat dolmadıysa iki taraf da şu ana kadar sayılır (tamam = false).
create or replace function public.admin_saatlik(p_gun date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_gun date := coalesce(p_gun, (now() at time zone 'Europe/Istanbul')::date);
  v_bas timestamptz := v_gun::timestamp at time zone 'Europe/Istanbul';
begin
  perform public._need('admin');
  return jsonb_build_object(
    'gun', v_gun,
    'saatler', (select jsonb_agg(case when v_bas + make_interval(hours => s) > now() then null else
        (select count(*) from public.profiles p where p.created_at >= v_bas + make_interval(hours => s) and p.created_at < v_bas + make_interval(hours => s + 1)) end order by s)
      from generate_series(0, 23) s),
    'onceki', (select jsonb_agg((select count(*) from public.profiles p
        where p.created_at >= v_bas + make_interval(hours => s - 24) and p.created_at < v_bas + make_interval(hours => s - 23)) order by s)
      from generate_series(0, 23) s),
    'isaretler', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'zaman', i.zaman, 'ad', i.ad, 'tur', i.tur,
        'basladi', i.zaman <= now(), 'tamam', i.zaman + interval '3 hours' <= now(),
        'sonra', (select count(*) from public.profiles p where p.created_at >= i.zaman and p.created_at < least(i.zaman + interval '3 hours', now())),
        'normal', (select count(*) from public.profiles p where p.created_at >= i.zaman - interval '1 day'
                     and p.created_at < least(i.zaman + interval '3 hours', now()) - interval '1 day')) order by i.zaman)
      from public.buyume_isaretleri i where i.zaman >= v_bas and i.zaman < v_bas + interval '1 day'), '[]'::jsonb));
end $$;

-- ───────────────────────── 4) Özet, adımlar ve geri dönüş ─────────────────────────

-- p_gun: adımlar için son kaç günde katılanlar (boş = herkes).
create or replace function public.admin_buyume(p_gun integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_bas timestamptz := v_bugun::timestamp at time zone 'Europe/Istanbul';
  v_ilk date;
  v_huni jsonb;
  v_kohort jsonb;
begin
  perform public._need('admin');
  -- Kayıt başladığı gün yarım gündür; geri dönüş ancak ertesi günden itibaren ölçülür.
  select min(g.gun) into v_ilk from public.uygulama_gunluk g;

  select jsonb_build_object('kayit', count(*),
      'motor', count(*) filter (where exists (select 1 from public.motorcycles m where m.owner_id = p.id)),
      'paylasim', count(*) filter (where exists (select 1 from public.posts x where x.author_id = p.id) or exists (select 1 from public.post_comments y where y.author_id = p.id)),
      'surus', count(*) filter (where exists (select 1 from public.ride_requests r where r.user_id = p.id)
                                   or exists (select 1 from public.posts x where x.author_id = p.id and x.category in ('surus', 'yolcu'))))
    into v_huni
  from public.profiles p
  where p_gun is null or p.created_at >= v_bas - make_interval(days => greatest(p_gun, 1) - 1);

  -- Son 14 günün her biri: o gün katılanlar ve 1, 3, 7 gün sonra uygulamayı açanlar. Ölçülemeyen gün null kalır.
  select jsonb_agg(jsonb_build_object('gun', d.gun, 'uye', k.uye, 'd1', k.d1, 'd3', k.d3, 'd7', k.d7) order by d.gun)
    into v_kohort
  from (select v_bugun - s as gun from generate_series(1, 14) s) d
  cross join lateral (
    select count(*) as uye,
      case when d.gun + 1 < v_bugun and d.gun + 1 > v_ilk then count(*) filter (where exists (select 1 from public.uygulama_gunluk g where g.user_id = p.id and g.gun = d.gun + 1)) end as d1,
      case when d.gun + 3 < v_bugun and d.gun + 3 > v_ilk then count(*) filter (where exists (select 1 from public.uygulama_gunluk g where g.user_id = p.id and g.gun = d.gun + 3)) end as d3,
      case when d.gun + 7 < v_bugun and d.gun + 7 > v_ilk then count(*) filter (where exists (select 1 from public.uygulama_gunluk g where g.user_id = p.id and g.gun = d.gun + 7)) end as d7
    from public.profiles p
    where p.created_at >= d.gun::timestamp at time zone 'Europe/Istanbul' and p.created_at < (d.gun + 1)::timestamp at time zone 'Europe/Istanbul'
  ) k;

  return jsonb_build_object(
    'bugun_yeni', (select count(*) from public.profiles p where p.created_at >= v_bas),
    'dun_bu_saatte', (select count(*) from public.profiles p where p.created_at >= v_bas - interval '1 day' and p.created_at < now() - interval '1 day'),
    'bugun_acan', (select count(*) from public.uygulama_gunluk g where g.gun = v_bugun),
    'uye', (select count(*) from public.profiles),
    'olcum_basi', v_ilk, 'huni', v_huni, 'kohort', v_kohort);
end $$;

revoke all on function public.admin_isaret_ekle(timestamptz, text, text) from public, anon;
revoke all on function public.admin_isaret_sil(uuid) from public, anon;
revoke all on function public.admin_saatlik(date) from public, anon;
revoke all on function public.admin_buyume(integer) from public, anon;
grant execute on function public.admin_isaret_ekle(timestamptz, text, text) to authenticated;
grant execute on function public.admin_isaret_sil(uuid) to authenticated;
grant execute on function public.admin_saatlik(date) to authenticated;
grant execute on function public.admin_buyume(integer) to authenticated;

commit;
notify pgrst, 'reload schema';

select 'Büyüme' as bolum,
  case when to_regclass('public.uygulama_gunluk') is not null and to_regprocedure('public.admin_buyume(integer)') is not null
        and to_regprocedure('public.admin_saatlik(date)') is not null then 'tamam' else 'EKSİK' end as durum;
