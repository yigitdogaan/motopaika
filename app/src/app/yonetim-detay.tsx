import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AltSayfa, Bolum, EkranBasligi, EtiketliAlan } from '@/components/ekran';
import { LinkDugmesi } from '@/components/gonderi-linki';
import { Avatar } from '@/components/ui/avatar';
import { VideoOynatici } from '@/components/video';
import { Dugme, Hap } from '@/components/yol-ui';
import { sesCal, sesDurdur, useSes } from '@/lib/ses';
import type { GonderiLinki } from '@/lib/gonderi-link';
import { gonderiLinki,
  sikayetKaldir,
  sikayetMedyaAdresi,
  sikayetReddet,
  sikayetUstlen,
  sikayetUyar,
  sonIslemKaydet,
  yonetimDetayi,
  beklemeMetni,
  kullaniciIdBul,
  type SikayetDetayi,
  type SikayetTuru,
} from '@/lib/yonetim-takip';
import { useTheme } from '@/theme';

const NEDENLER = ['Spam / reklam', 'Hakaret / nefret söylemi', 'Dolandırıcılık', 'Çocuk güvenliği', 'Uygunsuz içerik', 'Tehlikeli / yanıltıcı bilgi', 'Kişisel veri paylaşımı', 'Diğer'];


function Satir({ ad, deger, renk, ilk, onPress }: { ad: string; deger: string; renk?: string; ilk?: boolean; onPress?: () => void }) {
  const c = useTheme();
  return (
    <View style={[styles.satir, !ilk && { borderTopColor: c.ayirac, borderTopWidth: 1 }]}>
      <Text style={[styles.satirAd, { color: c.textMuted }]}>{ad}</Text>
      <Text onPress={onPress} accessibilityRole={onPress ? 'link' : undefined} style={[styles.satirDeger, { color: onPress ? c.primary : (renk ?? c.text) }]}>
        {deger}
      </Text>
    </View>
  );
}

/** Şikâyet edilen mesajdaki fotoğraf, ses ya da video. Fotoğraf istenmeden görünmesin diye dokununca açılır. */
function SikayetMedyasi({ id, tur, kova, yol }: { id: string; tur?: string; kova: string; yol: string }) {
  const c = useTheme();
  const ses = useSes();
  const [adres, setAdres] = useState<string | null>(null);
  const [videoAcik, setVideoAcik] = useState(false);
  useEffect(() => sesDurdur, []);
  const sesMi = tur === 'audio';
  const caliyor = sesMi && ses.id === id && ses.caliyor;
  const ac = async () => {
    if (sesMi) {
      if (!(await sesCal(id, () => sikayetMedyaAdresi(kova, yol)))) Alert.alert('Ses açılamadı', 'Dosya silinmiş ya da şikâyet kapanmış olabilir.');
      return;
    }
    const a = await sikayetMedyaAdresi(kova, yol);
    if (a) setAdres(a);
    else Alert.alert('Fotoğraf açılamadı', 'Dosya silinmiş ya da şikâyet kapanmış olabilir.');
  };
  if (tur === 'video') {
    return (
      <>
        <Dugme etiket="Videoyu izle" ikon="oynat" tur="koyu" boy="kucuk" onPress={() => setVideoAcik(true)} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
        {videoAcik ? <VideoOynatici kaynak={() => sikayetMedyaAdresi(kova, yol)} onKapat={() => setVideoAcik(false)} /> : null}
      </>
    );
  }
  if (adres) return <Image source={{ uri: adres }} style={styles.medya} contentFit="contain" cachePolicy="none" accessibilityLabel="Şikâyet edilen fotoğraf" />;
  return <Dugme etiket={sesMi ? (caliyor ? 'Duraklat' : 'Sesi dinle') : 'Fotoğrafı göster'} ikon={sesMi ? (caliyor ? 'duraklat' : 'oynat') : 'goz'} tur="koyu" boy="kucuk" onPress={ac} style={{ alignSelf: 'flex-start', marginTop: 10 }} />;
}

/** Şikâyet edilen gönderinin linki: incelemede kısaltılmadan, tam adresiyle görünür. */
function SikayetLinki({ link }: { link: GonderiLinki }) {
  const c = useTheme();
  return (
    <>
      <LinkDugmesi link={link} />
      <Text selectable style={{ color: c.textMuted, fontSize: 12.5, marginTop: 6 }}>{link.adres}</Text>
    </>
  );
}

