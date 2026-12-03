-- Lig'e girmek için en az bir (kaldırılmamış) gönderi paylaşmış olmak gerekir.
-- Paylaşım yapmamış hesaplar sıralamada yer almaz; lig_benim, uygulamanın davet ekranını göstermesi için `paylasti` döndürür.

create function public.lig_paylasti(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.author_id = p_user and p.removed_at is null);
$$;
revoke all on function public.lig_paylasti(uuid) from public, anon, authenticated;

create or replace function public.lig_siralama(p_donem text) returns table (sira integer, user_id uuid, puan integer, son timestamptz)
language sql stable security definer set search_path = '' as $$
  with toplam as (
    select o.user_id, sum(o.puan)::int as puan, max(o.created_at) as son
    from public.puan_olaylari o
    join public.profiles p on p.id = o.user_id and p.lig_gorunur
    where o.created_at >= public.lig_baslangic(p_donem)
    group by o.user_id
  ), uygun as (
    select t.* from toplam t
    where not public.is_restricted(t.user_id)
      and public.lig_paylasti(t.user_id)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = (select auth.uid()) and b.blocked_id = t.user_id)
           or (b.blocker_id = t.user_id and b.blocked_id = (select auth.uid()))
      )
  )
  select (row_number() over (order by u.puan desc, u.son asc, u.user_id))::int, u.user_id, u.puan, u.son from uygun u;
$$;

drop function if exists public.lig_benim(text);
create function public.lig_benim(p_donem text default 'hafta')
returns table (puan integer, sira integer, gorunur boolean, kalan integer, paylasti boolean)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select sum(o.puan)::int from public.puan_olaylari o where o.user_id = (select auth.uid()) and o.created_at >= public.lig_baslangic(p_donem)), 0),
    (select s.sira from public.lig_siralama(p_donem) s where s.user_id = (select auth.uid())),
    coalesce((select p.lig_gorunur from public.profiles p where p.id = (select auth.uid())), true),
    coalesce((
      select greatest(0, s10.puan - coalesce((select sum(o.puan)::int from public.puan_olaylari o where o.user_id = (select auth.uid()) and o.created_at >= public.lig_baslangic(p_donem)), 0) + 1)
      from public.lig_siralama(p_donem) s10 where s10.sira = 10
    ), 0),
    public.lig_paylasti((select auth.uid()))
$$;
revoke all on function public.lig_benim(text) from public, anon;
grant execute on function public.lig_benim(text) to authenticated;
