-- Yorum ve mesajlarda düzenleme ve silme.
-- Düzenleme: yalnız yazan, ilk 15 dakika içinde; düzenlenenlerde "düzenlendi" etiketi (edited_at).
-- Yorum silme: yazan ya da gönderinin sahibi (kalıcı silinir).
-- Mesaj silme: yazan ya da grup sohbetinde kurucu/yönetici (iz kalır: "Bu mesaj silindi").
-- Silinen mesajın gövdesi yer tutucu metinle değişir, foto/konum bilgisi temizlenir; eski uygulama sürümleri de
-- bu metni sıradan bir mesaj gibi gösterir. Uygulanması güvenlidir; birden çok kez çalıştırılabilir.

alter table public.post_comments add column if not exists edited_at timestamptz;
alter table public.chat_messages add column if not exists edited_at timestamptz;
alter table public.chat_messages add column if not exists deleted_at timestamptz;
-- sender: yazan sildi · admin: grup kurucusu/yöneticisi ya da uygulama yetkilisi sildi.
alter table public.chat_messages add column if not exists deleted_by text;
alter table public.chat_messages drop constraint if exists chat_messages_deleted_by_check;
alter table public.chat_messages add constraint chat_messages_deleted_by_check
  check (deleted_by is null or deleted_by in ('sender', 'admin'));

-- Düzenlenen metin de küfür süzgecinden geçer (eklemedeki tetikleyicinin güncelleme karşılığı).
drop trigger if exists post_comments_moderasyon_duzenle on public.post_comments;
create trigger post_comments_moderasyon_duzenle before update of body on public.post_comments
  for each row when (new.body is distinct from old.body)
  execute function public.moderasyon_metin_kontrol();
drop trigger if exists chat_messages_moderasyon_duzenle on public.chat_messages;
create trigger chat_messages_moderasyon_duzenle before update of body on public.chat_messages
  for each row when (new.kind = 'text' and new.body is distinct from old.body and new.deleted_at is null)
  execute function public.moderasyon_metin_kontrol();

-- ───────────────────────── Yorumlar ─────────────────────────

-- Gönderi sahibi kendi gönderisindeki her yorumu silebilir (yazanın kendi silmesi zaten vardı).
drop policy if exists post_comments_gonderi_sahibi_siler on public.post_comments;
create policy post_comments_gonderi_sahibi_siler on public.post_comments for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));

create or replace function public.yorum_duzenle(p_id uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 280 then
    raise exception 'gecersiz metin' using errcode = '22023';
  end if;
  if public.is_restricted() then raise exception 'kisitli' using errcode = '42501'; end if;
  update public.post_comments set body = v_body, edited_at = now()
  where id = p_id and author_id = v_uid and created_at > now() - interval '15 minutes'
    and body is distinct from v_body;
  if not found and not exists (
    select 1 from public.post_comments where id = p_id and author_id = v_uid and body = v_body
  ) then
    raise exception 'DUZENLEME_SURESI' using errcode = 'P0001',
      hint = 'Yorumlar yalnızca ilk 15 dakika içinde düzenlenebilir.';
  end if;
end $$;

-- ───────────────────────── Mesajlar ─────────────────────────

create or replace function public.mesaj_duzenle(p_id uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v public.chat_messages;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 1000 then
    raise exception 'gecersiz metin' using errcode = '22023';
  end if;
  if public.is_restricted() then raise exception 'kisitli' using errcode = '42501'; end if;
  select * into v from public.chat_messages where id = p_id;
  if not found or v.sender_id <> v_uid or v.kind <> 'text' or v.deleted_at is not null
     or v.created_at <= now() - interval '15 minutes' then
    raise exception 'DUZENLEME_SURESI' using errcode = 'P0001',
      hint = 'Mesajlar yalnızca ilk 15 dakika içinde düzenlenebilir.';
  end if;
  if not public.is_room_member(v.room_id) or not public.kulup_yazilabilir(v.room_id) or public.room_blocked(v.room_id) then
    raise exception 'yetki yok' using errcode = '42501';
  end if;
  if v.body = v_body then return; end if;
  update public.chat_messages set body = v_body, edited_at = now() where id = p_id;
end $$;

-- Mesajı siler, izini bırakır. Yetki: yazan (odada üyeyse); grup sohbetinde kurucu herkesi, yönetici sıradan üyeleri;
-- uygulama yetkilisi (moderatör+) her mesajı. Silinen fotoğrafın depo yolunu döner (yazan dosyayı da kaldırır).
create or replace function public.mesaj_sil(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.chat_messages;
  v_benim text;
  v_yazan text;
  v_kim text;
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

  update public.chat_messages set
    kind = 'text',
    body = case v_kim when 'sender' then 'Bu mesaj silindi' else 'Bu mesaj yönetici tarafından silindi' end,
    media_path = null, lat = null, lng = null, edited_at = null,
    deleted_at = now(), deleted_by = v_kim
  where id = p_id;
  return case when v_kim = 'sender' then v.media_path end;
end $$;

-- Yazan, sildiği fotoğraf mesajının dosyasını kaldırabilir (yalnız kendi klasörü).
drop policy if exists chat_media_kendi_siler on storage.objects;
create policy chat_media_kendi_siler on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

revoke all on function public.yorum_duzenle(uuid, text) from public, anon;
revoke all on function public.mesaj_duzenle(uuid, text) from public, anon;
revoke all on function public.mesaj_sil(uuid) from public, anon;
grant execute on function public.yorum_duzenle(uuid, text) to authenticated;
grant execute on function public.mesaj_duzenle(uuid, text) to authenticated;
grant execute on function public.mesaj_sil(uuid) to authenticated;
