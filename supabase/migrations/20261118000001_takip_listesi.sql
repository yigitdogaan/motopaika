-- Takipçi / takip edilen listeleri: yalnız kendi profilinde ya da karşılıklı takipleşilen kişilerin profilinde görünür.
-- Karşılıklı takip yoksa yalnız sayılar (takip_ozeti) açıktır.

-- takip_ozeti'ne "karşılıklı mı" bilgisi eklenir (dönüş tipi değiştiği için yeniden oluşturulur).
drop function if exists public.takip_ozeti(uuid);
create function public.takip_ozeti(p_user uuid)
returns table (takipci bigint, takip bigint, takip_ediyor boolean, karsilikli boolean)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.follows where followed_id = p_user),
    (select count(*) from public.follows where follower_id = p_user),
    exists (select 1 from public.follows where follower_id = (select auth.uid()) and followed_id = p_user),
    exists (select 1 from public.follows where follower_id = (select auth.uid()) and followed_id = p_user)
      and exists (select 1 from public.follows where follower_id = p_user and followed_id = (select auth.uid()));
$$;
revoke all on function public.takip_ozeti(uuid) from public, anon;
grant execute on function public.takip_ozeti(uuid) to authenticated;

-- Liste: p_tur = 'takipci' (p_user'ı takip edenler) ya da 'takip' (p_user'ın takip ettikleri).
-- İzin yoksa boş döner. Benimle iki yönlü engeli olan kişiler listelenmez.
create function public.takip_listesi(p_user uuid, p_tur text)
returns table (id uuid, display_name text, username text, avatar_path text)
language plpgsql stable security definer set search_path = '' as $$
declare
  ben uuid := (select auth.uid());
begin
  if ben is null then return; end if;
  if ben <> p_user and not (
    exists (select 1 from public.follows where follower_id = ben and followed_id = p_user)
    and exists (select 1 from public.follows where follower_id = p_user and followed_id = ben)
  ) then
    return;
  end if;

  return query
  select pr.id, pr.display_name, pr.username, pr.avatar_path
  from public.follows f
  join public.profiles pr on pr.id = case when p_tur = 'takipci' then f.follower_id else f.followed_id end
  where case when p_tur = 'takipci' then f.followed_id = p_user else f.follower_id = p_user end
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = ben and b.blocked_id = pr.id) or (b.blocker_id = pr.id and b.blocked_id = ben)
    )
  order by f.created_at desc
  limit 200;
end $$;
revoke all on function public.takip_listesi(uuid, text) from public, anon;
grant execute on function public.takip_listesi(uuid, text) to authenticated;
