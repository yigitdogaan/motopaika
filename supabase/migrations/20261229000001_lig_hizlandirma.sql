-- Roteri: lig hesabını hafifletme (29 Aralık 2026). Yeniden çalıştırılabilir. Tablo ve veri değişmez; sonuçlar eskisiyle aynıdır.
create or replace function public.lig_siralama(p_donem text) returns table (sira integer, user_id uuid, puan integer, son timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_ben uuid := (select auth.uid());
  v_bas timestamptz := public.lig_baslangic(p_donem);
begin
  return query
  with toplam as (
    select o.user_id, sum(o.puan)::int as puan, max(o.created_at) as son
    from public.puan_olaylari o
    where o.created_at >= v_bas
    group by o.user_id
  ), uygun as (
    select t.* from toplam t
    join public.profiles p on p.id = t.user_id and p.lig_gorunur
    where not exists (
        select 1 from public.user_sanctions s
        where s.user_id = t.user_id and s.kind in ('suspension', 'ban') and s.revoked_at is null
          and s.starts_at <= now() and (s.ends_at is null or s.ends_at > now())
      )
      and exists (select 1 from public.posts g where g.author_id = t.user_id and g.removed_at is null)
      and not exists (select 1 from public.user_blocks b where b.blocker_id = v_ben and b.blocked_id = t.user_id)
      and not exists (select 1 from public.user_blocks b where b.blocker_id = t.user_id and b.blocked_id = v_ben)
  )
  select (row_number() over (order by u.puan desc, u.son asc, u.user_id))::int, u.user_id, u.puan, u.son from uygun u;
end $$;
revoke all on function public.lig_siralama(text) from public, anon, authenticated;

-- Sıralama iki kez değil bir kez hesaplanır.
create or replace function public.lig_benim(p_donem text default 'hafta')
returns table (puan integer, sira integer, gorunur boolean, kalan integer, paylasti boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_ben uuid := (select auth.uid());
  v_bas timestamptz := public.lig_baslangic(p_donem);
  v_puan integer;
begin
  select coalesce(sum(o.puan)::int, 0) into v_puan
  from public.puan_olaylari o where o.user_id = v_ben and o.created_at >= v_bas;
  return query
  with s as materialized (select * from public.lig_siralama(p_donem))
  select
    v_puan,
    (select s.sira from s where s.user_id = v_ben),
    coalesce((select p.lig_gorunur from public.profiles p where p.id = v_ben), true),
    coalesce((select greatest(0, s.puan - v_puan + 1) from s where s.sira = 10), 0),
    public.lig_paylasti(v_ben);
end $$;
revoke all on function public.lig_benim(text) from public, anon;
grant execute on function public.lig_benim(text) to authenticated;
select 'tamam' as sonuc;
