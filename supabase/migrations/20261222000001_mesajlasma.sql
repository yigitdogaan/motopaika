-- 1.0.5 mesajlaşma: @etiketleme, @herkes, mesaja yanıt, tepki, sabitleme, sesli mesaj, tek seferlik fotoğraf,
-- mesaj şikâyeti ve gönderi bağlantısı. Uygulanması güvenlidir; birden çok kez çalıştırılabilir.
-- Önce 20261216000001_duzenle_sil.sql uygulanmış olmalı (o da yeniden çalıştırılabilir).
--
-- PostgREST notu: chat_messages ile profiles arasında ikinci bir ilişki kurulmamalı (yeni tablolarda profiles'a yabancı
-- anahtar yok); yoksa uygulamanın "profiles(username, ...)" sorgusu belirsizleşir ve eski sürümlerde sohbet açılmaz.

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chat_messages' and column_name = 'deleted_by') then
    raise exception 'Önce 20261216000001_duzenle_sil.sql dosyasını çalıştır.';
  end if;
end $$;

-- ───────────────────────── Sütunlar ─────────────────────────

alter table public.chat_messages add column if not exists reply_to uuid;
alter table public.chat_messages add column if not exists bahsedilenler uuid[] not null default '{}';
alter table public.chat_messages add column if not exists herkes boolean not null default false;
-- Tepkiler: {"kullanıcı kimliği": "kod"}; kişi başına bir tepki. Mesaj satırında durduğu için canlı güncelleme mevcut dinleyiciyle gelir.
alter table public.chat_messages add column if not exists tepkiler jsonb not null default '{}'::jsonb;
alter table public.chat_messages add column if not exists sure_ms integer;
alter table public.chat_messages add column if not exists dalga smallint[];
alter table public.chat_messages add column if not exists tek_sefer boolean not null default false;
-- Tek seferlik fotoğrafı kaç kişinin açtığı (gönderene "Açıldı" yazmak için).
alter table public.chat_messages add column if not exists acan_sayisi integer not null default 0;

alter table public.chat_messages drop constraint if exists chat_messages_reply_to_fkey;
alter table public.chat_messages add constraint chat_messages_reply_to_fkey
  foreign key (reply_to) references public.chat_messages (id) on delete set null;
create index if not exists chat_messages_reply_to_idx on public.chat_messages (reply_to) where reply_to is not null;

alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('text', 'image', 'location', 'system', 'audio'));
alter table public.chat_messages drop constraint if exists chat_messages_icerik_check;
alter table public.chat_messages add constraint chat_messages_icerik_check check (
  char_length(body) <= 1000 and (
    (kind = 'text' and char_length(body) >= 1)
    or (kind = 'image' and (media_path is not null or tek_sefer))
    or (kind = 'location' and lat is not null and lng is not null)
    or (kind = 'system' and char_length(body) >= 1)
    or (kind = 'audio' and media_path is not null and sure_ms between 500 and 130000 and coalesce(cardinality(dalga), 0) <= 64)
  )
);

alter table public.chat_rooms add column if not exists pinned_message_id uuid;
alter table public.chat_rooms add column if not exists pinned_at timestamptz;

alter table public.bildirim_tercihleri add column if not exists bahsetme boolean not null default true;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
  'warning', 'post_removed', 'account_suspended', 'account_banned', 'ride_cancelled', 'ride_reminder', 'ride_feedback',
  'new_ride', 'ride_weather', 'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed', 'announcement', 'daily_weather',
  'group_application', 'group_approved', 'group_rejected', 'group_change_result', 'group_join_request', 'group_join_accepted',
  'group_join_declined', 'group_removed', 'group_role', 'group_transfer', 'group_closed', 'mention', 'ride_updated', 'invite_joined'
));

-- ───────────────────────── Tek seferlik fotoğraf ve şikâyet tabloları ─────────────────────────

-- Dosya yolu mesaj satırında durmaz (sohbetteki herkes okuyabilirdi); yalnız burada, istemciye kapalı.
create table if not exists public.anlik_fotolar (
  message_id uuid primary key references public.chat_messages (id) on delete cascade deferrable initially deferred,
  room_id uuid not null,
  sender_id uuid not null,
  path text not null unique,
  silinecek boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.anlik_foto_acilan (
  id bigint generated always as identity primary key,
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  user_id uuid not null,
  opened_at timestamptz not null default now(),
  unique (message_id, user_id)
);
alter table public.anlik_fotolar enable row level security;
alter table public.anlik_foto_acilan enable row level security;
revoke all on public.anlik_fotolar from anon, authenticated;
revoke all on public.anlik_foto_acilan from anon, authenticated;
grant select on public.anlik_foto_acilan to authenticated;
-- Kişi yalnız kendi açtıklarını görür (sohbette "Açıldı" göstermek için).
drop policy if exists anlik_foto_acilan_kendi on public.anlik_foto_acilan;
create policy anlik_foto_acilan_kendi on public.anlik_foto_acilan for select to authenticated using (user_id = (select auth.uid()));

-- Şikâyet edilen mesajın o anki içeriği saklanır; mesaj sonradan silinse de inceleme yapılabilir.
create table if not exists public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null,
  room_id uuid not null,
  oda_turu text not null,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text check (char_length(reason) <= 100),
  detail text check (char_length(detail) <= 300),
  icerik_turu text not null,
  govde text,
  media_path text,
  tek_sefer boolean not null default false,
  mesaj_zamani timestamptz not null,
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  handler_note text,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);
create index if not exists message_reports_status_idx on public.message_reports (status, created_at desc);
create index if not exists message_reports_media_idx on public.message_reports (media_path) where media_path is not null;
alter table public.message_reports enable row level security;
revoke all on public.message_reports from anon, authenticated;

-- ───────────────────────── Yardımcılar ─────────────────────────

create or replace function public._engelli_mi(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a));
$$;

-- Metindeki @kullanıcı_adı etiketlerinin kimlikleri (en çok 10; e-posta adresleri sayılmaz).
create or replace function public._bahsedilenler(p_metin text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id), '{}') from (
    select distinct p.id
    from regexp_matches(coalesce(p_metin, ''), '(?:^|[^[:alnum:]_@./])@([[:alnum:]_]{3,30})', 'g') m
    join public.profiles p on lower(p.username) = lower(m[1])
    limit 10
  ) x;
$$;

