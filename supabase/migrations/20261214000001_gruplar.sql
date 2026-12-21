-- Gruplar (kulüpler): başvuruyla kurulan, yönetimin onayladığı kalıcı topluluklar.
-- Bir kişi en çok 3 gruba üye olur; adının yanında yalnız "görünen grubunun" etiketi görünür
-- ve lig puanı yalnız o gruba yazılır. Grubun kendi sohbeti (chat_rooms.kind = 'club') ve ligi vardır.
--
-- Geriye uyumlu: mevcut tablolara yalnız yeni sütun ve yeni kısıt değerleri eklenir, eski uygulama
-- sürümleri çalışmaya devam eder. Yazım yalnızca security definer fonksiyonlarla yapılır; RLS açıktır.
-- Uygulamadan önce veritabanı yedeği alın; önce bu migration, sonra uygulama sürümü yayınlanır.

-- ───────────────────────── Etiket yardımcıları ─────────────────────────

-- Etiketi tek biçime getirir: baştaki # atılır, Türkçe harfler korunarak büyük harfe çevrilir (şile → ŞİLE).
create or replace function public.grup_etiket_duzelt(p text)
returns text language sql immutable set search_path = '' as $$
  select upper(translate(regexp_replace(btrim(coalesce(p, '')), '^#+', ''), 'iışçğöü', 'İIŞÇĞÖÜ'));
$$;

-- Benzersizlik anahtarı: Türkçe harfler sadeleştirilir (ŞİLE ile SILE aynı sayılır).
create or replace function public.grup_etiket_norm(p text)
returns text language sql immutable set search_path = '' as $$
  select translate(public.grup_etiket_duzelt(p), 'ÇĞİÖŞÜ', 'CGIOSU');
$$;

-- ───────────────────────── Tablolar ─────────────────────────

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 30),
  tag text not null check (tag ~ '^[A-ZÇĞİÖŞÜ0-9]{2,5}$'),
  tag_norm text not null,
  photo_path text,
  description text check (char_length(description) <= 160),
  city_id smallint references public.cities (id),
  join_mode text not null default 'approval' check (join_mode in ('approval')),
  owner_id uuid references public.profiles (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'suspended', 'closed')),
  reject_reason text check (char_length(reject_reason) <= 300),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  chat_room_id uuid references public.chat_rooms (id) on delete set null,
  member_count integer not null default 0,
  max_members integer not null default 300,
  transfer_to uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  closed_at timestamptz
);
-- Etiket; bekleyen, aktif ve askıdaki gruplar arasında tekil.
create unique index if not exists groups_etiket_tekil on public.groups (tag_norm) where status in ('pending', 'active', 'suspended');
-- Kişi başına tek bekleyen başvuru.
create unique index if not exists groups_tek_basvuru on public.groups (owner_id) where status = 'pending';
create index if not exists groups_durum_idx on public.groups (status, created_at desc);
create index if not exists groups_sohbet_idx on public.groups (chat_room_id);
create index if not exists groups_kurucu_idx on public.groups (owner_id);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_kisi_idx on public.group_members (user_id);
create unique index if not exists group_members_tek_kurucu on public.group_members (group_id) where role = 'owner';

create table if not exists public.group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  note text check (char_length(note) <= 140),
  -- removed: üyenin gruptan çıkarıldığı kayıt (30 günlük bekleme bundan hesaplanır).
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'removed')),
  decided_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists group_join_requests_tek_bekleyen on public.group_join_requests (group_id, user_id) where status = 'pending';
create index if not exists group_join_requests_kisi_idx on public.group_join_requests (user_id, created_at desc);
create index if not exists group_join_requests_grup_idx on public.group_join_requests (group_id, status, created_at);

create table if not exists public.group_change_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  new_name text check (char_length(new_name) between 3 and 30),
  new_tag text check (new_tag ~ '^[A-ZÇĞİÖŞÜ0-9]{2,5}$'),
  new_tag_norm text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reject_reason text check (char_length(reject_reason) <= 300),
  requested_by uuid references public.profiles (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (new_name is not null or new_tag is not null)
);
create unique index if not exists group_change_requests_tek_bekleyen on public.group_change_requests (group_id) where status = 'pending';

create table if not exists public.reserved_tags (
  tag_norm text primary key,
  note text,
  -- Boşsa kalıcı; doluysa o tarihe kadar ayrılmış (kapatılan grubun etiketi 90 gün).
  until timestamptz,
  created_at timestamptz not null default now()
);
insert into public.reserved_tags (tag_norm, note) values
  ('ADMIN', 'Resmî'), ('EKIP', 'Resmî'), ('RESMI', 'Resmî'), ('MOD', 'Resmî'), ('MODS', 'Resmî'),
  ('ROTER', 'Roteri'), ('RTR', 'Roteri'), ('YONET', 'Resmî'), ('DSTK', 'Resmî'), ('DESTE', 'Resmî')
on conflict (tag_norm) do nothing;

create table if not exists public.group_reports (
  group_id uuid not null references public.groups (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text check (char_length(reason) <= 100),
  detail text check (char_length(detail) <= 300),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  handler_note text,
  created_at timestamptz not null default now(),
  primary key (group_id, reporter_id)
);
create index if not exists group_reports_durum_idx on public.group_reports (status, created_at desc);

-- ───────────────────────── Mevcut tablolarda değişiklik ─────────────────────────

-- Görünen grup: adın yanındaki etiket ve lig puanının yazıldığı grup. 7 günde bir elle değişir.
alter table public.profiles add column if not exists gorunen_grup_id uuid references public.groups (id) on delete set null;
alter table public.profiles add column if not exists gorunen_grup_degisti timestamptz;

-- Kullanıcı profilini doğrudan güncelleyebildiği için görünen grup sütunları yalnız fonksiyonlarla değişir.
create or replace function public.profil_grup_koru()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.gorunen_grup_id := null;
      new.gorunen_grup_degisti := null;
    else
      new.gorunen_grup_id := old.gorunen_grup_id;
      new.gorunen_grup_degisti := old.gorunen_grup_degisti;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_grup_koru on public.profiles;
create trigger profiles_grup_koru before insert or update on public.profiles
  for each row execute function public.profil_grup_koru();

-- Sohbet: grup sohbeti için yeni oda türü ve sistem mesajı.
alter table public.chat_rooms drop constraint if exists chat_rooms_kind_check;
alter table public.chat_rooms add constraint chat_rooms_kind_check check (kind in ('group', 'dm', 'club'));

alter table public.chat_members add column if not exists joined_at timestamptz not null default now();
alter table public.chat_members add column if not exists muted_until timestamptz;
alter table public.chat_members add column if not exists last_push_at timestamptz;

-- Üye kendi satırında yalnız okundu ve sessize alma bilgisini değiştirebilir.
create or replace function public.sohbet_uyesi_koru()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.room_id := old.room_id;
    new.user_id := old.user_id;
    new.role := old.role;
    new.joined_at := old.joined_at;
    new.last_push_at := old.last_push_at;
  end if;
  return new;
end $$;
drop trigger if exists chat_members_koru on public.chat_members;
create trigger chat_members_koru before update on public.chat_members
  for each row execute function public.sohbet_uyesi_koru();

alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('text', 'image', 'location', 'system'));
alter table public.chat_messages drop constraint if exists chat_messages_icerik_check;
alter table public.chat_messages add constraint chat_messages_icerik_check check (
  char_length(body) <= 1000 and (
    (kind = 'text' and char_length(body) >= 1)
    or (kind = 'image' and media_path is not null)
    or (kind = 'location' and lat is not null and lng is not null)
    or (kind = 'system' and char_length(body) >= 1)
  )
);

-- Puan defteri: puan oluştuğu anda kişinin görünen grubuna yazılır.
alter table public.puan_olaylari add column if not exists grup_id uuid references public.groups (id) on delete set null;
create index if not exists puan_olaylari_grup_idx on public.puan_olaylari (grup_id, created_at) where grup_id is not null;

-- Bildirimler: grup türleri ve ilgili grup.
alter table public.notifications add column if not exists group_id uuid references public.groups (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
  'warning', 'post_removed', 'account_suspended', 'account_banned', 'ride_cancelled', 'ride_reminder', 'ride_feedback',
  'new_ride', 'ride_weather', 'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed', 'announcement', 'daily_weather',
  'group_application', 'group_approved', 'group_rejected', 'group_change_result', 'group_join_request', 'group_join_accepted',
  'group_join_declined', 'group_removed', 'group_role', 'group_transfer', 'group_closed'
));

alter table public.bildirim_tercihleri add column if not exists grup boolean not null default true;
alter table public.bildirim_tercihleri add column if not exists grup_sohbet boolean not null default true;

-- Otomatik fotoğraf denetimi günlüğü: grup fotoğrafı türü.
alter table public.auto_moderation_log drop constraint if exists auto_moderation_log_kind_check;
alter table public.auto_moderation_log add constraint auto_moderation_log_kind_check check (kind in ('post_photo', 'chat_photo', 'group_photo'));

-- ───────────────────────── İç yardımcılar ─────────────────────────

