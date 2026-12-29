import { useRouter, type Href } from 'expo-router';
import { memo, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { AvatarRozetli } from '@/components/avatar-rozetli';
import { EylemMenusu } from '@/components/ekran';
import { FotoGalerisi } from '@/components/foto-galerisi';
import { Sayac, Yaylan } from '@/components/hareket';
import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { LinkDugmesi } from '@/components/gonderi-linki';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SelamVerenler } from '@/components/selam-verenler';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { Avatar } from '@/components/ui/avatar';
import { GonderiVideosu } from '@/components/video';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { ZenginMetin } from '@/components/zengin-metin';
import { gonderiKategorileri } from '@/demo/akis';
import { bulusmaMi, pasifMi, useAkisEylemleri, type AkisGonderisi } from '@/lib/akis';
import { gonderiDuzenlenebilir } from '@/lib/duzenleme';
import { gonderiPaylasimMetni } from '@/lib/gonderi-baglanti';
import { GONDERI_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { useOturum } from '@/lib/oturum';
import { engelle } from '@/lib/profil';
import type { IstekDurumu } from '@/lib/sohbet';
import { supabase } from '@/lib/supabase';
import { basariTitresimi, hafifTitresim } from '@/lib/titresim';
import { uyariBilgisi, uyariPasifMi } from '@/lib/uyari';
import { planliZamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

/** "12 dk önce" → "12 dk", "3 gün önce" → "3 g" (kartın üst satırı için kısa zaman). */
export function kisaZaman(z: string): string {
  return z.replace(' önce', '').replace(/(\d+) gün$/, '$1 g');
}

/** Gönderinin kategori etiketi: yazı ve simge. */
export function etiketBilgisi(g: AkisGonderisi): { yazi: string; renk: string; ikon?: IkonAdi; yolcu?: 'al' | 'ol' } {
  const k = gonderiKategorileri.find((x) => x.id === g.kategori);
  const renk = k?.renk ?? '#9A9A9A';
  if (g.kategori === 'uyari') {
    const u = uyariBilgisi(g.uyariTuru);
    return { yazi: u?.ad ?? 'Uyarı', renk, ikon: u?.ikon ?? 'uyari' };
  }
  if (g.kategori === 'yolcu') return { yazi: g.yolcuTuru === 'ol' ? 'Yolculuk arıyor' : 'Yolcu arıyor', renk, yolcu: g.yolcuTuru === 'ol' ? 'ol' : 'al' };
  if (g.kategori === 'surus') return { yazi: 'Sürüş', renk, ikon: 'motor' };
  if (g.kategori === 'teknik') return { yazi: 'Teknik', renk, ikon: 'garaj' };
  return { yazi: k?.kisa ?? 'Sohbet', renk, ikon: 'sohbet' };
}

/** Sağ üstteki yumuşak kategori etiketi. */
export function KategoriEtiketi({ g, pasif }: { g: AkisGonderisi; pasif?: boolean }) {
  const c = useTheme();
  const e = etiketBilgisi(g);
  const renk = pasif ? c.textMuted : e.renk;
  return (
    <View style={[styles.etiket, { backgroundColor: `${renk}1F` }]}>
      {pasif ? (
        <Ikon ad="saat" boyut={13} renk={renk} />
      ) : e.yolcu ? (
        <YolcuIsareti tur={e.yolcu} boyut={13} renk={renk} />
      ) : e.ikon ? (
        <Ikon ad={e.ikon} boyut={13} renk={renk} />
      ) : null}
      <Text style={[styles.etiketYazi, { color: renk }]} numberOfLines={1}>
        {pasif ? 'Sona erdi' : e.yazi}
      </Text>
    </View>
  );
}

/** Ad yanındaki küçük lig sırası: sarı kupa ve sayı. */
export function LigSirasi({ sira, boyut = 11 }: { sira: number; boyut?: number }) {
  const c = useTheme();
  return (
    <View style={styles.sira} accessibilityLabel={`Ligde ${sira}. sırada`}>
      <Ikon ad="kupa" dolu boyut={boyut} renk={c.primary} />
      <Text style={[styles.siraYazi, { color: c.primary, fontSize: boyut + 0.5 }]}>{sira}</Text>
    </View>
  );
}

/**
 * Gönderinin ⋯ menüsü ve açtığı pencereler: paylaş, profili gör, şikâyet et (engelle ile), kendi gönderinde düzenle ve sil.
 * Kartta ve gönderi sayfasının başlığında aynı menü kullanılır.
 */
export function GonderiMenusu({ g, detay, istek, gorunur, onKapat }: { g: AkisGonderisi; detay?: boolean; /** Sürüşe katılma isteğim; kabul edildiyse sürüş görseli hazırlanabilir. */ istek?: IstekDurumu; gorunur: boolean; onKapat: () => void }) {
  const router = useRouter();
  const { gonderiSil, gonderiSikayet } = useAkisEylemleri();
  const { kullanici } = useOturum();
  const [sikayetAcik, setSikayetAcik] = useState(false);
  const [silAcik, setSilAcik] = useState(false);
  const silOnay = async () => {
    setSilAcik(false);
    if (await gonderiSil(g.id)) {
      if (detay) router.back();
    } else Alert.alert('Silinemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
  };
  const engelleYazar = async () => {
    const hedef = g.yazarId;
    return !!(kullanici && hedef && (await engelle(kullanici.id, hedef, true)));
  };
  const duzenle = () => router.push(`/yeni-gonderi?duzenle=${g.id}` as Href);
  const paylas = () => Share.share({ message: gonderiPaylasimMetni(g) }).catch(() => {});
  const profileGit = () => {
    if (g.yazarId) router.push({ pathname: '/profil/[id]', params: { id: g.yazarId } } as unknown as Href);
  };
  const hikaye =
    g.kategori === 'surus' && (g.benim || istek === 'accepted') ? [{ ikon: 'kamera' as IkonAdi, ad: 'Hikâyende paylaş', onPress: () => router.push(`/surus-gorsel?id=${g.id}` as Href) }] : [];
  const satirlar: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] = g.benim
    ? [
        { ikon: 'paylas', ad: 'Paylaş', onPress: paylas },
        ...hikaye,
        ...(gonderiDuzenlenebilir(g) ? [{ ikon: 'kalem' as IkonAdi, ad: 'Düzenle', onPress: duzenle }] : []),
        { ikon: 'sil', ad: 'Gönderiyi sil', tehlikeli: true, onPress: () => setSilAcik(true) },
      ]
    : [
        ...(g.yazarId && !g.anonim && !detay ? [{ ikon: 'kisi' as IkonAdi, ad: 'Profili gör', onPress: profileGit }] : []),
        { ikon: 'paylas', ad: 'Paylaş', onPress: paylas },
        ...hikaye,
        { ikon: 'bayrak', ad: 'Şikâyet et', tehlikeli: true, onPress: () => setSikayetAcik(true) },
      ];
  return (
    <>
      <EylemMenusu gorunur={gorunur} onKapat={onKapat} baslik={g.benim ? 'Gönderin' : g.anonim ? 'Gönderi' : g.yazar} satirlar={satirlar} />
      <SikayetSayfasi
        gorunur={sikayetAcik}
        baslik="Gönderiyi şikâyet et"
        nedenler={GONDERI_NEDENLERI}
        onGonder={(neden, not) => gonderiSikayet(g.id, neden, not)}
        engelle={g.yazarId && !g.anonim ? { ad: g.yazar, uygula: engelleYazar } : undefined}
        onKapat={(gonderildi) => {
          setSikayetAcik(false);
          if (gonderildi && detay) router.back();
        }}
      />
      <OnayKutusu
        gorunur={silAcik}
        ikon="sil"
        tehlikeli
        baslik="Gönderiyi sil"
        mesaj="Bu gönderi, yorumları ve varsa sürüş grubu kalıcı olarak silinecek. Bu işlem geri alınamaz."
        onayEtiketi="Sil"
        onOnay={silOnay}
        onKapat={() => setSilAcik(false)}
      />
    </>
  );
}

/** Selam işareti: selam verilince kısa bir "yaylanma" animasyonu oynar. */
function SelamIsareti({ verdi, renk, fon }: { verdi: boolean; renk: string; fon: string }) {
  const [olcek] = useState(() => new Animated.Value(1));
  const ilk = useRef(true);
  useEffect(() => {
    if (ilk.current) {
      ilk.current = false;
      return;
    }
    if (!verdi) return;
    olcek.setValue(0.65);
    Animated.spring(olcek, { toValue: 1, friction: 3, tension: 170, useNativeDriver: true }).start();
  }, [verdi, olcek]);
  return (
    <Animated.View style={{ transform: [{ scale: olcek }] }}>
      <ZaferIsareti boyut={19} renk={renk} fon={fon} dolu />
    </Animated.View>
  );
}

function GonderiKartiIc({ g, detay = false, istek }: { g: AkisGonderisi; detay?: boolean; istek?: IstekDurumu }) {
  const c = useTheme();
  const router = useRouter();
  const { selamDegistir, geliyorumDegistir, istekGeriAl } = useAkisEylemleri();
  const [menuAcik, setMenuAcik] = useState(false);
  const [selamListesiAcik, setSelamListesiAcik] = useState(false);
  const [geriCekAcik, setGeriCekAcik] = useState(false);

  const detayaGit = (yorum?: boolean) => {
    if (!detay) router.push({ pathname: '/gonderi/[id]', params: yorum ? { id: g.id, yorum: '1' } : { id: g.id } } as unknown as Href);
  };
  const profileGit = () => {
    if (g.yazarId && !g.anonim) router.push({ pathname: '/profil/[id]', params: { id: g.yazarId } } as unknown as Href);
  };

  const yolcuIlani = g.kategori === 'yolcu';
  const bulusma = bulusmaMi(g.kategori);
  const e = etiketBilgisi(g);
  const vurgu = e.renk;
  const pasif = pasifMi(g);
  const eslesmis = yolcuIlani && !!g.yolcuEslesti && istek !== 'accepted';
  const haritadaGoster =
    (g.kategori === 'uyari' || g.kategori === 'surus' || (yolcuIlani && !g.yolcuEslesti)) && g.enlem != null && g.boylam != null && !pasif && !uyariPasifMi(g);
  const haritayaGit = () => {
    hafifTitresim();
    router.navigate({ pathname: '/harita', params: { pin: g.id, lat: String(g.enlem), lng: String(g.boylam), t: String(Date.now()) } } as unknown as Href);
  };

  // Süresi dolan buluşma akışta tek satıra iner; dokununca ayrıntı sayfasında tam kart görünür.
  if (pasif && !detay) {
    return (
      <Pressable
        onPress={() => detayaGit()}
        accessibilityRole="button"
        accessibilityLabel={`Sona eren ${yolcuIlani ? 'ilan' : 'sürüş'}, ${g.yazar}: ${g.metin}. Aç`}
        style={({ pressed }) => [styles.biten, { backgroundColor: c.kart }, pressed && { opacity: 0.7 }]}>
        <Ikon ad="saat" boyut={16} renk={c.textMuted} />
        <Text style={[styles.bitenYazi, { color: c.textMuted }]} numberOfLines={1}>
          <Text style={[styles.bitenBaslik, { color: c.text }]}>{yolcuIlani ? 'İlan sona erdi' : 'Sürüş sona erdi'}</Text>
          {`  ·  ${g.yazar}  ·  ${g.metin}`}
        </Text>
        <Ikon ad="ileri" boyut={16} renk={c.textMuted} />
      </Pressable>
    );
  }

  const saatVar = bulusma && !!g.surusTuru;
  const planli = g.surusTuru === 'planli' && !!g.baslangic;
  const yerYazi = g.konum && g.konum !== 'Konum belirtilmedi' ? g.konum : '';
  const yerSatiri = (g.kategori === 'uyari' || bulusma) && !!yerYazi;
  const fotolar = g.fotoUrlleri?.length ? g.fotoUrlleri : g.fotoUrl ? [g.fotoUrl] : [];
  const meta = [g.resmi ? 'Resmî gönderi' : g.motor, kisaZaman(g.zaman)].filter(Boolean).join(' · ');

  // Tek vurgulu düğme: Ben de geliyorum / Artçı ol / Artçı al; durumuna göre yumuşar.
  const kapali = pasif || eslesmis || istek === 'declined';
  const bekliyor = !kapali && istek === 'pending';
  const katildi = !kapali && !bekliyor && (istek === 'accepted' || g.geliyorumDedi);
  const ctaYazi = pasif
    ? 'Sona erdi'
    : eslesmis
      ? 'Eşleşildi'
      : istek === 'declined'
        ? 'Reddedildi'
        : bekliyor
          ? 'İstek gönderildi'
          : katildi
            ? yolcuIlani ? 'Anlaştınız' : 'Geliyorsun'
            : yolcuIlani
              ? g.yolcuTuru === 'ol' ? 'Artçı al' : 'Artçı ol'
              : 'Ben de geliyorum';
  const ctaDokun = () => {
    if (bekliyor) {
      hafifTitresim();
      setGeriCekAcik(true);
      return;
    }
    hafifTitresim();
    geliyorumDegistir(g.id);
  };
  const ctaFon = kapali || bekliyor ? c.surfaceAlt : katildi ? `${vurgu}24` : vurgu;
  const ctaRenk = kapali || bekliyor ? c.textMuted : katildi ? vurgu : '#121212';

  return (
    <Pressable
      onPress={() => detayaGit()}
      disabled={detay}
      accessible={!detay}
      accessibilityRole={detay ? undefined : 'button'}
      accessibilityLabel={detay ? undefined : `${g.yazar}, ${e.yazi}: ${g.metin}. Gönderiyi aç`}
      style={({ pressed }) => [styles.kart, { backgroundColor: c.kart }, g.resmi && styles.resmi, pressed && !detay && { opacity: 0.92 }]}>
      <View style={styles.ust}>
        <Pressable onPress={profileGit} disabled={!g.yazarId || g.anonim} accessibilityRole="button" accessibilityLabel={`${g.yazar} profili`}>
          <AvatarRozetli name={g.yazar} uri={g.avatarUrl} size={40} anonim={g.anonim} resmi={g.resmi} kullaniciId={g.yazarId} />
        </Pressable>
        <Pressable onPress={profileGit} disabled={!g.yazarId || g.anonim} style={styles.kimlik}>
          <View style={styles.adSatir}>
            <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
              {g.yazar}
            </Text>
            {/* Anonim gönderide etiket hiç çizilmez: küçük bir grubun üyesi tanınabilir. */}
            {g.resmi ? <Ikon ad="resmi" boyut={16} renk={c.primary} /> : null}
            {!g.anonim ? <KisiGrupEtiketi kullaniciId={g.yazarId} /> : null}
          </View>
          {meta ? (
            <Text style={[styles.meta, { color: '#8C8C8C' }]} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </Pressable>
        <KategoriEtiketi g={g} pasif={pasif} />
      </View>

      <ZenginMetin metin={g.metin} style={[styles.metin, { color: c.text }]} etiketsiz={g.anonim || g.resmi} />
      {g.link ? <LinkDugmesi link={g.link} /> : null}
      {g.duzenlendi ? <Text style={styles.duzenlendi}>Düzenlendi</Text> : null}

      {g.videoSureMs ? (
        <View style={{ marginTop: 11 }}>
          <GonderiVideosu g={g} yukseklik={detay ? 320 : 220} />
        </View>
      ) : fotolar.length ? (
        <View style={{ marginTop: 11 }}>
          <FotoGalerisi adresler={fotolar} yukseklik={190} sahip={g.anonim ? undefined : { ad: g.yazar, avatarUrl: g.avatarUrl, resmi: g.resmi, alt: meta }} />
        </View>
      ) : null}

      {saatVar || yerSatiri ? (
        <View style={[styles.bilgi, { backgroundColor: c.kartIc }]}>
          {saatVar ? (
            <View style={styles.bilgiSatir}>
              <Ikon ad="saat" boyut={17} renk={pasif ? c.textMuted : vurgu} />
              <Text style={[styles.bilgiYazi, { color: pasif ? c.textMuted : vurgu }]}>{planli ? planliZamanYazi(g.baslangic!) : yolcuIlani ? 'Şimdi' : 'Şimdi · anlık sürüş'}</Text>
            </View>
          ) : null}
          {yerSatiri ? (
            <Pressable
              onPress={haritayaGit}
              disabled={!haritadaGoster}
              accessibilityRole={haritadaGoster ? 'button' : undefined}
              accessibilityLabel={haritadaGoster ? `Konum: ${yerYazi}. Haritada göster` : `Konum: ${yerYazi}`}
              style={({ pressed }) => [styles.bilgiSatir, saatVar && { borderTopWidth: 1, borderTopColor: '#303030' }, pressed && { opacity: 0.6 }]}>
              <Ikon ad="konum" boyut={17} renk={pasif ? c.textMuted : vurgu} />
              <Text style={[styles.bilgiYazi, { color: c.text }]} numberOfLines={1}>
                {yerYazi}
              </Text>
              {haritadaGoster ? (
                <View style={styles.haritada}>
                  <Text style={styles.haritadaYazi}>Haritada</Text>
                  <Ikon ad="ileri" boyut={16} renk="#8A8A8A" />
                </View>
              ) : null}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.eylemler}>
        <View style={styles.sayac}>
          <Yaylan olcek={0.88}>
            <Pressable
              onPress={() => {
                if (g.selamVerdi) hafifTitresim();
                else basariTitresimi();
                selamDegistir(g.id);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={g.selamVerdi ? 'Selamı geri al' : 'Selam ver'}
              accessibilityState={{ selected: g.selamVerdi }}>
              <SelamIsareti verdi={g.selamVerdi} renk={g.selamVerdi ? c.primary : '#9A9A9A'} fon={c.kart} />
            </Pressable>
          </Yaylan>
          <Pressable
            onPress={() => {
              hafifTitresim();
              setSelamListesiAcik(true);
            }}
            disabled={!supabase || g.selam === 0}
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={`${g.selam} selam. Selam verenleri gör`}>
            <Sayac metin={String(g.selam)} boyut={14} style={[styles.sayi, { color: g.selamVerdi ? c.primary : '#9A9A9A' }]} />
          </Pressable>
        </View>
        <Pressable
          onPress={() => {
            hafifTitresim();
            detayaGit(true);
          }}
          disabled={detay}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={g.yorumSayisi ? `${g.yorumSayisi} yorum` : 'Yorum yaz'}
          style={styles.sayac}>
          <Ikon ad="yorum" boyut={19} renk="#9A9A9A" />
          {g.yorumSayisi > 0 ? <Sayac metin={String(g.yorumSayisi)} boyut={14} style={[styles.sayi, { color: '#9A9A9A' }]} /> : null}
        </Pressable>
        <View style={{ flex: 1 }} />
        {bulusma && !g.benim ? (
          <Yaylan olcek={0.95}>
            <Pressable
              onPress={ctaDokun}
              disabled={kapali}
              accessibilityRole="button"
              accessibilityLabel={bekliyor ? 'İstek gönderildi. Geri çekmek için dokun' : ctaYazi}
              accessibilityState={{ selected: katildi, disabled: kapali }}
              style={[styles.cta, { backgroundColor: ctaFon }]}>
              {katildi ? <Ikon ad="tik" boyut={15} renk={ctaRenk} /> : bekliyor ? <Ikon ad="kumSaati" boyut={14} renk={ctaRenk} /> : null}
              <Text style={[styles.ctaYazi, { color: ctaRenk }]}>{ctaYazi}</Text>
            </Pressable>
          </Yaylan>
        ) : null}
        <Pressable onPress={() => setMenuAcik(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Diğer seçenekler" style={styles.daha}>
          <Ikon ad="ucNokta" boyut={20} renk="#7A7A7A" />
        </Pressable>
      </View>

      <GonderiMenusu g={g} detay={detay} istek={istek} gorunur={menuAcik} onKapat={() => setMenuAcik(false)} />
      <SelamVerenler gorunur={selamListesiAcik} gonderiId={g.id} sayi={g.selam} onKapat={() => setSelamListesiAcik(false)} />
      <OnayKutusu
        gorunur={geriCekAcik}
        ikon="kumSaati"
        baslik="İsteği geri çek"
        mesaj={yolcuIlani ? 'Artçı isteğin iptal edilecek. İstersen sonra yeniden gönderebilirsin.' : 'Katılım isteğin iptal edilecek. İstersen sonra yeniden gönderebilirsin.'}
        onayEtiketi="Geri çek"
        tehlikeli
        onOnay={() => {
          setGeriCekAcik(false);
          istekGeriAl(g.id);
        }}
        onKapat={() => setGeriCekAcik(false)}
      />
    </Pressable>
  );
}

/** Gönderi değişmedikçe yeniden çizilmez (akışta sık yenileme olsa bile). */
export const GonderiKarti = memo(GonderiKartiIc);

const styles = StyleSheet.create({
  kart: { borderRadius: 22, paddingTop: 15, paddingHorizontal: 16, paddingBottom: 9 },
  resmi: { borderWidth: 1, borderColor: 'rgba(255,184,0,0.55)' },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  kimlik: { flex: 1, minWidth: 0 },
  adSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ad: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  sira: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  siraYazi: { fontWeight: '800' },
  meta: { fontSize: 13, marginTop: 2 },
  etiket: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99, maxWidth: 150 },
  etiketYazi: { fontSize: 12, fontWeight: '700' },
  metin: { fontSize: 16, lineHeight: 22.5, marginTop: 11 },
  duzenlendi: { color: '#7A7A7A', fontSize: 12, marginTop: 4 },
  bilgi: { borderRadius: 14, marginTop: 11, paddingVertical: 2, paddingHorizontal: 12 },
  bilgiSatir: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 38 },
  bilgiYazi: { flex: 1, fontSize: 14, fontWeight: '600' },
  haritada: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  haritadaYazi: { color: '#8A8A8A', fontSize: 12.5, fontWeight: '500' },
  eylemler: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 8, height: 36 },
  sayac: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sayi: { fontSize: 14, fontWeight: '600' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 15, height: 34, borderRadius: 17, marginRight: -6 },
  ctaYazi: { fontSize: 13.5, fontWeight: '800' },
  daha: { padding: 4, marginRight: -4 },
  biten: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 16, minHeight: 48, borderRadius: 18 },
  bitenYazi: { flex: 1, fontSize: 13.5 },
  bitenBaslik: { fontWeight: '700' },
});
