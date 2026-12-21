import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { YolcuIsareti } from '@/components/yolcu-isareti';
import { kategoriRenkleri } from '@/demo/akis';
import { radius, spacing, useTheme } from '@/theme';

export type HaritaTuru = 'uyari' | 'yolcu' | 'surus';

const TURLER: { id: HaritaTuru; ad: string; aciklama: string }[] = [
  { id: 'uyari', ad: 'Uyarı', aciklama: 'Polis, kaza, yol çalışması' },
  { id: 'yolcu', ad: 'Yolcu', aciklama: 'Artçı arayanlar ve artçı olmak isteyenler' },
  { id: 'surus', ad: 'Sürüş', aciklama: 'Birlikte sürüş buluşmaları' },
];

/** Üst başlıktaki filtre düğmesi: seçili tür varsa vurgulanır ve sayıyı gösterir. */
export function HaritaFiltreDugmesi({ secili, onPress }: { secili: number; onPress: () => void }) {
  const c = useTheme();
  const aktif = secili > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={aktif ? `Harita filtresi, ${secili} tür seçili` : 'Harita filtresi'}
      style={[styles.dugme, { backgroundColor: c.surface, borderColor: aktif ? c.primary : c.border }]}>
      <Ikon ad="filtre" boyut={20} renk={aktif ? c.primary : c.text} />
      {aktif ? (
        <View style={[styles.rozet, { backgroundColor: c.primary }]}>
          <Text style={[styles.rozetYazi, { color: c.onPrimary }]}>{secili}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function TurSimgesi({ tur, renk }: { tur: HaritaTuru; renk: string }) {
  if (tur === 'yolcu') return <YolcuIsareti tur="al" boyut={22} renk={renk} />;
  return <Ikon ad={tur === 'uyari' ? 'uyari' : 'motor'} boyut={21} renk={renk} />;
}

/** Ortada açılan filtre penceresi. Hiçbir tür seçili değilse haritada hepsi görünür. */
export function HaritaFiltrePopup({
  gorunur,
  secili,
  adetler,
  onDegistir,
  onTemizle,
  onKapat,
}: {
  gorunur: boolean;
  secili: HaritaTuru[];
  /** Her türden haritada şu an kaç pin olduğu (filtreden bağımsız). */
  adetler: Record<HaritaTuru, number>;
  onDegistir: (t: HaritaTuru) => void;
  onTemizle: () => void;
  onKapat: () => void;
}) {
  const c = useTheme();
  return (
    <Modal visible={gorunur} transparent animationType="fade" onRequestClose={onKapat}>
      <Pressable style={styles.perde} onPress={onKapat}>
        <Pressable style={[styles.kutu, { backgroundColor: c.surface, borderColor: c.border }]} onPress={() => {}}>
          <Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">
            Haritada göster
          </Text>
          <Text style={[styles.alt, { color: c.textMuted }]}>
            {secili.length ? 'Yalnızca seçtiklerin görünür.' : 'Şu an hepsi görünüyor. Dilediğini seçip daralt.'}
          </Text>
          <View style={styles.liste}>
            {TURLER.map((t) => {
              const renk = kategoriRenkleri[t.id];
              const acik = secili.includes(t.id);
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onDegistir(t.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: acik }}
                  accessibilityLabel={`${t.ad}, ${adetler[t.id]} pin`}
                  style={[styles.satir, { borderColor: acik ? renk : c.border, backgroundColor: acik ? `${renk}1F` : 'transparent' }]}>
                  <View style={[styles.simge, { backgroundColor: `${renk}26` }]}>
                    <TurSimgesi tur={t.id} renk={renk} />
                  </View>
                  <View style={styles.yazi}>
                    <Text style={[styles.ad, { color: c.text }]}>{t.ad}</Text>
                    <Text style={[styles.aciklama, { color: c.textMuted }]} numberOfLines={1}>
                      {t.aciklama}
                    </Text>
                  </View>
                  <Text style={[styles.adet, { color: acik ? renk : c.textMuted }]}>{adetler[t.id]}</Text>
                  <View style={[styles.kutucuk, { borderColor: acik ? renk : c.border, backgroundColor: acik ? renk : 'transparent' }]}>
                    {acik ? <Ikon ad="tik" boyut={13} renk="#0F0F10" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.butonlar}>
            <Pressable
              onPress={onTemizle}
              disabled={!secili.length}
              accessibilityRole="button"
              accessibilityLabel="Seçili filtreyi kaldır"
              style={[styles.buton, { borderColor: c.border, borderWidth: 1, opacity: secili.length ? 1 : 0.4 }]}>
              <Text style={[styles.butonYazi, { color: c.text }]}>Filtreyi kaldır</Text>
            </Pressable>
            <Pressable onPress={onKapat} accessibilityRole="button" style={[styles.buton, { backgroundColor: c.primary }]}>
              <Text style={[styles.butonYazi, { color: c.onPrimary }]}>Tamam</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dugme: { width: 42, height: 42, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  rozet: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  rozetYazi: { fontSize: 11, fontWeight: '700' },
  perde: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: spacing.xl },
  kutu: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, gap: spacing.sm },
  baslik: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  alt: { fontSize: 13.5, textAlign: 'center', marginBottom: spacing.sm },
  liste: { gap: spacing.sm },
  satir: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  simge: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  yazi: { flex: 1, gap: 1 },
  ad: { fontSize: 15.5, fontWeight: '800' },
  aciklama: { fontSize: 12.5 },
  adet: { fontSize: 14, fontWeight: '800' },
  kutucuk: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  butonlar: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  buton: { flex: 1, height: 46, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  butonYazi: { fontSize: 15, fontWeight: '800' },
});
