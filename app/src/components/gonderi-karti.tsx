import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { memo, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { suz } from '@/lib/moderasyon/uygula';
import { GONDERI_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { useOturum } from '@/lib/oturum';
import { uyariBilgisi, uyariPasifMi } from '@/lib/uyari';
import { useLigSirasi } from '@/lib/lig';
import { SiraRozeti } from '@/components/sira-rozeti';
import { engelle } from '@/lib/profil';
import { Ikon } from '@/components/ikon';
import { Sayac, TikCizimi, Yaylan } from '@/components/hareket';
import { FotoGalerisi } from '@/components/foto-galerisi';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SelamVerenler } from '@/components/selam-verenler';
import { supabase } from '@/lib/supabase';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { gonderiKategorileri } from '@/demo/akis';
import { bulusmaMi, pasifMi, useAkisEylemleri, type AkisGonderisi } from '@/lib/akis';
import type { IstekDurumu } from '@/lib/sohbet';
import { basariTitresimi, hafifTitresim } from '@/lib/titresim';
import { planliZamanYazi } from '@/lib/zaman';
import { radius, spacing, useTheme } from '@/theme';

/** Selam işareti: selam verilince kısa bir "yaylanma" animasyonu oynar. */
function SelamIsareti({ verdi, renk, fon }: { verdi: boolean; renk: string; fon: string }) {
  const olcek = useRef(new Animated.Value(1)).current;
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
      <ZaferIsareti boyut={18} renk={renk} fon={fon} dolu />
    </Animated.View>
  );
}

/** Gönderide görsel alanı: gerçek fotoğraf bağlanana kadar asfalt ve orta şerit çizimi. */
function GorselAlani({ url }: { url?: string }) {
  const c = useTheme();
  if (url) return <Image source={{ uri: url }} style={[styles.gorsel, { borderColor: c.border }]} contentFit="cover" accessibilityLabel="Gönderi fotoğrafı" />;
  return (
    <View style={[styles.gorsel, { backgroundColor: c.surfaceAlt, borderColor: c.border }]} accessibilityLabel="Gönderi fotoğrafı">
      <View style={styles.serit}>
        {Array.from({ length: 9 }, (_, i) => (
          <View key={i} style={[styles.cizgi, { backgroundColor: c.primary }]} />
        ))}
      </View>
      <View style={styles.gorselEtiket}>
        <Ikon ad="foto" boyut={14} renk={c.textMuted} />
        <Text style={[styles.gorselYazi, { color: c.textMuted }]}>Fotoğraf</Text>
      </View>
    </View>
  );
}

