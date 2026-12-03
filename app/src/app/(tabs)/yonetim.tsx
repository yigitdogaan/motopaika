import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { BosDurum } from '@/components/bos-durum';
import { EkranUstu } from '@/components/ekran-ustu';
import { Ikon } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { Hap } from '@/components/yol-ui';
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
import { radius, spacing, useTheme } from '@/theme';

const dkSaat = (dk: number) => (dk < 60 ? `${dk} dk` : `${Math.round(dk / 60)} sa`);

function Ozet({ sayi, etiket, vurgu }: { sayi: string; etiket: string; vurgu?: boolean }) {
  const c = useTheme();
  return (
    <View style={[styles.ozet, { backgroundColor: c.surface }]}>
      <Text style={[styles.ozetSayi, { color: vurgu ? c.danger : c.text }]}>{sayi}</Text>
      <Text style={[styles.ozetEtiket, { color: c.textMuted }]}>{etiket}</Text>
    </View>
  );
}

/** Yönetim sekmesi: yalnız yetkili hesaplarda görünür. Açık şikâyet kuyruğu; en acil ve en eski üstte. */
export default function Yonetim() {
  const c = useTheme();
  const router = useRouter();
  const bosluk = useAltMenuBosluk();
  const [ust, setUst] = useState(0);
  const [durum, setDurum] = useState<KuyrukDurumu>('open');
  const [liste, setListe] = useState<KuyrukSatiri[] | null>(null);
  const [sayilar, setSayilar] = useState<Sayilar | null>(null);
  const [hata, setHata] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [geriAl, setGeriAl] = useState<SonIslem | null>(null);
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);

  const yukle = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([yonetimKuyrugu(durum), yonetimSayilari()]);
      setListe(l);
      setSayilar(s);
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
      <EkranUstu
        baslik="Yönetim"
        onYukseklik={setUst}
        alt={
          <View style={[styles.filtreler, { borderBottomColor: c.border }]}>
            <Hap etiket={`Açık${acik ? ` · ${acik}` : ''}`} secili={durum === 'open'} onPress={() => setDurum('open')} />
            <Hap etiket="İşlenen" secili={durum === 'handled'} onPress={() => setDurum('handled')} />
          </View>
        }
      />
      <FlatList
        data={liste ?? []}
        keyExtractor={(k) => `${k.tur}:${k.id}`}
        refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={cekYenile} tintColor={c.primary} colors={[c.primary]} progressViewOffset={ust} />}
        contentContainerStyle={[styles.icerik, { paddingTop: ust + spacing.md, paddingBottom: bosluk }]}
        ListHeaderComponent={
          durum === 'open' && sayilar ? (
            <View style={styles.ozetSatiri}>
              <Ozet sayi={String(sayilar.acik)} etiket="açık şikâyet" vurgu={sayilar.gecikmis > 0} />
              <Ozet sayi={String(sayilar.acil)} etiket="acil" vurgu={sayilar.acil > 0} />
              <Ozet sayi={sayilar.acik ? dkSaat(sayilar.ortBeklemeDk) : '—'} etiket="ort. bekleme" />
            </View>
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
              baslik={durum === 'open' ? 'Bekleyen şikâyet yok' : 'Son 7 günde işlenen yok'}
              metin={durum === 'open' ? 'Yeni şikâyet gelince burada görünür; acil olanlar için bildirim alırsın.' : 'İşlediğin şikâyetler burada 7 gün kalır.'}
            />
          )
        }
        renderItem={({ item: k }) => {
          const renk = k.acil ? c.danger : k.tur === 'profil' ? c.info : c.primary;
          const geciken = durum === 'open' && gecikmisMi(k.ilkSikayet);
          const nedenler = Object.entries(k.nedenler).sort((a, b) => b[1] - a[1]).map(([n, s]) => (s > 1 ? `${n} ×${s}` : n)).join(', ');
          return (
            <Pressable
              onPress={() => ac(k)}
              accessibilityRole="button"
              accessibilityLabel={`${k.acil ? 'Acil. ' : ''}${nedenler}, ${k.sikayetSayisi} şikâyet`}
              style={({ pressed }) => [styles.kart, { backgroundColor: c.surface, borderLeftColor: renk }, pressed && { opacity: 0.85 }]}>
              <View style={styles.kartUst}>
                <Text numberOfLines={1} style={[styles.neden, { color: renk }]}>
                  {(k.acil ? 'ACİL · ' : '') + (nedenler || 'Belirtilmedi').toLocaleUpperCase('tr')}
                </Text>
                <Text style={[styles.zaman, { color: geciken ? c.danger : c.textMuted }, geciken && { fontWeight: '800' }]}>
                  {durum === 'open' ? beklemeMetni(k.ilkSikayet) : `${beklemeMetni(k.sonIslem)} önce`}
                </Text>
              </View>
              <Text numberOfLines={2} style={[styles.metin, { color: c.text }]}>
                {k.tur === 'profil' ? 'Profil: ' : ''}
                {k.onizleme}
              </Text>
              <View style={styles.meta}>
                <Text numberOfLines={1} style={[styles.metaYazi, { color: c.textMuted }]}>
                  {k.sikayetSayisi} şikâyet · {k.tur === 'gonderi' ? 'Gönderi' : 'Profil'} · @{k.yazarKullanici}
                  {k.oncekiYaptirim ? ` · ${k.oncekiYaptirim} yaptırım` : ''}
                  {k.kaldirildi ? ' · gizli' : ''}
                </Text>
                {k.ustlenenAd ? (
                  <View style={[styles.bakan, { borderColor: c.primary }]}>
                    <Text style={[styles.bakanYazi, { color: c.primary }]}>{k.ustlenenBen ? 'Sen bakıyorsun' : `${k.ustlenenAd} bakıyor`}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
      {geriAl ? (
        <View style={[styles.snack, { backgroundColor: c.surfaceAlt, borderColor: c.border, bottom: bosluk }]}>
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
  filtreler: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  icerik: { paddingHorizontal: spacing.lg, gap: spacing.md },
  ozetSatiri: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
  ozet: { flex: 1, borderRadius: radius.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  ozetSayi: { fontSize: 22, fontWeight: '800' },
  ozetEtiket: { fontSize: 12, marginTop: 2 },
  kart: { borderRadius: radius.lg, padding: spacing.md, borderLeftWidth: 4, gap: 6 },
  kartUst: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  neden: { flex: 1, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  zaman: { fontSize: 12 },
  metin: { fontSize: 14, lineHeight: 20 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  metaYazi: { flex: 1, fontSize: 12 },
  bakan: { borderWidth: 1, borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  bakanYazi: { fontSize: 11, fontWeight: '800' },
  snack: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  snackYazi: { fontSize: 14 },
  snackDugme: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  snackGeri: { fontSize: 13, fontWeight: '800' },
});
