import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AltSayfa, Anahtar, EkranBasligi, EylemMenusu } from '@/components/ekran';
import { EtiketOnerileri, useEtiketleme, type EtiketAdayi } from '@/components/etiket-onerisi';
import { LinkDugmesi, LinkFormu } from '@/components/gonderi-linki';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { KonumHaritasi } from '@/components/konum-haritasi';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SaatCarki } from '@/components/saat-carki';
import { Avatar } from '@/components/ui/avatar';
import { VideoKapagi, VideoOynatici } from '@/components/video';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { Dugme, Secmeli } from '@/components/yol-ui';
import { gonderiKategorileri, kategoriRenkleri, type KategoriId } from '@/demo/akis';
import { MAKS_FOTO, useAkis, type AkisGonderisi, type YolcuTuru } from '@/lib/akis';
import { planDuzenlenebilir } from '@/lib/duzenleme';
import type { GonderiLinki } from '@/lib/gonderi-link';
import { mevcutKonum, yerAdindanKonum } from '@/lib/konum';
import { suz } from '@/lib/moderasyon/uygula';
import { useOturum } from '@/lib/oturum';
import { motorlariGetir, useBenimAvatarim } from '@/lib/profil';
import { supabase } from '@/lib/supabase';
import { hafifTitresim } from '@/lib/titresim';
import { UYARI_TURLERI, type UyariTuru } from '@/lib/uyari';
import { MAKS_VIDEO_SN, videoHakkiVar, videoluKategori, videoSec, type HazirVideo } from '@/lib/video';
import { useYetkili } from '@/lib/yonetim-takip';
import { useTema, useTheme } from '@/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const LOGO = require('../../assets/images/roteri-avatar.png');
const MAKS = 280;
const KIMSE: EtiketAdayi[] = [];
const SIRA: KategoriId[] = ['geyik', 'uyari', 'surus', 'yolcu', 'teknik'];
const KATEGORI_SIMGE: Record<KategoriId, IkonAdi | 'yolcu'> = { geyik: 'sohbet', uyari: 'uyari', surus: 'motor', yolcu: 'yolcu', teknik: 'garaj' };
const ACIKLAMA: Record<KategoriId, string> = {
  geyik: 'Muhabbet, paylaşım, derdini anlatma; motor üzerine rahat sohbet.',
  uyari: 'Tehlike, kaza, radar, yol çalışması: herkesin bilmesi gerekenler.',
  surus: 'Buluşma kur; haritada görünür, katılmak isteyenler istek gönderir.',
  yolcu: 'Arkana artçı al ya da bir sürüşte artçı ol; onaylarsan sohbet açılır.',
  teknik: 'Bakım, arıza, aksesuar; deneyimli sürücüler yanıtlar.',
};
const YER_TUTUCU: Record<KategoriId, string> = {
  geyik: 'Aklında ne var?',
  uyari: 'Yolda ne var? Ör. Köprü çıkışında radar var.',
  surus: 'Nereye, nasıl bir sürüş? Ör. Şile’ye kahvaltıya, sakin tempo.',
  yolcu: 'Nereden nereye? Ör. Ümraniye’den Şile’ye, arkam boş.',
  teknik: 'Sorunu ya da sorunu yaz. Ör. Zincir kaç km’de bir yağlanmalı?',
};
const UYARI_OMUR: Record<UyariTuru, string> = { polis: '6 sa haritada', kaza: '3 sa haritada', yol_calismasi: '2 gün haritada' };

const GUN_KISA = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
const GUN_UZUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const iki = (n: number) => String(n).padStart(2, '0');
const tarihKur = (gun: number, saat: number, dakika: number) => {
  const d = new Date();
  d.setDate(d.getDate() + gun);
  d.setHours(saat, dakika, 0, 0);
  return d;
};
const gunBasi = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const dakikaNo = (iso: string | Date) => Math.floor(new Date(iso).getTime() / 60_000);
const gunKisa = (gun: number) => (gun === 0 ? 'BUGÜN' : gun === 1 ? 'YARIN' : GUN_KISA[tarihKur(gun, 0, 0).getDay()]);
const tarihUzun = (d: Date) => `${GUN_UZUN[d.getDay()]}, ${d.getDate()} ${AYLAR[d.getMonth()]}`;
/** "3 sa 40 dk sonra", "1 gün 10 sa sonra". */
function kalanUzun(d: Date): string {
  const dk = Math.round((d.getTime() - Date.now()) / 60000);
  if (dk <= 0) return 'geçti';
  const g = Math.floor(dk / 1440);
  const s = Math.floor((dk % 1440) / 60);
  const m = dk % 60;
  if (g) return `${g} gün${s ? ` ${s} sa` : ''} sonra`;
  if (s) return `${s} sa${m ? ` ${m} dk` : ''} sonra`;
  return `${m} dk sonra`;
}
/** Hızlı saatler: gün farkı, saat ve dakika. */
const HIZLI: { ad: string; hesapla: () => { gun: number; saat: number; dakika: number } }[] = [
  { ad: 'Bu akşam 19:00', hesapla: () => ({ gun: new Date().getHours() >= 18 ? 1 : 0, saat: 19, dakika: 0 }) },
  {
    ad: '1 saat sonra',
    hesapla: () => {
      const d = new Date(Date.now() + 60 * 60_000);
      const dk = Math.ceil(d.getMinutes() / 5) * 5;
      if (dk === 60) d.setHours(d.getHours() + 1, 0);
      else d.setMinutes(dk);
      return { gun: d.getDate() === new Date().getDate() ? 0 : 1, saat: d.getHours(), dakika: d.getMinutes() };
    },
  },
  { ad: 'Yarın 09:00', hesapla: () => ({ gun: 1, saat: 9, dakika: 0 }) },
];
const GUN_ICI: { ad: string; saat: number; dakika: number }[] = [
  { ad: 'Sabah 09:30', saat: 9, dakika: 30 },
  { ad: 'Öğlen 13:00', saat: 13, dakika: 0 },
  { ad: 'Akşam 19:00', saat: 19, dakika: 0 },
];

