-- Arkadaş daveti: kişiye özel kod ve bağlantı (roteri.app/d/KOD), kim kimin davetiyle geldi, davet edene bildirim.
-- Puan ya da ödül yoktur. Davet, yeni gelen kişi davet ekranında onaylayınca kaydedilir (hesap açıldıktan sonra 7 gün içinde).
-- Önce 20261223000001_temizlik_canli_yas_duzenle.sql çalıştırılmış olmalı. Birden çok kez çalıştırılabilir.

create table if not exists public.davet_kodlari (
  kod text primary key check (kod ~ '^[2-9A-HJ-NP-Z]{6}$'),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.davetler (
  davetli_id uuid primary key references public.profiles (id) on delete cascade,
  davet_eden_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (davetli_id <> davet_eden_id)
);
create index if not exists davetler_eden_idx on public.davetler (davet_eden_id, created_at desc);
-- İstemciye kapalı: yalnız aşağıdaki fonksiyonlar okur ve yazar.
alter table public.davet_kodlari enable row level security;
alter table public.davetler enable row level security;
revoke all on public.davet_kodlari, public.davetler from anon, authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
  'warning', 'post_removed', 'account_suspended', 'account_banned', 'ride_cancelled', 'ride_reminder', 'ride_feedback',
  'new_ride', 'ride_weather', 'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed', 'announcement', 'daily_weather',
  'group_application', 'group_approved', 'group_rejected', 'group_change_result', 'group_join_request', 'group_join_accepted',
  'group_join_declined', 'group_removed', 'group_role', 'group_transfer', 'group_closed', 'mention', 'ride_updated', 'invite_joined'
));

-- Yazılan kodu düzeltir; geçersizse null.
create or replace function public._davet_kodu_duzelt(p text) returns text
language sql immutable set search_path = '' as $$
  select case when upper(btrim(p)) ~ '^[2-9A-HJ-NP-Z]{6}$' then upper(btrim(p)) end;
$$;

-- Bu kişi bu davet edenin davetini kullanabilir mi? uygun · kendisi · zaten (daha önce kullandı) · gec (7 günü geçti ya da davet edenden eski hesap)
create or replace function public._davet_durumu(p_davetli uuid, p_eden uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_davetli = p_eden then 'kendisi'
    when exists (select 1 from public.davetler where davetli_id = p_davetli) then 'zaten'
    when exists (
      select 1 from public.profiles y, public.profiles e
      where y.id = p_davetli and e.id = p_eden and y.created_at > now() - interval '7 days' and e.created_at < y.created_at
    ) then 'uygun'
    else 'gec'
  end;
$$;

-- Davet kodum; yoksa oluşturulur. Karışan harf ve rakamlar (I, O, 0, 1) kullanılmaz.
create or replace function public.davet_kodum() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ben uuid := (select auth.uid());
  v_kod text;
begin
  if v_ben is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  for i in 1 .. 20 loop
    select kod into v_kod from public.davet_kodlari where user_id = v_ben;
    if found then return v_kod; end if;
    select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 32)::int, 1), '') into v_kod from generate_series(1, 6);
    insert into public.davet_kodlari (kod, user_id) values (v_kod, v_ben) on conflict do nothing;
  end loop;
  raise exception 'kod olusturulamadi';
end $$;

-- Davet ekranı: kodum, kaç kişi geldi, son gelenler, beni kim davet etti, hâlâ kod girebilir miyim.
create or replace function public.davet_ozeti()
returns table (kod text, sayi integer, katilanlar jsonb, davet_eden jsonb, kod_girilebilir boolean)
language plpgsql security definer set search_path = '' as $$
declare v_ben uuid := (select auth.uid());
begin
  if v_ben is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  return query select
    public.davet_kodum(),
    (select count(*)::int from public.davetler d where d.davet_eden_id = v_ben),
    coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'ad', x.ad, 'kullanici', x.username, 'avatar', x.avatar_path, 'zaman', x.created_at) order by x.created_at desc)
      from (
        select p.id, coalesce(nullif(p.display_name, ''), p.username) as ad, p.username, p.avatar_path, d.created_at
        from public.davetler d join public.profiles p on p.id = d.davetli_id
        where d.davet_eden_id = v_ben and not public._engelli_mi(v_ben, p.id)
        order by d.created_at desc limit 50
      ) x), '[]'::jsonb),
    (select jsonb_build_object('id', p.id, 'ad', coalesce(nullif(p.display_name, ''), p.username))
      from public.davetler d join public.profiles p on p.id = d.davet_eden_id where d.davetli_id = v_ben),
    not exists (select 1 from public.davetler d where d.davetli_id = v_ben)
      and exists (select 1 from public.profiles p where p.id = v_ben and p.created_at > now() - interval '7 days');
