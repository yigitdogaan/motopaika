-- Uyarı ve sürüş paylaşımlarında konum (lat/lng) zorunlu.
-- NOT VALID: mevcut konumsuz kayıtları kontrol etmez, yalnız yeni ekleme/güncellemelere uygulanır.
alter table public.posts
  add constraint posts_konum_zorunlu
  check (category not in ('uyari', 'surus') or (lat is not null and lng is not null))
  not valid;