/** Kart başlığı ve sağında küçük etiket ("Zorunlu", "İsteğe bağlı"). */
function KartBasligi({ baslik, etiket, vurgu }: { baslik: string; etiket?: string; vurgu?: boolean }) {
  const c = useTheme();
  return (
    <View style={styles.kartBaslik}>
      <Text style={[styles.kartBaslikYazi, { color: c.text }]}>{baslik}</Text>
      {etiket ? (
        <View style={[styles.kucukEtiket, { backgroundColor: vurgu ? `${c.primary}1F` : c.kartIc }]}>
          <Text style={[styles.kucukEtiketYazi, { color: vurgu ? c.primary : c.textMuted }]}>{etiket}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Yeni gönderi ya da (`?duzenle=KİMLİK` ile) kendi gönderini düzenleme ekranı. */
export default function YeniGonderi() {
  const c = useTheme();
  const router = useRouter();
  const { duzenle } = useLocalSearchParams<{ duzenle?: string }>();
  const { gonderiler, gonderiGetir } = useAkis();
  const asil = duzenle ? gonderiler.find((g) => g.id === duzenle) : undefined;
  const eksik = !!duzenle && !asil;
  useEffect(() => {
    if (!eksik || !duzenle) return;
    let iptal = false;
    gonderiGetir(duzenle)
      .catch(() => false)
      .then((bulundu) => {
        if (iptal || bulundu) return;
        Alert.alert('Gönderi bulunamadı', 'Gönderi silinmiş olabilir.');
        router.back();
      });
    return () => {
      iptal = true;
    };
  }, [eksik, duzenle, gonderiGetir, router]);
  if (eksik) {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg, justifyContent: 'center' }]}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }
  return <GonderiFormu duzenlenen={asil} />;
}

/** Gönderi paylaş: önce tür, sonra yazı; türe özel ayarlar tek kartta, konum küçük haritayla. Düzenlemede tür ve fotoğraf değişmez. */
function GonderiFormu({ duzenlenen }: { duzenlenen?: AkisGonderisi }) {
  const c = useTheme();
  const { koyu } = useTema();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ekle, gonderiDuzenle } = useAkis();
  const { kullanici } = useOturum();
  const benimAvatar = useBenimAvatarim(kullanici?.id);
  const { kategori: kategoriParam } = useLocalSearchParams<{ kategori?: string }>();

  // Düzenlemede ekran açıldığı andaki hâl esas alınır; arkada akış yenilense de form değişmez.
  const [asil] = useState(duzenlenen);
  const [planAcik] = useState(() => !!duzenlenen && planDuzenlenebilir(duzenlenen));
  const [ilkZaman] = useState(() => (planAcik ? new Date(duzenlenen!.baslangic!) : null));
  const [anonim, setAnonim] = useState(!!asil?.anonim);
  // Roteri olarak paylaş: satırı yalnız yönetim ekibi görür, yetkiyi ayrıca sunucu denetler.
  const yetkili = useYetkili();
  const [resmiSecili, setResmiSecili] = useState(false);
  const [onayAcik, setOnayAcik] = useState(false);
  const [kategori, setKategori] = useState<KategoriId>(() => asil?.kategori ?? (SIRA.includes(kategoriParam as KategoriId) ? (kategoriParam as KategoriId) : 'geyik'));
  const [uyariTuru, setUyariTuru] = useState<UyariTuru | null>(null);
  const [yolcuTuru, setYolcuTuru] = useState<YolcuTuru | null>(null);
  const [konum, setKonum] = useState(planAcik ? asil!.konum : '');
  const [metin, setMetin] = useState(asil?.metin ?? '');
  const [fotoUriler, setFotoUriler] = useState<string[]>([]);
  const [video, setVideo] = useState<HazirVideo | null>(null);
  const [videoHazirlaniyor, setVideoHazirlaniyor] = useState(false);
  const [videoMenusu, setVideoMenusu] = useState(false);
  const [link, setLink] = useState<GonderiLinki | null>(asil?.link ?? null);
  const [linkAcik, setLinkAcik] = useState(false);
  const [videoAcik, setVideoAcik] = useState(false);
  const [nokta, setNokta] = useState<{ lat: number; lng: number; sehir?: string } | null>(() =>
    planAcik && asil!.enlem != null && asil!.boylam != null ? { lat: asil!.enlem, lng: asil!.boylam, sehir: asil!.sehir } : null,
  );
  const [mesgul, setMesgul] = useState(false);
  const [planli, setPlanli] = useState(planAcik);
  const [gun, setGun] = useState(() => (ilkZaman ? Math.max(0, Math.round((gunBasi(ilkZaman) - gunBasi(new Date())) / 86_400_000)) : 0));
  const [saat, setSaat] = useState(ilkZaman?.getHours() ?? 19);
  const [dakika, setDakika] = useState(ilkZaman?.getMinutes() ?? 0);
  const [hizliSecili, setHizliSecili] = useState<string | null>(null);
  const [uyari, setUyari] = useState<string | null>(null);
  const [haritaAcik, setHaritaAcik] = useState(false);
  const [zamanAcik, setZamanAcik] = useState(false);
  const [gecici, setGecici] = useState({ gun: 0, saat: 19, dakika: 0 });
  const [motor, setMotor] = useState('');

  useEffect(() => {
    if (!supabase || !kullanici) return;
    motorlariGetir(kullanici.id)
      .then((l) => l[0] && setMotor(`${l[0].marka} ${l[0].model}`))
      .catch(() => {});
  }, [kullanici]);

  const surus = kategori === 'surus';
  const yolcu = kategori === 'yolcu';
  const zamanli = surus || yolcu;
  const yolUyarisi = kategori === 'uyari';
  const renk = kategoriRenkleri[kategori];
  const baslangic = useMemo(() => tarihKur(gun, saat, dakika), [gun, saat, dakika]);
  const saatDegisti = !!ilkZaman && dakikaNo(baslangic) !== dakikaNo(ilkZaman);
  const yerDegisti = planAcik && !!nokta && (nokta.lat !== asil?.enlem || nokta.lng !== asil?.boylam);
  const degisti = !asil || metin.trim() !== asil.metin || saatDegisti || yerDegisti;
  const zamanGecerli = (!!ilkZaman && !saatDegisti) || baslangic.getTime() > Date.now() + 10 * 60_000;
  const planliEksik = zamanli && planli && !zamanGecerli;
  const konumZorunlu = asil ? planAcik : surus || yolUyarisi || yolcu;
  const konumEksik = konumZorunlu && !nokta;
  const anonimOlur = !zamanli;
  // Sürüş ve artçı ilanını gerçek bir kişi yönetir (istekler, grup sohbeti); Roteri adıyla açılmaz.
  const resmiOlur = yetkili && !asil && !zamanli;
  const resmi = asil ? !!asil.resmi : resmiOlur && resmiSecili;
  const gizli = anonim && anonimOlur && !resmi;
  const videoUygun = videoluKategori(kategori);
  const medyaYok = !fotoUriler.length && !video && !videoHazirlaniyor;
  const videoFazla = !!video && !videoUygun;
  const hazir = metin.trim().length > 0 && !videoHazirlaniyor && !videoFazla && !planliEksik && !konumEksik && (asil ? degisti : (!yolUyarisi || !!uyariTuru) && (!yolcu || !!yolcuTuru));
  const videoEksik = videoHazirlaniyor ? 'Video hazırlanıyor.' : videoFazla ? 'Video yalnızca Sohbet ve Teknik gönderilerine eklenir. Videoyu kaldır ya da türü değiştir.' : '';
  const eksik = videoEksik
    ? videoEksik
    : !metin.trim()
    ? 'Bir şeyler yaz.'
    : !asil && yolUyarisi && !uyariTuru
      ? 'Uyarının türünü seç.'
      : !asil && yolcu && !yolcuTuru
        ? 'İlan türünü seç.'
        : planliEksik
          ? 'Saat en az 10 dakika sonrası olmalı.'
          : konumEksik
            ? yolUyarisi ? 'Uyarı için konumu seç.' : yolcu ? 'İlan için buluşma konumunu seç.' : 'Sürüş için buluşma konumunu seç.'
            : saatDegisti || yerDegisti
              ? 'Yeni plan, istek gönderenlere bildirilir.'
              : '';

  // Anonim ve resmî gönderide etiketleme kapalıdır.
  const metinGirdi = useRef<ComponentRef<typeof TextInput>>(null);
  const etiketleme = useEtiketleme({ metin, metinDegis: setMetin, yakindakiler: KIMSE, ara: true, kapali: gizli || resmi, benId: kullanici?.id, girdi: metinGirdi });

  const zamanUygula = (z: { gun: number; saat: number; dakika: number }, ad?: string) => {
    hafifTitresim();
    setGun(Math.min(5, z.gun));
    setSaat(z.saat);
    setDakika(z.dakika);
    setHizliSecili(ad ?? null);
  };
  const konumumuAl = async () => {
    setUyari(null);
    const k = await mevcutKonum();
    if (!k) return setUyari('Konum izni verilmedi. Haritadan seçebilirsin.');
    setKonum(k.yer);
    setNokta({ lat: k.lat, lng: k.lng, sehir: k.sehir });
  };
  const fotoSec = async () => {
    const kalan = MAKS_FOTO - fotoUriler.length;
    if (kalan <= 0) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: kalan });
    if (r.canceled) return;
    setFotoUriler((o) => [...o, ...r.assets.map((a) => a.uri).filter((u) => !o.includes(u))].slice(0, MAKS_FOTO));
  };
  const videoAl = async (kaynak: 'galeri' | 'kamera') => {
    setVideoHazirlaniyor(true);
    const v = (await videoHakkiVar()) ? await videoSec(kaynak) : null;
    setVideoHazirlaniyor(false);
    if (v) setVideo(v);
  };
  const paylas = async (onaylandi = false) => {
    if (!hazir || mesgul) return;
    const temiz = suz(metin, gizli ? 'notDuvari' : 'forum');
    if (temiz === null) return;
    // Giden bildirim geri alınamaz: herkese gitmeden önce bir kez sorulur.
    if (resmi && !asil && !onaylandi) return setOnayAcik(true);
    setMesgul(true);
    if (asil) {
      const tamam = await gonderiDuzenle(asil.id, {
        metin: temiz,
        baslangic: saatDegisti ? baslangic.toISOString() : undefined,
        ...(yerDegisti && nokta ? { konum: konum.trim() || 'Buluşma noktası', enlem: nokta.lat, boylam: nokta.lng, sehir: nokta.sehir } : null),
      });
      setMesgul(false);
      if (tamam) {
        hafifTitresim();
        router.back();
      }
      return;
    }
    const n = nokta ?? (konum.trim() ? await yerAdindanKonum(konum.trim()) : null);
    const tamam = await ekle({
      anonim: gizli,
      resmi,
      kategori,
      konum,
      metin: temiz,
      surusTuru: zamanli ? (planli ? 'planli' : 'anlik') : undefined,
      baslangic: zamanli ? (planli ? baslangic.toISOString() : new Date().toISOString()) : undefined,
      yolcuTuru: yolcu ? (yolcuTuru ?? undefined) : undefined,
      uyariTuru: yolUyarisi ? (uyariTuru ?? undefined) : undefined,
      // Kimin paylaştığı görünmeyen gönderide link kapalıdır (reklam ve dolandırıcılık).
      link: gizli ? undefined : (link ?? undefined),
      fotoUriler,
      video: video ?? undefined,
      enlem: n?.lat,
      boylam: n?.lng,
      sehir: n?.sehir,
    });
    setMesgul(false);
    // Paylaşılamadıysa yazı ve seçilenler kaybolmasın diye ekranda kalınır.
    if (tamam) router.back();
  };
  const zamanAc = () => {
    setGecici({ gun, saat, dakika });
    setZamanAcik(true);
  };
  const geciciTarih = tarihKur(gecici.gun, gecici.saat, gecici.dakika);
  const geciciGecerli = geciciTarih.getTime() > Date.now() + 10 * 60_000;

  const zamanKarti = (
    <>
      {asil ? null : (
        <Secmeli
          secenekler={[
            { id: 'simdi', ad: 'Şimdi' },
            { id: 'planli', ad: yolcu ? 'İleri bir saat' : 'Planlı' },
          ]}
          deger={planli ? 'planli' : 'simdi'}
          onDegis={(d) => setPlanli(d === 'planli')}
          renk={renk}
        />
      )}
      {planli ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hizlilar}>
            {HIZLI.map((h) => {
              const on = hizliSecili === h.ad;
              return (
                <Pressable key={h.ad} onPress={() => zamanUygula(h.hesapla(), h.ad)} accessibilityRole="button" style={[styles.hizli, on ? { backgroundColor: `${renk}1F`, borderColor: renk } : { backgroundColor: c.kartIc, borderColor: 'transparent' }]}>
                  {on ? <Ikon ad="tik" boyut={14} renk={renk} /> : null}
                  <Text style={[styles.hizliYazi, { color: on ? renk : c.text }]}>{h.ad}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={[styles.bilet, { backgroundColor: c.kartIc }]}>
            <View style={styles.biletSol}>
              <Text style={[styles.biletGun, { color: renk }]}>{gunKisa(gun)}</Text>
              <Text style={[styles.biletSaat, { color: c.text }]}>{`${iki(saat)}:${iki(dakika)}`}</Text>
            </View>
            <View style={[styles.biletAyrac, { backgroundColor: '#333333' }]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.biletTarih, { color: c.text }]} numberOfLines={1}>{tarihUzun(baslangic)}</Text>
              <Text style={[styles.biletKalan, { color: zamanGecerli ? c.textMuted : c.kirmizi }]}>{zamanGecerli ? kalanUzun(baslangic) : 'En az 10 dk sonrası olmalı'}</Text>
            </View>
            <Dugme etiket="Değiştir" ikon="takvimSaat" tur="koyu" boy="kucuk" onPress={zamanAc} />
          </View>
        </>
      ) : null}
    </>
  );

  return (
    <KeyboardAvoidingView style={[styles.ekran, { backgroundColor: c.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <EkranBasligi baslik={asil ? 'Gönderiyi düzenle' : 'Yeni gönderi'} tur="kucuk" kapat style={Platform.OS === 'ios' ? { paddingTop: 10 } : undefined} />
      <ScrollView contentContainerStyle={styles.icerik} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
        {asil ? (
          <Text style={[styles.aciklama, { color: c.textMuted }]}>{planAcik ? 'Yazıyı, saati ve buluşma yerini değiştirebilirsin.' : 'Yalnızca yazı değiştirilebilir.'}</Text>
        ) : (
          <>
            {/* Tür: beş eşit kare */}
            <View style={styles.turler}>
              {SIRA.map((id) => {
                const k = gonderiKategorileri.find((x) => x.id === id)!;
                const on = kategori === id;
                const r = on ? k.renk : c.textMuted;
                const simge = KATEGORI_SIMGE[id];
                return (
                  <Pressable
                    key={id}
                    onPress={() => {
                      hafifTitresim();
                      setKategori(id);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={k.ad}
                    style={[styles.tur, on ? { backgroundColor: `${k.renk}1A`, borderColor: k.renk } : { backgroundColor: c.kart, borderColor: 'transparent' }]}>
                    {simge === 'yolcu' ? <YolcuIsareti tur="al" boyut={20} renk={r} /> : <Ikon ad={simge} boyut={20} renk={r} />}
                    <Text style={[styles.turYazi, { color: on ? k.renk : c.textMuted, fontWeight: on ? '700' : '600' }]} numberOfLines={1}>{k.kisa}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.aciklama, { color: c.textMuted }]}>{ACIKLAMA[kategori]}</Text>
          </>
        )}

        {resmiOlur ? (
          <View style={[styles.resmi, resmi ? { backgroundColor: `${c.primary}1A`, borderColor: c.primary } : { backgroundColor: c.kart, borderColor: 'transparent' }]}>
            <Image source={LOGO} style={styles.resmiLogo} contentFit="cover" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.ad, { color: c.text }]}>Roteri olarak paylaş</Text>
              <Text style={[styles.motor, { color: resmi ? c.primary : c.textMuted }]}>{resmi ? 'Bütün üyelere bildirim gider' : 'Yalnızca yönetim ekibi görür'}</Text>
            </View>
            <Anahtar deger={resmi} onDegis={setResmiSecili} etiket="Roteri olarak paylaş" />
          </View>
        ) : null}

        {/* Yazı kartı */}
        <View style={[styles.kart, { backgroundColor: c.kart }]}>
          <View style={styles.kimlik}>
            <Avatar name={kullanici?.ad ?? 'Ben'} uri={benimAvatar} size={36} anonim={gizli} resmi={resmi} />
            <View style={{ flex: 1 }}>
              <View style={styles.adSatir}>
                <Text style={[styles.ad, { color: c.text, flexShrink: 1 }]} numberOfLines={1}>{resmi ? 'Roteri' : gizli ? 'Anonim sürücü' : (kullanici?.ad ?? 'Sen')}</Text>
                {resmi ? <Ikon ad="resmi" boyut={15} renk={c.primary} /> : null}
              </View>
              <Text style={[styles.motor, { color: c.textMuted }]} numberOfLines={1}>{resmi ? 'Resmî gönderi' : gizli ? 'Adın ve motorun gizli' : motor || 'Motorun garajından gelir'}</Text>
            </View>
            {anonimOlur && !asil && !resmi ? (
              <View style={styles.anonim}>
                <Ikon ad="anonim" boyut={16} renk={anonim ? c.text : c.textMuted} />
                <Text style={[styles.anonimYazi, { color: anonim ? c.text : c.textMuted }]}>Anonim</Text>
                <Anahtar deger={anonim} onDegis={setAnonim} etiket="Anonim paylaş" kucuk />
              </View>
            ) : null}
          </View>
          <TextInput
            ref={metinGirdi}
            value={metin}
            {...etiketleme.alan}
            placeholder={YER_TUTUCU[kategori]}
            placeholderTextColor="#6A6A6A"
            style={[styles.metin, { color: c.text }]}
            multiline
            maxLength={MAKS}
            textAlignVertical="top"
            accessibilityLabel="Gönderi metni"
          />
          <EtiketOnerileri oneriler={etiketleme.oneriler} onSec={etiketleme.sec} style={{ marginTop: 6 }} />
          {link && gizli ? (
            <Text style={[styles.linkNot, { color: c.textMuted }]}>Anonim gönderide link paylaşılmaz.</Text>
          ) : link ? (
            <LinkDugmesi link={link} onPress={asil ? undefined : () => setLinkAcik(true)} onKaldir={asil ? undefined : () => setLink(null)} />
          ) : null}
          {fotoUriler.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fotolar} keyboardShouldPersistTaps="handled">
              {fotoUriler.map((uri, i) => (
                <View key={uri} style={styles.foto}>
                  <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  <Pressable onPress={() => setFotoUriler((o) => o.filter((u) => u !== uri))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i + 1}. fotoğrafı kaldır`} style={styles.fotoSil}>
                    <Ikon ad="kapat" boyut={13} renk="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
              {fotoUriler.length < MAKS_FOTO ? (
                <Pressable onPress={fotoSec} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle" style={[styles.foto, styles.fotoEkle, { borderColor: '#3A3A3A' }]}>
                  <Ikon ad="arti" boyut={22} renk={c.textMuted} />
                </Pressable>
              ) : null}
            </ScrollView>
          ) : null}
          {video || videoHazirlaniyor ? (
            <View style={[styles.fotolar, styles.videoSatir]}>
              {video ? (
                <View style={styles.foto}>
                  <VideoKapagi kapak={video.kapakUri} sureMs={video.sureMs} kucuk onPress={() => setVideoAcik(true)} style={StyleSheet.absoluteFill} />
                  <Pressable onPress={() => setVideo(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Videoyu kaldır" style={styles.fotoSil}>
                    <Ikon ad="kapat" boyut={13} renk="#FFFFFF" />
                  </Pressable>
                </View>
              ) : (
                <View style={[styles.foto, { backgroundColor: c.kartIc, justifyContent: 'center' }]}>
                  <ActivityIndicator color={c.primary} />
                </View>
              )}
              <Text style={[styles.videoYazi, { color: c.textMuted }]}>{video ? `${Math.max(1, Math.round(video.sureMs / 1000))} saniyelik video` : 'Video hazırlanıyor...'}</Text>
            </View>
          ) : null}
          <View style={styles.kartAlt}>
            {!asil ? (
              <View style={styles.haplar}>
                {medyaYok ? (
                  <Pressable onPress={fotoSec} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle" style={[styles.fotoHap, { backgroundColor: c.kartIc }]}>
                    <Ikon ad="resimEkle" boyut={16} renk={c.textMuted} />
                    <Text style={[styles.fotoHapYazi, { color: c.textMuted }]}>Fotoğraf</Text>
                  </Pressable>
                ) : null}
                {medyaYok && videoUygun ? (
                  <Pressable onPress={() => setVideoMenusu(true)} accessibilityRole="button" accessibilityLabel={`Video ekle, en çok ${MAKS_VIDEO_SN} saniye`} style={[styles.fotoHap, { backgroundColor: c.kartIc }]}>
                    <Ikon ad="video" boyut={17} renk={c.textMuted} />
                    <Text style={[styles.fotoHapYazi, { color: c.textMuted }]}>Video</Text>
                  </Pressable>
                ) : null}
                {!link && !gizli ? (
                  <Pressable onPress={() => setLinkAcik(true)} accessibilityRole="button" accessibilityLabel="Link ekle" style={[styles.fotoHap, { backgroundColor: c.kartIc }]}>
                    <Ikon ad="baglanti" boyut={16} renk={c.textMuted} />
                    <Text style={[styles.fotoHapYazi, { color: c.textMuted }]}>Link</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View />
            )}
            <Text style={[styles.sayac, { color: metin.length > MAKS - 30 ? c.kirmizi : c.textMuted }]}>{`${metin.length}/${MAKS}`}</Text>
          </View>
        </View>

        {/* Türe özel kart */}
        {yolUyarisi && !asil ? (
          <View style={[styles.kart, { backgroundColor: c.kart }]}>
            <KartBasligi baslik="Uyarı türü" />
            <View style={styles.uyarilar}>
              {UYARI_TURLERI.map((t) => {
                const on = uyariTuru === t.id;
                return (
                  <Pressable key={t.id} onPress={() => setUyariTuru(t.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.uyari, on ? { backgroundColor: `${renk}1A`, borderColor: renk } : { backgroundColor: c.kartIc, borderColor: 'transparent' }]}>
                    <View style={[styles.uyariSimge, { backgroundColor: `${renk}26` }]}>
                      <Ikon ad={t.ikon} boyut={16} renk={renk} />
                    </View>
                    <Text style={[styles.uyariAd, { color: c.text }]} numberOfLines={1}>{t.ad}</Text>
                    <Text style={[styles.uyariAlt, { color: c.textMuted }]}>{UYARI_OMUR[t.id]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {surus && (!asil || planAcik) ? (
          <View style={[styles.kart, { backgroundColor: c.kart }]}>
            <KartBasligi baslik="Ne zaman?" />
            {zamanKarti}
          </View>
        ) : null}
        {yolcu && asil && planAcik ? (
          <View style={[styles.kart, { backgroundColor: c.kart }]}>
            <KartBasligi baslik="Ne zaman?" />
            {zamanKarti}
          </View>
        ) : null}
        {yolcu && !asil ? (
          <View style={[styles.kart, { backgroundColor: c.kart }]}>
            <KartBasligi baslik="İlan" />
            <View style={styles.ilanlar}>
              {(['al', 'ol'] as const).map((t) => {
                const on = yolcuTuru === t;
                return (
                  <Pressable key={t} onPress={() => setYolcuTuru(t)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.ilan, on ? { backgroundColor: `${renk}1A`, borderColor: renk } : { backgroundColor: c.kartIc, borderColor: 'transparent' }]}>
                    <View style={[styles.uyariSimge, { backgroundColor: `${renk}26` }]}>
                      <YolcuIsareti tur={t} boyut={17} renk={renk} />
                    </View>
                    <Text style={[styles.uyariAd, { color: c.text }]}>{t === 'al' ? 'Artçı arıyorum' : 'Artçı olmak istiyorum'}</Text>
                    <Text style={[styles.uyariAlt, { color: c.textMuted }]}>{t === 'al' ? 'Arkam boş, artçı alırım' : 'Bir sürüşte arkada giderim'}</Text>
                  </Pressable>
                );
              })}
            </View>
            {zamanKarti}
            <View style={styles.guvenlik}>
              <Ikon ad="kalkan" boyut={16} renk={renk} />
              <Text style={[styles.guvenlikYazi, { color: c.textMuted }]}>Halka açık bir yerde buluş, kask kullan. Ücretli taşıma yapılmaz.</Text>
            </View>
          </View>
        ) : null}

        {/* Konum */}
        {asil && !planAcik ? null : (
          <View style={[styles.kart, { backgroundColor: c.kart }]}>
            <KartBasligi baslik="Konum" etiket={konumZorunlu ? 'Zorunlu' : 'İsteğe bağlı'} vurgu={konumZorunlu} />
            {nokta ? (
              <>
                <Pressable onPress={() => setHaritaAcik(true)} accessibilityRole="button" accessibilityLabel="Konumu değiştir" style={styles.miniHarita}>
                  <MapView
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                    liteMode
                    scrollEnabled={false}
                    zoomEnabled={false}
                    rotateEnabled={false}
                    pitchEnabled={false}
                    toolbarEnabled={false}
                    userInterfaceStyle={koyu ? 'dark' : 'light'}
                    region={{ latitude: nokta.lat, longitude: nokta.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}>
                    <Marker coordinate={{ latitude: nokta.lat, longitude: nokta.lng }}>
                      <Ikon ad="konum" dolu boyut={30} renk={c.primary} />
                    </Marker>
                  </MapView>
                </Pressable>
                <View style={styles.yerSatir}>
                  <Ikon ad="konum" boyut={17} renk={c.primary} />
                  <Text style={[styles.yer, { color: c.text }]} numberOfLines={1}>{konum}</Text>
                  <Pressable onPress={() => setHaritaAcik(true)} hitSlop={8} accessibilityRole="button">
                    <Text style={[styles.degistir, { color: c.primary }]}>Değiştir</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <View style={[styles.konumSec, { backgroundColor: c.kartIc }]}>
                <Pressable onPress={() => setHaritaAcik(true)} accessibilityRole="button" accessibilityLabel="Haritadan konum seç" style={styles.konumSecSol}>
                  <Ikon ad="konum" boyut={17} renk={c.textMuted} />
                  <Text style={[styles.konumSecYazi, { color: c.textMuted }]}>Haritadan konum seç</Text>
                </Pressable>
                <Pressable onPress={konumumuAl} accessibilityRole="button" accessibilityLabel="Şu anki konumumu kullan" style={[styles.konumum, { backgroundColor: c.primary }]}>
                  <Ikon ad="hedef" boyut={15} renk="#111111" />
                  <Text style={styles.konumumYazi}>Konumum</Text>
                </Pressable>
              </View>
            )}
            {uyari ? <Text style={[styles.uyariMetni, { color: c.kirmizi }]}>{uyari}</Text> : null}
          </View>
        )}
      </ScrollView>

      <View style={[styles.alt, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        {eksik && (!hazir || asil) ? (
          <View style={styles.eksik}>
            <Ikon ad="bilgi" boyut={14} renk={c.textMuted} />
            <Text style={[styles.eksikYazi, { color: c.textMuted }]}>{eksik}</Text>
          </View>
        ) : null}
        <Dugme etiket={asil ? 'Kaydet' : 'Paylaş'} ikon={asil ? 'tik' : 'gonder'} boy="buyuk" onPress={() => paylas()} pasif={!hazir} yukleniyor={mesgul} />
      </View>

      <KonumHaritasi
        gorunur={haritaAcik}
        onKapat={() => setHaritaAcik(false)}
        baslangic={nokta}
        baslangicAd={konum}
        onSec={(k) => {
          setKonum(k.yer);
          setNokta({ lat: k.lat, lng: k.lng, sehir: k.sehir });
        }}
      />

      <LinkFormu
        gorunur={linkAcik}
        ilk={link}
        onKapat={() => setLinkAcik(false)}
        onEkle={(l) => {
          setLink(l);
          setLinkAcik(false);
        }}
      />
      <OnayKutusu
        gorunur={onayAcik}
        gorsel={<Image source={LOGO} style={{ width: 58, height: 58, borderRadius: 16 }} contentFit="cover" />}
        baslik="Herkese bildirim gitsin mi?"
        mesaj="Gönderi Roteri adıyla paylaşılacak ve bütün üyelere bildirim gidecek. Giden bildirim geri alınamaz."
        onayEtiketi="Paylaş ve bildir"
        onOnay={() => {
          setOnayAcik(false);
          paylas(true);
        }}
        onKapat={() => setOnayAcik(false)}
      />

      <EylemMenusu
        gorunur={videoMenusu}
        onKapat={() => setVideoMenusu(false)}
        baslik={`Video ekle · en çok ${MAKS_VIDEO_SN} saniye`}
        satirlar={[
          { ikon: 'galeri', ad: 'Galeriden seç', onPress: () => videoAl('galeri') },
          { ikon: 'kamera', ad: 'Kamera ile çek', onPress: () => videoAl('kamera') },
        ]}
      />
      {videoAcik && video ? <VideoOynatici kaynak={video.uri} onKapat={() => setVideoAcik(false)} /> : null}

      {/* Tarih ve saat */}
      <AltSayfa
        gorunur={zamanAcik}
        onKapat={() => setZamanAcik(false)}
        baslik={yolcu ? 'Ne zaman buluşalım?' : 'Sürüş ne zaman?'}
        kapatSimgesi
        kaydir={false}
        altBilgi={
          <View style={{ gap: 10 }}>
            <Dugme
              etiket="Tamam"
              boy="buyuk"
              pasif={!geciciGecerli}
              onPress={() => {
                setGun(gecici.gun);
                setSaat(gecici.saat);
                setDakika(gecici.dakika);
                setHizliSecili(null);
                setZamanAcik(false);
              }}
            />
            <View style={styles.eksik}>
              <Ikon ad="bilgi" boyut={14} renk={c.textMuted} />
              <Text style={[styles.eksikYazi, { color: c.textMuted }]}>En erken 10 dakika sonrasına kurulabilir.</Text>
            </View>
          </View>
        }>
        <View style={styles.gunler}>
          {Array.from({ length: 6 }, (_, i) => {
            const on = gecici.gun === i;
            const d = tarihKur(i, 0, 0);
            return (
              <Pressable key={i} onPress={() => setGecici((g) => ({ ...g, gun: i }))} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tarihUzun(d)} style={[styles.gun, on ? { backgroundColor: `${c.primary}1A`, borderColor: c.primary } : { backgroundColor: c.kartIc, borderColor: 'transparent' }]}>
                <Text style={[styles.gunUst, { color: on ? c.primary : c.textMuted }]}>{gunKisa(i)}</Text>
                <Text style={[styles.gunSayi, { color: on ? c.primary : c.text }]}>{d.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.gunIci}>
          {GUN_ICI.map((z) => {
            const on = gecici.saat === z.saat && gecici.dakika === z.dakika;
            return (
              <Pressable key={z.ad} onPress={() => setGecici((g) => ({ ...g, saat: z.saat, dakika: z.dakika }))} accessibilityRole="button" style={[styles.hizli, on ? { backgroundColor: `${c.primary}1F`, borderColor: c.primary } : { backgroundColor: c.kartIc, borderColor: 'transparent' }]}>
                <Text style={[styles.hizliYazi, { color: on ? c.primary : c.text }]}>{z.ad}</Text>
              </Pressable>
            );
          })}
        </View>
        <SaatCarki saat={gecici.saat} dakika={gecici.dakika} onSaat={(s) => setGecici((g) => ({ ...g, saat: s }))} onDakika={(d) => setGecici((g) => ({ ...g, dakika: d }))} />
        <Text style={[styles.ozet, { color: c.text }]}>{`${tarihUzun(geciciTarih)} · ${iki(gecici.saat)}:${iki(gecici.dakika)}`}</Text>
        <Text style={[styles.ozetAlt, { color: geciciGecerli ? c.textMuted : c.kirmizi }]}>{geciciGecerli ? kalanUzun(geciciTarih) : 'Bu saat geçti ya da çok yakın'}</Text>
      </AltSayfa>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 14, paddingBottom: 24, gap: 10 },
  turler: { flexDirection: 'row', gap: 6, marginTop: 4 },
  tur: { flex: 1, height: 64, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 5 },
  turYazi: { fontSize: 12.5 },
  aciklama: { fontSize: 12.5, lineHeight: 17, marginHorizontal: 4 },
  kart: { borderRadius: 20, padding: 14 },
  kimlik: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ad: { fontSize: 15, fontWeight: '700' },
  adSatir: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  motor: { fontSize: 12, marginTop: 1 },
  resmi: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, borderWidth: 1, paddingVertical: 11, paddingHorizontal: 14 },
  resmiLogo: { width: 36, height: 36, borderRadius: 10 },
  anonim: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 16, paddingLeft: 9, height: 32 },
  anonimYazi: { fontSize: 13, fontWeight: '600' },
  metin: { minHeight: 70, fontSize: 17, lineHeight: 23, marginTop: 12, paddingTop: 0 },
  fotolar: { gap: 8, marginTop: 8 },
  foto: { width: 66, height: 66, borderRadius: 12, overflow: 'hidden' },
  fotoSil: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  fotoEkle: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  kartAlt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  haplar: { flexDirection: 'row', gap: 8 },
  videoSatir: { flexDirection: 'row', alignItems: 'center' },
  videoYazi: { fontSize: 13.5, fontWeight: '600' },
  fotoHap: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 10 },
  linkNot: { fontSize: 12.5, marginTop: 10 },
  fotoHapYazi: { fontSize: 13, fontWeight: '600' },
  sayac: { fontSize: 12, fontWeight: '600' },
  kartBaslik: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  kartBaslikYazi: { fontSize: 14.5, fontWeight: '700' },
  kucukEtiket: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  kucukEtiketYazi: { fontSize: 11.5, fontWeight: '700' },
  uyarilar: { flexDirection: 'row', gap: 8 },
  uyari: { flex: 1, borderRadius: 14, borderWidth: 1.5, padding: 10, gap: 4 },
  uyariSimge: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  uyariAd: { fontSize: 13.5, fontWeight: '700' },
  uyariAlt: { fontSize: 11.5 },
  ilanlar: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  ilan: { flex: 1, borderRadius: 14, borderWidth: 1.5, padding: 10, gap: 4 },
  hizlilar: { gap: 8, marginTop: 10 },
  hizli: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5 },
  hizliYazi: { fontSize: 13, fontWeight: '600' },
  bilet: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 12, marginTop: 10 },
  biletSol: { alignItems: 'center', minWidth: 58 },
  biletGun: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  biletSaat: { fontSize: 22, fontWeight: '800' },
  biletAyrac: { width: 1, alignSelf: 'stretch' },
  biletTarih: { fontSize: 14.5, fontWeight: '700' },
  biletKalan: { fontSize: 12.5, marginTop: 2 },
  guvenlik: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 10 },
  guvenlikYazi: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  miniHarita: { height: 92, borderRadius: 14, overflow: 'hidden' },
  yerSatir: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  yer: { flex: 1, fontSize: 15, fontWeight: '700' },
  degistir: { fontSize: 14, fontWeight: '700' },
  konumSec: { flexDirection: 'row', alignItems: 'center', height: 50, borderRadius: 14, paddingLeft: 13, paddingRight: 6 },
  konumSecSol: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, height: '100%' },
  konumSecYazi: { fontSize: 15 },
  konumum: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 12, borderRadius: 18 },
  konumumYazi: { color: '#111111', fontSize: 13, fontWeight: '800' },
  uyariMetni: { fontSize: 12.5, marginTop: 8 },
  alt: { paddingHorizontal: 14, paddingTop: 8, gap: 10 },
  eksik: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  eksikYazi: { fontSize: 12.5 },
  gunler: { flexDirection: 'row', gap: 6 },
  gun: { flex: 1, height: 62, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 2 },
  gunUst: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8 },
  gunSayi: { fontSize: 20, fontWeight: '800' },
  gunIci: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 6 },
  ozet: { fontSize: 15, fontWeight: '800', textAlign: 'center', marginTop: 6 },
  ozetAlt: { fontSize: 12.5, textAlign: 'center', marginTop: 2 },
});
