import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AltSayfa, EtiketliAlan } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { baglantiAc } from '@/lib/baglanti-ac';
import { cekilisGorseli, gunYazi, instagramAdi, sonKatilimYazi, useCekilis, type Cekilis } from '@/lib/cekilis';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

const SARTLAR = ['Reels’i beğendim', 'Reels’i kaydettim', 'Reels’e “Katıldım” yorumu yaptım'];
const YEREL_GORSEL = require('../../assets/images/cekilis.jpg');

/** Akıştaki + düğmesinin üstünde duran hediye düğmesi ve çekiliş penceresi. Yayında çekiliş yoksa hiçbir şey çizmez. */
export function CekilisDugmesi({ gorunur }: { /** Yalnız akış ekranında görünür; gizliyken durum korunur. */ gorunur: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const { cekilis, yenile, katil, ikinciHak } = useCekilis();
  const [acik, setAcik] = useState(false);
  const [kurallar, setKurallar] = useState(false);
  const [duzenle, setDuzenle] = useState(false);
  const [isaretli, setIsaretli] = useState([false, false, false]);
  const [ig, setIg] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  // Pencereden "Gönderi paylaş" ile çıkan üye akışa dönünce pencere kendiliğinden açılır.
  const gonderiBekliyor = useRef(false);

  useEffect(() => {
    if (!gorunur || !gonderiBekliyor.current) return;
    gonderiBekliyor.current = false;
    yenile()
      .then((d) => {
        if (d?.gonderi_var && d.hak < 2) setAcik(true);
      })
      .catch(() => {});
  }, [gorunur, yenile]);

  if (!cekilis) return null;

  const form = cekilis.acik && (!cekilis.katildi || duzenle);
  const ad = instagramAdi(ig);
  const hazir = !!ad && (duzenle || isaretli.every(Boolean));

  const ac = () => {
    hafifTitresim();
    setKurallar(false);
    setDuzenle(false);
    setHata(null);
    setAcik(true);
    yenile().catch(() => {});
  };
  const yap = async (is: () => Promise<string | null>) => {
    if (mesgul) return;
    setMesgul(true);
    setHata(null);
    const h = await is();
    setMesgul(false);
    setHata(h);
    if (!h) {
      hafifTitresim();
      setDuzenle(false);
    }
  };
  const gonderiyeGit = () => {
    gonderiBekliyor.current = true;
    setAcik(false);
    router.push('/yeni-gonderi' as Href);
  };

  const altBilgi = kurallar ? (
    <Dugme etiket="Geri dön" boy="buyuk" tur="koyu" onPress={() => setKurallar(false)} />
  ) : form ? (
    <Dugme etiket={duzenle ? 'Kaydet' : 'Çekilişe katıl'} boy="buyuk" pasif={!hazir} yukleniyor={mesgul} onPress={() => ad && yap(() => katil(ad))} />
  ) : cekilis.acik && cekilis.hak === 1 ? (
    <Dugme etiket="2. çekiliş hakkını al" ikon="hediye" boy="buyuk" pasif={!cekilis.gonderi_var} yukleniyor={mesgul} onPress={() => yap(ikinciHak)} />
  ) : (
    <Dugme etiket="Tamam" boy="buyuk" tur="koyu" onPress={() => setAcik(false)} />
  );

  return (
    <>
      {gorunur ? (
        <Pressable
          onPress={ac}
          accessibilityRole="button"
          accessibilityLabel={cekilis.katildi ? 'Çekiliş' : 'Çekilişe katıl'}
          style={({ pressed }) => [styles.dugme, { backgroundColor: c.kart, borderColor: c.primary }, pressed && { opacity: 0.8 }]}>
          <Ikon ad="hediye" boyut={25} renk={c.primary} />
          {cekilis.acik && !cekilis.katildi ? <View style={[styles.nokta, { backgroundColor: c.kirmizi, borderColor: c.bg }]} /> : null}
        </Pressable>
      ) : null}
      <AltSayfa gorunur={acik} onKapat={() => setAcik(false)} kapatSimgesi baslik={kurallar ? 'Çekiliş kuralları' : form && !duzenle ? 'Çekilişe katıl' : duzenle ? 'Instagram adını düzelt' : 'Çekiliş'} altBilgi={altBilgi}>
        <View style={{ gap: 12 }}>
          {cekilis.taslak ? <Text style={[styles.kucuk, styles.orta, { color: c.kirmizi, fontWeight: '700' }]}>Ön izleme: henüz yayında değil, yalnız yöneticiler görüyor.</Text> : null}
          {kurallar ? (
            <Text style={[styles.kural, { color: '#BDBDBD' }]}>{cekilis.kurallar}</Text>
          ) : form ? (
            <>
              {duzenle ? null : (
                <>
                  <Ust cekilis={cekilis} />
                  <Dugme etiket="Reels’i Instagram’da aç" ikon="oynat" tur="sariton" pasif={!cekilis.reels_url} onPress={() => cekilis.reels_url && baglantiAc(cekilis.reels_url)} />
                  <View style={[styles.kutu, { backgroundColor: c.kartIc }]}>
                    {SARTLAR.map((t, i) => (
                      <Pressable
                        key={t}
                        onPress={() => setIsaretli((o) => o.map((x, j) => (j === i ? !x : x)))}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isaretli[i] }}
                        accessibilityLabel={t}
                        style={styles.satir}>
                        <View style={[styles.kare, isaretli[i] ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: '#6A6A6A' }]}>{isaretli[i] ? <Ikon ad="tik" boyut={16} renk={c.onPrimary} /> : null}</View>
                        <Text style={[styles.yazi, { color: c.text }]}>{t}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
              <EtiketliAlan
                etiket="Instagram kullanıcı adın"
                value={ig}
                onChangeText={(t) => {
                  setIg(t);
                  setHata(null);
                }}
                placeholder="@kullaniciadi"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={80}
                accessibilityLabel="Instagram kullanıcı adın"
                style={{ backgroundColor: c.kartIc }}
              />
              {hata || (ig.trim() && !ad) ? <Text style={[styles.not, { color: c.kirmizi, fontWeight: '600' }]}>{hata ?? 'Yalnız harf, rakam, nokta ve alt çizgi kullanılabilir.'}</Text> : null}
              <Text style={[styles.not, { color: c.textMuted }]}>
                Kazanırsan şartlar Instagram’dan kontrol edilir.{' '}
                <Text onPress={() => setKurallar(true)} accessibilityRole="link" style={{ color: c.primary, fontWeight: '700' }}>
                  Çekiliş kuralları
                </Text>
              </Text>
            </>
          ) : (
            <>
              {cekilis.katildi ? <Haklarim cekilis={cekilis} onDuzenle={() => { setIg(cekilis.instagram ?? ''); setHata(null); setDuzenle(true); }} /> : (
                <>
                  <Ust cekilis={cekilis} />
                  <Text style={[styles.yazi, { color: c.text, marginHorizontal: 4 }]}>Katılım sona erdi.</Text>
                </>
              )}
              {cekilis.acik && cekilis.hak === 1 ? (
                <View style={[styles.kutu, { backgroundColor: c.kartIc, padding: 14, gap: 12 }]}>
                  <View>
                    <Text style={[styles.yazi, { color: c.text, fontWeight: '800' }]}>Şansını ikiye katla</Text>
                    <Text style={[styles.kucuk, { color: c.textMuted }]}>
                      {cekilis.gonderi_var ? 'Gönderini gördük. Aşağıdan 2. hakkını al.' : 'Roteri’de en az 20 karakterlik bir gönderi paylaş, sonra buraya dönüp 2. hakkını al.'}
                    </Text>
                  </View>
                  {cekilis.gonderi_var ? (
                    <View style={styles.tamam}>
                      <Ikon ad="tikDaire" dolu boyut={20} renk={c.success} />
                      <Text style={{ color: c.success, fontWeight: '700' }}>Gönderi paylaşıldı</Text>
                    </View>
                  ) : (
                    <Dugme etiket="Gönderi paylaş" ikon="arti" tur="sariton" onPress={gonderiyeGit} />
                  )}
                </View>
              ) : null}
              <Text onPress={() => setKurallar(true)} accessibilityRole="link" style={[styles.not, styles.orta, { color: c.primary, fontWeight: '700' }]}>
                Çekiliş kuralları
              </Text>
            </>
          )}
          {hata && !kurallar && !form ? <Text style={[styles.not, { color: c.kirmizi }]}>{hata}</Text> : null}
        </View>
      </AltSayfa>
    </>
  );
}

function Ust({ cekilis }: { cekilis: Cekilis }) {
  const c = useTheme();
  const adres = cekilis.gorsel_yolu ? cekilisGorseli(cekilis.gorsel_yolu) : null;
  return (
    <>
      <Image source={adres ? { uri: adres } : YEREL_GORSEL} style={styles.gorsel} contentFit="cover" accessibilityLabel={cekilis.baslik} />
      <View style={{ marginHorizontal: 4 }}>
        <Text style={[styles.buyuk, { color: c.text }]}>{cekilis.baslik}</Text>
        {cekilis.vurgu ? <Text style={[styles.kucuk, { color: c.primary, fontWeight: '700' }]}>{cekilis.vurgu}</Text> : null}
        <Text style={[styles.kucuk, { color: c.textMuted }]}>{`Son katılım ${sonKatilimYazi(cekilis.son_katilim)} · Sonuçlar ${gunYazi(cekilis.sonuc_gunu)}`}</Text>
      </View>
    </>
  );
}

function Haklarim({ cekilis, onDuzenle }: { cekilis: Cekilis; onDuzenle: () => void }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingTop: 4 }}>
      <View style={styles.haklar}>
        {[1, 2].map((n) => {
          const var_ = cekilis.hak >= n;
          return (
            <View key={n} style={[styles.hak, var_ ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: '#4A4A4A', borderStyle: 'dashed' }]}>
              <Ikon ad={var_ ? 'tik' : 'arti'} boyut={22} renk={var_ ? c.onPrimary : c.textMuted} />
              <Text style={{ color: var_ ? c.onPrimary : c.textMuted, fontWeight: '800', fontSize: 13 }}>{`${n}. hak`}</Text>
            </View>
          );
        })}
      </View>
      <Text style={[styles.durum, { color: c.text }]}>{cekilis.hak >= 2 ? '2 hakkın var, bol şans!' : 'Katıldın! 1 hakkın var'}</Text>
      <Text style={[styles.kucuk, styles.orta, { color: c.textMuted }]}>
        {`@${cekilis.instagram ?? ''} adıyla katıldın. `}
        {cekilis.acik ? (
          <Text onPress={onDuzenle} accessibilityRole="button" style={{ color: c.primary, fontWeight: '700' }}>
            Düzelt
          </Text>
        ) : null}
      </Text>
      <Text style={[styles.kucuk, styles.orta, { color: c.textMuted }]}>
        {`${cekilis.acik ? '' : 'Katılım sona erdi. '}Kazananları ${gunYazi(cekilis.sonuc_gunu)} günü Roteri’de açıklayacağız.`}
        {cekilis.acik && cekilis.hak >= 2 ? ' Gönderini silersen 2. hakkın düşer.' : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dugme: { width: 50, height: 50, borderRadius: 25, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  nokta: { position: 'absolute', top: -1, right: -1, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  gorsel: { width: '100%', aspectRatio: 2, borderRadius: 18 },
  buyuk: { fontSize: 18, fontWeight: '800' },
  kucuk: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  orta: { textAlign: 'center' },
  kutu: { borderRadius: 18, paddingVertical: 4 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 14 },
  kare: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  yazi: { fontSize: 15, fontWeight: '600' },
  not: { fontSize: 12.5, lineHeight: 17, marginHorizontal: 4 },
  kural: { fontSize: 14, lineHeight: 21, marginHorizontal: 4 },
  tamam: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  haklar: { flexDirection: 'row', gap: 12 },
  hak: { width: 104, height: 74, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center', gap: 4 },
  durum: { fontSize: 20, fontWeight: '800', marginTop: 14 },
});
