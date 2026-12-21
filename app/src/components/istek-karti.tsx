import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { KisiGrupEtiketi } from '@/components/grup-etiketi';
import { Ikon } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { Dugme } from '@/components/yol-ui';
import { kategoriRenkleri } from '@/demo/akis';
import type { AkisGonderisi } from '@/lib/akis';
import type { SahipIstek } from '@/lib/sohbet';
import { planliZamanYazi, zamanYazi } from '@/lib/zaman';
import { useTheme } from '@/theme';

export type GelenIstek = SahipIstek & { gonderi: AkisGonderisi };

/** Bir isteğin hangi buluşmaya geldiğini anlatan kısa yazı: "Barbaros · Bugün 19:00". */
export function bulusmaOzeti(g: AkisGonderisi): string {
  const yer = (g.konum || '').split(',')[0].trim();
  const zaman = g.surusTuru === 'planli' && g.baslangic ? planliZamanYazi(g.baslangic) : 'Şimdi';
  return [yer, zaman].filter(Boolean).join(' · ');
}

/** Mesajlar'daki gelen istek kartı: kim, hangi motorla, neye katılmak istiyor; doğrudan Reddet / Onayla. */
export function IstekKarti({
  i,
  mesgul,
  onYanit,
  onGonderi,
  onProfil,
  style,
}: {
  i: GelenIstek;
  mesgul?: boolean;
  onYanit: (kabul: boolean) => void;
  onGonderi: () => void;
  onProfil: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const g = i.gonderi;
  const yolcu = g.kategori === 'yolcu';
  const renk = yolcu ? kategoriRenkleri.yolcu : kategoriRenkleri.surus;
  const motor = (i.motorlar ?? '').split(',')[0].trim();
  const istek = yolcu ? (g.yolcuTuru === 'ol' ? 'İlanında seni artçı almak istiyor' : 'İlanına artçı olmak istiyor') : 'Sürüşüne katılmak istiyor';
  return (
    <View style={[styles.kart, { backgroundColor: c.kart }, style]}>
      <Pressable onPress={onProfil} accessibilityRole="button" accessibilityLabel={`${i.ad} profili`} style={styles.ust}>
        <Avatar name={i.ad} size={42} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.ad, { color: c.text, flexShrink: 1 }]} numberOfLines={1}>
              {i.ad}
            </Text>
            <KisiGrupEtiketi kullaniciId={i.kullaniciId} kucuk />
          </View>
          <Text style={[styles.motor, { color: c.textMuted }]} numberOfLines={1}>
            {motor || `@${i.kullaniciAdi}`}
          </Text>
        </View>
        {i.zaman ? <Text style={[styles.zaman, { color: c.textMuted }]}>{zamanYazi(i.zaman).replace(' önce', '')}</Text> : null}
      </Pressable>
      <Text style={[styles.metin, { color: c.text }]}>{istek}</Text>
      <Pressable onPress={onGonderi} accessibilityRole="button" accessibilityLabel="Buluşmayı aç" style={[styles.bulusma, { backgroundColor: c.kartIc }]}>
        {yolcu ? <YolcuIsareti tur={g.yolcuTuru === 'ol' ? 'ol' : 'al'} boyut={16} renk={renk} /> : <Ikon ad="motor" boyut={17} renk={renk} />}
        <Text style={[styles.bulusmaYazi, { color: c.text }]} numberOfLines={1}>
          {bulusmaOzeti(g)}
        </Text>
        <Ikon ad="ileri" boyut={15} renk={c.textMuted} />
      </Pressable>
      <View style={styles.dugmeler}>
        <Dugme etiket="Reddet" tur="koyu" pasif={mesgul} onPress={() => onYanit(false)} style={{ flex: 1 }} />
        <Dugme etiket="Onayla" ikon="tik" pasif={mesgul} onPress={() => onYanit(true)} style={{ flex: 1.4 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kart: { borderRadius: 20, padding: 14 },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  ad: { fontSize: 15.5, fontWeight: '700' },
  motor: { fontSize: 12.5, marginTop: 1 },
  zaman: { fontSize: 12, alignSelf: 'flex-start', marginTop: 2 },
  metin: { fontSize: 14.5, marginTop: 11 },
  bulusma: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 12, paddingHorizontal: 11, marginTop: 9 },
  bulusmaYazi: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  dugmeler: { flexDirection: 'row', gap: 8, marginTop: 12 },
});
