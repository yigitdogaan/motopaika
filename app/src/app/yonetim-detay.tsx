import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ikon';
import {
  sikayetKaldir,
  sikayetReddet,
  sikayetUstlen,
  sikayetUyar,
  sonIslemKaydet,
  yonetimDetayi,
  beklemeMetni,
  kullaniciIdBul,
  type SikayetDetayi,
  type SikayetTuru,
} from '@/lib/yonetim-takip';
import { radius, spacing, useTheme } from '@/theme';

const NEDENLER = ['Spam / reklam', 'Hakaret / nefret söylemi', 'Dolandırıcılık', 'Çocuk güvenliği', 'Uygunsuz içerik', 'Tehlikeli / yanıltıcı bilgi', 'Kişisel veri paylaşımı', 'Diğer'];

const tarih = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

function Bolum({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={styles.bolum}>
      <Text style={[styles.bolumBaslik, { color: c.textMuted }]}>{baslik}</Text>
      <View style={[styles.kutu, { backgroundColor: c.surface }]}>{children}</View>
    </View>
  );
}

function Satir({ ad, deger, renk, ilk, onPress }: { ad: string; deger: string; renk?: string; ilk?: boolean; onPress?: () => void }) {
  const c = useTheme();
  return (
    <View style={[styles.satir, !ilk && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.satirAd, { color: c.textMuted }]}>{ad}</Text>
      <Text
        onPress={onPress}
        accessibilityRole={onPress ? 'link' : undefined}
        style={[styles.satirDeger, { color: onPress ? c.primary : (renk ?? c.text) }]}>
        {deger}
      </Text>
    </View>
  );
}

