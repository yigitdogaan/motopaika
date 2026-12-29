-- Akışın üstündeki yaklaşan sürüş şeridine dokunma sayacı (kişisiz). Yeniden çalıştırılabilir.
create or replace function public.olay_say(p_ad text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ad is null or not (p_ad = any (array[
    'uygulama_acildi', 'ekran_akis', 'ekran_harita', 'ekran_mesajlar', 'ekran_profil',
    'gonderi_paylasildi', 'surus_paylasildi', 'uyari_paylasildi', 'surus_istegi', 'uyari_oyu',
    'karsilama_bitti', 'sehir_secildi',
    'davet_paylasildi', 'davet_kabul', 'surus_gorseli_paylasildi', 'puan_istendi',
    'serit_dokunus'
  ])) then
    return;
  end if;
  insert into public.olay_sayaci (gun, ad, adet) values ((now() at time zone 'Europe/Istanbul')::date, p_ad, 1)
    on conflict (gun, ad) do update set adet = public.olay_sayaci.adet + 1;
end $$;

select 'tamam' as sonuc;
