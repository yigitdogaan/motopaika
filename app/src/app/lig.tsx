import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { AltCizgiSekmeler, AltSayfa, BaslikSimgesi, Bolum, EkranBasligi } from '@/components/ekran';
import { IskeletListe } from '@/components/iskelet';
import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { GrupFoto } from '@/components/grup-ui';
import { Avatar } from '@/components/ui/avatar';
import { Secmeli } from '@/components/yol-ui';
import { grupLigBenim, grupLigListesi, type GrupLigDurumum, type GrupLigSatiri } from '@/lib/grup';
import { ligBenim, ligListesi, PUAN_KURALLARI, type LigDonemi, type LigDurumum, type LigKisisi } from '@/lib/lig';
import { useOturum } from '@/lib/oturum';
import { useTheme } from '@/theme';

/** Haftalık sıralamanın sıfırlanmasına kalan gün (her pazartesi 00:00). */
function sifirlanmaya(): string {
  const simdi = new Date();
  const gun = (8 - simdi.getDay()) % 7 || 7;
  const hedef = new Date(simdi.getFullYear(), simdi.getMonth(), simdi.getDate() + gun);
  const saat = Math.ceil((hedef.getTime() - simdi.getTime()) / 3600_000);
  return saat < 24 ? `${saat} sa` : `${Math.ceil(saat / 24)} gün`;
}

