import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { BosDurum } from '@/components/bos-durum';
import { AltSayfa, BaslikSimgesi, Bolum, EkranBasligi } from '@/components/ekran';
import { GrupFoto } from '@/components/grup-ui';
import { Ikon } from '@/components/ikon';
import { IskeletMesajlar } from '@/components/iskelet';
import { IstekKarti, type GelenIstek } from '@/components/istek-karti';
import { Avatar } from '@/components/ui/avatar';
import { demoSohbetler, type Sohbet } from '@/demo/mesajlar';
import { bulusmaMi, pasifMi, useAkis } from '@/lib/akis';
import { useBildirim } from '@/lib/bildirim';
import { GRUP_SINIRI } from '@/lib/grup';
import { istekYanitlaSonuc, odalarim, sahipIstekleri } from '@/lib/sohbet';
import { supabase } from '@/lib/supabase';
import { basariTitresimi, hafifTitresim } from '@/lib/titresim';
import { listeZamani } from '@/lib/zaman';
import { useTheme } from '@/theme';

type Filtre = 'tumu' | 'dm' | 'grup';
// "Sürüşler": sürüş sohbetleri; kalıcı gruplarla (kulüpler) karışmasın diye adı "Sürüş grupları" değil.
const FILTRELER: { id: Filtre; ad: string }[] = [
  { id: 'tumu', ad: 'Tümü' },
  { id: 'dm', ad: 'Birebir' },
  { id: 'grup', ad: 'Sürüşler' },
];

