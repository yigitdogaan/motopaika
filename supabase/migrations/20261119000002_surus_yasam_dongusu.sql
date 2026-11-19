-- Sürüş yaşam döngüsü, güven ve keşif:
--  1) Sürüş iptal edilince / başlamadan 1 saat önce / bittikten sonra katılımcılara bildirim
--  2) Sürüş sonrası geri bildirim ("İyiydi" / "Sorun oldu") ve profilde sürüş özeti
--  3) Bildirim tercihleri (tür bazında push kapatma) ve şehirdeki yeni sürüş bildirimi (isteğe bağlı)

-- ───────────────────────── Yeni bildirim türleri ─────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
           'warning', 'post_removed', 'account_suspended', 'account_banned',
           'ride_cancelled', 'ride_reminder', 'ride_feedback', 'new_ride')
);
-- Hatırlatma, geri bildirim ve yeni sürüş bildirimi aynı gönderi için bir kişiye yalnız bir kez gider.
create unique index notifications_surus_tekil_idx on public.notifications (user_id, type, post_id)
  where type in ('ride_reminder', 'ride_feedback', 'new_ride');

-- ───────────────────────── Bildirim tercihleri ─────────────────────────
-- Kapatılan tür için uygulama içi bildirim kalır, anlık bildirim (push) gitmez. yeni_surus varsayılan kapalıdır.
create table public.bildirim_tercihleri (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  selam boolean not null default true,
  yorum boolean not null default true,
  surus boolean not null default true,
  takip boolean not null default true,
  yeni_surus boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.bildirim_tercihleri enable row level security;
create policy "tercih_kendi_okur" on public.bildirim_tercihleri for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "tercih_kendi_ekler" on public.bildirim_tercihleri for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "tercih_kendi_gunceller" on public.bildirim_tercihleri for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ───────────────────────── 1) Sürüş iptali ─────────────────────────
-- Sahibi henüz bitmemiş bir sürüşü silince kabul edilmiş katılımcılara haber gider.
-- Gönderi silineceği için bildirim post_id taşımaz; sürüşün adı body'de durur. actor boştur (silinen hesaplarda yabancı anahtar hatası olmasın).
create function public.surus_iptal_bildirimi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.category = 'surus' and coalesce(old.starts_at, old.created_at) > now() - interval '12 hours' then
    begin
      insert into public.notifications (user_id, type, body)
      select rr.user_id, 'ride_cancelled', left(coalesce(nullif(old.place, ''), old.body), 80)
      from public.ride_requests rr
      where rr.post_id = old.id and rr.status = 'accepted' and rr.user_id <> old.author_id;
    exception when others then
      null;
    end;
  end if;
  return old;
end $$;
create trigger posts_surus_iptal before delete on public.posts
  for each row execute function public.surus_iptal_bildirimi();

-- ───────────────────────── Hatırlatma ve geri bildirim isteği ─────────────────────────
-- Planlı sürüş: başlangıca 60 dakika kala sahibine ve kabul edilen katılımcılara hatırlatma (en az 90 dk önceden kurulmuş sürüşlerde).
-- Sürüşten 3 saat sonra kabul edilen katılımcılardan "nasıldı?" geri bildirimi istenir (12 saat içinde).
create function public.surus_zamanli_bildirimler() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_k integer;
begin
  insert into public.notifications (user_id, type, post_id)
  select u.uid, 'ride_reminder', p.id
  from public.posts p
  cross join lateral (
    select p.author_id as uid
    union
    select rr.user_id from public.ride_requests rr where rr.post_id = p.id and rr.status = 'accepted'
  ) u
  where p.category = 'surus' and p.removed_at is null and p.ride_type = 'planned'
    and p.starts_at > now() and p.starts_at <= now() + interval '60 minutes'
    and p.created_at <= p.starts_at - interval '90 minutes'
  on conflict (user_id, type, post_id) where type in ('ride_reminder', 'ride_feedback', 'new_ride') do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  insert into public.notifications (user_id, type, actor_id, post_id)
  select rr.user_id, 'ride_feedback', p.author_id, p.id
  from public.posts p
  join public.ride_requests rr on rr.post_id = p.id and rr.status = 'accepted'
  where p.category = 'surus' and p.removed_at is null
    and coalesce(p.starts_at, p.created_at) <= now() - interval '3 hours'
    and coalesce(p.starts_at, p.created_at) > now() - interval '12 hours'
    and rr.user_id <> p.author_id
  on conflict (user_id, type, post_id) where type in ('ride_reminder', 'ride_feedback', 'new_ride') do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  return v_n;
end $$;
revoke all on function public.surus_zamanli_bildirimler() from public, anon, authenticated;

