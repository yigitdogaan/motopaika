import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { AltSayfa, Anahtar, Bolum, EkranBasligi, EtiketliAlan } from '@/components/ekran';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { OnayKutusu } from '@/components/onay-kutusu';
import { Dugme } from '@/components/yol-ui';
import { engellenenler, hesapBilgisi, kullaniciAdiDegistir, kullaniciAdiGetir, sifreDegistir, type EngelliKisi, type HesapBilgisi } from '@/lib/ayarlar';
import { useBildirim } from '@/lib/bildirim';
import { ligBenim, ligdeGorunAyarla, useLigYenile } from '@/lib/lig';
import { useGruplarim } from '@/lib/grup';
import { tercihleriKaydet, tercihleriOku, VARSAYILAN_TERCIH, type BildirimTercihleri } from '@/lib/surus';
import { useOturum } from '@/lib/oturum';
import { engelle, profilGetir, useBenimAvatarim } from '@/lib/profil';
import { PUSH_AYAR, pushAc, pushKapat } from '@/lib/push';
import { magazadaPuanla } from '@/lib/puan';
import { hesabiSil } from '@/lib/sifre';
import { supabase } from '@/lib/supabase';
import { useTema, useTheme, type TemaTercihi } from '@/theme';

const KURALLAR = [
  'Saygılı ol: hakaret, nefret söylemi ve tehdit yasaktır.',
  'Kişisel bilgi paylaşma: IBAN ve T.C. kimlik gizlenir, telefon yalnız mesajlarda paylaşılabilir. Başkasının plakasını izinsiz paylaşma.',
  'Spam, reklam ve dolandırıcılık içerikleri kaldırılır.',
  'Güvenli sürüş: tehlikeli sürüşü özendiren paylaşımlar yapma.',
  'Tekrarlayan ihlallerde hesap askıya alınır ya da yasaklanır.',
];

function Grup({ baslik, children }: { baslik: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View>
      <Bolum baslik={baslik} style={{ marginTop: 22, marginBottom: 8 }} />
      <View style={[styles.kart, { backgroundColor: c.kart }]}>{children}</View>
    </View>
  );
}

function Satir({
  ikon, baslik, deger, yan, onPress, sag, tehlikeli, son,
}: {
  ikon: IkonAdi; baslik: string; deger?: string; yan?: string; onPress?: () => void; sag?: ReactNode; tehlikeli?: boolean; son?: boolean;
}) {
  const c = useTheme();
  const renk = tehlikeli ? c.kirmizi : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={deger || yan ? `${baslik}, ${deger ?? yan}` : baslik}
      style={({ pressed }) => [styles.satir, !son && { borderBottomColor: c.ayirac, borderBottomWidth: 1 }, pressed && onPress && { backgroundColor: c.kartIc }]}>
      <Ikon ad={ikon} boyut={21} renk={tehlikeli ? c.kirmizi : c.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.satirBaslik, { color: renk }]}>{baslik}</Text>
        {deger ? <Text style={[styles.satirDeger, { color: c.textMuted }]} numberOfLines={1}>{deger}</Text> : null}
      </View>
      {yan ? <Text style={[styles.satirYan, { color: c.textMuted }]} numberOfLines={1}>{yan}</Text> : null}
      {sag ?? (onPress ? <Ikon ad="ileri" boyut={18} renk={c.textMuted} /> : null)}
    </Pressable>
  );
}

const TEMA_SECENEKLERI: { id: TemaTercihi; ad: string }[] = [
  { id: 'koyu', ad: 'Koyu' },
  { id: 'acik', ad: 'Açık' },
  { id: 'sistem', ad: 'Sistem' },
];

