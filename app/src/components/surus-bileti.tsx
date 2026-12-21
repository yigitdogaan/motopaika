import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { kategoriRenkleri } from '@/demo/akis';
import type { AkisGonderisi } from '@/lib/akis';
import type { OdaUye, SahipIstek } from '@/lib/sohbet';
import { kalanSure } from '@/lib/zaman';
import { useTheme } from '@/theme';

const GUNLER = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
const gunBasi = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Biletin solundaki gün etiketi: BUGÜN / YARIN / PAZ / ŞİMDİ. */
function gunEtiketi(g: AkisGonderisi): { gun: string; saat: string } {
  if (g.surusTuru !== 'planli' || !g.baslangic) {
    const d = new Date(g.olusturma ?? Date.now());
    return { gun: 'ŞİMDİ', saat: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  }
  const d = new Date(g.baslangic);
  const fark = Math.round((gunBasi(d) - gunBasi(new Date())) / 86400000);
  const gun = fark <= 0 ? 'BUGÜN' : fark === 1 ? 'YARIN' : fark < 7 ? GUNLER[d.getDay()] : `${d.getDate()}.${d.getMonth() + 1}`;
  return { gun, saat: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
}

export function yolTarifi(lat: number, lng: number) {
  const url = Platform.select({ ios: `http://maps.apple.com/?daddr=${lat},${lng}`, default: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` });
  Linking.openURL(url).catch(() => {});
}

/**
 * Sürüş grubu sohbetinin üstündeki sabit bilet: saat, kalan süre, mesafe ve yol tarifi; altında gelenler ve
 * (sahibine) bekleyen istekler. “İncele” ile istekler biletin içinde açılır; mesajlar kaydırılınca bilet tek satıra iner.
 */
export function SurusBileti({
  g,
  uyeler,
  istekler,
  acik,
  kucuk,
  onAc,
  onYanit,
  onProfil,
  onGonderi,
}: {
  g: AkisGonderisi;
  uyeler: OdaUye[];
  istekler: SahipIstek[];
  acik: boolean;
  kucuk: boolean;
  onAc: (a: boolean) => void;
  onYanit: (k: SahipIstek, kabul: boolean) => void;
  onProfil: (id: string) => void;
  onGonderi: () => void;
}) {
  const c = useTheme();
  const yolcu = g.kategori === 'yolcu';
  const renk = yolcu ? kategoriRenkleri.yolcu : kategoriRenkleri.surus;
  const zemin = yolcu ? '#11201A' : '#1E1B12';
  const kenar = yolcu ? '#1F3A2C' : '#3A3320';
  const { gun, saat } = gunEtiketi(g);
  const kalan = g.surusTuru === 'planli' && g.baslangic ? kalanSure(g.baslangic) : null;
  const mesafe = g.mesafeKm < 9999 ? `${g.mesafeKm.toFixed(1).replace('.', ',')} km` : '';
  const yer = g.konum && g.konum !== 'Konum belirtilmedi' ? g.konum : 'Buluşma noktası';
  const alt = [kalan ? `${kalan} kaldı` : g.surusTuru === 'planli' ? 'Başladı' : 'Şimdi buluşuluyor', kucuk ? '' : mesafe].filter(Boolean).join(' · ');
  const gelenler = uyeler.filter((u) => !u.sahip);
  const tarif = g.enlem != null && g.boylam != null ? () => yolTarifi(g.enlem!, g.boylam!) : null;

  if (kucuk && !acik) {
    return (
      <View style={[styles.bilet, { backgroundColor: zemin, borderColor: kenar }]}>
        <View style={[styles.satir, { paddingVertical: 10 }]}>
          <View style={styles.sol}>
            <Text style={[styles.gun, { color: renk, fontSize: 9.5 }]}>{gun}</Text>
            <Text style={[styles.saat, { color: c.text, fontSize: 17 }]}>{saat}</Text>
          </View>
          <View style={[styles.ayrac, { borderColor: kenar }]} />
          <Pressable onPress={onGonderi} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Sürüşü aç">
            <Text style={[styles.baslik, { color: c.text, fontSize: 14.5 }]} numberOfLines={1}>
              {yer.split(',')[0]}
            </Text>
            <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>
              {alt}
            </Text>
          </Pressable>
          {istekler.length ? (
            <Pressable onPress={() => onAc(true)} accessibilityRole="button" style={[styles.istekHap, { backgroundColor: renk, paddingHorizontal: 10, height: 28 }]}>
              <Ikon ad="grupEkle" boyut={14} renk="#111111" />
              <Text style={[styles.istekHapYazi, { fontSize: 12 }]}>{`${istekler.length} istek`}</Text>
            </Pressable>
          ) : null}
          {tarif ? (
            <Pressable onPress={tarif} accessibilityRole="button" accessibilityLabel="Yol tarifi" style={[styles.tarifYuvarlak, { backgroundColor: renk }]}>
              <Ikon ad="navigasyon" boyut={17} renk="#111111" />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.bilet, { backgroundColor: zemin, borderColor: kenar }]}>
      <View style={styles.satir}>
        <View style={styles.sol}>
          <Text style={[styles.gun, { color: renk }]}>{gun}</Text>
          <Text style={[styles.saat, { color: c.text }]}>{saat}</Text>
        </View>
        <View style={[styles.ayrac, { borderColor: kenar }]} />
        <Pressable onPress={onGonderi} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Sürüşü aç">
          <Text style={[styles.baslik, { color: c.text }]} numberOfLines={1}>
            {yer}
          </Text>
          <View style={styles.altSatir}>
            <Ikon ad="kumSaati" boyut={13} renk={renk} />
            <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>
              {alt}
            </Text>
          </View>
        </Pressable>
        {tarif ? (
          <Pressable onPress={tarif} accessibilityRole="button" accessibilityLabel="Yol tarifi" style={[styles.tarif, { backgroundColor: renk }]}>
            <Ikon ad="navigasyon" boyut={15} renk="#111111" />
            <Text style={styles.tarifYazi}>Yol tarifi</Text>
          </Pressable>
        ) : null}
      </View>

      {acik ? (
        <View style={[styles.istekler, { borderTopColor: kenar }]}>
          <View style={styles.istekUst}>
            <Text style={[styles.istekBaslik, { color: renk }]}>{`KATILMA İSTEKLERİ · ${istekler.length}`}</Text>
            <Pressable onPress={() => onAc(false)} hitSlop={10} accessibilityRole="button" style={styles.kapat}>
              <Text style={[styles.kapatYazi, { color: c.textMuted }]}>Kapat</Text>
              <Ikon ad="ileri" boyut={14} renk={c.textMuted} style={{ transform: [{ rotate: '-90deg' }] }} />
            </Pressable>
          </View>
          {istekler.length === 0 ? <Text style={[styles.alt, { color: c.textMuted, paddingVertical: 8 }]}>Bekleyen istek kalmadı.</Text> : null}
          {istekler.map((k, i) => (
            <View key={k.kullaniciId} style={[styles.istek, i > 0 && { borderTopWidth: 1, borderTopColor: kenar }]}>
              <Pressable onPress={() => onProfil(k.kullaniciId)} style={styles.istekKisi} accessibilityRole="button" accessibilityLabel={`${k.ad} profilini aç`}>
                <Avatar name={k.ad} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.istekAd, { color: c.text }]} numberOfLines={1}>
                    {k.ad}
                  </Text>
                  <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>
                    {[(k.motorlar ?? '').split(',')[0].trim(), k.sehir].filter(Boolean).join(' · ') || `@${k.kullaniciAdi}`}
                  </Text>
                </View>
              </Pressable>
              <Pressable onPress={() => onYanit(k, false)} accessibilityRole="button" accessibilityLabel={`${k.ad} isteğini reddet`} style={[styles.reddet, { backgroundColor: c.surfaceAlt }]}>
                <Ikon ad="kapat" boyut={17} renk={c.text} />
              </Pressable>
              <Pressable onPress={() => onYanit(k, true)} accessibilityRole="button" accessibilityLabel={`${k.ad} isteğini onayla`} style={[styles.onayla, { backgroundColor: renk }]}>
                <Ikon ad="tik" boyut={15} renk="#111111" />
                <Text style={styles.onaylaYazi}>Onayla</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.gelenSatir, { borderTopColor: kenar }]}>
          <View style={styles.yigin}>
            {gelenler.slice(0, 3).map((u, i) => (
              <View key={u.id} style={[styles.yiginOge, { marginLeft: i ? -8 : 0, borderColor: zemin, zIndex: 3 - i }]}>
                <Avatar name={u.ad} uri={u.avatarUrl} size={26} />
              </View>
            ))}
          </View>
          <Text style={[styles.gelenYazi, { color: '#BDBDBD' }]} numberOfLines={1}>
            {gelenler.length ? `${gelenler.length} kişi geliyor` : 'Henüz katılan yok'}
          </Text>
          {istekler.length ? (
            <Pressable onPress={() => onAc(true)} accessibilityRole="button" accessibilityLabel={`${istekler.length} istek, incele`} style={[styles.istekHap, { backgroundColor: renk }]}>
              <Ikon ad="grupEkle" boyut={15} renk="#111111" />
              <Text style={styles.istekHapYazi}>{`${istekler.length} istek · İncele`}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bilet: { marginHorizontal: 12, marginTop: 8, marginBottom: 4, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 12, paddingVertical: 12 },
  sol: { width: 74, alignItems: 'center' },
  gun: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.1 },
  saat: { fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  ayrac: { alignSelf: 'stretch', borderLeftWidth: 1.5, borderStyle: 'dashed', marginRight: 2 },
  baslik: { fontSize: 15, fontWeight: '700' },
  altSatir: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  alt: { fontSize: 12.5 },
  tarif: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16 },
  tarifYazi: { color: '#111111', fontSize: 13, fontWeight: '800' },
  tarifYuvarlak: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  gelenSatir: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingHorizontal: 12, height: 50 },
  yigin: { flexDirection: 'row' },
  yiginOge: { borderWidth: 2, borderRadius: 15 },
  gelenYazi: { flex: 1, fontSize: 13.5 },
  istekHap: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16 },
  istekHapYazi: { color: '#111111', fontSize: 13, fontWeight: '800' },
  istekler: { borderTopWidth: 1, paddingHorizontal: 12, paddingBottom: 6 },
  istekUst: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40 },
  istekBaslik: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  kapat: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  kapatYazi: { fontSize: 12.5, fontWeight: '600' },
  istek: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  istekKisi: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  istekAd: { fontSize: 14.5, fontWeight: '700' },
  reddet: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  onayla: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 13, borderRadius: 17 },
  onaylaYazi: { color: '#111111', fontSize: 13, fontWeight: '800' },
});