/** Lig: önce kendi sıran (sarı tonlu bilet), altında Türkiye geneli ilk 10; “?” puan kurallarını açar. */
export default function Lig() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const { sekme } = useLocalSearchParams<{ sekme?: string }>();
  const [kapsam, setKapsam] = useState<'bireysel' | 'gruplar'>(sekme === 'gruplar' ? 'gruplar' : 'bireysel');
  const [donem, setDonem] = useState<LigDonemi>('hafta');
  const [liste, setListe] = useState<LigKisisi[] | null>(null);
  const [ben, setBen] = useState<LigDurumum | null>(null);
  const [hata, setHata] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [kurallarAcik, setKurallarAcik] = useState(false);

  const yukle = useCallback(async () => {
    const [l, b] = await Promise.all([ligListesi(donem).catch(() => null), ligBenim(donem).catch(() => null)]);
    setHata(l === null);
    setListe(l);
    setBen(b);
  }, [donem]);
  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );
  const yenile = async () => {
    setYenileniyor(true);
    try {
      await yukle();
    } finally {
      setYenileniyor(false);
    }
  };
  const git = (id: string) => router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href);
  const davet = !!kullanici && ben?.paylasti === false;

  // Bilet: bir üstteki ya da bir alttakiyle fark.
  const l = liste ?? [];
  let farkYazi = '';
  let ilerleme = 0;
  if (ben) {
    if (!ben.gorunur) farkYazi = 'Ligde görünmüyorsun; Ayarlar’dan açabilirsin.';
    else if (ben.sira === 1) {
      const ikinci = l[1]?.puan ?? 0;
      farkYazi = ben.puan - ikinci > 0 ? `2.’den ${ben.puan - ikinci} puan öndesin` : 'Zirvedesin';
      ilerleme = 1;
    } else if (ben.sira && ben.sira <= l.length) {
      const ust = l[ben.sira - 2]?.puan ?? ben.puan;
      const fark = Math.max(1, ust - ben.puan + 1);
      farkYazi = `${ben.sira - 1}. sıraya ${fark} puan`;
      ilerleme = ust ? Math.min(1, ben.puan / (ust + 1)) : 0;
    } else if (ben.puan === 0) farkYazi = 'Bir gönderi paylaşarak başla';
    else {
      farkYazi = `İlk 10’a ${ben.kalan} puan`;
      const onuncu = l[9]?.puan ?? ben.puan + ben.kalan;
      ilerleme = onuncu ? Math.min(1, ben.puan / onuncu) : 0;
    }
  }

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Lig" geri sag={<BaslikSimgesi ad="yardim" etiket="Puan nasıl kazanılır" onPress={() => setKurallarAcik(true)} />} />
      <Secmeli
        secenekler={[
          { id: 'bireysel', ad: 'Bireysel', ikon: 'kisi' },
          { id: 'gruplar', ad: 'Gruplar', ikon: 'grup' },
        ]}
        deger={kapsam}
        onDegis={setKapsam}
        renk={c.primary}
        style={{ marginHorizontal: 16, marginBottom: 8 }}
      />
      <AltCizgiSekmeler
        sekmeler={[
          { id: 'hafta' as LigDonemi, ad: 'Bu hafta' },
          { id: 'tum' as LigDonemi, ad: 'Tüm zamanlar' },
        ]}
        secili={donem}
        onSec={(d) => {
          setListe(null);
          setDonem(d);
        }}
      />
      {kapsam === 'gruplar' ? (
        <GrupLigi donem={donem} />
      ) : davet ? (
        <BosDurum
          ikon="kupa"
          baslik="Lig, ilk paylaşımınla açılır"
          metin="Önce topluluğa katkı ver: bir gönderi, yol uyarısı ya da sürüş paylaş. Sonra puanların sıralamaya girer."
          eylem="İlk gönderini paylaş"
          onEylem={() => router.push('/yeni-gonderi' as Href)}
          ikinciEylem="Puan nasıl kazanılır?"
          onIkinciEylem={() => setKurallarAcik(true)}
        />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 30 }]}
          refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.kart} />}>
          {kullanici && ben ? (
            <View style={[styles.bilet, { backgroundColor: '#1E1B12', borderColor: '#3A3320' }]}>
              <View style={styles.biletSol}>
                <Text style={[styles.biletUst, { color: c.primary }]}>SIRAN</Text>
                <Text style={[styles.biletSira, { color: c.text }]}>{ben.sira ? `${ben.sira}.` : '–'}</Text>
              </View>
              <View style={[styles.biletAyrac, { borderColor: '#3A3320' }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.biletPuan, { color: c.text }]}>{`${ben.puan} puan`}</Text>
                <Text style={[styles.biletFark, { color: '#BDBDBD' }]} numberOfLines={1}>{farkYazi}</Text>
                <View style={[styles.cubuk, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                  <View style={[styles.cubukDolu, { backgroundColor: c.primary, width: `${Math.round(ilerleme * 100)}%` }]} />
                </View>
              </View>
              {donem === 'hafta' ? (
                <View style={styles.biletSag}>
                  <Text style={[styles.sifirUst, { color: c.textMuted }]}>Sıfırlanır</Text>
                  <Text style={[styles.sifirDeger, { color: c.text }]}>{sifirlanmaya()}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <Bolum baslik="Türkiye geneli · ilk 10" style={{ marginTop: 22, marginBottom: 6 }} />
          {liste === null && !hata ? (
            <IskeletListe adet={8} />
          ) : hata ? (
            <BosDurum ikon="uyari" baslik="Lig yüklenemedi" metin="İnternet bağlantını kontrol edip tekrar dene." eylem="Tekrar dene" onEylem={yukle} />
          ) : !l.length ? (
            <BosDurum ikon="kupa" baslik={donem === 'hafta' ? 'Bu hafta henüz puan yok' : 'Henüz puan yok'} metin="Paylaş, sürüş kur, selam topla; ilk sen ol." />
          ) : (
            l.map((k) => {
              const benMi = kullanici?.id === k.id;
              const madalya = k.sira === 1 ? c.primary : k.sira === 2 ? '#BDBDBD' : k.sira === 3 ? '#D08A4E' : null;
              return (
                <Pressable
                  key={k.id}
                  onPress={() => git(k.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${k.sira}. sıra, ${k.ad}, ${k.puan} puan`}
                  style={({ pressed }) => [styles.satir, benMi && { backgroundColor: c.kart }, pressed && { opacity: 0.7 }]}>
                  <View style={[styles.sira, madalya ? { backgroundColor: `${madalya}26` } : null]}>
                    <Text style={[styles.siraYazi, { color: madalya ?? c.textMuted }]}>{k.sira}</Text>
                  </View>
                  <Avatar name={k.ad} uri={k.avatarUrl} size={40} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.adSatir}>
                      <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>{k.ad}</Text>
                      <KisiGrupEtiketi kullaniciId={k.id} kucuk />
                      {benMi ? (
                        <View style={[styles.sen, { backgroundColor: c.primary }]}>
                          <Text style={styles.senYazi}>Sen</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.kadi, { color: c.textMuted }]} numberOfLines={1}>{`@${k.kullaniciAdi}`}</Text>
                  </View>
                  <Text style={[styles.puan, { color: c.text }]}>
                    {k.puan}
                    <Text style={[styles.puanEk, { color: c.textMuted }]}> puan</Text>
                  </Text>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}

      <AltSayfa gorunur={kurallarAcik} onKapat={() => setKurallarAcik(false)} baslik="Puan nasıl kazanılır?" kapatSimgesi>
        <Text style={[styles.kuralAlt, { color: c.textMuted }]}>Sıralama her pazartesi 00:00’da sıfırlanır.</Text>
        <View style={[styles.kurallar, { backgroundColor: c.kartIc }]}>
          {PUAN_KURALLARI.map((k, i) => (
            <View key={k.ad} style={[styles.kural, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
              <View style={[styles.kuralPuan, { backgroundColor: `${c.primary}1F` }]}>
                <Text style={[styles.kuralPuanYazi, { color: c.primary }]}>{k.puan}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.kuralAd, { color: c.text }]}>{k.ad}</Text>
                <Text style={[styles.kuralNot, { color: c.textMuted }]}>{k.not}</Text>
              </View>
            </View>
          ))}
        </View>
        <Text style={[styles.kuralAlt, { color: c.textMuted, marginTop: 12 }]}>Anonim paylaşımlar da puan getirir ama rozet görünmez. Yönetimce kaldırılan gönderinin puanları geri alınır.</Text>
        <Text style={[styles.kuralAlt, { color: c.textMuted, marginTop: 8 }]}>Grup ligi: kazandığın puan, o an adının yanında görünen grubuna yazılır. Grubun puanı, dönemde en çok katkı veren 15 üyenin toplamıdır; sıralamada en az 3 üyeli gruplar yer alır.</Text>
      </AltSayfa>
    </View>
  );
}

/** Grup ligi: önce görünen grubunun sırası ve en çok katkı verenler, altında ilk 20 grup. */
function GrupLigi({ donem }: { donem: LigDonemi }) {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [liste, setListe] = useState<GrupLigSatiri[] | null>(null);
  const [ben, setBen] = useState<GrupLigDurumum | null>(null);
  const [hata, setHata] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const yukle = useCallback(async () => {
    const [l, b] = await Promise.all([grupLigListesi(donem).catch(() => null), grupLigBenim(donem).catch(() => null)]);
    setHata(l === null);
    setListe(l);
    setBen(b);
  }, [donem]);
  useFocusEffect(
    useCallback(() => {
      setListe(null);
      yukle();
    }, [yukle]),
  );
  const git = (id: string) => router.push({ pathname: '/grup/[id]', params: { id } } as unknown as Href);
  return (
    <ScrollView
      contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 30 }]}
      refreshControl={
        <RefreshControl
          refreshing={yenileniyor}
          onRefresh={async () => {
            setYenileniyor(true);
            await yukle();
            setYenileniyor(false);
          }}
          tintColor={c.primary}
          colors={[c.primary]}
          progressBackgroundColor={c.kart}
        />
      }>
      {ben ? (
        <Pressable onPress={() => git(ben.id)} accessibilityRole="button" style={[styles.bilet, { backgroundColor: '#1E1B12', borderColor: '#3A3320' }]}>
          <View style={styles.biletSol}>
            <Text style={[styles.biletUst, { color: c.primary }]}>GRUBUN</Text>
            <Text style={[styles.biletSira, { color: c.text }]}>{ben.sira ? `${ben.sira}.` : '–'}</Text>
          </View>
          <View style={[styles.biletAyrac, { borderColor: '#3A3320' }]} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.biletPuan, { color: c.text }]} numberOfLines={1}>{`${ben.ad} · ${ben.puan} puan`}</Text>
            <Text style={[styles.biletFark, { color: '#BDBDBD' }]} numberOfLines={1}>
              {ben.uyeSayisi < 3 ? 'Sıralamaya girmek için en az 3 üye gerekli' : ben.sira && ben.sira <= 20 ? `Senin katkın: ${ben.benimKatki} puan` : `İlk 20’ye ${ben.kalan} puan · katkın ${ben.benimKatki}`}
            </Text>
            {ben.katkilar.length ? (
              <View style={styles.katkilar}>
                {ben.katkilar.map((k) => (
                  <View key={k.id} style={styles.katki}>
                    <Avatar name={k.ad} uri={k.avatarUrl} size={20} />
                    <Text style={[styles.katkiYazi, { color: '#D6D6D6' }]} numberOfLines={1}>{`${k.ad.split(' ')[0]} ${k.puan}`}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </Pressable>
      ) : null}
      <Bolum baslik="Türkiye geneli · ilk 20 grup" style={{ marginTop: 22, marginBottom: 6 }} />
      {liste === null && !hata ? (
        <IskeletListe adet={8} />
      ) : hata ? (
        <BosDurum ikon="uyari" baslik="Grup ligi yüklenemedi" metin="İnternet bağlantını kontrol edip tekrar dene." eylem="Tekrar dene" onEylem={yukle} />
      ) : !liste?.length ? (
        <BosDurum ikon="grup" baslik="Henüz sıralamaya giren grup yok" metin="En az 3 üyeli gruplar, üyelerin kazandığı puanlarla sıralanır." eylem="Gruplara göz at" onEylem={() => router.push('/gruplar' as Href)} />
      ) : (
        liste.map((g) => {
          const madalya = g.sira === 1 ? c.primary : g.sira === 2 ? '#BDBDBD' : g.sira === 3 ? '#D08A4E' : null;
          const benim = ben?.id === g.id;
          return (
            <Pressable
              key={g.id}
              onPress={() => git(g.id)}
              accessibilityRole="button"
              accessibilityLabel={`${g.sira}. sıra, ${g.ad}, ${g.puan} puan`}
              style={({ pressed }) => [styles.satir, benim && { backgroundColor: c.kart }, pressed && { opacity: 0.7 }]}>
              <View style={[styles.sira, madalya ? { backgroundColor: `${madalya}26` } : null]}>
                <Text style={[styles.siraYazi, { color: madalya ?? c.textMuted }]}>{g.sira}</Text>
              </View>
              <GrupFoto uri={g.fotoUrl} etiket={g.etiket} boyut={40} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>{g.ad}</Text>
                <Text style={[styles.kadi, { color: c.textMuted }]} numberOfLines={1}>{`#${g.etiket} · ${g.uyeSayisi} üye`}</Text>
              </View>
              <Text style={[styles.puan, { color: c.text }]}>
                {g.puan}
                <Text style={[styles.puanEk, { color: c.textMuted }]}> puan</Text>
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  katkilar: { flexDirection: 'row', gap: 10, marginTop: 4 },
  katki: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 96 },
  katkiYazi: { fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 14 },
  bilet: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1, paddingVertical: 14, paddingRight: 14 },
  biletSol: { width: 74, alignItems: 'center' },
  biletUst: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  biletSira: { fontSize: 30, fontWeight: '800' },
  biletAyrac: { alignSelf: 'stretch', borderLeftWidth: 1.5, borderStyle: 'dashed', marginRight: 14 },
  biletPuan: { fontSize: 17, fontWeight: '800' },
  biletFark: { fontSize: 12.5, marginTop: 2 },
  cubuk: { height: 5, borderRadius: 3, marginTop: 9, overflow: 'hidden' },
  cubukDolu: { height: 5, borderRadius: 3 },
  biletSag: { alignItems: 'flex-end', marginLeft: 12 },
  sifirUst: { fontSize: 11.5 },
  sifirDeger: { fontSize: 15, fontWeight: '800', marginTop: 1 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16 },
  sira: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  siraYazi: { fontSize: 13.5, fontWeight: '800' },
  adSatir: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ad: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  sen: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  senYazi: { color: '#111111', fontSize: 11, fontWeight: '800' },
  kadi: { fontSize: 12.5, marginTop: 1 },
  puan: { fontSize: 17, fontWeight: '800' },
  puanEk: { fontSize: 12, fontWeight: '500' },
  kuralAlt: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  kurallar: { borderRadius: 16, overflow: 'hidden' },
  kural: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  kuralPuan: { width: 42, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  kuralPuanYazi: { fontSize: 14, fontWeight: '800' },
  kuralAd: { fontSize: 14.5, fontWeight: '700' },
  kuralNot: { fontSize: 12.5, marginTop: 1 },
});
