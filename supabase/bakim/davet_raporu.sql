-- En çok arkadaş getirenler ve gelenlerin kaçının paylaşım yaptığı. Yalnız okur.
select coalesce(nullif(e.display_name, ''), e.username) as davet_eden, e.username as kullanici_adi,
  count(*) as gelen,
  count(*) filter (where exists (select 1 from public.posts p where p.author_id = d.davetli_id)) as paylasim_yapan,
  max(d.created_at) at time zone 'Europe/Istanbul' as son_gelen
from public.davetler d join public.profiles e on e.id = d.davet_eden_id
group by 1, 2 order by gelen desc, son_gelen desc limit 50;