/** Şikâyet ayrıntısı: içerik, şikâyet nedenleri ve yazarın geçmişi tek ekranda; Reddet · Uyar · Kaldır. */
export default function YonetimDetay() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tur, id } = useLocalSearchParams<{ tur: SikayetTuru; id: string }>();
  const [d, setD] = useState<SikayetDetayi | null>(null);
  const [hata, setHata] = useState(false);
  const [panel, setPanel] = useState<'uyar' | 'kaldir' | null>(null);
  const [neden, setNeden] = useState<string>('Diğer');
  const [not, setNot] = useState('');
  const [calisiyor, setCalisiyor] = useState(false);

  const [link, setLink] = useState<GonderiLinki | null>(null);
  useEffect(() => {
    if (tur !== 'gonderi') return;
    let iptal = false;
    gonderiLinki(id)
      .then((l) => !iptal && setLink(l))
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [tur, id]);

  const yukle = useCallback(async () => {
    try {
      setD(await yonetimDetayi(tur, id));
      setHata(false);
    } catch {
      setHata(true);
    }
  }, [tur, id]);

  // Açılınca, kimse bakmıyorsa "bakıyorum" işareti konur (2 saat sonra kendiliğinden düşer).
  useEffect(() => {
    (async () => {
      try {
        await yonetimDetayi(tur, id).then(async (x) => {
          if (!x.ustlenen) await sikayetUstlen(tur, id);
        });
      } catch {
        // İşaret konamazsa ayrıntı yine yüklenir.
      }
      yukle();
    })();
  }, [tur, id, yukle]);

  const profileGit = (id: string) => router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href);
  const kullaniciProfilineGit = async (kullanici: string) => {
    const id = await kullaniciIdBul(kullanici);
    if (id) profileGit(id);
    else Alert.alert('Profil bulunamadı', 'Bu kullanıcı silinmiş olabilir.');
  };

  const kaldirilabilir = tur !== 'profil' && d && !d.icerik.kaldirildi;
  const baskin = d ? Object.entries(d.sikayetler.reduce<Record<string, number>>((a, s) => ({ ...a, [s.neden]: (a[s.neden] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;

  const panelAc = (p: 'uyar' | 'kaldir') => {
    setNeden(baskin && NEDENLER.includes(baskin) ? baskin : 'Diğer');
    setNot('');
    setPanel(p);
  };

  const bitir = async (metin: string, islem: () => Promise<unknown>) => {
    setCalisiyor(true);
    try {
      await islem();
      sonIslemKaydet({ tur, id, metin });
      router.back();
    } catch (e) {
      setCalisiyor(false);
      Alert.alert('İşlem yapılamadı', (e as { message?: string })?.message?.includes('yetki') ? 'Bu işlem için yetkin yok.' : 'Bağlantını kontrol edip tekrar dene.');
    }
  };

  const reddet = () => bitir('Şikâyet reddedildi', () => sikayetReddet(tur, id));
  const onayla = () => {
    const metin = (neden === 'Diğer' && not.trim() ? not.trim() : neden).slice(0, 300);
    if (panel === 'kaldir') return bitir(tur === 'mesaj' ? 'Mesaj kaldırıldı' : 'Gönderi kaldırıldı', () => sikayetKaldir(tur, id, metin));
    return bitir('Uyarı gönderildi', () => sikayetUyar(tur, id, metin));
  };

  const birak = async () => {
    try {
      await sikayetUstlen(tur, id, true);
    } finally {
      yukle();
    }
  };

  const ustlenen = d?.ustlenen;

  // Nedenler gruplanır: aynı nedenden kaç şikâyet, ilk notuyla.
  const gruplar = d
    ? Object.values(
        d.sikayetler.reduce<Record<string, { neden: string; sayi: number; not: string | null }>>((a, s) => {
          const g = a[s.neden] ?? { neden: s.neden, sayi: 0, not: null };
          g.sayi += 1;
          if (!g.not && s.not) g.not = s.not;
          return { ...a, [s.neden]: g };
        }, {}),
      ).sort((x, y) => y.sayi - x.sayi)
    : [];
  const acil = !!baskin && ['Hakaret / nefret söylemi', 'Çocuk güvenliği'].includes(baskin);
  const ilkZaman = d?.sikayetler.reduce<string | null>((t, s) => (!t || s.zaman < t ? s.zaman : t), null);
  const notGerekli = neden === 'Diğer' && not.trim().length < 3;

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi
        baslik="Şikâyet"
        tur="kucuk"
        geri
        sag={
          ilkZaman ? (
            <View style={[styles.durumHap, { backgroundColor: `${c.kirmizi}1F` }]}>
              <Text style={[styles.durumYazi, { color: c.kirmizi }]}>{`Açık · ${beklemeMetni(ilkZaman)}`}</Text>
            </View>
          ) : undefined
        }
      />

      {!d ? (
        <View style={styles.orta}>{hata ? <Text style={{ color: c.textMuted }}>Yüklenemedi. Geri dönüp tekrar dene.</Text> : <ActivityIndicator color={c.primary} />}</View>
      ) : (
        <>
          <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: 30 }]} keyboardShouldPersistTaps="handled">
            {ustlenen ? (
              <View style={styles.bak}>
                <Text style={[styles.bakYazi, { color: c.primary }]}>{ustlenen.ben ? 'Sen bakıyorsun' : `${ustlenen.ad} bakıyor`}</Text>
                {ustlenen.ben ? (
                  <Pressable onPress={birak} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bırak">
                    <Text style={[styles.bakYazi, { color: c.textMuted }]}>Bırak</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <View style={[styles.kart, { backgroundColor: c.kart }]}>
              <View style={styles.kartUst}>
                <View style={[styles.nokta, { backgroundColor: acil ? c.kirmizi : c.primary }]} />
                <Text style={[styles.kartBaslik, { color: c.text }]} numberOfLines={1}>{`${acil ? 'Acil · ' : ''}${baskin ?? 'Şikâyet'}`}</Text>
                <Text style={[styles.kartSag, { color: c.textMuted }]}>{`${d.sikayetler.length} şikâyet`}</Text>
              </View>
              <Pressable onPress={() => profileGit(d.yazar.id)} accessibilityRole="button" style={styles.yazar}>
                <Avatar name={d.yazar.kullanici} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.yazarAd, { color: c.text }]}>{`@${d.yazar.kullanici}`}</Text>
                  <Text style={[styles.yazarAlt, { color: c.textMuted }]} numberOfLines={1}>
                    {[tur === 'gonderi' ? 'Gönderi' : tur === 'mesaj' ? (d.icerik.yer ?? 'Mesaj') : 'Profil', d.icerik.kategori, `${beklemeMetni(d.icerik.tarih)} önce`].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
              <View style={[styles.alinti, { borderLeftColor: acil ? c.kirmizi : c.primary }]}>
                {d.icerik.kaldirildi ? <Text style={[styles.gizli, { color: c.kirmizi }]}>{`Gizli${d.icerik.kaldirmaNedeni ? ` · ${d.icerik.kaldirmaNedeni}` : ''}`}</Text> : null}
                <Text style={[styles.alintiYazi, { color: c.text }]}>{d.icerik.metin?.trim() ? `“${d.icerik.metin.trim()}”` : tur === 'profil' ? 'Biyografi boş.' : 'Fotoğraflı gönderi.'}</Text>
              </View>
              {link ? <SikayetLinki link={link} /> : null}
              {tur === 'mesaj' && d.icerik.medya && d.icerik.kova ? <SikayetMedyasi id={id} tur={d.icerik.mesaj_turu} kova={d.icerik.kova} yol={d.icerik.medya} /> : null}
            </View>

            <Bolum baslik="Şikâyet nedenleri" style={{ marginTop: 20, marginBottom: 8 }} />
            <View style={{ gap: 8 }}>
              {gruplar.map((g) => (
                <View key={g.neden} style={[styles.neden, { backgroundColor: c.kart }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.nedenAd, { color: c.text }]}>{g.neden}</Text>
                    <Text style={[styles.nedenAlt, { color: c.textMuted }]} numberOfLines={2}>{`${g.sayi} kişi${g.not ? ` · “${g.not}”` : ''}`}</Text>
                  </View>
                  {g.sayi > 1 ? <Text style={[styles.nedenSayi, { color: c.kirmizi }]}>{`×${g.sayi}`}</Text> : null}
                </View>
              ))}
            </View>
            <View style={styles.sikayetciler}>
              {d.sikayetler.map((s, i) => (
                <Text key={`${s.kullanici}-${i}`} onPress={() => kullaniciProfilineGit(s.kullanici)} style={[styles.sikayetci, { color: c.textMuted }]}>
                  <Text style={{ color: c.primary, fontWeight: '600' }}>{`@${s.kullanici}`}</Text>
                  {` · ${beklemeMetni(s.zaman)} önce`}
                </Text>
              ))}
            </View>

            <Bolum baslik="Yazarın geçmişi" style={{ marginTop: 20, marginBottom: 8 }} />
            <View style={[styles.kart, { backgroundColor: c.kart, paddingVertical: 2 }]}>
              <Satir ilk ad="Üyelik" deger={beklemeMetni(d.yazar.uyelik)} />
              <Satir ad="Gönderi" deger={String(d.yazar.gonderi)} />
              <Satir ad="Kaldırılan" deger={String(d.yazar.kaldirilan)} renk={d.yazar.kaldirilan ? c.kirmizi : undefined} />
              <Satir ad="Aldığı şikâyet" deger={String(d.yazar.sikayetAlinan)} />
              <Satir ad="Önceki yaptırım" deger={d.yazar.yaptirim ? String(d.yazar.yaptirim) : 'Yok'} renk={d.yazar.yaptirim ? c.kirmizi : undefined} />
              {d.yazar.kisitli ? <Satir ad="Durum" deger="Hesap kısıtlı" renk={c.kirmizi} /> : null}
            </View>
            <View style={styles.baglar}>
              <Pressable onPress={() => profileGit(d.yazar.id)} accessibilityRole="button" hitSlop={8}>
                <Text style={[styles.bag, { color: c.primary }]}>Yazarın profili</Text>
              </Pressable>
              {tur === 'gonderi' && !d.icerik.kaldirildi ? (
                <Pressable onPress={() => router.push({ pathname: '/gonderi/[id]', params: { id } } as unknown as Href)} accessibilityRole="button" hitSlop={8}>
                  <Text style={[styles.bag, { color: c.primary }]}>Gönderiyi aç</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={[styles.not2, { color: c.textMuted }]}>Yasaklama ve uzun askıya alma için web paneli</Text>
          </ScrollView>
          <View style={[styles.eylemler, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
            <Dugme etiket="Reddet" tur="koyu" boy="buyuk" onPress={reddet} pasif={calisiyor} style={{ flex: 1 }} />
            <Dugme etiket="Uyar" tur="sariton" boy="buyuk" onPress={() => panelAc('uyar')} pasif={calisiyor} style={{ flex: 1 }} />
            {kaldirilabilir ? <Dugme etiket="Kaldır" tur="kirmizi" boy="buyuk" onPress={() => panelAc('kaldir')} pasif={calisiyor} style={{ flex: 1 }} /> : null}
          </View>
        </>
      )}

      <AltSayfa
        gorunur={!!panel}
        onKapat={() => setPanel(null)}
        baslik={panel === 'kaldir' ? 'Gönderiyi kaldır' : 'Yazarı uyar'}
        kapatSimgesi
        altBilgi={<Dugme etiket={panel === 'kaldir' ? 'Kaldır' : 'Uyarı gönder'} tur={panel === 'kaldir' ? 'kirmizi' : 'dolu'} boy="buyuk" onPress={onayla} pasif={notGerekli} yukleniyor={calisiyor} />}>
        <Text style={[styles.panelNot, { color: c.textMuted }]}>Neden yazara gösterilir.</Text>
        <View style={styles.cipler}>
          {NEDENLER.map((n) => (
            <Hap key={n} etiket={n} secili={neden === n} onPress={() => setNeden(n)} renk={panel === 'kaldir' ? c.kirmizi : undefined} />
          ))}
        </View>
        {neden === 'Diğer' ? (
          <EtiketliAlan etiket="Kısa açıklama · en az 3 karakter" value={not} onChangeText={setNot} maxLength={200} style={{ backgroundColor: c.kartIc, marginTop: 12 }} />
        ) : null}
      </AltSayfa>
    </View>
  );
}

const styles = StyleSheet.create({
  medya: { width: '100%', height: 260, borderRadius: 12, marginTop: 10, backgroundColor: '#000000' },
  ekran: { flex: 1 },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  durumHap: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  durumYazi: { fontSize: 12, fontWeight: '800' },
  icerik: { paddingHorizontal: 16, paddingTop: 6 },
  bak: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, marginHorizontal: 4 },
  bakYazi: { fontSize: 13, fontWeight: '700' },
  kart: { borderRadius: 18, padding: 14 },
  kartUst: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nokta: { width: 7, height: 7, borderRadius: 4 },
  kartBaslik: { flex: 1, fontSize: 14.5, fontWeight: '700' },
  kartSag: { fontSize: 12.5 },
  yazar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  yazarAd: { fontSize: 15, fontWeight: '700' },
  yazarAlt: { fontSize: 12.5, marginTop: 1 },
  alinti: { borderLeftWidth: 3, paddingLeft: 12, marginTop: 12 },
  alintiYazi: { fontSize: 16, lineHeight: 23 },
  gizli: { fontSize: 12, fontWeight: '800', marginBottom: 4 },
  neden: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 14 },
  nedenAd: { fontSize: 15, fontWeight: '700' },
  nedenAlt: { fontSize: 12.5, marginTop: 2 },
  nedenSayi: { fontSize: 16, fontWeight: '800' },
  sikayetciler: { gap: 4, marginTop: 10, marginHorizontal: 4 },
  sikayetci: { fontSize: 12.5 },
  satir: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 46, paddingHorizontal: 2 },
  satirAd: { fontSize: 14.5 },
  satirDeger: { fontSize: 14.5, fontWeight: '700' },
  baglar: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 18 },
  bag: { fontSize: 14, fontWeight: '700' },
  not2: { fontSize: 12, textAlign: 'center', marginTop: 10 },
  eylemler: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  panelNot: { fontSize: 13, marginBottom: 10 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
