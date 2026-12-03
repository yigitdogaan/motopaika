import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, Easing, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { useAltMenuBosluk } from '@/components/alt-menu';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { MotorDetayi } from '@/components/motor-detayi';
import { BosDurum } from '@/components/bos-durum';
import { IskeletProfil } from '@/components/iskelet';
import { SikayetSayfasi } from '@/components/sikayet-sayfasi';
import { PROFIL_NEDENLERI } from '@/lib/moderasyon/sikayet-nedenleri';
import { Dugme, Hap } from '@/components/yol-ui';
import { kategoriRenkleri, type KategoriId } from '@/demo/akis';
import { useOturum } from '@/lib/oturum';
import { kmCoz, kmYazi } from '@/lib/rozetler';
import { dmAc } from '@/lib/sohbet';
import {
  avatarYukle,
  engelle,
  engelliMi,
  profilSikayet,
  takipDegistir,
  takipOzeti,
  gonderileriGetir,
  gonderiSil,
  motorEkleDb,
  motorGuncelleDb,
  motorlariGetir,
  motorSilDb,
  profilGetir,
  profilGuncelle,
  sehirleriGetir,
  type GarajMotor,
  type GonderiOzeti,
  type Profil,
} from '@/lib/profil';
import { surusOzeti, type SurusOzeti } from '@/lib/surus';
import { useLigSirasi } from '@/lib/lig';
import { SiraRozeti } from '@/components/sira-rozeti';
import { radius, spacing, useTheme } from '@/theme';

type Sekme = 'garaj' | 'gonderiler';

function Yuz({ uri, ad, boyut }: { uri?: string; ad: string; boyut: number }) {
  const c = useTheme();
  const [bozuk, setBozuk] = useState(false);
  return (
    <View style={{ width: boyut, height: boyut, borderRadius: boyut / 2, borderWidth: 2, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri && !bozuk ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" onError={() => setBozuk(true)} />
      ) : (
        <Text style={{ fontSize: boyut * 0.4, fontWeight: '900', color: c.text }}>{ad.charAt(0).toLocaleUpperCase('tr')}</Text>
      )}
    </View>
  );
}

/**
 * Gerçek (Supabase) profil: kendi profilim (düzenlenebilir) ya da başka sürücünün profili (salt okunur, engelleme).
 * Anonim gönderiler başkasının profilinde görünmez.
 */
type TamamlaAdim = { id: string; ad: string; ikon: IkonAdi; tamam: boolean; onPress: () => void };

/** Kendi profilinde: tek satırlık ilerleme şeridi; dokununca eksik adımlar açılır. Hepsi bitince görünmez. */
function TamamlaKarti({ adimlar }: { adimlar: TamamlaAdim[] }) {
  const c = useTheme();
  const [acik, setAcik] = useState(false);
  const biten = adimlar.filter((a) => a.tamam).length;
  if (biten === adimlar.length) return null;
  return (
    <View style={[styles.tamamla, { backgroundColor: c.surface, borderColor: c.primary }]}>
      <Pressable
        onPress={() => setAcik((a) => !a)}
        accessibilityRole="button"
        accessibilityState={{ expanded: acik }}
        accessibilityLabel={`Profilini tamamla, ${biten} / ${adimlar.length}. ${acik ? 'Gizle' : 'Eksik adımları göster'}`}
        style={styles.tamamlaUst}>
        <Text style={[styles.tamamlaBaslik, { color: c.text }]}>Profil {biten}/{adimlar.length}</Text>
        <View style={[styles.cubuk, { backgroundColor: c.surfaceAlt, flex: 1 }]}>
          <View style={[styles.cubukDolu, { backgroundColor: c.primary, width: `${(biten / adimlar.length) * 100}%` }]} />
        </View>
        <Text style={[styles.tamamlaSayi, { color: c.primary }]}>{acik ? 'Gizle' : 'Tamamla'}</Text>
        <Ikon ad="ileri" boyut={12} renk={c.primary} />
      </Pressable>
      {acik
        ? adimlar.map((a) => (
            <Pressable
              key={a.id}
              onPress={a.onPress}
              disabled={a.tamam}
              accessibilityRole="button"
              accessibilityLabel={a.tamam ? `${a.ad}, tamamlandı` : a.ad}
              style={styles.tamamlaSatir}>
              <Ikon ad={a.tamam ? 'tik' : a.ikon} boyut={18} renk={a.tamam ? c.success : c.primary} />
              <Text style={[styles.tamamlaYazi, { color: a.tamam ? c.textMuted : c.text }, a.tamam && { textDecorationLine: 'line-through' }]}>{a.ad}</Text>
              {!a.tamam ? <Ikon ad="ileri" boyut={12} renk={c.textMuted} /> : null}
            </Pressable>
          ))
        : null}
    </View>
  );
}

