import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AltCizgiSekmeler, Bolum } from '@/components/ekran';
import { etiketBilgisi, kisaZaman } from '@/components/gonderi-karti';
import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { GrupSatiri } from '@/components/grup-ui';
import { Ikon } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import type { AkisGonderisi } from '@/lib/akis';
import { aramaUyar, normalize } from '@/lib/akis-filtre';
import { grupListesi, type GrupOzeti } from '@/lib/grup';
import { useOturum } from '@/lib/oturum';
import { takipDegistir } from '@/lib/profil';
import { surucuAraAyrintili, type SurucuAyrinti } from '@/lib/surucu-ara';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

const GECMIS_ANAHTAR = 'roteri.arama.gecmis.v1';
type Sekme = 'hepsi' | 'surucu' | 'gonderi';

/** Metinde aranan sözcükleri sarı vurgular (Türkçe harf farkı gözetmeden). */
function Vurgulu({ metin, sorgu, style, satir }: { metin: string; sorgu: string; style: object; satir?: number }) {
  const c = useTheme();
  const kelimeler = normalize(sorgu).split(/\s+/).filter((k) => k.length > 1);
  if (!kelimeler.length) return <Text style={style} numberOfLines={satir}>{metin}</Text>;
  const n = normalize(metin);
  if (n.length !== metin.length) return <Text style={style} numberOfLines={satir}>{metin}</Text>;
  // normalize harf sayısını korur (tek harf → tek harf), konumlar özgün metne uyar.
  const isaret = new Array<boolean>(metin.length).fill(false);
  for (const k of kelimeler) {
    let i = n.indexOf(k);
    while (i >= 0) {
      for (let j = i; j < i + k.length; j++) isaret[j] = true;
      i = n.indexOf(k, i + k.length);
    }
  }
  const parcalar: { t: string; v: boolean }[] = [];
  for (let i = 0; i < metin.length; i++) {
    const son = parcalar[parcalar.length - 1];
    if (son && son.v === isaret[i]) son.t += metin[i];
    else parcalar.push({ t: metin[i], v: isaret[i] });
  }
  return (
    <Text style={style} numberOfLines={satir}>
      {parcalar.map((p, i) => (p.v ? <Text key={i} style={{ color: c.primary, backgroundColor: `${c.primary}24` }}>{p.t}</Text> : p.t))}
    </Text>
  );
}

/**
 * Akışta arama: tek kutu; yazdıkça sürücüler ve gönderiler ayrı bölümlerde, eşleşen kelime sarı.
 * Boşken son aramalar ve akış filtresine geçiş.
 */
