import { DOGRULAMA_GEREKLI, kayitKoduDogrula, kayitKoduTekrar, kullaniciAdiMusait } from '@/lib/kayit';
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Dimensions, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { AppleLogo, GoogleG } from '@/components/giris-ikonlari';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { RoteriLogo } from '@/components/roteri-logo';
import { saglayiciyaGiris, type Saglayici } from '@/lib/oauth';
import { useOturum } from '@/lib/oturum';
import { sifirlamaKoduGonder, sifreyiYenile } from '@/lib/sifre';
import { supabase } from '@/lib/supabase';
import { palette } from '@/theme';
import { useGuvenliGirdi } from '@/hooks/use-guvenli-girdi';

type Mod = 'giris' | 'kayit' | 'sifre-eposta' | 'sifre-kod' | 'dogrula';

/** Formun altında silik yazar: telefonda hangi giriş ekranının çalıştığı buradan anlaşılır. */
const FORM_SURUMU = 'Roteri 1.0.5 · g3';

/** Giriş ekranı her temada aynı koyu gri görünümü kullanır (marka ilk izlenimi). */
const G = { ...palette.dark, bg: '#0E0E0F', surface: '#1C1C1C', surfaceAlt: '#2E2E2E', border: '#2C2C2C', alan: '#1A1A1A' };

