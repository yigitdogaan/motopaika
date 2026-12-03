-- Yolcu ilanı 1/2: yeni kategori değeri. Bu dosyayı TEK BAŞINA çalıştırın (Run), bitince 20261125000002'yi çalıştırın:
-- Postgres, yeni enum değerini eklendiği işlemde kullanmaya izin vermez.
alter type public.post_category add value if not exists 'yolcu';
