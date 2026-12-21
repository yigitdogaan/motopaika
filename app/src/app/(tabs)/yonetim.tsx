import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { BosDurum } from '@/components/bos-durum';
import { AltCizgiSekmeler, BaslikSimgesi, EkranBasligi } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { useBildirim } from '@/lib/bildirim';
import { useDuyuruYetkisi } from '@/lib/duyuru';
import { grupBasvurulari, type GrupBasvurusu } from '@/lib/grup-yonetim';
import {
  beklemeMetni,
  gecikmisMi,
  sikayetGeriAl,
  sonIslemAl,
  yonetimKuyrugu,
  yonetimSayilari,
  type KuyrukDurumu,
  type KuyrukSatiri,
  type Sayilar,
  type SonIslem,
} from '@/lib/yonetim-takip';
import { useTheme } from '@/theme';

const dkSaat = (dk: number) => (dk < 60 ? `${dk} dk` : `${Math.round(dk / 60)} sa`);

/** Yönetim sekmesi: yalnız yetkili hesaplarda görünür. Açık şikâyet kuyruğu; en acil ve en eski üstte. */
export default function Yonetim() {
  const c = useTheme();
  const router = useRouter();
  const duyuruYetkisi = useDuyuruYetkisi();
  const bosluk = useAltMenuBosluk();
  const { okunmamis } = useBildirim();
  const [islenenSayi, setIslenenSayi] = useState<number | null>(null);
  const [durum, setDurum] = useState<KuyrukDurumu>('open');
  // Grup başvuruları ayrı sekmede (şikâyet kuyruğundan bağımsız yüklenir).
  const [grupSekme, setGrupSekme] = useState(false);
  const [basvurular, setBasvurular] = useState<GrupBasvurusu[] | null>(null);
  const [liste, setListe] = useState<KuyrukSatiri[] | null>(null);
  const [sayilar, setSayilar] = useState<Sayilar | null>(null);
  const [hata, setHata] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [geriAl, setGeriAl] = useState<SonIslem | null>(null);
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);

  const yukle = useCallback(async () => {
    try {
      grupBasvurulari().then(setBasvurular).catch(() => setBasvurular((o) => o ?? []));
      const [l, s] = await Promise.all([yonetimKuyrugu(durum), yonetimSayilari()]);
      setListe(l);
      setSayilar(s);
      if (durum === 'handled') setIslenenSayi(l.length);
      setHata(false);
    } catch {
      setHata(true);
      setListe((onceki) => onceki ?? []);
    }
  }, [durum]);

  useEffect(() => {
    setListe(null);
  }, [durum]);

  useFocusEffect(
    useCallback(() => {
      yukle();
      const s = sonIslemAl();
      if (s) {
        setGeriAl(s);
        if (zamanlayici.current) clearTimeout(zamanlayici.current);
        zamanlayici.current = setTimeout(() => setGeriAl(null), 8000);
      }
    }, [yukle]),
  );
  useEffect(() => () => {
    if (zamanlayici.current) clearTimeout(zamanlayici.current);
  }, []);

  const cekYenile = async () => {
    setYenileniyor(true);
    try {
      await yukle();
    } finally {
      setYenileniyor(false);
    }
  };

  const geriAlDokun = async () => {
    const s = geriAl;
    setGeriAl(null);
    if (!s) return;
    try {
      await sikayetGeriAl(s.tur, s.id);
    } catch {
      // Süre dolduysa sessizce geçilir; liste yine yenilenir.
    }
    yukle();
  };

  const ac = (k: KuyrukSatiri) => router.push({ pathname: '/yonetim-detay', params: { tur: k.tur, id: k.id } } as unknown as Href);
  const acik = sayilar?.acik ?? 0;

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi
        baslik="Yönetim"
        sag={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
            {duyuruYetkisi ? <BaslikSimgesi ad="korna" etiket="Genel duyuru gönder" onPress={() => router.push('/duyuru' as Href)} /> : null}
            <BaslikSimgesi ad="zil" etiket={okunmamis ? `Bildirimler, ${okunmamis} okunmamış` : 'Bildirimler'} rozet={okunmamis > 0} onPress={() => router.push('/bildirimler' as Href)} />
          </View>
        }
      />
      <AltCizgiSekmeler
        sekmeler={[
          { id: 'open' as KuyrukDurumu | 'gruplar', ad: 'Açık', sayi: acik || '' },
          { id: 'handled' as KuyrukDurumu | 'gruplar', ad: 'İşlenen', sayi: islenenSayi || '' },
          { id: 'gruplar' as KuyrukDurumu | 'gruplar', ad: 'Grup başvuruları', sayi: basvurular?.length || '' },
        ]}
        secili={grupSekme ? 'gruplar' : durum}
        onSec={(s) => {
          if (s === 'gruplar') return setGrupSekme(true);
          setGrupSekme(false);
          setDurum(s);
        }}
      />
      {grupSekme ? (
        <FlatList
          data={basvurular ?? []}
          keyExtractor={(b) => `${b.tur}:${b.id}`}
          refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={cekYenile} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.kart} />}
          contentContainerStyle={[styles.icerik, { paddingBottom: bosluk + 10 }]}
          ListEmptyComponent={
            basvurular === null ? (
              <IskeletListe />
            ) : (
              <BosDurum ikon="grup" renk={c.success} baslik="Bekleyen başvuru yok" metin="Yeni grup başvuruları ve ad/etiket talepleri burada görünür." />
            )
          }
          renderItem={({ item: b }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/yonetim-grup', params: { id: b.id } } as unknown as Href)}
              accessibilityRole="button"
              accessibilityLabel={`${b.tur === 'basvuru' ? 'Grup başvurusu' : 'Ad ya da etiket talebi'}: ${b.ad}`}
              style={({ pressed }) => [styles.kart, { backgroundColor: c.kart }, pressed && { opacity: 0.85 }]}>
              <View style={styles.kartUst}>
                <View style={[styles.nokta, { backgroundColor: b.tur === 'basvuru' ? c.primary : '#38BDF8' }]} />
                <Text numberOfLines={1} style={[styles.neden, { color: c.text }]}>{b.tur === 'basvuru' ? 'Grup başvurusu' : 'Ad / etiket talebi'}</Text>
                <Text style={[styles.zaman, { color: gecikmisMi(b.zaman) ? c.kirmizi : c.textMuted }]}>{beklemeMetni(b.zaman)}</Text>
              </View>
              <Text numberOfLines={1} style={[styles.metin, { color: c.text }]}>{`${b.ad} #${b.etiket}`}</Text>
              <Text numberOfLines={1} style={[styles.metaYazi, { color: c.textMuted }]}>
                {[`@${b.basvuranKullanici ?? ''}`, b.sehir, b.tur === 'degisiklik' ? `şu an: ${b.eskiAd} #${b.eskiEtiket}` : null].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          )}
        />
      ) : (
      <FlatList
        data={liste ?? []}
        keyExtractor={(k) => `${k.tur}:${k.id}`}
        refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={cekYenile} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.kart} />}
        contentContainerStyle={[styles.icerik, { paddingBottom: bosluk + 10 }]}
        ListHeaderComponent={
          durum === 'open' && sayilar && sayilar.acik > 0 ? (
            <Text style={[styles.ozet, { color: c.textMuted }]}>
              <Text style={{ color: c.text, fontWeight: '800' }}>{sayilar.acik}</Text> açık
              {sayilar.acil ? <Text>{'  ·  '}<Text style={{ color: c.kirmizi, fontWeight: '800' }}>{sayilar.acil}</Text><Text style={{ color: c.kirmizi }}> acil</Text></Text> : null}
              {'  ·  '}ort. <Text style={{ color: c.text, fontWeight: '800' }}>{dkSaat(sayilar.ortBeklemeDk)}</Text> bekleme
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          liste === null ? (
            <IskeletListe />
          ) : hata ? (
            <BosDurum ikon="bilgi" baslik="Liste yüklenemedi" metin="Bağlantını kontrol edip aşağı çekerek yenile." />
          ) : (
            <BosDurum
              ikon="kalkan"
              renk={c.success}
              baslik={durum === 'open' ? 'Her şey yolunda' : 'Son 7 günde işlenen yok'}
              metin={durum === 'open' ? 'Bekleyen şikâyet yok. Yeni şikâyet gelince burada görünür; acil olanlar için bildirim alırsın.' : 'İşlediğin şikâyetler burada 7 gün kalır.'}
              eylem={durum === 'open' ? 'İşlenenlere bak' : undefined}
              onEylem={durum === 'open' ? () => setDurum('handled') : undefined}
            />
          )
        }
        renderItem={({ item: k }) => {
          const nokta = k.acil ? c.kirmizi : k.tur === 'profil' ? '#38BDF8' : k.tur === 'mesaj' ? '#A78BFA' : c.primary;
          const geciken = durum === 'open' && gecikmisMi(k.ilkSikayet);
          const nedenler = Object.entries(k.nedenler).sort((a, b) => b[1] - a[1]).map(([n]) => n);
          const baslik = `${k.acil ? 'Acil · ' : ''}${nedenler[0] ?? 'Belirtilmedi'}${nedenler.length > 1 ? ` +${nedenler.length - 1}` : ''}`;
          const alt = [k.tur === 'gonderi' ? 'Gönderi' : k.tur === 'mesaj' ? 'Mesaj' : 'Profil', `@${k.yazarKullanici}`, k.ustlenenAd ? (k.ustlenenBen ? 'Sen bakıyorsun' : `${k.ustlenenAd} bakıyor`) : `${k.sikayetSayisi} şikâyet`, k.oncekiYaptirim ? `${k.oncekiYaptirim} yaptırım` : '', k.kaldirildi ? 'gizli' : ''].filter(Boolean).join(' · ');
          return (
            <Pressable
              onPress={() => ac(k)}
              accessibilityRole="button"
              accessibilityLabel={`${baslik}, ${k.sikayetSayisi} şikâyet`}
              style={({ pressed }) => [styles.kart, { backgroundColor: c.kart }, pressed && { opacity: 0.85 }]}>
              <View style={styles.kartUst}>
                <View style={[styles.nokta, { backgroundColor: nokta }]} />
                <Text numberOfLines={1} style={[styles.neden, { color: c.text }]}>{baslik}</Text>
                <Text style={[styles.zaman, { color: geciken ? c.kirmizi : c.textMuted }, geciken && { fontWeight: '800' }]}>
                  {durum === 'open' ? beklemeMetni(k.ilkSikayet) : `${beklemeMetni(k.sonIslem)} önce`}
                </Text>
              </View>
              <Text numberOfLines={2} style={[styles.metin, { color: c.text }]}>
                {k.tur === 'profil' ? `“Profil: ${k.onizleme}”` : `“${k.onizleme}”`}
              </Text>
              <Text numberOfLines={1} style={[styles.metaYazi, { color: c.textMuted }]}>{alt}</Text>
            </Pressable>
          );
        }}
      />
      )}
      {geriAl ? (
        <View style={[styles.snack, { backgroundColor: c.kart, borderColor: c.ayirac, bottom: bosluk }]}>
          <Text style={[styles.snackYazi, { color: c.text }]}>{geriAl.metin}</Text>
          <Pressable onPress={geriAlDokun} accessibilityRole="button" accessibilityLabel="Geri al" hitSlop={10} style={styles.snackDugme}>
            <Ikon ad="geri" boyut={16} renk={c.primary} />
            <Text style={[styles.snackGeri, { color: c.primary }]}>GERİ AL</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 12, gap: 10, flexGrow: 1 },
  ozet: { fontSize: 14, marginHorizontal: 4, marginBottom: 2 },
  kart: { borderRadius: 18, padding: 14, gap: 6 },
  kartUst: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nokta: { width: 7, height: 7, borderRadius: 4 },
  neden: { flex: 1, fontSize: 14, fontWeight: '700' },
  zaman: { fontSize: 12.5 },
  metin: { fontSize: 15, lineHeight: 21 },
  metaYazi: { fontSize: 12.5 },
  snack: { position: 'absolute', left: 16, right: 16, borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 12 },
  snackYazi: { fontSize: 14, flex: 1 },
  snackDugme: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  snackGeri: { fontSize: 13, fontWeight: '800' },
});