end $$;

-- Koddan davet eden. Girişsiz çağrıda (site sayfası) yalnız adı döner; geçersiz, askıdaki ya da engelli hesapta satır dönmez.
create or replace function public.davet_bilgisi(p_kod text)
returns table (ad text, id uuid, kullanici text, avatar text, durum text, takip_ediyor boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(p.display_name, ''), p.username),
    case when b.ben is not null then p.id end,
    case when b.ben is not null then p.username end,
    case when b.ben is not null then p.avatar_path end,
    case when b.ben is not null then public._davet_durumu(b.ben, p.id) end,
    b.ben is not null and exists (select 1 from public.follows f where f.follower_id = b.ben and f.followed_id = p.id)
  from public.davet_kodlari k
  join public.profiles p on p.id = k.user_id
  cross join (select (select auth.uid()) as ben) b
  where k.kod = public._davet_kodu_duzelt(p_kod)
    and not public.is_restricted(p.id)
    and (b.ben is null or not public._engelli_mi(b.ben, p.id));
$$;

-- Daveti kabul eder: tamam · kendisi · zaten · gec · yok. İstenirse davet eden takip edilir.
create or replace function public.davet_kabul(p_kod text, p_takip boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ben uuid := (select auth.uid());
  v_eden uuid;
  v_durum text;
begin
  if v_ben is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  select b.id, b.durum into v_eden, v_durum from public.davet_bilgisi(p_kod) b;
  if v_eden is null then return 'yok'; end if;
  if v_durum = 'uygun' then
    insert into public.davetler (davetli_id, davet_eden_id) values (v_ben, v_eden) on conflict do nothing;
    if found then
      insert into public.notifications (user_id, type, actor_id) values (v_eden, 'invite_joined', v_ben);
      v_durum := 'tamam';
    else
      v_durum := 'zaten';
    end if;
  end if;
  if p_takip and v_eden <> v_ben then
    -- "Davetinle katıldı" bildirimi gidiyorsa ayrıca "seni takip etmeye başladı" gönderilmez.
    if v_durum = 'tamam' then perform set_config('roteri.davet_takibi', '1', true); end if;
    insert into public.follows (follower_id, followed_id) values (v_ben, v_eden) on conflict do nothing;
    perform set_config('roteri.davet_takibi', '', true);
  end if;
  return v_durum;
end $$;

create or replace function public.bildirim_yeni_takipci() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('roteri.davet_takibi', true), '') = '1' then return new; end if;
  insert into public.notifications (user_id, type, actor_id) values (new.followed_id, 'new_follower', new.follower_id)
    on conflict (user_id, actor_id) where type = 'new_follower' do update set read_at = null, created_at = now();
  return new;
end $$;

-- Kişisiz sayaç: yeni olay adları eklendi (kimin yaptığı tutulmaz).
create or replace function public.olay_say(p_ad text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ad is null or not (p_ad = any (array[
    'uygulama_acildi', 'ekran_akis', 'ekran_harita', 'ekran_mesajlar', 'ekran_profil',
    'gonderi_paylasildi', 'surus_paylasildi', 'uyari_paylasildi', 'surus_istegi', 'uyari_oyu',
    'karsilama_bitti', 'sehir_secildi',
    'davet_paylasildi', 'davet_kabul', 'surus_gorseli_paylasildi', 'puan_istendi'
  ])) then
    return;
  end if;
  insert into public.olay_sayaci (gun, ad, adet) values ((now() at time zone 'Europe/Istanbul')::date, p_ad, 1)
    on conflict (gun, ad) do update set adet = public.olay_sayaci.adet + 1;
end $$;

do $$
declare f text;
begin
  foreach f in array array['_davet_kodu_duzelt(text)', '_davet_durumu(uuid, uuid)', 'bildirim_yeni_takipci()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['davet_kodum()', 'davet_ozeti()', 'davet_kabul(text, boolean)', 'olay_say(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.davet_bilgisi(text) from public;
grant execute on function public.davet_bilgisi(text) to anon, authenticated;

notify pgrst, 'reload schema';

-- Sonuç: "tamam" yazmalı.
select 'Arkadaş daveti' as bolum, case when to_regclass('public.davetler') is not null and to_regprocedure('public.davet_kabul(text, boolean)') is not null then 'tamam' else 'EKSİK' end as durum;
