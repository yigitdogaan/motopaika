import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { AltSayfa, Bolum, EkranBasligi, EtiketliAlan, EylemMenusu } from '@/components/ekran';
import { GrupFoto, ROL_ADI, SehirSecici } from '@/components/grup-ui';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { IskeletListe } from '@/components/iskelet';
import { OnayKutusu } from '@/components/onay-kutusu';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import {
  degisiklikTalebi, etiketDuzelt, GRUP_ACIKLAMA_EN_COK, grupDetay, grupDevret, grupFotoYukle, grupGuncelle, grupIstekleri, grupKapat,
  grupUyeleri, istekYanitla, rolDegistir, useGruplarim, uyeCikar, type GrupDetayi, type GrupIstegi, type GrupUyesi,
} from '@/lib/grup';
import { useOturum } from '@/lib/oturum';
import { zamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

/** Grup yönetimi: katılma istekleri, üyeler ve roller; kurucuya profil düzenleme, devir ve kapatma. */
export default function GrupYonet() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { kullanici } = useOturum();
  const { yenile: gruplarimiYenile } = useGruplarim();
  const [g, setG] = useState<GrupDetayi | null | undefined>(undefined);
  const [istekler, setIstekler] = useState<GrupIstegi[]>([]);
  const [uyeler, setUyeler] = useState<GrupUyesi[]>([]);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [seciliUye, setSeciliUye] = useState<GrupUyesi | null>(null);
  const [cikarilacak, setCikarilacak] = useState<GrupUyesi | null>(null);
  const [duzenle, setDuzenle] = useState(false);
  const [foto, setFoto] = useState<{ uri: string; yol?: string } | null>(null);
  const [aciklama, setAciklama] = useState('');
  const [sehir, setSehir] = useState<{ id: number | null; ad: string | null }>({ id: null, ad: null });
  const [sehirAcik, setSehirAcik] = useState(false);
  const [talepAcik, setTalepAcik] = useState(false);
  const [yeniAd, setYeniAd] = useState('');
  const [yeniEtiket, setYeniEtiket] = useState('');
  const [devirAcik, setDevirAcik] = useState(false);
  const [kapatAcik, setKapatAcik] = useState(false);

  const yukle = useCallback(async () => {
    if (!id) return;
    const [d, u, i] = await Promise.all([grupDetay(id), grupUyeleri(id), grupIstekleri(id)]);
    setG(d.veri ?? null);
    setUyeler(u);
    setIstekler(i);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );

  const yenile = async () => {
    setYenileniyor(true);
    await yukle();
    setYenileniyor(false);
  };

  const islem = async (anahtar: string, fn: () => Promise<{ hata?: string }>, baslik: string) => {
    setMesgul(anahtar);
    const r = await fn();
    setMesgul(null);
    if (r.hata) {
      Alert.alert(baslik, r.hata);
      return false;
    }
    gruplarimiYenile();
    await yukle();
    return true;
  };

  if (g === undefined) {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik="Grubu yönet" tur="kucuk" geri />
        <IskeletListe adet={5} />
      </View>
    );
  }
  if (!g || (g.rolum !== 'owner' && g.rolum !== 'admin') || g.durum !== 'active') {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik="Grubu yönet" tur="kucuk" geri />
        <BosDurum ikon="kilit" baslik="Bu ekran yalnız yöneticiler için" metin="Grubu kurucu ve grup yöneticileri yönetebilir." />
      </View>
    );
  }

  const kurucu = g.rolum === 'owner';
  const yoneticiSayisi = uyeler.filter((u) => u.rol === 'admin').length;
  const devralan = g.devirKime ? uyeler.find((u) => u.id === g.devirKime) : null;

  const duzenleAc = () => {
    setFoto(g.fotoUrl && g.fotoYol ? { uri: g.fotoUrl, yol: g.fotoYol } : null);
    setAciklama(g.aciklama ?? '');
    setSehir({ id: g.sehirId, ad: g.sehir });
    setDuzenle(true);
  };
  const fotoSec = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!r.canceled) setFoto({ uri: r.assets[0].uri });
  };
  const kaydet = async () => {
    if (!kullanici || !foto) return;
    setMesgul('duzenle');
    let yol = foto.yol;
    if (!yol) {
      yol = (await grupFotoYukle(kullanici.id, foto.uri)) ?? undefined;
      if (!yol) {
        setMesgul(null);
        return Alert.alert('Fotoğraf yüklenemedi', 'İnternet bağlantını kontrol edip tekrar dene.');
      }
    }
    const tamam = await islem('duzenle', () => grupGuncelle(g.id, { fotoYol: yol!, aciklama, sehirId: sehir.id }), 'Kaydedilemedi');
    if (tamam) setDuzenle(false);
  };

  const uyeMenusu = (u: GrupUyesi): { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] => [
    { ikon: 'kisi', ad: 'Profili gör', onPress: () => router.push({ pathname: '/profil/[id]', params: { id: u.id } } as unknown as Href) },
    ...(kurucu && u.rol === 'member'
      ? [{ ikon: 'kalkan' as IkonAdi, ad: yoneticiSayisi >= 3 ? 'Yönetici yap (sınır dolu)' : 'Grup yöneticisi yap', onPress: () => islem(u.id, () => rolDegistir(g.id, u.id, 'admin'), 'Rol değişmedi') }]
      : []),
    ...(kurucu && u.rol === 'admin' ? [{ ikon: 'kalkan' as IkonAdi, ad: 'Yöneticilikten al', onPress: () => islem(u.id, () => rolDegistir(g.id, u.id, 'member'), 'Rol değişmedi') }] : []),
    ...(u.rol !== 'owner' && (kurucu || u.rol === 'member') ? [{ ikon: 'kapatDaire' as IkonAdi, ad: 'Gruptan çıkar', tehlikeli: true, onPress: () => setCikarilacak(u) }] : []),
  ];

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik="Grubu yönet" tur="kucuk" geri />
      <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + 32 }]} refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={c.primary} />}>
        <View style={[styles.ozet, { backgroundColor: c.kart }]}>
          <GrupFoto uri={g.fotoUrl} etiket={g.etiket} boyut={48} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.ozetAd, { color: c.text }]} numberOfLines={1}>
              {g.ad}
            </Text>
            <Text style={[styles.alt, { color: c.textMuted }]}>{`#${g.etiket} · ${g.uyeSayisi}/${g.enCokUye} üye · ${ROL_ADI[g.rolum!]}`}</Text>
          </View>
        </View>

        <Bolum baslik="Katılma istekleri" rozet={istekler.length || undefined} />
        {istekler.length ? (
          istekler.map((i) => (
            <View key={i.id} style={[styles.kart, { backgroundColor: c.kart }]}>
              <Pressable onPress={() => router.push({ pathname: '/profil/[id]', params: { id: i.kullaniciId } } as unknown as Href)} accessibilityRole="button" style={styles.satir}>
                <Avatar name={i.ad} uri={i.avatarUrl} size={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
                    {i.ad}
                  </Text>
                  <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>
                    {[`@${i.kullaniciAdi}`, i.sehir, i.motor].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text style={[styles.zaman, { color: c.textMuted }]}>{zamanYazi(i.zaman)}</Text>
              </Pressable>
              {i.not ? <Text style={[styles.istekNot, { color: c.text, backgroundColor: c.kartIc }]}>{i.not}</Text> : null}
              {i.grupSayisi >= 3 ? <Text style={[styles.alt, { color: c.kirmizi }]}>Bu sürücü 3 gruba üye; şu an kabul edilemez.</Text> : null}
              <View style={styles.dugmeler}>
                <Dugme etiket="Reddet" tur="koyu" yukleniyor={mesgul === `r${i.id}`} onPress={() => islem(`r${i.id}`, () => istekYanitla(i.id, false), 'İşlem yapılamadı')} style={{ flex: 1 }} />
                <Dugme etiket="Kabul et" pasif={i.grupSayisi >= 3} yukleniyor={mesgul === `k${i.id}`} onPress={() => islem(`k${i.id}`, () => istekYanitla(i.id, true), 'Kabul edilemedi')} style={{ flex: 1 }} />
              </View>
            </View>
          ))
        ) : (
          <Text style={[styles.bos, { color: c.textMuted }]}>Bekleyen istek yok.</Text>
        )}

        <Bolum baslik={`Üyeler · ${uyeler.length}`} />
        <View style={[styles.liste, { backgroundColor: c.kart }]}>
          {uyeler.map((u, n) => (
            <Pressable
              key={u.id}
              onPress={() => (u.id === kullanici?.id ? null : setSeciliUye(u))}
              accessibilityRole="button"
              accessibilityLabel={`${u.ad}, ${ROL_ADI[u.rol]}`}
              style={[styles.satir, styles.uyeSatir, n > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
              <Avatar name={u.ad} uri={u.avatarUrl} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
                  {u.id === kullanici?.id ? `${u.ad} (sen)` : u.ad}
                </Text>
                <Text style={[styles.alt, { color: u.rol === 'member' ? c.textMuted : c.primary }]}>{ROL_ADI[u.rol]}</Text>
              </View>
              {u.id !== kullanici?.id ? <Ikon ad="ucNokta" boyut={20} renk={c.textMuted} /> : null}
            </Pressable>
          ))}
        </View>

        {kurucu ? (
          <>
            <Bolum baslik="Grup profili" />
            <View style={[styles.liste, { backgroundColor: c.kart }]}>
              <MenuSatiri ikon="kalem" ad="Fotoğraf, açıklama ve şehir" alt="Değişiklik hemen yayınlanır" onPress={duzenleAc} />
              <MenuSatiri
                ikon="etiket"
                ad="Ad ya da etiket değiştir"
                alt={g.degisiklikAd || g.degisiklikEtiket ? `Onay bekliyor: ${[g.degisiklikAd, g.degisiklikEtiket ? `#${g.degisiklikEtiket}` : null].filter(Boolean).join(' · ')}` : 'Roteri yönetiminin onayına gider'}
                ust
                onPress={() => {
                  if (g.degisiklikAd || g.degisiklikEtiket) return Alert.alert('Talebin inceleniyor', 'Önceki ad ya da etiket talebin sonuçlanınca yenisini gönderebilirsin.');
                  setYeniAd(g.ad);
                  setYeniEtiket(g.etiket);
                  setTalepAcik(true);
                }}
              />
            </View>
            <Bolum baslik="Tehlikeli bölge" />
            <View style={[styles.liste, { backgroundColor: c.kart }]}>
              <MenuSatiri
                ikon="kisiOk"
                ad="Kuruculuğu devret"
                alt={devralan ? `${devralan.ad} kabul etmesi bekleniyor · dokun, geri al` : 'Seçtiğin üye kabul edince geçer'}
                onPress={() => (devralan ? islem('devir', () => grupDevret(g.id, null), 'Geri alınamadı') : setDevirAcik(true))}
              />
              <MenuSatiri ikon="kapatDaire" ad="Grubu kapat" alt="Etiketler kalkar, sohbet salt okunur olur" tehlikeli ust onPress={() => setKapatAcik(true)} />
            </View>
          </>
        ) : null}
      </ScrollView>

      <EylemMenusu gorunur={!!seciliUye} onKapat={() => setSeciliUye(null)} baslik={seciliUye?.ad} satirlar={seciliUye ? uyeMenusu(seciliUye) : []} />
      <OnayKutusu
        gorunur={!!cikarilacak}
        ikon="kapatDaire"
        tehlikeli
        baslik="Gruptan çıkar"
        mesaj={`${cikarilacak?.ad ?? 'Üye'} gruptan ve grup sohbetinden çıkarılacak; 30 gün boyunca yeniden istek gönderemez.`}
        onayEtiketi="Çıkar"
        onOnay={() => {
          const u = cikarilacak;
          setCikarilacak(null);
          if (u) islem(u.id, () => uyeCikar(g.id, u.id), 'Çıkarılamadı');
        }}
        onKapat={() => setCikarilacak(null)}
      />

      <AltSayfa gorunur={duzenle} onKapat={() => setDuzenle(false)} baslik="Grup profili" kapatSimgesi altBilgi={<Dugme etiket="Kaydet" boy="buyuk" yukleniyor={mesgul === 'duzenle'} pasif={!foto} onPress={kaydet} />}>
        <KeyboardAvoidingView behavior="padding">
          <Pressable onPress={fotoSec} accessibilityRole="button" accessibilityLabel="Grup fotoğrafını değiştir" style={styles.fotoSatir}>
            <GrupFoto uri={foto?.uri} etiket={g.etiket} boyut={56} />
            <Text style={[styles.baglanti, { color: c.primary }]}>Fotoğrafı değiştir</Text>
          </Pressable>
          <EtiketliAlan etiket={`Açıklama · ${aciklama.length}/${GRUP_ACIKLAMA_EN_COK}`} value={aciklama} onChangeText={setAciklama} maxLength={GRUP_ACIKLAMA_EN_COK} multiline style={{ backgroundColor: c.kartIc }} />
          <Pressable onPress={() => setSehirAcik(true)} accessibilityRole="button" style={[styles.sehir, { backgroundColor: c.kartIc }]}>
            <Text style={[styles.alt, { color: c.textMuted }]}>Şehir</Text>
            <Text style={[styles.ad, { color: c.text, fontWeight: '500' }]}>{sehir.ad ?? 'Belirtilmedi'}</Text>
          </Pressable>
        </KeyboardAvoidingView>
      </AltSayfa>
      <SehirSecici
        gorunur={sehirAcik}
        secili={sehir.id}
        onSec={(sid, ad) => {
          setSehir({ id: sid, ad });
          setSehirAcik(false);
        }}
        onKapat={() => setSehirAcik(false)}
      />

      <AltSayfa
        gorunur={talepAcik}
        onKapat={() => setTalepAcik(false)}
        baslik="Ad ya da etiket değiştir"
        kapatSimgesi
        altBilgi={
          <Dugme
            etiket="Onaya gönder"
            boy="buyuk"
            yukleniyor={mesgul === 'talep'}
            onPress={async () => {
              if (await islem('talep', () => degisiklikTalebi(g.id, yeniAd, yeniEtiket), 'Talep gönderilemedi')) {
                setTalepAcik(false);
                Alert.alert('Talebin gönderildi', 'Roteri yönetimi onaylayınca yeni ad ve etiket yayına girer.');
              }
            }}
          />
        }>
        <View style={{ gap: 10 }}>
          <EtiketliAlan etiket="Grup adı" value={yeniAd} onChangeText={setYeniAd} maxLength={30} style={{ backgroundColor: c.kartIc }} />
          <EtiketliAlan etiket="Etiket · 2–5 harf ya da rakam" value={yeniEtiket} onChangeText={(t) => setYeniEtiket(etiketDuzelt(t).slice(0, 5))} autoCapitalize="characters" autoCorrect={false} style={{ backgroundColor: c.kartIc }} />
          <Text style={[styles.alt, { color: c.textMuted }]}>Taklit ve uygunsuz ad riskine karşı ad ve etiket değişiklikleri yönetim onayıyla yayına girer. Eski etiketle paylaşılmış bağlantılar 90 gün boyunca grubuna yönlenir.</Text>
        </View>
      </AltSayfa>

      <AltSayfa gorunur={devirAcik} onKapat={() => setDevirAcik(false)} baslik="Kuruculuğu devret" kapatSimgesi>
        <Text style={[styles.alt, { color: c.textMuted, marginBottom: 8 }]}>Seçtiğin üyeye teklif gider; kabul ederse kurucu olur, sen grup yöneticisi olursun.</Text>
        {uyeler
          .filter((u) => u.rol !== 'owner')
          .map((u) => (
            <Pressable
              key={u.id}
              onPress={async () => {
                setDevirAcik(false);
                if (await islem('devir', () => grupDevret(g.id, u.id), 'Teklif gönderilemedi')) Alert.alert('Teklif gönderildi', `${u.ad} kabul edince kuruculuk geçecek.`);
              }}
              accessibilityRole="button"
              style={[styles.satir, styles.uyeSatir, { borderBottomWidth: 1, borderBottomColor: c.surfaceAlt }]}>
              <Avatar name={u.ad} uri={u.avatarUrl} size={36} />
              <Text style={[styles.ad, { color: c.text, flex: 1 }]}>{u.ad}</Text>
              <Text style={[styles.alt, { color: c.textMuted }]}>{ROL_ADI[u.rol]}</Text>
            </Pressable>
          ))}
        {uyeler.length <= 1 ? <Text style={[styles.bos, { color: c.textMuted }]}>Grupta devredebileceğin bir üye yok.</Text> : null}
      </AltSayfa>

      <OnayKutusu
        gorunur={kapatAcik}
        ikon="kapatDaire"
        tehlikeli
        baslik="Grubu kapat"
        mesaj={`${g.ad} kapanacak: üyelerin etiketleri kalkar, sohbet salt okunur olur ve 30 gün sonra silinir. #${g.etiket} etiketi 90 gün kimseye verilmez. Bu işlem geri alınamaz.`}
        onayEtiketi="Devam"
        onOnay={() => {
          setKapatAcik(false);
          Alert.alert('Emin misin?', `${g.ad} kalıcı olarak kapatılacak.`, [
            { text: 'Vazgeç', style: 'cancel' },
            {
              text: 'Grubu kapat',
              style: 'destructive',
              onPress: async () => {
                if (await islem('kapat', () => grupKapat(g.id), 'Grup kapatılamadı')) router.replace('/gruplar' as Href);
              },
            },
          ]);
        }}
        onKapat={() => setKapatAcik(false)}
      />
    </View>
  );
}

function MenuSatiri({ ikon, ad, alt, tehlikeli, ust, onPress }: { ikon: IkonAdi; ad: string; alt?: string; tehlikeli?: boolean; ust?: boolean; onPress: () => void }) {
  const c = useTheme();
  const renk = tehlikeli ? c.kirmizi : c.text;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.satir, styles.menuSatir, ust && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
      <Ikon ad={ikon} boyut={21} renk={tehlikeli ? c.kirmizi : c.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.ad, { color: renk }]}>{ad}</Text>
        {alt ? <Text style={[styles.alt, { color: c.textMuted }]}>{alt}</Text> : null}
      </View>
      <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 6, gap: 10 },
  ozet: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18 },
  ozetAd: { fontSize: 16.5, fontWeight: '800' },
  kart: { borderRadius: 18, padding: 12, gap: 10 },
  liste: { borderRadius: 18, overflow: 'hidden' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  uyeSatir: { paddingHorizontal: 12, paddingVertical: 10 },
  menuSatir: { paddingHorizontal: 14, paddingVertical: 13 },
  ad: { fontSize: 15, fontWeight: '700' },
  alt: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  zaman: { fontSize: 12 },
  istekNot: { fontSize: 14, lineHeight: 20, padding: 10, borderRadius: 12 },
  dugmeler: { flexDirection: 'row', gap: 10 },
  bos: { fontSize: 13.5, paddingHorizontal: 4, paddingVertical: 4 },
  fotoSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  baglanti: { fontSize: 14.5, fontWeight: '700' },
  sehir: { borderRadius: 14, paddingHorizontal: 15, paddingVertical: 10, marginTop: 10 },
});
