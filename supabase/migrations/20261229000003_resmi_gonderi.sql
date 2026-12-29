-- "Roteri olarak paylaş": yönetim ekibi (moderatör ve üstü) gönderiyi Roteri adıyla ve logosuyla paylaşır,
-- bütün üyelere bildirim gider. Yetkiyi, günlük sınırı ve gizliliği sunucu sağlar; telefondaki düğme yalnız kolaylıktır.
-- Gerçek yazar akışta hiç görünmez; denetim günlüğünde (admin_audit, 'post.official') ve yönetim panelinde durur.
-- Yeniden çalıştırılabilir. Not: `supabase db push` KULLANILMAZ; SQL Editor'da bu dosya tek başına çalıştırılır.
begin;

alter table public.posts add column if not exists is_official boolean not null default false;

-- ───────────────────────── 1) Kim, ne sıklıkta ─────────────────────────

-- Sürüş ve artçı ilanı Roteri adıyla açılamaz: katılma isteklerini ve grup sohbetini gerçek bir kişi yönetir.
create or replace function public.resmi_gonderi_denetle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff('moderator') then raise exception 'RESMI_YETKI' using errcode = '42501'; end if;
  if new.category in ('surus', 'yolcu') then raise exception 'RESMI_TUR' using errcode = '22023'; end if;
  -- Aynı anda iki paylaşım sınırı aşmasın.
  perform pg_advisory_xact_lock(hashtext('resmi_gonderi'));
  -- Günde en çok 2 (ekibin tamamı, İstanbul günü). Günlükten sayılır: silinen gönderi hakkı geri vermez, bildirimi gitmiştir.
  if (select count(*) from public.admin_audit a where a.action = 'post.official'
        and a.created_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')) >= 2 then
    raise exception 'RESMI_SINIR' using errcode = 'P0001';
  end if;
  new.is_anonymous := false;
  new.motorcycle_id := null;
  return new;
end $$;
drop trigger if exists posts_resmi_denetle on public.posts;
create trigger posts_resmi_denetle before insert on public.posts
  for each row when (new.is_official) execute function public.resmi_gonderi_denetle();

-- Yönetimden ayrılan kişi eski resmî gönderisinin yazısını değiştiremez. Üç şikâyetle otomatik gizleme de resmî
-- gönderide çalışmaz (şikâyet yine yönetim kuyruğuna düşer); yönetici elle kaldırabilir.
create or replace function public.resmi_gonderi_koru() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_official is distinct from old.is_official then raise exception 'RESMI_YETKI' using errcode = '42501'; end if;
  if new.body is distinct from old.body and (select auth.uid()) is not null and not public.is_staff('moderator') then
    raise exception 'RESMI_YETKI' using errcode = '42501';
  end if;
  if old.removed_at is null and new.removed_at is not null and new.removed_reason like 'Otomatik:%' then return null; end if;
  return new;
end $$;
drop trigger if exists posts_resmi_koru on public.posts;
create trigger posts_resmi_koru before update on public.posts
  for each row when (old.is_official or new.is_official) execute function public.resmi_gonderi_koru();

-- ───────────────────────── 2) Herkese bildirim ─────────────────────────

-- Tür 'announcement': mevcut push fonksiyonu başlığı, metni ve gönderi kimliğini zaten taşır.
create or replace function public.resmi_gonderi_bildir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_metin text := btrim(regexp_replace(new.body, '\s+', ' ', 'g'));
  v_n integer;
begin
  if char_length(v_metin) > 160 then v_metin := rtrim(left(v_metin, 157)) || '...'; end if;
  insert into public.notifications (user_id, type, title, body, post_id)
  select p.id, 'announcement', 'Roteri', v_metin, new.id from public.profiles p;
  get diagnostics v_n = row_count;
  perform public._audit('post.official', 'post', new.id::text, jsonb_build_object('body', left(new.body, 120), 'sent', v_n));
  return null;
end $$;
drop trigger if exists posts_resmi_bildirim on public.posts;
create trigger posts_resmi_bildirim after insert on public.posts
  for each row when (new.is_official) execute function public.resmi_gonderi_bildir();

revoke all on function public.resmi_gonderi_denetle() from public, anon, authenticated;
revoke all on function public.resmi_gonderi_koru() from public, anon, authenticated;
revoke all on function public.resmi_gonderi_bildir() from public, anon, authenticated;

-- ───────────────────────── 3) Gerçek yazarı ele veren yollar kapanır ─────────────────────────

-- Takipçilere "X yeni bir gönderi paylaştı" ve "X senden bahsetti" gitmez; paylaşım lig puanı vermez.
drop trigger if exists posts_takip_bildirim on public.posts;
create trigger posts_takip_bildirim after insert on public.posts
  for each row when (not new.is_official) execute function public.bildirim_takip_gonderi();
drop trigger if exists posts_bahsetme_bildirim on public.posts;
create trigger posts_bahsetme_bildirim after insert on public.posts
  for each row when (not new.is_official) execute function public.bildirim_gonderi_bahsetme();
drop trigger if exists posts_puan on public.posts;
create trigger posts_puan after insert on public.posts
  for each row when (not new.is_official) execute function public.puan_gonderi();

-- Herkese bildirimle gelen selamlar da yazana lig puanı kazandırmaz.
create or replace function public.puan_selam() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id and not is_official;
  if v_sahip is not null and v_sahip <> new.user_id then
    perform public.puan_ver(v_sahip, 'selam_aldi', 1, new.post_id, new.user_id, 30);
  end if;
  return new;
end $$;

-- Uyarının "hâlâ orada" oyu: oy veren puanını alır, resmî uyarının yazarı almaz.
create or replace function public.puan_uyari_oyu() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select author_id into v_sahip from public.posts where id = new.post_id and not is_official;
  perform public.puan_ver(new.user_id, 'uyari_oyu', 1, new.post_id, null, 5);
  if new.orada and v_sahip is not null and v_sahip <> new.user_id then
    perform public.puan_ver(v_sahip, 'uyari_dogrulandi', 1, new.post_id, new.user_id, 20);
  end if;
  return new;
end $$;

-- ───────────────────────── 4) Akış görünümü: ad "Roteri", yazar bilgisi boş, sona is_official ─────────────────────────

-- Eski sürümler de adı "Roteri" görür. Yazarla engelleşmiş olan kişi de resmî gönderiyi görür.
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
  p.is_official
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

select 'Resmî gönderi' as bolum,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'feed_posts' and column_name = 'is_official')
        and (select count(*) from pg_trigger where tgrelid = 'public.posts'::regclass and tgname in ('posts_resmi_denetle', 'posts_resmi_koru', 'posts_resmi_bildirim')) = 3
    then 'tamam' else 'EKSİK' end as durum;
