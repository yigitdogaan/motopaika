import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { AltCizgiSekmeler, Bolum, EkranBasligi } from '@/components/ekran';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { OnayKutusu } from '@/components/onay-kutusu';
import { yolTarifi } from '@/components/surus-bileti';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { ZenginMetin } from '@/components/zengin-metin';
import { bulusmaMi, pasifMi, useAkis, type AkisGonderisi } from '@/lib/akis';
import { GRUP_TURLERI, SISTEM_TURLERI, useBildirim, type Bildirim, type BildirimTuru } from '@/lib/bildirim';
import { useOturum } from '@/lib/oturum';
import { takipDegistir } from '@/lib/profil';
import { puanSorunKaydet } from '@/lib/puan';
import { odaIdBul, sahipIstekleri } from '@/lib/sohbet';
import { supabase } from '@/lib/supabase';
import { geriBildirimlerim, geriBildirimVer } from '@/lib/surus';
import { hafifTitresim } from '@/lib/titresim';
import { kalanSure } from '@/lib/zaman';
import { useTheme } from '@/theme';

const IKON: Record<BildirimTuru, IkonAdi> = {
  ride_request: 'grupEkle',
  ride_accepted: 'tik',
  ride_declined: 'kapat',
  salute: 'el',
  comment: 'yorum',
  comment_reply: 'yorum',
  mention: 'bahset',
  follow_post: 'korna',
  new_follower: 'kisiEkle',
  invite_joined: 'kisiEkle',
  warning: 'uyari',
  post_removed: 'sil',
  account_suspended: 'uyari',
  account_banned: 'uyari',
  ride_cancelled: 'kapat',
  ride_updated: 'takvimSaat',
  ride_reminder: 'saat',
  ride_feedback: 'tik',
  new_ride: 'motor',
  ride_weather: 'hava',
  daily_weather: 'hava',
  staff_urgent: 'kalkan',
  staff_overdue: 'kalkan',
  staff_digest: 'kalkan',
  report_reviewed: 'tik',
  announcement: 'korna',
  group_application: 'kalkan',
  group_approved: 'tik',
  group_rejected: 'kapat',
  group_change_result: 'etiket',
  group_join_request: 'grupEkle',
  group_join_accepted: 'tik',
  group_join_declined: 'kapat',
  group_removed: 'kapat',
  group_role: 'kalkan',
  group_transfer: 'kisiOk',
  group_closed: 'grup',
};
const GUNLER = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
const gunBasi = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function bolum(iso: string): string {
  const fark = Math.round((gunBasi(new Date()) - gunBasi(new Date(iso))) / 86400000);
  return fark <= 0 ? 'Bugün' : fark === 1 ? 'Dün' : 'Daha eski';
}
const kisa = (z: string) => z.replace(' önce', '').replace(/(\d+) gün$/, '$1 g');

/** Aynı gönderiye gelen yorumlar tek satırda toplanır. */
type Satir = Bildirim & { digerleri: Bildirim[] };

