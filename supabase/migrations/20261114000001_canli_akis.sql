-- Anlık akış: yeni gönderi, selam (beğeni), "geliyorum" ve yorumlar sayfa yenilemeden düşsün.
-- İstemci bu tablolardaki değişiklikleri Realtime ile dinler (RLS: yalnız görebildiği satırlar gelir).
do $$
declare
  t text;
begin
  foreach t in array array['posts', 'post_salutes', 'post_rsvps', 'post_comments'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
