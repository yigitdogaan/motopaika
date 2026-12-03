-- Mobil yönetim: yetkili hesaplar için uygulama içi şikâyet kuyruğu.
--  1) Kuyruk, sayaçlar, ayrıntı (bağlam), "bakıyorum" işareti, uyarı ve geri alma fonksiyonları
--  2) Acil nedenlerde yönetime anında bildirim, 24 saati geçenlere hatırlatma, günlük özet
--  3) Şikâyet sonuçlanınca şikâyet edene "incelendi" bildirimi
--  4) Ağır nedenlerde daha düşük otomatik gizleme eşiği
-- Gönderiyi kaldırma / şikâyeti reddetme için mevcut admin_remove_post, admin_dismiss_reports, admin_dismiss_user_reports kullanılır.

-- ───────────────────────── Bildirim türleri ─────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('ride_request', 'ride_accepted', 'ride_declined', 'salute', 'comment', 'comment_reply', 'follow_post', 'new_follower',
           'warning', 'post_removed', 'account_suspended', 'account_banned',
           'ride_cancelled', 'ride_reminder', 'ride_feedback', 'new_ride', 'ride_weather',
           'staff_urgent', 'staff_overdue', 'staff_digest', 'report_reviewed')
);
-- Aynı içerik için bir yetkiliye en çok bir acil bildirim ve bir gecikme hatırlatması; bir şikâyet edene bir sonuç bildirimi.
create unique index notifications_acil_gonderi_idx on public.notifications (user_id, post_id) where type = 'staff_urgent' and post_id is not null;
create unique index notifications_acil_profil_idx on public.notifications (user_id, actor_id) where type = 'staff_urgent' and post_id is null;
create unique index notifications_gecikme_gonderi_idx on public.notifications (user_id, post_id) where type = 'staff_overdue' and post_id is not null;
create unique index notifications_gecikme_profil_idx on public.notifications (user_id, actor_id) where type = 'staff_overdue' and post_id is null;
create unique index notifications_sonuc_gonderi_idx on public.notifications (user_id, post_id) where type = 'report_reviewed' and post_id is not null;

-- ───────────────────────── Acil nedenler ─────────────────────────
-- Bu nedenler kuyrukta "acil" görünür ve yönetime anında bildirim gönderir. Listeyi değiştirmek için fonksiyonu yeniden tanımla.
create function public.sikayet_acil_mi(p_neden text) returns boolean
language sql immutable as $$
  select coalesce(p_neden, '') in ('Çocuk güvenliği', 'Uygunsuz içerik');
$$;

-- ───────────────────────── Otomatik gizleme (eşik nedene göre) ─────────────────────────
-- Çocuk güvenliği: 1 şikâyet (şikâyet eden hesap en az 1 günlükse; yeni hesapta 2), uygunsuz içerik: 2, diğerleri: 3 farklı kişi.
create or replace function public.post_report_otomatik_gizle() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
  v_esik integer;
  v_author uuid;
begin
  select count(distinct reporter_id) into v_n from public.post_reports where post_id = new.post_id and status = 'open';
  v_esik := case when new.reason = 'Çocuk güvenliği' then 1 when new.reason = 'Uygunsuz içerik' then 2 else 3 end;
  if v_esik = 1 and exists (select 1 from public.profiles where id = new.reporter_id and created_at > now() - interval '1 day') then
    v_esik := 2;
  end if;
  if v_n >= v_esik then
    update public.posts set removed_at = now(), removed_reason = 'Otomatik: şikâyet nedeniyle gizlendi, inceleme bekliyor'
      where id = new.post_id and removed_at is null
      returning author_id into v_author;
    if v_author is not null then
      insert into public.notifications (user_id, type, post_id, body)
      values (v_author, 'post_removed', new.post_id,
        'Gönderin şikâyet aldığı için geçici olarak gizlendi. Ekibimiz inceleyecek; hata varsa gönderin geri açılır.');
      -- Otomatik gizlenen içerik yönetime hemen haber verilir.
      begin
        insert into public.notifications (user_id, type, post_id, body)
        select s.user_id, 'staff_urgent', new.post_id, 'Otomatik gizlendi · ' || coalesce(nullif(new.reason, ''), 'Şikâyet') || ': inceleme bekliyor'
        from public.staff s where s.user_id <> new.reporter_id
        on conflict (user_id, post_id) where type = 'staff_urgent' and post_id is not null do nothing;
      exception when others then null;
      end;
    end if;
  end if;
  return new;
