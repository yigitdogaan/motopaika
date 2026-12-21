import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BosDurum } from '@/components/bos-durum';
import { QrKod } from '@/components/qr-kod';
import { AltCizgiSekmeler, AltSayfa, BaslikSimgesi, EkranBasligi, EylemMenusu } from '@/components/ekran';
import { GrupEtiketi } from '@/components/grup-etiketi';
import { GrupFoto, ROL_ADI } from '@/components/grup-ui';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { IskeletProfil } from '@/components/iskelet';
import { OnayKutusu } from '@/components/onay-kutusu';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { Avatar } from '@/components/ui/avatar';
import { Dugme } from '@/components/yol-ui';
import { ZenginMetin } from '@/components/zengin-metin';
import { gonderileriGetirIdIle, type AkisGonderisi } from '@/lib/akis';
import { grupBaglantisi, grupPaylasimMetni } from '@/lib/grup-baglanti';
import {
  devirYanitla, gorunenGrupSec, grupAyril, grupDetay, grupSikayet, grupSurusIdleri, grupUyeleri, istekGeriAl, istekGonder,
  useGruplarim, type GrupDetayi, type GrupUyesi,
} from '@/lib/grup';
import { PROFIL_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { useOturum } from '@/lib/oturum';
import { hafifTitresim } from '@/lib/titresim';
import { planliZamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

type Sekme = 'uyeler' | 'suruslar' | 'hakkinda';
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const tarihYazi = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${AYLAR[d.getMonth()]} ${d.getFullYear()}`;
};

/** Grup profili: kapak, sayılar, duruma göre ana düğme ve Üyeler · Sürüşler · Hakkında sekmeleri. */
export default function GrupProfili() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { kullanici } = useOturum();
  const { yenile: gruplarimiYenile } = useGruplarim();
  const [g, setG] = useState<GrupDetayi | null | undefined>(undefined);
  const [hata, setHata] = useState<string | null>(null);
  const [uyeler, setUyeler] = useState<GrupUyesi[]>([]);
  const [suruslar, setSuruslar] = useState<AkisGonderisi[] | null>(null);
  const [sekme, setSekme] = useState<Sekme>('uyeler');
  const [yenileniyor, setYenileniyor] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const [istekAcik, setIstekAcik] = useState(false);
  const [istekNotu, setIstekNotu] = useState('');
  const [menuAcik, setMenuAcik] = useState(false);
  const [ayrilAcik, setAyrilAcik] = useState(false);
  const [sikayetAcik, setSikayetAcik] = useState(false);
  const [qrAcik, setQrAcik] = useState(false);

  const yukle = useCallback(async () => {
    if (!id) return;
    const [d, u] = await Promise.all([grupDetay(id), grupUyeleri(id)]);
    setHata(d.hata ?? null);
    setG(d.veri ?? null);
    setUyeler(u);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );

  const surusleriYukle = useCallback(async () => {
    if (!id) return;
    const idler = await grupSurusIdleri(id);
    setSuruslar(await gonderileriGetirIdIle(idler));
  }, [id]);

  const sekmeSec = (s: Sekme) => {
    setSekme(s);
    if (s === 'suruslar' && suruslar === null) surusleriYukle();
  };

  const yenile = async () => {
    setYenileniyor(true);
    await yukle();
    if (sekme === 'suruslar') await surusleriYukle();
    setYenileniyor(false);
  };

  const islem = async (fn: () => Promise<{ hata?: string }>, baslik: string) => {
    setMesgul(true);
    const r = await fn();
    setMesgul(false);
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
        <EkranBasligi baslik="Grup" tur="kucuk" geri />
        <IskeletProfil />
      </View>
    );
  }
  if (!g) {
    return (
      <View style={[styles.ekran, { backgroundColor: c.bg }]}>
        <EkranBasligi baslik="Grup" tur="kucuk" geri />
        <BosDurum ikon="grup" baslik={hata ? 'Grup yüklenemedi' : 'Grup bulunamadı'} metin={hata ?? 'Bu grup kaldırılmış olabilir.'} eylem={hata ? 'Tekrar dene' : undefined} onEylem={yukle} />
      </View>
    );
  }

  const aktif = g.durum === 'active';
  const yonetici = g.rolum === 'owner' || g.rolum === 'admin';
  const sohbeteGit = () => {
    if (g.sohbetId) router.push({ pathname: '/sohbet/[id]', params: { id: g.sohbetId, ad: g.ad } } as unknown as Href);
  };
  // Bağlantı grup profilini açar; kişi katılma isteği gönderir (uygulama yoksa site mağazaya yönlendirir).
  const paylas = () => Share.share({ message: grupPaylasimMetni(g.ad, g.etiket) }).catch(() => {});

  const menu: { ikon: IkonAdi; ad: string; tehlikeli?: boolean; onPress: () => void }[] = [
    ...(aktif
      ? [
          { ikon: 'paylas' as IkonAdi, ad: 'Grubu paylaş', onPress: paylas },
          { ikon: 'qr' as IkonAdi, ad: 'QR kodu göster', onPress: () => setQrAcik(true) },
        ]
      : []),
    ...(g.rolum && !g.gorunen && aktif ? [{ ikon: 'etiket' as IkonAdi, ad: 'Görünen etiketim yap', onPress: () => islem(() => gorunenGrupSec(g.id), 'Görünen etiket değişmedi') }] : []),
    ...(g.rolum && g.rolum !== 'owner' ? [{ ikon: 'cikis' as IkonAdi, ad: 'Gruptan ayrıl', tehlikeli: true, onPress: () => setAyrilAcik(true) }] : []),
    ...(g.rolum !== 'owner' ? [{ ikon: 'bayrak' as IkonAdi, ad: 'Şikâyet et', tehlikeli: true, onPress: () => setSikayetAcik(true) }] : []),
  ];

  const anaDugme = () => {
    if (!aktif) return null;
    if (yonetici) {
      return (
        <View style={styles.dugmeler}>
          <Dugme etiket={g.bekleyenIstek ? `Yönet · ${g.bekleyenIstek} istek` : 'Yönet'} ikon="ayarlar" tur="sariton" onPress={() => router.push({ pathname: '/grup/[id]/yonet', params: { id: g.id } } as unknown as Href)} style={{ flex: 1 }} />
          <Dugme etiket="Sohbete git" ikon="sohbet" onPress={sohbeteGit} style={{ flex: 1 }} />
        </View>
      );
    }
    if (g.rolum) return <Dugme etiket="Sohbete git" ikon="sohbet" boy="buyuk" onPress={sohbeteGit} />;
    if (g.istekBekliyor)
      return <Dugme etiket="İstek gönderildi · geri çek" tur="koyu" boy="buyuk" yukleniyor={mesgul} onPress={() => islem(() => istekGeriAl(g.id), 'İstek geri çekilemedi')} />;
    if (g.beklemeBitis) {
      const d = new Date(g.beklemeBitis);
      return <Dugme etiket={`${d.getDate()} ${AYLAR[d.getMonth()]} sonrasında yeniden istek gönderebilirsin`} tur="koyu" boy="buyuk" pasif onPress={() => {}} />;
    }
    if (g.yerDolu) return <Dugme etiket="3 grup sınırı" tur="koyu" boy="buyuk" pasif onPress={() => Alert.alert('3 grup sınırı', 'En çok 3 gruba üye olabilirsin. Katılmak için önce bir gruptan ayrıl ya da bekleyen isteğini geri çek.')} />;
    if (g.uyeSayisi >= g.enCokUye) return <Dugme etiket="Grup dolu" tur="koyu" boy="buyuk" pasif onPress={() => {}} />;
    return <Dugme etiket="Katılma isteği gönder" ikon="kisiEkle" boy="buyuk" onPress={() => setIstekAcik(true)} />;
  };

  const sayilar: { deger: string; ad: string; onPress?: () => void }[] = [
    { deger: String(g.uyeSayisi), ad: 'üye' },
    { deger: g.sira ? `${g.sira}.` : '–', ad: 'haftalık sıra', onPress: () => router.push({ pathname: '/lig', params: { sekme: 'gruplar' } } as unknown as Href) },
    { deger: String(g.puan), ad: 'bu hafta puan' },
  ];

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <EkranBasligi baslik={g.ad} tur="kucuk" geri sag={<BaslikSimgesi ad="ucNokta" etiket="Diğer seçenekler" onPress={() => setMenuAcik(true)} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={c.primary} />}>
        <View style={styles.kapak}>
          {g.fotoUrl ? <Image source={{ uri: g.fotoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={28} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: g.fotoUrl ? 0.55 : 1 }]} />
          <GrupFoto uri={g.fotoUrl} etiket={g.etiket} boyut={92} halka={c.primary} />
          <View style={styles.adSatir}>
            <Text style={[styles.ad, { color: c.text }]} numberOfLines={2}>
              {g.ad}
            </Text>
          </View>
          <GrupEtiketi etiket={g.etiket} pasif />
          <Text style={[styles.alt, { color: c.textMuted }]}>{[g.sehir, `Kuruluş ${tarihYazi(g.kurulus)}`].filter(Boolean).join(' · ')}</Text>
        </View>

        {g.devirBana ? (
          <View style={[styles.banner, { backgroundColor: c.primary + '14', borderColor: c.primary + '40' }]}>
            <Text style={[styles.bannerYazi, { color: c.text }]}>{`${g.kurucuAd ?? 'Kurucu'} bu grubu sana devretmek istiyor.`}</Text>
            <View style={styles.dugmeler}>
              <Dugme etiket="Reddet" tur="koyu" onPress={() => islem(() => devirYanitla(g.id, false), 'İşlem yapılamadı')} style={{ flex: 1 }} />
              <Dugme etiket="Kuruculuğu al" onPress={() => islem(() => devirYanitla(g.id, true), 'İşlem yapılamadı')} style={{ flex: 1 }} />
            </View>
          </View>
        ) : null}

        {aktif ? (
          <View style={[styles.sayilar, { backgroundColor: c.kart }]}>
            {sayilar.map((s, i) => (
              <Pressable key={s.ad} onPress={s.onPress} disabled={!s.onPress} accessibilityRole={s.onPress ? 'button' : 'text'} style={[styles.sayi, i > 0 && { borderLeftWidth: 1, borderLeftColor: c.surfaceAlt }]}>
                <Text style={[styles.sayiDeger, { color: c.text }]}>{s.deger}</Text>
                <Text style={[styles.sayiAd, { color: c.textMuted }]}>{s.ad}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          {g.durum === 'pending' ? (
            <BosDurum ikon="kumSaati" baslik="Başvurun inceleniyor" metin="Roteri yönetimi başvurun için seninle özelden iletişime geçecek." />
          ) : !aktif ? (
            <BosDurum ikon="grup" baslik="Bu grup artık aktif değil" metin={g.durum === 'suspended' ? 'Grup yönetim tarafından askıya alındı.' : 'Grup kapatıldı.'} />
          ) : (
            anaDugme()
          )}
        </View>

        {aktif ? (
          <>
            <AltCizgiSekmeler
              sekmeler={[
                { id: 'uyeler', ad: 'Üyeler', sayi: g.uyeSayisi },
                { id: 'suruslar', ad: 'Sürüşler' },
                { id: 'hakkinda', ad: 'Hakkında' },
              ]}
              secili={sekme}
              onSec={sekmeSec}
              esit
              style={{ marginTop: 18 }}
            />
            <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 8 }}>
              {sekme === 'uyeler'
                ? uyeler.map((u) => (
                    <Pressable
                      key={u.id}
                      onPress={() => router.push({ pathname: '/profil/[id]', params: { id: u.id } } as unknown as Href)}
                      accessibilityRole="button"
                      accessibilityLabel={`${u.ad}, ${ROL_ADI[u.rol]}`}
                      style={[styles.uye, { backgroundColor: c.kart }]}>
                      <Avatar name={u.ad} uri={u.avatarUrl} size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.uyeAd, { color: c.text }]} numberOfLines={1}>
                          {u.id === kullanici?.id ? `${u.ad} (sen)` : u.ad}
                        </Text>
                        <Text style={[styles.uyeAlt, { color: c.textMuted }]} numberOfLines={1}>
                          {[`@${u.kullaniciAdi}`, u.sehir].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      {u.rol !== 'member' ? (
                        <View style={[styles.rol, { backgroundColor: c.primary + '1F' }]}>
                          <Text style={[styles.rolYazi, { color: c.primary }]}>{ROL_ADI[u.rol]}</Text>
                        </View>
                      ) : null}
                      {u.katki ? <Text style={[styles.katki, { color: c.textMuted }]}>{`+${u.katki}`}</Text> : null}
                    </Pressable>
                  ))
                : null}
              {sekme === 'suruslar' ? (
                suruslar === null ? (
                  <Text style={[styles.not, { color: c.textMuted }]}>Yükleniyor…</Text>
                ) : suruslar.length ? (
                  suruslar.map((s) => (
                    <Pressable key={s.id} onPress={() => router.push({ pathname: '/gonderi/[id]', params: { id: s.id } } as unknown as Href)} accessibilityRole="button" style={[styles.uye, { backgroundColor: c.kart }]}>
                      <View style={[styles.surusIkon, { backgroundColor: c.primary + '1F' }]}>
                        <Ikon ad="rota" boyut={20} renk={c.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.uyeAd, { color: c.text }]} numberOfLines={1}>
                          {s.metin}
                        </Text>
                        <Text style={[styles.uyeAlt, { color: c.textMuted }]} numberOfLines={1}>
                          {[s.baslangic ? planliZamanYazi(s.baslangic) : null, s.yazar, s.konum].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Ikon ad="ileri" boyut={18} renk={c.textMuted} />
                    </Pressable>
                  ))
                ) : (
                  <BosDurum ikon="rota" baslik="Açık sürüş yok" metin="Üyeler sürüş açınca burada görünür." />
                )
              ) : null}
              {sekme === 'hakkinda' ? (
                <View style={[styles.hakkinda, { backgroundColor: c.kart }]}>
                  {g.aciklama ? <ZenginMetin metin={g.aciklama} style={[styles.aciklama, { color: c.text }]} /> : null}
                  <Text style={[styles.not, { color: c.textMuted }]}>{`Kurucu: ${g.kurucuAd ?? '—'}${g.kurucuKullanici ? ` (@${g.kurucuKullanici})` : ''}`}</Text>
                  <Text style={[styles.not, { color: c.textMuted }]}>{`Katılım: kurucu ya da grup yöneticisinin onayıyla · En çok ${g.enCokUye} üye`}</Text>
                  <Text style={[styles.not, { color: c.textMuted }]}>Grup puanı, üyelerin grupta kazandığı lig puanlarından en çok katkı veren 15 kişinin toplamıdır.</Text>
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>

      <EylemMenusu gorunur={menuAcik} onKapat={() => setMenuAcik(false)} baslik={g.ad} satirlar={menu} />
      <AltSayfa
        gorunur={qrAcik}
        onKapat={() => setQrAcik(false)}
        baslik={`#${g.etiket}`}
        kapatSimgesi
        altBilgi={<Dugme etiket="Bağlantıyı paylaş" ikon="paylas" boy="buyuk" onPress={paylas} />}
      >
        <View style={styles.qr}>
          <QrKod metin={grupBaglantisi(g.etiket)} boyut={232} erisimEtiketi={`${g.ad} grubunun QR kodu`} />
          <Text style={[styles.qrBaglanti, { color: c.text }]} selectable>{grupBaglantisi(g.etiket).replace('https://', '')}</Text>
          <Text style={[styles.not, { color: c.textMuted, textAlign: 'center' }]}>Telefon kamerasıyla okutan kişi grup profiline gelir ve katılma isteği gönderir.</Text>
        </View>
      </AltSayfa>
      <AltSayfa
        gorunur={istekAcik}
        onKapat={() => setIstekAcik(false)}
        baslik="Katılma isteği"
        kapatSimgesi
        altBilgi={
          <Dugme
            etiket="İsteği gönder"
            boy="buyuk"
            yukleniyor={mesgul}
            onPress={async () => {
              hafifTitresim();
              if (await islem(() => istekGonder(g.id, istekNotu), 'İstek gönderilemedi')) {
                setIstekAcik(false);
                setIstekNotu('');
              }
            }}
          />
        }>
        <Text style={[styles.not, { color: c.textMuted, marginBottom: 10 }]}>{`${g.ad} kurucusu ve grup yöneticileri isteğini görecek. İstersen kısa bir not ekle.`}</Text>
        <TextInput
          value={istekNotu}
          onChangeText={setIstekNotu}
          placeholder="Merhaba, hafta sonu turlarınıza katılmak isterim."
          placeholderTextColor="#7A7A7A"
          maxLength={140}
          multiline
          style={[styles.notGirdi, { color: c.text, backgroundColor: c.kartIc }]}
          accessibilityLabel="İstek notu"
        />
      </AltSayfa>
      <OnayKutusu
        gorunur={ayrilAcik}
        ikon="cikis"
        tehlikeli
        baslik="Gruptan ayrıl"
        mesaj={`${g.ad} grubundan ve sohbetinden çıkacaksın. Gruptayken kazandığın puanlar grupta kalır.`}
        onayEtiketi="Ayrıl"
        onOnay={async () => {
          setAyrilAcik(false);
          if (await islem(() => grupAyril(g.id), 'Ayrılamadın')) router.back();
        }}
        onKapat={() => setAyrilAcik(false)}
      />
      <SikayetSayfasi
        gorunur={sikayetAcik}
        baslik="Grubu şikâyet et"
        nedenler={PROFIL_NEDENLERI}
        onGonder={async (neden, not) => ((await grupSikayet(g.id, neden, not)).hata ? 'hata' : 'tamam')}
        onKapat={() => setSikayetAcik(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  qr: { alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 8 },
  qrBaglanti: { fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  kapak: { alignItems: 'center', paddingTop: 18, paddingBottom: 16, paddingHorizontal: 20, gap: 8, overflow: 'hidden' },
  adSatir: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  ad: { fontSize: 24, fontWeight: '900', textAlign: 'center', letterSpacing: -0.3 },
  alt: { fontSize: 13, textAlign: 'center' },
  banner: { marginHorizontal: 16, marginBottom: 12, padding: 14, borderRadius: 16, borderWidth: 1, gap: 10 },
  bannerYazi: { fontSize: 14.5, fontWeight: '700' },
  sayilar: { flexDirection: 'row', marginHorizontal: 16, borderRadius: 18, paddingVertical: 12 },
  sayi: { flex: 1, alignItems: 'center' },
  sayiDeger: { fontSize: 19, fontWeight: '900' },
  sayiAd: { fontSize: 12, marginTop: 2 },
  dugmeler: { flexDirection: 'row', gap: 10 },
  uye: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 16 },
  uyeAd: { fontSize: 15, fontWeight: '700' },
  uyeAlt: { fontSize: 12.5, marginTop: 2 },
  rol: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center' },
  rolYazi: { fontSize: 11.5, fontWeight: '800' },
  katki: { fontSize: 12.5, fontWeight: '700', minWidth: 28, textAlign: 'right' },
  surusIkon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hakkinda: { borderRadius: 16, padding: 14, gap: 10 },
  aciklama: { fontSize: 15, lineHeight: 22 },
  not: { fontSize: 13, lineHeight: 19 },
  notGirdi: { minHeight: 90, borderRadius: 14, padding: 12, fontSize: 15, textAlignVertical: 'top' },
});
