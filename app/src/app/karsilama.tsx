import * as Location from 'expo-location';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { BasHarf } from '@/components/ekran';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { Dugme } from '@/components/yol-ui';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { Isik } from '@/components/zemin';
import { kategoriRenkleri } from '@/demo/akis';
import { useKarsilama } from '@/lib/karsilama';
import { olay } from '@/lib/analitik';
import { useOturum } from '@/lib/oturum';
import { profilGuncelle, sehirleriGetir } from '@/lib/profil';
import { pushAc } from '@/lib/push';
import { useTheme } from '@/theme';

type Madde = { ikon: IkonAdi | 'selam' | 'yolcu' | 'yolcuOl'; metin: ReactNode };
type Sayfa = { baslik: string; metin: string; maddeler: Madde[]; cizim: 'kartlar' | 'surus' | 'artci' | 'grup' | 'harita' };

const B = ({ children }: { children: ReactNode }) => <Text style={{ fontWeight: '800' }}>{children}</Text>;

const SAYFALAR: Sayfa[] = [
  {
    cizim: 'kartlar',
    baslik: 'Roteri’ye hoş geldin',
    metin: 'Türkiye’nin motosiklet topluluğu. Yol bilgisi, sohbet ve sürüş arkadaşı burada.',
    maddeler: [
      { ikon: 'selam', metin: <>Beğeni yerine <B>selam</B> verirsin</> },
      { ikon: 'motor', metin: <>Sürüşlere <B>“Ben de geliyorum”</B> ile katılırsın</> },
      { ikon: 'grupEkle', metin: 'Sürücüleri takip et, paylaşınca haberin olsun' },
      { ikon: 'anonim', metin: <>İstersen <B>anonim</B> paylaşırsın</> },
    ],
  },
  {
    cizim: 'surus',
    baslik: 'Birlikte sür',
    metin: '“Sürüş” paylaşarak buluşma kurarsın; başkalarının buluşmalarına da katılırsın.',
    maddeler: [
      { ikon: 'saat', metin: <><B>Anlık</B> ya da <B>planlı</B> sürüş kur</> },
      { ikon: 'motor', metin: <><B>“Ben de geliyorum”</B> ile istek gönder</> },
      { ikon: 'mesaj', metin: 'Onaylanınca sürüş grubu sohbeti açılır' },
      { ikon: 'takvim', metin: 'Saat ve buluşma yeri sohbetin üstünde durur' },
    ],
  },
  {
    cizim: 'artci',
    baslik: 'Artçı bul, artçı ol',
    metin: 'Artçı, motorun arkasında oturan yol arkadaşıdır. İster ara, ister sen ol.',
    maddeler: [
      { ikon: 'yolcu', metin: <>Arkan boşsa <B>“Artçı arıyorum”</B> ilanı aç</> },
      { ikon: 'yolcuOl', metin: <>Motorun yoksa <B>artçı olmak</B> için ilan aç</> },
      { ikon: 'kisiOk', metin: 'Kiminle süreceğine sen karar verirsin' },
      { ikon: 'mesaj', metin: 'Onaylanınca aranızda sohbet açılır' },
    ],
  },
  {
    cizim: 'grup',
    baslik: 'Grubunu bul ya da kur',
    metin: 'Motor grupları Roteri’de: ortak sohbet, ortak etiket ve gruplar arası haftalık sıralama.',
    maddeler: [
      { ikon: 'grup', metin: <>En çok <B>3 gruba</B> katılabilirsin</> },
      { ikon: 'etiket', metin: <>Grubunun <B>#etiketi</B> adının yanında görünür</> },
      { ikon: 'sohbet', metin: 'Üyeler grubun sohbetinde buluşur' },
      { ikon: 'arti', metin: <><B>Kendi grubunu</B> kurmak için başvur</> },
    ],
  },
  {
    cizim: 'harita',
    baslik: 'Harita ve garaj',
    metin: 'Yakınındaki sürüşleri ve yol uyarılarını haritada gör, motorlarını garajına ekle.',
    maddeler: [
      { ikon: 'harita', metin: <><B>Harita</B>: aktif sürüşler, ilanlar ve uyarılar</> },
      { ikon: 'garaj', metin: <><B>Garaj</B>: motorların, fotoğrafları ve yol karnen</> },
      { ikon: 'kupa', metin: <><B>Lig</B>: haftanın en hareketli sürücüleri</> },
    ],
  },
];

/** İlk kayıttan sonra bir kez gösterilen kısa tur: 5 tanıtım sayfası (artçı ve gruplar dahil) + isteğe bağlı şehir seçimi + izinler. */
const POPULER_SEHIRLER = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana'];

export default function Karsilama() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [listeH, setListeH] = useState(0);
  // Çizim alanı ekran yüksekliğine göre küçülür; yazılar ve düğme hep görünür kalır.
  const cizimH = listeH ? Math.max(170, Math.min(330, listeH - 380)) : 300;
  const { tamamla } = useKarsilama();
  const { kullanici } = useOturum();
  // Şehir adımı (isteğe bağlı): seçilen şehir hemen profile yazılır.
  const [sehirler, setSehirler] = useState<{ id: number; ad: string }[]>([]);
  const [sehirAra, setSehirAra] = useState('');
  const [secilenSehir, setSecilenSehir] = useState<{ id: number; ad: string } | null>(null);
  const [sehirHata, setSehirHata] = useState(false);
  useEffect(() => {
    sehirleriGetir().then(setSehirler).catch(() => {});
  }, []);
  const sehirOnerileri = useMemo(() => {
    const q = sehirAra.trim().toLocaleLowerCase('tr');
    if (!q) return sehirler.filter((x) => POPULER_SEHIRLER.includes(x.ad));
    return sehirler.filter((x) => x.ad.toLocaleLowerCase('tr').includes(q)).slice(0, 6);
  }, [sehirler, sehirAra]);
  const sehirSec = async (x: { id: number; ad: string }) => {
    setSehirHata(false);
    setSecilenSehir(x);
    setSehirAra('');
    if (kullanici && (await profilGuncelle(kullanici.id, { city_id: x.id }))) {
      setSecilenSehir(null);
      setSehirHata(true);
      return;
    }
    olay('sehir_secildi', false);
  };
  const kaydirma = useRef<FlatList>(null);
  const [sira, setSira] = useState(0);
  const [konumIzni, setKonumIzni] = useState<'bekle' | 'tamam' | 'red'>('bekle');
  const [bildirimIzni, setBildirimIzni] = useState<'bekle' | 'tamam' | 'red'>('bekle');
  const toplam = SAYFALAR.length + 2;
  const son = sira === toplam - 1;

  const bitir = () => {
    olay('karsilama_bitti', false);
    tamamla();
    router.replace('/akis' as Href);
  };
  const davetKoduGir = () => {
    bitir();
    router.push('/davet' as Href);
  };
  const git = (i: number) => {
    kaydirma.current?.scrollToOffset({ offset: i * width, animated: true });
    setSira(i);
  };
  const kaydi = (e: NativeSyntheticEvent<NativeScrollEvent>) => setSira(Math.round(e.nativeEvent.contentOffset.x / width));

  const konumIste = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setKonumIzni(status === 'granted' ? 'tamam' : 'red');
    } catch {
      setKonumIzni('red');
    }
  };
  const bildirimIste = async () => setBildirimIzni((await pushAc()) ? 'tamam' : 'red');


  // "İleri / Başla" düğmesi her sayfanın içeriğinin hemen altında; ekranın dibine yapışmaz.
  const devamDugmesi = () => (
    <View style={{ marginTop: 28, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <Dugme etiket={son ? 'Başla' : 'İleri'} boy="buyuk" ikon={son ? undefined : 'okSag'} onPress={son ? bitir : () => git(sira + 1)} style={{ flexDirection: 'row-reverse' }} />
    </View>
  );

  const maddeler = (liste: Madde[]) =>
    liste.map((m, i) => (
      <View key={i} style={styles.madde}>
        <View style={[styles.maddeIkon, { backgroundColor: c.kart }]}>
          {m.ikon === 'selam' ? (
            <ZaferIsareti boyut={19} renk={c.primary} fon={c.kart} dolu />
          ) : m.ikon === 'yolcu' ? (
            <YolcuIsareti tur="al" boyut={19} renk={c.primary} />
          ) : m.ikon === 'yolcuOl' ? (
            <YolcuIsareti tur="ol" boyut={19} renk={c.primary} />
          ) : (
            <Ikon ad={m.ikon} boyut={18} renk={c.primary} />
          )}
        </View>
        <Text style={[styles.maddeYazi, { color: '#D5D5D5' }]}>{m.metin}</Text>
      </View>
    ));

  const tanitim = (s: Sayfa) => (
    <ScrollView style={{ width }} contentContainerStyle={{ minHeight: listeH }} showsVerticalScrollIndicator={false} bounces={false}>
      <View style={{ height: cizimH }}>
        <Cizim tur={s.cizim} yukseklik={cizimH} />
      </View>
      <View style={styles.yazi}>
        <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">{s.baslik}</Text>
        <Text style={[styles.metin, { color: '#A5A5A5' }]}>{s.metin}</Text>
        <View style={styles.maddeler}>{maddeler(s.maddeler)}</View>
        {devamDugmesi()}
      </View>
    </ScrollView>
  );

  const sehirSayfasi = () => (
    <ScrollView style={{ width }} contentContainerStyle={styles.formSayfa} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={[styles.buyukIkon, { backgroundColor: `${c.primary}14` }]}>
        <Ikon ad="konum" boyut={30} renk={c.primary} />
      </View>
      <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">Şehrin neresi?</Text>
      <Text style={[styles.metin, { color: '#A5A5A5' }]}>İstersen şehrini seç; şehrindeki sürüşleri öne çıkarırız. Boş geçebilirsin.</Text>
      <View style={[styles.ara, { backgroundColor: c.kart }]}>
        <Ikon ad="ara" boyut={19} renk={c.textMuted} />
        <TextInput
          value={sehirAra}
          onChangeText={setSehirAra}
          placeholder="Şehir ara"
          placeholderTextColor="#7A7A7A"
          autoCorrect={false}
          accessibilityLabel="Şehir ara"
          style={[styles.araGirdi, { color: c.text }]}
        />
      </View>
      <View style={styles.haplar}>
        {sehirOnerileri.map((x) => {
          const on = secilenSehir?.id === x.id;
          return (
            <Pressable
              key={x.id}
              onPress={() => sehirSec(x)}
              accessibilityRole="button"
              accessibilityLabel={`${x.ad} şehrini seç`}
              accessibilityState={{ selected: on }}
              style={[styles.hap, on ? { backgroundColor: `${c.primary}1F`, borderColor: c.primary } : { backgroundColor: c.kart, borderColor: 'transparent' }]}>
              {on ? <Ikon ad="tik" boyut={14} renk={c.primary} /> : null}
              <Text style={[styles.hapYazi, { color: on ? c.primary : c.text }]}>{x.ad}</Text>
            </Pressable>
          );
        })}
      </View>
      {secilenSehir ? <Text style={[styles.not, { color: c.primary }]}>Şehrin: {secilenSehir.ad}</Text> : null}
      {sehirHata ? <Text style={[styles.not, { color: c.warning }]}>Kaydedilemedi; sonra profilinden seçebilirsin.</Text> : null}
      {devamDugmesi()}
    </ScrollView>
  );

  const izinSayfasi = () => (
    <ScrollView style={{ width }} contentContainerStyle={styles.formSayfa} showsVerticalScrollIndicator={false}>
      <View style={[styles.buyukIkon, { backgroundColor: `${c.primary}14` }]}>
        <Ikon ad="kalkan" boyut={30} renk={c.primary} />
      </View>
      <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">Son bir adım</Text>
      <Text style={[styles.metin, { color: '#A5A5A5' }]}>İzinler isteğe bağlı. Sonradan Ayarlar’dan değiştirebilirsin.</Text>
      <View style={{ gap: 10, marginTop: 20 }}>
        <IzinSatiri ikon="konum" baslik="Konum" aciklama="Yakınındaki sürüşleri göstermek ve gönderine konum eklemek için." durum={konumIzni} onPress={konumIste} />
        <IzinSatiri ikon="zil" baslik="Bildirimler" aciklama="Selam, yorum, yeni takipçi ve sürüş isteklerinden haberdar olmak için." durum={bildirimIzni} onPress={bildirimIste} />
      </View>
      {devamDugmesi()}
      <Pressable onPress={davetKoduGir} hitSlop={10} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: -14, paddingBottom: 24 }}>
        <Text style={{ color: c.textMuted, fontSize: 14.5, fontWeight: '600' }}>Davet kodum var</Text>
      </Pressable>
    </ScrollView>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.kap, { backgroundColor: c.bg, paddingTop: Math.max(insets.top, StatusBar.currentHeight ?? 0, 24) + 22 }]}>
      <View style={styles.ust}>
        <View style={styles.ilerleme} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: toplam, now: sira + 1 }}>
          {Array.from({ length: toplam }, (_, i) => (
            <View key={i} style={[styles.parca, { backgroundColor: i <= sira ? c.primary : c.surfaceAlt }]} />
          ))}
        </View>
        {!son ? (
          <Pressable onPress={bitir} hitSlop={12} accessibilityRole="button" accessibilityLabel="Turu atla">
            <Text style={[styles.atla, { color: c.textMuted }]}>Atla</Text>
          </Pressable>
        ) : (
          <View style={{ width: 30 }} />
        )}
      </View>
      <FlatList
        ref={kaydirma}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={kaydi}
        style={styles.sayfalar}
        onLayout={(e) => setListeH(Math.round(e.nativeEvent.layout.height))}
        extraData={[konumIzni, bildirimIzni, secilenSehir, sehirOnerileri, listeH]}
        data={[...SAYFALAR.map((_, i) => i), SAYFALAR.length, SAYFALAR.length + 1]}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(i) => String(i)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => {
          if (item === SAYFALAR.length) return sehirSayfasi();
          if (item > SAYFALAR.length) return izinSayfasi();
          return tanitim(SAYFALAR[item]);
        }}
      />
    </KeyboardAvoidingView>
  );
}

