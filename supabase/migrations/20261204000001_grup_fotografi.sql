-- Sürüş grubu fotoğrafı: grubu açan kişi (sürüş sahibi) grup sohbetine fotoğraf ekleyebilir.
-- Dosya herkese açık "avatars" kovasına, sahibin kendi klasörüne (<uid>/...) yüklenir; yol burada tutulur.
alter table public.chat_rooms add column if not exists photo_path text;

create or replace function public.set_room_photo(p_room uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'giris gerekli'; end if;
  if p_path is not null and (storage.foldername(p_path))[1] is distinct from v_me::text then
    raise exception 'gecersiz yol';
  end if;
  update public.chat_rooms
     set photo_path = p_path
   where id = p_room and kind = 'group' and owner_id = v_me;
  if not found then raise exception 'yetki yok'; end if;
end;
$$;
revoke all on function public.set_room_photo(uuid, text) from public, anon;
grant execute on function public.set_room_photo(uuid, text) to authenticated;