create or replace function public._grup_rol(p_grup uuid, p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.group_members where group_id = p_grup and user_id = p_user;
$$;

-- Kişinin dolu grup yeri: üyelikler + bekleyen katılma istekleri + bekleyen grup başvurusu (en çok 3).
create or replace function public._grup_yer(p_user uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (
    (select count(*) from public.group_members gm join public.groups g on g.id = gm.group_id
      where gm.user_id = p_user and g.status in ('active', 'suspended'))
    + (select count(*) from public.group_join_requests r join public.groups g on g.id = r.group_id
      where r.user_id = p_user and r.status = 'pending' and g.status = 'active')
    + (select count(*) from public.groups g where g.owner_id = p_user and g.status = 'pending')
  )::int;
$$;

create or replace function public._grup_uyelik_sayisi(p_user uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.group_members gm join public.groups g on g.id = gm.group_id
  where gm.user_id = p_user and g.status in ('active', 'suspended');
$$;

create or replace function public._grup_bildir(p_user uuid, p_type text, p_group uuid, p_actor uuid, p_title text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, type, actor_id, group_id, title, body)
  values (p_user, p_type, p_actor, p_group, left(p_title, 80), left(p_body, 200));
exception when others then
  null; -- bildirim yazılamaması asıl işlemi bozmasın
end $$;

-- Yetkililere bildirim: bir yetkiliye günde en çok bir grup bildirimi (başvuru sayısı panelde zaten görünür).
create or replace function public._grup_yetkililere_bildir(p_group uuid, p_actor uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, actor_id, group_id, title, body)
  select s.user_id, 'group_application', p_actor, p_group, 'Grup başvurusu', left(p_body, 200)
  from public.staff s
  where s.user_id is distinct from p_actor
    and not exists (
      select 1 from public.notifications n
      where n.user_id = s.user_id and n.type = 'group_application' and n.created_at > now() - interval '24 hours'
    );
exception when others then
  null;
end $$;

-- Grup sohbetine gri sistem mesajı ("Ali gruba katıldı").
create or replace function public._grup_sistem_mesaji(p_group uuid, p_actor uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  select chat_room_id into v_room from public.groups where id = p_group;
  if v_room is null or p_actor is null then return; end if;
  if not exists (select 1 from public.profiles where id = p_actor) then return; end if;
  insert into public.chat_messages (room_id, sender_id, body, kind) values (v_room, p_actor, left(p_body, 200), 'system');
exception when others then
  null;
end $$;

create or replace function public._kisi_adi(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(display_name, ''), username) from public.profiles where id = p_user;
$$;

-- Görünen grup geçersizse (ayrıldı, grup kapandı) en eski aktif grubuna geçer; hiç yoksa boşalır.
create or replace function public._gorunen_grup_duzelt(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_simdiki uuid;
  v_yeni uuid;
begin
  -- Hesabı silinen kişinin satırına dokunulmaz (silme sırasında aynı satırı güncellemek hata verir).
  if current_setting('roteri.silinen_kisi', true) = p_user::text then return; end if;
  select gorunen_grup_id into v_simdiki from public.profiles where id = p_user;
  if not found then return; end if;
  if v_simdiki is not null and exists (
    select 1 from public.group_members gm join public.groups g on g.id = gm.group_id
    where gm.user_id = p_user and gm.group_id = v_simdiki and g.status in ('active', 'suspended')
  ) then return; end if;
  select gm.group_id into v_yeni
  from public.group_members gm join public.groups g on g.id = gm.group_id
  where gm.user_id = p_user and g.status = 'active'
  order by gm.joined_at limit 1;
  -- Kendiliğinden yapılan değişiklik 7 günlük sınırı başlatmaz.
  update public.profiles set gorunen_grup_id = v_yeni, gorunen_grup_degisti = null
  where id = p_user and gorunen_grup_id is distinct from v_yeni;
end $$;

-- ───────────────────────── Üyelik tetikleyicileri ─────────────────────────

create or replace function public.grup_uyelik_eklendi()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_g record;
begin
  select id, status, chat_room_id into v_g from public.groups where id = new.group_id;
  update public.groups set member_count = (select count(*) from public.group_members where group_id = new.group_id)
  where id = new.group_id;
  if v_g.chat_room_id is not null then
    insert into public.chat_members (room_id, user_id, role, joined_at, last_read_at)
    values (v_g.chat_room_id, new.user_id, case when new.role = 'owner' then 'owner' else 'member' end, now(), now())
    on conflict (room_id, user_id) do update set role = excluded.role;
  end if;
  if new.role <> 'owner' then
    perform public._grup_sistem_mesaji(new.group_id, new.user_id, coalesce(public._kisi_adi(new.user_id), 'Bir sürücü') || ' gruba katıldı');
  end if;
  perform public._gorunen_grup_duzelt(new.user_id);
  return new;
end $$;

create or replace function public.grup_uyelik_silindi()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_g record;
  v_ad text;
begin
  select id, status, chat_room_id into v_g from public.groups where id = old.group_id;
  if not found then return old; end if; -- grup siliniyor
  update public.groups set member_count = (select count(*) from public.group_members where group_id = old.group_id)
  where id = old.group_id;
  -- Kapatılan grubun sohbeti salt okunur kalır; üyeler sohbetten çıkarılmaz.
  if v_g.status <> 'closed' then
    if v_g.chat_room_id is not null then
      delete from public.chat_members where room_id = v_g.chat_room_id and user_id = old.user_id;
    end if;
    v_ad := public._kisi_adi(old.user_id);
    if v_g.status = 'active' and v_ad is not null then
      perform public._grup_sistem_mesaji(old.group_id, old.user_id,
        v_ad || case when current_setting('roteri.grup_cikarma', true) = 'evet' then ' gruptan çıkarıldı' else ' gruptan ayrıldı' end);
    end if;
  end if;
  perform public._gorunen_grup_duzelt(old.user_id);
  return old;
end $$;

create or replace function public.grup_rol_degisti()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  select chat_room_id into v_room from public.groups where id = new.group_id;
  if v_room is not null then
    update public.chat_members set role = case when new.role = 'owner' then 'owner' else 'member' end
    where room_id = v_room and user_id = new.user_id;
  end if;
  return new;
end $$;

drop trigger if exists group_members_eklendi on public.group_members;
create trigger group_members_eklendi after insert on public.group_members
  for each row execute function public.grup_uyelik_eklendi();
drop trigger if exists group_members_silindi on public.group_members;
create trigger group_members_silindi after delete on public.group_members
  for each row execute function public.grup_uyelik_silindi();
drop trigger if exists group_members_rol on public.group_members;
create trigger group_members_rol after update of role on public.group_members
  for each row when (old.role is distinct from new.role) execute function public.grup_rol_degisti();

-- Puan oluştuğu anda kişinin görünen (aktif ve üyesi olduğu) grubuna yazılır.
create or replace function public.puan_grubu_yaz()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.grup_id is null then
    select g.id into new.grup_id
    from public.profiles p
    join public.groups g on g.id = p.gorunen_grup_id and g.status = 'active'
    join public.group_members gm on gm.group_id = g.id and gm.user_id = p.id
    where p.id = new.user_id;
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists puan_olaylari_grup on public.puan_olaylari;
create trigger puan_olaylari_grup before insert on public.puan_olaylari
  for each row execute function public.puan_grubu_yaz();

-- ───────────────────────── Kapatma ve devir (iç) ─────────────────────────

create or replace function public._grup_kapat(p_id uuid, p_actor uuid, p_neden text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_g public.groups%rowtype;
  r record;
begin
  select * into v_g from public.groups where id = p_id for update;
  if not found or v_g.status = 'closed' then return; end if;
  if v_g.status in ('pending', 'rejected') then
    delete from public.groups where id = p_id;
    return;
  end if;
  perform public._grup_sistem_mesaji(p_id, coalesce(p_actor, v_g.owner_id), 'Grup kapatıldı');
  update public.groups set status = 'closed', closed_at = now(), transfer_to = null where id = p_id;
  -- Etiket 90 gün boyunca başka bir gruba verilmez.
  insert into public.reserved_tags (tag_norm, note, until)
  values (v_g.tag_norm, left('Kapatılan grup: ' || v_g.name, 120), now() + interval '90 days')
  on conflict (tag_norm) do update
    set until = case when public.reserved_tags.until is null then null else greatest(public.reserved_tags.until, excluded.until) end;
  for r in select user_id from public.group_members where group_id = p_id loop
    if r.user_id is distinct from p_actor then
      perform public._grup_bildir(r.user_id, 'group_closed', p_id, p_actor, 'Grup kapatıldı',
        v_g.name || ' artık aktif değil' || coalesce('. ' || nullif(p_neden, ''), ''));
    end if;
  end loop;
  -- Üyelikler silinir: etiketler kalkar, yerler boşalır. Sohbet üyelikleri kalır (salt okunur, 30 gün sonra silinir).
  delete from public.group_members where group_id = p_id;
  update public.group_join_requests set status = 'cancelled', decided_at = now() where group_id = p_id and status = 'pending';
  update public.group_change_requests set status = 'cancelled', decided_at = now() where group_id = p_id and status = 'pending';
end $$;

-- Kuruculuğu bir üyeye geçirir; eski kurucu grup yöneticisi olur (hâlâ üyeyse).
create or replace function public._grup_kurucu_yap(p_id uuid, p_yeni uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_eski uuid;
begin
  select owner_id into v_eski from public.groups where id = p_id;
  update public.group_members set role = 'admin' where group_id = p_id and role = 'owner';
  update public.group_members set role = 'owner' where group_id = p_id and user_id = p_yeni;
  update public.groups set owner_id = p_yeni, transfer_to = null where id = p_id;
  update public.chat_rooms set owner_id = p_yeni where id = (select chat_room_id from public.groups where id = p_id);
end $$;

-- Kurucu hesabını silerse: en eski grup yöneticisi, o yoksa en eski üye kurucu olur; üye yoksa grup kapanır.
create or replace function public.grup_kurucu_silinirken()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  g record;
  v_yeni uuid;
begin
  perform set_config('roteri.silinen_kisi', old.id::text, true);
  delete from public.groups where owner_id = old.id and status in ('pending', 'rejected');
  for g in select id, name from public.groups where owner_id = old.id and status in ('active', 'suspended') loop
    select gm.user_id into v_yeni from public.group_members gm
    where gm.group_id = g.id and gm.user_id <> old.id
    order by (gm.role = 'admin') desc, gm.joined_at
    limit 1;
    if v_yeni is null then
      perform public._grup_kapat(g.id, null, 'Kurucu hesabını sildi');
    else
      perform public._grup_kurucu_yap(g.id, v_yeni);
      perform public._grup_bildir(v_yeni, 'group_role', g.id, null, 'Kurucu oldun', g.name || ' grubunun kurucusu artık sensin');
    end if;
  end loop;
  return old;
exception when others then
  return old;
end $$;
drop trigger if exists profiles_grup_kurucu on public.profiles;
create trigger profiles_grup_kurucu before delete on public.profiles
  for each row execute function public.grup_kurucu_silinirken();

-- ───────────────────────── Sohbet kuralları (grup sohbeti) ─────────────────────────

-- Yeni üye grup sohbetini katıldığı andan itibaren görür.
create or replace function public.kulup_mesaji_gorunur(p_room uuid, p_at timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.chat_members cm join public.chat_rooms r on r.id = cm.room_id
    where cm.room_id = p_room and cm.user_id = (select auth.uid()) and r.kind = 'club' and cm.joined_at > p_at
  );
$$;

-- Askıdaki ya da kapatılmış grubun sohbetine yazılmaz.
create or replace function public.kulup_yazilabilir(p_room uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when r.kind <> 'club' then true
      else exists (select 1 from public.groups g where g.chat_room_id = r.id and g.status = 'active') end
    from public.chat_rooms r where r.id = p_room
  ), true);
$$;

-- Grup sohbetinden ancak gruptan ayrılarak çıkılır (kapatılmış grupta serbest).
create or replace function public.kulup_ayrilabilir(p_room uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when r.kind <> 'club' then true
      else not exists (select 1 from public.groups g where g.chat_room_id = r.id and g.status in ('active', 'suspended')) end
    from public.chat_rooms r where r.id = p_room
  ), true);
$$;

drop policy if exists kulup_katilmadan_oncesi_gizli on public.chat_messages;
create policy kulup_katilmadan_oncesi_gizli on public.chat_messages as restrictive for select to authenticated
  using (public.kulup_mesaji_gorunur(room_id, created_at));
drop policy if exists kulup_yazma_kurali on public.chat_messages;
create policy kulup_yazma_kurali on public.chat_messages as restrictive for insert to authenticated
  with check (kind <> 'system' and public.kulup_yazilabilir(room_id));
drop policy if exists kulup_sohbetinden_ayrilma on public.chat_members;
create policy kulup_sohbetinden_ayrilma on public.chat_members as restrictive for delete to authenticated
  using (public.kulup_ayrilabilir(room_id));

-- ───────────────────────── Uygulama: başvuru ─────────────────────────

-- Sonuç: musait | gecersiz | uygunsuz | ayrilmis | alinmis. p_grup verilirse o grubun kendi etiketi sayılmaz.
create or replace function public.grup_etiket_musait(p_tag text, p_grup uuid default null)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_tag text := public.grup_etiket_duzelt(p_tag);
  v_norm text;
begin
  if v_tag !~ '^[A-ZÇĞİÖŞÜ0-9]{2,5}$' then return 'gecersiz'; end if;
  v_norm := public.grup_etiket_norm(v_tag);
  if public.moderasyon_kufur_var(v_tag) or public.moderasyon_kufur_var(v_norm) then return 'uygunsuz'; end if;
  if exists (select 1 from public.reserved_tags r where r.tag_norm = v_norm and (r.until is null or r.until > now())) then
    return 'ayrilmis';
  end if;
  if exists (
    select 1 from public.groups g
    where g.tag_norm = v_norm and g.status in ('pending', 'active', 'suspended') and g.id is distinct from p_grup
  ) or exists (
    select 1 from public.group_change_requests c
    where c.new_tag_norm = v_norm and c.status = 'pending' and c.group_id is distinct from p_grup
  ) then
    return 'alinmis';
  end if;
  return 'musait';
end $$;

create or replace function public.grup_basvur(p_ad text, p_etiket text, p_foto text, p_aciklama text, p_sehir smallint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_ad text := btrim(coalesce(p_ad, ''));
  v_tag text := public.grup_etiket_duzelt(p_etiket);
  v_acik text := nullif(btrim(coalesce(p_aciklama, '')), '');
  v_durum text;
  v_id uuid;
begin
  if v_me is null then raise exception 'giris gerekli'; end if;
  if public.is_restricted(v_me) then raise exception 'kisitli'; end if;
  if exists (select 1 from public.groups where owner_id = v_me and status = 'pending') then raise exception 'bekleyen basvuru var'; end if;
  if public._grup_yer(v_me) >= 3 then raise exception 'grup siniri'; end if;
  if char_length(v_ad) < 3 or char_length(v_ad) > 30 then raise exception 'gecersiz ad'; end if;
  if v_acik is not null and char_length(v_acik) > 160 then raise exception 'aciklama uzun'; end if;
  if p_foto is null or (storage.foldername(p_foto))[1] is distinct from v_me::text then raise exception 'gecersiz foto'; end if;
  if public.moderasyon_kufur_var(v_ad) or public.moderasyon_kufur_var(coalesce(v_acik, '')) then raise exception 'uygunsuz icerik'; end if;
  v_durum := public.grup_etiket_musait(v_tag);
  if v_durum <> 'musait' then raise exception 'etiket %', v_durum; end if;
  insert into public.groups (name, tag, tag_norm, photo_path, description, city_id, owner_id)
  values (v_ad, v_tag, public.grup_etiket_norm(v_tag), p_foto, v_acik, p_sehir, v_me)
  returning id into v_id;
  perform public._grup_yetkililere_bildir(v_id, v_me, v_ad || ' (#' || v_tag || ') onay bekliyor');
  return v_id;
exception when unique_violation then
  raise exception 'etiket alinmis';
end $$;

create or replace function public.grup_basvuru_geri_al()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.groups where owner_id = (select auth.uid()) and status = 'pending';
end $$;

-- Son başvurum: bekleyen ya da son 30 günde reddedilen (form eski bilgilerle ve gerekçeyle dolar).
create or replace function public.benim_grup_basvurum()
returns table (id uuid, name text, tag text, photo_path text, description text, city_id smallint, status text, reject_reason text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.tag, g.photo_path, g.description, g.city_id, g.status, g.reject_reason, g.created_at
  from public.groups g
  where g.owner_id = (select auth.uid())
    and (g.status = 'pending' or (g.status = 'rejected' and g.reviewed_at > now() - interval '30 days'))
  order by g.created_at desc
  limit 1;
$$;

-- ───────────────────────── Grup ligi ─────────────────────────

-- Grubun dönem puanı: o dönemde en çok katkı veren 15 üyenin toplamı. Listede en az 3 üyeli aktif gruplar.
create or replace function public.grup_lig_siralama(p_donem text)
returns table (sira integer, group_id uuid, puan integer, katkici integer)
language sql stable security definer set search_path = '' as $$
  with katki as (
    select o.grup_id, o.user_id, sum(o.puan)::int as puan
    from public.puan_olaylari o
    where o.grup_id is not null and o.created_at >= public.lig_baslangic(p_donem)
    group by o.grup_id, o.user_id
  ), sirali as (
    select k.*, row_number() over (partition by k.grup_id order by k.puan desc, k.user_id) as rn
    from katki k
    where not public.is_restricted(k.user_id)
  ), toplam as (
    select s.grup_id, sum(s.puan)::int as puan, count(*)::int as n from sirali s where s.rn <= 15 group by s.grup_id
  )
  select (row_number() over (order by t.puan desc, g.approved_at asc, g.id))::int, g.id, t.puan, t.n
  from toplam t
  join public.groups g on g.id = t.grup_id
  where g.status = 'active' and g.member_count >= 3;
$$;

create or replace function public.grup_lig_listesi(p_donem text default 'hafta')
returns table (sira integer, group_id uuid, name text, tag text, photo_path text, member_count integer, puan integer)
language sql stable security definer set search_path = '' as $$
  select s.sira, g.id, g.name, g.tag, g.photo_path, g.member_count, s.puan
  from public.grup_lig_siralama(p_donem) s
  join public.groups g on g.id = s.group_id
  where s.sira <= 20
  order by s.sira;
$$;

-- Görünen grubumun sırası, puanı, ilk 10'a kalan puan ve bu dönem en çok katkı veren 3 üye.
create or replace function public.grup_lig_benim(p_donem text default 'hafta')
returns table (group_id uuid, name text, tag text, photo_path text, member_count integer, sira integer, puan integer, kalan integer, benim_katki integer, katkilar jsonb)
language sql stable security definer set search_path = '' as $$
  with g as (
    select gr.* from public.profiles p
    join public.groups gr on gr.id = p.gorunen_grup_id and gr.status = 'active'
    where p.id = (select auth.uid())
  ), s as (
    select * from public.grup_lig_siralama(p_donem)
  ), puanim as (
    select coalesce(sum(o.puan), 0)::int as p from public.puan_olaylari o, g
    where o.grup_id = g.id and o.created_at >= public.lig_baslangic(p_donem)
  )
  select g.id, g.name, g.tag, g.photo_path, g.member_count,
    (select s.sira from s where s.group_id = g.id),
    coalesce((select s.puan from s where s.group_id = g.id), 0),
    coalesce((select greatest(0, s10.puan - coalesce((select s.puan from s where s.group_id = g.id), 0) + 1) from s s10 where s10.sira = 20), 0),
    coalesce((select sum(o.puan)::int from public.puan_olaylari o
      where o.grup_id = g.id and o.user_id = (select auth.uid()) and o.created_at >= public.lig_baslangic(p_donem)), 0),
    coalesce((
      select jsonb_agg(jsonb_build_object('user_id', k.user_id, 'ad', coalesce(nullif(pr.display_name, ''), pr.username), 'avatar_path', pr.avatar_path, 'puan', k.puan) order by k.puan desc)
      from (
        select o.user_id, sum(o.puan)::int as puan from public.puan_olaylari o
        where o.grup_id = g.id and o.created_at >= public.lig_baslangic(p_donem)
        group by o.user_id order by 2 desc limit 3
      ) k join public.profiles pr on pr.id = k.user_id and pr.lig_gorunur
    ), '[]'::jsonb)
  from g;
$$;

-- ───────────────────────── Uygulama: listeleme ve profil ─────────────────────────

create or replace function public.grup_listesi(p_arama text default null, p_sehir smallint default null, p_siralama text default 'puan', p_limit integer default 30, p_offset integer default 0)
returns table (id uuid, name text, tag text, photo_path text, city text, city_id smallint, member_count integer, sira integer, puan integer, durum text, kurulus timestamptz)
language sql stable security definer set search_path = '' as $$
  with lig as (select * from public.grup_lig_siralama('hafta')),
  a as (select nullif(btrim(coalesce(p_arama, '')), '') as q)
  select g.id, g.name, g.tag, g.photo_path, c.name, g.city_id, g.member_count, l.sira, coalesce(l.puan, 0),
    case
      when exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = (select auth.uid())) then 'uye'
      when exists (select 1 from public.group_join_requests r where r.group_id = g.id and r.user_id = (select auth.uid()) and r.status = 'pending') then 'istek'
      else null
    end,
    coalesce(g.approved_at, g.created_at)
  from public.groups g
  cross join a
  left join public.cities c on c.id = g.city_id
  left join lig l on l.group_id = g.id
  where g.status = 'active'
    and (p_sehir is null or g.city_id = p_sehir)
    and (
      a.q is null
      or g.tag_norm like public.grup_etiket_norm(a.q) || '%'
      or public.moderasyon_normallestir(g.name) like '%' || public.moderasyon_normallestir(ltrim(a.q, '#')) || '%'
    )
  order by
    case when p_siralama = 'uye' then g.member_count end desc nulls last,
    case when p_siralama = 'yeni' then coalesce(g.approved_at, g.created_at) end desc nulls last,
    coalesce(l.puan, 0) desc, g.member_count desc, g.name
  limit greatest(least(p_limit, 50), 1) offset greatest(p_offset, 0);
$$;

create or replace function public.grup_detay(p_id uuid)
returns table (
  id uuid, name text, tag text, photo_path text, description text, city_id smallint, city text, member_count integer,
  max_members integer, status text, kurulus timestamptz, owner_id uuid, owner_ad text, owner_kullanici text,
  benim_rol text, istek_durumu text, bekleme_bitis timestamptz, yer_dolu boolean, sira integer, puan integer,
  chat_room_id uuid, bekleyen_istek integer, devir_bana boolean, devir_kime uuid, gorunen boolean,
  degisiklik_ad text, degisiklik_etiket text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_rol text := public._grup_rol(p_id, v_me);
begin
  return query
  select g.id, g.name, g.tag, g.photo_path, g.description, g.city_id, c.name, g.member_count, g.max_members, g.status,
    coalesce(g.approved_at, g.created_at), g.owner_id, coalesce(nullif(o.display_name, ''), o.username), o.username,
    v_rol,
    (select 'pending'::text from public.group_join_requests r where r.group_id = g.id and r.user_id = v_me and r.status = 'pending' limit 1),
    (select max(case when r.status = 'declined' then r.decided_at + interval '7 days' else r.decided_at + interval '30 days' end)
       from public.group_join_requests r
      where r.group_id = g.id and r.user_id = v_me and r.status in ('declined', 'removed')
        and (case when r.status = 'declined' then r.decided_at + interval '7 days' else r.decided_at + interval '30 days' end) > now()),
    (v_rol is null and public._grup_yer(v_me) >= 3
      and not exists (select 1 from public.group_join_requests r where r.group_id = g.id and r.user_id = v_me and r.status = 'pending')),
    l.sira, coalesce(l.puan, 0),
    case when v_rol is not null then g.chat_room_id end,
    case when v_rol in ('owner', 'admin') then (select count(*)::int from public.group_join_requests r where r.group_id = g.id and r.status = 'pending') else 0 end,
    (g.transfer_to = v_me),
    case when v_rol = 'owner' then g.transfer_to end,
    exists (select 1 from public.profiles p where p.id = v_me and p.gorunen_grup_id = g.id),
    cr.new_name, cr.new_tag
  from public.groups g
  left join public.cities c on c.id = g.city_id
  left join public.profiles o on o.id = g.owner_id
  left join public.grup_lig_siralama('hafta') l on l.group_id = g.id
  left join public.group_change_requests cr on cr.group_id = g.id and cr.status = 'pending' and v_rol = 'owner'
  where g.id = p_id
    and (g.status in ('active', 'suspended', 'closed') or g.owner_id = v_me or public.is_staff());
end $$;

create or replace function public.grup_uyeleri(p_id uuid)
returns table (user_id uuid, username text, display_name text, avatar_path text, city text, role text, joined_at timestamptz, katki integer)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.username, pr.display_name, pr.avatar_path, c.name, gm.role, gm.joined_at,
    case when pr.lig_gorunur then coalesce((
      select sum(o.puan)::int from public.puan_olaylari o
      where o.user_id = gm.user_id and o.grup_id = gm.group_id and o.created_at >= public.lig_baslangic('hafta')
    ), 0) end
  from public.group_members gm
  join public.groups g on g.id = gm.group_id
  join public.profiles pr on pr.id = gm.user_id
  left join public.cities c on c.id = pr.city_id
  where gm.group_id = p_id
    and (g.status in ('active', 'suspended') or public.is_staff())
  order by case gm.role when 'owner' then 0 when 'admin' then 1 else 2 end, 8 desc nulls last, pr.username
  limit 300;
$$;

-- Bir kişinin grupları (varsayılan: ben). Görünen grup ilk sırada; kilit_bitis yalnız kendim için.
create or replace function public.gruplarim(p_user uuid default null)
returns table (id uuid, name text, tag text, photo_path text, role text, gorunen boolean, joined_at timestamptz, member_count integer, status text, chat_room_id uuid, kilit_bitis timestamptz)
language sql stable security definer set search_path = '' as $$
  with k as (select coalesce(p_user, (select auth.uid())) as uid, (coalesce(p_user, (select auth.uid())) = (select auth.uid())) as ben)
  select g.id, g.name, g.tag, g.photo_path, gm.role, (p.gorunen_grup_id = g.id), gm.joined_at, g.member_count, g.status,
    case when k.ben then g.chat_room_id end,
    case when k.ben and p.gorunen_grup_degisti > now() - interval '7 days' then p.gorunen_grup_degisti + interval '7 days' end
  from k
  join public.group_members gm on gm.user_id = k.uid
  join public.groups g on g.id = gm.group_id
  join public.profiles p on p.id = k.uid
  where g.status = 'active' or (k.ben and g.status = 'suspended')
  order by (p.gorunen_grup_id = g.id) desc nulls last, gm.joined_at;
$$;

-- Ad yanındaki etiketler: her kişi için yalnız görünen (aktif) grubunun etiketi.
create or replace function public.grup_etiketleri(p_kullanicilar uuid[])
returns table (user_id uuid, group_id uuid, tag text)
language sql stable security definer set search_path = '' as $$
  select p.id, g.id, g.tag
  from public.profiles p
  join public.groups g on g.id = p.gorunen_grup_id and g.status = 'active'
  where p.id = any (p_kullanicilar[1:300])
    and exists (select 1 from public.group_members gm where gm.group_id = g.id and gm.user_id = p.id);
$$;

-- Kurucusu ya da yöneticisi olduğum gruplardaki bekleyen katılma istekleri (üst çubuktaki sarı nokta).
create or replace function public.grup_bekleyen_istekler()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.group_join_requests r
  join public.group_members gm on gm.group_id = r.group_id and gm.user_id = (select auth.uid()) and gm.role in ('owner', 'admin')
  join public.groups g on g.id = r.group_id and g.status = 'active'
  where r.status = 'pending';
$$;

-- Grup profilindeki Sürüşler sekmesi: üyelerin açık ve planlı sürüşleri (gönderi kimlikleri).
create or replace function public.grup_surus_idleri(p_id uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.posts p
  join public.group_members gm on gm.user_id = p.author_id and gm.group_id = p_id
  join public.groups g on g.id = gm.group_id and g.status = 'active'
  where p.category = 'surus' and p.removed_at is null and p.starts_at > now() - interval '12 hours'
    and not public.blocked_between(p.author_id)
  order by p.starts_at
  limit 20;
$$;

-- ───────────────────────── Uygulama: katılma ve üyelik ─────────────────────────

create or replace function public.grup_istek_gonder(p_id uuid, p_not text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_g public.groups%rowtype;
  v_not text := nullif(btrim(coalesce(p_not, '')), '');
  v_ad text;
  r record;
begin
  if v_me is null then raise exception 'giris gerekli'; end if;
  if public.is_restricted(v_me) then raise exception 'kisitli'; end if;
  select * into v_g from public.groups where id = p_id;
  if not found or v_g.status <> 'active' then raise exception 'grup aktif degil'; end if;
  if public._grup_rol(p_id, v_me) is not null then raise exception 'zaten uye'; end if;
  if exists (select 1 from public.group_join_requests where group_id = p_id and user_id = v_me and status = 'pending') then
    raise exception 'istek zaten var';
  end if;
  if public._grup_yer(v_me) >= 3 then raise exception 'grup siniri'; end if;
  if v_g.member_count >= v_g.max_members then raise exception 'grup dolu'; end if;
  if exists (
    select 1 from public.group_join_requests
    where group_id = p_id and user_id = v_me
      and ((status = 'declined' and decided_at > now() - interval '7 days') or (status = 'removed' and decided_at > now() - interval '30 days'))
  ) then raise exception 'bekleme suresi'; end if;
  if v_not is not null and (char_length(v_not) > 140 or public.moderasyon_kufur_var(v_not)) then raise exception 'uygunsuz icerik'; end if;
  insert into public.group_join_requests (group_id, user_id, note) values (p_id, v_me, v_not);
  v_ad := coalesce(public._kisi_adi(v_me), 'Bir sürücü');
  for r in select user_id from public.group_members where group_id = p_id and role in ('owner', 'admin') loop
    perform public._grup_bildir(r.user_id, 'group_join_request', p_id, v_me, 'Katılma isteği', v_ad || ' ' || v_g.name || ' grubuna katılmak istiyor');
  end loop;
end $$;

create or replace function public.grup_istek_geri_al(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.group_join_requests set status = 'cancelled', decided_at = now()
  where group_id = p_id and user_id = (select auth.uid()) and status = 'pending';
end $$;

create or replace function public.grup_istekleri(p_id uuid)
returns table (id uuid, user_id uuid, username text, display_name text, avatar_path text, city text, motor text, note text, created_at timestamptz, grup_sayisi integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public._grup_rol(p_id, (select auth.uid())) not in ('owner', 'admin') and not public.is_staff() then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  return query
  select r.id, pr.id, pr.username, pr.display_name, pr.avatar_path, c.name,
    (select m.brand || ' ' || m.model from public.motorcycles m where m.owner_id = pr.id order by m.created_at limit 1),
    r.note, r.created_at, public._grup_uyelik_sayisi(pr.id)
  from public.group_join_requests r
  join public.profiles pr on pr.id = r.user_id
  left join public.cities c on c.id = pr.city_id
  where r.group_id = p_id and r.status = 'pending'
  order by r.created_at;
end $$;

create or replace function public.grup_istek_yanitla(p_istek uuid, p_kabul boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  r public.group_join_requests%rowtype;
  v_g public.groups%rowtype;
begin
  select * into r from public.group_join_requests where id = p_istek and status = 'pending' for update;
  if not found then raise exception 'istek yok'; end if;
  if coalesce(public._grup_rol(r.group_id, v_me), '') not in ('owner', 'admin') then raise exception 'yetki yok' using errcode = '42501'; end if;
  select * into v_g from public.groups where id = r.group_id for update;
  if p_kabul then
    if v_g.status <> 'active' then raise exception 'grup aktif degil'; end if;
    if v_g.member_count >= v_g.max_members then raise exception 'grup dolu'; end if;
    if public._grup_uyelik_sayisi(r.user_id) >= 3 then raise exception 'kisi 3 grupta'; end if;
    update public.group_join_requests set status = 'accepted', decided_by = v_me, decided_at = now() where id = p_istek;
    insert into public.group_members (group_id, user_id, role) values (r.group_id, r.user_id, 'member') on conflict do nothing;
    perform public._grup_bildir(r.user_id, 'group_join_accepted', r.group_id, v_me, 'Gruba katıldın', 'Artık ' || v_g.name || ' üyesisin');
  else
    update public.group_join_requests set status = 'declined', decided_by = v_me, decided_at = now() where id = p_istek;
    perform public._grup_bildir(r.user_id, 'group_join_declined', r.group_id, v_me, 'İstek reddedildi', v_g.name || ' katılma isteğini reddetti');
  end if;
end $$;

create or replace function public.grup_ayril(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_rol text := public._grup_rol(p_id, v_me);
begin
  if v_rol is null then raise exception 'uye degil'; end if;
  if v_rol = 'owner' then
    if (select member_count from public.groups where id = p_id) <= 1 then raise exception 'kurucu grubu kapatmali'; end if;
    raise exception 'kurucu once devretmeli';
  end if;
  delete from public.group_members where group_id = p_id and user_id = v_me;
end $$;

create or replace function public.grup_uye_cikar(p_id uuid, p_uye uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_rol text := public._grup_rol(p_id, v_me);
  v_hedef text := public._grup_rol(p_id, p_uye);
  v_ad text;
begin
  if coalesce(v_rol, '') not in ('owner', 'admin') then raise exception 'yetki yok' using errcode = '42501'; end if;
  if v_hedef is null then raise exception 'uye degil'; end if;
  if v_hedef = 'owner' or p_uye = v_me then raise exception 'cikarilamaz'; end if;
  if v_hedef = 'admin' and v_rol <> 'owner' then raise exception 'yetki yok' using errcode = '42501'; end if;
  perform set_config('roteri.grup_cikarma', 'evet', true);
  delete from public.group_members where group_id = p_id and user_id = p_uye;
  perform set_config('roteri.grup_cikarma', '', true);
  insert into public.group_join_requests (group_id, user_id, status, decided_by, decided_at) values (p_id, p_uye, 'removed', v_me, now());
  select name into v_ad from public.groups where id = p_id;
  perform public._grup_bildir(p_uye, 'group_removed', p_id, v_me, 'Gruptan çıkarıldın', v_ad || ' üyeliğin sona erdi');
end $$;

-- Yalnız kurucu: üyeyi grup yöneticisi yapar ya da yöneticilikten alır (en çok 3 yönetici).
create or replace function public.grup_rol_degistir(p_id uuid, p_uye uuid, p_rol text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_hedef text := public._grup_rol(p_id, p_uye);
  v_ad text;
begin
  if public._grup_rol(p_id, v_me) is distinct from 'owner' then raise exception 'yetki yok' using errcode = '42501'; end if;
  if p_rol not in ('admin', 'member') then raise exception 'gecersiz rol'; end if;
  if v_hedef is null or v_hedef = 'owner' then raise exception 'gecersiz uye'; end if;
  if v_hedef = p_rol then return; end if;
  if p_rol = 'admin' and (select count(*) from public.group_members where group_id = p_id and role = 'admin') >= 3 then
    raise exception 'yonetici siniri';
  end if;
  update public.group_members set role = p_rol where group_id = p_id and user_id = p_uye;
  select name into v_ad from public.groups where id = p_id;
  perform public._grup_bildir(p_uye, 'group_role', p_id, v_me, 'Yeni rolün',
    case when p_rol = 'admin' then v_ad || ' grubunda grup yöneticisi oldun' else v_ad || ' grubunda yöneticilik görevin sona erdi' end);
end $$;

-- Görünen etiket: üyesi olduğun aktif gruplardan biri; 7 günde bir değişir.
create or replace function public.gorunen_grup_sec(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_simdiki uuid;
  v_degisti timestamptz;
begin
  if v_me is null then raise exception 'giris gerekli'; end if;
  if not exists (
    select 1 from public.group_members gm join public.groups g on g.id = gm.group_id
    where gm.group_id = p_id and gm.user_id = v_me and g.status = 'active'
  ) then raise exception 'uye degil'; end if;
  select gorunen_grup_id, gorunen_grup_degisti into v_simdiki, v_degisti from public.profiles where id = v_me;
  if v_simdiki = p_id then return; end if;
  if v_degisti is not null and v_degisti > now() - interval '7 days' then
    raise exception 'bekleme %', to_char((v_degisti + interval '7 days') at time zone 'Europe/Istanbul', 'YYYY-MM-DD"T"HH24:MI');
  end if;
  update public.profiles set gorunen_grup_id = p_id, gorunen_grup_degisti = now() where id = v_me;
end $$;

-- ───────────────────────── Uygulama: kurucu işlemleri ─────────────────────────

-- Fotoğraf, açıklama ve şehir anında değişir. Fotoğraf yolu kurucunun kendi klasöründe olmalı.
create or replace function public.grup_guncelle(p_id uuid, p_foto text, p_aciklama text, p_sehir smallint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_g public.groups%rowtype;
  v_acik text := nullif(btrim(coalesce(p_aciklama, '')), '');
begin
  select * into v_g from public.groups where id = p_id;
  if not found or v_g.owner_id is distinct from v_me then raise exception 'yetki yok' using errcode = '42501'; end if;
  if v_g.status <> 'active' then raise exception 'grup aktif degil'; end if;
  if p_foto is null then raise exception 'foto gerekli'; end if;
  if p_foto is distinct from v_g.photo_path and (storage.foldername(p_foto))[1] is distinct from v_me::text then raise exception 'gecersiz foto'; end if;
  if v_acik is not null and (char_length(v_acik) > 160 or public.moderasyon_kufur_var(v_acik)) then raise exception 'uygunsuz icerik'; end if;
  update public.groups set photo_path = p_foto, description = v_acik, city_id = p_sehir where id = p_id;
  if p_foto is distinct from v_g.photo_path and v_g.chat_room_id is not null then
    update public.chat_rooms set photo_path = p_foto where id = v_g.chat_room_id;
  end if;
end $$;

-- Ad ya da etiket değişikliği yönetim onayına gider.
create or replace function public.grup_degisiklik_talebi(p_id uuid, p_ad text, p_etiket text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_g public.groups%rowtype;
  v_ad text := nullif(btrim(coalesce(p_ad, '')), '');
  v_tag text := nullif(public.grup_etiket_duzelt(p_etiket), '');
  v_durum text;
begin
  select * into v_g from public.groups where id = p_id;
  if not found or v_g.owner_id is distinct from v_me then raise exception 'yetki yok' using errcode = '42501'; end if;
  if v_g.status <> 'active' then raise exception 'grup aktif degil'; end if;
  if exists (select 1 from public.group_change_requests where group_id = p_id and status = 'pending') then raise exception 'bekleyen talep var'; end if;
  if v_ad = v_g.name then v_ad := null; end if;
  if v_tag is not null and public.grup_etiket_norm(v_tag) = v_g.tag_norm and v_tag = v_g.tag then v_tag := null; end if;
  if v_ad is null and v_tag is null then raise exception 'degisiklik yok'; end if;
  if v_ad is not null and (char_length(v_ad) < 3 or char_length(v_ad) > 30) then raise exception 'gecersiz ad'; end if;
  if v_ad is not null and public.moderasyon_kufur_var(v_ad) then raise exception 'uygunsuz icerik'; end if;
  if v_tag is not null then
    v_durum := public.grup_etiket_musait(v_tag, p_id);
    if v_durum <> 'musait' then raise exception 'etiket %', v_durum; end if;
  end if;
  insert into public.group_change_requests (group_id, new_name, new_tag, new_tag_norm, requested_by)
  values (p_id, v_ad, v_tag, case when v_tag is not null then public.grup_etiket_norm(v_tag) end, v_me);
  perform public._grup_yetkililere_bildir(p_id, v_me, v_g.name || ' ad ya da etiket değişikliği istiyor');
end $$;

-- Kuruculuğu bir üyeye teklif eder; karşı taraf kabul edince geçer. p_uye boşsa teklifi geri alır.
create or replace function public.grup_devret(p_id uuid, p_uye uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_ad text;
begin
  if public._grup_rol(p_id, v_me) is distinct from 'owner' then raise exception 'yetki yok' using errcode = '42501'; end if;
  if p_uye is null then
    update public.groups set transfer_to = null where id = p_id;
    return;
  end if;
  if p_uye = v_me or public._grup_rol(p_id, p_uye) is null then raise exception 'gecersiz uye'; end if;
  update public.groups set transfer_to = p_uye where id = p_id and status = 'active' returning name into v_ad;
  if v_ad is null then raise exception 'grup aktif degil'; end if;
  perform public._grup_bildir(p_uye, 'group_transfer', p_id, v_me, 'Kuruculuk teklifi',
    coalesce(public._kisi_adi(v_me), 'Kurucu') || ' ' || v_ad || ' grubunu sana devretmek istiyor');
end $$;

create or replace function public.grup_devir_yanitla(p_id uuid, p_kabul boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_g public.groups%rowtype;
begin
  select * into v_g from public.groups where id = p_id for update;
  if not found or v_g.transfer_to is distinct from v_me then raise exception 'teklif yok'; end if;
  if p_kabul then
    if v_g.status <> 'active' or public._grup_rol(p_id, v_me) is null then raise exception 'gecersiz'; end if;
    perform public._grup_kurucu_yap(p_id, v_me);
    perform public._grup_sistem_mesaji(p_id, v_me, coalesce(public._kisi_adi(v_me), 'Bir üye') || ' grubun yeni kurucusu');
    perform public._grup_bildir(v_g.owner_id, 'group_role', p_id, v_me, 'Kuruculuk devredildi', v_g.name || ' grubunun yeni kurucusu ' || coalesce(public._kisi_adi(v_me), 'bir üye'));
  else
    update public.groups set transfer_to = null where id = p_id;
    perform public._grup_bildir(v_g.owner_id, 'group_role', p_id, v_me, 'Devir reddedildi', coalesce(public._kisi_adi(v_me), 'Üye') || ' kuruculuk teklifini kabul etmedi');
  end if;
end $$;

create or replace function public.grup_kapat(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public._grup_rol(p_id, (select auth.uid())) is distinct from 'owner' then raise exception 'yetki yok' using errcode = '42501'; end if;
  perform public._grup_kapat(p_id, (select auth.uid()), null);
end $$;

create or replace function public.grup_sikayet_et(p_id uuid, p_neden text, p_detay text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'giris gerekli'; end if;
  if not exists (select 1 from public.groups where id = p_id and status in ('active', 'suspended')) then raise exception 'grup yok'; end if;
  insert into public.group_reports (group_id, reporter_id, reason, detail)
  values (p_id, v_me, left(p_neden, 100), left(nullif(btrim(coalesce(p_detay, '')), ''), 300))
  on conflict (group_id, reporter_id) do update
    set reason = excluded.reason, detail = excluded.detail, status = 'open', created_at = now(), handled_by = null, handled_at = null, handler_note = null;
end $$;

-- ───────────────────────── Sohbet listesi: grup sohbetleri ─────────────────────────

drop function if exists public.my_rooms();
create function public.my_rooms()
returns table (id uuid, name text, kind text, post_id uuid, member_count bigint, last_body text, last_kind text, last_at timestamptz, unread bigint, pending bigint, peer_id uuid, peer_avatar text, photo_path text, group_id uuid, group_tag text, muted_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id,
    case when r.kind = 'dm' then coalesce(peer.display_name, peer.username, 'Sürücü')
         when r.kind = 'club' then coalesce(gr.name, r.name)
         else r.name end,
    r.kind, r.post_id,
    (select count(*) from public.chat_members x where x.room_id = r.id),
    lm.body, lm.kind, lm.created_at,
    (select count(*) from public.chat_messages m
      where m.room_id = r.id and m.sender_id <> cm.user_id and m.created_at > cm.last_read_at and m.kind <> 'system'),
    case when r.owner_id = cm.user_id and r.kind = 'group'
      then (select count(*) from public.ride_requests q where q.post_id = r.post_id and q.status = 'pending')
      else 0 end,
    peer.id, peer.avatar_path,
    case when r.kind = 'club' then gr.photo_path else r.photo_path end,
    gr.id, gr.tag, cm.muted_until
  from public.chat_members cm
  join public.chat_rooms r on r.id = cm.room_id
  left join public.groups gr on r.kind = 'club' and gr.chat_room_id = r.id
  left join lateral (
    select m.body, m.kind, m.created_at from public.chat_messages m
    where m.room_id = r.id and (r.kind <> 'club' or m.created_at >= cm.joined_at)
    order by m.created_at desc limit 1
  ) lm on true
  left join lateral (
    select p.id, p.username, p.display_name, p.avatar_path
    from public.chat_members o join public.profiles p on p.id = o.user_id
    where r.kind = 'dm' and o.room_id = r.id and o.user_id <> cm.user_id limit 1
  ) peer on true
  where cm.user_id = (select auth.uid())
  order by coalesce(lm.created_at, r.created_at) desc;
$$;

-- ───────────────────────── Yönetim (panel ve mobil yönetim) ─────────────────────────

create or replace function public.admin_grup_sayilar()
returns table (basvuru integer, degisiklik integer, sikayet integer, en_eski timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return query select
    (select count(*)::int from public.groups where status = 'pending'),
    (select count(*)::int from public.group_change_requests where status = 'pending'),
    (select count(distinct group_id)::int from public.group_reports where status = 'open'),
    least(
      (select min(created_at) from public.groups where status = 'pending'),
      (select min(created_at) from public.group_change_requests where status = 'pending')
    );
end $$;

-- Bekleyen grup başvuruları ve ad/etiket değişikliği talepleri, en eskisi üstte; başvuranın özetiyle.
create or replace function public.admin_grup_basvurulari()
returns table (
  tur text, id uuid, group_id uuid, name text, tag text, eski_ad text, eski_etiket text, photo_path text, description text,
  city text, created_at timestamptz, basvuran_id uuid, basvuran_kullanici text, basvuran_ad text, basvuran_avatar text,
  hesap_tarihi timestamptz, gonderi_sayisi integer, acik_sikayet integer, yaptirim_sayisi integer, uye_sayisi integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return query
  select q.* from (
    select 'basvuru'::text, g.id, g.id, g.name, g.tag, null::text, null::text, g.photo_path, g.description, c.name, g.created_at as olusturma,
      pr.id, pr.username, coalesce(nullif(pr.display_name, ''), pr.username), pr.avatar_path, pr.created_at as hesap,
      (select count(*)::int from public.posts p where p.author_id = pr.id and p.removed_at is null),
      (select count(*)::int from public.user_reports ur where ur.reported_id = pr.id and ur.status = 'open'),
      (select count(*)::int from public.user_sanctions s where s.user_id = pr.id),
      g.member_count
    from public.groups g
    join public.profiles pr on pr.id = g.owner_id
    left join public.cities c on c.id = g.city_id
    where g.status = 'pending'
    union all
    select 'degisiklik'::text, cr.id, g.id, coalesce(cr.new_name, g.name), coalesce(cr.new_tag, g.tag), g.name, g.tag, g.photo_path, g.description, c.name, cr.created_at,
      pr.id, pr.username, coalesce(nullif(pr.display_name, ''), pr.username), pr.avatar_path, pr.created_at,
      (select count(*)::int from public.posts p where p.author_id = pr.id and p.removed_at is null),
      (select count(*)::int from public.user_reports ur where ur.reported_id = pr.id and ur.status = 'open'),
      (select count(*)::int from public.user_sanctions s where s.user_id = pr.id),
      g.member_count
    from public.group_change_requests cr
    join public.groups g on g.id = cr.group_id
    left join public.profiles pr on pr.id = cr.requested_by
    left join public.cities c on c.id = g.city_id
    where cr.status = 'pending'
  ) q
  order by q.olusturma;
end $$;

-- p_tur: basvuru | degisiklik. Onayda grup yayına girer, sohbeti açılır, başvuran kurucu olur.
create or replace function public.admin_grup_karar(p_tur text, p_id uuid, p_onay boolean, p_neden text default null, p_foto_kaldir boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_g public.groups%rowtype;
  v_cr public.group_change_requests%rowtype;
  v_room uuid;
  v_neden text := nullif(btrim(coalesce(p_neden, '')), '');
begin
  perform public._need('moderator');
  if p_tur = 'basvuru' then
    select * into v_g from public.groups where id = p_id and status = 'pending' for update;
    if not found then raise exception 'basvuru yok'; end if;
    if p_onay then
      if v_g.owner_id is null then raise exception 'basvuran yok'; end if;
      if public._grup_uyelik_sayisi(v_g.owner_id) >= 3 then raise exception 'basvuran 3 grupta'; end if;
      if p_foto_kaldir then v_g.photo_path := null; end if;
      insert into public.chat_rooms (name, kind, owner_id, photo_path) values (v_g.name, 'club', v_g.owner_id, v_g.photo_path)
      returning id into v_room;
      update public.groups
        set status = 'active', approved_at = now(), reviewed_by = v_me, reviewed_at = now(), chat_room_id = v_room,
            photo_path = v_g.photo_path, reject_reason = null
      where id = p_id;
      insert into public.group_members (group_id, user_id, role) values (p_id, v_g.owner_id, 'owner');
      perform public._grup_bildir(v_g.owner_id, 'group_approved', p_id, null, 'Grubun onaylandı', v_g.name || ' yayında. İlk üyelerini davet et');
      perform public._audit('group_approve', 'group', p_id::text, jsonb_build_object('name', v_g.name, 'tag', v_g.tag, 'foto_kaldirildi', p_foto_kaldir));
    else
      if v_neden is null then raise exception 'gerekce gerekli'; end if;
      update public.groups set status = 'rejected', reject_reason = left(v_neden, 300), reviewed_by = v_me, reviewed_at = now() where id = p_id;
      perform public._grup_bildir(v_g.owner_id, 'group_rejected', p_id, null, 'Grup başvurun reddedildi',
        'Gerekçe: ' || v_neden || '. Düzeltip yeniden başvurabilirsin');
      perform public._audit('group_reject', 'group', p_id::text, jsonb_build_object('name', v_g.name, 'tag', v_g.tag, 'reason', v_neden));
    end if;
  elsif p_tur = 'degisiklik' then
    select * into v_cr from public.group_change_requests where id = p_id and status = 'pending' for update;
    if not found then raise exception 'talep yok'; end if;
    select * into v_g from public.groups where id = v_cr.group_id for update;
    if p_onay then
      if v_g.status <> 'active' then raise exception 'grup aktif degil'; end if;
      if v_cr.new_tag is not null and public.grup_etiket_musait(v_cr.new_tag, v_g.id) <> 'musait' then
        raise exception 'etiket alinmis';
      end if;
      update public.group_change_requests set status = 'approved', decided_by = v_me, decided_at = now() where id = p_id;
      update public.groups
        set name = coalesce(v_cr.new_name, name),
            tag = coalesce(v_cr.new_tag, tag),
            tag_norm = coalesce(v_cr.new_tag_norm, tag_norm)
      where id = v_g.id;
      if v_cr.new_name is not null and v_g.chat_room_id is not null then
        update public.chat_rooms set name = v_cr.new_name where id = v_g.chat_room_id;
      end if;
      perform public._grup_sistem_mesaji(v_g.id, v_g.owner_id,
        case when v_cr.new_name is not null and v_cr.new_tag is not null then 'Grubun adı ve etiketi değişti'
             when v_cr.new_name is not null then 'Grubun adı değişti' else 'Grubun etiketi değişti' end);
      perform public._grup_bildir(v_g.owner_id, 'group_change_result', v_g.id, null, 'Ad ya da etiket değişikliği', 'Onaylandı');
      perform public._audit('group_change_approve', 'group', v_g.id::text, jsonb_build_object('old_name', v_g.name, 'old_tag', v_g.tag, 'new_name', v_cr.new_name, 'new_tag', v_cr.new_tag));
    else
      if v_neden is null then raise exception 'gerekce gerekli'; end if;
      update public.group_change_requests set status = 'rejected', reject_reason = left(v_neden, 300), decided_by = v_me, decided_at = now() where id = p_id;
      perform public._grup_bildir(v_g.owner_id, 'group_change_result', v_g.id, null, 'Ad ya da etiket değişikliği', 'Reddedildi. Gerekçe: ' || v_neden);
      perform public._audit('group_change_reject', 'group', v_g.id::text, jsonb_build_object('new_name', v_cr.new_name, 'new_tag', v_cr.new_tag, 'reason', v_neden));
    end if;
  else
    raise exception 'gecersiz tur';
  end if;
end $$;

create or replace function public.admin_grup_listesi(p_arama text default null, p_durum text default null, p_siralama text default 'uye', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, name text, tag text, photo_path text, city text, member_count integer, status text, created_at timestamptz, approved_at timestamptz,
  owner_id uuid, owner_kullanici text, puan integer, acik_sikayet integer, toplam bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p_arama, '')), '');
begin
  perform public._need('moderator');
  return query
  select g.id, g.name, g.tag, g.photo_path, c.name, g.member_count, g.status, g.created_at, g.approved_at,
    g.owner_id, o.username, coalesce(l.puan, 0),
    (select count(*)::int from public.group_reports r where r.group_id = g.id and r.status = 'open'),
    count(*) over ()
  from public.groups g
  left join public.cities c on c.id = g.city_id
  left join public.profiles o on o.id = g.owner_id
  left join public.grup_lig_siralama('hafta') l on l.group_id = g.id
  where g.status in ('active', 'suspended', 'closed')
    and (p_durum is null or g.status = p_durum)
    and (v_q is null or g.tag_norm like public.grup_etiket_norm(v_q) || '%'
         or public.moderasyon_normallestir(g.name) like '%' || public.moderasyon_normallestir(ltrim(v_q, '#')) || '%')
  order by
    case when p_siralama = 'puan' then coalesce(l.puan, 0) end desc nulls last,
    case when p_siralama = 'kurulus' then coalesce(g.approved_at, g.created_at) end desc nulls last,
    g.member_count desc, g.name
  limit greatest(least(p_limit, 200), 1) offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_grup_detay(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform public._need('moderator');
  select jsonb_build_object(
    'grup', jsonb_build_object(
      'id', g.id, 'name', g.name, 'tag', g.tag, 'photo_path', g.photo_path, 'description', g.description,
      'city', c.name, 'city_id', g.city_id, 'status', g.status, 'member_count', g.member_count, 'max_members', g.max_members,
      'created_at', g.created_at, 'approved_at', g.approved_at, 'closed_at', g.closed_at, 'reject_reason', g.reject_reason,
      'owner_id', g.owner_id, 'owner_kullanici', o.username, 'owner_ad', coalesce(nullif(o.display_name, ''), o.username)
    ),
    'uyeler', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', pr.id, 'kullanici', pr.username, 'ad', coalesce(nullif(pr.display_name, ''), pr.username),
        'avatar_path', pr.avatar_path, 'role', gm.role, 'joined_at', gm.joined_at)
        order by case gm.role when 'owner' then 0 when 'admin' then 1 else 2 end, gm.joined_at)
      from public.group_members gm join public.profiles pr on pr.id = gm.user_id where gm.group_id = g.id
    ), '[]'::jsonb),
    'sikayetler', coalesce((
      select jsonb_agg(jsonb_build_object('reporter_id', r.reporter_id, 'kullanici', pr.username, 'reason', r.reason, 'detail', r.detail,
        'status', r.status, 'created_at', r.created_at, 'handler_note', r.handler_note) order by r.created_at desc)
      from public.group_reports r left join public.profiles pr on pr.id = r.reporter_id where r.group_id = g.id
    ), '[]'::jsonb),
    'gunluk', coalesce((
      select jsonb_agg(jsonb_build_object('action', a.action, 'details', a.details, 'created_at', a.created_at,
        'actor', coalesce(nullif(ap.display_name, ''), ap.username)) order by a.created_at desc)
      from (select * from public.admin_audit where target_type = 'group' and target_id = g.id::text order by created_at desc limit 50) a
      left join public.profiles ap on ap.id = a.actor_id
    ), '[]'::jsonb)
  ) into v
  from public.groups g
  left join public.cities c on c.id = g.city_id
  left join public.profiles o on o.id = g.owner_id
  where g.id = p_id;
  return v;
end $$;

-- Yönetici: grup profilini doğrudan düzenler (ad ve etiket dahil).
create or replace function public.admin_grup_guncelle(p_id uuid, p_ad text, p_etiket text, p_foto text, p_aciklama text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_g public.groups%rowtype;
  v_ad text := nullif(btrim(coalesce(p_ad, '')), '');
  v_tag text := nullif(public.grup_etiket_duzelt(p_etiket), '');
  v_durum text;
begin
  perform public._need('admin');
  select * into v_g from public.groups where id = p_id for update;
  if not found then raise exception 'grup yok'; end if;
  if v_ad is null or char_length(v_ad) < 3 or char_length(v_ad) > 30 then raise exception 'gecersiz ad'; end if;
  if v_tag is null then raise exception 'gecersiz etiket'; end if;
  if public.grup_etiket_norm(v_tag) <> v_g.tag_norm or v_tag <> v_g.tag then
    v_durum := public.grup_etiket_musait(v_tag, p_id);
    -- Yetkili ayrılmış etiketi verebilir; başka grubun etiketini veremez.
    if v_durum not in ('musait', 'ayrilmis') then raise exception 'etiket %', v_durum; end if;
  end if;
  update public.groups
    set name = v_ad, tag = v_tag, tag_norm = public.grup_etiket_norm(v_tag), photo_path = p_foto,
        description = left(nullif(btrim(coalesce(p_aciklama, '')), ''), 160)
  where id = p_id;
  if v_g.chat_room_id is not null then
    update public.chat_rooms set name = v_ad, photo_path = p_foto where id = v_g.chat_room_id;
  end if;
  perform public._audit('group_edit', 'group', p_id::text, jsonb_build_object('old_name', v_g.name, 'old_tag', v_g.tag, 'name', v_ad, 'tag', v_tag, 'foto_degisti', p_foto is distinct from v_g.photo_path));
end $$;

-- Yönetici: askıya alma (active → suspended), geri açma (suspended → active) ve kapatma.
create or replace function public.admin_grup_durum(p_id uuid, p_durum text, p_neden text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_g public.groups%rowtype;
  r record;
begin
  perform public._need('admin');
  select * into v_g from public.groups where id = p_id for update;
  if not found then raise exception 'grup yok'; end if;
  if p_durum = 'closed' then
    perform public._grup_kapat(p_id, null, p_neden);
  elsif p_durum = 'suspended' and v_g.status = 'active' then
    update public.groups set status = 'suspended' where id = p_id;
    for r in select user_id from public.group_members where group_id = p_id and role in ('owner', 'admin') loop
      perform public._grup_bildir(r.user_id, 'group_closed', p_id, null, 'Grup askıya alındı',
        v_g.name || ' yönetim tarafından askıya alındı' || coalesce('. ' || nullif(p_neden, ''), ''));
    end loop;
  elsif p_durum = 'active' and v_g.status = 'suspended' then
    update public.groups set status = 'active' where id = p_id;
  else
    raise exception 'gecersiz durum';
  end if;
  perform public._audit('group_status', 'group', p_id::text, jsonb_build_object('from', v_g.status, 'to', p_durum, 'reason', p_neden));
end $$;

create or replace function public.admin_grup_kurucu(p_id uuid, p_uye uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_eski uuid;
begin
  perform public._need('admin');
  if public._grup_rol(p_id, p_uye) is null then raise exception 'uye degil'; end if;
  select owner_id into v_eski from public.groups where id = p_id;
  if v_eski = p_uye then return; end if;
  perform public._grup_kurucu_yap(p_id, p_uye);
  perform public._grup_bildir(p_uye, 'group_role', p_id, null, 'Kurucu oldun', 'Yönetim seni grubun kurucusu yaptı');
  perform public._audit('group_owner', 'group', p_id::text, jsonb_build_object('from', v_eski, 'to', p_uye));
end $$;

create or replace function public.admin_grup_uye_cikar(p_id uuid, p_uye uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_rol text := public._grup_rol(p_id, p_uye);
begin
  perform public._need('admin');
  if v_rol is null then raise exception 'uye degil'; end if;
  if v_rol = 'owner' then raise exception 'once kurucuyu degistir'; end if;
  perform set_config('roteri.grup_cikarma', 'evet', true);
  delete from public.group_members where group_id = p_id and user_id = p_uye;
  perform set_config('roteri.grup_cikarma', '', true);
  insert into public.group_join_requests (group_id, user_id, status, decided_by, decided_at) values (p_id, p_uye, 'removed', (select auth.uid()), now());
  perform public._grup_bildir(p_uye, 'group_removed', p_id, null, 'Gruptan çıkarıldın', (select name from public.groups where id = p_id) || ' üyeliğin yönetim tarafından sonlandırıldı');
  perform public._audit('group_remove_member', 'group', p_id::text, jsonb_build_object('user', p_uye));
end $$;

-- p_durum: actioned | dismissed. Grubun açık şikâyetlerinin hepsi kapanır.
create or replace function public.admin_grup_sikayet_kapat(p_id uuid, p_durum text, p_not text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  if p_durum not in ('actioned', 'dismissed') then raise exception 'gecersiz durum'; end if;
  update public.group_reports set status = p_durum, handled_by = (select auth.uid()), handled_at = now(), handler_note = left(p_not, 300)
  where group_id = p_id and status = 'open';
  perform public._audit('group_reports_' || p_durum, 'group', p_id::text, jsonb_build_object('note', p_not));
end $$;

create or replace function public.admin_ayrilmis_etiketler()
returns table (tag_norm text, note text, until timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return query select r.tag_norm, r.note, r.until, r.created_at from public.reserved_tags r
    where r.until is null or r.until > now() order by r.until nulls first, r.tag_norm;
end $$;

create or replace function public.admin_ayrilmis_etiket(p_etiket text, p_not text default null, p_sil boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_norm text := public.grup_etiket_norm(p_etiket);
begin
  perform public._need('admin');
  if v_norm !~ '^[A-Z0-9]{2,5}$' then raise exception 'gecersiz etiket'; end if;
  if p_sil then
    delete from public.reserved_tags where tag_norm = v_norm;
  else
    insert into public.reserved_tags (tag_norm, note) values (v_norm, left(p_not, 120))
    on conflict (tag_norm) do update set note = excluded.note, until = null;
  end if;
  perform public._audit(case when p_sil then 'reserved_tag_remove' else 'reserved_tag_add' end, 'reserved_tag', v_norm, '{}'::jsonb);
end $$;

-- ───────────────────────── Zamanlı temizlik ─────────────────────────

-- Kapatılan grupların sohbeti 30 gün sonra silinir; süresi dolan ayrılmış etiketler temizlenir.
create or replace function public.grup_temizlik()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.chat_rooms r using public.groups g
  where g.chat_room_id = r.id and g.status = 'closed' and g.closed_at < now() - interval '30 days';
  delete from public.reserved_tags where until is not null and until < now();
end $$;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('grup-temizlik') where exists (select 1 from cron.job where jobname = 'grup-temizlik');
  perform cron.schedule('grup-temizlik', '17 3 * * *', 'select public.grup_temizlik()');
exception when others then
  raise notice 'pg_cron kurulamadı (%). Panel → Database → Extensions bölümünden pg_cron''u açıp bu bloğu yeniden çalıştırın.', sqlerrm;
end $$;

-- ───────────────────────── RLS ─────────────────────────

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_join_requests enable row level security;
alter table public.group_change_requests enable row level security;
alter table public.reserved_tags enable row level security;
alter table public.group_reports enable row level security;

drop policy if exists groups_okur on public.groups;
create policy groups_okur on public.groups for select to authenticated
  using (status in ('active', 'suspended', 'closed') or owner_id = (select auth.uid()) or public.is_staff());
drop policy if exists group_members_okur on public.group_members;
create policy group_members_okur on public.group_members for select to authenticated using (true);
drop policy if exists group_join_requests_okur on public.group_join_requests;
create policy group_join_requests_okur on public.group_join_requests for select to authenticated
  using (user_id = (select auth.uid()) or public._grup_rol(group_id, (select auth.uid())) in ('owner', 'admin') or public.is_staff());
drop policy if exists group_change_requests_okur on public.group_change_requests;
create policy group_change_requests_okur on public.group_change_requests for select to authenticated
  using (requested_by = (select auth.uid()) or public.is_staff());
drop policy if exists reserved_tags_yetkili_okur on public.reserved_tags;
create policy reserved_tags_yetkili_okur on public.reserved_tags for select to authenticated using (public.is_staff());
drop policy if exists group_reports_okur on public.group_reports;
create policy group_reports_okur on public.group_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_staff());

-- Tablolara doğrudan yazım yok; her şey fonksiyonlardan.
revoke insert, update, delete on public.groups, public.group_members, public.group_join_requests,
  public.group_change_requests, public.reserved_tags, public.group_reports from anon, authenticated;
revoke all on public.groups, public.group_members, public.group_join_requests,
  public.group_change_requests, public.reserved_tags, public.group_reports from anon;

-- ───────────────────────── Yetkiler ─────────────────────────

do $$
declare f text;
begin
  -- Uygulama ve panelden çağrılanlar
  foreach f in array array[
    'public.grup_etiket_duzelt(text)', 'public.grup_etiket_norm(text)',
    'public.grup_etiket_musait(text, uuid)', 'public.grup_basvur(text, text, text, text, smallint)', 'public.grup_basvuru_geri_al()',
    'public.benim_grup_basvurum()', 'public.grup_lig_listesi(text)', 'public.grup_lig_benim(text)',
    'public.grup_listesi(text, smallint, text, integer, integer)', 'public.grup_detay(uuid)', 'public.grup_uyeleri(uuid)',
    'public.gruplarim(uuid)', 'public.grup_etiketleri(uuid[])', 'public.grup_bekleyen_istekler()', 'public.grup_surus_idleri(uuid)',
    'public.grup_istek_gonder(uuid, text)', 'public.grup_istek_geri_al(uuid)', 'public.grup_istekleri(uuid)',
    'public.grup_istek_yanitla(uuid, boolean)', 'public.grup_ayril(uuid)', 'public.grup_uye_cikar(uuid, uuid)',
    'public.grup_rol_degistir(uuid, uuid, text)', 'public.gorunen_grup_sec(uuid)', 'public.grup_guncelle(uuid, text, text, smallint)',
    'public.grup_degisiklik_talebi(uuid, text, text)', 'public.grup_devret(uuid, uuid)', 'public.grup_devir_yanitla(uuid, boolean)',
    'public.grup_kapat(uuid)', 'public.grup_sikayet_et(uuid, text, text)', 'public.my_rooms()',
    'public.admin_grup_sayilar()', 'public.admin_grup_basvurulari()', 'public.admin_grup_karar(text, uuid, boolean, text, boolean)',
    'public.admin_grup_listesi(text, text, text, integer, integer)', 'public.admin_grup_detay(uuid)',
    'public.admin_grup_guncelle(uuid, text, text, text, text)', 'public.admin_grup_durum(uuid, text, text)',
    'public.admin_grup_kurucu(uuid, uuid)', 'public.admin_grup_uye_cikar(uuid, uuid)', 'public.admin_grup_sikayet_kapat(uuid, text, text)',
    'public.admin_ayrilmis_etiketler()', 'public.admin_ayrilmis_etiket(text, text, boolean)',
    -- RLS politikalarında kullanılanlar
    'public.kulup_mesaji_gorunur(uuid, timestamptz)', 'public.kulup_yazilabilir(uuid)', 'public.kulup_ayrilabilir(uuid)',
    'public._grup_rol(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- Yalnız içeriden çağrılanlar
  foreach f in array array[
    'public._grup_yer(uuid)', 'public._grup_uyelik_sayisi(uuid)', 'public._grup_bildir(uuid, text, uuid, uuid, text, text)',
    'public._grup_yetkililere_bildir(uuid, uuid, text)', 'public._grup_sistem_mesaji(uuid, uuid, text)', 'public._kisi_adi(uuid)',
    'public._gorunen_grup_duzelt(uuid)', 'public._grup_kapat(uuid, uuid, text)', 'public._grup_kurucu_yap(uuid, uuid)',
    'public.grup_lig_siralama(text)', 'public.grup_temizlik()',
    'public.grup_uyelik_eklendi()', 'public.grup_uyelik_silindi()', 'public.grup_rol_degisti()', 'public.puan_grubu_yaz()',
    'public.grup_kurucu_silinirken()', 'public.profil_grup_koru()', 'public.sohbet_uyesi_koru()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
