# Kararlar

tarih | kim | karar | gerekçe
--- | --- | --- | ---
2026-11-04 | kurucu | Ürün planı onaylandı; yedi alanın hepsi TEK sürümde birlikte geliştirilecek | Kurucu talimatı
2026-11-04 | kurucu | Minimum bütçe ile başlanır, ileride artırılır | Kurucu talimatı
2026-11-04 | kurucu | Ekip kararları kendi verir ve raporlar; sadece yeni işe alım kurucu onayı ister | Kurucu talimatı
2026-11-04 | kurulum | Yığın: Expo + TypeScript + Expo Router, Supabase (geliştirmede yerel), MapLibre | Ücretsiz katmanlar, tek kod tabanı
2026-11-04 | kurulum | Raporlama GitHub Issues üzerinden; Slack yok | Ek servis ve maliyet yok, kurucuya e-posta bildirimi
2026-11-04 | kurulum | İlk kullanıcı hedefi: yayından sonraki 3 ayda 1.000 kayıtlı, 200 haftalık aktif kullanıcı | Kurucu adına başlangıç hedefi; kurucu değiştirebilir
2026-11-04 | kurucu | Depo herkese açık yapıldı; günde 10 tur, 10:00–19:00 arası her saat başı | Kurucu talimatı
2026-11-04 | kurulum | Tur süresi en fazla ~55 dk (planlama 6, rol başına 9, rapor 5 dk) | Bir sonraki saat başı turuyla çakışmasın
2026-11-04 | urun-tasarim | Gezinme: 5 sekme (Topluluk[Konular/Sorunlar/Not duvarı], İkinci el, Rotalar, Etkinlik, Sohbet); bildirim+profil üst çubukta | Mobilde en fazla 5 sekme; yedi alan sığar
2026-11-04 | urun-tasarim | Oturumsuz gezme serbest, yazma eyleminde giriş; sosyal giriş ilk sürümde yok; birincil düğmede koyu yazı (kontrast) | En basit makul seçenek
2026-11-04 | moderasyon-hukuk | Not duvarında ilk sürümde fotoğraf yok; yaş sınırı 18+ varsayımı; moderasyon ilk 2 hafta İNCELEME modunda ölçülür | Hedefleme riskini ve yanlış pozitifi azaltmak; avukat/kurucu onayına açık
2026-11-04 | ceo | Tur 1 raporu yazıldı; kurucuya 3 soru (veri sorumlusu, hukuki e-posta + sunucu bölgesi, 18+) varsayılanlarla iletildi | Kurucuyu beklemeden devam; varsayılan: şahıs, yer tutucu e-posta, AB, 18+
2026-11-04 | ceo | Sonraki turda CTO önceliği: 3 tsc + 1 lint hatası, sonra supabase/ ilk şema | Kalite kapısı yeşil olmadan yeni özellik yok
2026-11-04 | ceo | Tur 2: CTO + urun-tasarim + test; moderasyon-hukuk dinlenir; öncelik kalite kapısı, vercel.json, demo modu | CLAUDE.md önceliği: önce çalışan uygulama
2026-11-04 | ceo | Tasarım tokenları/ui işi CTO'dan urun-tasarim'e alındı | Dosya sahipliği (theme, components/ui)
2026-11-04 | ceo | Tur 2 raporu yazıldı; kurucuya 2 istek iletildi: Vercel Root Directory = app, Playwright tarayıcı indirme izni (varsayılan: ikisi de verilir) | Önizleme açılması ve ekran kanıtı bunlara bağlı
2026-11-04 | cto | vercel.json app/ içinde; Vercel Root Directory app olmalı; app.json web.output = single | Expo web çıktısı tek sayfa, kök klasör app/
2026-11-04 | ceo | Kanıtsız işler [~] bırakıldı (Playwright ekran görüntüleri, Supabase şema doğrulaması) | Kanıtla bitir ilkesi
2026-11-04 | ceo | Tur 3 önceliği: CTO auth demo + profil/garaj, MapLibre + .web.tsx, şablon artıklarını silme, şema doğrulama + RLS testi | Çalışan uygulama; ortak temel ekranları test edilebilsin
2026-11-04 | kurucu | Yeni öncelik (CLAUDE.md): Expo Go'da telefonda çalışan uygulama; web önizlemesi/Vercel yok; EAS Update onizleme dalı; hukuk sona | Kurucu kararı 04.11.2026
2026-11-04 | ceo | Harita MapLibre yerine react-native-maps; kapı npx expo export -p android; Vercel/web işleri düşürüldü (Tur 3 önceliği buna göre güncellendi) | CLAUDE.md ile uyum, Expo Go'da hazır
2026-11-04 | ceo | Tur 3: cto + urun-tasarim + test; moderasyon-hukuk dinlenir; kurucudan yeni yorum yok | Çalışan uygulama önceliği
2026-11-04 | cto | Profil 6. sekme olarak eklendi; demo oturum AsyncStorage'da saklanır; profil formu Input bileşenine geçecek | gezinme.md 5 sekme der, Nehir üst çubuğa taşımak isterse değişir
2026-11-04 | ceo | Tur 3 kapısı yeşil (tsc, lint, jest 34, export android); web artıklarını silme (rm izni yok) ve RLS doğrulama (CLI/Docker yok) [~] kaldı | Kanıtla bitir ilkesi
2026-11-04 | ceo | Tur 4 önceliği: artık silme, Input/Skeleton/ErrorState ekranlarda, Bildir/Engelle + moderasyon modülü, akış testleri | Çalışan uygulama + kritik moderasyon
2026-11-04 | ceo | Tur 4: cto + urun-tasarim + test; moderasyon-hukuk dinlenir; kurucudan yeni yorum yok. oturum.test.tsx düzeltmesi dosya sahipliği gereği test rolüne verildi | Çakışmayı önlemek
2026-11-04 | ceo | Tur 5: cto + urun-tasarim + test; Tur 4 teslim notu gelmediği için görevler tekrarlandı; moderasyon-hukuk dinlenir; kurucudan yeni yorum yok | Çalışan uygulama önceliği
2026-11-04 | ceo | Tur 5 kapısı yeşil (tsc, lint, jest 46, export android); artık silme [~] (rm izni yok), iş akışı adımında silinmesi istendi | Kanıtla bitir; üç turdır aynı engel
2026-11-04 | ceo | Tur 6 önceliği: Engelle arayüzü, denetle()'yi yazma ekranına bağlama, Segment ekranlarda, küfür listesi (Tolga) | Kritik moderasyon + çalışan uygulama
2026-11-04 | cto | Küfür listesini CTO yazmaz; moderasyon-hukuk verir, KURALLARA eklenir | Belgede rol ayrımı böyle
2026-12-16 | kurucu | Yorum ve mesajlarda düzenleme ilk 15 dk ("düzenlendi" etiketi); silinen mesajın yerinde iz kalır ("Bu mesaj silindi" / "yönetici tarafından silindi"), yorumlar kalıcı silinir; gönderi sahibi kendi gönderisindeki yorumları silebilir; grup sohbetinde kurucu herkesin, yönetici sıradan üyelerin mesajını siler | Kurucu kararı
2026-12-22 | kurucu | 1.0.5: @etiketleme (gönderi, yorum, sohbet), tıklanabilir linkler, mesaja ve yoruma yanıt, tepki, @herkes ve sabitleme (grupta kurucu/yönetici, sürüşte sürüşü açan), sesli mesaj, tek seferlik fotoğraf (tüm sohbetlerde), mesaj şikâyeti, eski mesajları yükleme, gönderi bağlantısı; hepsi tek sürümde | Kurucu kararı
2026-12-22 | geliştirme | Anonim gönderide etiketleme kapalı; @herkes sohbet başına günde 3; sesli mesaj en çok 2 dk; tek seferlik fotoğraf açılmazsa 14 günde silinir; etiketlenen kişiye sessizdeki grupta da bildirim gider ("Etiketlenme" ayarı kapatır); gönderi bağlantısı sayfası yazanı, fotoğrafı ve konumu göstermez | Gizlilik ve bildirim yükü
2026-12-22 | kurucu | Gönderi düzenleme: yazı ilk 24 saat; planlı sürüş ve artçı ilanında başlangıca kadar yazı, saat ve yer; "Düzenlendi" etiketi. 18 yaş onayı herkese bir kez sorulur, doğum tarihi istenmez | Kurucu kararı
2026-12-22 | geliştirme | Saat/yer en çok 5 kez değişir, istek gönderenlere bildirim ve sohbete bilgi düşer; açık şikâyeti olan gönderi düzenlenemez. Silinen içeriğin dosyası kuyrukla silinir (silinecek_dosyalar); yönetimin kaldırdığı gönderinin fotoğrafı geri alınabilsin diye durur. Yeni gönderi ve uyarı Realtime yayınıyla (yalnız kimlik) canlı düşer; yorumlar yalnız açık gönderide dinlenir | Gizlilik, kanıt ve sunucu yükü
2026-12-22 | kurucu | Arkadaş daveti: kişiye özel kod ve bağlantı (roteri.app/d/KOD), davet edene sayaç ve bildirim; puan ya da ödül yok. Sürüş görseli ve mağaza puanı isteme ile birlikte 1.0.5'e eklendi | Kurucu kararı
2026-12-22 | geliştirme | Davet yalnız yeni kişi ekranda onaylayınca, hesap açıldıktan sonra 7 gün içinde kaydedilir. Sürüş görselinde kişi adı yazılmaz, yer ilçe düzeyinde ve kapatılabilir; biten sürüşte QR kişinin davet bağlantısıdır. Mağaza puanı düğmeye bağlanmaz: 3 gün kullanım ve 1 sürüş ya da 10 gün kullanım, en çok 120 günde bir, "sorun oldu" diyenden 14 gün istenmez | Gizlilik ve mağaza kuralları
2026-12-22 | kurucu | Yorumlara fotoğraf; Sohbet ve Teknik gönderilerine ve mesajlara en çok 15 saniyelik video. Mesaj videosu 30, gönderi videosu 90 gün sonra silinir (gönderi, kapak ve yorumlar kalır). 1.0.5'e eklendi | Kurucu kararı
2026-12-22 | geliştirme | Video telefonda kırpılıp 540p / 1,3 Mbps'e küçültülür (15 sn yaklaşık 2,5 MB), içindeki GPS bilgisi silinir, akışta kendiliğinden oynamaz. Kişi başına günde 20 video; depo 800 MB'ı geçince yeni video alınmaz (`video_ayari` tablosu). Denetim videodan alınan üç kareyle yapılır. Yorum şikâyeti yazarın profil şikâyetlerine düşer | Supabase ücretsiz plan sınırları ve gizlilik
