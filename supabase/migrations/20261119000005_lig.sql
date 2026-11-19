-- Lig: eylemlere puan, haftalık ve tüm zamanlar sıralaması (ilk 10), ligde görünme tercihi.
-- Puan kaynağı eylemlerin kendisi değil çoğunlukla başkalarından gelen karşılıktır (selam, geri bildirim, oy);
-- günlük tavanlar boş paylaşımla puan toplamayı sınırlar. Moderasyonla kaldırılan gönderinin puanları geri alınır.

alter table public.profiles add column lig_gorunur boolean not null default true;

-- ───────────────────────── Puan defteri ─────────────────────────
-- Doğrudan erişim yok: yalnız tetikleyiciler yazar, yalnız aşağıdaki fonksiyonlar okur.
create table public.puan_olaylari (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tur text not null check (tur in ('gonderi', 'surus_kur', 'uyari', 'yorum', 'selam_aldi', 'surus_katil', 'surus_iyi', 'uyari_oyu', 'uyari_dogrulandi')),
  puan integer not null check (puan > 0),
  post_id uuid references public.posts (id) on delete cascade,
  -- Puanı doğuran diğer kişi (selam veren, oy veren, katılımcı): aynı kişiden aynı gönderi için puan bir kez sayılır.
  kaynak_id uuid,
  created_at timestamptz not null default now()
);
alter table public.puan_olaylari enable row level security;
create index puan_olaylari_kullanici_idx on public.puan_olaylari (user_id, created_at desc);
create index puan_olaylari_zaman_idx on public.puan_olaylari (created_at);
create index puan_olaylari_gonderi_idx on public.puan_olaylari (post_id);
create unique index puan_olaylari_tekil_idx
  on public.puan_olaylari (user_id, tur, post_id, coalesce(kaynak_id, '00000000-0000-0000-0000-000000000000'))
  where tur in ('selam_aldi', 'surus_katil', 'surus_iyi', 'uyari_oyu', 'uyari_dogrulandi');

-- Günlük tavan (İstanbul gününe göre): bu türden bugün alınan puan tavana ulaştıysa yeni puan yazılmaz.
create function public.puan_ver(p_user uuid, p_tur text, p_puan integer, p_post uuid, p_kaynak uuid, p_tavan integer)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  if p_tavan is not null and coalesce((
    select sum(o.puan) from public.puan_olaylari o
    where o.user_id = p_user and o.tur = p_tur
      and o.created_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')
  ), 0) >= p_tavan then
    return;
  end if;
  insert into public.puan_olaylari (user_id, tur, puan, post_id, kaynak_id) values (p_user, p_tur, p_puan, p_post, p_kaynak)
    on conflict (user_id, tur, post_id, coalesce(kaynak_id, '00000000-0000-0000-0000-000000000000'))
    where tur in ('selam_aldi', 'surus_katil', 'surus_iyi', 'uyari_oyu', 'uyari_dogrulandi') do nothing;
exception when others then
  -- Puan yazılamaması asıl işlemi (gönderi, yorum...) asla bozmasın.
  null;
end $$;
revoke all on function public.puan_ver(uuid, text, integer, uuid, uuid, integer) from public, anon, authenticated;

-- ───────────────────────── Puan kuralları (tetikleyiciler) ─────────────────────────
-- Gönderi 3 (günde en çok 3 gönderi), sürüş kurmak 10 (günde 2), yol uyarısı 5 (günde 3).
create function public.puan_gonderi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.category = 'surus' then
    perform public.puan_ver(new.author_id, 'surus_kur', 10, new.id, null, 20);
  elsif new.category = 'uyari' and new.warning_type is not null then
    perform public.puan_ver(new.author_id, 'uyari', 5, new.id, null, 15);
  else
    perform public.puan_ver(new.author_id, 'gonderi', 3, new.id, null, 9);
  end if;
  return new;
end $$;
create trigger posts_puan after insert on public.posts for each row execute function public.puan_gonderi();

-- Moderasyonla kaldırılan gönderiden doğan tüm puanlar geri alınır.
create function public.puan_gonderi_kaldirildi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.puan_olaylari where post_id = new.id;
  return new;
end $$;
create trigger posts_puan_geri after update of removed_at on public.posts
  for each row when (old.removed_at is null and new.removed_at is not null) execute function public.puan_gonderi_kaldirildi();

-- Yorum 1 puan (günde en çok 10; kendi gönderine yazdığın yorum sayılmaz).
create function public.puan_yorum() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id;
  if v_sahip is not null and v_sahip <> new.author_id then
    perform public.puan_ver(new.author_id, 'yorum', 1, new.post_id, null, 10);
  end if;
  return new;
end $$;
create trigger post_comments_puan after insert on public.post_comments for each row execute function public.puan_yorum();

-- Aldığın selam 1 puan (farklı kişilerden, günde en çok 30; kendi selamın sayılmaz).
create function public.puan_selam() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id;
  if v_sahip is not null and v_sahip <> new.user_id then
    perform public.puan_ver(v_sahip, 'selam_aldi', 1, new.post_id, new.user_id, 30);
  end if;
  return new;