export function AkisArama({
  gorunur,
  onKapat,
  gonderiler,
  onFiltre,
  filtreSayisi,
}: {
  gorunur: boolean;
  onKapat: () => void;
  gonderiler: AkisGonderisi[];
  onFiltre: () => void;
  filtreSayisi: number;
}) {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici } = useOturum();
  const [sorgu, setSorgu] = useState('');
  const [sekme, setSekme] = useState<Sekme>('hepsi');
  const [suruculer, setSuruculer] = useState<SurucuAyrinti[]>([]);
  const [araniyor, setAraniyor] = useState(false);
  const [gecmis, setGecmis] = useState<string[]>([]);
  const girdi = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!gorunur) return;
    AsyncStorage.getItem(GECMIS_ANAHTAR)
      .then((v) => setGecmis(v ? (JSON.parse(v) as string[]).slice(0, 8) : []))
      .catch(() => {});
    const t = setTimeout(() => girdi.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [gorunur]);

  const q = sorgu.trim();
  // Gruplar: ad ya da etiketle; # ile başlayan arama yalnız gruplara bakar.
  const [gruplar, setGruplar] = useState<GrupOzeti[]>([]);
  const etiketAramasi = q.startsWith('#');
  useEffect(() => {
    if (q.replace(/^#/, '').length < 2) return setGruplar([]);
    let iptal = false;
    const t = setTimeout(() => {
      grupListesi({ arama: q })
        .then((r) => !iptal && setGruplar(r.veri ?? []))
        .catch(() => {});
    }, 300);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [q]);
  useEffect(() => {
    if (q.length < 2) {
      setSuruculer([]);
      setAraniyor(false);
      return;
    }
    let iptal = false;
    setAraniyor(true);
    const t = setTimeout(() => {
      surucuAraAyrintili(q, kullanici?.id).then((l) => {
        if (iptal) return;
        setSuruculer(l);
        setAraniyor(false);
      });
    }, 300);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [q, kullanici?.id]);

  const postlar = useMemo(() => (q.length < 2 ? [] : gonderiler.filter((g) => aramaUyar(g, q)).slice(0, 40)), [gonderiler, q]);

  const gecmiseEkle = (t: string) => {
    const s = t.trim();
    if (s.length < 2) return;
    const yeni = [s, ...gecmis.filter((x) => x.toLocaleLowerCase('tr') !== s.toLocaleLowerCase('tr'))].slice(0, 8);
    setGecmis(yeni);
    AsyncStorage.setItem(GECMIS_ANAHTAR, JSON.stringify(yeni)).catch(() => {});
  };
  const kapat = () => {
    setSorgu('');
    setSekme('hepsi');
    onKapat();
  };
  const takip = async (s: SurucuAyrinti) => {
    if (!kullanici) return;
    hafifTitresim();
    const yeni = !s.takipEdiyor;
    setSuruculer((l) => l.map((x) => (x.id === s.id ? { ...x, takipEdiyor: yeni } : x)));
    if (!(await takipDegistir(kullanici.id, s.id, yeni))) setSuruculer((l) => l.map((x) => (x.id === s.id ? { ...x, takipEdiyor: !yeni } : x)));
  };

  if (!gorunur) return null;

  const surucuSatiri = (s: SurucuAyrinti) => (
    <Pressable
      key={s.id}
      onPress={() => {
        gecmiseEkle(q);
        router.push({ pathname: '/profil/[id]', params: { id: s.id } } as unknown as Href);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${s.ad} profilini aç`}
      style={({ pressed }) => [styles.surucu, pressed && { opacity: 0.7 }]}>
      <Avatar name={s.ad} uri={s.avatarUrl} size={44} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ flexShrink: 1 }}>
            <Vurgulu metin={s.ad} sorgu={q} satir={1} style={[styles.surucuAd, { color: c.text }]} />
          </View>
          <KisiGrupEtiketi kullaniciId={s.id} kucuk />
        </View>
        <Text style={[styles.surucuAlt, { color: c.textMuted }]} numberOfLines={1}>
          {[s.motor, s.sehir].filter(Boolean).join(' · ') || `@${s.kullanici}`}
        </Text>
      </View>
      {kullanici && kullanici.id !== s.id ? (
        <Dugme etiket={s.takipEdiyor ? 'Takiptesin' : 'Takip et'} tur={s.takipEdiyor ? 'koyu' : 'dolu'} boy="kucuk" onPress={() => takip(s)} />
      ) : null}
    </Pressable>
  );
  const gonderiSatiri = (g: AkisGonderisi) => {
    const e = etiketBilgisi(g);
    return (
      <Pressable
        key={g.id}
        onPress={() => {
          gecmiseEkle(q);
          router.push({ pathname: '/gonderi/[id]', params: { id: g.id } } as unknown as Href);
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.gonderi, { backgroundColor: c.kart }, pressed && { opacity: 0.8 }]}>
        <View style={[styles.nokta, { backgroundColor: e.renk }]} />
        <View style={{ flex: 1 }}>
          <Vurgulu metin={g.metin} sorgu={q} satir={2} style={[styles.gonderiMetin, { color: c.text }]} />
          <Text style={[styles.gonderiAlt, { color: c.textMuted }]} numberOfLines={1}>
            {[e.yazi, g.yazar, kisaZaman(g.zaman)].join(' · ')}
          </Text>
        </View>
      </Pressable>
    );
  };

  const bos = q.length < 2;
  const hicYok = !bos && !araniyor && !suruculer.length && !postlar.length && !gruplar.length;
  type Oge = { tur: 'baslik'; ad: string } | { tur: 'surucu'; s: SurucuAyrinti } | { tur: 'gonderi'; g: AkisGonderisi } | { tur: 'grup'; g: GrupOzeti } | { tur: 'daha'; ne: Sekme; ad: string };
  const ogeler: Oge[] = [];
  if (!bos && sekme === 'hepsi' && gruplar.length) {
    ogeler.push({ tur: 'baslik', ad: 'Gruplar' });
    (etiketAramasi ? gruplar : gruplar.slice(0, 3)).forEach((g) => ogeler.push({ tur: 'grup', g }));
  }
  if (!bos && !etiketAramasi) {
    if (sekme !== 'gonderi' && suruculer.length) {
      if (sekme === 'hepsi') ogeler.push({ tur: 'baslik', ad: 'Sürücüler' });
      (sekme === 'hepsi' ? suruculer.slice(0, 3) : suruculer).forEach((s) => ogeler.push({ tur: 'surucu', s }));
      if (sekme === 'hepsi' && suruculer.length > 3) ogeler.push({ tur: 'daha', ne: 'surucu', ad: `Tüm sürücüler (${suruculer.length})` });
    }
    if (sekme !== 'surucu' && postlar.length) {
      if (sekme === 'hepsi') ogeler.push({ tur: 'baslik', ad: 'Gönderiler' });
      (sekme === 'hepsi' ? postlar.slice(0, 5) : postlar).forEach((g) => ogeler.push({ tur: 'gonderi', g }));
      if (sekme === 'hepsi' && postlar.length > 5) ogeler.push({ tur: 'daha', ne: 'gonderi', ad: `Tüm gönderiler (${postlar.length})` });
    }
  }

  return (
    <View style={[styles.kap, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.ust}>
        <Pressable onPress={kapat} hitSlop={10} accessibilityRole="button" accessibilityLabel="Aramayı kapat" style={styles.geri}>
          <Ikon ad="geriOk" boyut={28} renk={c.text} />
        </Pressable>
        <View style={[styles.kutu, { backgroundColor: c.kart, borderColor: c.primary }]}>
          <Ikon ad="ara" boyut={19} renk={c.primary} />
          <TextInput
            ref={girdi}
            value={sorgu}
            onChangeText={setSorgu}
            onSubmitEditing={() => gecmiseEkle(sorgu)}
            placeholder="Sürücü, yer ya da gönderi ara"
            placeholderTextColor="#7A7A7A"
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Ara"
            style={[styles.girdi, { color: c.text }]}
          />
          {sorgu ? (
            <Pressable onPress={() => setSorgu('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Aramayı temizle">
              <Ikon ad="kapatDaire" boyut={18} renk="#6A6A6A" />
            </Pressable>
          ) : null}
        </View>
      </View>
      {!bos ? (
        <AltCizgiSekmeler
          sekmeler={[
            { id: 'hepsi', ad: 'Tümü' },
            { id: 'surucu', ad: 'Sürücüler', sayi: suruculer.length },
            { id: 'gonderi', ad: 'Gönderiler', sayi: postlar.length },
          ]}
          secili={sekme}
          onSec={setSekme}
          aralik={24}
          kenar={20}
          style={{ marginTop: 6 }}
        />
      ) : null}

      {bos ? (
        <View style={styles.icerik}>
          <Pressable onPress={onFiltre} accessibilityRole="button" accessibilityLabel="Akışı filtrele" style={({ pressed }) => [styles.filtre, { backgroundColor: c.kart }, pressed && { opacity: 0.8 }]}>
            <View style={[styles.filtreSimge, { backgroundColor: `${c.primary}1A` }]}>
              <Ikon ad="filtre" boyut={19} renk={c.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.filtreBaslik, { color: c.text }]}>Akışı filtrele</Text>
              <Text style={[styles.filtreAlt, { color: c.textMuted }]}>Yakınımdakiler, şehir, sıralama ve zaman</Text>
            </View>
            {filtreSayisi ? (
              <View style={[styles.rozet, { backgroundColor: c.primary }]}>
                <Text style={styles.rozetYazi}>{filtreSayisi}</Text>
              </View>
            ) : null}
            <Ikon ad="ileri" boyut={20} renk={c.textMuted} />
          </Pressable>
          {gecmis.length ? (
            <>
              <Bolum baslik="Son aramalar" style={{ marginTop: 24 }} />
              <View style={styles.gecmis}>
                {gecmis.map((t) => (
                  <Pressable key={t} onPress={() => setSorgu(t)} accessibilityRole="button" accessibilityLabel={`${t} ara`} style={[styles.gecmisHap, { backgroundColor: c.kart }]}>
                    <Ikon ad="gecmis" boyut={15} renk={c.textMuted} />
                    <Text style={[styles.gecmisYazi, { color: c.text }]}>{t}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
        </View>
      ) : hicYok ? (
        <View style={styles.yok}>
          <Ikon ad="ara" boyut={30} renk={c.textMuted} />
          <Text style={[styles.yokBaslik, { color: c.text }]}>{`“${q}” için sonuç yok`}</Text>
          <Text style={[styles.yokMetin, { color: c.textMuted }]}>Başka bir kelime dene; sürücü adı, yer ya da motor modeliyle arayabilirsin.</Text>
        </View>
      ) : (
        <FlatList
          data={ogeler}
          keyExtractor={(o, i) => (o.tur === 'surucu' ? `s${o.s.id}` : o.tur === 'gonderi' ? `g${o.g.id}` : `${o.tur}${i}`)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 30 }]}
          ListHeaderComponent={araniyor && !suruculer.length ? <ActivityIndicator color={c.primary} style={{ marginVertical: 14 }} /> : undefined}
          renderItem={({ item: o }) =>
            o.tur === 'baslik' ? (
              <Bolum baslik={o.ad} style={{ marginTop: 14 }} />
            ) : o.tur === 'surucu' ? (
              surucuSatiri(o.s)
            ) : o.tur === 'grup' ? (
              <View style={{ marginBottom: 8 }}>
                <GrupSatiri
                  g={o.g}
                  onPress={() => {
                    gecmiseEkle(q);
                    router.push({ pathname: '/grup/[id]', params: { id: o.g.id } } as unknown as Href);
                  }}
                />
              </View>
            ) : o.tur === 'gonderi' ? (
              <View style={{ marginBottom: 8 }}>{gonderiSatiri(o.g)}</View>
            ) : (
              <Pressable onPress={() => setSekme(o.ne)} accessibilityRole="button" style={styles.daha}>
                <Text style={[styles.dahaYazi, { color: c.primary }]}>{o.ad}</Text>
                <Ikon ad="ileri" boyut={16} renk={c.primary} />
              </Pressable>
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 8, paddingRight: 16, height: 62 },
  geri: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  kutu: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, borderWidth: 1.5, paddingHorizontal: 15 },
  girdi: { flex: 1, fontSize: 16, padding: 0 },
  icerik: { paddingHorizontal: 18, paddingTop: 10 },
  surucu: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  surucuAd: { fontSize: 15.5, fontWeight: '700' },
  surucuAlt: { fontSize: 12.5, marginTop: 2 },
  gonderi: { flexDirection: 'row', gap: 11, padding: 14, borderRadius: 16 },
  nokta: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  gonderiMetin: { fontSize: 15, lineHeight: 21 },
  gonderiAlt: { fontSize: 12.5, marginTop: 5 },
  daha: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 10 },
  dahaYazi: { fontSize: 14, fontWeight: '700' },
  filtre: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18 },
  filtreSimge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  filtreBaslik: { fontSize: 15.5, fontWeight: '700' },
  filtreAlt: { fontSize: 12.5, marginTop: 2 },
  rozet: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  rozetYazi: { color: '#111111', fontSize: 12, fontWeight: '800' },
  gecmis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gecmisHap: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: 18 },
  gecmisYazi: { fontSize: 14 },
  yok: { alignItems: 'center', paddingHorizontal: 40, paddingTop: 80, gap: 8 },
  yokBaslik: { fontSize: 18, fontWeight: '800', marginTop: 8, textAlign: 'center' },
  yokMetin: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
