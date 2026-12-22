import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, Platform } from 'react-native';
import type { FinishTrimmingEvent, VideoTrimErrorEvent } from 'react-native-video-trim';

import { mp4Temizle } from './mp4';
import { supabase } from './supabase';
import { kisitUyarisi } from './yonetim';

/** Paylaşılabilecek en uzun video (sunucudaki sınırla aynı). */
export const MAKS_VIDEO_SN = 15;
/** Video eklenebilen gönderi türleri (veritabanı kısıtıyla aynı). */
export const videoluKategori = (kategori: string): boolean => kategori === 'geyik' || kategori === 'teknik';

/** Kısa kenar 540 piksel, saniyede yaklaşık 1,3 megabit: 15 saniye 2,5 MB tutar. */
const KISA_KENAR = 540;
const BIT_HIZI = 1_300_000;
const MAKS_BAYT = 8 * 1024 * 1024;
/** Kameranın 15 saniyelik kaydı birkaç kare uzun olabilir; bunun için kırpma ekranı açılmaz. */
const KIRPMA_ESIGI_MS = MAKS_VIDEO_SN * 1000 + 500;

export type HazirVideo = {
  /** Telefondaki küçültülmüş dosya (göndermeden önce izlemek için). */
  uri: string;
  veri: ArrayBuffer;
  kapakUri: string;
  /** Otomatik denetimin baktığı kareler (baş, orta, son). */
  kareUriler: string[];
  sureMs: number;
};

type Kirpici = typeof import('react-native-video-trim');
let modul: Kirpici | null | undefined;
/** Kırpma ve sıkıştırma modülü telefon derlemesindedir; yoksa (ör. Expo Go) video eklenemez, uygulama çalışmaya devam eder. */
function kirpici(): Kirpici | null {
  if (modul !== undefined) return modul;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modul = require('react-native-video-trim') as Kirpici;
  } catch {
    modul = null;
  }
  return modul;
}

/** Android dosya yolunu düz, iPhone adres olarak döner. */
export const dosyaAdresi = (yol: string): string => (yol.startsWith('/') ? `file://${yol}` : yol);

/** Videonun kapağı aynı adla, .jpg olarak durur; denetim kareleri "-k1.jpg", "-k2.jpg", "-k3.jpg" ile biter. */
export const kapakYolu = (videoYolu: string): string => videoYolu.replace(/\.mp4$/, '.jpg');
export const videoDosyalari = (videoYolu: string): string[] => [videoYolu, kapakYolu(videoYolu), ...[1, 2, 3].map((i) => videoYolu.replace(/\.mp4$/, `-k${i}.jpg`))];

/** Oranı koruyarak küçültme ölçüsü: yatay videoda yükseklik, dikeyde genişlik verilir. Küçük video büyütülmez; ölçü çift sayı olmalı. */
export function sikistirmaOlcusu(en: number, boy: number): { width: number } | { height: number } {
  const kisa = Math.min(en, boy);
  const hedef = 2 * Math.floor(Math.min(KISA_KENAR, kisa > 0 ? kisa : KISA_KENAR) / 2);
  return en > boy ? { height: hedef } : { width: hedef };
}

/** Video paylaşılabilir mi: modül, kişinin günlük hakkı ve depodaki yer. Olmuyorsa nedenini gösterir. */
export async function videoHakkiVar(): Promise<boolean> {
  if (!kirpici()) {
    Alert.alert('Video eklenemiyor', 'Video paylaşmak için uygulamanın son sürümünü mağazadan yükle.');
    return false;
  }
  if (!supabase) return true;
  const { data, error } = await supabase.rpc('video_durumu');
  if (!error && data === 'tamam') return true;
  if (data === 'kisitli' && (await kisitUyarisi())) return false;
  if (data === 'gunluk') Alert.alert('Günlük video sınırı doldu', 'Bugünlük video hakkın bitti. Yarın yeniden paylaşabilirsin.');
  else if (data === 'dolu' || data === 'kapali') Alert.alert('Video şu an kapalı', 'Video paylaşımı geçici olarak kapalı. Fotoğraf paylaşabilirsin.');
  else Alert.alert('Video eklenemiyor', 'İnternet bağlantını kontrol edip tekrar dene.');
  return false;
}

