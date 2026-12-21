-- Genel duyuru: yönetim (admin ve üstü) tek seferde tüm kullanıcılara bildirim gönderir.
-- Her kullanıcıya normal bir bildirim satırı yazılır; anlık bildirim (push) mevcut `push` Edge Function'ı üzerinden gider.
alter table public.notifications add column if not exists title text;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
           'warning', 'post_removed', 'account_suspended', 'account_banned',
           'ride_cancelled', 'ride_reminder', 'ride_feedback', 'new_ride', 'ride_weather',
           'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed', 'announcement')
);

-- Gönderilen duyuruların kaydı (yalnız yönetim görür).
create table public.bildirim_duyurulari (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 60),
  body text not null check (char_length(body) between 1 and 300),
  sent_count integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.bildirim_duyurulari enable row level security;
create policy "bildirim_duyurulari_admin_okur" on public.bildirim_duyurulari for select to authenticated
  using (public.is_staff('admin'));

-- Tüm kullanıcılara gönder. Art arda yanlışlıkla gönderimi önlemek için 1 dakikalık bekleme vardır.
create function public.admin_duyuru_gonder(p_baslik text, p_metin text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_baslik text := trim(coalesce(p_baslik, ''));
  v_metin text := trim(coalesce(p_metin, ''));
  v_id uuid;
  v_n integer;
begin
  perform public._need('admin');
  if char_length(v_baslik) not between 1 and 60 then raise exception 'baslik 1-60 karakter olmali'; end if;
  if char_length(v_metin) not between 1 and 300 then raise exception 'mesaj 1-300 karakter olmali'; end if;
  if exists (select 1 from public.bildirim_duyurulari where created_at > now() - interval '1 minute') then
    raise exception 'cok sik duyuru gonderildi';
  end if;

  insert into public.bildirim_duyurulari (title, body, created_by)
  values (v_baslik, v_metin, (select auth.uid()))
  returning id into v_id;

  insert into public.notifications (user_id, type, title, body)
  select p.id, 'announcement', v_baslik, v_metin from public.profiles p;
  get diagnostics v_n = row_count;

  update public.bildirim_duyurulari set sent_count = v_n where id = v_id;
  perform public._audit('announcement_send', 'broadcast', v_id::text, jsonb_build_object('title', v_baslik, 'sent', v_n));
  return v_n;
end;
$$;
revoke all on function public.admin_duyuru_gonder(text, text) from public, anon;
grant execute on function public.admin_duyuru_gonder(text, text) to authenticated;

-- Son duyurular.
create function public.admin_duyuru_listesi(p_limit integer default 20)
returns table (id uuid, title text, body text, sent_count integer, created_at timestamptz, sender text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('admin');
  return query
    select d.id, d.title, d.body, d.sent_count, d.created_at, coalesce(pr.display_name, pr.username)
    from public.bildirim_duyurulari d left join public.profiles pr on pr.id = d.created_by
    order by d.created_at desc limit least(greatest(p_limit, 1), 50);
end;
$$;
revoke all on function public.admin_duyuru_listesi(integer) from public, anon;
grant execute on function public.admin_duyuru_listesi(integer) to authenticated;
