-- Grup bağlantısı (roteri.app/g/ETIKET): bağlantı grup profilini açar, kişi katılma isteği gönderir.
-- 1) Etiket değişince eski etiket 90 gün o gruba ayrılır: eski bağlantılar yeni etikete yönlenir, başka grup alamaz.
-- 2) grup_baglanti(etiket): uygulama ve web sayfası (giriş yapmadan) etiketi gruba çevirir.

alter table public.reserved_tags add column if not exists group_id uuid references public.groups (id) on delete cascade;
create index if not exists reserved_tags_grup_idx on public.reserved_tags (group_id) where group_id is not null;

-- Grubun kendi eski etiketi kendisi için ayrılmış sayılmaz (eski etiketine geri dönebilir).
create or replace function public.grup_etiket_musait(p_tag text, p_grup uuid default null)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_tag text := public.grup_etiket_duzelt(p_tag);
  v_norm text;
begin
  if v_tag !~ '^[A-ZÇĞİÖŞÜ0-9]{2,5}$' then return 'gecersiz'; end if;
  v_norm := public.grup_etiket_norm(v_tag);
  if public.moderasyon_kufur_var(v_tag) or public.moderasyon_kufur_var(v_norm) then return 'uygunsuz'; end if;
  if exists (
    select 1 from public.reserved_tags r
    where r.tag_norm = v_norm and (r.until is null or r.until > now())
      and (p_grup is null or r.group_id is distinct from p_grup)
  ) then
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

-- Etiket değişti (değişiklik talebi onayı ya da yetkili düzenlemesi): eski etiket 90 gün bu gruba ayrılır.
create or replace function public.grup_etiket_degisti()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.tag_norm is not distinct from old.tag_norm or old.status not in ('active', 'suspended') then
    return new;
  end if;
  -- Grup eski bir etiketine döndüyse o ayrılık kalkar.
  delete from public.reserved_tags where tag_norm = new.tag_norm and group_id = new.id;
  -- Kalıcı (yetkili) ayrılmış etikete dokunulmaz.
  insert into public.reserved_tags (tag_norm, note, until, group_id)
  values (old.tag_norm, left('Eski etiket: ' || new.name, 120), now() + interval '90 days', new.id)
  on conflict (tag_norm) do update
    set note = excluded.note, until = excluded.until, group_id = excluded.group_id
    where public.reserved_tags.until is not null;
  return new;
end $$;

drop trigger if exists grup_etiket_degisti on public.groups;
create trigger grup_etiket_degisti after update of tag_norm on public.groups
  for each row execute function public.grup_etiket_degisti();

-- Kapatılan grubun etiketi de o gruba bağlanır (bağlantı "aktif değil" gösterir).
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
  insert into public.reserved_tags (tag_norm, note, until, group_id)
  values (v_g.tag_norm, left('Kapatılan grup: ' || v_g.name, 120), now() + interval '90 days', p_id)
  on conflict (tag_norm) do update
    set until = case when public.reserved_tags.until is null then null else greatest(public.reserved_tags.until, excluded.until) end,
        group_id = case when public.reserved_tags.until is null then public.reserved_tags.group_id else excluded.group_id end;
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

-- Yetkilinin elle ayırdığı etiket kalıcıdır ve hiçbir gruba yönlenmez.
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
    on conflict (tag_norm) do update set note = excluded.note, until = null, group_id = null;
  end if;
  perform public._audit(case when p_sil then 'reserved_tag_remove' else 'reserved_tag_add' end, 'reserved_tag', v_norm, '{}'::jsonb);
end $$;

-- Bağlantıdaki etiketi gruba çevirir. Giriş gerekmez (web sayfası da çağırır); yalnız herkese açık bilgiler döner.
-- durum: active | pasif (askıda ya da kapalı: ad ve fotoğraf dönmez). eski: bağlantı grubun eski etiketiyle açıldı.
create or replace function public.grup_baglanti(p_etiket text)
returns table (id uuid, name text, tag text, photo_path text, description text, city text, member_count integer, durum text, eski boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_norm text := public.grup_etiket_norm(left(coalesce(p_etiket, ''), 12));
  v_id uuid;
  v_eski boolean := false;
begin
  if v_norm !~ '^[A-Z0-9]{2,5}$' then return; end if;
  select g.id into v_id from public.groups g where g.tag_norm = v_norm and g.status in ('active', 'suspended') limit 1;
  if v_id is null then
    select r.group_id into v_id from public.reserved_tags r
    where r.tag_norm = v_norm and r.group_id is not null and r.until > now();
    v_eski := v_id is not null;
  end if;
  if v_id is null then return; end if;
  return query
  select g.id,
    case when g.status = 'active' then g.name end,
    case when g.status = 'active' then g.tag end,
    case when g.status = 'active' then g.photo_path end,
    case when g.status = 'active' then g.description end,
    case when g.status = 'active' then c.name end,
    case when g.status = 'active' then g.member_count end,
    case when g.status = 'active' then 'active' else 'pasif' end,
    v_eski
  from public.groups g
  left join public.cities c on c.id = g.city_id
  where g.id = v_id and g.status in ('active', 'suspended', 'closed');
end $$;

revoke all on function public.grup_etiket_degisti() from public, anon, authenticated;
revoke all on function public.grup_baglanti(text) from public;
grant execute on function public.grup_baglanti(text) to anon, authenticated;
revoke all on function public.grup_etiket_musait(text, uuid) from public, anon;
grant execute on function public.grup_etiket_musait(text, uuid) to authenticated;
revoke all on function public._grup_kapat(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_ayrilmis_etiket(text, text, boolean) from public, anon;
grant execute on function public.admin_ayrilmis_etiket(text, text, boolean) to authenticated;