end $$;

-- ───────────────────────── Acil şikâyette yönetime bildirim ─────────────────────────
create function public.sikayet_acil_bildir_gonderi() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ozet text;
begin
  if not public.sikayet_acil_mi(new.reason) then return new; end if;
  select left(coalesce(nullif(p.body, ''), 'Fotoğraflı gönderi'), 60) into v_ozet from public.posts p where p.id = new.post_id;
  insert into public.notifications (user_id, type, post_id, body)
  select s.user_id, 'staff_urgent', new.post_id, left('Acil · ' || new.reason || ': ' || coalesce(v_ozet, ''), 200)
  from public.staff s where s.user_id <> new.reporter_id
  on conflict (user_id, post_id) where type = 'staff_urgent' and post_id is not null do nothing;
  return new;
exception when others then
  return new;
end $$;
create trigger post_reports_acil_bildir after insert on public.post_reports
  for each row execute function public.sikayet_acil_bildir_gonderi();

create function public.sikayet_acil_bildir_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sikayet_acil_mi(new.reason) then return new; end if;
  insert into public.notifications (user_id, type, actor_id, body)
  select s.user_id, 'staff_urgent', new.reported_id, left('Acil · ' || new.reason || ': profil şikâyeti', 200)
  from public.staff s where s.user_id <> new.reporter_id
  on conflict (user_id, actor_id) where type = 'staff_urgent' and post_id is null do nothing;
  return new;
exception when others then
  return new;
end $$;
create trigger user_reports_acil_bildir after insert on public.user_reports
  for each row execute function public.sikayet_acil_bildir_profil();

-- ───────────────────────── Şikâyet edene sonuç bildirimi ─────────────────────────
create function public.sikayet_sonuc_bildir_gonderi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, post_id, body)
  values (new.reporter_id, 'report_reviewed', new.post_id,
    case when new.status = 'actioned' then 'Şikâyetin incelendi ve gerekli işlem yapıldı. Teşekkürler.'
         else 'Şikâyetin incelendi; içerik topluluk kurallarına aykırı bulunmadı. Teşekkürler.' end)
  on conflict (user_id, post_id) where type = 'report_reviewed' and post_id is not null do nothing;
  return new;
exception when others then
  return new;
end $$;
create trigger post_reports_sonuc_bildir after update of status on public.post_reports
  for each row when (old.status = 'open' and new.status in ('actioned', 'dismissed'))
  execute function public.sikayet_sonuc_bildir_gonderi();

create function public.sikayet_sonuc_bildir_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, body)
  values (new.reporter_id, 'report_reviewed',
    case when new.status = 'actioned' then 'Şikâyetin incelendi ve gerekli işlem yapıldı. Teşekkürler.'
         else 'Şikâyetin incelendi; profil topluluk kurallarına aykırı bulunmadı. Teşekkürler.' end);
  return new;
exception when others then
  return new;
end $$;
create trigger user_reports_sonuc_bildir after update of status on public.user_reports
  for each row when (old.status = 'open' and new.status in ('actioned', 'dismissed'))
  execute function public.sikayet_sonuc_bildir_profil();

-- ───────────────────────── "Bakıyorum" işareti ─────────────────────────
create table public.sikayet_ustlenme (
  tur text not null check (tur in ('gonderi', 'profil')),
  ref_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tur, ref_id)
);
alter table public.sikayet_ustlenme enable row level security;
-- Doğrudan erişim yok: yalnız fonksiyonlar. Üstlenme 2 saat sonra kendiliğinden düşer.

