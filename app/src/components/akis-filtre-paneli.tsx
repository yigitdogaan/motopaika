import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AltSayfa } from '@/components/ekran';
import { Dugme, Hap, Secmeli } from '@/components/yol-ui';
import { MESAFELER, VARSAYILAN_FILTRE, ZAMANLAR, type FiltreSecimi, type Kapsam, type Siralama } from '@/lib/akis-filtre';
import { useTheme } from '@/theme';

type Props = {
  gorunur: boolean;
  onKapat: () => void;
  secim: FiltreSecimi;
  onDegis: (yama: Partial<FiltreSecimi>) => void;
  sehirler: { sehir: string; sayi: number }[];
  /** Şu anki seçimle listelenecek gönderi sayısı (alttaki düğmede gösterilir). */
  sonucSayisi: number;
  /** "Sana Özel" sekmesindeyken varsayılan sıralama bu adla yazılır. */
  sanaOzel?: boolean;
};

/**
 * Akış filtresi: alttan açılan tek sayfa. Kapsam, mesafe, şehir, sıralama ve zaman; düğme kaç gönderi kaldığını söyler.
 * Kategori sekmeleri ekranın üstünde kalır.
 */
export function AkisFiltrePaneli({ gorunur, onKapat, secim, onDegis, sehirler, sonucSayisi, sanaOzel }: Props) {
  const c = useTheme();
  const sifirla = () => onDegis({ kapsam: VARSAYILAN_FILTRE.kapsam, maksKm: VARSAYILAN_FILTRE.maksKm, sehir: null, siralama: VARSAYILAN_FILTRE.siralama, zaman: VARSAYILAN_FILTRE.zaman });
  const degisti = secim.kapsam !== 'hepsi' || !!secim.sehir || secim.siralama !== 'yeni' || secim.maksKm !== VARSAYILAN_FILTRE.maksKm || secim.zaman !== VARSAYILAN_FILTRE.zaman;
  const yakin = secim.kapsam === 'yakin';

  return (
    <AltSayfa
      gorunur={gorunur}
      onKapat={onKapat}
      baslik={<Text style={[styles.baslik, { color: c.text }]} accessibilityRole="header">Filtrele</Text>}
      sag={
        <Pressable onPress={sifirla} disabled={!degisti} hitSlop={10} accessibilityRole="button" accessibilityLabel="Filtreleri temizle">
          <Text style={[styles.temizle, { color: degisti ? c.text : c.textMuted, opacity: degisti ? 1 : 0.6 }]}>Temizle</Text>
        </Pressable>
      }
      altBilgi={<Dugme etiket={sonucSayisi === 0 ? 'Bu filtrede gönderi yok' : `${sonucSayisi} gönderiyi göster`} boy="buyuk" onPress={onKapat} />}>
      <Text style={[styles.etiket, { color: c.text }]}>Kapsam</Text>
      <Secmeli<Kapsam>
        secenekler={[
          { id: 'hepsi', ad: 'Hepsi' },
          { id: 'yakin', ad: 'Yakınımdakiler' },
          { id: 'anonim', ad: 'Anonim duvar' },
        ]}
        deger={secim.kapsam}
        onDegis={(k) => onDegis({ kapsam: k })}
      />

      {yakin ? (
        <>
          <View style={styles.etiketSatir}>
            <Text style={[styles.etiket, { color: c.text, marginBottom: 0 }]}>Mesafe</Text>
            <Text style={[styles.sagNot, { color: c.primary }]}>{secim.maksKm == null ? 'Sınırsız' : `${secim.maksKm} km içinde`}</Text>
          </View>
          <View style={styles.hapler}>
            {MESAFELER.map((km) => (
              <Hap key={km ?? 'hepsi'} etiket={km == null ? 'Sınırsız' : secim.maksKm === km ? `${km} km` : String(km)} secili={secim.maksKm === km} onPress={() => onDegis({ maksKm: km })} />
            ))}
          </View>
        </>
      ) : null}

      {sehirler.length > 0 ? (
        <>
          <Text style={[styles.etiket, { color: c.text }]}>Şehir</Text>
          <View style={styles.hapler}>
            <Hap etiket="Tümü" secili={secim.sehir === null} onPress={() => onDegis({ sehir: null })} />
            {sehirler.map((x) => (
              <Hap key={x.sehir} etiket={`${x.sehir} ${x.sayi}`} secili={secim.sehir === x.sehir} onPress={() => onDegis({ sehir: secim.sehir === x.sehir ? null : x.sehir })} />
            ))}
          </View>
        </>
      ) : null}

      <Text style={[styles.etiket, { color: c.text }]}>Sıralama</Text>
      <Secmeli<Siralama>
        secenekler={[
          { id: 'yeni', ad: yakin ? 'En yakın' : sanaOzel ? 'Sana özel' : 'En yeni' },
          { id: 'selam', ad: 'En çok selam' },
        ]}
        deger={yakin ? 'yeni' : secim.siralama}
        onDegis={(s) => !yakin && onDegis({ siralama: s })}
        style={yakin ? { opacity: 0.55 } : undefined}
      />
      {yakin ? <Text style={[styles.not, { color: c.textMuted }]}>Yakınımdakiler seçiliyken gönderiler en yakından uzağa sıralanır.</Text> : null}

      <Text style={[styles.etiket, { color: c.text }]}>Zaman</Text>
      <View style={styles.hapler}>
        {ZAMANLAR.map((z) => (
          <Hap key={z.id} etiket={z.ad} secili={secim.zaman === z.id} onPress={() => onDegis({ zaman: z.id })} />
        ))}
      </View>
    </AltSayfa>
  );
}

const styles = StyleSheet.create({
  baslik: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  temizle: { fontSize: 14.5, fontWeight: '600' },
  etiket: { fontSize: 14.5, fontWeight: '700', marginTop: 18, marginBottom: 10 },
  etiketSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 },
  sagNot: { fontSize: 13, fontWeight: '700' },
  hapler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  not: { fontSize: 12.5, lineHeight: 17, marginTop: 8 },
});