type KirpmaSonucu = { durum: 'tamam'; uri: string } | { durum: 'vazgecti' } | { durum: 'hata' };

/** 15 saniyeden uzun videoda hangi bölümün paylaşılacağını seçtirir. */
function kirpmaEkrani(m: Kirpici, uri: string): Promise<KirpmaSonucu> {
  return new Promise((coz) => {
    let sonuc: KirpmaSonucu = { durum: 'vazgecti' };
    let acildi = false;
    let bitti = false;
    const olaylar = m.default;
    const bitir = () => {
      if (bitti) return;
      bitti = true;
      aboneler.forEach((a) => a.remove());
      coz(sonuc);
    };
    const aboneler = [
      olaylar.onShow(() => {
        acildi = true;
      }),
      olaylar.onFinishTrimming((e: FinishTrimmingEvent) => {
        sonuc = { durum: 'tamam', uri: dosyaAdresi(e.outputPath) };
      }),
      olaylar.onError((e: VideoTrimErrorEvent) => {
        // Açılamayan dosyada ekran kendi uyarısını gösterir.
        if (e.errorCode !== 'FAIL_TO_LOAD_MEDIA') sonuc = { durum: 'hata' };
        if (!acildi) bitir();
      }),
      // Sonuç, ekran kapandıktan sonra verilir: kapanırken başka pencere açılamaz.
      olaylar.onHide(bitir),
    ];
    m.showEditor(uri, {
      maxDuration: MAKS_VIDEO_SN * 1000,
      minDuration: 1000,
      enableEditTools: false,
      enableSaveDialog: false,
      enableCancelDialog: false,
      enableCancelTrimmingDialog: false,
      fullScreenModalIOS: true,
      theme: 'dark',
      trimmerColor: '#FFB800',
      headerText: `En çok ${MAKS_VIDEO_SN} saniye seç`,
      durationFormat: 'mm:ss',
      cancelButtonText: 'Vazgeç',
      saveButtonText: 'Tamam',
      trimmingText: 'Video kırpılıyor...',
      cancelTrimmingButtonText: 'Vazgeç',
      alertOnFailTitle: 'Video açılamadı',
      alertOnFailMessage: 'Bu video dosyası okunamıyor. Başka bir video seç.',
      alertOnFailCloseText: 'Kapat',
    });
  });
}

const boyut = (uri: string): Promise<{ en: number; boy: number }> => new Promise((coz) => Image.getSize(uri, (en, boy) => coz({ en, boy }), () => coz({ en: 0, boy: 0 })));

async function sikistir(m: Kirpici, uri: string, olcu: { width: number } | { height: number }, sureMs: number): Promise<string | null> {
  const dene = (kaynak: string, otuzKare: boolean): Promise<string | null> =>
    m.compress(kaynak, { ...olcu, bitrate: BIT_HIZI, ...(otuzKare ? { frameRate: 30 } : {}) }).then(
      (r) => dosyaAdresi(r.outputPath),
      () => null,
    );
  const ilk = (await dene(uri, true)) ?? (await dene(uri, false));
  if (ilk) return ilk;
  // iPhone'un HDR videosu doğrudan küçültülemeyebilir: önce sıradan renge çevrilir.
  const sade = await m.trim(uri, { startTime: 0, endTime: sureMs, enablePreciseTrimming: true }).catch(() => null);
  return sade?.outputPath ? dene(dosyaAdresi(sade.outputPath), false) : null;
}