function GonderiKartiIc({ g, detay = false, istek }: { g: AkisGonderisi; detay?: boolean; istek?: IstekDurumu }) {
  const c = useTheme();
  const { selamDegistir, geliyorumDegistir, yorumlariYukle, yorumEkle, istekGeriAl, gonderiSil, gonderiSikayet } = useAkisEylemleri();
  const { kullanici } = useOturum();
  const ligSirasi = useLigSirasi(g.anonim ? null : g.yazarId);
  const [sikayetAcik, setSikayetAcik] = useState(false);
  const [selamListesiAcik, setSelamListesiAcik] = useState(false);
  const [yorumAcik, setYorumAcik] = useState(detay);
  const [yorum, setYorum] = useState('');
  const router = useRouter();
  useEffect(() => {
    if (detay) yorumlariYukle(g.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detay, g.id]);
  const [silAcik, setSilAcik] = useState(false);
  const silOnay = async () => {
    setSilAcik(false);
    if (await gonderiSil(g.id)) {
      if (detay) router.back();
    } else Alert.alert('Silinemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
  };

  const sikayetEt = (neden: string, not: string) => gonderiSikayet(g.id, neden, not);
  const engelleYazar = async () => {
    const hedef = g.yazarId;
    return !!(kullanici && hedef && (await engelle(kullanici.id, hedef, true)));
  };

  const detayaGit = () => {
    if (!detay) router.push({ pathname: '/gonderi/[id]', params: { id: g.id } } as unknown as Href);
  };
  const profileGit = () => {
    if (g.yazarId) router.push({ pathname: '/profil/[id]', params: { id: g.yazarId } } as unknown as Href);
  };
  const kategori = gonderiKategorileri.find((k) => k.id === g.kategori);
  const bulusma = bulusmaMi(g.kategori);
  const yolcuIlani = g.kategori === 'yolcu';
  const vurgu = yolcuIlani ? (kategori?.renk ?? c.primary) : c.primary;
  const pasif = pasifMi(g);
  const eslesmis = yolcuIlani && !!g.yolcuEslesti && istek !== 'accepted';
  const renk = pasif ? c.textMuted : (kategori?.renk ?? c.border);
  // Uyarı ve sürüş gönderilerinde konum şeridi: dokununca harita sekmesi açılır, pin seçilir.
  const haritadaGoster = (g.kategori === 'uyari' || g.kategori === 'surus' || (g.kategori === 'yolcu' && !g.yolcuEslesti)) && g.enlem != null && g.boylam != null && !pasif && !uyariPasifMi(g);
  const haritayaGit = () => {
    hafifTitresim();
    router.navigate({
      pathname: '/harita',
      params: { pin: g.id, lat: String(g.enlem), lng: String(g.boylam), t: String(Date.now()) },
    } as unknown as Href);
  };

  // Süresi dolan sürüş akışta tek satıra iner; dokununca ayrıntı sayfasında tam kart görünür.
  if (pasif && !detay) {
    return (
      <Pressable
        onPress={detayaGit}
        accessibilityRole="button"
        accessibilityLabel={`Sona eren sürüş, ${g.yazar}: ${g.metin}. Aç`}
        style={({ pressed }) => [styles.biten, { backgroundColor: c.surface, borderColor: c.border }, pressed && { opacity: 0.7 }]}>
        <Ikon ad="saat" boyut={15} renk={c.textMuted} />
        <Text style={[styles.bitenYazi, { color: c.textMuted }]} numberOfLines={1}>
          <Text style={styles.bitenBaslik}>{g.kategori === 'yolcu' ? 'İlan sona erdi' : 'Sürüş sona erdi'}</Text>
          {`  ·  ${g.yazar}  ·  ${g.metin}`}
        </Text>
        <Ikon ad="ileri" boyut={12} renk={c.textMuted} />
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={detayaGit}
      disabled={detay}
      accessibilityRole={detay ? undefined : 'button'}
      accessibilityLabel={detay ? undefined : 'Gönderiyi aç'}
      style={[styles.kart, { backgroundColor: c.surface, borderLeftColor: renk, borderLeftWidth: 4 }]}>
      <View style={styles.ust}>
        <View style={styles.avatarKap}>
        <Pressable onPress={profileGit} disabled={!g.yazarId} accessibilityRole="button" accessibilityLabel={`${g.yazar} profili`} style={[styles.avatar, { backgroundColor: c.surfaceAlt, overflow: 'hidden' }]}>
          {g.anonim ? (
            <Ikon ad="motor" boyut={22} renk={c.primary} />
          ) : g.avatarUrl ? (
            <Image source={{ uri: g.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <Text style={[styles.avatarYazi, { color: c.text }]}>{g.yazar.charAt(0)}</Text>
          )}
        </Pressable>
        {ligSirasi ? (
          <View style={styles.siraRozeti} pointerEvents="none">
            <SiraRozeti sira={ligSirasi} boyut={20} />
          </View>
        ) : null}
        </View>
        <Pressable onPress={profileGit} disabled={!g.yazarId} style={styles.kimlik}>
          <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
            {g.yazar}
          </Text>
          <Text style={[styles.konum, { color: c.textMuted }]} numberOfLines={1}>
            {[g.motor, g.konum].filter(Boolean).join(' • ')}
          </Text>
        </Pressable>
        <View style={styles.sagUst}>
          {kategori ? (
            <View style={[styles.etiket, { borderColor: renk, backgroundColor: `${renk}1F` }]}>
              <Text style={[styles.etiketYazi, { color: renk }]}>{pasif ? 'SONA ERDİ' : (yolcuIlani ? (g.yolcuTuru === 'ol' ? 'Yolculuk arıyor' : 'Yolcu arıyor') : (uyariBilgisi(g.uyariTuru)?.ad ?? kategori.kisa)).toLocaleUpperCase('tr')}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <Text style={[styles.metin, { color: c.text }]}>{g.metin}</Text>
      {bulusma && g.surusTuru ? (
        <View style={styles.konumSatiri}>
          <Ikon ad="saat" boyut={13} renk={c.primary} />
          <Text style={[styles.konum, { color: c.primary, fontWeight: '700' }]}>
            {g.surusTuru === 'planli' && g.baslangic ? planliZamanYazi(g.baslangic) : yolcuIlani ? 'Şimdi' : 'Anlık sürüş'}
          </Text>
        </View>
      ) : null}
      {haritadaGoster ? (
        <Pressable
          onPress={haritayaGit}
          accessibilityRole="button"
          accessibilityLabel={`Konum: ${g.konum}. Haritada göster`}
          style={({ pressed }) => [styles.haritaSeridi, { borderColor: c.border }, pressed && { opacity: 0.6 }]}>
          <Ikon ad="konum" boyut={14} renk={renk} />
          <Text style={[styles.haritaYer, { color: c.text }]} numberOfLines={1}>
            {g.konum}
          </Text>
          <Text style={[styles.haritaAlt, { color: c.textMuted }]}>Haritada</Text>
          <Ikon ad="ileri" boyut={11} renk={c.textMuted} />
        </Pressable>
      ) : null}
      {g.fotoUrlleri?.length ? (
        <FotoGalerisi adresler={g.fotoUrlleri} />
      ) : g.gorsel || g.fotoUrl ? (
        <GorselAlani url={g.fotoUrl} />
      ) : null}

      <View style={styles.eylemler}>
        <Yaylan olcek={0.9}>
        <Pressable
          onPress={() => {
            if (g.selamVerdi) hafifTitresim();
            else basariTitresimi();
            selamDegistir(g.id);
          }}
          accessibilityRole="button"
          accessibilityLabel={g.selamVerdi ? 'Selamı geri al' : 'Selam ver'}
          accessibilityState={{ selected: g.selamVerdi }}
          style={styles.eylemSade}>
          <SelamIsareti verdi={g.selamVerdi} renk={g.selamVerdi ? c.primary : c.textMuted} fon={c.surface} />
          <Text style={[styles.sayi, { color: g.selamVerdi ? c.primary : c.textMuted }]}>Selam</Text>
        </Pressable>
        </Yaylan>
        {g.selam > 0 ? (
          <Pressable
            onPress={() => {
              hafifTitresim();
              setSelamListesiAcik(true);
            }}
            disabled={!supabase}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={`${g.selam} selam. Selam verenleri gör`}
            style={styles.selamSayisi}>
            <Sayac metin={String(g.selam)} boyut={14} style={[styles.sayi, { color: g.selamVerdi ? c.primary : c.textMuted }]} />
          </Pressable>
        ) : null}


        <Yaylan olcek={0.9}>
        <Pressable
          onPress={() => {
            hafifTitresim();
            if (!yorumAcik) yorumlariYukle(g.id);
            setYorumAcik((a) => !a);
          }}
          accessibilityRole="button"
          accessibilityLabel="Yorumlar"
          accessibilityState={{ expanded: yorumAcik }}
          style={styles.eylemSade}>
          <Ikon ad="yorumDolu" boyut={18} renk={yorumAcik ? c.primary : c.textMuted} />
          {g.yorumSayisi > 0 ? <Sayac metin={String(g.yorumSayisi)} boyut={14} style={[styles.sayi, { color: yorumAcik ? c.primary : c.textMuted }]} /> : null}
        </Pressable>
        </Yaylan>

        {bulusma && !g.benim && istek !== 'pending' ? (
          <Yaylan olcek={0.94} style={{ marginLeft: 'auto' }}>
          <Pressable
            onPress={() => {
              hafifTitresim();
              geliyorumDegistir(g.id);
            }}
            disabled={pasif || eslesmis}
            accessibilityRole="button"
            accessibilityState={{ selected: g.geliyorumDedi }}
            style={[styles.eylem, (pasif || eslesmis) && { opacity: 0.45 }, g.geliyorumDedi ? { backgroundColor: vurgu, borderColor: vurgu } : { borderColor: vurgu }]}>
            {!pasif && istek !== 'declined' && (istek === 'accepted' || g.geliyorumDedi) ? <TikCizimi boyut={15} renk={g.geliyorumDedi ? c.onPrimary : vurgu} kalinlik={3.5} /> : null}
            <Text style={[styles.eylemYazi, { color: g.geliyorumDedi ? c.onPrimary : vurgu }]}>
              {pasif
                ? (yolcuIlani ? 'İlan sona erdi' : 'Sürüş sona erdi')
                : eslesmis
                ? 'Eşleşildi'
                : istek === 'accepted'
                ? (yolcuIlani ? 'Anlaştınız!' : 'Geliyorsun!')
                : istek === 'declined'
                  ? 'İstek reddedildi'
                  : g.geliyorumDedi
                    ? (yolcuIlani ? 'Anlaştınız!' : 'Geliyorsun!')
                    : yolcuIlani
                      ? (g.yolcuTuru === 'al' ? 'Yolcu ol' : 'Yolcu al')
                      : 'Ben de Geliyorum!'}
            </Text>
            {!yolcuIlani && (g.geliyorum ?? 0) > 0 ? <Sayac metin={String(g.geliyorum ?? 0)} boyut={14} style={[styles.sayi, { color: g.geliyorumDedi ? c.onPrimary : c.textMuted }]} /> : null}
          </Pressable>
          </Yaylan>
        ) : null}

        {/* Sağ alt köşe: başkasının gönderisinde zaman, kendi gönderimde silme düğmesi. */}
        {g.benim ? (
          <Pressable
            onPress={() => setSilAcik(true)}
            accessibilityRole="button"
            accessibilityLabel="Gönderiyi sil"
            hitSlop={10}
            style={{ marginLeft: bulusma && !g.benim && istek !== 'pending' ? spacing.sm : 'auto', padding: spacing.sm }}>
            <Ikon ad="sil" boyut={16} renk={c.danger} />
          </Pressable>
        ) : (
          <Text style={[styles.zaman, { color: c.textMuted, marginLeft: bulusma && istek !== 'pending' ? spacing.sm : 'auto' }]}>{g.zaman}</Text>
        )}
      </View>

      {yorumAcik ? (
        <View style={[styles.yorumlar, { borderTopColor: c.border }]}>
          {g.yorumlar.length ? (
            g.yorumlar.map((y, i) => (
              <Text key={i} style={[styles.yorumMetin, { color: c.text }]}>
                <Text
                  onPress={y.yazarId ? () => router.push({ pathname: '/profil/[id]', params: { id: y.yazarId! } } as unknown as Href) : undefined}
                  accessibilityRole={y.yazarId ? 'link' : undefined}
                  accessibilityLabel={y.yazarId ? `${y.yazar} profilini aç` : undefined}
                  style={{ color: c.primary, fontWeight: '700' }}>
                  {y.yazar}
                </Text>
                {'  '}
                {y.metin}
              </Text>
            ))
          ) : (
            <Text style={[styles.yorumMetin, { color: c.textMuted }]}>Henüz yorum yok. İlk yorumu sen yaz.</Text>
          )}
          <View style={styles.yorumSatir}>
            <TextInput
              value={yorum}
              onChangeText={setYorum}
              placeholder="Yorum yaz..."
              placeholderTextColor={c.textMuted}
              maxLength={280}
              style={[styles.yorumGirdi, { backgroundColor: c.surfaceAlt, borderColor: c.border, color: c.text }]}
            />
            <Pressable
              onPress={() => {
                const t = suz(yorum.trim(), 'forum');
                if (t === null) return;
                setYorum('');
                yorumEkle(g.id, t);
              }}
              disabled={!yorum.trim()}
              accessibilityRole="button"
              accessibilityLabel="Yorumu gönder"
              style={[styles.yorumGonder, { backgroundColor: c.primary, opacity: yorum.trim() ? 1 : 0.4 }]}>
              <Ikon ad="gonder" boyut={16} renk={c.onPrimary} />
            </Pressable>
          </View>
          {detay && !g.benim ? (
            <Pressable
              onPress={() => setSikayetAcik(true)}
              accessibilityRole="button"
              accessibilityLabel="Gönderiyi şikayet et"
              style={styles.sikayetSatiri}>
              <Ikon ad="uyari" boyut={15} renk={c.textMuted} />
              <Text style={[styles.sikayetEtiket, { color: c.textMuted }]}>Şikayet et</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {bulusma && !g.benim && istek === 'pending' ? (
        <View style={styles.istekKatman}>
          <Text style={styles.istekKatmanYazi}>{yolcuIlani ? 'İstek gönderildi' : 'Katılım isteği gönderildi'}</Text>
          <Pressable
            onPress={() => istekGeriAl(g.id)}
            accessibilityRole="button"
            accessibilityLabel="İsteği geri çek"
            style={styles.istekGeriCek}>
            <Text style={styles.istekGeriCekYazi}>İsteği geri çek</Text>
          </Pressable>
        </View>
      ) : null}
      <SikayetSayfasi
        gorunur={sikayetAcik}
        baslik="Gönderiyi şikâyet et"
        nedenler={GONDERI_NEDENLERI}
        onGonder={sikayetEt}
        engelle={g.yazarId && !g.anonim ? { ad: g.yazar, uygula: engelleYazar } : undefined}
        onKapat={(gonderildi) => {
          setSikayetAcik(false);
          if (gonderildi && detay) router.back();
        }}
      />
      <SelamVerenler gorunur={selamListesiAcik} gonderiId={g.id} sayi={g.selam} onKapat={() => setSelamListesiAcik(false)} />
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
    </Pressable>
  );
}

/** Gönderi değişmedikçe yeniden çizilmez (akışta sık yenileme olsa bile). */
export const GonderiKarti = memo(GonderiKartiIc);

const styles = StyleSheet.create({
  sikayetSatiri: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm, marginTop: spacing.xs },
  sikayetEtiket: { fontSize: 13, fontWeight: '700' },
  istekKatman: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  istekGeriCek: { marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.full, borderWidth: 1.5, borderColor: '#FFB800' },
  istekGeriCekYazi: { color: '#fff', fontSize: 12, fontWeight: '700' },
  istekKatmanYazi: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center', paddingHorizontal: spacing.lg },
  kart: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: 0, padding: spacing.lg, gap: spacing.md },
  ust: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatarKap: { width: 44, height: 44 },
  siraRozeti: { position: 'absolute', right: -5, bottom: -5 },
  avatar: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  avatarYazi: { fontSize: 18, fontWeight: '900' },
  kimlik: { flex: 1, gap: 3 },
  sagUst: { alignItems: 'flex-end', gap: 4 },
  zaman: { fontSize: 12 },
  selamSayisi: { marginLeft: -spacing.md, paddingVertical: 9, paddingHorizontal: spacing.sm },
  eylemSade: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 9, paddingRight: spacing.sm },
  ad: { fontSize: 16, fontWeight: '700' },
  haritaSeridi: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.full, paddingVertical: 7, paddingHorizontal: spacing.md, alignSelf: 'flex-start', maxWidth: '100%' },
  haritaYer: { fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  haritaAlt: { fontSize: 12 },
  konumSatiri: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  konum: { fontSize: 13.5, flexShrink: 1 },
  etiket: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 3 },
  etiketYazi: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8 },
  metin: { fontSize: 15.5, lineHeight: 22 },
  gorsel: { height: 150, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', justifyContent: 'center' },
  serit: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  cizgi: { width: 26, height: 5, borderRadius: 2, opacity: 0.85 },
  gorselEtiket: { position: 'absolute', left: spacing.md, bottom: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  gorselYazi: { fontSize: 12 },
  eylemler: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  eylem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 9, borderRadius: radius.full, borderWidth: 1.5 },
  eylemYazi: { fontSize: 13.5, fontWeight: '700' },
  sayi: { fontSize: 14, fontWeight: '700' },
  yorum: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: 'auto', paddingVertical: 8, paddingHorizontal: spacing.sm },
  yorumlar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: spacing.sm },
  yorumSatir: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  yorumGirdi: { flex: 1, height: 40, borderRadius: radius.full, borderWidth: 1, paddingHorizontal: spacing.md, fontSize: 14 },
  yorumGonder: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  yorumMetin: { fontSize: 14.5, lineHeight: 21 },
  biten: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: 46, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  bitenYazi: { flex: 1, fontSize: 13.5 },
  bitenBaslik: { fontWeight: '700' },
});