/** Şikâyet ayrıntısı: içerik, şikâyet nedenleri ve yazarın geçmişi tek ekranda; Reddet · Uyar · Kaldır. */
export default function YonetimDetay() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tur, id } = useLocalSearchParams<{ tur: SikayetTuru; id: string }>();
  const [d, setD] = useState<SikayetDetayi | null>(null);
  const [hata, setHata] = useState(false);
  const [panel, setPanel] = useState<'uyar' | 'kaldir' | null>(null);
  const [neden, setNeden] = useState<string>('Diğer');
  const [not, setNot] = useState('');
  const [calisiyor, setCalisiyor] = useState(false);

  const yukle = useCallback(async () => {
    try {
      setD(await yonetimDetayi(tur, id));
      setHata(false);
    } catch {
      setHata(true);
    }
  }, [tur, id]);

  // Açılınca, kimse bakmıyorsa "bakıyorum" işareti konur (2 saat sonra kendiliğinden düşer).
  useEffect(() => {
    (async () => {
      try {
        await yonetimDetayi(tur, id).then(async (x) => {
          if (!x.ustlenen) await sikayetUstlen(tur, id);
        });
      } catch {
        // İşaret konamazsa ayrıntı yine yüklenir.
      }
      yukle();
    })();
  }, [tur, id, yukle]);

  const profileGit = (id: string) => router.push({ pathname: '/profil/[id]', params: { id } } as unknown as Href);
  const kullaniciProfilineGit = async (kullanici: string) => {
    const id = await kullaniciIdBul(kullanici);
    if (id) profileGit(id);
    else Alert.alert('Profil bulunamadı', 'Bu kullanıcı silinmiş olabilir.');
  };

  const kaldirilabilir = tur === 'gonderi' && d && !d.icerik.kaldirildi;
  const baskin = d ? Object.entries(d.sikayetler.reduce<Record<string, number>>((a, s) => ({ ...a, [s.neden]: (a[s.neden] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;

  const panelAc = (p: 'uyar' | 'kaldir') => {
    setNeden(baskin && NEDENLER.includes(baskin) ? baskin : 'Diğer');
    setNot('');
    setPanel(p);
  };

  const bitir = async (metin: string, islem: () => Promise<unknown>) => {
    setCalisiyor(true);
    try {
      await islem();
      sonIslemKaydet({ tur, id, metin });
      router.back();
    } catch (e) {
      setCalisiyor(false);
      Alert.alert('İşlem yapılamadı', (e as { message?: string })?.message?.includes('yetki') ? 'Bu işlem için yetkin yok.' : 'Bağlantını kontrol edip tekrar dene.');
    }
  };

  const reddet = () => bitir('Şikâyet reddedildi', () => sikayetReddet(tur, id));
  const onayla = () => {
    const metin = (neden === 'Diğer' && not.trim() ? not.trim() : neden).slice(0, 300);
    if (panel === 'kaldir') return bitir('Gönderi kaldırıldı', () => sikayetKaldir(id, metin));
    return bitir('Uyarı gönderildi', () => sikayetUyar(tur, id, metin));
  };

  const birak = async () => {
    try {
      await sikayetUstlen(tur, id, true);
    } finally {
      yukle();
    }
  };

  const ustlenen = d?.ustlenen;

  return (
    <View style={[styles.ekran, { backgroundColor: c.bg }]}>
      <View style={[styles.ust, { borderBottomColor: c.border, paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Geri">
          <Ikon ad="kapat" boyut={22} renk={c.text} />
        </Pressable>
        <Text style={[styles.baslik, { color: c.text }]}>Şikâyet</Text>
        <Ikon ad="kalkan" boyut={22} renk={c.primary} />
      </View>

      {!d ? (
        <View style={styles.orta}>{hata ? <Text style={{ color: c.textMuted }}>Yüklenemedi. Geri dönüp tekrar dene.</Text> : <ActivityIndicator color={c.primary} />}</View>
      ) : (
        <ScrollView contentContainerStyle={[styles.icerik, { paddingBottom: insets.bottom + spacing.xxl }]} keyboardShouldPersistTaps="handled">
          {ustlenen ? (
            <View style={[styles.bak, { borderColor: c.primary }]}>
              <Text style={[styles.bakYazi, { color: c.primary }]}>{ustlenen.ben ? 'Sen bakıyorsun' : `${ustlenen.ad} bakıyor`}</Text>
              {ustlenen.ben ? (
                <Pressable onPress={birak} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bırak">
                  <Text style={[styles.bakYazi, { color: c.primary }]}>Bırak</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <Bolum baslik="İÇERİK">
            {d.icerik.kaldirildi ? <Text style={[styles.gizli, { color: c.danger }]}>Gizli{d.icerik.kaldirmaNedeni ? ` · ${d.icerik.kaldirmaNedeni}` : ''}</Text> : null}
            <Text style={[styles.icerikMetin, { color: c.text }]}>{d.icerik.metin?.trim() ? d.icerik.metin : tur === 'profil' ? 'Biyografi boş.' : 'Fotoğraflı gönderi.'}</Text>
            <Text style={[styles.icerikAlt, { color: c.textMuted }]}>
              {[d.icerik.kategori, d.icerik.yer, d.icerik.foto ? 'fotoğraflı' : null, d.icerik.anonim ? 'anonim' : null, tarih(d.icerik.tarih)].filter(Boolean).join(' · ')}
            </Text>
          </Bolum>

          <Bolum baslik={`ŞİKÂYETLER (${d.sikayetler.length})`}>
            {d.sikayetler.map((s, i) => (
              <View key={`${s.kullanici}-${i}`} style={[styles.sikayet, i > 0 && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <View style={styles.sikayetUst}>
                  <Text style={[styles.sikayetNeden, { color: c.danger }]}>{s.neden}</Text>
                  <Text style={[styles.icerikAlt, { color: c.textMuted }]}>
                    <Text
                      onPress={() => kullaniciProfilineGit(s.kullanici)}
                      accessibilityRole="link"
                      accessibilityLabel={`Şikâyet eden ${s.kullanici} profilini aç`}
                      style={{ color: c.primary, fontWeight: '700' }}>
                      @{s.kullanici}
                    </Text>
                    {` · ${beklemeMetni(s.zaman)} önce`}
                  </Text>
                </View>
                {s.not ? <Text style={[styles.not, { color: c.text }]}>{s.not}</Text> : null}
              </View>
            ))}
          </Bolum>

          <Bolum baslik="YAZAR">
            <Satir ilk ad="Kullanıcı" deger={`@${d.yazar.kullanici}`} onPress={() => profileGit(d.yazar.id)} />
            <Satir ad="Üyelik" deger={beklemeMetni(d.yazar.uyelik)} />
            <Satir ad="Gönderi" deger={String(d.yazar.gonderi)} />
            <Satir ad="Kaldırılan gönderi" deger={String(d.yazar.kaldirilan)} renk={d.yazar.kaldirilan ? c.danger : undefined} />
            <Satir ad="Aldığı şikâyet" deger={String(d.yazar.sikayetAlinan)} />
            <Satir ad="Önceki yaptırım" deger={d.yazar.yaptirim ? String(d.yazar.yaptirim) : 'Yok'} renk={d.yazar.yaptirim ? c.danger : undefined} />
            {d.yazar.kisitli ? <Satir ad="Durum" deger="Hesap kısıtlı" renk={c.danger} /> : null}
          </Bolum>

          {panel ? (
            <View style={[styles.panel, { backgroundColor: c.surface, borderColor: panel === 'kaldir' ? c.danger : c.primary }]}>
              <Text style={[styles.panelBaslik, { color: c.text }]}>{panel === 'kaldir' ? 'Gönderiyi kaldır' : 'Yazarı uyar'}</Text>
              <Text style={[styles.icerikAlt, { color: c.textMuted }]}>Neden{panel === 'kaldir' ? ' (yazara gösterilir)' : ' (uyarıda yazara gösterilir)'}</Text>
              <View style={styles.cipler}>
                {NEDENLER.map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setNeden(n)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: neden === n }}
                    style={[styles.cip, { borderColor: neden === n ? c.primary : c.border, backgroundColor: neden === n ? c.primary : c.surfaceAlt }]}>
                    <Text style={{ color: neden === n ? c.onPrimary : c.text, fontSize: 12.5, fontWeight: '700' }}>{n}</Text>
                  </Pressable>
                ))}
              </View>
              {neden === 'Diğer' ? (
                <TextInput
                  value={not}
                  onChangeText={setNot}
                  placeholder="Kısa açıklama (en az 3 karakter)"
                  placeholderTextColor={c.textMuted}
                  maxLength={200}
                  style={[styles.girdi, { color: c.text, borderColor: c.border, backgroundColor: c.surfaceAlt }]}
                />
              ) : null}
              <View style={styles.eylemler}>
                <Pressable onPress={() => setPanel(null)} style={[styles.eylem, { borderColor: c.border, backgroundColor: c.surfaceAlt }]} accessibilityRole="button">
                  <Text style={[styles.eylemYazi, { color: c.text }]}>Vazgeç</Text>
                </Pressable>
                <Pressable
                  onPress={onayla}
                  disabled={calisiyor || (neden === 'Diğer' && not.trim().length < 3)}
                  accessibilityRole="button"
                  style={[styles.eylem, { flex: 2, borderColor: panel === 'kaldir' ? c.danger : c.primary, backgroundColor: panel === 'kaldir' ? c.danger : c.primary, opacity: calisiyor || (neden === 'Diğer' && not.trim().length < 3) ? 0.5 : 1 }]}>
                  <Text style={[styles.eylemYazi, { color: panel === 'kaldir' ? c.onAccent : c.onPrimary }]}>{panel === 'kaldir' ? 'Kaldır' : 'Uyarı gönder'}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.eylemler}>
                <Pressable onPress={reddet} disabled={calisiyor} accessibilityRole="button" style={[styles.eylem, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <Text style={[styles.eylemYazi, { color: c.text }]}>Reddet</Text>
                </Pressable>
                <Pressable onPress={() => panelAc('uyar')} disabled={calisiyor} accessibilityRole="button" style={[styles.eylem, { borderColor: c.primary, backgroundColor: c.primary }]}>
                  <Text style={[styles.eylemYazi, { color: c.onPrimary }]}>Uyar</Text>
                </Pressable>
                {kaldirilabilir ? (
                  <Pressable onPress={() => panelAc('kaldir')} disabled={calisiyor} accessibilityRole="button" style={[styles.eylem, { borderColor: c.danger, backgroundColor: c.danger }]}>
                    <Text style={[styles.eylemYazi, { color: c.onAccent }]}>Kaldır</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.baglar}>
                <Pressable onPress={() => router.push({ pathname: '/profil/[id]', params: { id: d.yazar.id } } as unknown as Href)} accessibilityRole="button" hitSlop={8}>
                  <Text style={[styles.bag, { color: c.primary }]}>Yazarın profili</Text>
                </Pressable>
                {tur === 'gonderi' && !d.icerik.kaldirildi ? (
                  <Pressable onPress={() => router.push({ pathname: '/gonderi/[id]', params: { id } } as unknown as Href)} accessibilityRole="button" hitSlop={8}>
                    <Text style={[styles.bag, { color: c.primary }]}>Gönderiyi aç</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={[styles.not2, { color: c.textMuted }]}>Yasaklama ve uzun askıya alma için web paneli</Text>
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ekran: { flex: 1 },
  ust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  baslik: { fontSize: 17, fontWeight: '800' },
  orta: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  icerik: { padding: spacing.lg, gap: spacing.lg },
  bak: { borderWidth: 1, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  bakYazi: { fontSize: 13, fontWeight: '700' },
  bolum: { gap: 6 },
  bolumBaslik: { fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginLeft: 2 },
  kutu: { borderRadius: radius.md, padding: spacing.md },
  gizli: { fontSize: 12, fontWeight: '800', marginBottom: 6 },
  icerikMetin: { fontSize: 14.5, lineHeight: 21 },
  icerikAlt: { fontSize: 12, marginTop: 6 },
  sikayet: { paddingVertical: spacing.sm },
  sikayetUst: { gap: 2 },
  sikayetNeden: { fontSize: 13.5, fontWeight: '800' },
  not: { fontSize: 13.5, lineHeight: 19, marginTop: 4 },
  satir: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
  satirAd: { fontSize: 13 },
  satirDeger: { fontSize: 13, fontWeight: '700' },
  eylemler: { flexDirection: 'row', gap: spacing.sm },
  eylem: { flex: 1, borderWidth: 1.5, borderRadius: radius.md, paddingVertical: 13, alignItems: 'center' },
  eylemYazi: { fontSize: 14, fontWeight: '800' },
  baglar: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
  bag: { fontSize: 13.5, fontWeight: '700' },
  not2: { fontSize: 12, textAlign: 'center' },
  panel: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  panelBaslik: { fontSize: 16, fontWeight: '800' },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cip: { borderWidth: 1.5, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 7 },
  girdi: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 14 },
});