-- Sohbette @herkes yazabilen ve mesaj sabitleyebilen: grupta kurucu ve yönetici, sürüş sohbetinde sürüşü açan.
create or replace function public._oda_yoneticisi(p_room uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case r.kind
      when 'club' then exists (select 1 from public.groups g join public.group_members gm on gm.group_id = g.id
                               where g.chat_room_id = r.id and gm.user_id = p_user and gm.role in ('owner', 'admin'))
      when 'group' then r.owner_id = p_user
      else false end
    from public.chat_rooms r where r.id = p_room
  ), false);
$$;

create or replace function public._mesaj_sikayet_ozeti(p_tur text, p_govde text, p_tek boolean) returns text
language sql immutable set search_path = '' as $$
  select case when p_tur = 'audio' then 'Sesli mesaj'
              when p_tur = 'image' and p_tek then 'Tek seferlik fotoğraf'
              when p_tur = 'image' then 'Fotoğraf'
              when p_tur = 'location' then 'Konum: ' || coalesce(p_govde, '')
              else coalesce(nullif(p_govde, ''), 'Boş mesaj') end;
$$;

-- ───────────────────────── Mesaj eklenirken ─────────────────────────

-- Sunucunun belirlediği alanlar istemciden alınmaz; yanıt, etiket ve tek seferlik fotoğraf burada işlenir.
create or replace function public.sohbet_mesaji_hazirla() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_oda text;
  v_yanit public.chat_messages;
begin
  new.tepkiler := '{}'::jsonb;
  new.acan_sayisi := 0;
  new.edited_at := null;
  new.deleted_at := null;
  new.deleted_by := null;
  new.bahsedilenler := '{}';
  new.herkes := false;
  if (select auth.uid()) is not null then new.created_at := now(); end if;
  if new.kind <> 'audio' then new.sure_ms := null; new.dalga := null; end if;
  if new.kind = 'system' then new.reply_to := null; new.tek_sefer := false; return new; end if;

  -- Medya yalnız gönderenin kendi klasöründen eklenir.
  if new.media_path is not null and split_part(new.media_path, '/', 1) <> new.sender_id::text then
    raise exception 'gecersiz dosya' using errcode = '22023';
  end if;
  if new.kind = 'audio' then new.body := ''; end if;

  if new.tek_sefer then
    if new.kind <> 'image' or new.media_path is null then raise exception 'gecersiz tek seferlik foto' using errcode = '22023'; end if;
    insert into public.anlik_fotolar (message_id, room_id, sender_id, path) values (new.id, new.room_id, new.sender_id, new.media_path);
    new.media_path := null;
    new.body := 'Tek seferlik fotoğraf';
  end if;

  select kind into v_oda from public.chat_rooms where id = new.room_id;

  if new.reply_to is not null then
    select * into v_yanit from public.chat_messages where id = new.reply_to and room_id = new.room_id and kind <> 'system';
    if not found then
      new.reply_to := null;
    elsif v_oda <> 'dm' and v_yanit.sender_id <> new.sender_id then
      new.bahsedilenler := array[v_yanit.sender_id];
    end if;
  end if;

  if v_oda <> 'dm' and new.kind = 'text' and position('@' in new.body) > 0 then
    if new.body ~* '(^|[^[:alnum:]_@./])@herkes($|[^[:alnum:]_])' and public._oda_yoneticisi(new.room_id, new.sender_id) then
      if (select count(*) from public.chat_messages m where m.room_id = new.room_id and m.herkes and m.created_at > now() - interval '24 hours') >= 3 then
        raise exception 'HERKES_SINIRI' using errcode = 'P0001', hint = '@herkes bir sohbette günde en çok 3 kez kullanılabilir.';
      end if;
      new.herkes := true;
    end if;
    new.bahsedilenler := new.bahsedilenler || public._bahsedilenler(new.body);
  end if;
  if cardinality(new.bahsedilenler) > 0 then
    -- Yalnız odadaki kişiler; kendisi ve engelli olanlar hariç.
    select coalesce(array_agg(cm.user_id), '{}') into new.bahsedilenler
    from public.chat_members cm
    where cm.room_id = new.room_id and cm.user_id = any (new.bahsedilenler) and cm.user_id <> new.sender_id
      and not public._engelli_mi(cm.user_id, new.sender_id);
  end if;
  return new;
end $$;
drop trigger if exists chat_messages_hazirla on public.chat_messages;
create trigger chat_messages_hazirla before insert on public.chat_messages
  for each row execute function public.sohbet_mesaji_hazirla();

-- ───────────────────────── Tepki ve sabitleme ─────────────────────────

