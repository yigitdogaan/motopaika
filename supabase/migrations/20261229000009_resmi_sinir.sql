-- "Roteri olarak paylaş" günlük sınırı 2'den 5'e çıktı (ekibin tamamı, İstanbul günü). Kalanı 0003 ile aynı.
create or replace function public.resmi_gonderi_denetle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff('moderator') then raise exception 'RESMI_YETKI' using errcode = '42501'; end if;
  if new.category in ('surus', 'yolcu') then raise exception 'RESMI_TUR' using errcode = '22023'; end if;
  -- Aynı anda iki paylaşım sınırı aşmasın.
  perform pg_advisory_xact_lock(hashtext('resmi_gonderi'));
  -- Günlükten sayılır: silinen gönderi hakkı geri vermez, bildirimi gitmiştir.
  if (select count(*) from public.admin_audit a where a.action = 'post.official'
        and a.created_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')) >= 5 then
    raise exception 'RESMI_SINIR' using errcode = 'P0001';
  end if;
  new.is_anonymous := false;
  new.motorcycle_id := null;
  return new;
end $$;
revoke all on function public.resmi_gonderi_denetle() from public, anon, authenticated;

select 'Resmî gönderi sınırı 5' as bolum, case when pg_get_functiondef('public.resmi_gonderi_denetle()'::regprocedure) like '%>= 5 then%' then 'tamam' else 'EKSİK' end as durum;