/** Tanıtım çizimleri: gerçek uygulama parçalarının küçük, sade kopyaları. */
function Cizim({ tur, yukseklik }: { tur: Sayfa['cizim']; yukseklik: number }) {
  const c = useTheme();
  const o = Math.min(1, yukseklik / 330);
  if (tur === 'kartlar') {
    return (
      <View style={{ flex: 1, transform: [{ scale: o }] }}>
        <Isik opaklik={0.1} style={{ top: 20, bottom: 10 }} />
        <View style={[styles.ark, { transform: [{ rotate: '4deg' }, { scale: 0.86 }] }]}>
          <OrnekKart ad="Mert Kaya" harf="M" harfRenk="#2F5D50" meta="Honda NC750X · 12 dk" etiket="Polis / Radar" ikon="polis" renk={kategoriRenkleri.uyari} metin="Çevirme var" bilgi={[['konum', 'Bahçelievler, İstanbul']]} />
        </View>
        <View style={[styles.on1, { transform: [{ rotate: '-2deg' }, { scale: 0.92 }] }]}>
          <OrnekKart ad="Yiğit Doğan" harf="Y" meta="Yamaha XSR900 · 1 sa" etiket="Sürüş" ikon="motor" renk={kategoriRenkleri.surus} metin="Sürüşe çıkacağım" bilgi={[['saat', 'Bugün 19:00'], ['konum', 'Barbaros, İstanbul']]} cta="Ben de geliyorum" />
        </View>
        <View style={[styles.selamHap, { backgroundColor: c.primary }]}>
          <ZaferIsareti boyut={16} renk="#111111" fon={c.primary} dolu />
          <Text style={styles.selamHapYazi}>+1 selam</Text>
        </View>
      </View>
    );
  }
  if (tur === 'surus') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', transform: [{ scale: o }] }}>
        <Isik opaklik={0.1} style={{ top: 20, bottom: 10 }} />
        <View style={{ marginHorizontal: 22, transform: [{ rotate: '-1.5deg' }] }}>
          <View style={[styles.bilet, { backgroundColor: '#1E1B12', borderColor: '#3A3320' }]}>
            <View style={styles.biletSol}>
              <Text style={[styles.biletGun, { color: c.primary }]}>BUGÜN</Text>
              <Text style={[styles.biletSaat, { color: c.text }]}>19:00</Text>
            </View>
            <View style={styles.biletAyrac} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.biletBaslik, { color: c.text }]}>Barbaros, İstanbul</Text>
              <Text style={{ color: '#BDBDBD', fontSize: 12.5 }}>2 sa 15 dk kaldı · 2,4 km</Text>
              <View style={[styles.gelen, { marginTop: 8 }]}>
                {['M', 'E', 'S'].map((h, i) => (
                  <View key={h} style={{ marginLeft: i ? -7 : 0, borderRadius: 15, borderWidth: 2, borderColor: '#1E1B12' }}>
                    <BasHarf harf={h} boyut={26} renk={['#2F5D50', '#1F3B4D', '#3A2E1A'][i]} yazi={['#E8FFF5', '#CFEFFF', c.primary][i]} />
                  </View>
                ))}
                <Text style={{ color: '#BDBDBD', fontSize: 12.5, marginLeft: 8 }}>3 kişi geliyor</Text>
              </View>
            </View>
          </View>
          <View style={[styles.istekHap, { backgroundColor: c.primary }]}>
            <Ikon ad="grupEkle" boyut={15} renk="#111111" />
            <Text style={styles.selamHapYazi}>2 istek · İncele</Text>
          </View>
        </View>
      </View>
    );
  }
  if (tur === 'artci') {
    return (
      <View style={{ flex: 1, transform: [{ scale: o }] }}>
        <Isik opaklik={0.1} style={{ top: 20, bottom: 10 }} />
        <View style={[styles.ark, { transform: [{ rotate: '4deg' }, { scale: 0.86 }] }]}>
          <OrnekKart ad="Ece Demir" harf="E" harfRenk="#1F3B4D" meta="8 dk" etiket="Yolculuk arıyor" ikon="yolcuOl" renk={kategoriRenkleri.yolcu} metin="Hafta sonu bir sürüşe katılmak istiyorum" bilgi={[['konum', 'Kadıköy, İstanbul']]} />
        </View>
        <View style={[styles.on1, { transform: [{ rotate: '-2deg' }, { scale: 0.92 }] }]}>
          <OrnekKart ad="Mert Kaya" harf="M" harfRenk="#2F5D50" meta="Honda NC750X · 1 sa" etiket="Yolcu arıyor" ikon="yolcu" renk={kategoriRenkleri.yolcu} metin="Şile’ye kahvaltıya, arkam boş" bilgi={[['saat', 'Cumartesi 09:30'], ['konum', 'Beykoz, İstanbul']]} cta="Artçı ol" />
        </View>
      </View>
    );
  }
  if (tur === 'grup') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', transform: [{ scale: o }] }}>
        <Isik opaklik={0.1} style={{ top: 20, bottom: 10 }} />
        <View style={[styles.ornek, styles.grupKart, { backgroundColor: c.kart }]}>
          <View style={styles.ornekUst}>
            <BasHarf harf="Ş" boyut={52} renk="#3A2E1A" yazi={c.primary} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Şile Sabahçıları</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <OrnekEtiket />
                <Text style={{ color: '#9A9A9A', fontSize: 12.5 }}>24 üye · İstanbul</Text>
              </View>
            </View>
          </View>
          <View style={[styles.ornekBilgi, { backgroundColor: c.kartIc }]}>
            <View style={styles.ornekBilgiSatir}>
              <Ikon ad="kupa" boyut={15} renk={c.primary} />
              <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '600' }}>Bu hafta 2. sırada</Text>
            </View>
            <View style={[styles.ornekBilgiSatir, { borderTopWidth: 1, borderTopColor: '#303030' }]}>
              <BasHarf harf="E" boyut={22} renk="#1F3B4D" yazi="#CFEFFF" />
              <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '700' }}>Ece</Text>
              <OrnekEtiket />
              <Text style={{ flex: 1, color: '#BDBDBD', fontSize: 12.5 }} numberOfLines={1}>Yarın yedide köprüde</Text>
            </View>
          </View>
        </View>
      </View>
    );
  }
  const pinler: [number, number, string, IkonAdi | 'yolcu'][] = [
    [0.34, 0.42, kategoriRenkleri.uyari, 'polis'],
    [0.6, 0.3, kategoriRenkleri.yolcu, 'yolcu'],
    [0.46, 0.6, kategoriRenkleri.surus, 'motor'],
  ];
  return (
    <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 22 }}>
      <View style={[styles.harita, { height: yukseklik - 40, backgroundColor: '#17202B' }]}>
        <Svg width="100%" height="100%" viewBox="0 0 340 260" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
          <Path d="M-10 70 C 60 50, 120 110, 200 80 S 330 40, 360 70" stroke="#8A6A2A" strokeOpacity={0.7} strokeWidth={2.4} fill="none" />
          <Path d="M40 -10 C 70 80, 140 120, 120 200 S 160 260, 200 290" stroke="#8A6A2A" strokeOpacity={0.6} strokeWidth={2} fill="none" />
          <Path d="M-10 200 C 80 180, 170 230, 260 190 S 330 170, 360 180" stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={1.5} fill="none" />
          <Path d="M240 -10 C 220 60, 280 120, 250 200" stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={1.5} fill="none" />
          <Circle cx={110} cy={168} r={7} fill="#4C8DFF" stroke="#FFFFFF" strokeWidth={2.5} />
        </Svg>
        {pinler.map(([x, y, r, ik], i) => (
          <View key={i} style={[styles.pin, { left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: r }]}>
            {ik === 'yolcu' ? <YolcuIsareti tur="al" boyut={17} renk="#0E1A14" /> : <Ikon ad={ik} boyut={ik === 'motor' ? 19 : 16} renk={ik === 'motor' ? '#111111' : '#FFFFFF'} />}
          </View>
        ))}
        <View style={[styles.saatEtiket, { left: '58%', top: '57%' }]}>
          <Text style={{ color: '#F5F5F5', fontSize: 11.5, fontWeight: '700' }}>Bugün 19:00</Text>
        </View>
      </View>
    </View>
  );
}