-- Kişi başına bir tepki; aynısı ya da null gönderilince kalkar. Kodlar uygulamada simgeye çevrilir.
create or replace function public.mesaj_tepki(p_id uuid, p_kod text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.chat_messages;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  if p_kod is not null and p_kod not in ('selam', 'tamam', 'kalp', 'gulme', 'vay', 'dua') then raise exception 'gecersiz tepki' using errcode = '22023'; end if;
  if public.is_restricted() then raise exception 'kisitli' using errcode = '42501'; end if;
  select * into v from public.chat_messages where id = p_id for update;
  if not found or v.deleted_at is not null or v.kind = 'system' then raise exception 'mesaj yok' using errcode = 'P0002'; end if;
  if not public.is_room_member(v.room_id) or not public.kulup_yazilabilir(v.room_id) or public.room_blocked(v.room_id)
     or not public.kulup_mesaji_gorunur(v.room_id, v.created_at) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  update public.chat_messages set tepkiler =
    case when p_kod is null or v.tepkiler ->> v_uid::text = p_kod then v.tepkiler - v_uid::text
         else v.tepkiler || jsonb_build_object(v_uid::text, p_kod) end
  where id = p_id;
end $$;

-- Hesap silinince başkalarının mesajlarındaki tepkisi de kalkar.
create or replace function public.tepkileri_temizle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_messages set tepkiler = tepkiler - old.id::text where tepkiler ? old.id::text;
  return null;
exception when others then
  return null; -- hesap silme bu yüzden durmasın
end $$;
drop trigger if exists profiles_tepki_temizle on public.profiles;
create trigger profiles_tepki_temizle after delete on public.profiles
  for each row execute function public.tepkileri_temizle();

create or replace function public.mesaj_sabitle(p_id uuid, p_sabitle boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.chat_messages;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  select * into v from public.chat_messages where id = p_id;
  if not found or v.deleted_at is not null or v.kind = 'system' or v.tek_sefer then raise exception 'mesaj yok' using errcode = 'P0002'; end if;
  if not public._oda_yoneticisi(v.room_id, v_uid) or not public.kulup_yazilabilir(v.room_id) or public.is_restricted() then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  if p_sabitle then
    update public.chat_rooms set pinned_message_id = p_id, pinned_at = now() where id = v.room_id;
  else
    update public.chat_rooms set pinned_message_id = null, pinned_at = null where id = v.room_id and pinned_message_id = p_id;
  end if;
end $$;

-- Sabitleme değişince açık sohbetlerde hemen görünsün.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_rooms') then
    alter publication supabase_realtime add table public.chat_rooms;
  end if;
end $$;

-- ───────────────────────── Tek seferlik fotoğraf ─────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-anlik', 'chat-anlik', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- Sesli mesajlar mevcut sohbet kovasında durur.
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac']
  where id = 'chat-media';

-- Fotoğrafı açar ve dosya yolunu döner. Kişi başına bir kez; bağlantı koparsa 60 saniye içinde yeniden denenebilir. 14 günden eskiler açılmaz.
create or replace function public.anlik_foto_ac(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.chat_messages;
  v_yol text;
  v_acilis timestamptz;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  select * into v from public.chat_messages where id = p_id for update;
  if not found or not v.tek_sefer or v.deleted_at is not null then raise exception 'ANLIK_YOK' using errcode = 'P0001'; end if;
  if v.sender_id = v_uid or not public.is_room_member(v.room_id) or not public.kulup_mesaji_gorunur(v.room_id, v.created_at) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  select path into v_yol from public.anlik_fotolar where message_id = p_id and not silinecek;
  if v_yol is null or v.created_at < now() - interval '14 days' then raise exception 'ANLIK_YOK' using errcode = 'P0001'; end if;
  select opened_at into v_acilis from public.anlik_foto_acilan where message_id = p_id and user_id = v_uid;
  if v_acilis is not null then
    if v_acilis < now() - interval '60 seconds' then raise exception 'ANLIK_ACILDI' using errcode = 'P0001'; end if;
    return v_yol;
  end if;
  insert into public.anlik_foto_acilan (message_id, user_id) values (p_id, v_uid);
  update public.chat_messages set acan_sayisi = acan_sayisi + 1 where id = p_id;
  return v_yol;
end $$;

-- Dosya, açan kişiye yalnız açtıktan sonraki 60 saniyede okunur; gönderen de dahil başka kimse okuyamaz.
create or replace function public.anlik_okunabilir(p_ad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.anlik_fotolar f join public.anlik_foto_acilan a on a.message_id = f.message_id
    where f.path = p_ad and not f.silinecek and a.user_id = (select auth.uid()) and a.opened_at > now() - interval '60 seconds');
$$;
-- Silinebilir: odadaki herkes açtıysa ya da mesaj silindiyse. Açık şikâyeti olan dosya inceleme bitene kadar durur.
create or replace function public._anlik_bitti(p_ad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select f.silinecek or not exists (
      select 1 from public.chat_members cm
      where cm.room_id = f.room_id and cm.user_id <> f.sender_id
        and not exists (select 1 from public.anlik_foto_acilan a where a.message_id = f.message_id and a.user_id = cm.user_id))
    from public.anlik_fotolar f where f.path = p_ad), false);
$$;
create or replace function public.mesaj_medyasi_sikayetli(p_ad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message_reports r where r.media_path = p_ad and r.status = 'open');
$$;
create or replace function public.anlik_silinebilir(p_ad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._anlik_bitti(p_ad) and not public.mesaj_medyasi_sikayetli(p_ad)
    and exists (select 1 from public.anlik_fotolar f where f.path = p_ad and (
      f.sender_id = (select auth.uid()) or exists (select 1 from public.anlik_foto_acilan a where a.message_id = f.message_id and a.user_id = (select auth.uid()))));
$$;

drop policy if exists chat_anlik_kendi_yukler on storage.objects;
create policy chat_anlik_kendi_yukler on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-anlik' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists chat_anlik_acan_okur on storage.objects;
create policy chat_anlik_acan_okur on storage.objects for select to authenticated
  using (bucket_id = 'chat-anlik' and (public.anlik_okunabilir(name) or public.anlik_silinebilir(name)));
drop policy if exists chat_anlik_biten_silinir on storage.objects;
create policy chat_anlik_biten_silinir on storage.objects for delete to authenticated
  using (bucket_id = 'chat-anlik' and public.anlik_silinebilir(name));
-- Şikâyet edilen fotoğraf/ses, inceleme bitmeden gönderen tarafından silinemez.
drop policy if exists chat_media_kendi_siler on storage.objects;
create policy chat_media_kendi_siler on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.mesaj_medyasi_sikayetli(name));
-- Yetkili yalnız şikâyet edilmiş mesajın dosyasını görebilir.
drop policy if exists sikayetli_medya_yetkili_okur on storage.objects;
create policy sikayetli_medya_yetkili_okur on storage.objects for select to authenticated
  using (bucket_id in ('chat-media', 'chat-anlik') and public.is_staff('moderator') and public.mesaj_medyasi_sikayetli(name));

-- ───────────────────────── Mesaj silme (güncel) ─────────────────────────

create or replace function public.mesaj_sil(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.chat_messages;
  v_benim text;
  v_yazan text;
  v_kim text;
  v_yol text;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  select * into v from public.chat_messages where id = p_id for update;
  if not found then raise exception 'mesaj yok' using errcode = 'P0002'; end if;
  if v.deleted_at is not null then return null; end if;

  if v.sender_id = v_uid and v.kind <> 'system' and public.is_room_member(v.room_id) then
    v_kim := 'sender';
  else
    select gm.role into v_benim
    from public.groups g join public.group_members gm on gm.group_id = g.id and gm.user_id = v_uid
    where g.chat_room_id = v.room_id;
    if v_benim in ('owner', 'admin') and v.kind <> 'system' then
      select gm.role into v_yazan
      from public.groups g join public.group_members gm on gm.group_id = g.id and gm.user_id = v.sender_id
      where g.chat_room_id = v.room_id;
      if v_benim = 'owner' or coalesce(v_yazan, 'member') = 'member' then v_kim := 'admin'; end if;
    end if;
    if v_kim is null and public.is_staff('moderator') then v_kim := 'admin'; end if;
  end if;
  if v_kim is null then raise exception 'yetki yok' using errcode = '42501'; end if;

  v_yol := v.media_path;
  if v.tek_sefer then
    update public.anlik_fotolar set silinecek = true where message_id = p_id returning path into v_yol;
  end if;
  update public.chat_messages set
    kind = 'text',
    body = case v_kim when 'sender' then 'Bu mesaj silindi' else 'Bu mesaj yönetici tarafından silindi' end,
    media_path = null, lat = null, lng = null, edited_at = null, sure_ms = null, dalga = null, tek_sefer = false,
    reply_to = null, bahsedilenler = '{}', tepkiler = '{}'::jsonb,
    deleted_at = now(), deleted_by = v_kim
  where id = p_id;
  update public.chat_rooms set pinned_message_id = null, pinned_at = null where id = v.room_id and pinned_message_id = p_id;
  return case when v_kim = 'sender' then v_yol end;
end $$;

-- ───────────────────────── Etiket bildirimleri: gönderi ve yorum ─────────────────────────

-- Anonim gönderide etiketleme kapalıdır (kimin yazdığı anlaşılmasın, adı verilen kişi yanıt veremez durumda kalmasın).
create or replace function public.bildirim_gonderi_bahsetme() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous or position('@' in coalesce(new.body, '')) = 0 then return new; end if;
  insert into public.notifications (user_id, type, actor_id, post_id)
  select k, 'mention', new.author_id, new.id from unnest(public._bahsedilenler(new.body)) k
  where k <> new.author_id and not public._engelli_mi(k, new.author_id);
  return new;
exception when others then
  return new; -- bildirim yazılamaması gönderiyi durdurmasın
end $$;
drop trigger if exists posts_bahsetme_bildirim on public.posts;
create trigger posts_bahsetme_bildirim after insert on public.posts
  for each row execute function public.bildirim_gonderi_bahsetme();

-- Yorumda etiketlenen kişi "senden bahsetti" bildirimi alır; aynı yorum için ayrıca "yorum yaptı" bildirimi gitmez.
create or replace function public.bildirim_yorum() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_sahip uuid;
  v_etiket uuid[] := '{}';
begin
  select author_id into v_sahip from public.posts where id = new.post_id;
  if position('@' in coalesce(new.body, '')) > 0 then
    select coalesce(array_agg(k), '{}') into v_etiket from unnest(public._bahsedilenler(new.body)) k
      where k <> new.author_id and not public._engelli_mi(k, new.author_id);
    insert into public.notifications (user_id, type, actor_id, post_id)
      select k, 'mention', new.author_id, new.post_id from unnest(v_etiket) k;
  end if;

  if v_sahip is not null and v_sahip <> new.author_id and not (v_sahip = any (v_etiket)) then
    insert into public.notifications (user_id, type, actor_id, post_id) values (v_sahip, 'comment', new.author_id, new.post_id);
  end if;

  insert into public.notifications (user_id, type, actor_id, post_id)
  select distinct c.author_id, 'comment_reply', new.author_id, new.post_id
  from public.post_comments c
  where c.post_id = new.post_id
    and c.author_id <> new.author_id
    and c.author_id is distinct from v_sahip
    and not (c.author_id = any (v_etiket))
    and not public._engelli_mi(c.author_id, new.author_id)
    and not exists (
      select 1 from public.notifications n
      where n.user_id = c.author_id and n.type = 'comment_reply' and n.post_id = new.post_id and n.read_at is null
    );
  return new;
end $$;

-- ───────────────────────── Sohbet listesi: etiketlendim mi ─────────────────────────

drop function if exists public.my_rooms();
create function public.my_rooms()
returns table (id uuid, name text, kind text, post_id uuid, member_count bigint, last_body text, last_kind text, last_at timestamptz, unread bigint, pending bigint, peer_id uuid, peer_avatar text, photo_path text, group_id uuid, group_tag text, muted_until timestamptz, bahsedildi boolean)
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
    gr.id, gr.tag, cm.muted_until,
    exists (select 1 from public.chat_messages m
      where m.room_id = r.id and m.sender_id <> cm.user_id and m.created_at > cm.last_read_at and m.deleted_at is null
        and (m.herkes or cm.user_id = any (m.bahsedilenler)))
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

-- ───────────────────────── Mesaj şikâyeti ─────────────────────────

-- 'tamam' ya da 'zaten' döner. Şikâyet edilen mesajın içeriği incelemeye kopyalanır; sohbetin geri kalanı yetkiliye açılmaz.
create or replace function public.mesaj_sikayet(p_id uuid, p_neden text, p_not text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.chat_messages;
  v_yol text;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  select * into v from public.chat_messages where id = p_id;
  if not found or v.deleted_at is not null or v.kind = 'system' then raise exception 'mesaj yok' using errcode = 'P0002'; end if;
  if v.sender_id = v_uid or not public.is_room_member(v.room_id) or not public.kulup_mesaji_gorunur(v.room_id, v.created_at) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  if (select count(*) from public.message_reports where reporter_id = v_uid and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'cok hizli' using errcode = 'P0001';
  end if;
  v_yol := v.media_path;
  if v.tek_sefer then select path into v_yol from public.anlik_fotolar where message_id = p_id; end if;
  insert into public.message_reports (message_id, room_id, oda_turu, reported_id, reporter_id, reason, detail, icerik_turu, govde, media_path, tek_sefer, mesaj_zamani)
  select p_id, v.room_id, r.kind, v.sender_id, v_uid, left(p_neden, 100), nullif(left(btrim(coalesce(p_not, '')), 300), ''), v.kind, v.body, v_yol, v.tek_sefer, v.created_at
  from public.chat_rooms r where r.id = v.room_id
  on conflict (message_id, reporter_id) do nothing;
  if not found then return 'zaten'; end if;
  return 'tamam';
end $$;

create or replace function public.sikayet_acil_bildir_mesaj() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sikayet_acil_mi(new.reason) then return new; end if;
  insert into public.notifications (user_id, type, actor_id, body)
  select s.user_id, 'staff_urgent', new.reported_id, left('Acil · ' || new.reason || ': mesaj şikâyeti', 200)
  from public.staff s where s.user_id <> new.reporter_id
  on conflict (user_id, actor_id) where type = 'staff_urgent' and post_id is null do nothing;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists message_reports_acil_bildir on public.message_reports;
create trigger message_reports_acil_bildir after insert on public.message_reports
  for each row execute function public.sikayet_acil_bildir_mesaj();

create or replace function public.sikayet_sonuc_bildir_mesaj() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, body)
  values (new.reporter_id, 'report_reviewed',
    case when new.status = 'actioned' then 'Mesaj şikâyetin incelendi ve gerekli işlem yapıldı. Teşekkürler.'
         else 'Mesaj şikâyetin incelendi; mesaj topluluk kurallarına aykırı bulunmadı. Teşekkürler.' end);
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists message_reports_sonuc_bildir on public.message_reports;
create trigger message_reports_sonuc_bildir after update of status on public.message_reports
  for each row when (old.status = 'open' and new.status in ('actioned', 'dismissed'))
  execute function public.sikayet_sonuc_bildir_mesaj();

-- ───────────────────────── Yönetim: mevcut şikâyet kuyruğuna "mesaj" türü ─────────────────────────

alter table public.sikayet_ustlenme drop constraint if exists sikayet_ustlenme_tur_check;
alter table public.sikayet_ustlenme add constraint sikayet_ustlenme_tur_check check (tur in ('gonderi', 'profil', 'mesaj'));

create or replace function public.yonetim_ustlen(p_tur text, p_ref uuid, p_birak boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n integer;
begin
  perform public._need('moderator');
  if p_tur not in ('gonderi', 'profil', 'mesaj') then raise exception 'gecersiz tur'; end if;
  if p_birak then
    delete from public.sikayet_ustlenme where tur = p_tur and ref_id = p_ref and user_id = v_me;
    return true;
  end if;
  insert into public.sikayet_ustlenme (tur, ref_id, user_id) values (p_tur, p_ref, v_me)
    on conflict (tur, ref_id) do update set user_id = excluded.user_id, created_at = now()
    where public.sikayet_ustlenme.user_id = excluded.user_id or public.sikayet_ustlenme.created_at < now() - interval '2 hours';
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

create or replace function public._yonetim_sayilar_ic() returns table (acik integer, acil integer, gecikmis integer, ort_bekleme_dk integer)
language sql stable security definer set search_path = '' as $$
  with k as (
    select min(r.created_at) as ilk, bool_or(public.sikayet_acil_mi(r.reason)) as acil
    from public.post_reports r where r.status = 'open' group by r.post_id
    union all
    select min(r.created_at), bool_or(public.sikayet_acil_mi(r.reason))
    from public.user_reports r where r.status = 'open' group by r.reported_id
    union all
    select min(r.created_at), bool_or(public.sikayet_acil_mi(r.reason))
    from public.message_reports r where r.status = 'open' group by r.message_id
  )
  select count(*)::int,
         (count(*) filter (where acil))::int,
         (count(*) filter (where ilk < now() - interval '24 hours'))::int,
         coalesce((avg(extract(epoch from now() - ilk)) / 60)::int, 0)
  from k;
$$;

create or replace function public.yonetim_kuyruk(p_durum text default 'open', p_limit integer default 40)
returns table (
  tur text, ref_id uuid, kategori text, onizleme text, yazar_id uuid, yazar_ad text, yazar_kullanici text, anonim boolean,
  sikayet_sayisi integer, nedenler jsonb, acil boolean, kaldirildi boolean, ilk_sikayet timestamptz, son_islem timestamptz,
  ustlenen_ad text, ustlenen_ben boolean, onceki_yaptirim integer, geri_alinabilir boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  perform public._need('moderator');
  return query
  select q.* from (
    select 'gonderi'::text as tur, p.id as ref_id, p.category::text as kategori,
      left(coalesce(nullif(p.body, ''), 'Fotoğraflı gönderi'), 160) as onizleme,
      p.author_id as yazar_id, coalesce(pr.display_name, pr.username) as yazar_ad, pr.username as yazar_kullanici, p.is_anonymous as anonim,
      g.n as sikayet_sayisi,
      coalesce((select jsonb_object_agg(z.r, z.c) from (
        select coalesce(nullif(x.reason, ''), 'Belirtilmedi') as r, count(*) as c from public.post_reports x
        where x.post_id = g.ref and ((p_durum = 'open' and x.status = 'open') or (p_durum <> 'open' and x.status <> 'open' and x.handled_at > now() - interval '7 days'))
        group by 1) z), '{}'::jsonb) as nedenler,
      g.acil, (p.removed_at is not null) as kaldirildi, g.ilk as ilk_sikayet, g.son as son_islem,
      cl.ad as ustlenen_ad, coalesce(cl.ben, false) as ustlenen_ben,
      (select count(*)::int from public.user_sanctions s where s.user_id = p.author_id) as onceki_yaptirim,
      (p_durum <> 'open' and g.son > now() - interval '1 hour') as geri_alinabilir
    from (
      select r.post_id as ref, count(*)::int as n, bool_or(public.sikayet_acil_mi(r.reason)) as acil,
             min(r.created_at) as ilk, max(coalesce(r.handled_at, r.created_at)) as son
      from public.post_reports r
      where (p_durum = 'open' and r.status = 'open') or (p_durum <> 'open' and r.status <> 'open' and r.handled_at > now() - interval '7 days')
      group by r.post_id
    ) g
    join public.posts p on p.id = g.ref
    join public.profiles pr on pr.id = p.author_id
    left join lateral (
      select coalesce(up.display_name, up.username) as ad, (u.user_id = v_me) as ben
      from public.sikayet_ustlenme u join public.profiles up on up.id = u.user_id
      where u.tur = 'gonderi' and u.ref_id = g.ref and u.created_at > now() - interval '2 hours'
    ) cl on p_durum = 'open'

    union all

    select 'profil'::text, pr.id, null::text,
      left(coalesce(nullif(pr.bio, ''), '@' || pr.username), 160),
      pr.id, coalesce(pr.display_name, pr.username), pr.username, false,
      g.n,
      coalesce((select jsonb_object_agg(z.r, z.c) from (
        select coalesce(nullif(x.reason, ''), 'Belirtilmedi') as r, count(*) as c from public.user_reports x
        where x.reported_id = g.ref and ((p_durum = 'open' and x.status = 'open') or (p_durum <> 'open' and x.status <> 'open' and x.handled_at > now() - interval '7 days'))
        group by 1) z), '{}'::jsonb),
      g.acil, false, g.ilk, g.son,
      cl.ad, coalesce(cl.ben, false),
      (select count(*)::int from public.user_sanctions s where s.user_id = pr.id),
      (p_durum <> 'open' and g.son > now() - interval '1 hour')
    from (
      select r.reported_id as ref, count(*)::int as n, bool_or(public.sikayet_acil_mi(r.reason)) as acil,
             min(r.created_at) as ilk, max(coalesce(r.handled_at, r.created_at)) as son
      from public.user_reports r
      where (p_durum = 'open' and r.status = 'open') or (p_durum <> 'open' and r.status <> 'open' and r.handled_at > now() - interval '7 days')
      group by r.reported_id
    ) g
    join public.profiles pr on pr.id = g.ref
    left join lateral (
      select coalesce(up.display_name, up.username) as ad, (u.user_id = v_me) as ben
      from public.sikayet_ustlenme u join public.profiles up on up.id = u.user_id
      where u.tur = 'profil' and u.ref_id = g.ref and u.created_at > now() - interval '2 hours'
    ) cl on p_durum = 'open'

    union all

    select 'mesaj'::text, g.ref, null::text,
      left(public._mesaj_sikayet_ozeti(g.icerik_turu, g.govde, g.tek), 160),
      pr.id, coalesce(pr.display_name, pr.username), pr.username, false,
      g.n,
      coalesce((select jsonb_object_agg(z.r, z.c) from (
        select coalesce(nullif(x.reason, ''), 'Belirtilmedi') as r, count(*) as c from public.message_reports x
        where x.message_id = g.ref and ((p_durum = 'open' and x.status = 'open') or (p_durum <> 'open' and x.status <> 'open' and x.handled_at > now() - interval '7 days'))
        group by 1) z), '{}'::jsonb),
      g.acil,
      not exists (select 1 from public.chat_messages m where m.id = g.ref and m.deleted_at is null),
      g.ilk, g.son,
      cl.ad, coalesce(cl.ben, false),
      (select count(*)::int from public.user_sanctions s where s.user_id = pr.id),
      (p_durum <> 'open' and g.son > now() - interval '1 hour')
    from (
      select r.message_id as ref, (array_agg(r.reported_id))[1] as kisi, count(*)::int as n, bool_or(public.sikayet_acil_mi(r.reason)) as acil,
             min(r.created_at) as ilk, max(coalesce(r.handled_at, r.created_at)) as son,
             (array_agg(r.icerik_turu order by r.created_at))[1] as icerik_turu, (array_agg(r.govde order by r.created_at))[1] as govde, bool_or(r.tek_sefer) as tek
      from public.message_reports r
      where (p_durum = 'open' and r.status = 'open') or (p_durum <> 'open' and r.status <> 'open' and r.handled_at > now() - interval '7 days')
      group by r.message_id
    ) g
    join public.profiles pr on pr.id = g.kisi
    left join lateral (
      select coalesce(up.display_name, up.username) as ad, (u.user_id = v_me) as ben
      from public.sikayet_ustlenme u join public.profiles up on up.id = u.user_id
      where u.tur = 'mesaj' and u.ref_id = g.ref and u.created_at > now() - interval '2 hours'
    ) cl on p_durum = 'open'
  ) q
  order by
    case when p_durum = 'open' then q.acil::int end desc nulls last,
    case when p_durum = 'open' then q.ilk_sikayet end asc nulls last,
    q.son_islem desc
  limit greatest(least(p_limit, 100), 1);
end $$;

create or replace function public.yonetim_detay(p_tur text, p_ref uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid; v_icerik jsonb; v_sik jsonb; v_yazar jsonb; v_ust jsonb; v_geri boolean;
begin
  perform public._need('moderator');
  if p_tur = 'gonderi' then
    select p.author_id, jsonb_build_object('metin', p.body, 'kategori', p.category::text, 'yer', p.place, 'foto', p.has_photo, 'tarih', p.created_at,
             'kaldirildi', p.removed_at is not null, 'kaldirma_nedeni', p.removed_reason, 'anonim', p.is_anonymous)
      into v_user, v_icerik from public.posts p where p.id = p_ref;
    select coalesce(jsonb_agg(jsonb_build_object('neden', coalesce(nullif(r.reason, ''), 'Belirtilmedi'), 'not', r.detail, 'kullanici', rp.username,
             'zaman', r.created_at, 'durum', r.status) order by r.created_at desc), '[]'::jsonb)
      into v_sik from public.post_reports r join public.profiles rp on rp.id = r.reporter_id where r.post_id = p_ref;
    v_geri := exists (select 1 from public.post_reports r where r.post_id = p_ref and r.status <> 'open' and r.handled_at > now() - interval '1 hour');
  elsif p_tur = 'profil' then
    v_user := p_ref;
    select jsonb_build_object('metin', pr.bio, 'kategori', null, 'ad', pr.display_name, 'foto', pr.avatar_path, 'tarih', pr.created_at, 'kaldirildi', false, 'anonim', false)
      into v_icerik from public.profiles pr where pr.id = p_ref;
    select coalesce(jsonb_agg(jsonb_build_object('neden', coalesce(nullif(r.reason, ''), 'Belirtilmedi'), 'not', r.detail, 'kullanici', rp.username,
             'zaman', r.created_at, 'durum', r.status) order by r.created_at desc), '[]'::jsonb)
      into v_sik from public.user_reports r join public.profiles rp on rp.id = r.reporter_id where r.reported_id = p_ref;
    v_geri := exists (select 1 from public.user_reports r where r.reported_id = p_ref and r.status <> 'open' and r.handled_at > now() - interval '1 hour');
  elsif p_tur = 'mesaj' then
    select r.reported_id, jsonb_build_object('metin', public._mesaj_sikayet_ozeti(r.icerik_turu, r.govde, r.tek_sefer), 'kategori', null,
             'yer', case r.oda_turu when 'dm' then 'Birebir sohbet' when 'club' then 'Grup sohbeti' else 'Sürüş sohbeti' end,
             'foto', false, 'tarih', r.mesaj_zamani,
             'kaldirildi', not exists (select 1 from public.chat_messages m where m.id = p_ref and m.deleted_at is null),
             'kaldirma_nedeni', null, 'anonim', false,
             'mesaj_turu', r.icerik_turu, 'medya', r.media_path, 'kova', case when r.tek_sefer then 'chat-anlik' else 'chat-media' end)
      into v_user, v_icerik from public.message_reports r where r.message_id = p_ref order by r.created_at limit 1;
    select coalesce(jsonb_agg(jsonb_build_object('neden', coalesce(nullif(r.reason, ''), 'Belirtilmedi'), 'not', r.detail, 'kullanici', rp.username,
             'zaman', r.created_at, 'durum', r.status) order by r.created_at desc), '[]'::jsonb)
      into v_sik from public.message_reports r join public.profiles rp on rp.id = r.reporter_id where r.message_id = p_ref;
    v_geri := exists (select 1 from public.message_reports r where r.message_id = p_ref and r.status <> 'open' and r.handled_at > now() - interval '1 hour');
  else
    raise exception 'gecersiz tur';
  end if;
  if v_user is null or v_icerik is null then raise exception 'bulunamadi'; end if;

  select jsonb_build_object('id', pr.id, 'kullanici', pr.username, 'ad', pr.display_name, 'uyelik', pr.created_at,
      'gonderi', (select count(*) from public.posts x where x.author_id = pr.id),
      'kaldirilan', (select count(*) from public.posts x where x.author_id = pr.id and x.removed_at is not null),
      'sikayet_alinan', (select count(*) from public.post_reports x join public.posts p2 on p2.id = x.post_id where p2.author_id = pr.id)
                        + (select count(*) from public.user_reports x where x.reported_id = pr.id)
                        + (select count(*) from public.message_reports x where x.reported_id = pr.id),
      'yaptirim', (select count(*) from public.user_sanctions s where s.user_id = pr.id),
      'kisitli', public.is_restricted(pr.id))
    into v_yazar from public.profiles pr where pr.id = v_user;

  select jsonb_build_object('ad', coalesce(up.display_name, up.username), 'ben', u.user_id = (select auth.uid()))
    into v_ust
    from public.sikayet_ustlenme u join public.profiles up on up.id = u.user_id
    where u.tur = p_tur and u.ref_id = p_ref and u.created_at > now() - interval '2 hours';

  return jsonb_build_object('icerik', v_icerik, 'sikayetler', v_sik, 'yazar', v_yazar, 'ustlenen', v_ust, 'geri_alinabilir', coalesce(v_geri, false));
end $$;

create or replace function public.yonetim_uyar(p_tur text, p_ref uuid, p_neden text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_me uuid := (select auth.uid());
begin
  perform public._need('moderator');
  if p_tur = 'gonderi' then
    select author_id into v_user from public.posts where id = p_ref;
  elsif p_tur = 'profil' then
    v_user := p_ref;
  elsif p_tur = 'mesaj' then
    select reported_id into v_user from public.message_reports where message_id = p_ref limit 1;
  else
    raise exception 'gecersiz tur';
  end if;
  if v_user is null then raise exception 'bulunamadi'; end if;
  perform public.admin_sanction(v_user, 'warning', p_neden);
  if p_tur = 'gonderi' then
    update public.post_reports set status = 'actioned', handled_by = v_me, handled_at = now() where post_id = p_ref and status = 'open';
  elsif p_tur = 'mesaj' then
    update public.message_reports set status = 'actioned', handled_by = v_me, handled_at = now() where message_id = p_ref and status = 'open';
  else
    update public.user_reports set status = 'actioned', handled_by = v_me, handled_at = now() where reported_id = p_ref and status = 'open';
  end if;
end $$;

create or replace function public.yonetim_geri_al(p_tur text, p_ref uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  if p_tur = 'gonderi' then
    if not exists (select 1 from public.post_reports where post_id = p_ref and status <> 'open' and handled_at > now() - interval '1 hour') then
      return false;
    end if;
    update public.posts set removed_at = null, removed_by = null, removed_reason = null where id = p_ref and removed_at is not null;
    update public.post_reports set status = 'open', handled_by = null, handled_at = null, handler_note = null
      where post_id = p_ref and status <> 'open' and handled_at > now() - interval '1 hour';
    delete from public.notifications where post_id = p_ref and type in ('post_removed', 'report_reviewed') and created_at > now() - interval '1 hour';
    perform public._audit('report.undo', 'post', p_ref::text);
    return true;
  elsif p_tur = 'profil' then
    if not exists (select 1 from public.user_reports where reported_id = p_ref and status <> 'open' and handled_at > now() - interval '1 hour') then
      return false;
    end if;
    delete from public.notifications n using public.user_reports r
      where r.reported_id = p_ref and r.status <> 'open' and r.handled_at > now() - interval '1 hour'
        and n.user_id = r.reporter_id and n.type = 'report_reviewed' and n.post_id is null and n.created_at > now() - interval '1 hour';
    update public.user_reports set status = 'open', handled_by = null, handled_at = null, handler_note = null
      where reported_id = p_ref and status <> 'open' and handled_at > now() - interval '1 hour';
    perform public._audit('report.undo', 'user', p_ref::text);
    return true;
  elsif p_tur = 'mesaj' then
    if not exists (select 1 from public.message_reports where message_id = p_ref and status <> 'open' and handled_at > now() - interval '1 hour') then
      return false;
    end if;
    delete from public.notifications n using public.message_reports r
      where r.message_id = p_ref and r.status <> 'open' and r.handled_at > now() - interval '1 hour'
        and n.user_id = r.reporter_id and n.type = 'report_reviewed' and n.post_id is null and n.created_at > now() - interval '1 hour';
    update public.message_reports set status = 'open', handled_by = null, handled_at = null, handler_note = null
      where message_id = p_ref and status <> 'open' and handled_at > now() - interval '1 hour';
    perform public._audit('report.undo', 'message', p_ref::text);
    return true;
  end if;
  raise exception 'gecersiz tur';
end $$;

-- Web paneli: mesaj bazında gruplu liste.
create or replace function public.admin_mesaj_sikayetleri(p_status text default 'open', p_limit integer default 30, p_offset integer default 0)
returns table (message_id uuid, user_id uuid, username text, display_name text, avatar_path text, oda_turu text, icerik_turu text, ozet text,
               media_path text, kova text, silindi boolean, mesaj_zamani timestamptz, report_count bigint, open_count bigint,
               reasons jsonb, details jsonb, last_report_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return query
  with g as (
    select r.message_id as mid, (array_agg(r.reported_id))[1] as uid, (array_agg(r.oda_turu))[1] as oda, (array_agg(r.icerik_turu order by r.created_at))[1] as tur,
      (array_agg(r.govde order by r.created_at))[1] as govde, max(r.media_path) as yol, bool_or(r.tek_sefer) as tek, min(r.mesaj_zamani) as mz,
      count(*) as n, count(*) filter (where r.status = 'open') as n_open, max(r.created_at) as son
    from public.message_reports r group by r.message_id
  ), f as (
    select g.*, count(*) over () as toplam from g
    where p_status = 'all' or (p_status = 'open' and g.n_open > 0) or (p_status = 'handled' and g.n_open = 0)
  )
  select f.mid, f.uid, pr.username, pr.display_name, pr.avatar_path, f.oda, f.tur, public._mesaj_sikayet_ozeti(f.tur, f.govde, f.tek),
    f.yol, case when f.tek then 'chat-anlik' else 'chat-media' end,
    not exists (select 1 from public.chat_messages m where m.id = f.mid and m.deleted_at is null), f.mz, f.n, f.n_open,
    coalesce((select jsonb_object_agg(q.r, q.c) from (
      select coalesce(nullif(x.reason, ''), 'Belirtilmedi') as r, count(*) as c from public.message_reports x where x.message_id = f.mid group by 1) q), '{}'::jsonb),
    coalesce((select jsonb_agg(x.detail order by x.created_at desc) from public.message_reports x where x.message_id = f.mid and x.detail is not null), '[]'::jsonb),
    f.son, f.toplam
  from f join public.profiles pr on pr.id = f.uid
  order by (f.n_open > 0) desc, f.n_open desc, f.son desc
  limit greatest(least(p_limit, 100), 1) offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_dismiss_message_reports(p_message uuid, p_note text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform public._need('moderator');
  update public.message_reports set status = 'dismissed', handled_by = (select auth.uid()), handled_at = now(), handler_note = left(p_note, 300)
    where message_id = p_message and status = 'open';
  get diagnostics n = row_count;
  perform public._audit('message_report.dismiss', 'message', p_message::text, jsonb_build_object('count', n, 'note', p_note));
  return n;
end $$;

-- Mesajı kaldırır (yerinde "yönetici tarafından silindi" yazar), yazana uyarı bildirimi gider, şikâyetler kapanır.
create or replace function public.admin_remove_message(p_message uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yazan uuid; v_govde text;
begin
  perform public._need('moderator');
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'neden gerekli'; end if;
  if not exists (select 1 from public.message_reports where message_id = p_message) then raise exception 'sikayet yok'; end if;
  select reported_id, govde into v_yazan, v_govde from public.message_reports where message_id = p_message order by created_at limit 1;
  if exists (select 1 from public.chat_messages where id = p_message and deleted_at is null) then
    perform public.mesaj_sil(p_message);
  end if;
  update public.message_reports set status = 'actioned', handled_by = (select auth.uid()), handled_at = now() where message_id = p_message and status = 'open';
  insert into public.notifications (user_id, type, body) values (v_yazan, 'warning', left('Bir mesajın kaldırıldı: ' || trim(p_reason), 300));
  perform public._audit('message.remove', 'message', p_message::text, jsonb_build_object('reason', p_reason, 'author_id', v_yazan, 'body', left(v_govde, 280)));
end $$;

-- ───────────────────────── Gönderi bağlantısı (roteri.app/p/KİMLİK) ─────────────────────────

-- Girişsiz de çağrılır: yalnız tür ve metnin başı döner; yazan, fotoğraf ve konum dönmez. Kaldırılan gönderi bulunmaz.
create or replace function public.gonderi_baglantisi(p_id uuid) returns table (id uuid, kategori text, ozet text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.category::text, left(p.body, 180) from public.posts p where p.id = p_id and p.removed_at is null;
$$;

-- ───────────────────────── Temizlik (service_role) ─────────────────────────

-- Silinmesi gereken tek seferlik dosyalar: herkes açtı, mesaj silindi, 14 gün doldu ya da mesajı hiç oluşmadı. Şikâyetliler hariç.
create or replace function public.anlik_temizlenecek(p_limit integer default 200) returns table (ad text)
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'chat-anlik' and not public.mesaj_medyasi_sikayetli(o.name)
    and (o.created_at < now() - interval '14 days'
      or public._anlik_bitti(o.name)
      or (o.created_at < now() - interval '1 hour' and not exists (select 1 from public.anlik_fotolar f where f.path = o.name)))
  limit greatest(least(p_limit, 1000), 1);
$$;

-- ───────────────────────── Yetkiler ─────────────────────────

do $$
declare f text;
begin
  -- Yalnız sunucu içi
  foreach f in array array['_engelli_mi(uuid, uuid)', '_bahsedilenler(text)', '_oda_yoneticisi(uuid, uuid)', '_mesaj_sikayet_ozeti(text, text, boolean)', '_anlik_bitti(text)',
    '_yonetim_sayilar_ic()', 'anlik_temizlenecek(integer)', 'sohbet_mesaji_hazirla()', 'tepkileri_temizle()', 'bildirim_gonderi_bahsetme()', 'bildirim_yorum()',
    'sikayet_acil_bildir_mesaj()', 'sikayet_sonuc_bildir_mesaj()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  -- Giriş yapan kullanıcı
  foreach f in array array['mesaj_tepki(uuid, text)', 'mesaj_sabitle(uuid, boolean)', 'anlik_foto_ac(uuid)', 'anlik_okunabilir(text)', 'anlik_silinebilir(text)',
    'mesaj_medyasi_sikayetli(text)', 'mesaj_sil(uuid)', 'my_rooms()', 'mesaj_sikayet(uuid, text, text)',
    'yonetim_ustlen(text, uuid, boolean)', 'yonetim_kuyruk(text, integer)', 'yonetim_detay(text, uuid)', 'yonetim_uyar(text, uuid, text)', 'yonetim_geri_al(text, uuid)',
    'admin_mesaj_sikayetleri(text, integer, integer)', 'admin_dismiss_message_reports(uuid, text)', 'admin_remove_message(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function public.anlik_temizlenecek(integer) to service_role;
revoke all on function public.gonderi_baglantisi(uuid) from public;
grant execute on function public.gonderi_baglantisi(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
