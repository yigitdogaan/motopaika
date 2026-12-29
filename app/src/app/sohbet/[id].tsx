import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AltSayfa, EylemMenusu } from '@/components/ekran';
import { EtiketOnerileri, useEtiketleme, type EtiketAdayi } from '@/components/etiket-onerisi';
import { FotoGoruntuleyici } from '@/components/foto-galerisi';
import { GrupEtiketi, KisiGrupEtiketi } from '@/components/grup-etiketi';
import { GrupFoto } from '@/components/grup-ui';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { KonumHaritasi } from '@/components/konum-haritasi';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { AnlikBalon } from '@/components/sohbet/anlik-balon';
import { SesBalonu } from '@/components/sohbet/ses-balonu';
import { SesKaydi, type SesKaydiSonucu } from '@/components/sohbet/ses-kaydi';
import { MesajMenusu, TepkiHapi, tepkiSayilari, TepkiVerenler } from '@/components/sohbet/tepki';
import { Alinti, KaydirYanitla, YanitSeridi } from '@/components/sohbet/yanit';
import { SurusBileti } from '@/components/surus-bileti';
import { Avatar } from '@/components/ui/avatar';
import { VideoKapagi, VideoOynatici } from '@/components/video';
import { ZenginMetin } from '@/components/zengin-metin';
import { useKlavyeAcik } from '@/hooks/use-klavye';
import { medyaKaynagi } from '@/lib/gorsel';
import { useAkis } from '@/lib/akis';
import { duzenlemeHatasi, duzenlenebilir } from '@/lib/duzenleme';
import { grupUyeleri, sohbetiSessizeAl, type GrupRol } from '@/lib/grup';
import { mesafeKm, mevcutKonum } from '@/lib/konum';
import { GONDERI_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { suz } from '@/lib/moderasyon/uygula';
import { kisitUyarisi } from '@/lib/yonetim';
import { useOturum } from '@/lib/oturum';
import { engelle } from '@/lib/profil';
import { sesDurdur } from '@/lib/ses';
import {
  anlikFotoGonder, anlikGorulduMu, bilinenAd, fotoMesajiGonder, grupFotoKaydet, istekYanitlaSonuc, konumMesajiGonder, mesajaKadarGetir, mesajDuzenle, mesajGonder, mesajlariDinle, mesajlariGetir,
  MESAJ_SAYFASI, mesajSabitle, mesajSikayet, mesajSil, odaBilgisi, odaUyeleri, okunduYap, ozetMetni, sabitMesaj, sahipIstekleri, sesAdresi, sesMesajiGonder, tepkiVer, videoMesajiGonder, yaziyorKanali,
  type Mesaj, type OdaUye, type SahipIstek, type TepkiKodu, type YanitOzeti,
} from '@/lib/sohbet';
import { hafifTitresim } from '@/lib/titresim';
import { MAKS_VIDEO_SN, videoHakkiVar, videoSec, type HazirVideo } from '@/lib/video';
import { useTema, useTheme } from '@/theme';

const saatYazi = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const haritadaAc = (lat: number, lng: number) => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
const gunBasi = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
function gunAyraci(iso: string): string {
  const fark = Math.round((gunBasi(new Date().toISOString()) - gunBasi(iso)) / 86400000);
  if (fark <= 0) return 'BUGÜN';
  if (fark === 1) return 'DÜN';
  const d = new Date(iso);
  return `${d.getDate()} ${AYLAR[d.getMonth()]}`.toLocaleUpperCase('tr');
}
/** Grup sohbetinde her sürücünün adı kendi sakin renginde. */
const AD_RENK = ['#34D399', '#38BDF8', '#A78BFA', '#FF8A65', '#F472B6', '#FFB800'];
function adRenk(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AD_RENK[h % AD_RENK.length];
}

type HizliCevap = { ad: string; ikon: IkonAdi; konum?: boolean };
/** Yolda tek dokunuşla gönderilen hazır cevaplar; sohbette küçük etiketli balon olarak görünür. */
const HIZLI: HizliCevap[] = [
  { ad: 'Yoldayım', ikon: 'motor' },
  { ad: '5 dk gecikirim', ikon: 'kumSaati' },
  { ad: 'Vardım', ikon: 'vardim' },
  { ad: 'Konumum', ikon: 'haritaPin', konum: true },
];
const hizliBul = (t: string) => HIZLI.find((h) => !h.konum && h.ad === t.trim());

/** Sohbet: birebir ya da sürüş grubu. Grupta üstte sabit sürüş bileti; altta hızlı cevaplar ve yazma alanı. */
export default function Sohbet() {
  const c = useTheme();
  const { koyu } = useTema();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const klavyeAcik = useKlavyeAcik();
  const { kullanici } = useOturum();
  const { id, ad } = useLocalSearchParams<{ id: string; ad?: string }>();
  const { canli, gonderiler, gonderiGetir, konumum } = useAkis();
  const ben = kullanici?.id;

  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const [metin, setMetin] = useState('');
  const [tur, setTur] = useState<'dm' | 'grup' | 'kulup'>('grup');
  /** Kulüp (kalıcı grup) sohbeti: grubun kimliği, etiketi, durumu, üye rolleri ve sessize alma. */
  const [kulup, setKulup] = useState<{ id: string; etiket?: string; durum?: string } | null>(null);
  const [roller, setRoller] = useState<Map<string, GrupRol>>(() => new Map());
  const [sessizBitis, setSessizBitis] = useState<string | null>(null);
  const [sessizAcik, setSessizAcik] = useState(false);
  const [baslik, setBaslik] = useState(ad ?? 'Sohbet');
  const [uyeler, setUyeler] = useState<OdaUye[]>([]);
  const [grupFoto, setGrupFoto] = useState<string | undefined>(undefined);
  const [postId, setPostId] = useState<string | null>(null);
  const [sahip, setSahip] = useState(false);
  const [istekler, setIstekler] = useState<SahipIstek[]>([]);
  const [biletAcik, setBiletAcik] = useState(false);
  const [kucuk, setKucuk] = useState(false);
  const [menuAcik, setMenuAcik] = useState(false);
  const [uyeAcik, setUyeAcik] = useState(false);
  const [ekAcik, setEkAcik] = useState(false);
  const [haritaAcik, setHaritaAcik] = useState(false);
  const [buyukFoto, setBuyukFoto] = useState<{ url: string; yazar: string } | null>(null);
  const [gonderiyor, setGonderiyor] = useState(false);
  const [videoHazirlaniyor, setVideoHazirlaniyor] = useState(false);
  const [videoMenusu, setVideoMenusu] = useState(false);
  const [acikVideo, setAcikVideo] = useState<string | null>(null);
  /** Uzun basılan mesajın menüsü, düzenlenen mesaj ve silme onayı bekleyen mesaj. */
  const [seciliMesaj, setSeciliMesaj] = useState<Mesaj | null>(null);
  const [duzenlenen, setDuzenlenen] = useState<Mesaj | null>(null);
  const [silinecek, setSilinecek] = useState<Mesaj | null>(null);
  /** Yanıtlanan mesaj, sabitlenen mesaj, şikâyet edilen mesaj, tepkileri görülen mesaj. */
  const [yanit, setYanit] = useState<YanitOzeti | null>(null);
  const [sabit, setSabit] = useState<YanitOzeti | null>(null);
  const [sikayet, setSikayet] = useState<Mesaj | null>(null);
  const [tepkiMesaji, setTepkiMesaji] = useState<Mesaj | null>(null);
  const [kayitAcik, setKayitAcik] = useState(false);
  const [anlikAcik, setAnlikAcik] = useState(false);
  /** Daha eski mesaj var mı, yükleniyor mu; alıntıdan gidilen mesaj kısa süre parlar. */
  const [dahaVar, setDahaVar] = useState(false);
  const [eskiYukleniyor, setEskiYukleniyor] = useState(false);
  const eskiYukleniyorRef = useRef(false);
  const [parlayan, setParlayan] = useState<string | null>(null);
  const [gidilecek, setGidilecek] = useState<string | null>(null);
  const listeRef = useRef<FlatList<Mesaj>>(null);
  const gitmeDenemesi = useRef(0);
  const girdi = useRef<ComponentRef<typeof TextInput>>(null);

  // "Yazıyor..." bilgisi: kimlerin şu an yazdığı (4 sn içinde yeni sinyal gelmezse düşer).
  const [yazanlar, setYazanlar] = useState<string[]>([]);
  const yazanZamanlari = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const yaziyorRef = useRef<{ bildir: (y: boolean) => void; kapat: () => void } | null>(null);
  const sonSinyal = useRef(0);
  const yazanKaldir = useCallback((uid: string) => {
    const eski = yazanZamanlari.current.get(uid);
    if (eski) clearTimeout(eski);
    yazanZamanlari.current.delete(uid);
    setYazanlar((o) => o.filter((x) => x !== uid));
  }, []);
  const yazanDegisti = useCallback(
    (uid: string, yaziyor: boolean) => {
      if (!yaziyor) return yazanKaldir(uid);
      const eski = yazanZamanlari.current.get(uid);
      if (eski) clearTimeout(eski);
      setYazanlar((o) => (o.includes(uid) ? o : [...o, uid]));
      yazanZamanlari.current.set(uid, setTimeout(() => yazanKaldir(uid), 4000));
    },
    [yazanKaldir],
  );
  useEffect(() => {
    if (!id || !ben) return;
    const k = yaziyorKanali(id, ben, yazanDegisti);
    yaziyorRef.current = k;
    const zamanlar = yazanZamanlari.current;
    return () => {
      k.kapat();
      yaziyorRef.current = null;
      zamanlar.forEach((t) => clearTimeout(t));
      zamanlar.clear();
    };
  }, [id, ben, yazanDegisti]);
  const metinDegisti = (t: string) => {
    setMetin(t);
    if (t.trim()) {
      const simdi = Date.now();
      if (simdi - sonSinyal.current > 2500) {
        sonSinyal.current = simdi;
        yaziyorRef.current?.bildir(true);
      }
    } else if (sonSinyal.current) {
      sonSinyal.current = 0;
      yaziyorRef.current?.bildir(false);
    }
  };

  const avatarlar = useMemo(() => new Map(uyeler.map((u) => [u.id, u.avatarUrl])), [uyeler]);

  const karsi = useMemo(() => (tur === 'dm' ? uyeler.find((u) => u.id !== ben) : undefined), [tur, uyeler, ben]);

  const oku = useCallback(() => {
    if (id && ben) okunduYap(id, ben);
  }, [id, ben]);

  const istekleriYukle = useCallback((pid: string) => {
    sahipIstekleri(pid).then(setIstekler);
  }, []);

  // Oda bilgisi: tür, ad, sahip, bekleyen istekler, üyeler.
  useEffect(() => {
    if (!id || !ben) return;
    odaBilgisi(id).then((o) => {
      if (!o) return;
      setTur(o.tur);
      if (o.tur !== 'dm') setBaslik(o.ad);
      setGrupFoto(o.foto);
      if (o.tur === 'kulup' && o.grupId) {
        setKulup({ id: o.grupId, etiket: o.etiket, durum: o.grupDurumu });
        setSessizBitis(o.sessizBitis ?? null);
        grupUyeleri(o.grupId).then((l) => setRoller(new Map(l.map((u) => [u.id, u.rol]))));
      }
      if (!o.postId) return;
      setPostId(o.postId);
      if (o.sahipId === ben) {
        setSahip(true);
        istekleriYukle(o.postId);
      }
    });
    odaUyeleri(id).then(setUyeler);
  }, [id, ben, istekleriYukle]);

  // Yeni istek anında listeye düşsün; üye listesi de yenilensin (kabul sonrası).
  useEffect(() => {
    // Açılışta yukarıdaki efekt zaten yükler; burada yalnız sonradan gelen yeni isteklerde yenilenir.
    if (!canli.istek) return;
    if (sahip && postId) istekleriYukle(postId);
    if (id) odaUyeleri(id).then(setUyeler);
  }, [canli.istek, sahip, postId, id, istekleriYukle]);

  const yanitla = async (k: SahipIstek, kabul: boolean) => {
    if (!postId) return;
    const sonuc = await istekYanitlaSonuc(postId, k.kullaniciId, kabul);
    if (sonuc === 'tamam') {
      istekleriYukle(postId);
      if (id) odaUyeleri(id).then(setUyeler);
    } else if (sonuc === 'yolcu_secildi') {
      Alert.alert('Zaten bir kişiyi kabul ettin', 'Artçı ilanında yalnızca bir kişi kabul edilebilir. Diğer istekleri reddedebilirsin.');
    }
  };

  useEffect(() => {
    if (!id) return;
    mesajlariGetir(id).then((l) => {
      if (!l) return;
      setMesajlar(l);
      setDahaVar(l.length >= MESAJ_SAYFASI);
    });
    sabitMesaj(id).then(setSabit);
    oku();
    return mesajlariDinle(
      id,
      (m) => {
        setMesajlar((o) => (o.some((x) => x.id === m.id) ? o : [m, ...o]));
        yazanKaldir(m.yazarId);
        oku();
      },
      // Düzenleme ve silme: balon yerinde güncellenir (gönderen adı eldekinden korunur).
      (m) => {
        setMesajlar((o) =>
          o.map((x) =>
            x.id === m.id
              ? { ...m, yazar: x.yazar, fotoUrl: m.silindi ? undefined : x.fotoUrl, actim: x.actim, yanit: m.yanitId ? x.yanit : undefined }
              : x.yanitId === m.id && x.yanit
                ? { ...x, yanit: { ...x.yanit, metin: m.metin, tur: m.tur, silindi: !!m.silindi } }
                : x,
          ),
        );
        // Düzenlenmekte olan mesaj bu arada silindiyse düzenleme kapanır (metin yeni mesaj diye gitmesin).
        setDuzenlenen((d) => {
          if (d?.id !== m.id || !m.silindi) return d;
          setMetin('');
          return null;
        });
        if (m.silindi) setYanit((y) => (y?.id === m.id ? null : y));
      },
      (sabitId) => {
        if (!sabitId) setSabit(null);
        else sabitMesaj(id, sabitId).then(setSabit);
      },
    );
  }, [id, oku, yazanKaldir]);

  // Sohbetten çıkınca çalan ses durur; tek seferlik fotoğraftan dönünce balon "Açıldı" olur.
  useEffect(() => sesDurdur, []);
  useFocusEffect(
    useCallback(() => {
      setMesajlar((o) => (o.some((x) => x.tekSefer && !x.actim && anlikGorulduMu(x.id)) ? o.map((x) => (anlikGorulduMu(x.id) ? { ...x, actim: true } : x)) : o));
    }, []),
  );

  /** Yukarı kaydırdıkça eski mesajlar. */
  const eskileriYukle = async () => {
    const son = mesajlar[mesajlar.length - 1];
    if (!id || !dahaVar || eskiYukleniyorRef.current || !son) return;
    eskiYukleniyorRef.current = true;
    setEskiYukleniyor(true);
    const l = await mesajlariGetir(id, son.zaman);
    eskiYukleniyorRef.current = false;
    setEskiYukleniyor(false);
    if (!l) return;
    setMesajlar((o) => {
      const var_ = new Set(o.map((x) => x.id));
      return [...o, ...l.filter((x) => !var_.has(x.id))];
    });
    setDahaVar(l.length >= MESAJ_SAYFASI);
  };

  /** Alıntıdaki ya da sabitlenen mesaja gider; ekranda yoksa aradaki mesajları yükler. */
  const mesajaGit = async (hedef: string) => {
    if (!id) return;
    if (!mesajlar.some((x) => x.id === hedef)) {
      const son = mesajlar[mesajlar.length - 1];
      if (!son || eskiYukleniyorRef.current) return;
      eskiYukleniyorRef.current = true;
      setEskiYukleniyor(true);
      const l = await mesajaKadarGetir(id, hedef, son.zaman);
      eskiYukleniyorRef.current = false;
      setEskiYukleniyor(false);
      if (!l.some((x) => x.id === hedef)) return Alert.alert('Mesaj bulunamadı', 'Mesaj silinmiş ya da çok eski olabilir.');
      setMesajlar((o) => {
        const var_ = new Set(o.map((x) => x.id));
        return [...o, ...l.filter((x) => !var_.has(x.id))];
      });
      setDahaVar(true);
    }
    setGidilecek(hedef);
  };
  useEffect(() => {
    if (!gidilecek) return;
    const sira = mesajlar.findIndex((x) => x.id === gidilecek);
    if (sira < 0) return;
    const hedef = gidilecek;
    setGidilecek(null);
    setParlayan(hedef);
    gitmeDenemesi.current = 0;
    // Liste yeni satırları çizdikten sonra kaydır.
    setTimeout(() => listeRef.current?.scrollToIndex({ index: sira, viewPosition: 0.5, animated: true }), 60);
    setTimeout(() => setParlayan((p) => (p === hedef ? null : p)), 1900);
  }, [gidilecek, mesajlar]);

  // Grup bir sürüşe bağlıysa bilet için gönderi: akışta yoksa tek başına getirilir.
  const gonderi = postId ? gonderiler.find((g) => g.id === postId) : undefined;
  useEffect(() => {
    if (postId && !gonderi) gonderiGetir(postId).catch(() => false);
  }, [postId, gonderi, gonderiGetir]);

  const hizliGonder = async (h: HizliCevap) => {
    if (h.konum) {
      const k = await mevcutKonum();
      if (!k) return Alert.alert('Konum alınamadı', 'Konum iznini açıp tekrar dene.');
      konumGonder(k.lat, k.lng, k.yer);
      return;
    }
    gonder(h.ad);
  };

  const profileGit = (uid: string) => {
    setUyeAcik(false);
    router.push({ pathname: '/profil/[id]', params: { id: uid } } as unknown as Href);
  };

  const benimRol = ben ? roller.get(ben) : undefined;
  /** @herkes yazabilir ve mesaj sabitleyebilir: grupta kurucu/yönetici, sürüş sohbetinde sürüşü açan. */
  const odaYoneticisi = tur === 'kulup' ? benimRol === 'owner' || benimRol === 'admin' : tur === 'grup' && sahip;
  const sessiz = !!sessizBitis && new Date(sessizBitis).getTime() > Date.now();
  const saltOkunur = tur === 'kulup' && !!kulup?.durum && kulup.durum !== 'active';

  const etiketAdaylari = useMemo<EtiketAdayi[]>(
    () => [
      ...(odaYoneticisi ? [{ id: 'herkes', kullanici: 'herkes', ad: 'Herkes', herkes: true }] : []),
      ...uyeler.map((u) => ({ id: u.id, kullanici: u.kullaniciAdi, ad: u.ad, avatarUrl: u.avatarUrl })),
    ],
    [uyeler, odaYoneticisi],
  );
  const etiketleme = useEtiketleme({ metin, metinDegis: metinDegisti, yakindakiler: etiketAdaylari, kapali: tur === 'dm', benId: ben, girdi });

  const mesajiYanitla = (m: Mesaj) => {
    if (duzenlenen) duzenlemeyiBirak();
    setYanit({ id: m.id, yazarId: m.yazarId, yazar: m.yazar, metin: m.metin, tur: m.tur, tekSefer: m.tekSefer });
    setTimeout(() => girdi.current?.focus(), 80);
  };
  const etkilesimli = (m: Mesaj) => !m.silindi && !m.bekliyor && m.tur !== 'system' && !m.id.startsWith('gecici-') && !saltOkunur;
  /** Tepki hemen görünür; sunucu kabul etmezse eski hâline döner. */
  const tepkile = async (m: Mesaj, kod: TepkiKodu) => {
    if (!ben) return;
    hafifTitresim();
    const once = m.tepkiler;
    const yeni = { ...(once ?? {}) };
    const kaldir = yeni[ben] === kod;
    if (kaldir) delete yeni[ben];
    else yeni[ben] = kod;
    setMesajlar((o) => o.map((x) => (x.id === m.id ? { ...x, tepkiler: yeni } : x)));
    if (!(await tepkiVer(m.id, kaldir ? null : kod))) {
      setMesajlar((o) => o.map((x) => (x.id === m.id ? { ...x, tepkiler: once } : x)));
      if (!(await kisitUyarisi())) Alert.alert('Tepki verilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    }
  };
  const sabitle = async (m: { id: string }, ac: boolean) => {
    hafifTitresim();
    if (!(await mesajSabitle(m.id, ac))) return Alert.alert(ac ? 'Sabitlenemedi' : 'Kaldırılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
    if (ac && id) sabitMesaj(id, m.id).then(setSabit);
    else setSabit(null);
  };
  /** Mesajda yapılabilecekler: yanıtla, sabitle (yönetici), şikâyet et; kendi metnini ilk 15 dk düzenler, kendi mesajını siler;
   *  grup sohbetinde kurucu herkesin, yönetici sıradan üyelerin mesajını siler. Silinmiş, gönderilmekte olan ve bilgi mesajlarında menü yok. */
  const mesajEylemleri = (m: Mesaj): { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] => {
    if (m.silindi || m.bekliyor || m.tur === 'system' || m.id.startsWith('gecici-')) return [];
    const benim = m.yazarId === ben;
    const satirlar: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] = [];
    if (etkilesimli(m)) satirlar.push({ ikon: 'yanitla', ad: 'Yanıtla', onPress: () => mesajiYanitla(m) });
    if (odaYoneticisi && etkilesimli(m) && !m.tekSefer) {
      const sabitMi = sabit?.id === m.id;
      satirlar.push({ ikon: 'sabit', ad: sabitMi ? 'Sabitlemeyi kaldır' : 'Sabitle', onPress: () => sabitle(m, !sabitMi) });
    }
    if (benim && m.tur === 'text' && !saltOkunur && duzenlenebilir(m.zaman)) {
      satirlar.push({
        ikon: 'kalem',
        ad: 'Düzenle',
        onPress: () => {
          setSeciliMesaj(null);
          setYanit(null);
          setDuzenlenen(m);
          setMetin(m.metin);
          setTimeout(() => girdi.current?.focus(), 300);
        },
      });
    }
    const yazarRol = roller.get(m.yazarId) ?? 'member';
    const yonetici = tur === 'kulup' && (benimRol === 'owner' || (benimRol === 'admin' && yazarRol === 'member'));
    if (!benim) satirlar.push({ ikon: 'bayrak', ad: 'Şikâyet et', tehlikeli: true, onPress: () => setSikayet(m) });
    if (benim || yonetici) {
      satirlar.push({
        ikon: 'sil',
        ad: benim ? 'Mesajı sil' : 'Mesajı herkes için sil',
        tehlikeli: true,
        onPress: () => {
          setSeciliMesaj(null);
          setTimeout(() => setSilinecek(m), 250);
        },
      });
    }
    return satirlar;
  };
  const mesajaUzunBas = (m: Mesaj) => {
    if (!mesajEylemleri(m).length) return;
    hafifTitresim();
    setSeciliMesaj(m);
  };
  const duzenlemeyiBirak = () => {
    setDuzenlenen(null);
    setMetin('');
  };
  const silOnayla = async () => {
    const m = silinecek;
    setSilinecek(null);
    if (!m) return;
    hafifTitresim();
    if (duzenlenen?.id === m.id) duzenlemeyiBirak();
    const metinYeri = m.yazarId === ben ? 'Bu mesaj silindi' : 'Bu mesaj yönetici tarafından silindi';
    const once = mesajlar;
    setMesajlar((o) => o.map((x) => (x.id === m.id ? { ...x, tur: 'text', metin: metinYeri, fotoUrl: undefined, enlem: undefined, boylam: undefined, duzenlendi: false, tekSefer: false, tepkiler: undefined, yanit: undefined, yanitId: undefined, silindi: m.yazarId === ben ? 'sender' : 'admin' } : x)));
    if (sabit?.id === m.id) setSabit(null);
    const hata = await mesajSil(m.id, m.tekSefer);
    if (hata) {
      setMesajlar(once);
      await duzenlemeHatasi(hata, 'mesaj');
    }
  };
  const duzenlemeyiKaydet = async () => {
    const m = duzenlenen;
    if (!m) return;
    const t = suz(metin.trim(), 'sohbet');
    if (t === null || !t) return;
    if (t === m.metin) return duzenlemeyiBirak();
    sonSinyal.current = 0;
    yaziyorRef.current?.bildir(false);
    duzenlemeyiBirak();
    setMesajlar((o) => o.map((x) => (x.id === m.id ? { ...x, metin: t, duzenlendi: true } : x)));
    const hata = await mesajDuzenle(m.id, t);
    if (hata) {
      setMesajlar((o) => o.map((x) => (x.id === m.id ? { ...x, metin: m.metin, duzenlendi: m.duzenlendi } : x)));
      setDuzenlenen(m);
      setMetin(t);
      await duzenlemeHatasi(hata, 'mesaj');
    }
  };

  const gonder = async (hazir?: string) => {
    if (hazir === undefined && duzenlenen) return duzenlemeyiKaydet();
    const ham = (hazir ?? metin).trim();
    if (!ham || !id || !ben) return;
    const t = suz(ham, 'sohbet');
    if (t === null) return;
    const y = hazir === undefined ? yanit : null;
    if (hazir === undefined) {
      setMetin('');
      setYanit(null);
    }
    sonSinyal.current = 0;
    yaziyorRef.current?.bildir(false);
    // Mesaj hemen (soluk) görünür; sunucu onaylayınca gerçek satırla değişir, olmazsa kalkar ve metin geri gelir.
    const gecici = `gecici-${Date.now()}`;
    setMesajlar((o) => [{ id: gecici, yazarId: ben, yazar: bilinenAd(ben) ?? 'Ben', metin: t, zaman: new Date().toISOString(), tur: 'text', bekliyor: true, yanitId: y?.id, yanit: y ?? undefined }, ...o]);
    const gercek = await mesajGonder(id, ben, t, y?.id);
    if (gercek) {
      setMesajlar((o) => (o.some((x) => x.id === gercek.id) ? o.filter((x) => x.id !== gecici) : o.map((x) => (x.id === gecici ? gercek : x))));
    } else {
      setMesajlar((o) => o.filter((x) => x.id !== gecici));
      if (hazir === undefined) {
        setMetin(t);
        setYanit(y);
      }
      await kisitUyarisi();
    }
  };

  /** Ses, gönderilirken soluk görünür; olmazsa aynı kayıtla yeniden denenebilir. */
  const sesGonder = async (s: SesKaydiSonucu, y: YanitOzeti | null) => {
    if (!id || !ben) return;
    const gecici = `gecici-${Date.now()}`;
    setMesajlar((o) => [{ id: gecici, yazarId: ben, yazar: bilinenAd(ben) ?? 'Ben', metin: '', zaman: new Date().toISOString(), tur: 'audio', sureMs: s.sureMs, dalga: s.dalga, bekliyor: true, yanitId: y?.id, yanit: y ?? undefined }, ...o]);
    const gercek = await sesMesajiGonder(id, ben, s, y?.id);
    setMesajlar((o) => (!gercek || o.some((x) => x.id === gercek.id) ? o.filter((x) => x.id !== gecici) : o.map((x) => (x.id === gecici ? gercek : x))));
    if (gercek || (await kisitUyarisi())) return;
    Alert.alert('Ses gönderilemedi', 'İnternet bağlantını kontrol edip tekrar dene.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Tekrar dene', onPress: () => sesGonder(s, y) },
    ]);
  };

  const fotoGonder = async (kaynak: 'galeri' | 'kamera', tekSefer = false) => {
    setEkAcik(false);
    if (!id || !ben) return;
    let r: ImagePicker.ImagePickerResult;
    if (kaynak === 'kamera') {
      const izin = await ImagePicker.requestCameraPermissionsAsync();
      if (!izin.granted) return Alert.alert('Kamera izni gerekli', 'Fotoğraf çekmek için kamera iznini aç.');
      r = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    } else {
      r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    }
    if (r.canceled) return;
    setGonderiyor(true);
    const y = tekSefer ? null : yanit;
    const ok = tekSefer ? await anlikFotoGonder(id, ben, r.assets[0].uri) : await fotoMesajiGonder(id, ben, r.assets[0].uri, y?.id);
    setGonderiyor(false);
    if (ok && y) setYanit(null);
    if (!ok && (await kisitUyarisi())) return ok;
    if (!ok) Alert.alert('Fotoğraf gönderilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
  };

  const videoAl = async (kaynak: 'galeri' | 'kamera') => {
    if (!id || !ben || gonderiyor) return;
    setGonderiyor(true);
    setVideoHazirlaniyor(true);
    const v = (await videoHakkiVar()) ? await videoSec(kaynak) : null;
    setVideoHazirlaniyor(false);
    setGonderiyor(false);
    if (!v) return;
    setYanit(null);
    videoGonder(v, yanit);
  };
  /** Video, yüklenirken kapağıyla soluk görünür; olmazsa aynı videoyla yeniden denenebilir. */
  const videoGonder = async (v: HazirVideo, y: YanitOzeti | null) => {
    if (!id || !ben) return;
    setGonderiyor(true);
    const gecici = `gecici-${Date.now()}`;
    setMesajlar((o) => [{ id: gecici, yazarId: ben, yazar: bilinenAd(ben) ?? 'Ben', metin: 'Video', zaman: new Date().toISOString(), tur: 'video', fotoUrl: v.kapakUri, sureMs: v.sureMs, bekliyor: true, yanitId: y?.id, yanit: y ?? undefined }, ...o]);
    const gercek = await videoMesajiGonder(id, ben, v, y?.id);
    setMesajlar((o) => (!gercek || o.some((x) => x.id === gercek.id) ? o.filter((x) => x.id !== gecici) : o.map((x) => (x.id === gecici ? gercek : x))));
    setGonderiyor(false);
    if (gercek || (await kisitUyarisi())) return;
    Alert.alert('Video gönderilemedi', 'İnternet bağlantını kontrol edip tekrar dene.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Tekrar dene', onPress: () => videoGonder(v, y) },
    ]);
  };

  const konumGonder = async (lat: number, lng: number, yer: string) => {
    if (!id || !ben) return false;
    setGonderiyor(true);
    const ok = await konumMesajiGonder(id, ben, lat, lng, yer);
    setGonderiyor(false);
    if (!ok && (await kisitUyarisi())) return ok;
    if (!ok) Alert.alert('Konum gönderilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    return ok;
  };

  const yazanAdlari = yazanlar.length
    ? tur === 'dm'
      ? 'yazıyor…'
      : `${yazanlar.map((u) => (uyeler.find((x) => x.id === u)?.ad ?? 'Biri').split(' ')[0]).join(', ')} yazıyor…`
    : null;
  const altBaslik =
    tur === 'dm'
      ? karsi
        ? [karsi.motor?.split(',')[0], karsi.sehir].filter(Boolean).join(' · ') || `@${karsi.kullaniciAdi}`
        : ''
      : tur === 'kulup'
        ? `${uyeler.length || ''} üye${sessiz ? ' · sessizde' : ''}`.trim()
        : uyeler.length
          ? `${uyeler.length} sürücü`
          : 'Sürüş grubu';

  const grupProfili = () => {
    if (kulup) router.push({ pathname: '/grup/[id]', params: { id: kulup.id } } as unknown as Href);
  };
  const baslikaDokun = () => {
    if (tur === 'dm' && karsi) profileGit(karsi.id);
    else if (tur === 'kulup') grupProfili();
    else setUyeAcik(true);
  };
  const sessizeAl = async (saat: number | null) => {
    if (!id) return;
    if (await sohbetiSessizeAl(id, saat)) {
      setSessizBitis(saat === null ? null : saat === 0 ? '9999-12-31T00:00:00Z' : new Date(Date.now() + saat * 3600_000).toISOString());
    } else Alert.alert('Kaydedilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
  };
  const grupFotoSec = async () => {
    if (!id || !ben) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [1, 1] });
    if (r.canceled || !r.assets[0]) return;
    const sonuc = await grupFotoKaydet(id, ben, r.assets[0].uri);
    if (sonuc.adres) setGrupFoto(sonuc.adres);
    else Alert.alert('Fotoğraf eklenemedi', sonuc.hata ?? 'Tekrar dene.');
  };
  const menuSatirlari: { ikon: IkonAdi; ad: string; onPress: () => void }[] =
    tur === 'kulup'
      ? [
          { ikon: 'grup', ad: 'Grup profili', onPress: grupProfili },
          { ikon: 'kisi', ad: 'Üyeler', onPress: () => setUyeAcik(true) },
          sessiz
            ? { ikon: 'zil', ad: 'Sessizden çıkar', onPress: () => sessizeAl(null) }
            : { ikon: 'zilKapali', ad: 'Sessize al', onPress: () => setSessizAcik(true) },
        ]
      : tur === 'dm'
      ? karsi
        ? [{ ikon: 'kisi', ad: 'Profili gör', onPress: () => profileGit(karsi.id) }]
        : []
      : [
          { ikon: 'grup', ad: 'Üyeler', onPress: () => setUyeAcik(true) },
          ...(sahip ? [{ ikon: 'kamera' as IkonAdi, ad: grupFoto ? 'Grup fotoğrafını değiştir' : 'Grup fotoğrafı ekle', onPress: grupFotoSec }] : []),
          ...(postId ? [{ ikon: 'motor' as IkonAdi, ad: 'Sürüşü aç', onPress: () => router.push({ pathname: '/gonderi/[id]', params: { id: postId } } as unknown as Href) }] : []),
        ];

  return (
    <KeyboardAvoidingView style={[styles.ekran, { backgroundColor: c.bg }]} behavior="padding">
      <View style={[styles.ust, { paddingTop: insets.top + 4, borderBottomColor: c.ayirac }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Geri" style={styles.geri}>
          <Ikon ad="okSol" boyut={25} renk={c.text} />
        </Pressable>
        <Pressable onPress={baslikaDokun} accessibilityRole="button" accessibilityLabel={tur === 'dm' ? 'Profili aç' : tur === 'kulup' ? 'Grup profilini aç' : 'Üyeleri göster'} style={styles.kimlik}>
          {tur === 'kulup' ? (
            <GrupFoto uri={grupFoto} etiket={kulup?.etiket ?? baslik} boyut={40} />
          ) : tur === 'grup' ? (
            grupFoto ? (
              <Image source={{ uri: grupFoto }} style={styles.grupSimge} contentFit="cover" />
            ) : (
              <View style={[styles.grupSimge, { backgroundColor: '#2A2410' }]}>
                <Ikon ad="motor" boyut={21} renk={c.primary} />
              </View>
            )
          ) : (
            <Avatar name={karsi?.ad ?? baslik} uri={karsi?.avatarUrl} size={40} />
          )}
          <View style={{ flex: 1 }}>
            <View style={styles.baslikSatir}>
              <Text style={[styles.baslik, { color: c.text, flexShrink: 1 }]} numberOfLines={1}>
                {tur === 'dm' ? (karsi?.ad ?? baslik) : baslik}
              </Text>
              {tur === 'kulup' && kulup?.etiket ? <GrupEtiketi etiket={kulup.etiket} grupId={kulup.id} kucuk /> : null}
            </View>
            <Text style={[styles.altBaslik, { color: c.textMuted }]} numberOfLines={1}>
              {tur !== 'dm' && yazanAdlari ? (
                <Text>
                  {altBaslik} · <Text style={{ color: c.success, fontWeight: '600' }}>{yazanAdlari}</Text>
                </Text>
              ) : yazanAdlari ? (
                <Text style={{ color: c.success, fontWeight: '600' }}>{yazanAdlari}</Text>
              ) : (
                altBaslik
              )}
            </Text>
          </View>
        </Pressable>
        {menuSatirlari.length ? (
          <Pressable onPress={() => setMenuAcik(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Diğer seçenekler" style={styles.geri}>
            <Ikon ad="ucNoktaDikey" boyut={23} renk={c.text} />
          </Pressable>
        ) : null}
      </View>

      {tur === 'grup' && gonderi ? (
        <SurusBileti
          g={gonderi}
          uyeler={uyeler}
          istekler={sahip ? istekler : []}
          acik={biletAcik}
          kucuk={kucuk}
          onAc={(a) => {
            if (a && postId) istekleriYukle(postId);
            setBiletAcik(a);
          }}
          onYanit={yanitla}
          onProfil={profileGit}
          onGonderi={() => postId && router.push({ pathname: '/gonderi/[id]', params: { id: postId } } as unknown as Href)}
        />
      ) : null}

      {sabit ? (
        <View style={[styles.sabit, { backgroundColor: c.kart, borderBottomColor: c.ayirac }]}>
          <Pressable onPress={() => mesajaGit(sabit.id)} accessibilityRole="button" accessibilityLabel={`Sabitlenen mesaj: ${ozetMetni(sabit)}. Mesaja git`} style={styles.sabitIc}>
            <Ikon ad="sabit" dolu boyut={18} renk={c.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.sabitBaslik, { color: c.primary }]}>Sabitlenen mesaj</Text>
              <Text style={[styles.sabitYazi, { color: c.text }]} numberOfLines={1}>
                {ozetMetni(sabit)}
              </Text>
            </View>
          </Pressable>
          {odaYoneticisi ? (
            <Pressable onPress={() => sabitle(sabit, false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Sabitlemeyi kaldır">
              <Ikon ad="kapat" boyut={18} renk={c.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {mesajlar.length === 0 ? (
        <View pointerEvents="none" style={styles.bosKap}>
          <Text style={[styles.bos, { color: c.textMuted }]}>{tur !== 'dm' ? 'Grup hazır. İlk mesajı sen yaz.' : 'İlk mesajı sen yaz.'}</Text>
        </View>
      ) : null}
      <FlatList
        ref={listeRef}
        inverted
        onEndReached={eskileriYukle}
        onEndReachedThreshold={0.6}
        ListFooterComponent={eskiYukleniyor ? <ActivityIndicator color={c.primary} style={{ marginVertical: 14 }} /> : undefined}
        onScrollToIndexFailed={(b) => {
          // Uzaktaki satır henüz ölçülmedi: yaklaşık yere git, sonra yeniden dene (en çok 6 kez).
          if (++gitmeDenemesi.current > 6) return;
          listeRef.current?.scrollToOffset({ offset: b.averageItemLength * b.index, animated: false });
          setTimeout(() => listeRef.current?.scrollToIndex({ index: b.index, viewPosition: 0.5, animated: true }), 120);
        }}
        data={mesajlar}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.liste}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          if (y > 60 && !kucuk) setKucuk(true);
          else if (y < 12 && kucuk) setKucuk(false);
        }}
        scrollEventThrottle={64}
        renderItem={({ item: m, index }) => {
          const benim = m.yazarId === ben;
          const onceki = mesajlar[index + 1];
          const yeniGun = !onceki || gunBasi(onceki.zaman) !== gunBasi(m.zaman);
          const hizli = m.tur === 'text' && !m.silindi ? hizliBul(m.metin) : undefined;
          const uzaklik = m.tur === 'location' && m.enlem != null && m.boylam != null && konumum ? mesafeKm(konumum, { lat: m.enlem, lng: m.boylam }) : null;
          if (m.tur === 'system') {
            return (
              <View>
                {yeniGun ? <Text style={[styles.gunAyrac, { color: c.textMuted }]}>{gunAyraci(m.zaman)}</Text> : null}
                <Text style={[styles.sistem, { color: c.textMuted, backgroundColor: c.kart }]} accessibilityRole="text">
                  {m.metin}
                </Text>
              </View>
            );
          }
          const rol = tur === 'kulup' ? roller.get(m.yazarId) : undefined;
          /** Fotoğraf, video ve konum balonu kenara kadar uzanır; metin, ses ve tek seferlik fotoğraf normal boşlukludur. */
          const medya = (m.tur === 'image' && !m.tekSefer) || m.tur === 'video' || m.tur === 'location';
          return (
            <View>
              {yeniGun ? <Text style={[styles.gunAyrac, { color: c.textMuted }]}>{gunAyraci(m.zaman)}</Text> : null}
              <KaydirYanitla etkin={etkilesimli(m)} onYanitla={() => mesajiYanitla(m)}>
                <View style={[styles.satir, benim ? styles.sag : styles.sol, parlayan === m.id && { backgroundColor: `${c.primary}26` }]}>
                  <Pressable
                    onLongPress={() => mesajaUzunBas(m)}
                    delayLongPress={350}
                    disabled={!!m.silindi || !!m.bekliyor}
                    accessibilityHint={mesajEylemleri(m).length ? 'Yanıtlamak, tepki vermek ya da diğer seçenekler için basılı tut' : undefined}
                    style={[
                      styles.balon,
                      medya && styles.medyaBalon,
                      m.silindi
                        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: c.ayirac }
                        : benim ? { backgroundColor: c.primary } : { backgroundColor: c.kart },
                      m.bekliyor || duzenlenen?.id === m.id ? { opacity: 0.6 } : null,
                    ]}>
                    {!benim && tur !== 'dm' ? (
                      <Pressable onPress={() => profileGit(m.yazarId)} accessibilityRole="button" accessibilityLabel={`${m.yazar} profilini aç`} style={[styles.yazarSatir, medya && { paddingHorizontal: 8, paddingTop: 4 }]}>
                        <Text style={[styles.yazar, { color: adRenk(m.yazarId) }]}>{m.yazar}</Text>
                        {/* Grup sohbetinde herkes aynı etiketi taşır; yalnız rol yazılır. Sürüş sohbetinde etiket görünür. */}
                        {rol === 'owner' || rol === 'admin' ? <Text style={[styles.rolYazi, { color: c.textMuted }]}>{rol === 'owner' ? 'Kurucu' : 'Yönetici'}</Text> : null}
                        {tur === 'grup' ? <KisiGrupEtiketi kullaniciId={m.yazarId} kucuk /> : null}
                      </Pressable>
                    ) : null}

                    {m.yanitId && !m.silindi ? (
                      <View style={medya ? { paddingHorizontal: 4, paddingTop: 4 } : null}>
                        <Alinti yanit={m.yanit} ben={ben} benim={benim} onPress={() => mesajaGit(m.yanitId!)} onLongPress={() => mesajaUzunBas(m)} />
                      </View>
                    ) : null}

                    {m.tur === 'audio' ? <SesBalonu m={m} benim={benim} onLongPress={() => mesajaUzunBas(m)} /> : null}
                    {m.tekSefer ? (
                      <AnlikBalon
                        m={m}
                        benim={benim}
                        grup={tur !== 'dm'}
                        onAc={() => {
                          if (!benim && !m.actim) router.push({ pathname: '/anlik', params: { id: m.id, ad: m.yazar } } as unknown as Href);
                        }}
                        onLongPress={() => mesajaUzunBas(m)}
                      />
                    ) : null}
                    {m.tur === 'image' && !m.tekSefer && m.fotoUrl ? (
                      <Pressable onPress={() => setBuyukFoto({ url: m.fotoUrl!, yazar: benim ? 'Sen' : m.yazar })} onLongPress={() => mesajaUzunBas(m)} delayLongPress={350} accessibilityRole="imagebutton" accessibilityLabel="Fotoğrafı büyüt">
                        <Image source={medyaKaynagi(m.fotoUrl)} style={styles.foto} contentFit="cover" />
                      </Pressable>
                    ) : null}

                    {m.tur === 'video' ? (
                      <VideoKapagi
                        kapak={m.fotoUrl}
                        sureMs={m.sureMs}
                        doldu={!m.medyaYolu && !m.bekliyor}
                        bekliyor={m.bekliyor}
                        onPress={() => m.medyaYolu && setAcikVideo(m.medyaYolu)}
                        onLongPress={() => mesajaUzunBas(m)}
                        style={m.medyaYolu || m.bekliyor ? styles.foto : styles.dolanVideo}
                      />
                    ) : null}

                    {m.tur === 'location' && m.enlem != null && m.boylam != null ? (
                      <Pressable onPress={() => haritadaAc(m.enlem!, m.boylam!)} onLongPress={() => mesajaUzunBas(m)} delayLongPress={350} accessibilityRole="button" accessibilityLabel="Konumu haritada aç">
                        <View style={styles.miniHarita} pointerEvents="none">
                          <MapView
                            style={StyleSheet.absoluteFill}
                            initialRegion={{ latitude: m.enlem, longitude: m.boylam, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
                            liteMode
                            scrollEnabled={false}
                            zoomEnabled={false}
                            pitchEnabled={false}
                            rotateEnabled={false}
                            toolbarEnabled={false}
                            userInterfaceStyle={koyu ? 'dark' : 'light'}>
                            <Marker coordinate={{ latitude: m.enlem, longitude: m.boylam }} anchor={{ x: 0.5, y: 0.5 }}>
                              <View style={styles.konumPin}>
                                <View style={[styles.konumPinIc, { backgroundColor: c.success }]} />
                              </View>
                            </Marker>
                          </MapView>
                        </View>
                        <View style={styles.konumAlt}>
                          <Ikon ad="konum" dolu boyut={15} renk={benim ? '#111111' : c.success} />
                          <Text style={[styles.konumYazi, { color: benim ? '#111111' : c.text }]} numberOfLines={1}>
                            {m.metin || 'Konum'}
                            {uzaklik != null ? <Text style={{ fontWeight: '400', color: benim ? '#3A3000' : c.textMuted }}>{` · ${uzaklik < 1 ? `${Math.round(uzaklik * 1000)} m` : `${uzaklik.toFixed(1).replace('.', ',')} km`} uzakta`}</Text> : null}
                          </Text>
                        </View>
                      </Pressable>
                    ) : null}

                    {hizli ? (
                      <View style={[styles.hizliEtiket, benim ? { backgroundColor: 'rgba(0,0,0,0.12)', borderColor: 'rgba(0,0,0,0.25)' } : { backgroundColor: `${c.primary}14`, borderColor: `${c.primary}55` }]}>
                        <Ikon ad={hizli.ikon} boyut={16} renk={benim ? '#111111' : c.primary} />
                        <Text style={[styles.hizliEtiketYazi, { color: benim ? '#111111' : c.text }]}>{hizli.ad}</Text>
                      </View>
                    ) : m.silindi ? (
                      <View style={styles.silindiSatir}>
                        <Ikon ad="sil" boyut={14} renk={c.textMuted} />
                        <Text style={[styles.silindiYazi, { color: c.textMuted }]}>{m.silindi === 'admin' ? 'Bu mesaj yönetici tarafından silindi' : 'Bu mesaj silindi'}</Text>
                      </View>
                    ) : m.tur === 'text' ? (
                      <ZenginMetin metin={m.metin} onLongPress={() => mesajaUzunBas(m)} vurgu={benim ? '#111111' : undefined} altiCizili={benim} style={[styles.metin, { color: benim ? '#111111' : c.text }]} />
                    ) : null}
                    <View style={[styles.saatSatir, medya && { paddingHorizontal: 8, paddingBottom: 4 }]}>
                      {m.duzenlendi && !m.silindi ? <Text style={[styles.saat, { color: benim ? 'rgba(17,17,17,0.6)' : c.textMuted }]}>düzenlendi ·</Text> : null}
                      <Text style={[styles.saat, { color: benim && !m.silindi ? 'rgba(17,17,17,0.6)' : c.textMuted }]}>{saatYazi(m.zaman)}</Text>
                      {benim && !m.bekliyor && !m.silindi ? <Ikon ad="tik" boyut={13} renk="rgba(17,17,17,0.55)" /> : null}
                    </View>
                  </Pressable>
                </View>
                <TepkiHapi m={m} ben={ben} benim={benim} onPress={() => setTepkiMesaji(m)} />
              </KaydirYanitla>
            </View>
          );
        }}
      />

      {saltOkunur ? (
        <Text style={[styles.saltOkunur, { color: c.textMuted, paddingBottom: Math.max(insets.bottom, 10) + 6 }]}>Bu grup artık aktif değil; sohbet salt okunur.</Text>
      ) : (
      <View style={[styles.alt, { paddingBottom: klavyeAcik ? 6 : Math.max(insets.bottom, 10) + 4 }]}>
        {duzenlenen ? (
          <View style={styles.duzenSerit}>
            <Ikon ad="kalem" boyut={15} renk={c.primary} />
            <Text style={[styles.duzenYazi, { color: c.textMuted }]} numberOfLines={1}>
              Mesajı düzenliyorsun
            </Text>
            <Pressable onPress={duzenlemeyiBirak} hitSlop={10} accessibilityRole="button" accessibilityLabel="Düzenlemeyi bırak">
              <Text style={[styles.duzenVazgec, { color: c.text }]}>Vazgeç</Text>
            </Pressable>
          </View>
        ) : null}
        {yanit && !duzenlenen ? <YanitSeridi yanit={yanit} ben={ben} onKapat={() => setYanit(null)} /> : null}
        <EtiketOnerileri oneriler={etiketleme.oneriler} onSec={etiketleme.sec} />
        {kayitAcik ? (
          <SesKaydi
            onKapat={() => setKayitAcik(false)}
            onGonder={(s) => {
              const y = yanit;
              setKayitAcik(false);
              setYanit(null);
              sesGonder(s, y);
            }}
          />
        ) : (
          <View style={[styles.yazKutu, { backgroundColor: c.kart }]}>
            <Pressable onPress={() => setEkAcik(true)} disabled={gonderiyor || !!duzenlenen} accessibilityRole="button" accessibilityLabel="Fotoğraf, video veya konum ekle" style={[styles.ekle, { backgroundColor: c.surfaceAlt, opacity: gonderiyor ? 0.5 : 1 }]}>
              <Ikon ad="arti" boyut={20} renk={c.text} />
            </Pressable>
            <TextInput
              ref={girdi}
              value={metin}
              {...etiketleme.alan}
              placeholder={videoHazirlaniyor ? 'Video hazırlanıyor...' : gonderiyor ? 'Gönderiliyor...' : 'Mesaj yaz...'}
              placeholderTextColor="#7A7A7A"
              style={[styles.girdi, { color: c.text }]}
              maxLength={1000}
              multiline
              accessibilityLabel="Mesaj yaz"
            />
            {!metin.trim() && !duzenlenen ? (
              <Pressable onPress={() => fotoGonder('kamera')} disabled={gonderiyor} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fotoğraf çek" style={styles.kamera}>
                <Ikon ad="kamera" boyut={22} renk={c.textMuted} />
              </Pressable>
            ) : null}
            {!metin.trim() && !duzenlenen ? (
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setKayitAcik(true);
                }}
                disabled={gonderiyor}
                accessibilityRole="button"
                accessibilityLabel="Sesli mesaj kaydet"
                style={[styles.gonder, { backgroundColor: c.primary, opacity: gonderiyor ? 0.55 : 1 }]}>
                <Ikon ad="mikrofon" boyut={21} renk="#111111" />
              </Pressable>
            ) : (
              <Pressable onPress={() => gonder()} disabled={!metin.trim()} accessibilityRole="button" accessibilityLabel={duzenlenen ? 'Düzenlemeyi kaydet' : 'Gönder'} style={[styles.gonder, { backgroundColor: c.primary, opacity: metin.trim() ? 1 : 0.55 }]}>
                <Ikon ad={duzenlenen ? 'tik' : 'gonder'} boyut={19} renk="#111111" />
              </Pressable>
            )}
          </View>
        )}
      </View>
      )}

      <EylemMenusu
        gorunur={sessizAcik}
        onKapat={() => setSessizAcik(false)}
        baslik="Sessize al"
        satirlar={[
          { ikon: 'saat', ad: '8 saat', onPress: () => sessizeAl(8) },
          { ikon: 'takvim', ad: '1 hafta', onPress: () => sessizeAl(168) },
          { ikon: 'zilKapali', ad: 'Her zaman', onPress: () => sessizeAl(0) },
        ]}
      />
      <EylemMenusu gorunur={menuAcik} onKapat={() => setMenuAcik(false)} baslik={tur === 'dm' ? (karsi?.ad ?? baslik) : baslik} satirlar={menuSatirlari} />
      <MesajMenusu
        mesaj={seciliMesaj}
        ben={ben}
        avatarUrl={seciliMesaj ? uyeler.find((u) => u.id === seciliMesaj.yazarId)?.avatarUrl : undefined}
        tepkiVerilir={!!seciliMesaj && etkilesimli(seciliMesaj)}
        satirlar={seciliMesaj ? mesajEylemleri(seciliMesaj) : []}
        onTepki={(k) => seciliMesaj && tepkile(seciliMesaj, k)}
        onKapat={() => setSeciliMesaj(null)}
      />
      <TepkiVerenler mesaj={tepkiMesaji && tepkiSayilari(tepkiMesaji.tepkiler).length ? tepkiMesaji : null} kisiler={uyeler} ben={ben} onKapat={() => setTepkiMesaji(null)} />
      <SikayetSayfasi
        gorunur={!!sikayet}
        baslik="Mesajı şikâyet et"
        nedenler={GONDERI_NEDENLERI}
        onGonder={(neden, not) => (sikayet ? mesajSikayet(sikayet.id, neden, not) : Promise.resolve('hata' as const))}
        engelle={sikayet && ben ? { ad: sikayet.yazar, uygula: async () => !!(await engelle(ben, sikayet.yazarId, true)) } : undefined}
        onKapat={() => setSikayet(null)}
      />
      <OnayKutusu
        gorunur={!!silinecek}
        ikon="sil"
        tehlikeli
        baslik={silinecek && silinecek.yazarId !== ben ? 'Mesajı herkes için sil' : 'Mesajı sil'}
        mesaj={
          silinecek && silinecek.yazarId !== ben
            ? `${silinecek.yazar} adlı üyenin mesajı herkes için silinecek; yerinde "Bu mesaj yönetici tarafından silindi" yazacak.`
            : 'Mesaj herkes için silinecek; yerinde "Bu mesaj silindi" yazacak.'
        }
        onayEtiketi="Sil"
        onOnay={silOnayla}
        onKapat={() => setSilinecek(null)}
      />

      {/* Ek menüsü */}
      <EylemMenusu
        gorunur={ekAcik}
        onKapat={() => setEkAcik(false)}
        baslik="Gönder"
        satirlar={[
          { ikon: 'galeri', ad: 'Galeriden fotoğraf', onPress: () => fotoGonder('galeri') },
          { ikon: 'kamera', ad: 'Kamera ile çek', onPress: () => fotoGonder('kamera') },
          { ikon: 'video', ad: `Video · en çok ${MAKS_VIDEO_SN} saniye`, onPress: () => setVideoMenusu(true) },
          { ikon: 'tekSefer', ad: 'Tek seferlik fotoğraf', onPress: () => setAnlikAcik(true) },
          { ikon: 'konum', ad: 'Konum gönder', onPress: () => setHaritaAcik(true) },
        ]}
      />
      <EylemMenusu
        gorunur={anlikAcik}
        onKapat={() => setAnlikAcik(false)}
        baslik="Tek seferlik fotoğraf · bir kez açılır, sonra silinir"
        satirlar={[
          { ikon: 'kamera', ad: 'Kamera ile çek', onPress: () => fotoGonder('kamera', true) },
          { ikon: 'galeri', ad: 'Galeriden seç', onPress: () => fotoGonder('galeri', true) },
        ]}
      />

      <EylemMenusu
        gorunur={videoMenusu}
        onKapat={() => setVideoMenusu(false)}
        baslik="Video · 30 gün sonra sohbetten silinir"
        satirlar={[
          { ikon: 'galeri', ad: 'Galeriden seç', onPress: () => videoAl('galeri') },
          { ikon: 'kamera', ad: 'Kamera ile çek', onPress: () => videoAl('kamera') },
        ]}
      />
      {acikVideo ? <VideoOynatici key={acikVideo} kaynak={() => sesAdresi(acikVideo)} onKapat={() => setAcikVideo(null)} /> : null}

      {/* Konum seçici: pinle ya da şu anki konumu gönder */}
      <KonumHaritasi
        gorunur={haritaAcik}
        onKapat={() => setHaritaAcik(false)}
        onSec={(k) => {
          konumGonder(k.lat, k.lng, k.yer);
        }}
        onGps={async () => {
          const k = await mevcutKonum();
          if (!k) return false;
          return konumGonder(k.lat, k.lng, k.yer);
        }}
      />

      {/* Üye listesi */}
      <AltSayfa gorunur={uyeAcik} onKapat={() => setUyeAcik(false)} baslik={`${baslik} · ${uyeler.length}`} kapatSimgesi>
        <View style={[styles.uyeKutu, { backgroundColor: c.kartIc }]}>
          {uyeler.map((u, i) => (
            <Pressable
              key={u.id}
              onPress={() => profileGit(u.id)}
              accessibilityRole="button"
              accessibilityLabel={`${u.ad} profilini aç`}
              style={[styles.uyeSatir, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
              <Avatar name={u.ad} uri={u.avatarUrl} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.uyeAd, { color: c.text }]} numberOfLines={1}>
                  {u.ad}
                  {u.id === ben ? <Text style={{ color: c.textMuted, fontWeight: '500' }}> (sen)</Text> : null}
                </Text>
                <Text style={[styles.uyeAlt, { color: c.textMuted }]} numberOfLines={1}>
                  {[u.motor?.split(',')[0], u.sehir].filter(Boolean).join(' · ') || `@${u.kullaniciAdi}`}
                </Text>
              </View>
              {u.sahip || roller.get(u.id) === 'admin' ? (
                <View style={[styles.kurucu, { backgroundColor: `${c.primary}1F` }]}>
                  <Text style={[styles.kurucuYazi, { color: c.primary }]}>{u.sahip ? 'Kurucu' : 'Yönetici'}</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
          {uyeler.length === 0 ? <Text style={[styles.uyeAlt, { color: c.textMuted, padding: 16 }]}>Üyeler yükleniyor...</Text> : null}
        </View>
      </AltSayfa>

      {/* Fotoğraf büyütme: akıştakiyle aynı yakınlaştırılabilir görüntüleyici */}
      <FotoGoruntuleyici
        adresler={buyukFoto ? [buyukFoto.url] : []}
        baslangic={buyukFoto ? 0 : null}
        sahip={buyukFoto ? { ad: buyukFoto.yazar } : undefined}
        onKapat={() => setBuyukFoto(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingBottom: 10, borderBottomWidth: 1 },
  geri: { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' },
  kimlik: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  grupSimge: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  baslik: { fontSize: 16.5, fontWeight: '700' },
  altBaslik: { fontSize: 12.5, marginTop: 1 },
  liste: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, gap: 8 },
  bosKap: { position: 'absolute', left: 0, right: 0, top: '45%', alignItems: 'center', zIndex: 1 },
  bos: { textAlign: 'center', fontSize: 14 },
  gunAyrac: { textAlign: 'center', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2, marginVertical: 10 },
  satir: { flexDirection: 'row', borderRadius: 16 },
  sabit: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 50, borderBottomWidth: 1 },
  sabitIc: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  sabitBaslik: { fontSize: 11.5, fontWeight: '800' },
  sabitYazi: { fontSize: 13.5, marginTop: 1 },
  sag: { justifyContent: 'flex-end' },
  sol: { justifyContent: 'flex-start' },
  balon: { maxWidth: '78%', borderRadius: 16, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  medyaBalon: { padding: 4, paddingTop: 4, paddingBottom: 4 },
  yazar: { fontSize: 12.5, fontWeight: '700' },
  yazarSatir: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  rolYazi: { fontSize: 11, fontWeight: '700' },
  baslikSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sistem: { alignSelf: 'center', fontSize: 12.5, fontWeight: '600', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, marginVertical: 6, overflow: 'hidden', textAlign: 'center', maxWidth: '86%' },
  saltOkunur: { textAlign: 'center', fontSize: 13.5, paddingVertical: 14, paddingHorizontal: 20 },
  metin: { fontSize: 15, lineHeight: 21 },
  silindiSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  silindiYazi: { fontSize: 14, fontStyle: 'italic' },
  duzenSerit: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingBottom: 7 },
  duzenYazi: { flex: 1, fontSize: 13, fontWeight: '600' },
  duzenVazgec: { fontSize: 13, fontWeight: '700' },
  saatSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 2 },
  saat: { fontSize: 10.5 },
  foto: { width: 230, height: 230, borderRadius: 12 },
  dolanVideo: { width: 230, height: 90, borderRadius: 12 },
  miniHarita: { width: 230, height: 120, borderRadius: 12, overflow: 'hidden' },
  konumPin: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  konumPinIc: { width: 16, height: 16, borderRadius: 8 },
  konumAlt: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingTop: 8 },
  konumYazi: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  hizliEtiket: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 7, marginTop: 2 },
  hizliEtiketYazi: { fontSize: 15, fontWeight: '700' },
  hizliKap: { flexGrow: 0 },
  hizliSerit: { gap: 8, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2 },
  hizli: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20 },
  hizliYazi: { fontSize: 14, fontWeight: '700' },
  alt: { paddingHorizontal: 12, paddingTop: 8 },
  yazKutu: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, borderRadius: 27, paddingLeft: 9, paddingRight: 7, paddingVertical: 6 },
  ekle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  girdi: { flex: 1, maxHeight: 110, fontSize: 15.5, paddingTop: Platform.OS === 'ios' ? 9 : 4, paddingBottom: Platform.OS === 'ios' ? 9 : 4 },
  kamera: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
  gonder: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  uyeKutu: { borderRadius: 16, overflow: 'hidden' },
  uyeSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 64 },
  uyeAd: { fontSize: 15, fontWeight: '700' },
  uyeAlt: { fontSize: 12.5, marginTop: 1 },
  kurucu: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  kurucuYazi: { fontSize: 11.5, fontWeight: '800' },
});
