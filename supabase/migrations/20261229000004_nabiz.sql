-- Yönetim paneli ana sayfası: şu an çevrim içi üye sayısı ve en yeni uygulama güncellemesini almış üye sayısı.
-- Uygulama açıkken 2 dakikada bir "nabız" yazar. Kişi başına tek satır tutulur, geçmiş birikmez; üyeler birbirinin
-- satırını göremez, panel yalnız toplam sayıları alır. Yeniden çalıştırılabilir; SQL Editor'da tek başına çalıştırılır.
begin;

create table if not exists public.uygulama_nabzi (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  son_gorulme timestamptz not null default now(),
  platform text not null check (platform in ('ios', 'android')),
  -- Mağaza sürümü ("1.0.5") ve çalışan güncellemenin (OTA) yayın zamanı; mağazadan geldiği gibi çalışıyorsa boş.
  surum text not null check (surum ~ '^\d{1,4}(\.\d{1,4}){1,3}$'),
  guncelleme timestamptz
);
alter table public.uygulama_nabzi enable row level security;
revoke all on public.uygulama_nabzi from public, anon, authenticated;

create or replace function public.nabiz(p_platform text, p_surum text, p_guncelleme timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or p_platform not in ('ios', 'android') or p_surum !~ '^\d{1,4}(\.\d{1,4}){1,3}$' then return; end if;
  -- Saati ileri uydurulmuş güncelleme "en yeni" sayılmasın.
  if p_guncelleme > now() + interval '5 minutes' then p_guncelleme := null; end if;
  insert into public.uygulama_nabzi as n (user_id, platform, surum, guncelleme)
  select p.id, p_platform, p_surum, p_guncelleme from public.profiles p where p.id = v_uid
  on conflict (user_id) do update
    set son_gorulme = now(), platform = excluded.platform, surum = excluded.surum, guncelleme = excluded.guncelleme
    where n.son_gorulme < now() - interval '30 seconds' or n.guncelleme is distinct from excluded.guncelleme or n.surum <> excluded.surum;
end $$;
revoke all on function public.nabiz(text, text, timestamptz) from public, anon;
grant execute on function public.nabiz(text, text, timestamptz) to authenticated;

-- "En yeni" elle yazılmaz: önce en yüksek mağaza sürümü, onun içinde en son yayınlanan güncelleme. iOS ve Android
-- paketleri aynı yayında birkaç saniye arayla üretildiği için 10 dakikalık pay bırakılır. Tek bir üyenin uydurduğu
-- değer sayılmasın diye en az iki üye ya da yönetimden biri aynı güncellemeyi bildirmiş olmalıdır.
create or replace function public.admin_uygulama_durumu() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_surum text;
  v_son timestamptz;
  v_aktif integer;
  v_guncel integer;
begin
  perform public._need('moderator');

  select n.surum into v_surum from public.uygulama_nabzi n
    group by n.surum
    having count(*) >= 2 or bool_or(exists (select 1 from public.staff s where s.user_id = n.user_id))
    order by string_to_array(n.surum, '.')::int[] desc limit 1;
  select max(n.guncelleme) into v_son from public.uygulama_nabzi n
    where n.surum = v_surum and (
      exists (select 1 from public.staff s where s.user_id = n.user_id)
      or exists (select 1 from public.uygulama_nabzi d where d.surum = n.surum and d.user_id <> n.user_id
                   and d.guncelleme between n.guncelleme - interval '10 minutes' and n.guncelleme + interval '10 minutes'));
  select count(*) into v_guncel from public.uygulama_nabzi n
    where n.surum = v_surum and (v_son is null or n.guncelleme between v_son - interval '10 minutes' and v_son);

  -- Son 7 günde uygulamayı açanlar: nabız göndermeyen eski sürümler oturum yenilemesinden bilinir.
  begin
    select count(*) into v_aktif from (
      select n.user_id from public.uygulama_nabzi n where n.son_gorulme > now() - interval '7 days'
      union
      select s.user_id from auth.sessions s join public.profiles p on p.id = s.user_id
        where greatest(s.refreshed_at, s.created_at at time zone 'utc') > (now() at time zone 'utc') - interval '7 days'
    ) x;
  exception when others then
    select count(*) into v_aktif from public.uygulama_nabzi n where n.son_gorulme > now() - interval '7 days';
  end;

  return jsonb_build_object(
    'online', (select count(*) from public.uygulama_nabzi n where n.son_gorulme > now() - interval '3 minutes'),
    'guncel', v_guncel, 'aktif_7g', v_aktif, 'surum', v_surum, 'guncelleme', v_son,
    'bildiren', (select count(*) from public.uygulama_nabzi));
end $$;
revoke all on function public.admin_uygulama_durumu() from public, anon;
grant execute on function public.admin_uygulama_durumu() to authenticated;

commit;
notify pgrst, 'reload schema';

select 'Nabız' as bolum,
  case when to_regclass('public.uygulama_nabzi') is not null and to_regprocedure('public.admin_uygulama_durumu()') is not null then 'tamam' else 'EKSİK' end as durum;
