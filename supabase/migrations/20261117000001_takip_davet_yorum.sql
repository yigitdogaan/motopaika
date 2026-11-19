-- 1) Biten sürüşlerin alınan davetleri silinir
-- 2) Aynı gönderiye yorum yazanlara, başkası yorum yazınca bildirim
-- 3) Takip sistemi: takip et / takipçi sayısı / takip edilen kişi gönderi paylaşınca bildirim (anonimler hariç)

-- ───────────────────────── Yeni bildirim türleri ─────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
           'warning', 'post_removed', 'account_suspended', 'account_banned')
);
-- Aynı kişi takibi bırakıp tekrar takip ederse bildirim (ve push) tekrar tekrar birikmesin.
create unique index notifications_takipci_idx on public.notifications (user_id, actor_id) where type = 'new_follower';

-- ───────────────────────── 1) Biten sürüş davetlerini temizle ─────────────────────────
-- Sürüş, başlangıcından (anlıkta paylaşımdan) 12 saat sonra biter. Biten sürüşte yanıtlanamayan
-- bekleyen/reddedilen katılma istekleri ve sahibine giden "katılmak istiyor" bildirimleri silinir.
-- Kabul edilenler (sohbet grubuna giren üyeler) korunur.
create function public.biten_surus_davetlerini_temizle() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_istek integer; v_bildirim integer;
begin
  with biten as (
    select id from public.posts
    where category = 'surus' and coalesce(starts_at, created_at) <= now() - interval '12 hours'
  ), s1 as (
    delete from public.ride_requests rr using biten b
    where rr.post_id = b.id and rr.status <> 'accepted'
    returning 1
  )
  select count(*) into v_istek from s1;

  with biten as (
    select id from public.posts
    where category = 'surus' and coalesce(starts_at, created_at) <= now() - interval '12 hours'
  ), s2 as (
    delete from public.notifications n using biten b
    where n.type = 'ride_request' and n.post_id = b.id
    returning 1
  )
  select count(*) into v_bildirim from s2;

  return v_istek + v_bildirim;
end $$;
revoke all on function public.biten_surus_davetlerini_temizle() from public, anon;
grant execute on function public.biten_surus_davetlerini_temizle() to authenticated;

-- Yarım saatte bir kendiliğinden çalışsın (pg_cron). Eklenti kapalıysa uyarı verir; istemci de uygulama açılınca çağırır.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('biten-surus-davetleri') where exists (select 1 from cron.job where jobname = 'biten-surus-davetleri');
  perform cron.schedule('biten-surus-davetleri', '*/30 * * * *', 'select public.biten_surus_davetlerini_temizle()');
exception when others then
  raise notice 'pg_cron kurulamadı (%). Panel → Database → Extensions bölümünden pg_cron''u açıp bu bloğu yeniden çalıştırın.', sqlerrm;
end $$;

-- Şimdiye kadar birikenleri de temizle
select public.biten_surus_davetlerini_temizle();

-- ───────────────────────── 2) Yorum bildirimi ─────────────────────────
-- Gönderi sahibine "yorum yaptı" (eskisi gibi); gönderiye daha önce yorum yazmış diğer kişilere "yorum yaptı" (comment_reply).
-- Okunmamış bir comment_reply'ı olan kişiye aynı gönderi için yenisi eklenmez (bildirim yağmuru olmasın). Engel olanlara gitmez.
create or replace function public.bildirim_yorum() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id;
  if v_sahip is not null and v_sahip <> new.author_id then
    insert into public.notifications (user_id, type, actor_id, post_id) values (v_sahip, 'comment', new.author_id, new.post_id);
  end if;

  insert into public.notifications (user_id, type, actor_id, post_id)
  select distinct c.author_id, 'comment_reply', new.author_id, new.post_id
  from public.post_comments c
  where c.post_id = new.post_id
    and c.author_id <> new.author_id
    and c.author_id is distinct from v_sahip
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = c.author_id and b.blocked_id = new.author_id)
         or (b.blocker_id = new.author_id and b.blocked_id = c.author_id)
    )
    and not exists (
      select 1 from public.notifications n
      where n.user_id = c.author_id and n.type = 'comment_reply' and n.post_id = new.post_id and n.read_at is null
    );
  return new;
end $$;

-- ───────────────────────── 3) Takip sistemi ─────────────────────────
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followed_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed_idx on public.follows (followed_id);
alter table public.follows enable row level security;

-- Kendi takip ilişkilerini görürsün; sayılar herkese takip_ozeti() ile açılır.
create policy "follows_ilgili_okur" on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, followed_id));
-- Engel (iki yönlü) varsa takip edilemez. Engeller RLS yüzünden satır düzeyinde görünmediği için güvenli bir fonksiyonla bakılır.
create function public.takip_ok(p_follower uuid, p_followed uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_follower and b.blocked_id = p_followed)
       or (b.blocker_id = p_followed and b.blocked_id = p_follower)
  );
$$;
revoke all on function public.takip_ok(uuid, uuid) from public, anon;
grant execute on function public.takip_ok(uuid, uuid) to authenticated;

create policy "follows_kendi_takip_eder" on public.follows for insert to authenticated
  with check ((select auth.uid()) = follower_id and public.takip_ok(follower_id, followed_id));
create policy "follows_kendi_birakir" on public.follows for delete to authenticated
  using ((select auth.uid()) = follower_id);

-- Engelleyince iki yönlü takip kalkar.
create function public.engelde_takibi_birak() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followed_id = new.blocked_id)
     or (follower_id = new.blocked_id and followed_id = new.blocker_id);
  return new;
end $$;
create trigger user_blocks_takibi_birak after insert on public.user_blocks
  for each row execute function public.engelde_takibi_birak();

-- Profil sayıları: takipçi, takip edilen ve ben takip ediyor muyum
create function public.takip_ozeti(p_user uuid)
returns table (takipci bigint, takip bigint, takip_ediyor boolean)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.follows where followed_id = p_user),
    (select count(*) from public.follows where follower_id = p_user),
    exists (select 1 from public.follows where follower_id = (select auth.uid()) and followed_id = p_user);
$$;
revoke all on function public.takip_ozeti(uuid) from public, anon;
grant execute on function public.takip_ozeti(uuid) to authenticated;

-- Yeni takipçi bildirimi
create function public.bildirim_yeni_takipci() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, actor_id) values (new.followed_id, 'new_follower', new.follower_id)
    on conflict (user_id, actor_id) where type = 'new_follower' do update set read_at = null, created_at = now();
  return new;
end $$;
create trigger follows_bildirim after insert on public.follows
  for each row execute function public.bildirim_yeni_takipci();

-- Takip ettiğin kişi gönderi paylaşınca bildirim (anonim gönderilerde kimlik ortaya çıkmasın diye gönderilmez)
create function public.bildirim_takip_gonderi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous then return new; end if;
  insert into public.notifications (user_id, type, actor_id, post_id)
  select f.follower_id, 'follow_post', new.author_id, new.id
  from public.follows f
  where f.followed_id = new.author_id;
  return new;
end $$;
create trigger posts_takip_bildirim after insert on public.posts
  for each row execute function public.bildirim_takip_gonderi();