create function public.yonetim_ustlen(p_tur text, p_ref uuid, p_birak boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n integer;
begin
  perform public._need('moderator');
  if p_tur not in ('gonderi', 'profil') then raise exception 'gecersiz tur'; end if;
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

-- ───────────────────────── Sayaçlar ─────────────────────────
-- Açık şikâyeti olan gönderi ve profiller: sayı, acil, 24 saati geçen, ortalama bekleme. İç kullanım (yetki denetimi yok).
create function public._yonetim_sayilar_ic() returns table (acik integer, acil integer, gecikmis integer, ort_bekleme_dk integer)
language sql stable security definer set search_path = '' as $$
  with k as (
    select min(r.created_at) as ilk, bool_or(public.sikayet_acil_mi(r.reason)) as acil
    from public.post_reports r where r.status = 'open' group by r.post_id
    union all
    select min(r.created_at), bool_or(public.sikayet_acil_mi(r.reason))
    from public.user_reports r where r.status = 'open' group by r.reported_id
  )
  select count(*)::int,
         (count(*) filter (where acil))::int,
         (count(*) filter (where ilk < now() - interval '24 hours'))::int,
         coalesce((avg(extract(epoch from now() - ilk)) / 60)::int, 0)
  from k;
$$;
revoke all on function public._yonetim_sayilar_ic() from public, anon, authenticated;

create function public.yonetim_sayilar() returns table (acik integer, acil integer, gecikmis integer, ort_bekleme_dk integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need('moderator');
  return query select * from public._yonetim_sayilar_ic();
end $$;

-- ───────────────────────── Kuyruk ─────────────────────────
-- p_durum: 'open' (açık, acil ve en eski üstte) ya da 'handled' (son 7 günde işlenenler, en yeni üstte).
create function public.yonetim_kuyruk(p_durum text default 'open', p_limit integer default 40)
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
  ) q
  order by
    case when p_durum = 'open' then q.acil::int end desc nulls last,
    case when p_durum = 'open' then q.ilk_sikayet end asc nulls last,
    q.son_islem desc
  limit greatest(least(p_limit, 100), 1);
end $$;

-- ───────────────────────── Ayrıntı (karar için bağlam) ─────────────────────────
create function public.yonetim_detay(p_tur text, p_ref uuid) returns jsonb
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
  else
    raise exception 'gecersiz tur';
  end if;
  if v_user is null or v_icerik is null then raise exception 'bulunamadi'; end if;

  select jsonb_build_object('id', pr.id, 'kullanici', pr.username, 'ad', pr.display_name, 'uyelik', pr.created_at,
      'gonderi', (select count(*) from public.posts x where x.author_id = pr.id),
      'kaldirilan', (select count(*) from public.posts x where x.author_id = pr.id and x.removed_at is not null),
      'sikayet_alinan', (select count(*) from public.post_reports x join public.posts p2 on p2.id = x.post_id where p2.author_id = pr.id)
                        + (select count(*) from public.user_reports x where x.reported_id = pr.id),
      'yaptirim', (select count(*) from public.user_sanctions s where s.user_id = pr.id),
      'kisitli', public.is_restricted(pr.id))
    into v_yazar from public.profiles pr where pr.id = v_user;

  select jsonb_build_object('ad', coalesce(up.display_name, up.username), 'ben', u.user_id = (select auth.uid()))
    into v_ust
    from public.sikayet_ustlenme u join public.profiles up on up.id = u.user_id
    where u.tur = p_tur and u.ref_id = p_ref and u.created_at > now() - interval '2 hours';

  return jsonb_build_object('icerik', v_icerik, 'sikayetler', v_sik, 'yazar', v_yazar, 'ustlenen', v_ust, 'geri_alinabilir', coalesce(v_geri, false));
end $$;

-- ───────────────────────── Uyar (içerik kalır, şikâyetler "işlem yapıldı" olur) ─────────────────────────
create function public.yonetim_uyar(p_tur text, p_ref uuid, p_neden text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_me uuid := (select auth.uid());
begin
  perform public._need('moderator');
  if p_tur = 'gonderi' then
    select author_id into v_user from public.posts where id = p_ref;
  elsif p_tur = 'profil' then
    v_user := p_ref;
  else
    raise exception 'gecersiz tur';
  end if;
  if v_user is null then raise exception 'bulunamadi'; end if;
  perform public.admin_sanction(v_user, 'warning', p_neden);
  if p_tur = 'gonderi' then
    update public.post_reports set status = 'actioned', handled_by = v_me, handled_at = now() where post_id = p_ref and status = 'open';
  else
    update public.user_reports set status = 'actioned', handled_by = v_me, handled_at = now() where reported_id = p_ref and status = 'open';
  end if;
end $$;

-- ───────────────────────── Geri al (reddetme ve kaldırma, işlemden sonra 1 saat içinde) ─────────────────────────
create function public.yonetim_geri_al(p_tur text, p_ref uuid) returns boolean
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
  end if;
  raise exception 'gecersiz tur';
end $$;

-- ───────────────────────── Zamanlı bildirimler ─────────────────────────
-- 24 saati geçen açık şikâyetler için her yetkiliye bir kez hatırlatma; İstanbul saatiyle 09:00'da günlük özet.
create function public.yonetim_zamanli() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_k integer;
begin
  insert into public.notifications (user_id, type, post_id, body)
  select s.user_id, 'staff_overdue', g.post_id, '24 saati aşan şikâyet bekliyor'
  from public.staff s
  cross join (select post_id from public.post_reports where status = 'open' group by post_id having min(created_at) < now() - interval '24 hours') g
  on conflict (user_id, post_id) where type = 'staff_overdue' and post_id is not null do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  insert into public.notifications (user_id, type, actor_id, body)
  select s.user_id, 'staff_overdue', g.reported_id, '24 saati aşan profil şikâyeti bekliyor'
  from public.staff s
  cross join (select reported_id from public.user_reports where status = 'open' group by reported_id having min(created_at) < now() - interval '24 hours') g
  on conflict (user_id, actor_id) where type = 'staff_overdue' and post_id is null do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  if extract(hour from now() at time zone 'Europe/Istanbul') = 9 then
    insert into public.notifications (user_id, type, body)
    select s.user_id, 'staff_digest',
           c.acik || ' açık şikâyet bekliyor' || case when c.acil > 0 then ' (' || c.acil || ' acil)' else '' end
    from public.staff s
    cross join public._yonetim_sayilar_ic() c
    where c.acik > 0
      and not exists (select 1 from public.notifications x where x.user_id = s.user_id and x.type = 'staff_digest' and x.created_at > now() - interval '20 hours');
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  end if;
  return v_n;
end $$;
revoke all on function public.yonetim_zamanli() from public, anon, authenticated;

-- 30 dakikada bir çalışsın (pg_cron). Eklenti kapalıysa uyarı verir; panelden açıp bu bloğu yeniden çalıştırın.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('yonetim-zamanli') where exists (select 1 from cron.job where jobname = 'yonetim-zamanli');
  perform cron.schedule('yonetim-zamanli', '*/30 * * * *', 'select public.yonetim_zamanli()');
exception when others then
  raise notice 'pg_cron kurulamadı (%). Panel → Database → Extensions bölümünden pg_cron''u açıp bu bloğu yeniden çalıştırın.', sqlerrm;
end $$;

-- ───────────────────────── Yetkiler ─────────────────────────
revoke all on function public.yonetim_ustlen(text, uuid, boolean) from public, anon;
revoke all on function public.yonetim_sayilar() from public, anon;
revoke all on function public.yonetim_kuyruk(text, integer) from public, anon;
revoke all on function public.yonetim_detay(text, uuid) from public, anon;
revoke all on function public.yonetim_uyar(text, uuid, text) from public, anon;
revoke all on function public.yonetim_geri_al(text, uuid) from public, anon;
grant execute on function public.yonetim_ustlen(text, uuid, boolean) to authenticated;
grant execute on function public.yonetim_sayilar() to authenticated;
grant execute on function public.yonetim_kuyruk(text, integer) to authenticated;
grant execute on function public.yonetim_detay(text, uuid) to authenticated;
grant execute on function public.yonetim_uyar(text, uuid, text) to authenticated;
grant execute on function public.yonetim_geri_al(text, uuid) to authenticated;
revoke all on function public.sikayet_acil_mi(text) from public, anon, authenticated;