-- 10 dakikada bir çalışsın (pg_cron). Eklenti kapalıysa uyarı verir; panelden açıp bu bloğu yeniden çalıştırın.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('surus-zamanli-bildirimler') where exists (select 1 from cron.job where jobname = 'surus-zamanli-bildirimler');
  perform cron.schedule('surus-zamanli-bildirimler', '*/10 * * * *', 'select public.surus_zamanli_bildirimler()');
exception when others then
  raise notice 'pg_cron kurulamadı (%). Panel → Database → Extensions bölümünden pg_cron''u açıp bu bloğu yeniden çalıştırın.', sqlerrm;
end $$;

-- ───────────────────────── 2) Geri bildirim ve sürüş özeti ─────────────────────────
create table public.ride_feedback (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  iyi boolean not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.ride_feedback enable row level security;
-- Doğrudan erişim yok: yalnız aşağıdaki fonksiyonlar yazar/okur ("sorun oldu" yanıtları yalnız yönetimde görülür).

create function public.surus_geri_bildirim(p_post uuid, p_iyi boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ben uuid := (select auth.uid());
begin
  if v_ben is null then return false; end if;
  if not exists (
    select 1 from public.ride_requests rr join public.posts p on p.id = rr.post_id
    where rr.post_id = p_post and rr.user_id = v_ben and rr.status = 'accepted' and p.category = 'surus'
      and coalesce(p.starts_at, p.created_at) <= now()
  ) then
    return false;
  end if;
  insert into public.ride_feedback (post_id, user_id, iyi) values (p_post, v_ben, p_iyi)
    on conflict (post_id, user_id) do update set iyi = excluded.iyi, created_at = now();
  update public.notifications set read_at = now() where user_id = v_ben and type = 'ride_feedback' and post_id = p_post and read_at is null;
  return true;
end $$;
revoke all on function public.surus_geri_bildirim(uuid, boolean) from public, anon;
grant execute on function public.surus_geri_bildirim(uuid, boolean) to authenticated;

-- Hangi geri bildirimlerime yanıt verdim (bildirim ekranında düğmeler yerine "teşekkürler" göstermek için).
create function public.benim_geri_bildirimlerim(p_posts uuid[]) returns table (post_id uuid, iyi boolean)
language sql stable security definer set search_path = '' as $$
  select f.post_id, f.iyi from public.ride_feedback f where f.user_id = (select auth.uid()) and f.post_id = any (p_posts);
$$;
revoke all on function public.benim_geri_bildirimlerim(uuid[]) from public, anon;
grant execute on function public.benim_geri_bildirimlerim(uuid[]) to authenticated;

-- Profilde: biten sürüşlerden kaçına katıldı/açtı, açtığı sürüşlerde kaç kişi "iyiydi" dedi.
create function public.surus_ozeti(p_user uuid) returns table (surus integer, iyi integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::int from public.posts p
      where p.category = 'surus' and p.removed_at is null and coalesce(p.starts_at, p.created_at) <= now()
        and (p.author_id = p_user or exists (select 1 from public.ride_requests rr where rr.post_id = p.id and rr.user_id = p_user and rr.status = 'accepted'))),
    (select count(*)::int from public.ride_feedback f join public.posts p on p.id = f.post_id
      where p.author_id = p_user and f.iyi);
$$;
revoke all on function public.surus_ozeti(uuid) from public, anon;
grant execute on function public.surus_ozeti(uuid) to authenticated;

-- ───────────────────────── 3) Şehirdeki yeni sürüş bildirimi ─────────────────────────
-- Yalnız bunu açmış (bildirim_tercihleri.yeni_surus) ve aynı şehirdeki kullanıcılara; en çok 200 kişi, engelleşenler hariç.
create function public.yeni_surus_bildirimi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.category = 'surus' and new.city is not null then
    begin
      insert into public.notifications (user_id, type, actor_id, post_id)
      select t.user_id, 'new_ride', case when new.is_anonymous then null else new.author_id end, new.id
      from public.bildirim_tercihleri t
      join public.profiles pr on pr.id = t.user_id
      join public.cities c on c.id = pr.city_id
      where t.yeni_surus and c.name = new.city and t.user_id <> new.author_id
        and not exists (
          select 1 from public.user_blocks b
          where (b.blocker_id = t.user_id and b.blocked_id = new.author_id) or (b.blocker_id = new.author_id and b.blocked_id = t.user_id)
        )
      limit 200
      on conflict (user_id, type, post_id) where type in ('ride_reminder', 'ride_feedback', 'new_ride') do nothing;
    exception when others then
      null;
    end;
  end if;
  return new;
end $$;
create trigger posts_yeni_surus_bildirimi after insert on public.posts
  for each row execute function public.yeni_surus_bildirimi();
