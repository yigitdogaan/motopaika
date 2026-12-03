-- Hız sınırı tetikleyicileri (enforce_rate_limit) her eklemede "bu kullanıcının son X dakikadaki kayıt sayısı"nı sayar.
-- Aşağıdaki tablolarda bu sorguyu karşılayan indeks yoktu; kayıt sayısı büyüdükçe her mesaj/yorum/şikâyet eklemesi
-- tüm tabloyu tarıyordu. Mesaj atarken yavaşlığın başlıca sunucu nedeni budur.
create index if not exists chat_messages_sender_idx on public.chat_messages (sender_id, created_at desc);
create index if not exists post_comments_author_idx on public.post_comments (author_id, created_at desc);
create index if not exists ride_requests_user_idx on public.ride_requests (user_id, created_at desc);
create index if not exists post_reports_reporter_idx on public.post_reports (reporter_id, created_at desc);
