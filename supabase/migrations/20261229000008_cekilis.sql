-- Çekiliş: üyeler uygulamadan katılır, gönderi paylaşınca ikinci hak alır; yönetim panelden yayına alır ve kaldırır.
-- Kazananlar burada çekilmez; yönetici listeyi indirip kendisi belirler.
-- Bütün kurallar burada denetlenir; tablolar doğrudan okunamaz ve yazılamaz. Beğeni, kaydetme ve yorum sunucudan doğrulanamaz:
-- üye beyan eder, yönetici yorumu Instagram'da kontrol edip işaretler.
-- 20261229000007_gonderi_linki.sql'den sonra çalıştırılır. Yeniden çalıştırılabilir; SQL Editor'da tek başına çalıştırılır.
begin;

create table if not exists public.cekilisler (
  id uuid primary key default gen_random_uuid(),
  baslik text not null check (char_length(btrim(baslik)) between 3 and 60),
  vurgu text check (char_length(vurgu) <= 60),
  kurallar text not null check (char_length(btrim(kurallar)) between 20 and 5000),
  reels_url text check (reels_url ~ '^https://(www\.)?instagram\.com/[^[:space:]]{3,200}$'),
  gorsel_yolu text check (gorsel_yolu ~ '^[A-Za-z0-9_-]{5,80}\.(jpg|png|webp)$'),
  kazanan_sayisi smallint not null check (kazanan_sayisi between 1 and 50),
  son_katilim timestamptz not null,
  sonuc_gunu date not null,
  yayinda boolean not null default false,
  -- İlk yayına alındığı an. Yayından kaldırılan çekiliş yöneticinin telefonunda da görünmez.
  yayinlandi_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.cekilisler add column if not exists yayinlandi_at timestamptz;
create unique index if not exists cekilisler_tek_yayin on public.cekilisler (yayinda) where yayinda;

create table if not exists public.cekilis_katilimlari (
  cekilis_id uuid not null references public.cekilisler (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  instagram text,
  katildi_at timestamptz not null default now(),
  -- Gönderi silinirse boşalır ve ikinci hak düşer; hak sayısı saklanmaz, her seferinde hesaplanır.
  ikinci_post uuid references public.posts (id) on delete set null,
  yorum text check (yorum in ('var', 'yok')),
  primary key (cekilis_id, user_id)
);
create index if not exists cekilis_katilim_user_idx on public.cekilis_katilimlari (user_id);
create index if not exists cekilis_katilim_post_idx on public.cekilis_katilimlari (ikinci_post) where ikinci_post is not null;
-- Bir Instagram hesabı bir katılım. Yorumu "yok" işaretlenen katılım adı serbest bırakır (başkasının adını yazanlara karşı).
create unique index if not exists cekilis_katilim_ig on public.cekilis_katilimlari (cekilis_id, instagram) where yorum is distinct from 'yok';

alter table public.cekilisler enable row level security;
alter table public.cekilis_katilimlari enable row level security;
revoke all on public.cekilisler, public.cekilis_katilimlari from anon, authenticated;

-- ───────────────────────── 1) Üye tarafı ─────────────────────────

-- Üyenin göreceği çekiliş: yayındaki. Yayında yoksa yönetici hiç yayınlanmamış son taslağı görür (telefonda ön izleme ve deneme için).
create or replace function public._cekilis_gorunen() returns public.cekilisler
language sql stable security definer set search_path = '' as $$
  select c.* from public.cekilisler c
  where c.yayinda or (public.is_staff('admin') and c.yayinlandi_at is null)
  order by c.yayinda desc, c.created_at desc limit 1;
$$;

-- Kaldırılan gönderi de ikinci hakkı düşürür.
create or replace function public._cekilis_hak(p_post uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when p_post is not null and exists (select 1 from public.posts p where p.id = p_post and p.removed_at is null) then 2 else 1 end;
$$;

-- Katıldıktan sonra paylaşılmış, boşluklar hariç en az 20 karakterli gönderi. "Roteri olarak paylaş" sayılmaz.
create or replace function public._cekilis_gonderisi(p_user uuid, p_sonra timestamptz) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.posts p
  where p.author_id = p_user and p.created_at > p_sonra and p.removed_at is null and not p.is_official
    and char_length(regexp_replace(p.body, '\s', '', 'g')) >= 20
  order by p.created_at limit 1;
$$;

create or replace function public.cekilis_durum() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  c public.cekilisler;
  k public.cekilis_katilimlari;
begin
  if v_uid is null then return null; end if;
  c := public._cekilis_gorunen();
  if c.id is null then return null; end if;
  select * into k from public.cekilis_katilimlari x where x.cekilis_id = c.id and x.user_id = v_uid;
  return jsonb_build_object(
    'id', c.id, 'baslik', c.baslik, 'vurgu', c.vurgu, 'kurallar', c.kurallar, 'reels_url', c.reels_url, 'gorsel_yolu', c.gorsel_yolu,
    'son_katilim', c.son_katilim, 'sonuc_gunu', c.sonuc_gunu, 'taslak', not c.yayinda,
    'acik', now() <= c.son_katilim,
    'instagram', k.instagram, 'katildi', k.user_id is not null,
    'hak', case when k.user_id is null then 0 else public._cekilis_hak(k.ikinci_post) end,
    'gonderi_var', k.user_id is not null and public._cekilis_gonderisi(v_uid, k.katildi_at) is not null);
end $$;

-- Katılır; zaten katıldıysa yalnız Instagram adını düzeltir.
create or replace function public.cekilise_katil(p_cekilis uuid, p_instagram text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  c public.cekilisler;
  v_ig text := lower(regexp_replace(btrim(coalesce(p_instagram, '')), '^@', ''));
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  c := public._cekilis_gorunen();
  if c.id is null or c.id <> p_cekilis then raise exception 'CEKILIS_YOK' using errcode = 'P0001'; end if;
  if now() > c.son_katilim then raise exception 'CEKILIS_BITTI' using errcode = 'P0001'; end if;
  if v_ig !~ '^[a-z0-9_]([a-z0-9_.]{0,28}[a-z0-9_])?$' or v_ig like '%..%' then raise exception 'CEKILIS_INSTAGRAM' using errcode = '22023'; end if;
  begin
    -- Ad değişince yönetimin yorum işareti geçersizleşir.
    insert into public.cekilis_katilimlari as k (cekilis_id, user_id, instagram) values (c.id, v_uid, v_ig)
    on conflict (cekilis_id, user_id) do update set instagram = excluded.instagram,
      yorum = case when k.instagram is distinct from excluded.instagram then null else k.yorum end;
  exception when unique_violation then
    raise exception 'CEKILIS_INSTAGRAM_ALINMIS' using errcode = 'P0001';
  end;
  return public.cekilis_durum();
end $$;

create or replace function public.cekilis_ikinci_hak(p_cekilis uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  c public.cekilisler;
  k public.cekilis_katilimlari;
  v_post uuid;
begin
  if v_uid is null then raise exception 'giris gerekli' using errcode = '42501'; end if;
  c := public._cekilis_gorunen();
  if c.id is null or c.id <> p_cekilis then raise exception 'CEKILIS_YOK' using errcode = 'P0001'; end if;
  if now() > c.son_katilim then raise exception 'CEKILIS_BITTI' using errcode = 'P0001'; end if;
  select * into k from public.cekilis_katilimlari x where x.cekilis_id = c.id and x.user_id = v_uid;
  if k.user_id is null then raise exception 'CEKILIS_KATILMADI' using errcode = 'P0001'; end if;
  if public._cekilis_hak(k.ikinci_post) < 2 then
    v_post := public._cekilis_gonderisi(v_uid, k.katildi_at);
    if v_post is null then raise exception 'CEKILIS_GONDERI_YOK' using errcode = 'P0001'; end if;
    update public.cekilis_katilimlari x set ikinci_post = v_post where x.cekilis_id = c.id and x.user_id = v_uid;
  end if;
  return public.cekilis_durum();
end $$;

-- ───────────────────────── 2) Yönetim ─────────────────────────

-- Kazanamayacak kişi (listede işaretlenir): yönetim ekibi ya da askıda/yasaklı hesap.
create or replace function public._cekilis_disi(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.staff s where s.user_id = p_user) then 'ekip'
    when exists (select 1 from public.user_sanctions y where y.user_id = p_user and y.kind in ('suspension', 'ban')
      and y.revoked_at is null and (y.ends_at is null or y.ends_at > now())) then 'yaptirim' end;
$$;

-- Son çekiliş ve bütün katılanlar.
create or replace function public.admin_cekilis() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.cekilisler;
begin
  perform public._need('admin');
  select * into c from public.cekilisler x order by x.yayinda desc, x.created_at desc limit 1;
  if c.id is null then return null; end if;
  return (to_jsonb(c) - 'created_by') || jsonb_build_object('bitti', now() > c.son_katilim, 'katilanlar', coalesce((
    select jsonb_agg(jsonb_build_object('user_id', k.user_id, 'ad', p.display_name, 'kullanici', p.username, 'avatar', p.avatar_path,
      'instagram', k.instagram, 'hak', public._cekilis_hak(k.ikinci_post), 'katildi_at', k.katildi_at, 'yorum', k.yorum,
      'disi', public._cekilis_disi(k.user_id)) order by k.katildi_at desc)
    from public.cekilis_katilimlari k join public.profiles p on p.id = k.user_id where k.cekilis_id = c.id), '[]'::jsonb));
end $$;

-- p_id boşsa yeni taslak. Yayındayken kazanan sayısı azaltılamaz, son katılım öne alınamaz.
create or replace function public.admin_cekilis_kaydet(p_id uuid, p_veri jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.cekilisler;
  v_id uuid;
  v_son timestamptz := (p_veri ->> 'son_katilim')::timestamptz;
  v_gun date := (p_veri ->> 'sonuc_gunu')::date;
  v_kazanan smallint := (p_veri ->> 'kazanan_sayisi')::smallint;
begin
  perform public._need('admin');
  if v_gun < (v_son at time zone 'Europe/Istanbul')::date then raise exception 'cekilis sonuc gunu once' using errcode = '22023'; end if;
  if p_id is null then
    if exists (select 1 from public.cekilisler x where x.yayinda or x.yayinlandi_at is null) then raise exception 'cekilis suruyor' using errcode = 'P0001'; end if;
    insert into public.cekilisler (baslik, vurgu, kurallar, reels_url, gorsel_yolu, kazanan_sayisi, son_katilim, sonuc_gunu, created_by)
    values (btrim(p_veri ->> 'baslik'), nullif(btrim(p_veri ->> 'vurgu'), ''), btrim(p_veri ->> 'kurallar'), nullif(btrim(p_veri ->> 'reels_url'), ''),
      nullif(p_veri ->> 'gorsel_yolu', ''), v_kazanan, v_son, v_gun, (select auth.uid())) returning id into v_id;
  else
    select * into c from public.cekilisler x where x.id = p_id for update;
    if c.id is null then raise exception 'cekilis bulunamadi' using errcode = 'P0001'; end if;
    if c.yayinda and (v_son < c.son_katilim or v_kazanan < c.kazanan_sayisi or nullif(btrim(p_veri ->> 'reels_url'), '') is null) then
      raise exception 'cekilis yayinda daraltilamaz' using errcode = 'P0001';
    end if;
    update public.cekilisler x set baslik = btrim(p_veri ->> 'baslik'), vurgu = nullif(btrim(p_veri ->> 'vurgu'), ''), kurallar = btrim(p_veri ->> 'kurallar'),
      reels_url = nullif(btrim(p_veri ->> 'reels_url'), ''), gorsel_yolu = nullif(p_veri ->> 'gorsel_yolu', ''),
      kazanan_sayisi = v_kazanan, son_katilim = v_son, sonuc_gunu = v_gun where x.id = p_id;
    v_id := p_id;
  end if;
  perform public._audit('giveaway.save', 'giveaway', v_id::text, jsonb_build_object('baslik', p_veri ->> 'baslik'));
  return v_id;
end $$;

create or replace function public.admin_cekilis_yayin(p_id uuid, p_yayinda boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cekilisler;
begin
  perform public._need('admin');
  select * into c from public.cekilisler x where x.id = p_id for update;
  if c.id is null then raise exception 'cekilis bulunamadi' using errcode = 'P0001'; end if;
  if p_yayinda and c.reels_url is null then raise exception 'cekilis reels linki yok' using errcode = 'P0001'; end if;
  if p_yayinda and now() > c.son_katilim then raise exception 'cekilis suresi gecmis' using errcode = 'P0001'; end if;
  update public.cekilisler x set yayinda = p_yayinda, yayinlandi_at = case when p_yayinda then coalesce(x.yayinlandi_at, now()) else x.yayinlandi_at end where x.id = p_id;
  perform public._audit(case when p_yayinda then 'giveaway.publish' else 'giveaway.unpublish' end, 'giveaway', p_id::text, '{}'::jsonb);
end $$;

create or replace function public.admin_cekilis_yorum(p_id uuid, p_user uuid, p_yorum text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._need('admin');
  update public.cekilis_katilimlari k set yorum = p_yorum where k.cekilis_id = p_id and k.user_id = p_user;
  if not found then raise exception 'cekilis katilim yok' using errcode = 'P0001'; end if;
exception when unique_violation then raise exception 'cekilis instagram baskasinda' using errcode = 'P0001';
end $$;

-- ───────────────────────── 3) Saklama: Instagram adları sonuçtan 30 gün sonra silinir ─────────────────────────

create or replace function public.cekilis_temizlik() returns void
language sql security definer set search_path = '' as $$
  update public.cekilis_katilimlari k set instagram = null from public.cekilisler c
  where c.id = k.cekilis_id and k.instagram is not null and c.sonuc_gunu < current_date - 30;
$$;
do $$ begin
  perform cron.schedule('cekilis-temizlik', '41 3 * * *', 'select public.cekilis_temizlik()');
exception when others then raise notice 'pg_cron yok, temizlik elle çalıştırılır'; end $$;

-- ───────────────────────── 4) Görsel kovası ─────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cekilis', 'cekilis', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists cekilis_yonetici_yukler on storage.objects;
create policy cekilis_yonetici_yukler on storage.objects for insert to authenticated
  with check (bucket_id = 'cekilis' and public.is_staff('admin'));

-- ───────────────────────── 5) Yetkiler ─────────────────────────

do $$ declare f text; begin
  foreach f in array array['_cekilis_gorunen()', '_cekilis_hak(uuid)', '_cekilis_gonderisi(uuid, timestamptz)', '_cekilis_disi(uuid)', 'cekilis_temizlik()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['cekilis_durum()', 'cekilise_katil(uuid, text)', 'cekilis_ikinci_hak(uuid)', 'admin_cekilis()', 'admin_cekilis_kaydet(uuid, jsonb)',
    'admin_cekilis_yayin(uuid, boolean)', 'admin_cekilis_yorum(uuid, uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ───────────────────────── 6) İlk çekiliş: TASLAK (panelden yayına alınana kadar üyeler görmez) ─────────────────────────

insert into public.cekilisler (baslik, vurgu, kazanan_sayisi, son_katilim, sonuc_gunu, kurallar)
select '3 kişiye SMK Stellar kask hediye', '1.000 kişi olduk, birlikte kutluyoruz!', 3, '2027-01-09 23:59:59+03', '2027-01-10',
$k$1. Ödül
3 kişiye birer adet SMK Stellar kask. Ödül paraya çevrilemez ve başkasına devredilemez. İlk çekilen kazanan modeli önce seçer, sonra ikinci, sonra üçüncü. Beden kazanana sorulur; model ve beden stok durumuna göre değişebilir.

2. Kimler katılabilir
Türkiye'de yaşayan, 18 yaşını doldurmuş Roteri üyeleri. Roteri ekibi ödül kazanamaz. Katılım ücretsizdir.

3. Nasıl katılırsın
Çekiliş reels'ini beğen, kaydet ve "Katıldım" yazarak yorum yap. Sonra uygulamada Instagram adını yazıp "Çekilişe katıl" düğmesine bas. Bir kişi ve bir Instagram hesabı bir kez katılabilir. Yorumunu sonuçlar açıklanana kadar silme, hesabını herkese açık tut.

4. İkinci hak
Katıldıktan sonra Roteri'de en az 20 karakterlik bir gönderi paylaşırsan ikinci hakkını alabilirsin. Gönderi kazananlar belirlenmeden önce silinir ya da kurallara aykırı olduğu için kaldırılırsa ikinci hak düşer.

5. Tarihler
Son katılım 9 Ocak 2027 saat 23.59. Kazananlar 10 Ocak 2027'de uygulamada açıklanır.

6. Kazananlar nasıl belirlenir
Kazananlar bütün geçerli haklar arasından rastgele belirlenir. Şartları yerine getirmediği anlaşılan katılım geçersiz sayılır ve yerine yeni kazanan belirlenir. Kazanana uygulama ve Instagram üzerinden ulaşırız; 3 gün içinde yanıt gelmezse yerine yeni kazanan belirlenir.

7. Kişisel veriler
Instagram adın yalnız bu çekiliş için kullanılır ve sonuçlardan 30 gün sonra silinir. Kazananların Roteri'deki adı ve kullanıcı adı uygulamada ve Instagram hesabımızda açıklanır.

8. Sorumluluk
Çekilişi Roteri düzenler. Apple, Google ve Instagram bu çekilişin sponsoru ya da düzenleyicisi değildir, çekilişle bir ilgileri yoktur. Soruların için: destek@roteri.app$k$
where not exists (select 1 from public.cekilisler);

commit;
notify pgrst, 'reload schema';

select 'Çekiliş' as bolum,
  case when to_regprocedure('public.cekilis_durum()') is not null and to_regprocedure('public.admin_cekilis_yorum(uuid, uuid, text)') is not null
        and exists (select 1 from public.cekilisler) and exists (select 1 from storage.buckets where id = 'cekilis') then 'tamam' else 'EKSİK' end as durum;
