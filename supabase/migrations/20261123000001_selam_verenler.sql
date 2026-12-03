-- Gönderiye selam verenlerin listesi (selam sayısına dokununca açılan sayfa).
-- post_salutes tablosunda herkes yalnızca kendi satırını okuyabildiği için liste güvenli bir fonksiyonla verilir:
-- engellediğin ya da seni engelleyen kişiler listede görünmez.
create or replace function public.gonderi_selam_verenler(p_post uuid)
returns table (user_id uuid, username text, display_name text, avatar_path text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.display_name, p.avatar_path, s.created_at
  from public.post_salutes s
  join public.profiles p on p.id = s.user_id
  where s.post_id = p_post
    and auth.uid() is not null
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = s.user_id)
         or (b.blocker_id = s.user_id and b.blocked_id = auth.uid())
    )
  order by s.created_at desc
  limit 200;
$$;
revoke all on function public.gonderi_selam_verenler(uuid) from public, anon;
grant execute on function public.gonderi_selam_verenler(uuid) to authenticated;
