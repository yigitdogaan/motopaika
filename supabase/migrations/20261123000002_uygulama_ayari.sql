-- Zorunlu güncelleme ayarı: uygulama açılışta kendi sürümünü buradaki en düşük sürümle karşılaştırır.
-- min_surum: bunun altındaki sürümler uygulamayı kullanamaz (güncelle ekranı çıkar).
-- son_surum: bunun altındaki sürümlere kapatılabilir bir "yeni sürüm var" uyarısı çıkar.
create table if not exists public.uygulama_ayari (
  platform text primary key check (platform in ('ios', 'android')),
  min_surum text not null default '1.0.0',
  son_surum text not null default '1.0.0',
  magaza_url text
);
alter table public.uygulama_ayari enable row level security;
-- Giriş yapmamış kullanıcı da okuyabilmeli (kontrol açılışta, girişten önce yapılır); yazma yalnızca panelden/service role ile.
create policy "uygulama_ayari_herkes_okur" on public.uygulama_ayari for select to anon, authenticated using (true);

insert into public.uygulama_ayari (platform, min_surum, son_surum, magaza_url) values
  ('ios', '1.0.0', '1.0.0', 'https://apps.apple.com/app/id6834788440'),
  ('android', '1.0.0', '1.0.0', 'https://play.google.com/store/apps/details?id=app.roteri.mobil')
on conflict (platform) do nothing;