export function ProfilEkrani({ id, ustBosluk }: { id: string; ustBosluk?: number }) {
  const c = useTheme();
  const bosluk = useAltMenuBosluk();
  const { kullanici } = useOturum();
  const ligSirasi = useLigSirasi(id);
  const router = useRouter();
  const benim = kullanici?.id === id;

  const [profil, setProfil] = useState<Profil | null>(null);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [motorlar, setMotorlar] = useState<GarajMotor[]>([]);
  const [seciliMotor, setSeciliMotor] = useState<string | null>(null);
  const [gonderiler, setGonderiler] = useState<GonderiOzeti[]>([]);
  const [engelli, setEngelli] = useState(false);
  const [takipci, setTakipci] = useState<number | null>(null);
  const [karsilikli, setKarsilikli] = useState(false);
  const [ozet, setOzet] = useState<SurusOzeti | null>(null);
  const [takip, setTakip] = useState<number | null>(null);
  const [takipEdiyor, setTakipEdiyor] = useState(false);
  const [takipMesgul, setTakipMesgul] = useState(false);
  const [sikayetAcik, setSikayetAcik] = useState(false);
  const [menuAcik, setMenuAcik] = useState(false);
  const [menuYeri, setMenuYeri] = useState({ top: 0, right: 16 });
  const menuDugmesi = useRef<ComponentRef<typeof View>>(null);
  const { width: ekranGenislik } = useWindowDimensions();
  const [bulunamadi, setBulunamadi] = useState(false);
  const [yuklemeHatasi, setYuklemeHatasi] = useState<string | null>(null);
  const [sekme, setSekme] = useState<Sekme>('garaj');
  // Garaj ve gönderiler ilk kez gelene kadar sayaçlar, rozetler ve tamamlama kartı gösterilmez (yanıltıcı 0 görünmesin).
  const [listelerHazir, setListelerHazir] = useState(false);

  const [marka, setMarka] = useState('');
  const [model, setModel] = useState('');
  const [yil, setYil] = useState('');
  const [lakap, setLakap] = useState('');
  const [km, setKm] = useState('');
  /** Doluysa ekleme formu bu motoru düzenler. */
  const [duzenlenenMotor, setDuzenlenenMotor] = useState<string | null>(null);
  const [ekleAcik, setEkleAcik] = useState(false);
  const [ekleYukseklik, setEkleYukseklik] = useState(270);
  const ekleAnim = useRef(new Animated.Value(0)).current;
  const ekleDegistir = (ac: boolean) => {
    setEkleAcik(ac);
    Animated.timing(ekleAnim, { toValue: ac ? 1 : 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };

  const [duzenle, setDuzenle] = useState(false);
  const [ad, setAd] = useState('');
  const [bio, setBio] = useState('');
  const [sehirId, setSehirId] = useState<number | null>(null);
  const [sehirler, setSehirler] = useState<{ id: number; ad: string }[]>([]);
  const [sehirAcik, setSehirAcik] = useState(false);
  const [kaydediyor, setKaydediyor] = useState(false);

  const yukle = useCallback(async () => {
    setYuklemeHatasi(null);
    try {
      // Profil bilgisi hemen çizilsin; garaj ve gönderiler ayrı ayrı yüklenir, biri başarısız olsa da ekran açılır.
      const p = await profilGetir(id);
      if (!p) return setBulunamadi(true);
      setBulunamadi(false);
      setProfil(p);
      const [m, g] = await Promise.all([motorlariGetir(id).catch(() => null), gonderileriGetir(id, benim).catch(() => null)]);
      if (m) setMotorlar(m);
      if (g) setGonderiler(g);
      setListelerHazir(true);
      const t = await takipOzeti(id).catch(() => null);
      if (t) {
        setTakipci(t.takipci);
        setTakip(t.takip);
        setTakipEdiyor(t.takipEdiyor);
        setKarsilikli(t.karsilikli);
      }
      surusOzeti(id).then(setOzet).catch(() => {});
      if (kullanici && !benim) setEngelli(await engelliMi(kullanici.id, id).catch(() => false));
    } catch (e) {
      setYuklemeHatasi(e instanceof Error ? e.message : 'Bağlantı kurulamadı.');
    }
  }, [id, benim, kullanici]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle]),
  );

  useEffect(() => {
    if (duzenle && sehirler.length === 0) sehirleriGetir().then(setSehirler);
  }, [duzenle, sehirler.length]);

  const duzenlemeyiAc = () => {
    if (!profil) return;
    setAd(profil.ad === profil.kullaniciAdi ? '' : profil.ad);
    setBio(profil.bio);
    setSehirId(profil.sehirId);
    setDuzenle(true);
  };

  const kaydet = async () => {
    setKaydediyor(true);
    const hata = await profilGuncelle(id, { display_name: ad.trim() || null, bio: bio.trim() || null, city_id: sehirId });
    setKaydediyor(false);
    if (hata) return Alert.alert('Kaydedilemedi', `${hata}\n\nSupabase'de 7. migration çalıştırıldı mı?`);
    setDuzenle(false);
    yukle();
  };

  const avatarDegistir = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] });
    if (r.canceled) return;
    const yol = await avatarYukle(id, r.assets[0].uri);
    if (!yol) return Alert.alert('Fotoğraf yüklenemedi', 'Bağlantını ve migration dosyalarını kontrol et.');
    const hata = await profilGuncelle(id, { avatar_path: yol });
    if (hata) Alert.alert('Kaydedilemedi', hata);
    yukle();
  };

  const motorFormunuTemizle = () => {
    setMarka('');
    setModel('');
    setYil('');
    setLakap('');
    setKm('');
    setDuzenlenenMotor(null);
  };

  const motorKaydet = async () => {
    const y = yil.trim() ? Number(yil) : null;
    if (y !== null && (!Number.isInteger(y) || y < 1950 || y > 2100)) return Alert.alert('Geçersiz yıl', 'Yılı 1950 ile 2100 arasında gir ya da boş bırak.');
    const k = kmCoz(km);
    if (k === undefined) return Alert.alert('Geçersiz kilometre', 'Kilometreyi rakamla ve en fazla 2.000.000 olarak gir ya da boş bırak.');
    const alanlar = { marka, model, yil: y, km: k, lakap };
    const hata = duzenlenenMotor ? await motorGuncelleDb(duzenlenenMotor, alanlar) : await motorEkleDb(id, alanlar);
    if (hata) return Alert.alert(duzenlenenMotor ? 'Motor güncellenemedi' : 'Motor eklenemedi', `${hata}\n\nSupabase'de 18. migration çalıştırıldı mı?`);
    motorFormunuTemizle();
    ekleDegistir(false);
    setMotorlar(await motorlariGetir(id));
  };

  // Kartın sağ üstündeki "⋯": tek menüde düzenle ve sil.
  const motorMenusu = (m: GarajMotor) =>
    Alert.alert(`${m.marka} ${m.model}`, undefined, [
      { text: 'Düzenle', onPress: () => motorDuzenle(m) },
      { text: 'Sil', style: 'destructive', onPress: () => motorSil(m) },
      { text: 'Vazgeç', style: 'cancel' },
    ]);
  const motorDuzenle = (m: GarajMotor) => {
    setDuzenlenenMotor(m.id);
    setMarka(m.marka);
    setModel(m.model);
    setYil(m.yil ? String(m.yil) : '');
    setLakap(m.lakap ?? '');
    setKm(m.km != null ? String(m.km) : '');
    ekleDegistir(true);
  };

  const motorSil = (m: GarajMotor) =>
    Alert.alert('Motoru sil', `${m.marka} ${m.model} garajından silinsin mi?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          if (await motorSilDb(m.id)) setMotorlar((o) => o.filter((x) => x.id !== m.id));
        },
      },
    ]);

  const gonderiyiSil = (g: GonderiOzeti) =>
    Alert.alert('Gönderiyi sil', 'Bu gönderi kalıcı olarak silinsin mi?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          if (await gonderiSil(g.id)) setGonderiler((o) => o.filter((x) => x.id !== g.id));
        },
      },
    ]);

  const mesajGonder = async () => {
    const r = await dmAc(id);
    if (r.hata || !r.id) return Alert.alert('Mesaj açılamadı', r.hata ?? 'Bir sorun oluştu.');
    router.push({ pathname: '/sohbet/[id]', params: { id: r.id, ad: profil?.ad } } as unknown as Href);
  };

  const takipTikla = async () => {
    if (!kullanici || takipMesgul) return;
    const yeni = !takipEdiyor;
    setTakipMesgul(true);
    // Hemen yansıt, olmazsa geri al.
    setTakipEdiyor(yeni);
    setTakipci((n) => Math.max(0, (n ?? 0) + (yeni ? 1 : -1)));
    const ok = await takipDegistir(kullanici.id, id, yeni);
    if (!ok) {
      setTakipEdiyor(!yeni);
      setTakipci((n) => Math.max(0, (n ?? 0) + (yeni ? -1 : 1)));
      Alert.alert(yeni ? 'Takip edilemedi' : 'Takip bırakılamadı', 'İnternet bağlantını kontrol edip tekrar dene.');
    } else {
      // Karşılıklı takip durumu (liste erişimi) değişmiş olabilir.
      const t = await takipOzeti(id).catch(() => null);
      if (t) setKarsilikli(t.karsilikli);
    }
    setTakipMesgul(false);
  };

  const menuyuAc = () => {
    // Menüyü düğmenin hemen altına, sağ kenarına hizalı aç.
    const ac = (top: number, right: number) => {
      setMenuYeri({ top, right });
      setMenuAcik(true);
    };
    const dugme = menuDugmesi.current;
    if (!dugme || typeof dugme.measureInWindow !== 'function') return ac(280, spacing.lg);
    try {
      dugme.measureInWindow((x: number, y: number, w: number, h: number) => ac(y + h + 6, Math.max(spacing.sm, ekranGenislik - (x + w))));
    } catch {
      ac(280, spacing.lg);
    }
  };

  const engelDegistir = () => {
    if (!kullanici || !profil) return;
    const yeni = !engelli;
    Alert.alert(yeni ? 'Sürücüyü engelle' : 'Engeli kaldır', yeni ? `${profil.ad} engellensin mi? Gönderilerini artık görmezsin.` : `${profil.ad} için engel kalksın mı?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: yeni ? 'Engelle' : 'Kaldır',
        style: yeni ? 'destructive' : 'default',
        onPress: async () => {
          if (await engelle(kullanici.id, id, yeni)) setEngelli(yeni);
        },
      },
    ]);
  };

  if (yuklemeHatasi && !profil) {
    return (
      <View style={{ marginTop: (ustBosluk ?? 0) + spacing.lg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' }}>
        <Text style={[styles.bos, { color: c.textMuted, marginTop: 0, padding: 0 }]}>Profil yüklenemedi. {yuklemeHatasi}</Text>
        <Pressable onPress={yukle} accessibilityRole="button" accessibilityLabel="Yeniden dene">
          <Text style={{ color: c.primary, fontWeight: '700', fontSize: 15 }}>Yeniden dene</Text>
        </Pressable>
      </View>
    );
  }
  if (bulunamadi) return <Text style={[styles.bos, { color: c.textMuted, marginTop: (ustBosluk ?? 0) + spacing.lg }]}>Profil bulunamadı.</Text>;
  if (!profil) return <View style={{ marginTop: (ustBosluk ?? 0) + spacing.lg }}><IskeletProfil /></View>;

  const selam = gonderiler.reduce((t, g) => t + g.selam, 0);
  const stat = [
    { deger: listelerHazir ? String(selam) : '–', etiket: 'Selam', vurgu: true },
    { deger: listelerHazir ? String(gonderiler.length) : '–', etiket: 'Gönderi' },
    { deger: listelerHazir ? String(gonderiler.filter((g) => g.kategori === 'surus').length) : '–', etiket: 'Buluşma' },
  ];
  const tamamlaAdimlari: TamamlaAdim[] = [
    { id: 'foto', ad: 'Profil fotoğrafı ekle', ikon: 'foto', tamam: !!profil.avatarUrl, onPress: avatarDegistir },
    { id: 'sehir', ad: 'Şehrini seç (şehrindeki sürüşleri görürsün)', ikon: 'konum', tamam: profil.sehirId != null, onPress: duzenlemeyiAc },
    { id: 'bio', ad: 'Kendini birkaç cümleyle anlat', ikon: 'kisi', tamam: !!profil.bio.trim(), onPress: duzenlemeyiAc },
    { id: 'motor', ad: 'İlk motorunu garajına ekle', ikon: 'motor', tamam: motorlar.length > 0, onPress: () => setSekme('garaj') },
    { id: 'gonderi', ad: 'İlk gönderini paylaş', ikon: 'korna', tamam: gonderiler.length > 0, onPress: () => router.push('/yeni-gonderi' as Href) },
  ];
  const girdi = [styles.girdi, { color: c.text, backgroundColor: c.surfaceAlt, borderColor: c.border }];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
    <ScrollView
      contentContainerStyle={[styles.icerik, { paddingTop: (ustBosluk ?? 0) + spacing.lg, paddingBottom: bosluk }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={yenileniyor}
          onRefresh={async () => {
            setYenileniyor(true);
            try {
              await yukle();
            } finally {
              setYenileniyor(false);
            }
          }}
          tintColor={c.primary}
          colors={[c.primary]}
          progressViewOffset={ustBosluk ?? 0}
        />
      }>
      <View style={styles.profil}>
        <View style={styles.ustSatir}>
          <View style={styles.bilgi}>
            <Text style={[styles.ad, { color: c.text }]} numberOfLines={2}>{profil.ad}</Text>
            <Text style={[styles.kullanici, { color: c.textMuted }]} numberOfLines={2}>
              @{profil.kullaniciAdi}
              {profil.sehir ? ` • ${profil.sehir}` : ''}
            </Text>
            {takipci !== null ? (
              <View style={styles.takipSatir} accessible accessibilityLabel={`${takipci} takipçi, ${takip ?? 0} takip`}>
                {([['takipci', takipci, 'takipçi'], ['takip', takip ?? 0, 'takip']] as const).map(([tur, sayi, ad]) => {
                  const icerik = (
                    <Text style={[styles.takipYazi, { color: c.textMuted }]}>
                      <Text style={[styles.takipSayi, { color: c.text }]}>{sayi}</Text> {ad}
                    </Text>
                  );
                  // Liste yalnız kendi profilinde ya da karşılıklı takipleşilen kişilerde açılır; aksi halde yalnız sayı görünür.
                  return benim || karsilikli ? (
                    <Pressable
                      key={tur}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`${sayi} ${ad}, listeyi aç`}
                      onPress={() => router.push({ pathname: '/takip-listesi/[id]', params: { id, tur, ad: profil.ad } } as unknown as Href)}>
                      {icerik}
                    </Pressable>
                  ) : (
                    <View key={tur}>{icerik}</View>
                  );
                })}
              </View>
            ) : null}
          </View>
          <Pressable onPress={benim ? avatarDegistir : undefined} disabled={!benim} accessibilityRole="button" accessibilityLabel="Profil fotoğrafını değiştir">
            <Yuz uri={profil.avatarUrl} ad={profil.ad} boyut={96} />
            {ligSirasi ? (
              <View style={{ position: 'absolute', top: -2, right: -2 }} pointerEvents="none">
                <SiraRozeti sira={ligSirasi} boyut={28} />
              </View>
            ) : null}
            {benim ? (
              <View style={[styles.kamera, { backgroundColor: c.primary, borderColor: c.bg }]}>
                <Ikon ad="foto" boyut={14} renk={c.onPrimary} />
              </View>
            ) : null}
          </Pressable>
        </View>
        {profil.bio || benim ? (
          <Text style={[styles.bio, { color: profil.bio ? c.text : c.textMuted }]}>
            {profil.bio || 'Kendini birkaç cümleyle anlat: Profili Düzenle.'}
          </Text>
        ) : null}
        {benim ? (
          <Dugme etiket="Profili Düzenle" tur="kontur" onPress={duzenlemeyiAc} style={styles.duzenleDugme} />
        ) : (
          <View style={styles.dugmeSatir}>
            {engelli ? (
              <Text style={[styles.engelYazi, { color: c.textMuted }]}>Bu sürücüyü engelledin.</Text>
            ) : (
              <>
                {kullanici ? (
                  <Dugme etiket={takipEdiyor ? 'Takiptesin' : 'Takip Et'} ikon={takipEdiyor ? 'tik' : 'arti'} tur={takipEdiyor ? 'kontur' : 'dolu'} onPress={takipTikla} pasif={takipMesgul} style={styles.yarimDugme} />
                ) : null}
                <Dugme etiket="Mesaj Gönder" ikon="mesaj" onPress={mesajGonder} style={styles.yarimDugme} />
              </>
            )}
            {kullanici ? (
              <View ref={menuDugmesi} collapsable={false}>
                <Pressable
                  onPress={menuyuAc}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Daha fazla: şikâyet et ve engelle"
                  style={[styles.menuDugme, { borderColor: c.danger, backgroundColor: `${c.danger}22` }]}>
                  <Ikon ad="uyari" boyut={22} renk={c.danger} />
                </Pressable>
              </View>
            ) : null}
          </View>
        )}
      </View>
      <Modal visible={menuAcik} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setMenuAcik(false)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuAcik(false)} accessibilityLabel="Menüyü kapat">
          <View style={[styles.menu, { top: menuYeri.top, right: menuYeri.right, backgroundColor: c.surface, borderColor: c.border }]}>
            <Pressable
              onPress={() => { setMenuAcik(false); setSikayetAcik(true); }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.menuSatir, pressed && { backgroundColor: c.surfaceAlt }]}>
              <Ikon ad="uyari" boyut={18} renk={c.text} />
              <Text style={[styles.menuYazi, { color: c.text }]}>Profili şikâyet et</Text>
            </Pressable>
            <View style={[styles.menuAyrac, { backgroundColor: c.border }]} />
            <Pressable
              onPress={() => { setMenuAcik(false); engelDegistir(); }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.menuSatir, pressed && { backgroundColor: c.surfaceAlt }]}>
              <Ikon ad="kapat" boyut={18} renk={c.danger} />
              <Text style={[styles.menuYazi, { color: c.danger }]}>{engelli ? 'Engeli kaldır' : 'Engelle'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
      {!benim && kullanici ? (
        <SikayetSayfasi
          gorunur={sikayetAcik}
          baslik="Profili şikâyet et"
          nedenler={PROFIL_NEDENLERI}
          onGonder={(neden, not) => profilSikayet(kullanici.id, id, neden, not)}
          engelle={engelli ? undefined : { ad: profil.ad, uygula: async () => { const ok = await engelle(kullanici.id, id, true); if (ok) setEngelli(true); return ok; } }}
          onKapat={() => setSikayetAcik(false)}
        />
      ) : null}

      {benim && listelerHazir ? <TamamlaKarti adimlar={tamamlaAdimlari} /> : null}

      <View style={[styles.istatistikler, { backgroundColor: c.surface, borderColor: c.border }]}>
        {stat.map((s, i) => (
          <View key={s.etiket} style={[styles.istatistik, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.border }]}>
            <Text style={[styles.deger, { color: s.vurgu ? c.primary : c.text }]}>{s.deger}</Text>
            <Text style={[styles.etiket, { color: c.textMuted }]}>{s.etiket}</Text>
          </View>
        ))}
      </View>

      {ozet && ozet.surus > 0 ? (
        <Text style={[styles.surusOzeti, { color: c.textMuted }]}>
          {ozet.surus} sürüşe katıldı{ozet.iyi > 0 ? ` • ${ozet.iyi} olumlu geri bildirim` : ''}
        </Text>
      ) : null}

      <View style={styles.sekmeler}>
        <Hap style={styles.yarim} etiket={benim ? 'Garajım' : 'Garaj'} ikon="garaj" secili={sekme === 'garaj'} onPress={() => setSekme('garaj')} />
        <Hap style={styles.yarim} etiket={benim ? 'Gönderilerim' : 'Gönderiler'} ikon="korna" secili={sekme === 'gonderiler'} onPress={() => setSekme('gonderiler')} />
      </View>

      {sekme === 'garaj' ? (
        <View style={styles.liste}>
          {motorlar.length === 0 ? (
            <BosDurum
              ikon="garaj"
              baslik={benim ? 'Garajın boş' : 'Garaj boş'}
              metin={benim ? 'Motorunu ekle; marka, model ve fotoğraflarıyla profilinde görünsün.' : 'Bu sürücü henüz motor eklememiş.'}
              eylem={benim ? 'Motor ekle' : undefined}
              onEylem={benim ? () => ekleDegistir(true) : undefined}
            />
          ) : null}
          {motorlar.map((m, i) => {
            const ana = i === 0;
            const kapak = m.fotolar[0]?.url;
            const km = kmYazi(m.km);
            return (
              <Pressable
                key={m.id}
                onPress={() => setSeciliMotor(m.id)}
                accessibilityRole="button"
                accessibilityLabel={`${m.marka} ${m.model} fotoğrafları`}
                style={[styles.vitrin, { backgroundColor: c.surface, borderColor: ana ? c.primary : c.border }]}>
                {kapak ? (
                  <Image source={{ uri: kapak }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <View style={styles.vitrinBos}>
                    <Ikon ad="motor" boyut={56} renk={c.border} />
                  </View>
                )}
                {/* Yazının okunması için alta doğru koyulaşan perde (iki katman). */}
                <View pointerEvents="none" style={styles.perdeOrta} />
                <View pointerEvents="none" style={styles.perdeAlt} />
                {ana ? (
                  <View style={[styles.vitrinEtiket, { backgroundColor: c.primary }]}>
                    <Text style={[styles.vitrinEtiketYazi, { color: c.onPrimary }]}>ANA MOTOR</Text>
                  </View>
                ) : null}
                {benim ? (
                  <Pressable onPress={() => motorMenusu(m)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${m.marka} ${m.model} seçenekleri`} style={styles.vitrinMenu}>
                    <Text style={styles.vitrinMenuYazi}>⋯</Text>
                  </Pressable>
                ) : null}
                <View pointerEvents="none" style={styles.vitrinAlt}>
                  <Text style={styles.vitrinAd} numberOfLines={1}>
                    {m.marka} {m.model}
                  </Text>
                  {m.lakap ? (
                    <Text style={[styles.vitrinLakap, { color: c.primary }]} numberOfLines={1}>
                      “{m.lakap}”
                    </Text>
                  ) : null}
                  <View style={styles.cipSatiri}>
                    {m.yil ? <Text style={styles.cip}>{m.yil}</Text> : null}
                    {km ? <Text style={styles.cip}>{km}</Text> : null}
                    {m.fotolar.length ? <Text style={styles.cip}>{m.fotolar.length} fotoğraf</Text> : benim ? <Text style={[styles.cip, { color: c.primary }]}>Fotoğraf ekle ›</Text> : null}
                  </View>
                </View>
              </Pressable>
            );
          })}

          {benim ? (
            <View>
              <Pressable
                onPress={() => {
                  if (ekleAcik) motorFormunuTemizle();
                  ekleDegistir(!ekleAcik);
                }}
                accessibilityRole="button"
                accessibilityLabel={ekleAcik ? 'Motor ekleme formunu kapat' : 'Garaja motor ekle'}
                style={[styles.motorEkleKutu, { borderColor: ekleAcik ? c.border : c.primary }]}>
                <Ikon ad={ekleAcik ? 'kapat' : 'arti'} boyut={18} renk={c.primary} />
                <Text style={[styles.motorEkleYazi, { color: c.primary }]}>{ekleAcik ? 'Kapat' : 'Motor ekle'}</Text>
              </Pressable>
              <Animated.View
                style={{
                  height: ekleAnim.interpolate({ inputRange: [0, 1], outputRange: [0, ekleYukseklik] }),
                  opacity: ekleAnim,
                  overflow: 'hidden',
                }}
                pointerEvents={ekleAcik ? 'auto' : 'none'}>
                <View
                  style={[styles.ekleKart, styles.ekleIc, { backgroundColor: c.surface, borderColor: c.border }]}
                  onLayout={(e) => setEkleYukseklik(e.nativeEvent.layout.height + spacing.md)}>
                  <View style={styles.ekleSatir}>
                    <TextInput value={marka} onChangeText={setMarka} placeholder="Marka (ör. Honda)" placeholderTextColor={c.textMuted} style={girdi} />
                    <TextInput value={model} onChangeText={setModel} placeholder="Model (ör. CB650R)" placeholderTextColor={c.textMuted} style={girdi} />
                  </View>
                  <View style={styles.ekleSatir}>
                    <TextInput value={yil} onChangeText={setYil} placeholder="Yıl (isteğe bağlı)" placeholderTextColor={c.textMuted} keyboardType="number-pad" maxLength={4} style={girdi} />
                    <TextInput value={km} onChangeText={setKm} placeholder="Kilometre" placeholderTextColor={c.textMuted} keyboardType="number-pad" maxLength={9} style={girdi} />
                  </View>
                  <TextInput value={lakap} onChangeText={setLakap} placeholder="Lakap (ör. Kara Şimşek)" placeholderTextColor={c.textMuted} maxLength={30} style={girdi} />
                  <Dugme etiket={duzenlenenMotor ? 'Değişiklikleri kaydet' : 'Motoru ekle'} ikon="tik" onPress={motorKaydet} pasif={!marka.trim() || !model.trim()} />
                </View>
              </Animated.View>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.liste}>
          {gonderiler.length ? (
            gonderiler.map((g) => (
              <View key={g.id} style={[styles.gonderi, { backgroundColor: c.surface, borderColor: c.border, borderLeftColor: kategoriRenkleri[g.kategori as KategoriId] ?? c.border, borderLeftWidth: 4 }]}>
                <Text style={[styles.gonderiMeta, { color: c.textMuted }]}>
                  {g.anonim ? 'Anonim • ' : ''}
                  {g.konum} • {g.zaman}
                </Text>
                <Text style={[styles.gonderiMetin, { color: c.text }]}>{g.metin}</Text>
                <View style={styles.gonderiAlt}>
                  <Text style={[styles.gonderiMeta, { color: c.primary }]}>{g.selam} selam</Text>
                  {benim ? (
                    <Pressable onPress={() => gonderiyiSil(g)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Gönderiyi sil">
                      <Text style={[styles.gonderiMeta, { color: c.danger }]}>Sil</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <BosDurum
              ikon="korna"
              baslik={benim ? 'Henüz gönderin yok' : 'Henüz gönderisi yok'}
              metin={benim ? 'İlk gönderini paylaş: yol durumu, sürüş buluşması ya da bir soru.' : 'Bu sürücü henüz bir şey paylaşmamış.'}
              eylem={benim ? 'Gönderi paylaş' : undefined}
              onEylem={benim ? () => router.push('/yeni-gonderi' as Href) : undefined}
            />
          )}
        </View>
      )}

      <MotorDetayi
        motor={motorlar.find((x) => x.id === seciliMotor) ?? null}
        benim={benim}
        uid={kullanici?.id}
        onKapat={() => setSeciliMotor(null)}
        onDegisti={async () => setMotorlar(await motorlariGetir(id))}
      />


      <Modal visible={duzenle} animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={() => setDuzenle(false)}>
        <KeyboardAvoidingView behavior="padding" style={styles.perde}>
          <View style={[styles.sayfa, { backgroundColor: c.bg, borderColor: c.border }]}>
            <View style={styles.sayfaUst}>
              <Text style={[styles.sayfaBaslik, { color: c.text }]}>Profili Düzenle</Text>
              <Pressable onPress={() => setDuzenle(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat">
                <Ikon ad="kapat" boyut={22} renk={c.textMuted} />
              </Pressable>
            </View>
            <Text style={[styles.etiket, { color: c.textMuted }]}>GÖRÜNEN AD</Text>
            <TextInput value={ad} onChangeText={setAd} placeholder={profil.kullaniciAdi} placeholderTextColor={c.textMuted} maxLength={40} style={girdi} />
            <Text style={[styles.etiket, { color: c.textMuted }]}>HAKKINDA</Text>
            <TextInput value={bio} onChangeText={setBio} placeholder="Hafta sonu virajlar, hafta içi trafik..." placeholderTextColor={c.textMuted} maxLength={160} multiline style={[...girdi, styles.bioGirdi]} />
            <Text style={[styles.sayac, { color: c.textMuted }]}>{bio.length}/160</Text>
            <Text style={[styles.etiket, { color: c.textMuted }]}>ŞEHİR</Text>
            <Pressable onPress={() => setSehirAcik(true)} accessibilityRole="button" style={[...girdi, styles.sehirSec]}>
              <Text style={{ color: sehirId ? c.text : c.textMuted, fontSize: 15 }}>{sehirler.find((s) => s.id === sehirId)?.ad ?? (sehirId ? profil.sehir : null) ?? 'Şehir seç'}</Text>
            </Pressable>
            <Dugme etiket={kaydediyor ? 'Kaydediliyor...' : 'Kaydet'} onPress={kaydet} pasif={kaydediyor} />
          </View>
        </KeyboardAvoidingView>

        <Modal visible={sehirAcik} animationType="fade" transparent onRequestClose={() => setSehirAcik(false)}>
          <Pressable style={styles.perde} onPress={() => setSehirAcik(false)}>
            <View style={[styles.sehirKutu, { backgroundColor: c.surface, borderColor: c.border }]}>
              <ScrollView>
                {sehirler.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => {
                      setSehirId(s.id);
                      setSehirAcik(false);
                    }}
                    accessibilityRole="button"
                    style={styles.sehirSatir}>
                    <Text style={{ color: s.id === sehirId ? c.primary : c.text, fontSize: 16, fontWeight: '600' }}>{s.ad}</Text>
                  </Pressable>
                ))}
                {sehirler.length === 0 ? <Text style={{ color: c.textMuted }}>Şehir listesi boş. 7. migration çalıştırıldı mı?</Text> : null}
              </ScrollView>
            </View>
          </Pressable>
        </Modal>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  icerik: { padding: spacing.lg, paddingBottom: spacing.xxl + 40, gap: spacing.lg },
  profil: { alignItems: 'stretch', gap: spacing.sm, paddingTop: spacing.sm },
  ustSatir: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  bilgi: { flex: 1, gap: 4 },
  kamera: { position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  ad: { fontSize: 24, fontWeight: '900' },
  kullanici: { fontSize: 14 },
  bio: { fontSize: 15, lineHeight: 22, textAlign: 'left', marginTop: spacing.xs },
  dugmeSatir: { flexDirection: 'row', gap: spacing.sm },
  yarimDugme: { flex: 1, marginTop: spacing.sm, minHeight: 44 },
  takipSatir: { flexDirection: 'row', justifyContent: 'flex-start', gap: spacing.lg, marginTop: spacing.xs },
  takipYazi: { fontSize: 14 },
  takipSayi: { fontSize: 15, fontWeight: '900' },
  menuDugme: { width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  engelYazi: { flex: 1, fontSize: 14, alignSelf: 'center', marginTop: spacing.sm },
  menu: { position: 'absolute', minWidth: 210, borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden', elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  menuSatir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  menuYazi: { fontSize: 15, fontWeight: '700' },
  menuAyrac: { height: StyleSheet.hairlineWidth },
  duzenleDugme: { marginTop: spacing.sm, minHeight: 40, paddingHorizontal: spacing.xl },
  surusOzeti: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  istatistikler: { flexDirection: 'row', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.lg },
  istatistik: { flex: 1, alignItems: 'center', gap: 2 },
  deger: { fontSize: 24, fontWeight: '900' },
  etiket: { fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  sekmeler: { flexDirection: 'row', gap: spacing.sm },
  yarim: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.sm },
  liste: { gap: spacing.md },
  motor: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1.5 },
  motorIkon: { width: 58, height: 58, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  motorYazi: { flex: 1, gap: 5 },
  motorAd: { fontSize: 18, fontWeight: '900' },
  motorAlt: { fontSize: 13.5 },
  motorLakap: { fontSize: 14, fontWeight: '700' },
  motorEylem: { gap: spacing.sm },
  vitrin: { height: 200, borderRadius: radius.lg, borderWidth: 1.5, overflow: 'hidden', justifyContent: 'flex-end' },
  vitrinBos: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  perdeOrta: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120, backgroundColor: 'rgba(0,0,0,0.30)' },
  perdeAlt: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 80, backgroundColor: 'rgba(0,0,0,0.45)' },
  vitrinEtiket: { position: 'absolute', left: spacing.md, top: spacing.md, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 3 },
  vitrinEtiketYazi: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  vitrinMenu: { position: 'absolute', right: spacing.md, top: spacing.md, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  vitrinMenuYazi: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: -6 },
  vitrinAlt: { padding: spacing.lg, gap: 3 },
  vitrinAd: { color: '#fff', fontSize: 20, fontWeight: '900' },
  vitrinLakap: { fontSize: 14, fontWeight: '700' },
  cipSatiri: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  cip: { color: '#fff', fontSize: 12, fontWeight: '600', backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' },
  motorEkleKutu: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, height: 64, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed' },
  motorEkleYazi: { fontSize: 15, fontWeight: '800' },
  tamamla: { borderRadius: radius.lg, borderWidth: 1.5, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs },
  tamamlaUst: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  tamamlaBaslik: { fontSize: 14.5, fontWeight: '700' },
  tamamlaSayi: { fontSize: 14, fontWeight: '700' },
  cubuk: { height: 6, borderRadius: 3, overflow: 'hidden' },
  cubukDolu: { height: 6, borderRadius: 3 },
  tamamlaSatir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 },
  tamamlaYazi: { flex: 1, fontSize: 15, fontWeight: '600' },
  rozetBolum: { gap: spacing.sm },
  rozetSerit: { gap: spacing.sm },
  rozetOzet: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  rozetOzetYazi: { flex: 1, fontSize: 14, fontWeight: '700' },
  rozetOzetLink: { fontSize: 13.5, fontWeight: '700' },
  rozetKart: { width: 168, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, gap: 4 },
  rozetAd: { fontSize: 14, fontWeight: '900' },
  rozetAlt: { fontSize: 12, lineHeight: 16 },
  sil: { minHeight: 36, paddingHorizontal: spacing.md },
  ekleIc: { position: 'absolute', top: spacing.md, left: 0, right: 0 },
  ekleKart: { padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: spacing.md },
  ekleBaslik: { fontSize: 16, fontWeight: '700' },
  ekleSatir: { flexDirection: 'row', gap: spacing.sm },
  girdi: { flex: 1, minHeight: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.md, fontSize: 15 },
  gonderi: { padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: spacing.sm },
  gonderiMeta: { fontSize: 12.5, fontWeight: '600' },
  gonderiMetin: { fontSize: 15, lineHeight: 21 },
  gonderiAlt: { flexDirection: 'row', justifyContent: 'space-between' },
  bos: { textAlign: 'center', marginTop: spacing.lg, fontSize: 15, padding: spacing.lg },
  cikis: { marginTop: spacing.md },
  perde: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sayfa: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxl },
  sayfaUst: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sayfaBaslik: { fontSize: 20, fontWeight: '900' },
  bioGirdi: { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' },
  sayac: { alignSelf: 'flex-end', fontSize: 12 },
  sehirSec: { justifyContent: 'center', flex: 0 },
  sehirKutu: { maxHeight: '70%', margin: spacing.xl, borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.xxl * 2 },
  sehirSatir: { paddingVertical: spacing.md },
});