/** Mesajlar: üstte grupların şeridi ve gelen istek kartları, altta sohbetler (sürüş ve birebir). */
export default function Mesajlar() {
  const c = useTheme();
  const router = useRouter();
  const bosluk = useAltMenuBosluk();
  const { width } = useWindowDimensions();
  const { okunmamis } = useBildirim();
  const { canli, gonderiler } = useAkis();
  const [filtre, setFiltre] = useState<Filtre>('tumu');
  const [araAcik, setAraAcik] = useState(false);
  const [ara, setAra] = useState('');
  const [gercek, setGercek] = useState<Sohbet[]>([]);
  const [yukleniyor, setYukleniyor] = useState(!!supabase);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [istekler, setIstekler] = useState<GelenIstek[]>([]);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [tumIsteklerAcik, setTumIsteklerAcik] = useState(false);

  // Benim açık buluşmalarım: gelen istekler bunlara bakılarak toplanır.
  const buluslarim = useMemo(() => gonderiler.filter((g) => g.benim && bulusmaMi(g.kategori) && !pasifMi(g)), [gonderiler]);
  const bulusImza = buluslarim.map((g) => g.id).join(',');

  const yukle = useCallback(async () => {
    if (!supabase) return;
    try {
      const [odalar, istekListeleri] = await Promise.all([
        odalarim(),
        Promise.all(buluslarim.map(async (g) => (await sahipIstekleri(g.id)).map((i) => ({ ...i, gonderi: g })))),
      ]);
      setGercek(
        odalar.map((o) => ({
          id: o.id,
          tur: o.tur,
          ad: o.ad,
          son: o.son,
          sonTur: o.sonTur ?? undefined,
          zaman: o.zaman ? listeZamani(o.zaman) : '',
          okunmamis: o.okunmamis,
          uye: o.uye,
          bekleyenIstek: o.bekleyen,
          avatarUrl: o.tur !== 'dm' ? o.foto : o.karsiAvatar,
          etiket: o.etiket,
          bahsedildi: o.bahsedildi,
        })),
      );
      setIstekler(istekListeleri.flat().sort((a, b) => (b.zaman ?? '').localeCompare(a.zaman ?? '')));
    } catch {
      // Ağ hatasında eldeki liste kalır.
    } finally {
      setYukleniyor(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canli.istek, canli.mesaj, bulusImza]);
  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );
  const cekYenile = async () => {
    setYenileniyor(true);
    try {
      await yukle();
    } finally {
      setYenileniyor(false);
    }
  };

  const yanitla = async (i: GelenIstek, kabul: boolean) => {
    const anahtar = `${i.gonderi.id}:${i.kullaniciId}`;
    if (mesgul) return;
    setMesgul(anahtar);
    hafifTitresim();
    const r = await istekYanitlaSonuc(i.gonderi.id, i.kullaniciId, kabul);
    setMesgul(null);
    if (r === 'hata') return Alert.alert('Yanıtlanamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
    if (r === 'yolcu_secildi') Alert.alert('Artçı zaten seçildi', 'Bu ilan için bir kişiyi kabul ettin; diğer istekler kapandı.');
    if (kabul) basariTitresimi();
    setIstekler((l) => l.filter((x) => !(x.gonderi.id === i.gonderi.id && x.kullaniciId === i.kullaniciId)));
    yukle();
  };

  // "Henüz yazışmadıkların" yok: yalnız mesajı olan birebirler ve tüm sürüş grupları.
  const kaynak = supabase ? gercek.filter((s) => s.tur !== 'dm' || !!s.son) : demoSohbetler;
  const q = ara.trim().toLocaleLowerCase('tr');
  // Grup (kulüp) sohbetleri listede tekrar gösterilmez, üstteki şeritte durur; aramada ise listeye gelir.
  const liste = useMemo(
    () =>
      kaynak.filter(
        (s) =>
          (q ? filtre === 'tumu' || s.tur === filtre : s.tur !== 'kulup' && (filtre === 'tumu' || s.tur === filtre)) &&
          (!q || s.ad.toLocaleLowerCase('tr').includes(q) || s.son.toLocaleLowerCase('tr').includes(q) || (s.etiket ?? '').toLocaleLowerCase('tr').includes(q.replace(/^#/, ''))),
      ),
    [kaynak, filtre, q],
  );
  const kulupler = useMemo(() => gercek.filter((s) => s.tur === 'kulup'), [gercek]);
  const seritGoster = !!supabase && !q && filtre !== 'dm';
  const istekGoster = filtre !== 'dm' && !q && istekler.length > 0;
  const kartEn = istekler.length > 1 ? Math.min(300, width - 64) : width - 36;

  const ac = (s: Sohbet) => router.push({ pathname: '/sohbet/[id]', params: { id: s.id, ad: s.ad } } as unknown as Href);
  const istekKarti = (i: GelenIstek, en?: number) => (
    <IstekKarti
      key={`${i.gonderi.id}:${i.kullaniciId}`}
      i={i}
      mesgul={mesgul === `${i.gonderi.id}:${i.kullaniciId}`}
      onYanit={(k) => yanitla(i, k)}
      onGonderi={() => router.push({ pathname: '/gonderi/[id]', params: { id: i.gonderi.id } } as unknown as Href)}
      onProfil={() => router.push({ pathname: '/profil/[id]', params: { id: i.kullaniciId } } as unknown as Href)}
      style={en ? { width: en } : undefined}
    />
  );

  const ust = (
    <View>
      {araAcik ? (
        <View style={[styles.ara, { backgroundColor: c.kart }]}>
          <Ikon ad="ara" boyut={18} renk={c.textMuted} />
          <TextInput value={ara} onChangeText={setAra} autoFocus placeholder="Sohbetlerde ara" placeholderTextColor="#7A7A7A" style={[styles.araGirdi, { color: c.text }]} accessibilityLabel="Sohbetlerde ara" />
          <Pressable
            onPress={() => {
              setAra('');
              setAraAcik(false);
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Aramayı kapat">
            <Ikon ad="kapatDaire" boyut={18} renk="#6A6A6A" />
          </Pressable>
        </View>
      ) : null}
      {seritGoster ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.serit} accessibilityLabel="Grupların">
          {kulupler.map((k) => (
            <Pressable key={k.id} onPress={() => ac(k)} accessibilityRole="button" accessibilityLabel={`${k.ad} grup sohbeti${k.okunmamis ? `, ${k.okunmamis} okunmamış` : ''}`} style={styles.seritOge}>
              <View style={[styles.seritHalka, { borderColor: k.okunmamis ? c.primary : 'transparent' }]}>
                <GrupFoto uri={k.avatarUrl} etiket={k.etiket ?? k.ad} boyut={54} />
              </View>
              {k.okunmamis ? (
                <View style={[styles.seritRozet, { backgroundColor: c.primary, borderColor: c.bg }]}>
                  <Text style={styles.rozetYazi}>{`${k.bahsedildi ? '@' : ''}${k.okunmamis > 99 ? '99+' : k.okunmamis}`}</Text>
                </View>
              ) : null}
              <Text style={[styles.seritAd, { color: k.okunmamis ? c.text : c.textMuted }]} numberOfLines={1}>
                {k.ad}
              </Text>
            </Pressable>
          ))}
          {kulupler.length < GRUP_SINIRI ? (
            <Pressable onPress={() => router.push('/gruplar' as Href)} accessibilityRole="button" accessibilityLabel="Grup bul" style={styles.seritOge}>
              <View style={[styles.seritBul, { borderColor: c.surfaceAlt }]}>
                <Ikon ad="grupEkle" boyut={24} renk={c.primary} />
              </View>
              <Text style={[styles.seritAd, { color: c.textMuted }]}>Grup bul</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}
      <View style={styles.filtreler} accessibilityRole="tablist">
        {FILTRELER.map((f) => {
          const on = f.id === filtre;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFiltre(f.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.filtre, on && { backgroundColor: '#F5F5F5' }]}>
              <Text style={[styles.filtreYazi, { color: on ? '#121212' : c.textMuted }]}>{f.ad}</Text>
            </Pressable>
          );
        })}
      </View>
      {istekGoster ? (
        <>
          <Bolum
            baslik="Gelen istekler"
            rozet={istekler.length}
            style={{ marginHorizontal: 22, marginTop: 14 }}
            sag={
              istekler.length > 1 ? (
                <Pressable onPress={() => setTumIsteklerAcik(true)} hitSlop={8} accessibilityRole="button" style={styles.tumu}>
                  <Text style={[styles.tumuYazi, { color: c.primary }]}>Tümü</Text>
                  <Ikon ad="ileri" boyut={15} renk={c.primary} />
                </Pressable>
              ) : undefined
            }
          />
          {istekler.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.istekSerit} snapToInterval={kartEn + 10} decelerationRate="fast">
              {istekler.map((i) => istekKarti(i, kartEn))}
            </ScrollView>
          ) : (
            <View style={{ paddingHorizontal: 18 }}>{istekKarti(istekler[0])}</View>
          )}
        </>
      ) : null}
      {liste.length && (istekGoster || filtre === 'tumu') ? <Bolum baslik="Sohbetler" style={{ marginHorizontal: 22, marginTop: istekGoster ? 20 : 12 }} /> : null}
    </View>
  );

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi
        baslik="Mesajlar"
        sag={
          <>
            <BaslikSimgesi ad="ara" etiket="Sohbetlerde ara" onPress={() => setAraAcik((a) => !a)} renk={araAcik ? c.primary : undefined} />
            <BaslikSimgesi ad="zil" etiket={okunmamis ? `Bildirimler, ${okunmamis} okunmamış` : 'Bildirimler'} rozet={okunmamis > 0} onPress={() => router.push('/bildirimler' as Href)} />
          </>
        }
      />
      <FlatList
        data={yukleniyor && !gercek.length ? [] : liste}
        keyExtractor={(s) => s.id}
        ListHeaderComponent={yukleniyor && !gercek.length ? undefined : ust}
        refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={cekYenile} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.kart} />}
        ListEmptyComponent={
          yukleniyor ? (
            <View style={{ paddingTop: 12 }}>
              <IskeletMesajlar />
            </View>
          ) : q ? (
            <Text style={[styles.yok, { color: c.textMuted }]}>{`“${ara.trim()}” ile eşleşen sohbet yok.`}</Text>
          ) : istekGoster ? undefined : (
            <BosDurum
              ikon="mesajYazi"
              baslik={filtre === 'grup' ? 'Henüz sürüş grubun yok' : filtre === 'dm' ? 'Henüz birebir sohbetin yok' : 'Henüz sohbetin yok'}
              metin={filtre === 'dm' ? 'Bir sürücünün profilinden “Mesaj” ile yazışma başlatabilirsin.' : 'Bir sürüşe katıl ya da bir sürücüye selam ver; sohbetlerin burada toplanır.'}
              eylem="Yakındaki sürüşler"
              onEylem={() => router.navigate('/harita' as Href)}
            />
          )
        }
        contentContainerStyle={{ paddingBottom: bosluk + 10, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: s }) => {
          const yeni = s.okunmamis;
          const grup = s.tur !== 'dm';
          return (
            <Pressable
              onPress={() => ac(s)}
              accessibilityRole="button"
              accessibilityLabel={`${s.ad}${yeni ? `, ${yeni} okunmamış mesaj` : ''}`}
              style={({ pressed }) => [styles.satir, pressed && { backgroundColor: c.kart }]}>
              {grup ? (
                <View>
                  {s.avatarUrl ? (
                    <Image source={{ uri: s.avatarUrl }} style={styles.grupSimge} accessibilityIgnoresInvertColors />
                  ) : (
                    <View style={[styles.grupSimge, { backgroundColor: '#2A2410' }]}>
                      <Ikon ad="motor" boyut={24} renk={c.primary} />
                    </View>
                  )}
                  {s.uye ? (
                    <View style={[styles.uyeRozet, { backgroundColor: c.kart, borderColor: c.bg }]}>
                      <Text style={[styles.uyeYazi, { color: c.text }]}>{s.uye}</Text>
                    </View>
                  ) : null}
                </View>
              ) : (
                <Avatar name={s.ad} uri={s.avatarUrl} size={48} />
              )}
              <View style={{ flex: 1 }}>
                <View style={styles.ustSatir}>
                  <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
                    {s.ad}
                  </Text>
                  <Text style={[styles.zaman, { color: yeni ? c.primary : c.textMuted, fontWeight: yeni ? '700' : '500' }]}>{s.zaman}</Text>
                </View>
                <View style={styles.ustSatir}>
                  <View style={styles.sonSatir}>
                    {s.sonTur === 'image' || s.sonTur === 'location' || s.sonTur === 'audio' || s.sonTur === 'video' ? <Ikon ad={s.sonTur === 'image' ? 'foto' : s.sonTur === 'audio' ? 'mikrofon' : s.sonTur === 'video' ? 'video' : 'konum'} boyut={14} renk={yeni ? c.text : c.textMuted} /> : null}
                    <Text style={[styles.son, { color: yeni ? c.text : c.textMuted, fontWeight: yeni ? '600' : '400' }]} numberOfLines={1}>
                      {s.sonTur === 'image' ? s.son || 'Fotoğraf' : s.sonTur === 'audio' ? 'Sesli mesaj' : s.sonTur === 'video' ? 'Video' : s.sonTur === 'location' ? 'Konum' : s.son || (s.bekleyenIstek ? `${s.bekleyenIstek} katılma isteği bekliyor` : s.tur === 'kulup' ? 'Grup sohbeti' : 'Grup açıldı')}
                    </Text>
                  </View>
                  {yeni && s.bahsedildi ? (
                    <View style={[styles.rozet, { backgroundColor: c.primary, marginRight: 4 }]} accessibilityLabel="Etiketlendin">
                      <Ikon ad="bahset" boyut={13} renk="#111111" />
                    </View>
                  ) : null}
                  {yeni ? (
                    <View style={[styles.rozet, { backgroundColor: c.primary }]}>
                      <Text style={styles.rozetYazi}>{yeni}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
      <AltSayfa gorunur={tumIsteklerAcik} onKapat={() => setTumIsteklerAcik(false)} baslik={`Gelen istekler · ${istekler.length}`} kapatSimgesi>
        <View style={{ gap: 10 }}>{istekler.map((i) => istekKarti(i))}</View>
      </AltSayfa>
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ara: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 22, paddingHorizontal: 14, marginHorizontal: 18, marginBottom: 10 },
  araGirdi: { flex: 1, fontSize: 15, padding: 0 },
  filtreler: { flexDirection: 'row', gap: 4, paddingHorizontal: 18 },
  serit: { gap: 14, paddingHorizontal: 18, paddingBottom: 12 },
  seritOge: { width: 64, alignItems: 'center', gap: 5 },
  seritHalka: { padding: 2, borderRadius: 21, borderWidth: 2 },
  seritRozet: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  seritAd: { fontSize: 11.5, fontWeight: '600', textAlign: 'center' },
  seritBul: { width: 58, height: 58, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  filtre: { height: 34, paddingHorizontal: 15, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  filtreYazi: { fontSize: 14, fontWeight: '600' },
  tumu: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tumuYazi: { fontSize: 13.5, fontWeight: '700' },
  istekSerit: { gap: 10, paddingHorizontal: 18 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, paddingVertical: 10 },
  grupSimge: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  uyeRozet: { position: 'absolute', right: -5, bottom: -5, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  uyeYazi: { fontSize: 10.5, fontWeight: '800' },
  ustSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ad: { flex: 1, fontSize: 15.5, fontWeight: '700' },
  zaman: { fontSize: 12.5 },
  sonSatir: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  son: { flexShrink: 1, fontSize: 13.5 },
  rozet: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  rozetYazi: { color: '#111111', fontSize: 11.5, fontWeight: '800' },
  yok: { textAlign: 'center', fontSize: 14, marginTop: 40 },
});