/** Bildirimler: en üstte yaklaşan sürüş bileti ve katılma istekleri kısayolu; altta çerçevesiz satırlar. */
export default function Bildirimler() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const { gonderiler, istekler } = useAkis();
  const { bildirimler, okunmamis, yukleniyor, yenile, okunduYap, okunduYapCok, hepsiniOkunduYap, sil } = useBildirim();
  const [sekme, setSekme] = useState<'hepsi' | 'okunmamis'>('hepsi');
  const [silinecek, setSilinecek] = useState<Bildirim | null>(null);

  // Ekranda görünen bildirimler biriktirilir; ekrandan çıkınca tek seferde okundu yapılır (bakarken nokta yerinde kalır).
  const goruldu = useRef(new Set<string>());
  const okunduCokRef = useRef(okunduYapCok);
  useEffect(() => {
    okunduCokRef.current = okunduYapCok;
  }, [okunduYapCok]);
  const gorulenleriIsle = useCallback(() => {
    if (!goruldu.current.size) return;
    okunduCokRef.current([...goruldu.current]);
    goruldu.current.clear();
  }, []);
  useEffect(() => {
    const abone = AppState.addEventListener('change', (d) => {
      if (d !== 'active') gorulenleriIsle();
    });
    return () => {
      abone.remove();
      gorulenleriIsle();
    };
  }, [gorulenleriIsle]);
  const [gorunurlar] = useState(() => ({ viewableItems }: { viewableItems: { item?: Satir | null; isViewable?: boolean }[] }) => {
    for (const v of viewableItems) {
      const b = v.item;
      // SectionList başlık satırları da bildirilir (item bir bölümdür); yalnız gerçek bildirim satırları işlenir.
      if (b && typeof b.id === 'string' && Array.isArray(b.digerleri) && v.isViewable !== false) for (const x of [b, ...b.digerleri]) if (!x.okundu) goruldu.current.add(x.id);
    }
  });
  const [gorunurlukAyari] = useState({ itemVisiblePercentThreshold: 60, minimumViewTime: 500 });
  const [yenileniyor, setYenileniyor] = useState(false);
  const cekYenile = async () => {
    setYenileniyor(true);
    try {
      await yenile();
    } finally {
      setYenileniyor(false);
    }
  };

  // Bekleyen katılma istekleri (sahibi olduğum buluşmalara): Mesajlar'a kısayol satırı.
  const [bekleyenSayi, setBekleyenSayi] = useState(0);
  const benimBuluslar = useMemo(() => gonderiler.filter((g) => g.benim && bulusmaMi(g.kategori) && !pasifMi(g)).map((g) => g.id).join(','), [gonderiler]);
  useEffect(() => {
    if (!supabase || !benimBuluslar) return setBekleyenSayi(0);
    let iptal = false;
    Promise.all(benimBuluslar.split(',').map((p) => sahipIstekleri(p))).then((l) => {
      if (!iptal) setBekleyenSayi(l.flat().length);
    });
    return () => {
      iptal = true;
    };
  }, [benimBuluslar]);

  // Yaklaşan sürüş: benim ya da katıldığım, 3 saat içinde başlayacak planlı buluşma.
  const yaklasan = useMemo<AkisGonderisi | undefined>(() => {
    const simdi = Date.now();
    return gonderiler
      .filter((g) => bulusmaMi(g.kategori) && g.surusTuru === 'planli' && g.baslangic && (g.benim || istekler[g.id] === 'accepted'))
      .filter((g) => {
        const t = new Date(g.baslangic!).getTime();
        return t > simdi - 15 * 60_000 && t < simdi + 3 * 3600_000;
      })
      .sort((a, b) => a.baslangic!.localeCompare(b.baslangic!))[0];
  }, [gonderiler, istekler]);

  // Sürüş sonrası geri bildirim.
  const [geriBildirim, setGeriBildirim] = useState<Record<string, boolean>>({});
  const geriImza = useMemo(() => [...new Set(bildirimler.filter((b) => b.tur === 'ride_feedback' && b.postId).map((b) => b.postId!))].join(','), [bildirimler]);
  useEffect(() => {
    if (!supabase || !geriImza) return;
    let iptal = false;
    geriBildirimlerim(geriImza.split(',')).then((h) => {
      if (!iptal) setGeriBildirim((o) => ({ ...o, ...h }));
    });
    return () => {
      iptal = true;
    };
  }, [geriImza]);
  const geriVer = async (b: Bildirim, iyi: boolean) => {
    if (!b.postId) return;
    if (await geriBildirimVer(b.postId, iyi)) {
      setGeriBildirim((o) => ({ ...o, [b.postId!]: iyi }));
      okunduYap(b.id);
      if (!iyi) puanSorunKaydet();
      if (!iyi) Alert.alert('Geri bildirimin alındı', 'Ciddi bir sorun yaşadıysan sürücüyü profilinden şikâyet edebilirsin.');
    } else Alert.alert('İşlem yapılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
  };

  // Yeni takipçiler: onları takip ediyor muyum? ("Sen de takip et")
  const [takipEttiklerim, setTakipEttiklerim] = useState<Set<string>>(new Set());
  const takipciImza = useMemo(() => [...new Set(bildirimler.filter((b) => (b.tur === 'new_follower' || b.tur === 'invite_joined') && b.aktorId).map((b) => b.aktorId!))].join(','), [bildirimler]);
  useEffect(() => {
    const db = supabase;
    if (!db || !takipciImza || !kullanici) return;
    let iptal = false;
    Promise.resolve(db.from('follows').select('followed_id').eq('follower_id', kullanici.id).in('followed_id', takipciImza.split(','))).then(({ data }) => {
      if (!iptal) setTakipEttiklerim(new Set(((data ?? []) as { followed_id: string }[]).map((r) => r.followed_id)));
    });
    return () => {
      iptal = true;
    };
  }, [takipciImza, kullanici]);
  const geriTakip = async (aktor: string) => {
    if (!kullanici) return;
    hafifTitresim();
    setTakipEttiklerim((s) => new Set([...s, aktor]));
    if (!(await takipDegistir(kullanici.id, aktor, true))) setTakipEttiklerim((s) => new Set([...s].filter((x) => x !== aktor)));
  };

  // Liste: katılma istekleri Mesajlar'da (burada tekrar edilmez); aynı gönderiye gelen yorumlar tek satırda.
  const satirlar = useMemo<Satir[]>(() => {
    const kaynak = bildirimler.filter((b) => b.tur !== 'ride_request' && (sekme === 'hepsi' || !b.okundu));
    const sonuc: Satir[] = [];
    for (const b of kaynak) {
      if ((b.tur === 'comment' || b.tur === 'comment_reply') && b.postId) {
        const var_ = sonuc.find((x) => x.tur === b.tur && x.postId === b.postId && bolum(x.olusturma) === bolum(b.olusturma));
        if (var_) {
          var_.digerleri.push(b);
          continue;
        }
      }
      sonuc.push({ ...b, digerleri: [] });
    }
    return sonuc;
  }, [bildirimler, sekme]);
  const bolumler = useMemo(() => {
    const harita = new Map<string, Satir[]>();
    for (const b of satirlar) harita.set(bolum(b.olusturma), [...(harita.get(bolum(b.olusturma)) ?? []), b]);
    return ['Bugün', 'Dün', 'Daha eski'].filter((k) => harita.has(k)).map((k) => ({ title: k, data: harita.get(k)! }));
  }, [satirlar]);

  const gonderiyeGit = (postId: string) => router.push({ pathname: '/gonderi/[id]', params: { id: postId } } as unknown as Href);
  const profileGit = (id: string) => router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href);
  const grubaGit = async (postId: string) => {
    const oda = supabase ? await odaIdBul(postId) : null;
    if (oda) router.push({ pathname: '/sohbet/[id]', params: { id: oda } } as unknown as Href);
    else gonderiyeGit(postId);
  };
  const ac = async (b: Satir) => {
    for (const x of [b, ...b.digerleri]) okunduYap(x.id);
    if (SISTEM_TURLERI.includes(b.tur)) return;
    // Genel duyurunun gidecek yeri yoktur; Roteri gönderisinin bildirimi gönderiyi açar.
    if (b.tur === 'announcement') return b.postId ? gonderiyeGit(b.postId) : undefined;
    if (GRUP_TURLERI.includes(b.tur)) {
      if (b.tur === 'group_application') return router.push('/yonetim' as Href);
      if (!b.grupId) return;
      if (b.tur === 'group_join_request') return router.push({ pathname: '/grup/[id]/yonet', params: { id: b.grupId } } as unknown as Href);
      return router.push({ pathname: '/grup/[id]', params: { id: b.grupId } } as unknown as Href);
    }
    if (b.tur === 'new_follower' || b.tur === 'invite_joined') return b.aktorId ? profileGit(b.aktorId) : undefined;
    if (!b.postId) return;
    if (b.tur === 'ride_accepted' || b.tur === 'ride_reminder') return grubaGit(b.postId);
    gonderiyeGit(b.postId);
  };
  const rozetRenk = (t: BildirimTuru) => (t === 'ride_accepted' || t === 'report_reviewed' || t === 'group_approved' || t === 'group_join_accepted' ? c.success : t === 'group_rejected' || t === 'group_join_declined' || t === 'group_removed' || t === 'group_closed' || t === 'ride_declined' || t === 'account_banned' || t === 'post_removed' || t === 'ride_cancelled' || SISTEM_TURLERI.includes(t) ? c.kirmizi : c.primary);

  const yaklasanBilet = yaklasan ? (() => {
    const d = new Date(yaklasan.baslangic!);
    const fark = Math.round((gunBasi(d) - gunBasi(new Date())) / 86400000);
    const kalan = kalanSure(d);
    return (
      <View style={[styles.bilet, { backgroundColor: '#1E1B12', borderColor: '#3A3320' }]}>
        <View style={styles.biletSol}>
          <Text style={[styles.biletGun, { color: c.primary }]}>{fark <= 0 ? 'BUGÜN' : fark === 1 ? 'YARIN' : GUNLER[d.getDay()]}</Text>
          <Text style={[styles.biletSaat, { color: c.text }]}>{`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`}</Text>
        </View>
        <View style={[styles.biletAyrac, { borderColor: '#3A3320' }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.biletBaslik, { color: c.text }]} numberOfLines={1}>{kalan ? `${yaklasan.kategori === 'yolcu' ? 'Sürüşün' : 'Sürüşün'} ${kalan} içinde başlıyor` : 'Buluşma saati geldi'}</Text>
          <Text style={[styles.biletAlt, { color: c.textMuted }]} numberOfLines={1}>{[yaklasan.metin.split('\n')[0], (yaklasan.konum || '').split(',')[0]].filter(Boolean).join(' · ')}</Text>
          <View style={styles.biletDugmeler}>
            <Dugme etiket="Grubu aç" tur="koyu" boy="kucuk" onPress={() => grubaGit(yaklasan.id)} />
            {yaklasan.enlem != null && yaklasan.boylam != null ? <Dugme etiket="Yol tarifi" ikon="navigasyon" boy="kucuk" onPress={() => yolTarifi(yaklasan.enlem!, yaklasan.boylam!)} /> : null}
          </View>
        </View>
      </View>
    );
  })() : null;

  const ust = (
    <View style={{ gap: 10, paddingTop: 12 }}>
      {sekme === 'hepsi' ? yaklasanBilet : null}
      {bekleyenSayi > 0 ? (
        <Pressable onPress={() => router.navigate('/mesajlar' as Href)} accessibilityRole="button" style={[styles.istekSatir, { backgroundColor: c.kart }]}>
          <View style={[styles.istekSimge, { backgroundColor: `${c.primary}1A` }]}>
            <Ikon ad="grupEkle" boyut={18} renk={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.istekBaslik, { color: c.text }]}>{`${bekleyenSayi} katılma isteği`}</Text>
            <Text style={[styles.istekAlt, { color: c.textMuted }]}>Mesajlar’da onayını bekliyor</Text>
          </View>
          <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi
        baslik="Bildirimler"
        geri
        sag={
          okunmamis > 0 ? (
            <Pressable onPress={hepsiniOkunduYap} hitSlop={10} accessibilityRole="button">
              <Text style={[styles.hepsi, { color: c.primary }]}>Tümünü oku</Text>
            </Pressable>
          ) : undefined
        }
      />
      <AltCizgiSekmeler
        sekmeler={[
          { id: 'hepsi' as const, ad: 'Tümü' },
          { id: 'okunmamis' as const, ad: 'Okunmamış', sayi: okunmamis || '' },
        ]}
        secili={sekme}
        onSec={setSekme}
      />
      <SectionList
        sections={bolumler}
        keyExtractor={(b) => b.id}
        stickySectionHeadersEnabled={false}
        onViewableItemsChanged={gorunurlar}
        viewabilityConfig={gorunurlukAyari}
        refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={cekYenile} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.kart} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30, flexGrow: 1 }}
        ListHeaderComponent={ust}
        ListEmptyComponent={
          yukleniyor ? (
            <IskeletListe />
          ) : yaklasan || bekleyenSayi ? undefined : (
            <BosDurum
              ikon="zil"
              baslik={sekme === 'okunmamis' ? 'Okunmamış bildirimin yok' : 'Henüz bildirimin yok'}
              metin={sekme === 'okunmamis' ? 'Hepsini okudun.' : 'Selam, yorum, yeni takipçi ve sürüş haberleri burada görünür.'}
            />
          )
        }
        renderSectionHeader={({ section }) => <Bolum baslik={section.title} style={{ marginTop: 20, marginBottom: 4, marginHorizontal: 2 }} />}
        renderItem={({ item: b }) => {
          const okunmadi = !b.okundu || b.digerleri.some((x) => !x.okundu);
          const kisiler = [b.aktorAd, ...b.digerleri.map((x) => x.aktorAd)].filter((a, i, l) => l.indexOf(a) === i);
          const yorumSayisi = b.digerleri.length + 1;
          const baslik =
            b.digerleri.length > 0 ? (
              <Text>
                <Text style={styles.kalin}>{kisiler[0]}</Text>
                {kisiler.length > 1 ? <Text>{kisiler.length === 2 ? ' ve ' : ', '}<Text style={styles.kalin}>{kisiler.length === 2 ? kisiler[1] : `${kisiler.length - 1} kişi`}</Text></Text> : null}
                {` gönderine ${yorumSayisi} yorum yaptı`}
              </Text>
            ) : b.tur === 'announcement' || GRUP_TURLERI.includes(b.tur) ? (
              <Text style={styles.kalin}>{b.baslik ?? b.metin}</Text>
            ) : (
              <Text>
                <Text style={styles.kalin}>{b.aktorAd}</Text> {(b.metin ?? '').slice((b.aktorAd ?? '').length).trim()}
              </Text>
            );
          const alt = [b.gonderiOzeti && b.tur !== 'announcement' ? `“${b.gonderiOzeti}”` : (b.tur === 'new_follower' || b.tur === 'invite_joined') && b.aktorKullanici ? `@${b.aktorKullanici}` : '', kisa(b.zaman)].filter(Boolean).join(' · ');
          return (
            <Pressable onPress={() => ac(b)} onLongPress={() => setSilinecek(b)} accessibilityRole="button" accessibilityLabel={`${b.metin ?? ''}. ${b.zaman}`} style={({ pressed }) => [styles.satir, pressed && { opacity: 0.7 }]}>
              <Pressable onPress={() => (b.aktorId && !SISTEM_TURLERI.includes(b.tur) ? profileGit(b.aktorId) : ac(b))} accessibilityRole="button" accessibilityLabel={`${b.aktorAd}`}>
                {b.tur === 'announcement' && b.postId ? (
                  <Avatar name="Roteri" size={44} resmi />
                ) : b.tur === 'announcement' ? (
                  <View style={[styles.sistem, { backgroundColor: `${c.primary}1F` }]}>
                    <Ikon ad="korna" dolu boyut={22} renk={c.primary} />
                  </View>
                ) : GRUP_TURLERI.includes(b.tur) && !b.aktorId ? (
                  <View style={[styles.sistem, { backgroundColor: `${c.primary}1F` }]}>
                    <Ikon ad="grup" boyut={22} renk={c.primary} />
                  </View>
                ) : SISTEM_TURLERI.includes(b.tur) ? (
                  <View style={[styles.sistem, { backgroundColor: `${c.kirmizi}1F` }]}>
                    <Ikon ad="kalkan" boyut={22} renk={c.kirmizi} />
                  </View>
                ) : (
                  <Avatar name={b.aktorAd} uri={b.aktorAvatar} size={44} />
                )}
                {b.tur !== 'announcement' ? <View style={[styles.rozet, { backgroundColor: rozetRenk(b.tur), borderColor: c.bg }]}>
                  {b.tur === 'salute' ? <ZaferIsareti boyut={12} renk="#111111" fon={rozetRenk(b.tur)} dolu /> : <Ikon ad={IKON[b.tur] ?? 'zil'} boyut={11} renk="#111111" />}
                </View> : null}
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={[styles.metin, { color: c.text }]}>{baslik}</Text>
                {b.govde ? <ZenginMetin metin={b.govde} etiketsiz style={[styles.govde, { color: c.text }]} numberOfLines={4} /> : null}
                {alt ? <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>{alt}</Text> : null}
                {(b.tur === 'new_follower' || b.tur === 'invite_joined') && b.aktorId && !takipEttiklerim.has(b.aktorId) && kullanici ? (
                  <Dugme etiket="Sen de takip et" boy="kucuk" onPress={() => geriTakip(b.aktorId!)} style={styles.eylem} />
                ) : null}
                {b.tur === 'ride_feedback' && b.postId ? (
                  geriBildirim[b.postId] !== undefined ? (
                    <View>
                      <Text style={[styles.durum, { color: c.success }]}>Teşekkürler, geri bildirimin alındı</Text>
                      {geriBildirim[b.postId] && !b.ilanTuru ? (
                        <View style={styles.eylemler}>
                          <Dugme etiket="Hikâyende paylaş" ikon="paylas" tur="koyu" boy="kucuk" onPress={() => router.push(`/surus-gorsel?id=${b.postId}` as Href)} />
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.eylemler}>
                      <Dugme etiket="İyiydi" boy="kucuk" onPress={() => geriVer(b, true)} />
                      <Dugme etiket="Sorun oldu" tur="koyu" boy="kucuk" onPress={() => geriVer(b, false)} />
                    </View>
                  )
                ) : null}
              </View>
              {okunmadi ? <View style={[styles.nokta, { backgroundColor: c.primary }]} /> : null}
            </Pressable>
          );
        }}
      />
      <OnayKutusu
        gorunur={!!silinecek}
        ikon="sil"
        tehlikeli
        baslik="Bildirimi sil"
        mesaj="Bu bildirim listeden kaldırılsın mı?"
        onayEtiketi="Sil"
        onOnay={() => {
          if (silinecek) sil(silinecek.id);
          setSilinecek(null);
        }}
        onKapat={() => setSilinecek(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  hepsi: { fontSize: 14, fontWeight: '700' },
  bilet: { flexDirection: 'row', borderRadius: 18, borderWidth: 1, paddingVertical: 12, paddingRight: 12 },
  biletSol: { width: 78, alignItems: 'center', justifyContent: 'center' },
  biletGun: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.1 },
  biletSaat: { fontSize: 22, fontWeight: '800' },
  biletAyrac: { borderLeftWidth: 1.5, borderStyle: 'dashed', marginRight: 12 },
  biletBaslik: { fontSize: 15, fontWeight: '700' },
  biletAlt: { fontSize: 12.5, marginTop: 2 },
  biletDugmeler: { flexDirection: 'row', gap: 8, marginTop: 10 },
  istekSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16 },
  istekSimge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  istekBaslik: { fontSize: 15, fontWeight: '700' },
  istekAlt: { fontSize: 12.5, marginTop: 1 },
  satir: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10 },
  sistem: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rozet: { position: 'absolute', right: -4, bottom: -4, width: 21, height: 21, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  metin: { fontSize: 14.5, lineHeight: 20 },
  kalin: { fontWeight: '700' },
  govde: { fontSize: 13.5, lineHeight: 19, marginTop: 3 },
  alt: { fontSize: 12.5, marginTop: 3 },
  eylem: { alignSelf: 'flex-start', marginTop: 8 },
  eylemler: { flexDirection: 'row', gap: 8, marginTop: 8 },
  durum: { fontSize: 12.5, fontWeight: '700', marginTop: 6 },
  nokta: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
});
