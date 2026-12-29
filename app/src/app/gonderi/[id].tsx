import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { BaslikSimgesi, Bolum, EkranBasligi, EylemMenusu } from '@/components/ekran';
import { etiketBilgisi, GonderiKarti, GonderiMenusu, kisaZaman } from '@/components/gonderi-karti';
import { FotoGoruntuleyici } from '@/components/foto-galerisi';
import { useFotoYakinlastirmaAktif } from '@/components/foto-yakinlastirma';
import { EtiketOnerileri, useEtiketleme, type EtiketAdayi } from '@/components/etiket-onerisi';
import { LinkDugmesi } from '@/components/gonderi-linki';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SelamVerenler } from '@/components/selam-verenler';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { SecimOnizleme } from '@/components/secim-onizleme';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { ZenginMetin } from '@/components/zengin-metin';
import type { Yorum } from '@/demo/akis';
import { bulusmaMi, useAkis, useAkisEylemleri, type AkisGonderisi } from '@/lib/akis';
import { duzenlenebilir } from '@/lib/duzenleme';
import { olay } from '@/lib/analitik';
import { GONDERI_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { suz } from '@/lib/moderasyon/uygula';
import { useOturum } from '@/lib/oturum';
import { engelle, profilSikayet, useBenimAvatarim } from '@/lib/profil';
import { gelenler as gelenleriGetir } from '@/lib/sohbet';
import { basariTitresimi, hafifTitresim } from '@/lib/titresim';
import { oylaPasifMi, uyariBilgisi, uyariOyla, uyariOyOzeti, uyariPasifMi, type UyariOyu } from '@/lib/uyari';
import { zamanYazi } from '@/lib/zaman';
import { useTema, useTheme } from '@/theme';
import { useKlavyeAcik } from '@/hooks/use-klavye';

const KOYU_STIL = [
  { elementType: 'geometry', stylers: [{ color: '#232830' }] },
  { elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#3e4550' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#7a6428' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#16293a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

/** Gönderi sayfası: kartın devamı; buluşmada gelenler, uyarıda oylama ve küçük harita; altta yorumlar ve sabit yorum alanı. */
export default function GonderiDetay() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const klavyeAcik = useKlavyeAcik();
  const yakinlastirma = useFotoYakinlastirmaAktif();
  const { id, yorum: yorumOdak } = useLocalSearchParams<{ id: string; yorum?: string }>();
  const { gonderiler, istekler, gonderiGetir } = useAkis();
  const { yorumlariYukle, yorumlariDinle, yorumEkle, yorumDuzenle, yorumSil } = useAkisEylemleri();
  const { kullanici } = useOturum();
  const benimAvatar = useBenimAvatarim(kullanici?.id);
  const g = gonderiler.find((x) => x.id === id);
  const [menuAcik, setMenuAcik] = useState(false);
  const [yorum, setYorum] = useState('');
  const [gonderiyor, setGonderiyor] = useState(false);
  /** Uzun basılan yorumun menüsü, düzenlenen yorum ve silme onayı bekleyen yorum. */
  const [seciliYorum, setSeciliYorum] = useState<Yorum | null>(null);
  const [duzenlenen, setDuzenlenen] = useState<Yorum | null>(null);
  const [silinecek, setSilinecek] = useState<Yorum | null>(null);
  const [sikayet, setSikayet] = useState<Yorum | null>(null);
  /** Yorumla gidecek fotoğraf ve tam ekran açılan yorum fotoğrafı. */
  const [foto, setFoto] = useState<string | null>(null);
  const [buyukFoto, setBuyukFoto] = useState<Yorum | null>(null);
  const girdi = useRef<ComponentRef<typeof TextInput>>(null);
  const kaydirma = useRef<ComponentRef<typeof ScrollView>>(null);

  // Bildirimden açılan eski bir gönderi akış sayfasında yüklü olmayabilir: tek başına getirilir.
  const [araniyor, setAraniyor] = useState(false);
  useEffect(() => {
    if (!id || g) return;
    let iptal = false;
    setAraniyor(true);
    gonderiGetir(id)
      .catch(() => false)
      .finally(() => {
        if (!iptal) setAraniyor(false);
      });
    return () => {
      iptal = true;
    };
  }, [id, g, gonderiGetir]);

  const [yorumlarHazir, setYorumlarHazir] = useState(false);
  const varMi = !!g;
  useEffect(() => {
    if (!id || !varMi) return;
    yorumlariYukle(id).finally(() => setYorumlarHazir(true));
  }, [id, varMi, yorumlariYukle]);
  // Yorumlar yalnız bu sayfa açıkken canlı düşer.
  useEffect(() => (id && varMi ? yorumlariDinle(id) : undefined), [id, varMi, yorumlariDinle]);
  useEffect(() => {
    if (yorumOdak !== '1' || !varMi) return;
    const t = setTimeout(() => girdi.current?.focus(), 450);
    return () => clearTimeout(t);
  }, [yorumOdak, varMi]);

  const benimYorum = (y: Yorum) => !!y.yazarId && y.yazarId === kullanici?.id;
  /** Yorumda yapılabilecekler: kendi yorumunu ilk 15 dk düzenler; kendi yorumunu ya da kendi gönderisindeki her yorumu siler; başkasınınkini şikâyet eder. */
  const yorumEylemleri = (y: Yorum): { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] => {
    if (!y.id) return [];
    const satirlar: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] = [];
    if (benimYorum(y) && duzenlenebilir(y.zaman)) {
      satirlar.push({
        ikon: 'kalem',
        ad: 'Düzenle',
        onPress: () => {
          setSeciliYorum(null);
          setDuzenlenen(y);
          setFoto(null);
          setYorum(y.metin);
          setTimeout(() => girdi.current?.focus(), 300);
        },
      });
    }
    if (!benimYorum(y) && y.kullanici) satirlar.push({ ikon: 'yanitla', ad: 'Yanıtla', onPress: () => yanitla(y) });
    if (!benimYorum(y) && y.yazarId) {
      satirlar.push({
        ikon: 'bayrak',
        ad: 'Şikâyet et',
        tehlikeli: true,
        onPress: () => {
          setSeciliYorum(null);
          setTimeout(() => setSikayet(y), 250);
        },
      });
    }
    if (benimYorum(y) || g?.benim) {
      satirlar.push({
        ikon: 'sil',
        ad: 'Yorumu sil',
        tehlikeli: true,
        onPress: () => {
          setSeciliYorum(null);
          setTimeout(() => setSilinecek(y), 250);
        },
      });
    }
    return satirlar;
  };
  const duzenlemeyiBirak = () => {
    setDuzenlenen(null);
    setYorum('');
  };
  /** Yoruma yanıt: kişi yorumun başında etiketlenir ve bildirim alır. */
  const yanitla = (y: Yorum) => {
    if (!y.kullanici) return;
    hafifTitresim();
    setDuzenlenen(null);
    const etiket = `@${y.kullanici} `;
    setYorum((o) => (duzenlenen ? etiket : o.startsWith(etiket) ? o : etiket + o));
    setTimeout(() => girdi.current?.focus(), 80);
  };
  const silOnayla = async () => {
    const y = silinecek;
    setSilinecek(null);
    if (!g || !y?.id) return;
    hafifTitresim();
    if (duzenlenen?.id === y.id) duzenlemeyiBirak();
    await yorumSil(g.id, y.id);
  };

  const fotoSec = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!r.canceled && r.assets[0]) setFoto(r.assets[0].uri);
  };
  const gonder = async () => {
    if (!g || gonderiyor) return;
    const t = yorum.trim() ? suz(yorum.trim(), 'forum') : '';
    if (t === null || (!t && !foto)) return;
    if (duzenlenen?.id) {
      if (!t) return;
      if (t === duzenlenen.metin) return duzenlemeyiBirak();
      setGonderiyor(true);
      const tamam = await yorumDuzenle(g.id, duzenlenen.id, t);
      setGonderiyor(false);
      if (tamam) {
        hafifTitresim();
        duzenlemeyiBirak();
      }
      return;
    }
    setGonderiyor(true);
    setYorum('');
    hafifTitresim();
    const tamam = await yorumEkle(g.id, t, foto ?? undefined);
    setGonderiyor(false);
    // Gönderilemediyse yazı geri gelir, fotoğraf seçili kalır.
    if (!tamam) return setYorum((o) => o || t);
    setFoto(null);
    setTimeout(() => kaydirma.current?.scrollToEnd({ animated: true }), 150);
  };

  // @ yazınca önce bu gönderide yorum yazanlar ve gönderinin sahibi, sonra tüm sürücüler önerilir.
  const yakindakiler = useMemo<EtiketAdayi[]>(
    () => (g?.yorumlar ?? []).flatMap((y) => (y.yazarId && y.kullanici ? [{ id: y.yazarId, kullanici: y.kullanici, ad: y.yazar, avatarUrl: y.avatarUrl }] : [])).reverse(),
    [g?.yorumlar],
  );
  const etiketleme = useEtiketleme({ metin: yorum, metinDegis: setYorum, yakindakiler, ara: true, benId: kullanici?.id, girdi });

  /** Yorum şikâyeti yazarın profil şikâyetlerine düşer; hangi yorum olduğu notta yazar. */
  const yorumSikayet = (y: Yorum, neden: string, not?: string) => {
    if (!kullanici || !y.yazarId || !g) return Promise.resolve('hata' as const);
    const aciklama = [`Yorum (roteri.app/p/${g.id}): ${y.metin.slice(0, 120) || 'yalnız fotoğraf'}${y.metin && y.fotoUrl ? ' [fotoğraflı]' : ''}`, not?.trim()].filter(Boolean).join(' · ');
    return profilSikayet(kullanici.id, y.yazarId, neden, aciklama);
  };

  const baslik = g ? (g.kategori === 'uyari' ? 'Uyarı' : g.kategori === 'surus' ? 'Sürüş' : g.kategori === 'yolcu' ? 'Artçı ilanı' : g.kategori === 'teknik' ? 'Teknik soru' : 'Gönderi') : 'Gönderi';

  return (
    <KeyboardAvoidingView style={[styles.ekran, { backgroundColor: c.bg }]} behavior="padding">
      <EkranBasligi baslik={baslik} tur="kucuk" geri sag={g ? <BaslikSimgesi ad="ucNokta" etiket="Diğer seçenekler" onPress={() => setMenuAcik(true)} /> : undefined} />
      <ScrollView ref={kaydirma} style={{ flex: 1 }} contentContainerStyle={styles.icerik} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" scrollEnabled={!yakinlastirma}>
        {g ? (
          <>
            {g.kategori === 'uyari' ? <UyariKarti g={g} /> : <GonderiKarti g={g} detay istek={istekler[g.id]} />}
            {bulusmaMi(g.kategori) ? <Gelenler g={g} kabul={istekler[g.id] === 'accepted'} /> : null}
            {g.kategori === 'surus' && (g.benim || istekler[g.id] === 'accepted') ? (
              <Dugme etiket="Hikâyende paylaş" ikon="kamera" tur="koyu" onPress={() => router.push(`/surus-gorsel?id=${g.id}` as Href)} style={{ marginTop: 10 }} />
            ) : null}
            <Bolum baslik={`Yorumlar · ${g.yorumSayisi}`} style={{ marginTop: 22, marginHorizontal: 6 }} />
            {g.yorumlar.length ? (
              <View style={styles.yorumlar}>
                {g.yorumlar.map((y, i) => (
                  <Pressable
                    key={y.id ?? `${y.zaman ?? ''}${i}`}
                    style={[styles.yorum, duzenlenen?.id && duzenlenen.id === y.id ? { opacity: 0.55 } : null]}
                    onLongPress={() => {
                      if (!yorumEylemleri(y).length) return;
                      hafifTitresim();
                      setSeciliYorum(y);
                    }}
                    delayLongPress={350}
                    accessibilityHint={yorumEylemleri(y).length ? 'Diğer seçenekler için basılı tut' : undefined}>
                    <Pressable
                      onPress={() => y.yazarId && router.push({ pathname: '/profil/[id]', params: { id: y.yazarId } } as unknown as Href)}
                      disabled={!y.yazarId}
                      accessibilityRole="button"
                      accessibilityLabel={`${y.yazar} profili`}>
                      <Avatar name={y.yazar} uri={y.avatarUrl} size={34} />
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <View style={styles.yorumUst}>
                        <Text style={[styles.yorumAd, { color: c.text }]} numberOfLines={1}>
                          {y.yazar}
                          {y.motor ? <Text style={[styles.yorumMotor, { color: c.textMuted }]}>{`  ${y.motor}`}</Text> : null}
                        </Text>
                        {y.yazarId ? <KisiGrupEtiketi kullaniciId={y.yazarId} kucuk /> : null}
                        <View style={{ flex: 1 }} />
                        {y.zaman ? (
                          <Text style={[styles.yorumZaman, { color: c.textMuted }]}>
                            {kisaZaman(zamanYazi(y.zaman))}
                            {y.duzenlendi ? ' · düzenlendi' : ''}
                          </Text>
                        ) : null}
                      </View>
                      {y.metin ? <ZenginMetin metin={y.metin} style={[styles.yorumMetin, { color: c.text }]} /> : null}
                      {y.fotoUrl ? (
                        <Pressable onPress={() => setBuyukFoto(y)} accessibilityRole="imagebutton" accessibilityLabel={`${y.yazar} adlı sürücünün yorumundaki fotoğraf, büyüt`} style={[styles.yorumFoto, { backgroundColor: c.kart }]}>
                          <Image source={{ uri: y.fotoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                        </Pressable>
                      ) : null}
                      {y.kullanici && !benimYorum(y) ? (
                        <Pressable onPress={() => yanitla(y)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${y.yazar} adlı sürücüye yanıt ver`} style={styles.yanitla}>
                          <Text style={[styles.yanitlaYazi, { color: c.textMuted }]}>Yanıtla</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : yorumlarHazir ? (
              <Text style={[styles.yorumYok, { color: c.textMuted }]}>Henüz yorum yok. İlk yorumu sen yaz.</Text>
            ) : (
              <ActivityIndicator color={c.primary} style={{ marginTop: 18 }} />
            )}
          </>
        ) : araniyor ? (
          <ActivityIndicator color={c.primary} style={{ marginTop: 40 }} />
        ) : (
          <Text style={[styles.bos, { color: c.textMuted }]}>Bu gönderi artık yok ya da görüntülenemiyor.</Text>
        )}
      </ScrollView>
      {g ? (
        <View style={[styles.yaz, { paddingBottom: klavyeAcik ? 8 : Math.max(insets.bottom, 10) + 6, backgroundColor: c.bg }]}>
          {duzenlenen ? (
            <View style={styles.duzenSerit}>
              <Ikon ad="kalem" boyut={15} renk={c.primary} />
              <Text style={[styles.duzenYazi, { color: c.textMuted }]} numberOfLines={1}>
                Yorumu düzenliyorsun
              </Text>
              <Pressable onPress={duzenlemeyiBirak} hitSlop={10} accessibilityRole="button" accessibilityLabel="Düzenlemeyi bırak">
                <Text style={[styles.duzenVazgec, { color: c.text }]}>Vazgeç</Text>
              </Pressable>
            </View>
          ) : null}
          <EtiketOnerileri oneriler={etiketleme.oneriler} onSec={etiketleme.sec} />
          {foto ? (
            <View style={styles.secilenFoto}>
              <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <Pressable onPress={() => setFoto(null)} disabled={gonderiyor} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fotoğrafı kaldır" style={styles.fotoSil}>
                <Ikon ad="kapat" boyut={13} renk="#FFFFFF" />
              </Pressable>
            </View>
          ) : null}
          <View style={[styles.yazKutu, { backgroundColor: c.kart }]}>
            <Avatar name={kullanici?.ad ?? 'Ben'} uri={benimAvatar} size={30} />
            <TextInput
              ref={girdi}
              onFocus={() => setTimeout(() => kaydirma.current?.scrollToEnd({ animated: true }), 300)}
              value={yorum}
              {...etiketleme.alan}
              placeholder="Yorum yaz..."
              placeholderTextColor="#7A7A7A"
              maxLength={280}
              multiline
              accessibilityLabel="Yorum yaz"
              style={[styles.yazGirdi, { color: c.text }]}
            />
            {!duzenlenen && !foto ? (
              <Pressable onPress={fotoSec} disabled={gonderiyor} hitSlop={8} accessibilityRole="button" accessibilityLabel="Yoruma fotoğraf ekle">
                <Ikon ad="resimEkle" boyut={22} renk={c.textMuted} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={gonder}
              disabled={(!yorum.trim() && !foto) || gonderiyor}
              accessibilityRole="button"
              accessibilityLabel={duzenlenen ? 'Düzenlemeyi kaydet' : 'Yorumu gönder'}
              style={[styles.gonder, { backgroundColor: c.primary, opacity: yorum.trim() || foto ? 1 : 0.45 }]}>
              {gonderiyor ? <ActivityIndicator size="small" color="#111111" /> : <Ikon ad={duzenlenen ? 'tik' : 'gonder'} boyut={19} renk="#111111" />}
            </Pressable>
          </View>
        </View>
      ) : null}
      {g ? <GonderiMenusu g={g} detay istek={istekler[g.id]} gorunur={menuAcik} onKapat={() => setMenuAcik(false)} /> : null}
      <EylemMenusu
        gorunur={!!seciliYorum}
        onKapat={() => setSeciliYorum(null)}
        onizleme={seciliYorum ? <SecimOnizleme ad={seciliYorum.yazar} avatarUrl={seciliYorum.avatarUrl} metin={seciliYorum.metin || 'Fotoğraf'} /> : null}
        satirlar={seciliYorum ? yorumEylemleri(seciliYorum) : []}
      />
      <OnayKutusu
        gorunur={!!silinecek}
        ikon="sil"
        tehlikeli
        baslik="Yorumu sil"
        mesaj={silinecek && !benimYorum(silinecek) ? `${silinecek.yazar} adlı sürücünün yorumu gönderinden kalıcı olarak silinecek.` : 'Yorumun kalıcı olarak silinecek.'}
        onayEtiketi="Sil"
        onOnay={silOnayla}
        onKapat={() => setSilinecek(null)}
      />
      <SikayetSayfasi
        gorunur={!!sikayet}
        baslik="Yorumu şikâyet et"
        nedenler={GONDERI_NEDENLERI}
        onGonder={(neden, not) => (sikayet ? yorumSikayet(sikayet, neden, not) : Promise.resolve('hata' as const))}
        engelle={sikayet?.yazarId && kullanici ? { ad: sikayet.yazar, uygula: async () => !!(await engelle(kullanici.id, sikayet.yazarId!, true)) } : undefined}
        onKapat={() => setSikayet(null)}
      />
      <FotoGoruntuleyici
        adresler={buyukFoto?.fotoUrl ? [buyukFoto.fotoUrl] : []}
        baslangic={buyukFoto?.fotoUrl ? 0 : null}
        sahip={buyukFoto ? { ad: buyukFoto.yazar, avatarUrl: buyukFoto.avatarUrl } : undefined}
        onKapat={() => setBuyukFoto(null)}
      />
    </KeyboardAvoidingView>
  );
}

/** Buluşmaya kimlerin geldiği: üst üste avatarlar ve “Mert, Ece ve Selçuk geliyor”. Adları yalnız sahip ve grup görür. */
function Gelenler({ g, kabul }: { g: AkisGonderisi; kabul: boolean }) {
  const c = useTheme();
  const [liste, setListe] = useState<{ id: string; ad: string; avatarUrl?: string }[] | null>(null);
  const benim = !!g.benim;
  useEffect(() => {
    if (!benim && !kabul) return;
    let iptal = false;
    gelenleriGetir(g.id, benim).then((l) => {
      if (!iptal) setListe(l);
    });
    return () => {
      iptal = true;
    };
  }, [g.id, benim, kabul]);
  const sayi = liste?.length ?? g.geliyorum ?? 0;
  if (!sayi) return null;
  const adlar = (liste ?? []).map((k) => k.ad.split(' ')[0]);
  const yazi =
    adlar.length === 0 ? null : adlar.length === 1 ? (
      <Text><Text style={styles.gelenAd}>{adlar[0]}</Text> geliyor</Text>
    ) : adlar.length <= 3 ? (
      <Text>
        <Text style={styles.gelenAd}>{adlar.slice(0, -1).join(', ')}</Text> ve <Text style={styles.gelenAd}>{adlar[adlar.length - 1]}</Text> geliyor
      </Text>
    ) : (
      <Text>
        <Text style={styles.gelenAd}>{adlar.slice(0, 2).join(', ')}</Text> ve <Text style={styles.gelenAd}>{adlar.length - 2} kişi</Text> daha geliyor
      </Text>
    );
  return (
    <View style={[styles.gelen, { backgroundColor: c.kart }]}>
      {liste && liste.length ? (
        <View style={styles.yigin}>
          {liste.slice(0, 3).map((k, i) => (
            <View key={k.id} style={[styles.yiginOge, { marginLeft: i ? -8 : 0, borderColor: c.kart, zIndex: 3 - i }]}>
              <Avatar name={k.ad} uri={k.avatarUrl} size={26} />
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.gelenSimge, { backgroundColor: `${c.primary}1A` }]}>
          <Ikon ad="grup" boyut={16} renk={c.primary} />
        </View>
      )}
      <Text style={[styles.gelenYazi, { color: c.text }]} numberOfLines={1}>
        {yazi ?? (
          <Text>
            <Text style={styles.gelenAd}>{sayi} kişi</Text> {g.kategori === 'yolcu' ? 'ilgileniyor' : 'katılmak istiyor'}
          </Text>
        )}
      </Text>
    </View>
  );
}

/** Uyarı ayrıntısı: tür, başlık, küçük harita, büyük “Hâlâ orada / Geçti” oylaması ve haritadan kalkma süresi. */
function UyariKarti({ g }: { g: AkisGonderisi }) {
  const c = useTheme();
  const { koyu } = useTema();
  const router = useRouter();
  const { selamDegistir } = useAkisEylemleri();
  const [oy, setOy] = useState<UyariOyu | undefined>(undefined);
  const [selamAcik, setSelamAcik] = useState(false);
  useEffect(() => {
    let iptal = false;
    uyariOyOzeti([g.id]).then((h) => {
      if (!iptal) setOy(h[g.id] ?? { orada: 0, gecti: 0, benim: null });
    });
    return () => {
      iptal = true;
    };
  }, [g.id]);
  const e = etiketBilgisi(g);
  const kirmizi = e.renk;
  const bilgi = uyariBilgisi(g.uyariTuru);
  const pasif = uyariPasifMi(g) || oylaPasifMi(oy);
  const satirlar = g.metin.split('\n');
  const ilk = satirlar[0].trim();
  const baslikVar = ilk.length > 0 && ilk.length <= 60;
  const aciklama = baslikVar ? satirlar.slice(1).join('\n').trim() : g.metin;
  const kalan = useMemo(() => {
    if (!bilgi || !g.olusturma) return null;
    const dk = Math.round((new Date(g.olusturma).getTime() + bilgi.omurSaat * 3600_000 - Date.now()) / 60000);
    if (dk <= 0) return null;
    const sa = Math.floor(dk / 60);
    return sa ? `${sa} sa ${dk % 60} dk` : `${dk} dk`;
  }, [bilgi, g.olusturma]);
  const konumVar = g.enlem != null && g.boylam != null;
  const haritayaGit = () => {
    if (!konumVar || pasif) return;
    hafifTitresim();
    router.navigate({ pathname: '/harita', params: { pin: g.id, lat: String(g.enlem), lng: String(g.boylam), t: String(Date.now()) } } as unknown as Href);
  };
  const oyla = async (orada: boolean) => {
    if (!oy || g.benim) return;
    if (oy.benim === orada) return;
    hafifTitresim();
    const onceki = oy;
    setOy({
      orada: onceki.orada + (orada ? 1 : 0) - (onceki.benim === true ? 1 : 0),
      gecti: onceki.gecti + (orada ? 0 : 1) - (onceki.benim === false ? 1 : 0),
      benim: orada,
    });
    if (!(await uyariOyla(g.id, orada))) {
      setOy(onceki);
      Alert.alert('Oy verilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
      return;
    }
    olay('uyari_oyu', false);
  };
  const yer = g.konum && g.konum !== 'Konum belirtilmedi' ? g.konum : '';
  return (
    <View style={[styles.uyari, { backgroundColor: c.kart, borderTopColor: pasif ? c.textMuted : kirmizi }]}>
      <View style={styles.uyariUst}>
        <View style={styles.uyariTur}>
          {e.ikon ? <Ikon ad={e.ikon} boyut={13} renk={pasif ? c.textMuted : kirmizi} /> : null}
          <Text style={[styles.uyariTurYazi, { color: pasif ? c.textMuted : kirmizi }]}>{(pasif ? `${e.yazi} · kalktı` : e.yazi).toLocaleUpperCase('tr')}</Text>
        </View>
        <Text style={[styles.uyariZaman, { color: c.textMuted }]}>{kisaZaman(g.zaman)}{g.duzenlendi ? ' · düzenlendi' : ''}</Text>
      </View>
      {baslikVar ? <ZenginMetin metin={ilk} etiketsiz={g.anonim || g.resmi} style={[styles.uyariBaslik, { color: c.text }]} /> : null}
      {aciklama ? <ZenginMetin metin={aciklama} etiketsiz={g.anonim || g.resmi} style={[baslikVar ? styles.uyariAciklama : styles.uyariMetin, { color: baslikVar ? '#BDBDBD' : c.text }]} /> : null}
      {g.link ? <LinkDugmesi link={g.link} /> : null}

      {konumVar ? (
        <Pressable onPress={haritayaGit} disabled={pasif} accessibilityRole="button" accessibilityLabel="Haritada göster" style={styles.harita}>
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
            customMapStyle={koyu ? KOYU_STIL : undefined}
            initialRegion={{ latitude: g.enlem!, longitude: g.boylam!, latitudeDelta: 0.03, longitudeDelta: 0.03 }}>
            <Marker coordinate={{ latitude: g.enlem!, longitude: g.boylam! }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={[styles.pinHale, { backgroundColor: `${kirmizi}40` }]}>
                <View style={[styles.pin, { backgroundColor: kirmizi }]}>
                  {e.ikon ? <Ikon ad={e.ikon} boyut={15} renk="#FFFFFF" /> : null}
                </View>
              </View>
            </Marker>
          </MapView>
        </Pressable>
      ) : null}
      {yer ? (
        <Pressable onPress={haritayaGit} disabled={!konumVar || pasif} accessibilityRole="button" accessibilityLabel={`Konum: ${yer}`} style={styles.uyariYer}>
          <Ikon ad="konum" boyut={16} renk={kirmizi} />
          <Text style={[styles.uyariYerYazi, { color: c.text }]} numberOfLines={1}>
            {yer}
          </Text>
          {konumVar && !pasif ? (
            <View style={styles.haritada}>
              <Text style={styles.haritadaYazi}>Haritada</Text>
              <Ikon ad="ileri" boyut={15} renk="#8A8A8A" />
            </View>
          ) : null}
        </Pressable>
      ) : null}

      <View style={styles.oylar}>
        <Pressable
          onPress={() => oyla(true)}
          disabled={!oy || g.benim || pasif}
          accessibilityRole="button"
          accessibilityLabel={`Hâlâ orada, ${oy?.orada ?? 0}`}
          accessibilityState={{ selected: oy?.benim === true }}
          style={[styles.oy, { backgroundColor: `${kirmizi}22`, borderColor: oy?.benim === true ? kirmizi : 'transparent' }, (g.benim || pasif) && { opacity: 0.6 }]}>
          <Ikon ad="goz" boyut={17} renk={kirmizi} />
          <Text style={[styles.oyYazi, { color: kirmizi }]}>Hâlâ orada</Text>
          <Text style={[styles.oySayi, { color: kirmizi }]}>{oy?.orada ?? 0}</Text>
        </Pressable>
        <Pressable
          onPress={() => oyla(false)}
          disabled={!oy || g.benim || pasif}
          accessibilityRole="button"
          accessibilityLabel={`Geçti, ${oy?.gecti ?? 0}`}
          accessibilityState={{ selected: oy?.benim === false }}
          style={[styles.oy, { backgroundColor: oy?.benim === false ? `${c.success}22` : c.kartIc, borderColor: oy?.benim === false ? c.success : 'transparent' }, (g.benim || pasif) && { opacity: 0.6 }]}>
          <Ikon ad="tikDaire" boyut={17} renk={oy?.benim === false ? c.success : c.text} />
          <Text style={[styles.oyYazi, { color: oy?.benim === false ? c.success : c.text }]}>Geçti</Text>
          <Text style={[styles.oySayi, { color: oy?.benim === false ? c.success : c.text }]}>{oy?.gecti ?? 0}</Text>
        </Pressable>
      </View>
      <View style={styles.kalan}>
        <Ikon ad="kumSaati" boyut={14} renk={c.textMuted} />
        <Text style={[styles.kalanYazi, { color: c.textMuted }]}>
          {pasif ? 'Haritadan kalktı; akışta görünmeye devam eder.' : kalan ? `${kalan} sonra haritadan kalkar` : 'Yakında haritadan kalkar'}
        </Text>
      </View>

      <View style={[styles.uyariAlt, { borderTopColor: '#2A2A2A' }]}>
        <Pressable
          onPress={() => g.yazarId && !g.anonim && router.push({ pathname: '/profil/[id]', params: { id: g.yazarId } } as unknown as Href)}
          disabled={!g.yazarId || g.anonim}
          style={styles.bildiren}>
          <Avatar name={g.yazar} uri={g.avatarUrl} size={28} anonim={g.anonim} resmi={g.resmi} />
          <Text style={[styles.bildirenYazi, { color: c.textMuted }]} numberOfLines={1}>
            <Text style={{ color: c.text, fontWeight: '700' }}>{g.yazar}</Text>  bildirdi
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            if (g.selamVerdi) hafifTitresim();
            else basariTitresimi();
            selamDegistir(g.id);
          }}
          onLongPress={() => g.selam > 0 && setSelamAcik(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={g.selamVerdi ? 'Selamı geri al' : 'Selam ver'}
          style={styles.altSayac}>
          <ZaferIsareti boyut={17} renk={g.selamVerdi ? c.primary : '#9A9A9A'} fon={c.kart} dolu />
          <Text style={[styles.altSayi, { color: g.selamVerdi ? c.primary : '#9A9A9A' }]}>{g.selam}</Text>
        </Pressable>
        <View style={styles.altSayac}>
          <Ikon ad="yorum" boyut={17} renk="#9A9A9A" />
          <Text style={[styles.altSayi, { color: '#9A9A9A' }]}>{g.yorumSayisi}</Text>
        </View>
      </View>
      <SelamVerenler gorunur={selamAcik} gonderiId={g.id} sayi={g.selam} onKapat={() => setSelamAcik(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 24 },
  bos: { textAlign: 'center', marginTop: 48, fontSize: 15 },
  gelen: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingHorizontal: 14, height: 52, borderRadius: 16 },
  yigin: { flexDirection: 'row' },
  yiginOge: { borderWidth: 2, borderRadius: 15 },
  gelenSimge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  gelenYazi: { flex: 1, fontSize: 14 },
  gelenAd: { fontWeight: '700' },
  yorumlar: { gap: 18, paddingHorizontal: 6, marginTop: 4 },
  yorum: { flexDirection: 'row', gap: 12 },
  yorumUst: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  yorumAd: { flexShrink: 1, fontSize: 14.5, fontWeight: '700' },
  yorumMotor: { fontSize: 12, fontWeight: '500' },
  yorumZaman: { fontSize: 12 },
  yorumMetin: { fontSize: 14.5, lineHeight: 20.5, marginTop: 2 },
  yorumFoto: { width: 180, height: 180, borderRadius: 14, overflow: 'hidden', marginTop: 7 },
  secilenFoto: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden', marginLeft: 10, marginBottom: 8 },
  fotoSil: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  yanitla: { alignSelf: 'flex-start', paddingTop: 5 },
  yanitlaYazi: { fontSize: 12.5, fontWeight: '700' },
  yorumYok: { fontSize: 14, marginHorizontal: 6, marginTop: 4 },
  duzenSerit: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingBottom: 7 },
  duzenYazi: { flex: 1, fontSize: 13, fontWeight: '600' },
  duzenVazgec: { fontSize: 13, fontWeight: '700' },
  yaz: { paddingHorizontal: 12, paddingTop: 8 },
  yazKutu: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 27, paddingLeft: 10, paddingRight: 8, paddingVertical: 6 },
  yazGirdi: { flex: 1, fontSize: 15.5, maxHeight: 110, paddingTop: Platform.OS === 'ios' ? 8 : 4, paddingBottom: Platform.OS === 'ios' ? 8 : 4 },
  gonder: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  uyari: { borderRadius: 22, borderTopWidth: 3, paddingTop: 13, paddingHorizontal: 16, paddingBottom: 4 },
  uyariUst: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  uyariTur: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  uyariTurYazi: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2 },
  uyariZaman: { fontSize: 12.5 },
  uyariBaslik: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, marginTop: 6 },
  uyariAciklama: { fontSize: 14.5, lineHeight: 20.5, marginTop: 4 },
  uyariMetin: { fontSize: 16, lineHeight: 22.5, marginTop: 8 },
  harita: { height: 120, borderRadius: 16, overflow: 'hidden', marginTop: 12 },
  pinHale: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pin: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  uyariYer: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, marginTop: 4 },
  uyariYerYazi: { flex: 1, fontSize: 14.5, fontWeight: '700' },
  haritada: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  haritadaYazi: { color: '#8A8A8A', fontSize: 12.5 },
  oylar: { flexDirection: 'row', gap: 8 },
  oy: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 48, borderRadius: 14, borderWidth: 1.5 },
  oyYazi: { fontSize: 14.5, fontWeight: '700' },
  oySayi: { fontSize: 14.5, fontWeight: '800' },
  kalan: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, marginBottom: 12 },
  kalanYazi: { fontSize: 12.5 },
  uyariAlt: { flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, height: 52 },
  bildiren: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bildirenYazi: { flex: 1, fontSize: 14 },
  altSayac: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  altSayi: { fontSize: 13.5, fontWeight: '600' },
});