end $$;
create trigger post_salutes_puan after insert on public.post_salutes for each row execute function public.puan_selam();

-- Sürüş geri bildirimi: katılımcı 5 puan (sürüşe gerçekten katıldığı kanıtlanır), sürüş sahibi "iyiydi" başına 3 puan.
create function public.puan_geri_bildirim() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id;
  perform public.puan_ver(new.user_id, 'surus_katil', 5, new.post_id, null, null);
  if new.iyi and v_sahip is not null and v_sahip <> new.user_id then
    perform public.puan_ver(v_sahip, 'surus_iyi', 3, new.post_id, new.user_id, null);
  end if;
  return new;
end $$;
create trigger ride_feedback_puan after insert or update of iyi on public.ride_feedback
  for each row execute function public.puan_geri_bildirim();

-- Yol uyarısı oyu: oy veren 1 puan (günde en çok 5), "hâlâ orada" denen uyarının sahibi 1 puan (günde en çok 20).
create function public.puan_uyari_oyu() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id;
  perform public.puan_ver(new.user_id, 'uyari_oyu', 1, new.post_id, null, 5);
  if new.orada and v_sahip is not null and v_sahip <> new.user_id then
    perform public.puan_ver(v_sahip, 'uyari_dogrulandi', 1, new.post_id, new.user_id, 20);
  end if;
  return new;
end $$;
create trigger uyari_oylari_puan after insert or update of orada on public.uyari_oylari
  for each row execute function public.puan_uyari_oyu();

-- ───────────────────────── Sıralama ─────────────────────────
-- Dönem başlangıcı: 'hafta' = bu haftanın pazartesi 00:00'ı (İstanbul), diğer her değer = tüm zamanlar.
create function public.lig_baslangic(p_donem text) returns timestamptz
language sql stable set search_path = '' as $$
  select case when p_donem = 'hafta'
    then date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'
    else '-infinity'::timestamptz end;
$$;

-- Ligde görünen (tercihi açık), kısıtlı olmayan ve benimle engelleşmemiş herkesin sıralaması. Yalnız diğer fonksiyonlar çağırır.
create function public.lig_siralama(p_donem text) returns table (sira integer, user_id uuid, puan integer, son timestamptz)
language sql stable security definer set search_path = '' as $$
  with toplam as (
    select o.user_id, sum(o.puan)::int as puan, max(o.created_at) as son
    from public.puan_olaylari o
    join public.profiles p on p.id = o.user_id and p.lig_gorunur
    where o.created_at >= public.lig_baslangic(p_donem)
    group by o.user_id
  ), uygun as (
    select t.* from toplam t
    where not public.is_restricted(t.user_id)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = (select auth.uid()) and b.blocked_id = t.user_id)
           or (b.blocker_id = t.user_id and b.blocked_id = (select auth.uid()))
      )
  )
  -- Eşitlikte puana önce ulaşan öne geçer.
  select (row_number() over (order by u.puan desc, u.son asc, u.user_id))::int, u.user_id, u.puan, u.son from uygun u;
$$;
revoke all on function public.lig_siralama(text) from public, anon, authenticated;

create function public.lig_listesi(p_donem text default 'hafta')
returns table (sira integer, user_id uuid, display_name text, username text, avatar_path text, puan integer)
language sql stable security definer set search_path = '' as $$
  select s.sira, s.user_id, pr.display_name, pr.username, pr.avatar_path, s.puan
  from public.lig_siralama(p_donem) s
  join public.profiles pr on pr.id = s.user_id
  where s.sira <= 10
  order by s.sira;
$$;
revoke all on function public.lig_listesi(text) from public, anon;
grant execute on function public.lig_listesi(text) to authenticated;

-- Benim durumum: puanım, sıram (ligde görünmüyorsam boş), ilk 10'a girmek için gereken puan.
create function public.lig_benim(p_donem text default 'hafta')
returns table (puan integer, sira integer, gorunur boolean, kalan integer)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select sum(o.puan)::int from public.puan_olaylari o where o.user_id = (select auth.uid()) and o.created_at >= public.lig_baslangic(p_donem)), 0),
    (select s.sira from public.lig_siralama(p_donem) s where s.user_id = (select auth.uid())),
    coalesce((select p.lig_gorunur from public.profiles p where p.id = (select auth.uid())), true),
    coalesce((
      select greatest(0, s10.puan - coalesce((select sum(o.puan)::int from public.puan_olaylari o where o.user_id = (select auth.uid()) and o.created_at >= public.lig_baslangic(p_donem)), 0) + 1)
      from public.lig_siralama(p_donem) s10 where s10.sira = 10
    ), 0)
$$;
revoke all on function public.lig_benim(text) from public, anon;
grant execute on function public.lig_benim(text) to authenticated;

-- Ligde görünme tercihi (kapalıysa listede ve rozetlerde yer almaz; puan birikmeye devam eder).
create function public.ligde_gorun(p_gorunur boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set lig_gorunur = p_gorunur where id = (select auth.uid());
  return found;
end $$;
revoke all on function public.ligde_gorun(boolean) from public, anon;
grant execute on function public.ligde_gorun(boolean) to authenticated;