/** Zemin: koyu, silik dolaşan rotalar ve üstte hafif sarı ışık (açılış ekranıyla aynı dil). */
function Arkaplan({ en, boy, sonuk }: { en: number; boy: number; sonuk?: boolean }) {
  const sx = en / 390;
  const sy = boy / 844;
  const p = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${(+x * sx).toFixed(1)} ${(+y * sy).toFixed(1)}`);
  const rotalar = [
    'M-20 120 C 60 90, 110 170, 190 140 S 330 60, 420 110',
    'M-20 300 C 70 260, 120 340, 210 300 S 340 230, 420 280',
    'M40 -20 C 20 120, 100 210, 70 330 S 20 470, 90 580',
    'M360 -20 C 330 130, 390 250, 340 380 S 300 520, 360 640',
    'M-20 680 C 90 640, 160 720, 250 690 S 360 640, 420 670',
  ];
  const duraklar = [[190, 140], [70, 330], [340, 380], [250, 690]];
  return (
    <Svg width={en} height={boy} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="isik" cx="50%" cy="22%" rx="62%" ry="32%" fx="50%" fy="22%">
          <Stop offset="0" stopColor={G.primary} stopOpacity={sonuk ? 0.1 : 0.14} />
          <Stop offset="1" stopColor={G.primary} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={en} height={boy} fill="#0E0E0F" />
      <Rect x={0} y={0} width={en} height={boy} fill="url(#isik)" />
      {rotalar.map((d, i) => (
        <Path key={i} d={p(d)} stroke="#FFFFFF" strokeOpacity={sonuk ? 0.035 : 0.055} strokeWidth={1.4} fill="none" />
      ))}
      {!sonuk ? <Path d={p('M300 -10 C 280 80, 345 150, 305 235 S 215 300, 250 345')} stroke={G.primary} strokeOpacity={0.35} strokeWidth={1.6} strokeDasharray="7 9" strokeLinecap="round" fill="none" /> : null}
      {duraklar.map(([x, y], i) => (
        <Circle key={i} cx={x * sx} cy={y * sy} r={3.2} fill="#121212" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={1.3} />
      ))}
      {!sonuk ? <Circle cx={250 * sx} cy={345 * sy} r={4.5} fill={G.primary} /> : null}
    </Svg>
  );
}

/**
 * Giriş kutusu. KURAL: kutuya dokunmak (odak) hiçbir state değiştirmez, hiçbir stili ekleyip çıkarmaz.
 * Odakta stil değişince React Native, TextInput'u söküp takıyordu; Android odağı sıradaki kutuya veriyor,
 * o da sökülüyor ve klavye sonsuz döngüde açılıp kapanıyordu. Vurgu için yalnız sarı imleç kullanılır.
 * Kutunun ağacı sabittir: etiket hep oradadır, boşken yalnız boşluk yazar (Android 'transparent' yazıyı siyah çiziyor).
 */
function Alan({
  ikon, yer, deger, degis, sifre, sag, ...rest
}: {
  ikon: IkonAdi;
  yer: string;
  deger: string;
  degis: (t: string) => void;
  sifre?: boolean;
  sag?: React.ReactNode;
} & Pick<React.ComponentProps<typeof TextInput>, 'keyboardType' | 'autoCapitalize' | 'maxLength' | 'editable' | 'autoComplete' | 'textContentType' | 'passwordRules' | 'onSubmitEditing' | 'returnKeyType'>) {
  const [goster, setGoster] = useState(false);
  const gizli = !!sifre && !goster;
  const { onChangeText, oturumBaslat } = useGuvenliGirdi(deger, degis, gizli);
  return (
    <View collapsable={false} style={styles.alan}>
      <Ikon ad={ikon} boyut={20} renk={G.textMuted} />
      <View collapsable={false} style={styles.alanIc}>
        <Text pointerEvents="none" style={[styles.alanEtiket, { color: G.textMuted }]} accessible={false} importantForAccessibility="no">
          {deger.length > 0 ? yer : ' '}
        </Text>
        <TextInput
          {...rest}
          value={deger}
          onChangeText={onChangeText}
          placeholder={yer}
          placeholderTextColor="#7A7A7A"
          secureTextEntry={gizli}
          autoCorrect={false}
          spellCheck={false}
          underlineColorAndroid="transparent"
          cursorColor={G.primary}
          selectionColor={G.primary}
          onFocus={oturumBaslat}
          style={[styles.girdi, { color: rest.editable === false ? G.textMuted : G.text }]}
          accessibilityLabel={yer}
        />
      </View>
      {sag}
      {sifre ? (
        <Pressable
          onPress={() => {
            setGoster(!goster);
            oturumBaslat();
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={goster ? 'Şifreyi gizle' : 'Şifreyi göster'}>
          <Ikon ad={goster ? 'gozKapali' : 'goz'} boyut={20} renk={G.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function SosyalDugme({ saglayici, mesgul, onPress, yuvarlak }: { saglayici: Saglayici; mesgul: boolean; onPress: () => void; yuvarlak?: boolean }) {
  const apple = saglayici === 'apple';
  const etiket = apple ? 'Apple ile devam et' : 'Google ile devam et';
  if (yuvarlak) {
    return (
      <Pressable
        onPress={onPress}
        disabled={mesgul}
        accessibilityRole="button"
        accessibilityLabel={etiket}
        style={({ pressed }) => [styles.yuvarlak, mesgul && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
        {apple ? <AppleLogo boyut={21} renk="#F5F5F5" /> : <GoogleG boyut={20} />}
      </Pressable>
    );
  }
  // Apple: beyaz zemin, siyah yazı. Google: koyu zemin, ince kenarlık.
  return (
    <Pressable
      onPress={onPress}
      disabled={mesgul}
      accessibilityRole="button"
      accessibilityLabel={etiket}
      style={({ pressed }) => [styles.sosyal, apple ? { backgroundColor: '#F5F5F5' } : { backgroundColor: G.surface, borderWidth: 1, borderColor: '#2E2E2E' }, mesgul && { opacity: 0.5 }, pressed && { opacity: 0.85, transform: [{ scale: 0.985 }] }]}>
      {apple ? <AppleLogo boyut={21} renk="#111111" /> : <GoogleG boyut={20} />}
      <Text style={[styles.sosyalYazi, { color: apple ? '#111111' : G.text }]}>{etiket}</Text>
    </Pressable>
  );
}

export default function Giris() {
  const c = G;
  const insets = useSafeAreaInsets();
  // Arka plan boyutu klavye açılınca değişmesin (Android'de pencere küçülünce yeniden çizim titremesi yapıyordu).
  const { width, height } = useState(() => Dimensions.get('window'))[0];
  const [epostaAcik, setEpostaAcik] = useState(false);
  const router = useRouter();
  const { girisYap, epostaGiris, kayitOl } = useOturum();

  const [mod, setMod] = useState<Mod>('giris');
  const [eposta, setEposta] = useState('');
  const [sifre, setSifre] = useState('');
  const [kadi, setKadi] = useState('');
  const [kod, setKod] = useState('');
  const [mesaj, setMesaj] = useState<{ yazi: string; iyi?: boolean } | null>(null);
  const [mesgul, setMesgul] = useState(false);

  // Giriş animasyonu (JS sürücüsü: Android'de native-driver sorunlarından kaçınmak için)
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [anim]);

  const modDegis = (m: Mod) => {
    setMod(m);
    setMesaj(null);
    setKod('');
  };

  const epostaGecerli = /^\S+@\S+\.\S+$/.test(eposta.trim());
  const kadiGecerli = /^[A-Za-z0-9._]{3,30}$/.test(kadi.trim());
  // Kullanıcı adı yazılırken (yarım saniye bekleyip) müsait mi diye sorulur.
  const [kadiDurum, setKadiDurum] = useState<{ ad: string; musait: boolean | null } | null>(null);
  useEffect(() => {
    const ad = kadi.trim();
    if (mod !== 'kayit' || !/^[A-Za-z0-9._]{3,30}$/.test(ad)) return;
    let iptal = false;
    const t = setTimeout(() => {
      kullaniciAdiMusait(ad).then((m) => {
        if (!iptal) setKadiDurum({ ad, musait: m });
      });
    }, 500);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [kadi, mod]);
  const kadiMusait = kadiDurum && kadiDurum.ad === kadi.trim() ? kadiDurum.musait : null;
  const girisGecerli = epostaGecerli && sifre.length >= 6 && (mod !== 'kayit' || (kadiGecerli && kadiMusait !== false));

  // Doğrulama kodu ekranına geç; 60 sn boyunca "tekrar gönder" kapalı.
  const [bekle, setBekle] = useState(0);
  useEffect(() => {
    if (bekle <= 0) return;
    const t = setTimeout(() => setBekle((b) => b - 1), 1000);
    return () => clearTimeout(t);
  }, [bekle]);
  const dogrulamayaGec = (yazi: string) => {
    setMod('dogrula');
    setKod('');
    setBekle(60);
    setMesaj({ yazi, iyi: true });
  };

  const gonder = async () => {
    if (!girisGecerli || mesgul) return;
    setMesgul(true);
    setMesaj(null);
    const hata = mod === 'kayit' ? await kayitOl(eposta, sifre, kadi) : await epostaGiris(eposta, sifre);
    setMesgul(false);
    if (hata === DOGRULAMA_GEREKLI) {
      dogrulamayaGec('E-postana bir doğrulama kodu gönderdik. Kodu gir.');
      return;
    }
    if (hata) {
      if (/not confirmed/i.test(hata)) {
        // E-posta henüz doğrulanmamış: yeni kod gönder ve kod ekranına geç.
        await kayitKoduTekrar(eposta);
        dogrulamayaGec('E-postan henüz doğrulanmamış. Sana yeni bir kod gönderdik.');
        return;
      }
      const sade = /invalid login/i.test(hata)
        ? 'E-posta ya da şifre hatalı.'
        : /already registered|already been registered/i.test(hata)
          ? 'Bu e-posta ile zaten bir hesap var. Giriş yap ya da şifreni sıfırla.'
          : /rate limit|too many/i.test(hata)
            ? 'Çok sık denedin. Birkaç dakika sonra tekrar dene.'
            : /duplicate|username/i.test(hata)
              ? 'Bu kullanıcı adı alınmış.'
              : hata;
      setMesaj({ yazi: sade });
    }
  };

  const dogrula = async () => {
    setMesgul(true);
    setMesaj(null);
    const hata = await kayitKoduDogrula(eposta, kod);
    setMesgul(false);
    if (hata) setMesaj({ yazi: hata });
  };
  const kodTekrar = async () => {
    if (bekle > 0 || mesgul) return;
    setMesgul(true);
    setMesaj(null);
    const hata = await kayitKoduTekrar(eposta);
    setMesgul(false);
    if (hata) return setMesaj({ yazi: hata });
    setBekle(60);
    setMesaj({ yazi: 'Yeni kod gönderildi. Gelmediyse spam klasörüne de bak.', iyi: true });
  };

  const sosyal = async (s: Saglayici) => {
    if (mesgul) return;
    setMesgul(true);
    setMesaj(null);
    const hata = await saglayiciyaGiris(s);
    setMesgul(false);
    if (hata) setMesaj({ yazi: hata });
  };

  const kodGonder = async () => {
    setMesgul(true);
    setMesaj(null);
    const hata = await sifirlamaKoduGonder(eposta);
    setMesgul(false);
    if (hata) return setMesaj({ yazi: hata });
    setMod('sifre-kod');
    setMesaj({ yazi: 'E-postana bir kod gönderdik. Kodu ve yeni şifreni gir.', iyi: true });
  };
  const sifreBitir = async () => {
    setMesgul(true);
    setMesaj(null);
    const hata = await sifreyiYenile(eposta, kod, sifre);
    setMesgul(false);
    if (hata) setMesaj({ yazi: hata });
  };

  const kayitMi = mod === 'kayit';
  const sifreMod = mod === 'sifre-eposta' || mod === 'sifre-kod';
  const formGorunur = epostaAcik || sifreMod || mod === 'dogrula';
  const sirali: Saglayici[] = Platform.OS === 'ios' ? ['apple', 'google'] : ['google', 'apple'];
  const giris = { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] };

  const veya = (
    <View style={styles.ayirac}>
      <View style={[styles.cizgi, { backgroundColor: '#2A2A2A' }]} />
      <Text style={[styles.ayiracYazi, { color: '#7A7A7A' }]}>veya</Text>
      <View style={[styles.cizgi, { backgroundColor: '#2A2A2A' }]} />
    </View>
  );
  const yasal = (onEk: string) => (
    <Text style={[styles.yasal, { color: '#7E7E7E' }]}>
      {onEk} 18 yaşında ya da daha büyük olduğunu onaylar,{' '}
      <Text style={{ color: '#BDBDBD', fontWeight: '600' }} onPress={() => router.push('/yasal/kosullar' as Href)} accessibilityRole="link">Kullanım Koşulları</Text>
      {'’nı ve '}
      <Text style={{ color: '#BDBDBD', fontWeight: '600' }} onPress={() => router.push('/yasal/gizlilik' as Href)} accessibilityRole="link">Gizlilik Politikası</Text>
      {'’nı kabul edersin.'}
    </Text>
  );
  const geriDon = () => {
    setEpostaAcik(false);
    modDegis('giris');
  };
  const baslik = mod === 'dogrula'
    ? { b: 'E-postanı doğrula', a: `${eposta.trim()} adresine bir kod gönderdik. Kodu girince hesabın hazır olur.` }
    : sifreMod
      ? { b: 'Şifreni yenile', a: mod === 'sifre-eposta' ? 'Hesabına bağlı e-postayı gir, sana bir kod gönderelim.' : 'E-postana gelen kodu ve yeni şifreni gir.' }
      : kayitMi
        ? { b: 'Aramıza katıl', a: 'Bir dakikada hesabını aç, ilk sürüşünü bul.' }
        : { b: 'Tekrar hoş geldin', a: 'E-postan ve şifrenle devam et.' };

  // ── Form ekranları (e-posta ile giriş / kayıt, doğrulama, şifre yenileme) ──
  if (supabase && formGorunur) {
    return (
      <KeyboardAvoidingView behavior="padding" style={[styles.kap, { backgroundColor: G.bg }]}>
        <StatusBar style="light" />
        <Arkaplan en={width} boy={height + insets.top} sonuk />
        <ScrollView contentContainerStyle={[styles.formIcerik, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.formUst}>
            <Pressable onPress={geriDon} hitSlop={10} accessibilityRole="button" accessibilityLabel="Geri" style={styles.formGeri}>
              <Ikon ad="geriOk" boyut={28} renk={G.text} />
            </Pressable>
            <RoteriLogo yukseklik={24} renk={G.text} isaret={G.primary} />
            <View style={styles.formGeri} />
          </View>
          <Animated.View style={giris}>
            <Text style={[styles.formBaslik, { color: G.text }]} accessibilityRole="header">{baslik.b}</Text>
            <Text style={[styles.formAlt, { color: '#A5A5A5' }]}>{baslik.a}</Text>
            <View style={styles.form}>
              {mod === 'dogrula' ? (
                <>
                  <Alan ikon="kilit" yer="Doğrulama kodu" deger={kod} degis={(t) => setKod(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={8} textContentType="oneTimeCode" autoComplete="sms-otp" />
                  {mesaj ? <Mesaj m={mesaj} /> : null}
                  <Birincil etiket="Doğrula" mesgul={mesgul} pasif={kod.trim().length < 6} onPress={dogrula} />
                  <Pressable onPress={kodTekrar} disabled={bekle > 0 || mesgul} accessibilityRole="button" style={styles.baglanti}>
                    <Text style={[styles.baglantiYazi, { color: bekle > 0 ? G.textMuted : G.primary }]}>{bekle > 0 ? `Kodu tekrar gönder (${bekle})` : 'Kodu tekrar gönder'}</Text>
                  </Pressable>
                  <Pressable onPress={() => modDegis('giris')} accessibilityRole="button" style={styles.baglanti}>
                    <Text style={[styles.baglantiYazi, { color: G.textMuted }]}>Girişe geri dön</Text>
                  </Pressable>
                </>
              ) : sifreMod ? (
                <>
                  <Alan ikon="zarf" yer="E-posta" deger={eposta} degis={setEposta} keyboardType="email-address" autoCapitalize="none" editable={mod === 'sifre-eposta'} textContentType="username" autoComplete="email" />
                  {mod === 'sifre-kod' ? (
                    <>
                      <Alan ikon="kilit" yer="Doğrulama kodu" deger={kod} degis={(t) => setKod(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={8} textContentType="oneTimeCode" autoComplete="sms-otp" />
                      <Alan ikon="kilit" yer="Yeni şifre" deger={sifre} degis={setSifre} sifre autoCapitalize="none" textContentType="newPassword" autoComplete="new-password" passwordRules="minlength: 6;" />
                      <Text style={[styles.ipucu, { color: G.textMuted }]}>En az 6 karakter</Text>
                    </>
                  ) : null}
                  {mesaj ? <Mesaj m={mesaj} /> : null}
                  {mod === 'sifre-eposta' ? (
                    <Birincil etiket="Kod gönder" mesgul={mesgul} pasif={!epostaGecerli} onPress={kodGonder} />
                  ) : (
                    <Birincil etiket="Şifreyi yenile" mesgul={mesgul} pasif={kod.trim().length < 6 || sifre.length < 6} onPress={sifreBitir} />
                  )}
                  <Pressable onPress={() => modDegis('giris')} accessibilityRole="button" style={styles.baglanti}>
                    <Text style={[styles.baglantiYazi, { color: G.textMuted }]}>Girişe geri dön</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <View style={styles.sekmeler} accessibilityRole="tablist">
                    {(['giris', 'kayit'] as const).map((m) => {
                      const secili = mod === m;
                      return (
                        <Pressable key={m} onPress={() => modDegis(m)} accessibilityRole="tab" accessibilityState={{ selected: secili }} style={[styles.sekme, secili && { backgroundColor: G.surfaceAlt }]}>
                          <Text style={[styles.sekmeYazi, { color: secili ? G.text : G.textMuted }]}>{m === 'giris' ? 'Giriş yap' : 'Kayıt ol'}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {kayitMi ? (
                    <>
                      <Alan
                        ikon="kisi"
                        yer="Kullanıcı adı"
                        deger={kadi}
                        degis={setKadi}
                        autoCapitalize="none"
                        maxLength={30}
                        sag={kadiGecerli && kadiMusait === true ? <Ikon ad="tikDaire" dolu boyut={20} renk={G.success} /> : null}
                      />
                      {kadi.length > 0 && !kadiGecerli ? (
                        <Text style={[styles.ipucu, { color: G.danger }]}>3–30 karakter; harf, rakam, nokta ve alt çizgi kullanabilirsin.</Text>
                      ) : kadiGecerli && kadiMusait === true ? (
                        <View style={styles.ipucuSatir}>
                          <Ikon ad="tik" boyut={14} renk={G.success} />
                          <Text style={[styles.ipucu, { color: G.success, fontWeight: '600' }]}>Kullanılabilir</Text>
                        </View>
                      ) : kadiGecerli && kadiMusait === false ? (
                        <Text style={[styles.ipucu, { color: G.danger }]}>Bu kullanıcı adı alınmış. Başka bir tane dene.</Text>
                      ) : null}
                    </>
                  ) : null}
                  <Alan ikon="zarf" yer="E-posta" deger={eposta} degis={setEposta} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
                  <Alan ikon="kilit" yer="Şifre" deger={sifre} degis={setSifre} sifre autoCapitalize="none" autoComplete={kayitMi ? 'new-password' : 'current-password'} textContentType={kayitMi ? 'newPassword' : 'password'} passwordRules={kayitMi ? 'minlength: 6;' : undefined} returnKeyType="go" onSubmitEditing={gonder} />
                  {kayitMi ? (
                    <Text style={[styles.ipucu, { color: G.textMuted }]}>En az 6 karakter · kullanıcı adında harf, rakam, nokta ve alt çizgi</Text>
                  ) : (
                    <Pressable onPress={() => modDegis('sifre-eposta')} accessibilityRole="button" style={styles.sifreUnuttum}>
                      <Text style={[styles.baglantiYazi, { color: G.primary }]}>Şifremi unuttum</Text>
                    </Pressable>
                  )}
                  {mesaj ? <Mesaj m={mesaj} /> : null}
                  <Birincil etiket={kayitMi ? 'Hesabı oluştur' : 'Giriş yap'} mesgul={mesgul} pasif={!girisGecerli} onPress={gonder} />
                  {kayitMi ? (
                    yasal('Kayıt olarak')
                  ) : (
                    <>
                      {veya}
                      <View style={styles.yuvarlaklar}>
                        {sirali.map((s) => (
                          <SosyalDugme key={s} saglayici={s} mesgul={mesgul} onPress={() => sosyal(s)} yuvarlak />
                        ))}
                      </View>
                    </>
                  )}
                </>
              )}
              <Text style={styles.surum}>{FORM_SURUMU}</Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Karşılama: büyük logo, başlık, Apple / Google / E-posta ──
  return (
    <View style={[styles.kap, { backgroundColor: G.bg }]}>
      <StatusBar style="light" />
      <Arkaplan en={width} boy={height + insets.top} />
      <View style={[styles.logo, { top: insets.top + 106 }]}>
        <RoteriLogo yukseklik={42} renk={G.text} isaret={G.primary} />
      </View>
      <Animated.View style={[styles.karsilama, { paddingBottom: insets.bottom + 34 }, giris]}>
        <View style={styles.yazilar}>
          <Text style={[styles.slogan, { color: G.text }]} accessibilityRole="header">
            Yolda yalnız{'\n'}değilsin<Text style={{ color: G.primary }}>.</Text>
          </Text>
          <Text style={[styles.sloganAlt, { color: '#A5A5A5' }]}>Sürüş arkadaşı bul, yoldaki uyarıları paylaş, birlikte sür.</Text>
        </View>
        {!supabase ? (
          <View style={{ gap: 12 }}>
            <Text style={[styles.yasal, { color: G.textMuted }]}>Henüz bir hesaba bağlı değilsin. Uygulamayı örnek verilerle gezebilirsin.</Text>
            <Birincil etiket="Demo kullanıcı ile gir" mesgul={false} pasif={false} onPress={girisYap} />
          </View>
        ) : (
          <View style={styles.dugmeler}>
            {sirali.map((s) => (
              <SosyalDugme key={s} saglayici={s} mesgul={mesgul} onPress={() => sosyal(s)} />
            ))}
            {mesaj ? <Mesaj m={mesaj} /> : null}
            <Pressable
              onPress={() => {
                setMesaj(null);
                setEpostaAcik(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="E-posta ile devam et"
              style={({ pressed }) => [styles.eposta, pressed && { opacity: 0.7 }]}>
              <Ikon ad="zarf" boyut={19} renk="#D5D5D5" />
              <Text style={styles.epostaYazi}>E-posta ile devam et</Text>
            </Pressable>
            {yasal('Devam ederek')}
          </View>
        )}
      </Animated.View>
    </View>
  );
}

function Mesaj({ m }: { m: { yazi: string; iyi?: boolean } }) {
  const c = G;
  const renk = m.iyi ? c.success : c.danger;
  return (
    <View style={[styles.mesaj, { backgroundColor: `${renk}1A` }]} accessibilityRole="alert">
      <Ikon ad={m.iyi ? 'tik' : 'uyari'} boyut={16} renk={renk} />
      <Text style={[styles.mesajYazi, { color: c.text }]}>{m.yazi}</Text>
    </View>
  );
}

function Birincil({ etiket, mesgul, pasif, onPress }: { etiket: string; mesgul: boolean; pasif: boolean; onPress: () => void }) {
  const c = G;
  const kapali = pasif || mesgul;
  return (
    <Pressable
      onPress={onPress}
      disabled={kapali}
      accessibilityRole="button"
      accessibilityState={{ disabled: kapali, busy: mesgul }}
      style={({ pressed }) => [styles.birincil, { backgroundColor: pasif ? '#262626' : c.primary }, pressed && { opacity: 0.85 }]}>
      {mesgul ? <ActivityIndicator color={c.onPrimary} /> : <Text style={[styles.birincilYazi, { color: pasif ? '#6A6A6A' : c.onPrimary }]}>{etiket}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kap: { flex: 1 },
  logo: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  karsilama: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 20 },
  yazilar: { paddingHorizontal: 6, marginBottom: 64 },
  slogan: { fontSize: 40, lineHeight: 43, fontWeight: '800', letterSpacing: -1.2 },
  sloganAlt: { fontSize: 15.5, lineHeight: 23, marginTop: 12, maxWidth: 300 },
  dugmeler: { gap: 10 },
  sosyal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 27 },
  sosyalYazi: { fontSize: 16, fontWeight: '700' },
  eposta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 44 },
  epostaYazi: { fontSize: 15, fontWeight: '600', color: '#D5D5D5' },
  yasal: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 2 },
  formIcerik: { flexGrow: 1 },
  formUst: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 8, paddingRight: 14 },
  formGeri: { width: 36, height: 44, justifyContent: 'center' },
  formBaslik: { fontSize: 31, fontWeight: '800', letterSpacing: -0.8, paddingHorizontal: 24, marginTop: 34 },
  formAlt: { fontSize: 15, lineHeight: 21, marginTop: 6, paddingHorizontal: 24 },
  form: { paddingHorizontal: 20, paddingTop: 26, gap: 10 },
  sekmeler: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: '#1C1C1C', borderWidth: 1, borderColor: '#2A2A2A', marginBottom: 6 },
  sekme: { flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sekmeYazi: { fontSize: 15, fontWeight: '700' },
  alan: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 60, borderRadius: 16, borderWidth: 1, borderColor: G.border, backgroundColor: G.alan, paddingHorizontal: 16 },
  alanIc: { flex: 1, justifyContent: 'center' },
  alanEtiket: { position: 'absolute', top: 2, left: 0, fontSize: 11.5, fontWeight: '600' },
  girdi: { fontSize: 15.5, height: 44, padding: 0, paddingTop: 14 },
  ipucu: { fontSize: 12.5, lineHeight: 18, marginTop: -4, marginHorizontal: 6 },
  ipucuSatir: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -4, marginHorizontal: 6 },
  sifreUnuttum: { alignSelf: 'flex-end', marginTop: -2, marginBottom: 6, paddingHorizontal: 4, paddingVertical: 2 },
  baglanti: { alignSelf: 'center', paddingVertical: 8 },
  baglantiYazi: { fontSize: 13.5, fontWeight: '700' },
  ayirac: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, marginHorizontal: 10 },
  cizgi: { flex: 1, height: 1 },
  ayiracYazi: { fontSize: 13 },
  yuvarlaklar: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 6 },
  yuvarlak: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#1C1C1C', borderWidth: 1, borderColor: '#2E2E2E', alignItems: 'center', justifyContent: 'center' },
  mesaj: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 14, padding: 12 },
  mesajYazi: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  surum: { fontSize: 10.5, textAlign: 'center', color: '#5A5A5A', marginTop: 10 },
  birincil: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  birincilYazi: { fontSize: 16.5, fontWeight: '800' },
});
