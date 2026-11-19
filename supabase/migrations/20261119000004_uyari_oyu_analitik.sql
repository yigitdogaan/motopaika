-- 1) Yol uyarısı oyları ("Hâlâ orada" / "Geçti") ve 2) kişisiz günlük olay sayacı (hafif analitik).

-- ───────────────────────── Uyarı oyları ─────────────────────────
-- Doğrudan erişim yok: yalnız aşağıdaki fonksiyonlar yazar/okur. Uyarının sahibi kendi uyarısına oy veremez.
create table public.uyari_oylari (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  orada boolean not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.uyari_oylari enable row level security;

create function public.uyari_oyla(p_post uuid, p_orada boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ben uuid := (select auth.uid());
begin
  if v_ben is null or public.is_restricted() then return false; end if;
  if not exists (
    select 1 from public.posts p
    where p.id = p_post and p.category = 'uyari' and p.warning_type is not null and p.removed_at is null and p.author_id <> v_ben
  ) then
    return false;
  end if;
  insert into public.uyari_oylari (post_id, user_id, orada) values (p_post, v_ben, p_orada)
    on conflict (post_id, user_id) do update set orada = excluded.orada, created_at = now();
  return true;
end $$;
revoke all on function public.uyari_oyla(uuid, boolean) from public, anon;
grant execute on function public.uyari_oyla(uuid, boolean) to authenticated;

-- Verilen uyarılar için oy sayıları ve benim oyum (benim: oy vermediysem null).
create function public.uyari_oy_ozeti(p_posts uuid[]) returns table (post_id uuid, orada integer, gecti integer, benim boolean)
language sql stable security definer set search_path = '' as $$
  select o.post_id,
         (count(*) filter (where o.orada))::int,
         (count(*) filter (where not o.orada))::int,
         (select o2.orada from public.uyari_oylari o2 where o2.post_id = o.post_id and o2.user_id = (select auth.uid()))
  from public.uyari_oylari o
  where o.post_id = any (p_posts)
  group by o.post_id;
$$;
revoke all on function public.uyari_oy_ozeti(uuid[]) from public, anon;
grant execute on function public.uyari_oy_ozeti(uuid[]) to authenticated;

-- ───────────────────────── Kişisiz olay sayacı ─────────────────────────
-- Kimin ne yaptığı tutulmaz: yalnız gün + olay adı + adet. Okuma yalnız panelden (SQL Editor); API'den erişim yok.
-- İzinli olay adları dışındaki çağrılar yok sayılır.
create table public.olay_sayaci (
  gun date not null,
  ad text not null,
  adet bigint not null default 0,
  primary key (gun, ad)
);
alter table public.olay_sayaci enable row level security;

create function public.olay_say(p_ad text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ad is null or not (p_ad = any (array[
    'uygulama_acildi', 'ekran_akis', 'ekran_harita', 'ekran_mesajlar', 'ekran_profil',
    'gonderi_paylasildi', 'surus_paylasildi', 'uyari_paylasildi', 'surus_istegi', 'uyari_oyu',
    'karsilama_bitti', 'sehir_secildi'
  ])) then
    return;
  end if;
  insert into public.olay_sayaci (gun, ad, adet) values ((now() at time zone 'Europe/Istanbul')::date, p_ad, 1)
    on conflict (gun, ad) do update set adet = public.olay_sayaci.adet + 1;
end $$;
revoke all on function public.olay_say(text) from public, anon;
grant execute on function public.olay_say(text) to authenticated;
