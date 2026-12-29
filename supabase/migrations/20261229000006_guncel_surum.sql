-- Panel "Güncel sürümü kullanan" kartı: yalnız mağaza sürümüne bakar (ör. 1.0.5), aradaki uygulama güncellemeleri ayrılmaz.
-- Sayaç kodu olmadan da 1.0.5 kullananlar bilinir: 18 yaş onayı yalnız 1.0.5'te sorulduğu için onay veren herkes 1.0.5'tedir.
-- 0004 ve 0005'ten sonra çalıştırılır; onları yeniden çalıştırmak gerekmez. Panelin yayınlanması gerekmez.
create or replace function public.admin_uygulama_durumu() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_surum text;
  v_aktifler uuid[];
begin
  perform public._need('moderator');

  -- En yeni sürüm: en az iki üyenin ya da yönetimden birinin bildirdiği en yüksek sürüm (tek kişinin uydurduğu sayılmaz).
  select n.surum into v_surum from public.uygulama_nabzi n
    group by n.surum
    having count(*) >= 2 or bool_or(exists (select 1 from public.staff s where s.user_id = n.user_id))
    order by string_to_array(n.surum, '.')::int[] desc limit 1;
  if v_surum is null or string_to_array(v_surum, '.')::int[] < array[1, 0, 5] then v_surum := '1.0.5'; end if;

  -- Son 7 günde uygulamayı açanlar: nabız göndermeyen eski sürümler oturum yenilemesinden bilinir.
  begin
    select array_agg(x.user_id) into v_aktifler from (
      select n.user_id from public.uygulama_nabzi n where n.son_gorulme > now() - interval '7 days'
      union
      select s.user_id from auth.sessions s join public.profiles p on p.id = s.user_id
        where greatest(s.refreshed_at, s.created_at at time zone 'utc') > (now() at time zone 'utc') - interval '7 days'
    ) x;
  exception when others then
    select array_agg(n.user_id) into v_aktifler from public.uygulama_nabzi n where n.son_gorulme > now() - interval '7 days';
  end;

  return jsonb_build_object(
    'online', (select count(*) from public.uygulama_nabzi n where n.son_gorulme > now() - interval '3 minutes'),
    'guncel', (select count(*) from unnest(v_aktifler) a(id)
      where exists (select 1 from public.uygulama_nabzi n where n.user_id = a.id and n.surum = v_surum)
         or (v_surum = '1.0.5' and exists (select 1 from public.yas_onaylari y where y.user_id = a.id))),
    'aktif_7g', coalesce(cardinality(v_aktifler), 0), 'surum', v_surum, 'guncelleme', null,
    'bildiren', (select count(*) from public.uygulama_nabzi));
end $$;
revoke all on function public.admin_uygulama_durumu() from public, anon;
grant execute on function public.admin_uygulama_durumu() to authenticated;

select 'Güncel sürüm' as bolum, 'tamam' as durum;
