import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Pressable, RefreshControl, Share, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { BosDurum } from '@/components/bos-durum';
import { FotoGoruntuleyici } from '@/components/foto-galerisi';
import { GrupFoto, ROL_ADI } from '@/components/grup-ui';
import { AltCizgiSekmeler, AltSayfa, Bolum, EtiketliAlan, EylemMenusu } from '@/components/ekran';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { IskeletProfil } from '@/components/iskelet';
import { MotorFormu } from '@/components/motor-formu';
import { MotorSayfasi } from '@/components/motor-sayfasi';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { Perde } from '@/components/zemin';
import { ZenginMetin } from '@/components/zengin-metin';
import { gonderiKategorileri, type KategoriId } from '@/demo/akis';
import { useBildirim } from '@/lib/bildirim';
import { GRUP_SINIRI, gruplarim, type Grubum } from '@/lib/grup';
import { useLigSirasi } from '@/lib/lig';
import { PROFIL_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { useOturum } from '@/lib/oturum';
import {
  avatarYukle, engelle, engelliMi, gonderileriGetir, gonderiSil, motorlariGetir, profilGetir, profilGuncelle, profilSikayet, sehirleriGetir, takipDegistir, takipOzeti,
  type GarajMotor, type GonderiOzeti, type Profil,
} from '@/lib/profil';
import { kmYazi } from '@/lib/rozetler';
import { dmAc } from '@/lib/sohbet';
import { surusOzeti, type SurusOzeti } from '@/lib/surus';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

type Sekme = 'garaj' | 'gonderiler';
type TamamlaAdim = { id: string; ad: string; ikon: IkonAdi; tamam: boolean; onPress: () => void };
const KAPAK = 300;

/** Kendi profilinde: tek satırlık ilerleme; dokununca eksik adımlar açılır. Hepsi bitince görünmez. */
function TamamlaKarti({ adimlar }: { adimlar: TamamlaAdim[] }) {
  const c = useTheme();
  const [acik, setAcik] = useState(false);
  const biten = adimlar.filter((a) => a.tamam).length;
  if (biten === adimlar.length) return null;
  return (
    <View style={[styles.tamamla, { backgroundColor: c.kart }]}>
      <Pressable onPress={() => setAcik((a) => !a)} accessibilityRole="button" accessibilityState={{ expanded: acik }} style={styles.tamamlaUst}>
        <Text style={[styles.tamamlaBaslik, { color: c.text }]}>{`Profilin ${biten}/${adimlar.length}`}</Text>
        <View style={[styles.cubuk, { backgroundColor: c.surfaceAlt }]}>
          <View style={[styles.cubukDolu, { backgroundColor: c.primary, width: `${(biten / adimlar.length) * 100}%` }]} />
        </View>
        <Text style={[styles.tamamlaSag, { color: c.primary }]}>{acik ? 'Gizle' : 'Tamamla'}</Text>
      </Pressable>
      {acik
        ? adimlar.map((a) => (
            <Pressable key={a.id} onPress={a.onPress} disabled={a.tamam} accessibilityRole="button" style={[styles.tamamlaSatir, { borderTopColor: c.surfaceAlt }]}>
              <Ikon ad={a.tamam ? 'tikDaire' : a.ikon} dolu={a.tamam} boyut={19} renk={a.tamam ? c.success : c.primary} />
              <Text style={[styles.tamamlaYazi, { color: a.tamam ? c.textMuted : c.text }, a.tamam && { textDecorationLine: 'line-through' }]}>{a.ad}</Text>
              {!a.tamam ? <Ikon ad="ileri" boyut={16} renk={c.textMuted} /> : null}
            </Pressable>
          ))
        : null}
    </View>
  );
}

/** Kapak ve vitrindeki cam (yarı saydam) yuvarlak düğme. */
function CamDugme({ ad, onPress, etiket, rozet }: { ad: IkonAdi; onPress: () => void; etiket: string; rozet?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={etiket} style={styles.cam}>
      <Ikon ad={ad} boyut={ad === 'geriOk' ? 24 : 20} renk="#FFFFFF" />
      {rozet ? <View style={styles.camNokta} /> : null}
    </Pressable>
  );
}

/**
 * Profil (motor önde): kapak ana motorun fotoğrafı; avatar sarı halka ve lig rozetiyle; altında lig şeridi ve yol karnesi;
 * Garaj / Gönderiler sekmeleri. Kaydırınca üstte küçük başlık ve sekmeler sabit kalır. Kendi profilinde düzenle, ayarlar
 * ve zil; başkasınınkinde Takip et / Mesaj ve ⋯ menüsü (paylaş, şikâyet, engelle).
 */
export function ProfilEkrani({ id, sekmede = false }: { id: string; /** Alt menünün olduğu sekme ekranında (kendi profilim). */ sekmede?: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const altMenu = useAltMenuBosluk();
  const { kullanici } = useOturum();
  const { okunmamis } = useBildirim();
  const ligSirasi = useLigSirasi(id);
  const benim = kullanici?.id === id;

  const [profil, setProfil] = useState<Profil | null>(null);
  const [motorlar, setMotorlar] = useState<GarajMotor[]>([]);
  const [gonderiler, setGonderiler] = useState<GonderiOzeti[]>([]);
  const [listelerHazir, setListelerHazir] = useState(false);
  const [ozet, setOzet] = useState<SurusOzeti | null>(null);
  const [takipci, setTakipci] = useState<number | null>(null);
  const [takip, setTakip] = useState<number | null>(null);
  const [takipEdiyor, setTakipEdiyor] = useState(false);
  const [karsilikli, setKarsilikli] = useState(false);
  const [takipMesgul, setTakipMesgul] = useState(false);
  const [engelli, setEngelli] = useState(false);
  const [bulunamadi, setBulunamadi] = useState(false);
  const [yuklemeHatasi, setYuklemeHatasi] = useState<string | null>(null);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [sekme, setSekme] = useState<Sekme>('garaj');

  const [menuAcik, setMenuAcik] = useState(false);
  const [fotoMenu, setFotoMenu] = useState(false);
  const [gruplari, setGruplari] = useState<Grubum[]>([]);
  const [fotoTam, setFotoTam] = useState(false);
  const [fotoKaldir, setFotoKaldir] = useState(false);
  const [sikayetAcik, setSikayetAcik] = useState(false);
  const [engelOnay, setEngelOnay] = useState(false);
  const [seciliMotor, setSeciliMotor] = useState<string | null>(null);
  const [form, setForm] = useState<{ acik: boolean; motor: GarajMotor | null }>({ acik: false, motor: null });
  const [silinecek, setSilinecek] = useState<GonderiOzeti | null>(null);
  const [gonderiMenu, setGonderiMenu] = useState<GonderiOzeti | null>(null);

  const [duzenle, setDuzenle] = useState(false);
  const [ad, setAd] = useState('');
  const [bio, setBio] = useState('');
  const [sehirId, setSehirId] = useState<number | null>(null);
  const [sehirler, setSehirler] = useState<{ id: number; ad: string }[]>([]);
  const [sehirAcik, setSehirAcik] = useState(false);
  const [sehirAra, setSehirAra] = useState('');
  const [kaydediyor, setKaydediyor] = useState(false);

  // Kaydırma: kapak kaybolunca üstte küçük başlık + sabit sekmeler.
  const [kaydirma] = useState(() => new Animated.Value(0));
  const [sekmeY, setSekmeY] = useState(10_000);
  const [ustGorunur, setUstGorunur] = useState(false);
  const ustYukseklik = insets.top + 54;

  const yukle = useCallback(async () => {
    setYuklemeHatasi(null);
    try {
      // Bölümler birbirini beklemez: hepsi aynı anda istenir, gelen hemen çizilir.
      const listeler = Promise.all([
        motorlariGetir(id).then(setMotorlar).catch(() => {}),
        gonderileriGetir(id, benim).then(setGonderiler).catch(() => {}),
      ]).then(() => setListelerHazir(true));
      const takipBilgisi = takipOzeti(id).catch(() => null);
      surusOzeti(id).then(setOzet).catch(() => {});
      gruplarim(id).then((gr) => gr && setGruplari(gr)).catch(() => {});
      const p = await profilGetir(id);
      if (!p) return setBulunamadi(true);
      setBulunamadi(false);
      setProfil(p);
      const t = await takipBilgisi;
      if (t) {
        setTakipci(t.takipci);
        setTakip(t.takip);
        setTakipEdiyor(t.takipEdiyor);
        setKarsilikli(t.karsilikli);
      }
      await listeler;
      if (kullanici && !benim) setEngelli(await engelliMi(kullanici.id, id).catch(() => false));
    } catch (e) {
      setYuklemeHatasi(e instanceof Error ? e.message : 'Bağlantı kurulamadı.');
    }
  }, [id, benim, kullanici]);
  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );
  useEffect(() => {
    if (duzenle && sehirler.length === 0) sehirleriGetir().then(setSehirler);
  }, [duzenle, sehirler.length]);

  const motorlariYenile = async () => setMotorlar(await motorlariGetir(id));

  const duzenlemeyiAc = () => {
    if (!profil) return;
    setAd(profil.ad === profil.kullaniciAdi ? '' : profil.ad);
    setBio(profil.bio);
    setSehirId(profil.sehirId);
    setSehirAcik(false);
    setDuzenle(true);
  };
  const kaydet = async () => {
    setKaydediyor(true);
    const hata = await profilGuncelle(id, { display_name: ad.trim() || null, bio: bio.trim() || null, city_id: sehirId });
    setKaydediyor(false);
    if (hata) return Alert.alert('Kaydedilemedi', hata);
    setDuzenle(false);
    yukle();
  };
  const avatarDegistir = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] });
    if (r.canceled) return;
    const yol = await avatarYukle(id, r.assets[0].uri);
    if (!yol) return Alert.alert('Fotoğraf yüklenemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    const hata = await profilGuncelle(id, { avatar_path: yol });
    if (hata) Alert.alert('Kaydedilemedi', hata);
    yukle();
  };
  const fotoyuKaldir = async () => {
    setFotoKaldir(false);
    const hata = await profilGuncelle(id, { avatar_path: null });
    if (hata) Alert.alert('Kaldırılamadı', hata);
    yukle();
  };
  /** Kendi profilinde menü (fotoğraf yoksa doğrudan seçim), başkasının profilinde tam ekran. */
  const avatarTikla = () => {
    if (!profil) return;
    if (benim) {
      if (profil.avatarUrl) setFotoMenu(true);
      else avatarDegistir();
    } else if (profil.avatarUrl) setFotoTam(true);
  };
  const mesajGonder = async () => {
    const r = await dmAc(id);
    if (r.hata || !r.id) return Alert.alert('Mesaj açılamadı', r.hata ?? 'Bir sorun oluştu.');
    router.push({ pathname: '/sohbet/[id]', params: { id: r.id, ad: profil?.ad } } as unknown as Href);
  };
  const takipTikla = async () => {
    if (!kullanici || takipMesgul) return;
    hafifTitresim();
    const yeni = !takipEdiyor;
    setTakipMesgul(true);
    setTakipEdiyor(yeni);
    setTakipci((n) => Math.max(0, (n ?? 0) + (yeni ? 1 : -1)));
    const ok = await takipDegistir(kullanici.id, id, yeni);
    if (!ok) {
      setTakipEdiyor(!yeni);
      setTakipci((n) => Math.max(0, (n ?? 0) + (yeni ? -1 : 1)));
      Alert.alert(yeni ? 'Takip edilemedi' : 'Takip bırakılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
    } else {
      const t = await takipOzeti(id).catch(() => null);
      if (t) setKarsilikli(t.karsilikli);
    }
    setTakipMesgul(false);
  };
  const engelUygula = async (yeni: boolean) => {
    setEngelOnay(false);
    if (kullanici && (await engelle(kullanici.id, id, yeni))) setEngelli(yeni);
  };
  const gonderiyiSil = async () => {
    const g = silinecek;
    setSilinecek(null);
    if (g && (await gonderiSil(g.id))) setGonderiler((o) => o.filter((x) => x.id !== g.id));
  };
  const listeAc = (tur: 'takipci' | 'takip') => router.push({ pathname: '/takip-listesi/[id]', params: { id, tur, ad: profil?.kullaniciAdi ?? '' } } as unknown as Href);

  const anaMotor = motorlar[0];
  const kapakFoto = anaMotor?.fotolar[0]?.url;
  const secili = motorlar.find((m) => m.id === seciliMotor) ?? null;
  const sehirListesi = useMemo(() => {
    const q = sehirAra.trim().toLocaleLowerCase('tr');
    return q ? sehirler.filter((s) => s.ad.toLocaleLowerCase('tr').includes(q)) : sehirler;
  }, [sehirler, sehirAra]);

  if (yuklemeHatasi && !profil) {
    return (
      <View style={[styles.durum, { paddingTop: insets.top + 80 }]}>
        <BosDurum ikon="uyari" baslik="Profil yüklenemedi" metin={yuklemeHatasi} eylem="Yeniden dene" onEylem={yukle} />
      </View>
    );
  }
  if (bulunamadi) {
    return (
      <View style={[styles.durum, { paddingTop: insets.top + 80 }]}>
        <BosDurum ikon="kisi" baslik="Profil bulunamadı" metin="Bu hesap kapatılmış ya da artık görüntülenemiyor." eylem={sekmede ? undefined : 'Geri dön'} onEylem={() => router.back()} />
      </View>
    );
  }
  if (!profil) return <IskeletProfil />;

  const selam = gonderiler.reduce((t, g) => t + g.selam, 0);
  const karne: { ikon: IkonAdi | 'selam'; renk: string; sayi: number | string; etiket: string }[] = [
    { ikon: 'selam', renk: c.primary, sayi: listelerHazir ? selam : '–', etiket: 'selam aldı' },
    { ikon: 'motor', renk: c.primary, sayi: listelerHazir ? gonderiler.filter((g) => g.kategori === 'surus').length : '–', etiket: 'buluşma kurdu' },
    { ikon: 'rota', renk: '#38BDF8', sayi: ozet?.surus ?? 0, etiket: 'sürüş tamamladı' },
    { ikon: 'kalkan', renk: c.success, sayi: ozet?.iyi ?? 0, etiket: 'olumlu dönüş' },
  ];
  const tamamlaAdimlari: TamamlaAdim[] = [
    { id: 'foto', ad: 'Profil fotoğrafı ekle', ikon: 'foto', tamam: !!profil.avatarUrl, onPress: avatarDegistir },
    { id: 'sehir', ad: 'Şehrini seç', ikon: 'konum', tamam: profil.sehirId != null, onPress: duzenlemeyiAc },
    { id: 'bio', ad: 'Kendini birkaç cümleyle anlat', ikon: 'kalem', tamam: !!profil.bio.trim(), onPress: duzenlemeyiAc },
    { id: 'motor', ad: 'İlk motorunu garajına ekle', ikon: 'motor', tamam: motorlar.length > 0, onPress: () => setForm({ acik: true, motor: null }) },
    { id: 'gonderi', ad: 'İlk gönderini paylaş', ikon: 'korna', tamam: gonderiler.length > 0, onPress: () => router.push('/yeni-gonderi' as Href) },
  ];
  const alt = sekmede ? altMenu + 10 : insets.bottom + 30;
  const kare = (width - 32 - 10) / 2;

  const ustSimgeler = benim ? (
    <>
      <CamDugme ad="kalem" etiket="Profili düzenle" onPress={duzenlemeyiAc} />
      <CamDugme ad="ayarlar" etiket="Ayarlar" onPress={() => router.push('/ayarlar' as Href)} />
      <CamDugme ad="zil" etiket="Bildirimler" rozet={okunmamis > 0} onPress={() => router.push('/bildirimler' as Href)} />
    </>
  ) : kullanici ? (
    <CamDugme ad="ucNokta" etiket="Diğer seçenekler" onPress={() => setMenuAcik(true)} />
  ) : null;

  const sekmeler = (
    <AltCizgiSekmeler
      sekmeler={[
        { id: 'garaj' as Sekme, ad: 'Garaj', sayi: listelerHazir ? motorlar.length : '' },
        { id: 'gonderiler' as Sekme, ad: 'Gönderiler', sayi: listelerHazir ? gonderiler.length : '' },
      ]}
      secili={sekme}
      onSec={setSekme}
      esit
      noktasiz
    />
  );

  const motorKarti = (m: GarajMotor) => {
    const foto = m.fotolar[0]?.url;
    return (
      <Pressable key={m.id} onPress={() => setSeciliMotor(m.id)} accessibilityRole="button" accessibilityLabel={`${m.marka} ${m.model}`} style={[styles.kare, { width: kare, height: kare * 1.18, backgroundColor: c.kart }]}>
        {foto ? <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <View style={styles.kareBos}><Ikon ad="motor" boyut={44} renk="#3A3A3A" /></View>}
        <Perde renk="#0E0E0E" />
        {benim ? (
          <Pressable onPress={() => setForm({ acik: true, motor: m })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${m.marka} ${m.model} düzenle`} style={[styles.cam, styles.kareMenu]}>
            <Ikon ad="ucNokta" boyut={18} renk="#FFFFFF" />
          </Pressable>
        ) : null}
        <View style={styles.kareYazi} pointerEvents="none">
          <Text style={styles.kareMarka} numberOfLines={1}>{m.marka}</Text>
          <Text style={styles.kareModel} numberOfLines={1}>{m.model}</Text>
          <Text style={styles.kareAlt} numberOfLines={1}>{[m.yil, kmYazi(m.km)].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: kaydirma } } }], {
          useNativeDriver: true,
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
            const g = e.nativeEvent.contentOffset.y >= sekmeY - ustYukseklik;
            if (g !== ustGorunur) setUstGorunur(g);
          },
        })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: alt }}
        refreshControl={
          <RefreshControl
            refreshing={yenileniyor}
            onRefresh={async () => {
              setYenileniyor(true);
              try {
                await yukle();
              } finally {
                setYenileniyor(false);
              }
            }}
            tintColor={c.primary}
            colors={[c.primary]}
            progressViewOffset={insets.top}
          />
        }>
        {/* Kapak: ana motorun fotoğrafı */}
        <View style={{ height: KAPAK + insets.top * 0.3 }}>
          {kapakFoto ? (
            <Image source={{ uri: kapakFoto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.kapakBos, { backgroundColor: c.kart }]}>
              <Ikon ad="motor" boyut={96} renk="#2A2A2A" />
            </View>
          )}
          <Perde renk={c.bg} ust />
          <View style={[styles.kapakUst, { top: insets.top + 6 }]}>
            {!sekmede ? (
              <CamDugme ad="geriOk" etiket="Geri" onPress={() => router.back()} />
            ) : anaMotor ? (
              <View style={styles.camHap}>
                <Ikon ad="yildiz" boyut={14} renk={c.primary} />
                <Text style={styles.camHapYazi} numberOfLines={1}>{`${anaMotor.marka} ${anaMotor.model}`}</Text>
              </View>
            ) : (
              <View />
            )}
            <View style={styles.camSatir}>{ustSimgeler}</View>
          </View>
        </View>

        {/* Kimlik */}
        <View style={styles.kimlik}>
          <Pressable
            onPress={avatarTikla}
            disabled={!benim && !profil.avatarUrl}
            accessibilityRole={benim || profil.avatarUrl ? 'button' : undefined}
            accessibilityLabel={benim ? 'Profil fotoğrafı' : profil.avatarUrl ? `${profil.ad}, profil fotoğrafını büyüt` : profil.ad}>
            <View style={[styles.halka, { borderColor: c.primary, backgroundColor: c.bg }]}>
              <Avatar name={profil.ad} uri={profil.avatarUrl} size={80} />
            </View>
            {ligSirasi ? (
              <View style={[styles.ligRozet, { backgroundColor: c.primary, borderColor: c.bg }]} accessibilityLabel={`Ligde ${ligSirasi}. sırada`}>
                <Ikon ad="kupa" dolu boyut={12} renk="#111111" />
                <Text style={styles.ligRozetYazi}>{ligSirasi}</Text>
              </View>
            ) : null}
          </Pressable>
          <View style={styles.kimlikYazi}>
            <Text style={[styles.ad, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {profil.ad}
            </Text>
            <Text style={[styles.kullanici, { color: c.textMuted }]} numberOfLines={1}>
              {`@${profil.kullaniciAdi}${profil.sehir ? ` · ${profil.sehir}` : ''}`}
            </Text>
          </View>
        </View>

        <View style={styles.govde}>
          {profil.bio ? <ZenginMetin metin={profil.bio} style={[styles.bio, { color: c.text }]} /> : benim ? (
            <Pressable onPress={duzenlemeyiAc}>
              <Text style={[styles.bio, { color: c.textMuted }]}>Kendini birkaç cümleyle anlat</Text>
            </Pressable>
          ) : null}
          {takipci !== null ? (
            <View style={styles.takipSatir}>
              <Pressable onPress={() => (benim || karsilikli) && listeAc('takipci')} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${takipci} takipçi`}>
                <Text style={[styles.takipYazi, { color: c.textMuted }]}>
                  <Text style={[styles.takipSayi, { color: c.text }]}>{takipci}</Text> takipçi
                </Text>
              </Pressable>
              <Text style={[styles.takipYazi, { color: c.textMuted }]}>·</Text>
              <Pressable onPress={() => (benim || karsilikli) && listeAc('takip')} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${takip ?? 0} takip`}>
                <Text style={[styles.takipYazi, { color: c.textMuted }]}>
                  <Text style={[styles.takipSayi, { color: c.text }]}>{takip ?? 0}</Text> takip
                </Text>
              </Pressable>
              {!benim && karsilikli ? (
                <View style={[styles.seniTakip, { backgroundColor: c.kartIc }]}>
                  <Text style={[styles.seniTakipYazi, { color: c.textMuted }]}>Seni takip ediyor</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {benim ? (
            <Pressable
              onPress={() => router.push('/davet' as Href)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.davet, { backgroundColor: c.kart }, pressed && { opacity: 0.8 }]}>
              <Ikon ad="kisiEkle" boyut={20} renk={c.primary} />
              <Text style={[styles.davetYazi, { color: c.text }]}>Arkadaşını davet et</Text>
              <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
            </Pressable>
          ) : null}
          {gruplari.length || benim ? (
            <View style={styles.gruplar}>
              <Text style={[styles.gruplarBaslik, { color: c.textMuted }]}>{`Gruplar · ${gruplari.length}/${GRUP_SINIRI}`}</Text>
              <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {gruplari.map((gr) => (
                  <Pressable
                    key={gr.id}
                    onPress={() => router.push({ pathname: '/grup/[id]', params: { id: gr.id } } as unknown as Href)}
                    accessibilityRole="button"
                    accessibilityLabel={`${gr.ad} grubu${gr.gorunen ? ', görünen etiket' : ''}`}
                    style={[styles.grupKart, { backgroundColor: c.kart, borderColor: gr.gorunen ? c.primary + '66' : 'transparent' }]}>
                    <GrupFoto uri={gr.fotoUrl} etiket={gr.etiket} boyut={32} />
                    <View style={{ maxWidth: 130 }}>
                      <Text style={[styles.grupAd, { color: c.text }]} numberOfLines={1}>
                        {gr.ad}
                      </Text>
                      <Text style={[styles.grupAlt, { color: gr.gorunen ? c.primary : c.textMuted }]} numberOfLines={1}>
                        {`#${gr.etiket} · ${gr.gorunen ? 'Görünen' : ROL_ADI[gr.rol]}`}
                      </Text>
                    </View>
                  </Pressable>
                ))}
                {benim && gruplari.length < GRUP_SINIRI ? (
                  <Pressable onPress={() => router.push('/gruplar' as Href)} accessibilityRole="button" style={[styles.grupKart, { backgroundColor: c.kart, borderColor: c.surfaceAlt, borderStyle: 'dashed' }]}>
                    <View style={[styles.grupArti, { backgroundColor: c.primary + '1F' }]}>
                      <Ikon ad="arti" boyut={18} renk={c.primary} />
                    </View>
                    <Text style={[styles.grupAd, { color: c.text }]}>Gruba katıl</Text>
                  </Pressable>
                ) : null}
              </Animated.ScrollView>
            </View>
          ) : null}

          {!benim && kullanici ? (
            engelli ? (
              <View style={[styles.engel, { backgroundColor: c.kart }]}>
                <Ikon ad="engelle" boyut={18} renk={c.kirmizi} />
                <Text style={[styles.engelYazi, { color: c.text }]}>Bu sürücüyü engelledin.</Text>
                <Pressable onPress={() => engelUygula(false)} hitSlop={8} accessibilityRole="button">
                  <Text style={[styles.engelKaldir, { color: c.primary }]}>Engeli kaldır</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.dugmeler}>
                <Dugme etiket={takipEdiyor ? 'Takiptesin' : 'Takip et'} ikon={takipEdiyor ? 'tik' : 'arti'} tur={takipEdiyor ? 'koyu' : 'dolu'} pasif={takipMesgul} onPress={takipTikla} style={{ flex: 1, height: 48, borderRadius: 24 }} />
                <Dugme etiket="Mesaj" ikon="mesaj" tur="koyu" onPress={mesajGonder} style={{ flex: 1, height: 48, borderRadius: 24 }} />
              </View>
            )
          ) : null}

          {ligSirasi ? (
            <Pressable onPress={() => router.push('/lig' as Href)} accessibilityRole="button" style={[styles.lig, { backgroundColor: '#1E1B12', borderColor: '#3A3320' }]}>
              <Ikon ad="kupa" boyut={21} renk={c.primary} />
              <Text style={[styles.ligYazi, { color: c.text }]}>
                {benim ? 'Haftalık ligde ' : 'Haftalık ligde '}
                <Text style={{ color: c.primary, fontWeight: '800' }}>{`${ligSirasi}. ${benim ? 'sıradasın' : 'sırada'}`}</Text>
              </Text>
              <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
            </Pressable>
          ) : null}

          {benim && listelerHazir ? <TamamlaKarti adimlar={tamamlaAdimlari} /> : null}

          <Bolum baslik="Yol karnesi" style={{ marginTop: 22 }} />
          <View style={styles.karne}>
            {karne.map((k) => (
              <View key={k.etiket} style={[styles.karneKutu, { backgroundColor: c.kart }]}>
                <View style={[styles.karneSimge, { backgroundColor: c.kartIc }]}>
                  {k.ikon === 'selam' ? <ZaferIsareti boyut={20} renk={k.renk} fon={c.kartIc} dolu /> : <Ikon ad={k.ikon} dolu={k.ikon === 'kalkan'} boyut={19} renk={k.renk} />}
                </View>
                <View>
                  <Text style={[styles.karneSayi, { color: c.text }]}>{k.sayi}</Text>
                  <Text style={[styles.karneEtiket, { color: c.textMuted }]}>{k.etiket}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View onLayout={(e) => setSekmeY(e.nativeEvent.layout.y)} style={{ marginTop: 16 }}>
          {sekmeler}
        </View>

        {sekme === 'garaj' ? (
          <View style={styles.garaj}>
            {anaMotor ? <Vitrin m={anaMotor} benim={benim} onAc={() => setSeciliMotor(anaMotor.id)} onDuzenle={() => setForm({ acik: true, motor: anaMotor })} /> : null}
            {motorlar.length > 1 || (benim && motorlar.length > 0) ? (
              <View style={styles.izgara}>
                {motorlar.slice(1).map(motorKarti)}
                {benim ? (
                  <Pressable onPress={() => setForm({ acik: true, motor: null })} accessibilityRole="button" accessibilityLabel="Motor ekle" style={[styles.kare, styles.ekleKare, { width: kare, height: kare * 1.18, borderColor: '#3A3A3A' }]}>
                    <View style={[styles.ekleArti, { backgroundColor: c.primary }]}>
                      <Ikon ad="arti" boyut={26} renk="#111111" />
                    </View>
                    <Text style={[styles.ekleBaslik, { color: c.textMuted }]}>Motor ekle</Text>
                    <Text style={[styles.ekleAlt, { color: c.textMuted }]}>Marka, model ve fotoğraflar</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {!motorlar.length && listelerHazir ? (
              benim ? (
                <Pressable onPress={() => setForm({ acik: true, motor: null })} accessibilityRole="button" style={[styles.ekleGenis, { borderColor: '#3A3A3A' }]}>
                  <View style={[styles.ekleArti, { backgroundColor: c.primary }]}>
                    <Ikon ad="arti" boyut={26} renk="#111111" />
                  </View>
                  <Text style={[styles.ekleBaslik, { color: c.text }]}>İlk motorunu ekle</Text>
                  <Text style={[styles.ekleAlt, { color: c.textMuted }]}>Marka, model ve fotoğraflarıyla profilinin kapağı olsun.</Text>
                </Pressable>
              ) : (
                <BosDurum ikon="garaj" baslik="Garaj boş" metin="Bu sürücü henüz motor eklememiş." />
              )
            ) : null}
          </View>
        ) : (
          <View style={styles.gonderiler}>
            {gonderiler.length ? (
              gonderiler.map((g) => {
                const k = gonderiKategorileri.find((x) => x.id === (g.kategori as KategoriId));
                return (
                  <Pressable key={g.id} onPress={() => router.push({ pathname: '/gonderi/[id]', params: { id: g.id } } as unknown as Href)} accessibilityRole="button" style={[styles.gonderi, { backgroundColor: c.kart }]}>
                    <View style={styles.gonderiUst}>
                      <View style={[styles.gonderiEtiket, { backgroundColor: `${k?.renk ?? '#9A9A9A'}1F` }]}>
                        <Text style={[styles.gonderiEtiketYazi, { color: k?.renk ?? '#9A9A9A' }]}>{k?.kisa ?? 'Gönderi'}</Text>
                      </View>
                      {g.anonim ? <Ikon ad="anonim" boyut={16} renk={c.textMuted} /> : null}
                      <Text style={[styles.gonderiZaman, { color: c.textMuted }]}>{g.zaman.replace(' önce', '')}</Text>
                      {benim ? (
                        <Pressable onPress={() => setGonderiMenu(g)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Gönderi seçenekleri">
                          <Ikon ad="ucNokta" boyut={19} renk="#7A7A7A" />
                        </Pressable>
                      ) : null}
                    </View>
                    <Text style={[styles.gonderiMetin, { color: c.text }]} numberOfLines={3}>{g.metin}</Text>
                    <View style={styles.gonderiAlt}>
                      <ZaferIsareti boyut={16} renk="#9A9A9A" fon={c.kart} dolu />
                      <Text style={[styles.gonderiAltYazi, { color: '#9A9A9A' }]}>{g.selam}</Text>
                      {g.konum && g.konum !== 'Konum belirtilmedi' ? (
                        <>
                          <Ikon ad="konum" boyut={15} renk="#9A9A9A" style={{ marginLeft: 10 }} />
                          <Text style={[styles.gonderiAltYazi, { color: '#9A9A9A', flexShrink: 1 }]} numberOfLines={1}>{g.konum}</Text>
                        </>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })
            ) : listelerHazir ? (
              <BosDurum
                ikon="korna"
                baslik={benim ? 'Henüz gönderin yok' : 'Henüz gönderisi yok'}
                metin={benim ? 'İlk gönderini paylaş: yol durumu, sürüş buluşması ya da bir soru.' : 'Bu sürücü henüz bir şey paylaşmamış.'}
                eylem={benim ? 'Gönderi paylaş' : undefined}
                onEylem={benim ? () => router.push('/yeni-gonderi' as Href) : undefined}
              />
            ) : null}
          </View>
        )}
      </Animated.ScrollView>

      {/* Kaydırınca: küçük başlık ve sabit sekmeler */}
      {ustGorunur ? (
        <View style={[styles.sabitUst, { backgroundColor: c.bg, paddingTop: insets.top }]}>
          <View style={styles.sabitSatir}>
            {!sekmede ? (
              <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Geri">
                <Ikon ad="geriOk" boyut={26} renk={c.text} />
              </Pressable>
            ) : null}
            <View style={[styles.kucukHalka, { borderColor: c.primary }]}>
              <Avatar name={profil.ad} uri={profil.avatarUrl} size={30} />
            </View>
            <Text style={[styles.sabitAd, { color: c.text }]} numberOfLines={1}>{profil.ad}</Text>
            {benim ? (
              <View style={styles.sabitSimgeler}>
                <Pressable onPress={duzenlemeyiAc} hitSlop={8} accessibilityRole="button" accessibilityLabel="Profili düzenle"><Ikon ad="kalem" boyut={22} renk={c.text} /></Pressable>
                <Pressable onPress={() => router.push('/ayarlar' as Href)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Ayarlar"><Ikon ad="ayarlar" boyut={23} renk={c.text} /></Pressable>
                <Pressable onPress={() => router.push('/bildirimler' as Href)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Bildirimler">
                  <Ikon ad="zil" boyut={23} renk={c.text} />
                  {okunmamis ? <View style={[styles.sabitNokta, { backgroundColor: c.danger, borderColor: c.bg }]} /> : null}
                </Pressable>
              </View>
            ) : kullanici ? (
              <Pressable onPress={() => setMenuAcik(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Diğer seçenekler"><Ikon ad="ucNokta" boyut={23} renk={c.text} /></Pressable>
            ) : null}
          </View>
          {sekmeler}
        </View>
      ) : null}

      <MotorSayfasi
        motor={secili}
        ana={!!secili && secili.id === anaMotor?.id}
        sahip={{ ad: profil.ad, avatarUrl: profil.avatarUrl }}
        benim={benim}
        onKapat={() => setSeciliMotor(null)}
        onDuzenle={() => {
          const m = secili;
          setSeciliMotor(null);
          setTimeout(() => setForm({ acik: true, motor: m }), 420);
        }}
      />
      {benim && kullanici ? (
        <MotorFormu gorunur={form.acik} motor={form.motor} motorlar={motorlar} uid={kullanici.id} onKapat={() => setForm({ acik: false, motor: null })} onDegisti={motorlariYenile} />
      ) : null}

      <EylemMenusu
        gorunur={menuAcik}
        onKapat={() => setMenuAcik(false)}
        baslik={profil.kullaniciAdi}
        satirlar={[
          { ikon: 'paylas', ad: 'Profili paylaş', onPress: () => Share.share({ message: `Roteri’de ${profil.ad} (@${profil.kullaniciAdi})` }).catch(() => {}) },
          { ikon: takipEdiyor ? 'kapatDaire' : 'zil', ad: takipEdiyor ? 'Takibi bırak' : 'Paylaşınca haber ver', onPress: takipTikla },
          { ikon: 'bayrak', ad: 'Şikâyet et', tehlikeli: true, onPress: () => setSikayetAcik(true) },
          { ikon: 'engelle', ad: engelli ? 'Engeli kaldır' : 'Engelle', tehlikeli: true, onPress: () => (engelli ? engelUygula(false) : setEngelOnay(true)) },
        ]}
      />
      <OnayKutusu
        gorunur={engelOnay}
        ikon="engelle"
        tehlikeli
        baslik={`${profil.kullaniciAdi} engellensin mi?`}
        mesaj="Gönderilerini ve mesajlarını görmezsin. Engeli Ayarlar › Engellenen sürücüler’den kaldırabilirsin."
        onayEtiketi="Engelle"
        onOnay={() => engelUygula(true)}
        onKapat={() => setEngelOnay(false)}
      />
      {!benim && kullanici ? (
        <SikayetSayfasi
          gorunur={sikayetAcik}
          baslik="Profili şikâyet et"
          nedenler={PROFIL_NEDENLERI}
          onGonder={(neden, not) => profilSikayet(kullanici.id, id, neden, not)}
          engelle={engelli ? undefined : { ad: profil.kullaniciAdi, uygula: async () => { const ok = await engelle(kullanici.id, id, true); if (ok) setEngelli(true); return ok; } }}
          onKapat={() => setSikayetAcik(false)}
        />
      ) : null}
      <EylemMenusu
        gorunur={fotoMenu}
        onKapat={() => setFotoMenu(false)}
        baslik="Profil fotoğrafı"
        satirlar={[
          { ikon: 'goz', ad: 'Fotoğrafı görüntüle', onPress: () => setFotoTam(true) },
          { ikon: 'kamera', ad: 'Fotoğrafı değiştir', onPress: avatarDegistir },
          { ikon: 'cop', ad: 'Fotoğrafı kaldır', tehlikeli: true, onPress: () => setFotoKaldir(true) },
        ]}
      />
      <OnayKutusu
        gorunur={fotoKaldir}
        ikon="cop"
        tehlikeli
        baslik="Fotoğrafı kaldır"
        mesaj="Profil fotoğrafın kaldırılacak; yerine adının baş harfi görünecek."
        onayEtiketi="Kaldır"
        onOnay={fotoyuKaldir}
        onKapat={() => setFotoKaldir(false)}
      />
      {profil.avatarUrl ? (
        <FotoGoruntuleyici
          adresler={[profil.avatarUrl]}
          baslangic={fotoTam ? 0 : null}
          sahip={{ ad: profil.ad, avatarUrl: profil.avatarUrl, alt: `@${profil.kullaniciAdi}` }}
          onKapat={() => setFotoTam(false)}
        />
      ) : null}
      <EylemMenusu
        gorunur={!!gonderiMenu}
        onKapat={() => setGonderiMenu(null)}
        baslik="Gönderin"
        satirlar={gonderiMenu ? [{ ikon: 'sil', ad: 'Gönderiyi sil', tehlikeli: true, onPress: () => setSilinecek(gonderiMenu) }] : []}
      />
      <OnayKutusu
        gorunur={!!silinecek}
        ikon="sil"
        tehlikeli
        baslik="Gönderiyi sil"
        mesaj="Bu gönderi, yorumları ve varsa sürüş grubu kalıcı olarak silinecek. Bu işlem geri alınamaz."
        onayEtiketi="Sil"
        onOnay={gonderiyiSil}
        onKapat={() => setSilinecek(null)}
      />

      {/* Profili düzenle */}
      <AltSayfa
        gorunur={duzenle}
        onKapat={() => setDuzenle(false)}
        baslik={sehirAcik ? 'Şehrin' : 'Profili düzenle'}
        kapatSimgesi={!sehirAcik}
        sag={sehirAcik ? (
          <Pressable onPress={() => setSehirAcik(false)} hitSlop={10} accessibilityRole="button"><Text style={{ color: c.primary, fontWeight: '700', fontSize: 14.5 }}>Bitti</Text></Pressable>
        ) : undefined}
        altBilgi={sehirAcik ? undefined : <Dugme etiket="Kaydet" boy="buyuk" onPress={kaydet} yukleniyor={kaydediyor} />}>
        {sehirAcik ? (
          <View>
            <View style={[styles.sehirAra, { backgroundColor: c.kartIc }]}>
              <Ikon ad="ara" boyut={18} renk={c.textMuted} />
              <TextInput value={sehirAra} onChangeText={setSehirAra} placeholder="Şehir ara" placeholderTextColor="#7A7A7A" style={[styles.sehirAraGirdi, { color: c.text }]} />
            </View>
            {sehirListesi.map((s) => (
              <Pressable key={s.id} onPress={() => { setSehirId(s.id); setSehirAcik(false); }} accessibilityRole="button" style={[styles.sehirSatir, { borderBottomColor: c.surfaceAlt }]}>
                <Text style={[styles.sehirYazi, { color: c.text }]}>{s.ad}</Text>
                {s.id === sehirId ? <Ikon ad="tik" boyut={18} renk={c.primary} /> : null}
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Pressable onPress={avatarDegistir} accessibilityRole="button" style={[styles.fotoSatir, { backgroundColor: c.kartIc }]}>
              <Avatar name={profil.ad} uri={profil.avatarUrl} size={44} />
              <Text style={[styles.fotoYazi, { color: c.text }]}>Profil fotoğrafını değiştir</Text>
              <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
            </Pressable>
            <EtiketliAlan etiket="Görünen ad" value={ad} onChangeText={setAd} placeholder={profil.kullaniciAdi} maxLength={40} style={{ backgroundColor: c.kartIc }} />
            <EtiketliAlan etiket={`Hakkında · ${bio.length}/160`} value={bio} onChangeText={setBio} placeholder="Hafta sonları Şile – Ağva, hafta içi şehir içi." maxLength={160} multiline style={{ backgroundColor: c.kartIc }} />
            <Pressable onPress={() => setSehirAcik(true)} accessibilityRole="button" style={[styles.sehirSec, { backgroundColor: c.kartIc }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sehirSecEtiket, { color: c.textMuted }]}>Şehir</Text>
                <Text style={[styles.sehirSecDeger, { color: sehirId ? c.text : '#6A6A6A' }]}>{sehirler.find((s) => s.id === sehirId)?.ad ?? (sehirId ? profil.sehir : null) ?? 'Şehir seç'}</Text>
              </View>
              <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
            </Pressable>
          </View>
        )}
      </AltSayfa>
    </View>
  );
}

/** Ana motor vitrini: büyük fotoğraf, cam “★ Ana motor” etiketi, lakap ve model, yıl ve km; fotoğraflar kaydırılarak gezilir. */
function Vitrin({ m, benim, onAc, onDuzenle }: { m: GarajMotor; benim: boolean; onAc: () => void; onDuzenle: () => void }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const en = width - 32;
  const [aktif, setAktif] = useState(0);
  const liste = useRef<FlatList<string>>(null);
  const fotolar = m.fotolar.map((f) => f.url);
  const km = kmYazi(m.km);
  return (
    <View style={[styles.vitrin, { backgroundColor: c.kart }]}>
      {fotolar.length ? (
        <FlatList
          ref={liste}
          data={fotolar}
          horizontal
          pagingEnabled
          keyExtractor={(u) => u}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setAktif(Math.round(e.nativeEvent.contentOffset.x / en))}
          renderItem={({ item }) => (
            <Pressable onPress={onAc} accessibilityRole="button" accessibilityLabel={`${m.marka} ${m.model}`}>
              <Image source={{ uri: item }} style={{ width: en, height: 300 }} contentFit="cover" transition={150} />
            </Pressable>
          )}
        />
      ) : (
        <Pressable onPress={onAc} style={styles.vitrinBos} accessibilityRole="button">
          <Ikon ad="motor" boyut={64} renk="#3A3A3A" />
        </Pressable>
      )}
      <Perde renk="#0E0E0E" />
      <View style={styles.vitrinUst} pointerEvents="box-none">
        <View style={styles.camHap}>
          <Ikon ad="yildiz" boyut={14} renk={c.primary} />
          <Text style={styles.camHapYazi}>Ana motor</Text>
        </View>
        {benim ? (
          <Pressable onPress={onDuzenle} hitSlop={8} accessibilityRole="button" accessibilityLabel="Motoru düzenle" style={styles.cam}>
            <Ikon ad="ucNokta" boyut={20} renk="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.vitrinAlt} pointerEvents="none">
        {m.lakap ? <Text style={[styles.vitrinLakap, { color: c.primary }]}>{`“${m.lakap.toLocaleUpperCase('tr')}”`}</Text> : null}
        <Text style={styles.vitrinModel} numberOfLines={1}>{`${m.marka} ${m.model}`}</Text>
        <View style={styles.vitrinCipler}>
          {m.yil ? (
            <View style={styles.camCip}>
              <Ikon ad="takvim" boyut={14} renk="#FFFFFF" />
              <Text style={styles.camCipYazi}>{m.yil}</Text>
            </View>
          ) : null}
          {km ? (
            <View style={styles.camCip}>
              <Ikon ad="hiz" boyut={14} renk="#FFFFFF" />
              <Text style={styles.camCipYazi}>{km}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {fotolar.length > 1 ? (
        <View style={styles.noktalar} pointerEvents="none">
          {fotolar.map((u, i) => (
            <View key={u} style={[styles.nokta, i === aktif ? { width: 18, backgroundColor: c.primary } : { backgroundColor: 'rgba(255,255,255,0.55)' }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  durum: { flex: 1 },
  kapakBos: { alignItems: 'center', justifyContent: 'center' },
  kapakUst: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  camSatir: { flexDirection: 'row', gap: 10 },
  cam: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.42)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  camNokta: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5A4F' },
  camHap: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', maxWidth: 200 },
  camHapYazi: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  kimlik: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, paddingHorizontal: 18, marginTop: -64 },
  halka: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  davet: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 16, paddingHorizontal: 14, marginTop: 14 },
  davetYazi: { flex: 1, fontSize: 14.5, fontWeight: '700' },
  gruplar: { marginTop: 14, gap: 8 },
  gruplarBaslik: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  grupKart: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, borderRadius: 14, borderWidth: 1 },
  grupAd: { fontSize: 13.5, fontWeight: '700' },
  grupAlt: { fontSize: 11.5, fontWeight: '700', marginTop: 1 },
  grupArti: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ligRozet: { position: 'absolute', bottom: -8, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, height: 22, borderRadius: 11, borderWidth: 2 },
  ligRozetYazi: { color: '#111111', fontSize: 12, fontWeight: '800' },
  kimlikYazi: { flex: 1, paddingBottom: 8 },
  ad: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  kullanici: { fontSize: 15, marginTop: 1 },
  govde: { paddingHorizontal: 18 },
  bio: { fontSize: 16, lineHeight: 22, marginTop: 16 },
  takipSatir: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6, flexWrap: 'wrap' },
  takipYazi: { fontSize: 15 },
  takipSayi: { fontWeight: '800' },
  seniTakip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  seniTakipYazi: { fontSize: 12, fontWeight: '700' },
  dugmeler: { flexDirection: 'row', gap: 10, marginTop: 16 },
  engel: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, padding: 14, borderRadius: 16 },
  engelYazi: { flex: 1, fontSize: 14.5 },
  engelKaldir: { fontSize: 14, fontWeight: '700' },
  lig: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingHorizontal: 16, height: 54, borderRadius: 18, borderWidth: 1 },
  ligYazi: { flex: 1, fontSize: 15.5 },
  tamamla: { marginTop: 14, borderRadius: 18, overflow: 'hidden' },
  tamamlaUst: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 52 },
  tamamlaBaslik: { fontSize: 14.5, fontWeight: '700' },
  cubuk: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  cubukDolu: { height: 6, borderRadius: 3 },
  tamamlaSag: { fontSize: 13.5, fontWeight: '700' },
  tamamlaSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 48, borderTopWidth: 1 },
  tamamlaYazi: { flex: 1, fontSize: 14.5 },
  karne: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  karneKutu: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 12, height: 72, borderRadius: 18, paddingHorizontal: 14 },
  karneSimge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  karneSayi: { fontSize: 21, fontWeight: '800' },
  karneEtiket: { fontSize: 12.5, marginTop: 1 },
  garaj: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  vitrin: { height: 300, borderRadius: 22, overflow: 'hidden' },
  vitrinBos: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  vitrinUst: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vitrinAlt: { position: 'absolute', left: 18, right: 18, bottom: 16 },
  vitrinLakap: { fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  vitrinModel: { color: '#FFFFFF', fontSize: 27, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  vitrinCipler: { flexDirection: 'row', gap: 8, marginTop: 10 },
  camCip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  camCipYazi: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  noktalar: { position: 'absolute', right: 18, bottom: 24, flexDirection: 'row', gap: 5 },
  nokta: { width: 7, height: 7, borderRadius: 4 },
  izgara: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kare: { borderRadius: 20, overflow: 'hidden' },
  kareBos: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  kareMenu: { position: 'absolute', top: 10, right: 10, width: 34, height: 34, borderRadius: 17 },
  kareYazi: { position: 'absolute', left: 14, right: 14, bottom: 14 },
  kareMarka: { color: '#D5D5D5', fontSize: 13 },
  kareModel: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 1 },
  kareAlt: { color: '#BDBDBD', fontSize: 12.5, marginTop: 3 },
  ekleKare: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  ekleArti: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  ekleBaslik: { fontSize: 16, fontWeight: '700' },
  ekleAlt: { fontSize: 12.5, textAlign: 'center', marginTop: 4, lineHeight: 17 },
  ekleGenis: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 22, alignItems: 'center', paddingVertical: 30, paddingHorizontal: 30 },
  gonderiler: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  gonderi: { borderRadius: 18, padding: 14 },
  gonderiUst: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gonderiEtiket: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  gonderiEtiketYazi: { fontSize: 12, fontWeight: '700' },
  gonderiZaman: { flex: 1, fontSize: 12.5, textAlign: 'right' },
  gonderiMetin: { fontSize: 15, lineHeight: 21, marginTop: 9 },
  gonderiAlt: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  gonderiAltYazi: { fontSize: 13, fontWeight: '600' },
  sabitUst: { position: 'absolute', left: 0, right: 0, top: 0 },
  sabitSatir: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, paddingHorizontal: 16 },
  kucukHalka: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  sabitAd: { flex: 1, fontSize: 18, fontWeight: '800' },
  sabitSimgeler: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  sabitNokta: { position: 'absolute', right: 1, top: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  sehirAra: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, borderRadius: 14, paddingHorizontal: 14, marginBottom: 6 },
  sehirAraGirdi: { flex: 1, fontSize: 15, padding: 0 },
  sehirSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48, borderBottomWidth: 1 },
  sehirYazi: { fontSize: 15.5 },
  fotoSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 10 },
  fotoYazi: { flex: 1, fontSize: 15, fontWeight: '600' },
  sehirSec: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 15, paddingTop: 9, paddingBottom: 9 },
  sehirSecEtiket: { fontSize: 12, fontWeight: '500' },
  sehirSecDeger: { fontSize: 16, marginTop: 2 },
});