/** Görünüm: üç seçenekli tek düğme; her seçeneğin başında küçük bir örnek daire. */
function TemaSecici() {
  const c = useTheme();
  const { tercih, tercihDegistir } = useTema();
  return (
    <View style={[styles.tema, { backgroundColor: c.kart }]} accessibilityRole="radiogroup">
      {TEMA_SECENEKLERI.map((s) => {
        const secili = tercih === s.id;
        return (
          <Pressable
            key={s.id}
            onPress={() => tercihDegistir(s.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: secili }}
            accessibilityLabel={`${s.ad} tema`}
            style={[styles.temaSecenek, secili && { backgroundColor: c.surfaceAlt }]}>
            <View style={[styles.temaDaire, { borderColor: '#6A6A6A', backgroundColor: s.id === 'koyu' ? '#121212' : s.id === 'acik' ? '#F5F5F5' : 'transparent', overflow: 'hidden' }]}>
              {s.id === 'sistem' ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%', backgroundColor: '#F5F5F5' }} /> : null}
            </View>
            <Text style={[styles.temaYazi, { color: secili ? c.text : c.textMuted, fontWeight: secili ? '700' : '600' }]}>{s.ad}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Ayarlar() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kullanici, cikisYap } = useOturum();
  const { hepsiniOkunduYap, okunmamis } = useBildirim();
  const gercek = !!supabase && !!kullanici;

  const [hesap, setHesap] = useState<HesapBilgisi>({ eposta: null, saglayici: 'email' });
  const [pushAcik, setPushAcik] = useState(true);
  const [tercih, setTercih] = useState<BildirimTercihleri>(VARSAYILAN_TERCIH);
  const { gruplar } = useGruplarim();
  const gorunenEtiket = gruplar.find((g) => g.gorunen)?.etiket ?? null;
  useEffect(() => {
    if (gercek && kullanici) tercihleriOku(kullanici.id).then(setTercih).catch(() => {});
  }, [gercek, kullanici]);
  const [ligGorunur, setLigGorunur] = useState(true);
  const ligYenile = useLigYenile();
  useEffect(() => {
    if (gercek) ligBenim('tum').then((b) => b && setLigGorunur(b.gorunur)).catch(() => {});
  }, [gercek]);
  const ligDegistir = async (deger: boolean) => {
    setLigGorunur(deger);
    if (await ligdeGorunAyarla(deger)) {
      ligYenile();
      if (!deger) Alert.alert('Ligden gizlendin', 'Puanların birikmeye devam eder.');
    }
    else {
      setLigGorunur(!deger);
      Alert.alert('Kaydedilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    }
  };
  const tercihDegistir = async (anahtar: keyof BildirimTercihleri, deger: boolean) => {
    if (!kullanici) return;
    const onceki = tercih;
    const yeni = { ...tercih, [anahtar]: deger };
    setTercih(yeni);
    if (!(await tercihleriKaydet(kullanici.id, yeni))) {
      setTercih(onceki);
      Alert.alert('Kaydedilemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
    }
  };
  const [konumIzni, setKonumIzni] = useState<string>('…');
  const [engelliler, setEngelliler] = useState<EngelliKisi[]>([]);
  const [kadi, setKadi] = useState('');
  const [sehir, setSehir] = useState<string | null>(null);
  const avatar = useBenimAvatarim(kullanici?.id);

  const [panel, setPanel] = useState<null | 'kadi' | 'sifre' | 'engel' | 'kurallar'>(null);
  const [silAcik, setSilAcik] = useState(false);
  const [cikisAcik, setCikisAcik] = useState(false);
  const [yeniKadi, setYeniKadi] = useState('');
  const [mevcutSifre, setMevcutSifre] = useState('');
  const [yeniSifre, setYeniSifre] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);

  const konumDurumu = useCallback(async () => {
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      setKonumIzni(status === 'granted' ? 'Açık' : status === 'denied' ? 'Kapalı' : 'Sorulmadı');
    } catch {
      setKonumIzni('Bilinmiyor');
    }
  }, []);

  const engelYukle = useCallback(async () => {
    if (kullanici) setEngelliler(await engellenenler(kullanici.id));
  }, [kullanici]);

  useEffect(() => {
    konumDurumu();
    AsyncStorage.getItem(PUSH_AYAR).then((v) => setPushAcik(v !== 'kapali')).catch(() => {});
    if (gercek) {
      hesapBilgisi().then(setHesap);
      if (kullanici) kullaniciAdiGetir(kullanici.id).then((k) => k && setKadi(k));
      if (kullanici) profilGetir(kullanici.id).then((p) => p && setSehir(p.sehir)).catch(() => {});
      engelYukle();
    }
  }, [gercek, kullanici, konumDurumu, engelYukle]);

  const paneliAc = (p: 'kadi' | 'sifre' | 'engel' | 'kurallar') => {
    setHata(null);
    setYeniKadi(kadi);
    setMevcutSifre('');
    setYeniSifre('');
    setPanel(p);
  };

  const kadiKaydet = async () => {
    if (!kullanici) return;
    setMesgul(true);
    const h = await kullaniciAdiDegistir(kullanici.id, yeniKadi);
    setMesgul(false);
    if (h) return setHata(h);
    setKadi(yeniKadi.trim());
    setPanel(null);
    Alert.alert('Kullanıcı adın güncellendi', 'Değişiklik tüm uygulamada görünecek.');
  };

  const sifreKaydet = async () => {
    if (!hesap.eposta) return;
    setMesgul(true);
    const h = await sifreDegistir(hesap.eposta, mevcutSifre, yeniSifre);
    setMesgul(false);
    if (h) return setHata(h);
    setPanel(null);
    Alert.alert('Şifren güncellendi');
  };

  const pushDegistir = async (v: boolean) => {
    setPushAcik(v);
    if (!v) return pushKapat();
    const ok = await pushAc();
    if (!ok) {
      Alert.alert('Anlık bildirim açılamadı', 'Bildirim izni verilmemiş ya da bu sürüm anlık bildirimi desteklemiyor. İzni telefon ayarlarından açabilirsin.');
    }
  };

  const engelKaldir = async (k: EngelliKisi) => {
    if (!kullanici) return;
    if (await engelle(kullanici.id, k.id, false)) setEngelliler((l) => l.filter((x) => x.id !== k.id));
    else Alert.alert('İşlem yapılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
  };

  const onbellekTemizle = async () => {
    try {
      await Image.clearDiskCache();
      await Image.clearMemoryCache();
      Alert.alert('Önbellek temizlendi', 'Görseller gerektiğinde yeniden indirilecek.');
    } catch {
      Alert.alert('Temizlenemedi', 'Bir sorun oluştu, tekrar dene.');
    }
  };

  const saglayiciAd = hesap.saglayici === 'google' ? 'Google' : hesap.saglayici === 'apple' ? 'Apple' : null;
  const anahtar = (deger: boolean, onDegis: (v: boolean) => void, etiket: string) => <Anahtar deger={deger} onDegis={onDegis} etiket={etiket} />;

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Ayarlar" geri />
      <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
        {gercek ? (
          <Pressable onPress={() => router.navigate('/garaj' as Href)} accessibilityRole="button" accessibilityLabel="Profili düzenle" style={[styles.profilKart, { backgroundColor: c.kart }]}>
            <Avatar name={kullanici?.ad ?? '?'} uri={avatar} size={50} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.profilAd, { color: c.text }]} numberOfLines={1}>{kullanici?.ad}</Text>
              <Text style={[styles.satirDeger, { color: c.textMuted }]} numberOfLines={1}>{[kadi ? `@${kadi}` : null, sehir].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text style={[styles.duzenle, { color: c.primary }]}>Profili düzenle</Text>
            <Ikon ad="ileri" boyut={16} renk={c.primary} />
          </Pressable>
        ) : null}

        <Bolum baslik="Görünüm" style={{ marginTop: 22, marginBottom: 8 }} />
        <TemaSecici />

        {gercek ? (
          <>
            <Grup baslik="Hesap">
              <Satir ikon="kisi" baslik="Kullanıcı adı" yan={kadi ? `@${kadi}` : '…'} onPress={() => paneliAc('kadi')} />
              <Satir ikon="zarf" baslik="E-posta" yan={hesap.eposta ?? '—'} son={!!saglayiciAd} />
              {saglayiciAd ? (
                <Satir ikon="tikDaire" baslik="Giriş yöntemi" yan={saglayiciAd} son />
              ) : (
                <Satir ikon="kilit" baslik="Şifreyi değiştir" onPress={() => paneliAc('sifre')} son />
              )}
            </Grup>

            <Grup baslik="Profil">
              <Satir ikon="etiket" baslik="Görünen etiket" yan={gorunenEtiket ? `#${gorunenEtiket}` : 'Yok'} onPress={() => router.push('/gorunen-etiket' as Href)} son />
            </Grup>

            <Grup baslik="Gizlilik">
              <Satir ikon="kupa" baslik="Ligde görün" sag={anahtar(ligGorunur, ligDegistir, 'Ligde görün')} />
              <Satir ikon="engelle" baslik="Engellenen sürücüler" yan={engelliler.length ? `${engelliler.length} kişi` : 'Yok'} onPress={() => paneliAc('engel')} son />
            </Grup>

            <Grup baslik="Bildirimler">
              <Satir ikon="zil" baslik="Anlık bildirimler" sag={anahtar(pushAcik, pushDegistir, 'Anlık bildirimler')} son={!pushAcik} />
              {pushAcik ? (
                <>
                  <Satir ikon="el" baslik="Selam" sag={anahtar(tercih.selam, (v) => tercihDegistir('selam', v), 'Selam bildirimi')} />
                  <Satir ikon="yorum" baslik="Yorumlar" sag={anahtar(tercih.yorum, (v) => tercihDegistir('yorum', v), 'Yorum bildirimi')} />
                  <Satir ikon="bahset" baslik="Etiketlenme" sag={anahtar(tercih.bahsetme, (v) => tercihDegistir('bahsetme', v), 'Etiketlenme bildirimi')} />
                  <Satir ikon="motor" baslik="Sürüşlerim" sag={anahtar(tercih.surus, (v) => tercihDegistir('surus', v), 'Sürüşlerim bildirimi')} />
                  <Satir ikon="kisiEkle" baslik="Takip" sag={anahtar(tercih.takip, (v) => tercihDegistir('takip', v), 'Takip bildirimi')} />
                  <Satir ikon="konum" baslik="Şehrimde yeni sürüş" sag={anahtar(tercih.yeniSurus, (v) => tercihDegistir('yeniSurus', v), 'Şehrimde yeni sürüş bildirimi')} />
                  <Satir ikon="hava" baslik="Sabah hava durumu (07:30)" sag={anahtar(tercih.sabahHava, (v) => tercihDegistir('sabahHava', v), 'Sabah hava durumu bildirimi')} />
                  <Satir ikon="grup" baslik="Grup bildirimleri" sag={anahtar(tercih.grup, (v) => tercihDegistir('grup', v), 'Grup bildirimleri')} />
                  <Satir ikon="sohbet" baslik="Grup sohbeti mesajları" sag={anahtar(tercih.grupSohbet, (v) => tercihDegistir('grupSohbet', v), 'Grup sohbeti bildirimleri')} son />
                </>
              ) : null}
            </Grup>

            <Grup baslik="Konum">
              <Satir ikon="konum" baslik="Konum izni" yan={konumIzni} onPress={() => Linking.openSettings()} son />
            </Grup>
          </>
        ) : null}

        <Grup baslik="Uygulama">
          <Satir ikon="topluluk" baslik="Topluluk kuralları" onPress={() => paneliAc('kurallar')} />
          <Satir ikon="belge" baslik="Kullanım Koşulları" onPress={() => router.push('/yasal/kosullar' as Href)} />
          <Satir ikon="kalkan" baslik="Gizlilik Politikası" onPress={() => router.push('/yasal/gizlilik' as Href)} />
          <Satir ikon="bilgi" baslik="Tanıtımı yeniden göster" onPress={() => router.push('/karsilama' as Href)} />
          <Satir ikon="cop" baslik="Önbelleği temizle" onPress={onbellekTemizle} />
          {gercek ? <Satir ikon="kisiEkle" baslik="Arkadaşını davet et" onPress={() => router.push('/davet' as Href)} /> : null}
          <Satir ikon="yildiz" baslik="Roteri’yi puanla" onPress={magazadaPuanla} />
          <Satir ikon="yildizBos" baslik="Sürüm" yan={Constants.expoConfig?.version ?? '1.0.0'} son />
        </Grup>

        <Grup baslik="Oturum">
          <Satir ikon="cikis" baslik="Çıkış yap" onPress={() => setCikisAcik(true)} son={!gercek} />
          {gercek ? <Satir ikon="cop" baslik="Hesabımı sil" tehlikeli onPress={() => setSilAcik(true)} son /> : null}
        </Grup>
      </ScrollView>

      <AltSayfa gorunur={panel === 'kadi'} baslik="Kullanıcı adı" onKapat={() => setPanel(null)} kapatSimgesi altBilgi={<Dugme etiket="Kaydet" boy="buyuk" onPress={kadiKaydet} yukleniyor={mesgul} pasif={yeniKadi.trim().length < 3} />}>
        <Text style={[styles.not, { color: c.textMuted }]}>3–30 karakter; harf, rakam, nokta ve alt çizgi. Başkasının kullandığı ad alınamaz.</Text>
        <EtiketliAlan etiket="Kullanıcı adı" value={yeniKadi} onChangeText={setYeniKadi} autoCapitalize="none" autoCorrect={false} maxLength={30} placeholder="yeni_ad" style={{ backgroundColor: c.kartIc }} />
        {hata ? <Text style={[styles.hata, { color: c.kirmizi }]}>{hata}</Text> : null}
      </AltSayfa>

      <AltSayfa gorunur={panel === 'sifre'} baslik="Şifreyi değiştir" onKapat={() => setPanel(null)} kapatSimgesi altBilgi={<Dugme etiket="Şifreyi güncelle" boy="buyuk" onPress={sifreKaydet} yukleniyor={mesgul} pasif={!mevcutSifre || yeniSifre.length < 6} />}>
        <View style={{ gap: 8 }}>
          <EtiketliAlan etiket="Mevcut şifre" value={mevcutSifre} onChangeText={setMevcutSifre} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" style={{ backgroundColor: c.kartIc }} />
          <EtiketliAlan etiket="Yeni şifre · en az 6 karakter" value={yeniSifre} onChangeText={setYeniSifre} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" autoComplete="new-password" passwordRules="minlength: 6;" style={{ backgroundColor: c.kartIc }} />
        </View>
        {hata ? <Text style={[styles.hata, { color: c.kirmizi }]}>{hata}</Text> : null}
      </AltSayfa>

      <AltSayfa gorunur={panel === 'engel'} baslik="Engellenen sürücüler" onKapat={() => setPanel(null)} kapatSimgesi>
        {engelliler.length === 0 ? (
          <Text style={[styles.not, { textAlign: 'center', paddingVertical: 28, color: c.textMuted }]}>Kimseyi engellemedin.</Text>
        ) : (
          <View style={[styles.kart, { backgroundColor: c.kartIc }]}>
            {engelliler.map((k, i) => (
              <View key={k.id} style={[styles.engelSatir, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
                <Avatar name={k.ad} uri={k.avatarUrl} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.satirBaslik, { color: c.text, fontWeight: '700' }]} numberOfLines={1}>{k.ad}</Text>
                  <Text style={[styles.satirDeger, { color: c.textMuted }]} numberOfLines={1}>@{k.kullaniciAdi}</Text>
                </View>
                <Dugme etiket="Kaldır" tur="koyu" boy="kucuk" onPress={() => engelKaldir(k)} />
              </View>
            ))}
          </View>
        )}
      </AltSayfa>

      <AltSayfa gorunur={panel === 'kurallar'} baslik="Topluluk kuralları" onKapat={() => setPanel(null)} kapatSimgesi>
        <View style={{ gap: 14 }}>
          {KURALLAR.map((k, i) => (
            <View key={i} style={styles.kural}>
              <View style={[styles.kuralNo, { backgroundColor: `${c.primary}1F` }]}><Text style={{ color: c.primary, fontWeight: '800', fontSize: 12.5 }}>{i + 1}</Text></View>
              <Text style={[styles.kuralYazi, { color: c.text }]}>{k}</Text>
            </View>
          ))}
        </View>
      </AltSayfa>

      <OnayKutusu
        gorunur={cikisAcik}
        baslik="Çıkış yapılsın mı?"
        mesaj="İstediğin zaman tekrar giriş yapabilirsin."
        onayEtiketi="Çıkış yap"
        ikon="cikis"
        onOnay={() => { setCikisAcik(false); cikisYap(); }}
        onKapat={() => setCikisAcik(false)}
      />
      <OnayKutusu
        gorunur={silAcik}
        baslik="Hesabın silinsin mi?"
        mesaj="Profilin, gönderilerin, yorumların, mesajların ve motorların kalıcı olarak silinir. Bu işlem geri alınamaz."
        onayEtiketi="Hesabımı sil"
        ikon="cop"
        tehlikeli
        onOnay={async () => {
          setSilAcik(false);
          const h = await hesabiSil();
          if (h) Alert.alert('Hesap silinemedi', h);
        }}
        onKapat={() => setSilAcik(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 6 },
  profilKart: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 },
  profilAd: { fontSize: 16.5, fontWeight: '700' },
  duzenle: { fontSize: 13.5, fontWeight: '700' },
  tema: { flexDirection: 'row', borderRadius: 16, padding: 5, gap: 4 },
  temaSecenek: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 12 },
  temaDaire: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5 },
  temaYazi: { fontSize: 14.5 },
  kart: { borderRadius: 16, overflow: 'hidden' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 56, paddingVertical: 10 },
  satirBaslik: { fontSize: 15.5, fontWeight: '500' },
  satirDeger: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  satirYan: { fontSize: 14, maxWidth: '55%' },
  not: { fontSize: 13, lineHeight: 18, marginBottom: 10 },
  hata: { fontSize: 13, fontWeight: '600', marginTop: 8 },
  engelSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 64 },
  kural: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  kuralNo: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  kuralYazi: { flex: 1, fontSize: 14.5, lineHeight: 21 },
});
