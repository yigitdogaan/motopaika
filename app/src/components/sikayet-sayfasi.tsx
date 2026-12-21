import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AltSayfa } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import type { SikayetNedeni } from '@/lib/moderasyon/sikayet-nedenleri';
import { useTheme } from '@/theme';

type Sonuc = 'tamam' | 'zaten' | 'hata';

type Props = {
  gorunur: boolean;
  /** Örn. "Gönderiyi şikâyet et" */
  baslik: string;
  nedenler: SikayetNedeni[];
  onGonder: (neden: string, not: string) => Promise<Sonuc>;
  /** Verilirse "Bu sürücüyü de engelle" kutusu çıkar; şikâyet gidince uygulanır. */
  engelle?: { ad: string; uygula: () => Promise<boolean> };
  /** Kapanırken şikâyet gönderildiyse true ile çağrılır (örn. gönderi detayından geri dönmek için). */
  onKapat: (gonderildi: boolean) => void;
};

const NOT_SINIRI = 300;
/** Önce gösterilen nedenler; kalanlar "+ N neden daha" ile açılır. */
const ONCE = ['spam', 'hakaret', 'taciz', 'dolandiricilik', 'tehlike', 'kisisel', 'sahte'];
const ILK_ADET = 5;

/** Alttan açılan şikâyet sayfası: açıklamalı nedenler, isteğe bağlı not, “Bu sürücüyü de engelle” ve kırmızı düğme. */
export function SikayetSayfasi({ gorunur, baslik, nedenler, onGonder, engelle, onKapat }: Props) {
  const c = useTheme();
  const [secili, setSecili] = useState<string | null>(null);
  const [not, setNot] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);
  const [sonuc, setSonuc] = useState<Sonuc | null>(null);
  const [engelSec, setEngelSec] = useState(false);
  const [engellendi, setEngellendi] = useState(false);
  const [hepsi, setHepsi] = useState(false);

  useEffect(() => {
    if (gorunur) {
      setSecili(null);
      setNot('');
      setSonuc(null);
      setEngelSec(false);
      setEngellendi(false);
      setYukleniyor(false);
      setHepsi(false);
    }
  }, [gorunur]);

  const sirali = [...nedenler].sort((a, b) => {
    const ia = ONCE.indexOf(a.id);
    const ib = ONCE.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const gorunen = hepsi ? sirali : sirali.slice(0, ILK_ADET);
  const kalan = sirali.length - gorunen.length;

  const gonder = async () => {
    if (!secili || yukleniyor) return;
    setYukleniyor(true);
    const r = await onGonder(nedenler.find((x) => x.id === secili)?.baslik ?? secili, not.trim());
    if ((r === 'tamam' || r === 'zaten') && engelle && engelSec) setEngellendi(await engelle.uygula());
    setYukleniyor(false);
    setSonuc(r);
  };

  const bitti = sonuc === 'tamam' || sonuc === 'zaten';
  const kapat = () => onKapat(bitti);

  if (bitti) {
    return (
      <AltSayfa gorunur={gorunur} onKapat={kapat} kaydir={false} altBilgi={<Dugme etiket="Tamam" boy="buyuk" onPress={kapat} />}>
        <View style={styles.sonuc}>
          <View style={[styles.sonucIkon, { backgroundColor: `${c.primary}1F` }]}>
            <Ikon ad="tikDaire" dolu boyut={30} renk={c.primary} />
          </View>
          <Text style={[styles.sonucBaslik, { color: c.text }]}>{sonuc === 'zaten' ? 'Zaten bildirmiştin' : 'Teşekkürler'}</Text>
          <Text style={[styles.sonucMetin, { color: c.textMuted }]}>
            {sonuc === 'zaten'
              ? 'Bu şikâyetini daha önce aldık; ekibimiz inceliyor.'
              : 'Şikâyetin yönetim ekibine ulaştı. Topluluk kurallarına göre inceleyeceğiz; gerekirse sana bildirim gelir.'}
          </Text>
          {engellendi && engelle ? <Text style={[styles.sonucMetin, { color: c.text, marginTop: 8 }]}>{`${engelle.ad} engellendi.`}</Text> : null}
        </View>
      </AltSayfa>
    );
  }

  return (
    <AltSayfa
      gorunur={gorunur}
      onKapat={kapat}
      baslik={baslik}
      kapatSimgesi
      altBilgi={
        <View style={{ gap: 12 }}>
          {engelle ? (
            <Pressable onPress={() => setEngelSec((e) => !e)} accessibilityRole="checkbox" accessibilityState={{ checked: engelSec }} style={styles.kutuSatir}>
              <View style={[styles.kutucuk, engelSec ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: c.textMuted }]}>
                {engelSec ? <Ikon ad="tik" boyut={15} renk="#111111" /> : null}
              </View>
              <Text style={[styles.kutuYazi, { color: c.text }]}>Bu sürücüyü de engelle</Text>
            </Pressable>
          ) : null}
          {sonuc === 'hata' ? <Text style={[styles.hata, { color: c.kirmizi }]}>Gönderilemedi. İnternet bağlantını kontrol edip tekrar dene.</Text> : null}
          <Dugme etiket="Şikâyet et" tur="kirmizi" boy="buyuk" pasif={!secili} yukleniyor={yukleniyor} onPress={gonder} />
        </View>
      }>
      <Text style={[styles.alt, { color: c.textMuted }]}>Neden şikâyet ediyorsun? Şikâyetin yönetim ekibine gider; kimin bildirdiği gösterilmez.</Text>
      <View style={[styles.liste, { backgroundColor: c.kartIc }]}>
        {gorunen.map((n, i) => {
          const on = secili === n.id;
          return (
            <Pressable
              key={n.id}
              onPress={() => setSecili(on ? null : n.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.neden, i > 0 && { borderTopWidth: 1, borderTopColor: c.surfaceAlt }]}>
              <View style={[styles.radyo, { borderColor: on ? c.kirmizi : '#6A6A6A' }]}>{on ? <View style={[styles.radyoIc, { backgroundColor: c.kirmizi }]} /> : null}</View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.nedenBaslik, { color: c.text }]}>{n.baslik}</Text>
                <Text style={[styles.nedenAciklama, { color: c.textMuted }]}>{n.aciklama}</Text>
              </View>
            </Pressable>
          );
        })}
        {kalan > 0 ? (
          <Pressable onPress={() => setHepsi(true)} accessibilityRole="button" style={[styles.daha, { borderTopColor: c.surfaceAlt }]}>
            <Text style={[styles.dahaYazi, { color: c.textMuted }]}>{`+ ${kalan} neden daha`}</Text>
          </Pressable>
        ) : null}
      </View>
      <TextInput
        value={not}
        onChangeText={(t) => setNot(t.slice(0, NOT_SINIRI))}
        placeholder="Kısaca açıkla (isteğe bağlı)"
        placeholderTextColor="#7A7A7A"
        multiline
        maxLength={NOT_SINIRI}
        style={[styles.not, { color: c.text, backgroundColor: c.kartIc }]}
      />
    </AltSayfa>
  );
}

const styles = StyleSheet.create({
  alt: { fontSize: 13.5, lineHeight: 19, marginBottom: 12 },
  liste: { borderRadius: 16, overflow: 'hidden' },
  neden: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  radyo: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  radyoIc: { width: 10, height: 10, borderRadius: 5 },
  nedenBaslik: { fontSize: 15, fontWeight: '700' },
  nedenAciklama: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  daha: { paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1 },
  dahaYazi: { fontSize: 13, fontWeight: '700' },
  not: { minHeight: 50, maxHeight: 110, borderRadius: 14, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, fontSize: 15, marginTop: 12, textAlignVertical: 'top' },
  kutuSatir: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kutucuk: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  kutuYazi: { fontSize: 15, fontWeight: '600' },
  hata: { fontSize: 13, textAlign: 'center' },
  sonuc: { alignItems: 'center', paddingTop: 8, paddingHorizontal: 10 },
  sonucIkon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  sonucBaslik: { fontSize: 19, fontWeight: '800' },
  sonucMetin: { fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginTop: 6 },
});