/** Adın yanındaki grup etiketinin dokunulmayan örneği. */
function OrnekEtiket() {
  const c = useTheme();
  return (
    <View style={[styles.grupEtiket, { backgroundColor: `${c.primary}1F`, borderColor: `${c.primary}4D` }]}>
      <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>#ŞİLE</Text>
    </View>
  );
}

function OrnekKart({ ad, harf, harfRenk, meta, etiket, ikon, renk, metin, bilgi, cta }: {
  ad: string; harf: string; harfRenk?: string; meta: string; etiket: string; ikon: IkonAdi | 'yolcu' | 'yolcuOl'; renk: string; metin: string; bilgi: [IkonAdi, string][]; cta?: string;
}) {
  const c = useTheme();
  return (
    <View style={[styles.ornek, { backgroundColor: c.kart }]}>
      <View style={styles.ornekUst}>
        <BasHarf harf={harf} boyut={36} renk={harfRenk ?? '#3A2E1A'} yazi={harfRenk ? '#E8FFF5' : c.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.ornekAd, { color: c.text }]}>{ad}</Text>
          <Text style={{ color: '#8C8C8C', fontSize: 11.5 }}>{meta}</Text>
        </View>
        <View style={[styles.etiket, { backgroundColor: `${renk}1F` }]}>
          {ikon === 'yolcu' || ikon === 'yolcuOl' ? <YolcuIsareti tur={ikon === 'yolcu' ? 'al' : 'ol'} boyut={13} renk={renk} /> : <Ikon ad={ikon} boyut={12} renk={renk} />}
          <Text style={{ color: renk, fontSize: 11, fontWeight: '700' }}>{etiket}</Text>
        </View>
      </View>
      <Text style={[styles.ornekMetin, { color: c.text }]}>{metin}</Text>
      <View style={[styles.ornekBilgi, { backgroundColor: c.kartIc }]}>
        {bilgi.map(([ik, t], i) => (
          <View key={t} style={[styles.ornekBilgiSatir, i > 0 && { borderTopWidth: 1, borderTopColor: '#303030' }]}>
            <Ikon ad={ik} boyut={15} renk={renk} />
            <Text style={{ color: ik === 'saat' ? renk : c.text, fontSize: 12.5, fontWeight: '600' }}>{t}</Text>
          </View>
        ))}
      </View>
      <View style={styles.ornekAlt}>
        <ZaferIsareti boyut={16} renk="#9A9A9A" fon={c.kart} dolu />
        <Text style={{ color: '#9A9A9A', fontSize: 12, fontWeight: '600' }}>3</Text>
        <Ikon ad="yorum" boyut={16} renk="#9A9A9A" />
        <View style={{ flex: 1 }} />
        {cta ? (
          <View style={[styles.cta, { backgroundColor: renk }]}>
            <Text style={{ color: '#111111', fontSize: 12, fontWeight: '800' }}>{cta}</Text>
          </View>
        ) : null}
        <Ikon ad="ucNokta" boyut={17} renk="#7A7A7A" />
      </View>
    </View>
  );
}