async function hazirla(m: Kirpici, secilen: ImagePicker.ImagePickerAsset): Promise<HazirVideo | null> {
  // Önceki denemelerden kalan geçici dosyalar.
  await m.cleanFiles().catch(() => 0);
  const sureBul = async (u: string) => Math.max(0, (await m.isValidFile(u).catch(() => null))?.duration ?? 0);
  let uri = secilen.uri;
  let sureMs = secilen.duration || (await sureBul(uri));
  if (sureMs > KIRPMA_ESIGI_MS) {
    const k = await kirpmaEkrani(m, uri);
    if (k.durum === 'vazgecti') return null;
    if (k.durum === 'hata') throw new Error('kirpma');
    uri = k.uri;
    sureMs = await sureBul(uri);
  }
  if (sureMs < 1000) {
    Alert.alert('Video çok kısa', 'En az 1 saniyelik bir video seç.');
    return null;
  }
  const kare = async (kaynak: string, ms: number, kenar: number, kalite: number) =>
    dosyaAdresi((await m.getFrameAt(kaynak, { time: Math.round(ms), format: 'jpeg', quality: kalite, maxWidth: kenar, maxHeight: kenar })).outputPath);
  const olcu = secilen.width && secilen.height ? { en: secilen.width, boy: secilen.height } : await boyut(await kare(uri, 0, 4000, 50));
  const cikti = await sikistir(m, uri, sikistirmaOlcusu(olcu.en, olcu.boy), sureMs);
  if (!cikti) throw new Error('sikistirma');

  const veri = await (await fetch(cikti)).arrayBuffer();
  const kodek = mp4Temizle(new Uint8Array(veri));
  // Bazı eski Android telefonlar H.264 üretemez; o dosya iPhone'larda açılmayacağı için paylaşılmaz.
  if (!kodek?.startsWith('avc') || veri.byteLength > MAKS_BAYT) throw new Error(`dosya ${kodek} ${veri.byteLength}`);
  const sonSure = (await sureBul(cikti)) || sureMs;
  if (sonSure > KIRPMA_ESIGI_MS + 1000) throw new Error('uzun');
  return {
    uri: cikti,
    veri,
    sureMs: Math.round(sonSure),
    kapakUri: await kare(cikti, Math.min(500, sonSure / 3), 960, 75),
    kareUriler: await Promise.all([0.15, 0.5, 0.85].map((o) => kare(cikti, sonSure * o, 480, 60))),
  };
}

/** Galeriden seçtirir ya da kamerayı açar; gerekiyorsa 15 saniyeye kırptırır, küçültür. Vazgeçildiyse ya da olmadıysa null (hata kullanıcıya gösterilir). */
export async function videoSec(kaynak: 'galeri' | 'kamera'): Promise<HazirVideo | null> {
  const m = kirpici();
  if (!m) return null;
  try {
    let r: ImagePicker.ImagePickerResult;
    if (kaynak === 'kamera') {
      const izin = await ImagePicker.requestCameraPermissionsAsync();
      if (!izin.granted) {
        Alert.alert('Kamera izni gerekli', 'Video çekmek için kamera iznini aç.');
        return null;
      }
      r = await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: MAKS_VIDEO_SN });
    } else {
      // iPhone'da "compatible": HDR ve HEVC video sıradan H.264 olarak gelir.
      r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
    }
    if (r.canceled || !r.assets[0]) return null;
    // iPhone'da seçim ekranı tam kapanmadan kırpma ekranı açılamaz.
    if (Platform.OS === 'ios') await new Promise((t) => setTimeout(t, 400));
    return await hazirla(m, r.assets[0]);
  } catch {
    Alert.alert('Video hazırlanamadı', 'Bu video işlenemedi. Başka bir video dene ya da videoyu kısaltıp yeniden seç.');
    return null;
  }
}

/** Videoyu ve denetim karelerini `kok` adıyla yükler (`kok`.mp4). Mesajda kapak da buraya yüklenir. Olmazsa false. */
export async function videoYukle(kova: 'post-videos' | 'chat-media', kok: string, v: HazirVideo): Promise<boolean> {
  if (!supabase) return false;
  const depo = supabase.storage.from(kova);
  const { error } = await depo.upload(`${kok}.mp4`, v.veri, { contentType: 'video/mp4', cacheControl: '2592000' });
  if (error) return false;
  const resim = async (ad: string, uri: string) => {
    const buf = await (await fetch(uri)).arrayBuffer();
    return !(await depo.upload(ad, buf, { contentType: 'image/jpeg' })).error;
  };
  const kapak = kova === 'chat-media' ? resim(`${kok}.jpg`, v.kapakUri).catch(() => false) : true;
  // Denetim karesi yüklenemezse paylaşım durmaz; denetim kapakla yapılır.
  await Promise.all(v.kareUriler.map((u, i) => resim(`${kok}-k${i + 1}.jpg`, u).catch(() => false)));
  return kapak;
}
