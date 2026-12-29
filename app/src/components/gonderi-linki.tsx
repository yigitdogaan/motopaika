import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AltSayfa, EtiketliAlan } from '@/components/ekran';
import { Ikon } from '@/components/ikon';
import { Dugme } from '@/components/yol-ui';
import { baglantiAc } from '@/lib/baglanti-ac';
import { LINK_AD_EN_COK, linkEngeli, linkOku, siteAdi, type GonderiLinki } from '@/lib/gonderi-link';
import { useTheme } from '@/theme';

/** Gönderi yazısının altındaki link düğmesi: verilen ad ve altında gerçek site adı (yanıltıcı ad fark edilsin). */
export function LinkDugmesi({ link, onKaldir, onPress, style }: { link: GonderiLinki; /** Verilirse sağda ✕ çıkar (gönderi yazarken). */ onKaldir?: () => void; /** Verilmezse link açılır. */ onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress ?? (() => baglantiAc(link.adres))}
      accessibilityRole="link"
      accessibilityLabel={`${link.ad}, ${siteAdi(link.adres)}`}
      style={({ pressed }) => [styles.dugme, { backgroundColor: `${c.primary}14`, borderColor: `${c.primary}59` }, pressed && { opacity: 0.75 }, style]}>
      <View style={[styles.simge, { backgroundColor: c.primary }]}>
        <Ikon ad="baglanti" boyut={19} renk={c.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
          {link.ad}
        </Text>
        <Text style={[styles.site, { color: c.textMuted }]} numberOfLines={1} ellipsizeMode="head">
          {siteAdi(link.adres)}
        </Text>
      </View>
      {onKaldir ? (
        <Pressable onPress={onKaldir} hitSlop={10} accessibilityRole="button" accessibilityLabel="Linki kaldır">
          <Ikon ad="kapat" boyut={18} renk={c.textMuted} />
        </Pressable>
      ) : (
        <Ikon ad="ileri" boyut={20} renk={c.primary} />
      )}
    </Pressable>
  );
}

/** Link ekleme ve düzenleme penceresi: adres, düğme adı ve canlı ön izleme. */
export function LinkFormu({ gorunur, ilk, onKapat, onEkle }: { gorunur: boolean; ilk: GonderiLinki | null; onKapat: () => void; onEkle: (l: GonderiLinki) => void }) {
  const c = useTheme();
  const [ham, setHam] = useState('');
  const [ad, setAd] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  // Her açılışta eldeki link yazılı gelir.
  const [acikti, setAcikti] = useState(false);
  if (gorunur !== acikti) {
    setAcikti(gorunur);
    if (gorunur) {
      setHam(ilk?.adres ?? '');
      setAd(ilk?.ad ?? '');
      setHata(null);
    }
  }
  const adres = linkOku(ham);
  const hazir = !!adres && !!ad.trim();
  const uyari = hata ?? (ham.trim().length > 5 && !adres ? 'Geçerli bir link yaz. Ör. roteri.app/etkinlik' : null);
  const ekle = () => {
    if (!adres || !ad.trim()) return;
    const l = { adres, ad: ad.trim() };
    const engel = linkEngeli(l);
    if (engel) setHata(engel);
    else onEkle(l);
  };
  return (
    <AltSayfa gorunur={gorunur} onKapat={onKapat} baslik={ilk ? 'Linki düzenle' : 'Link ekle'} kapatSimgesi altBilgi={<Dugme etiket={ilk ? 'Kaydet' : 'Ekle'} boy="buyuk" pasif={!hazir} onPress={ekle} />}>
      <View style={{ gap: 8 }}>
        <EtiketliAlan
          etiket="Link"
          value={ham}
          onChangeText={(t) => {
            setHam(t);
            setHata(null);
          }}
          placeholder="Ör. roteri.app/etkinlik"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={500}
          accessibilityLabel="Link"
          style={{ backgroundColor: c.kartIc }}
        />
        <EtiketliAlan
          etiket={`Düğmede yazacak ad · ${ad.length}/${LINK_AD_EN_COK}`}
          value={ad}
          onChangeText={(t) => {
            setAd(t.replace(/\n/g, ' '));
            setHata(null);
          }}
          placeholder="Ör. Etkinliğe katıl"
          maxLength={LINK_AD_EN_COK}
          accessibilityLabel="Düğmede yazacak ad"
          style={{ backgroundColor: c.kartIc }}
        />
        {uyari ? <Text style={[styles.uyari, { color: c.kirmizi }]}>{uyari}</Text> : null}
        <Text style={[styles.onizleme, { color: c.textMuted }]}>Böyle görünecek</Text>
        <LinkDugmesi link={{ adres: adres ?? 'https://site.com', ad: ad.trim() || 'Düğme adı' }} onPress={() => {}} style={{ marginTop: 0, opacity: hazir ? 1 : 0.45 }} />
      </View>
    </AltSayfa>
  );
}

const styles = StyleSheet.create({
  dugme: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 14, borderWidth: 1, paddingVertical: 9, paddingLeft: 10, paddingRight: 12, marginTop: 12 },
  simge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  ad: { fontSize: 15, fontWeight: '700' },
  site: { fontSize: 12.5, marginTop: 1 },
  uyari: { fontSize: 12.5, lineHeight: 17, marginHorizontal: 4 },
  onizleme: { fontSize: 12.5, fontWeight: '600', marginTop: 8, marginLeft: 4 },
});