function IzinSatiri({ ikon, baslik, aciklama, durum, onPress }: { ikon: IkonAdi; baslik: string; aciklama: string; durum: 'bekle' | 'tamam' | 'red'; onPress: () => void }) {
  const c = useTheme();
  return (
    <View style={[styles.izin, { backgroundColor: c.kart }]}>
      <View style={[styles.maddeIkon, { backgroundColor: `${c.primary}1A`, width: 40, height: 40, borderRadius: 12 }]}>
        <Ikon ad={ikon} boyut={20} renk={c.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.izinBaslik, { color: c.text }]}>{baslik}</Text>
        <Text style={[styles.izinMetin, { color: c.textMuted }]}>{aciklama}</Text>
        {durum === 'red' ? <Text style={[styles.izinMetin, { color: c.warning }]}>İzin verilmedi; sonradan telefon ayarlarından açabilirsin.</Text> : null}
      </View>
      {durum === 'tamam' ? (
        <Ikon ad="tikDaire" dolu boyut={24} renk={c.success} />
      ) : (
        <Dugme etiket="Aç" boy="kucuk" onPress={onPress} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingLeft: 26, paddingRight: 26, height: 28 },
  ilerleme: { flex: 1, flexDirection: 'row', gap: 6 },
  parca: { flex: 1, height: 4, borderRadius: 2 },
  atla: { fontSize: 14.5, fontWeight: '600' },
  sayfalar: { flex: 1 },
  yazi: { paddingHorizontal: 24, paddingTop: 6, paddingBottom: 16 },
  baslik: { fontSize: 29, fontWeight: '800', letterSpacing: -0.7 },
  metin: { fontSize: 15, lineHeight: 22, marginTop: 8 },
  maddeler: { marginTop: 4 },
  madde: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  maddeIkon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  maddeYazi: { flex: 1, fontSize: 14.5, lineHeight: 20 },
  alt: { paddingHorizontal: 24, paddingTop: 10 },
  ark: { position: 'absolute', left: 44, right: 20, top: 22, opacity: 0.45 },
  on1: { position: 'absolute', left: 22, right: 30, top: 78 },
  selamHap: { position: 'absolute', right: 26, top: 66, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, transform: [{ rotate: '3deg' }] },
  selamHapYazi: { color: '#111111', fontWeight: '800', fontSize: 12.5 },
  ornek: { borderRadius: 22, padding: 14, paddingBottom: 8, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 18 }, elevation: 12 },
  grupKart: { marginHorizontal: 22, paddingBottom: 14, transform: [{ rotate: '-1.5deg' }] },
  grupEtiket: { height: 19, paddingHorizontal: 6, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ornekUst: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ornekAd: { fontSize: 14, fontWeight: '700' },
  etiket: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99 },
  ornekMetin: { fontSize: 15, marginTop: 10 },
  ornekBilgi: { borderRadius: 13, marginTop: 10, paddingHorizontal: 11 },
  ornekBilgiSatir: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34 },
  ornekAlt: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, marginTop: 2 },
  cta: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, marginRight: 6 },
  bilet: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, padding: 14, paddingLeft: 0 },
  biletSol: { width: 84, alignItems: 'center', justifyContent: 'center' },
  biletGun: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.1 },
  biletSaat: { fontSize: 24, fontWeight: '800' },
  biletAyrac: { borderLeftWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.11)', marginRight: 14 },
  biletBaslik: { fontSize: 16, fontWeight: '800' },
  gelen: { flexDirection: 'row', alignItems: 'center' },
  istekHap: { position: 'absolute', right: 14, bottom: -18, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99 },
  harita: { borderRadius: 24, overflow: 'hidden' },
  pin: { position: 'absolute', width: 36, height: 36, marginLeft: -18, marginTop: -18, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#121212' },
  saatEtiket: { position: 'absolute', backgroundColor: 'rgba(18,18,18,0.88)', borderWidth: 1, borderColor: '#2E2E2E', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  formSayfa: { paddingHorizontal: 24, paddingTop: 36, paddingBottom: 20 },
  buyukIkon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  ara: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 16, paddingHorizontal: 14, marginTop: 20 },
  araGirdi: { flex: 1, fontSize: 15.5, padding: 0 },
  haplar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  hap: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 38, paddingHorizontal: 15, borderRadius: 19, borderWidth: 1.5 },
  hapYazi: { fontSize: 14, fontWeight: '600' },
  not: { fontSize: 13.5, marginTop: 14 },
  izin: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18 },
  izinBaslik: { fontSize: 15.5, fontWeight: '700' },
  izinMetin: { fontSize: 12.5, lineHeight: 18 },
});
