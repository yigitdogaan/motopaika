import { Image } from 'expo-image';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AltSayfa } from '@/components/ekran';
import { GrupEtiketi } from '@/components/grup-etiketi';
import { Ikon } from '@/components/ikon';
import type { GrupOzeti, GrupRol } from '@/lib/grup';
import { sehirleriGetir } from '@/lib/profil';
import { useTheme } from '@/theme';

export const ROL_ADI: Record<GrupRol, string> = { owner: 'Kurucu', admin: 'Yönetici', member: 'Üye' };

/** Grup fotoğrafı: kişilerden ayrılsın diye köşeleri yuvarlatılmış kare; fotoğraf yoksa etiketin ilk harfleri. */
export function GrupFoto({ uri, etiket, boyut = 44, halka }: { uri?: string; etiket: string; boyut?: number; halka?: string }) {
  const c = useTheme();
  const r = Math.round(boyut * 0.3);
  return (
    <View style={[{ width: boyut, height: boyut, borderRadius: r, overflow: 'hidden', backgroundColor: c.surfaceAlt }, halka ? { borderWidth: 2, borderColor: halka } : null]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.harfKap, { backgroundColor: c.primary + '24' }]}>
          <Text style={{ color: c.primary, fontWeight: '900', fontSize: boyut * 0.32 }} allowFontScaling={false}>
            {etiket.slice(0, 2)}
          </Text>
        </View>
      )}
    </View>
  );
}

/** Gruplar ekranındaki ve aramadaki liste satırı: fotoğraf, ad, etiket, şehir, üye sayısı, sıra ve sağda durum. */
export function GrupSatiri({ g, sag, onPress }: { g: GrupOzeti; sag?: ReactNode; onPress: () => void }) {
  const c = useTheme();
  const alt = [g.sehir, `${g.uyeSayisi} üye`, g.sira ? `Ligde ${g.sira}.` : null].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${g.ad} grubu, ${alt}`} style={({ pressed }) => [styles.satir, { backgroundColor: c.kart }, pressed && { opacity: 0.85 }]}>
      <GrupFoto uri={g.fotoUrl} etiket={g.etiket} boyut={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.adSatir}>
          <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
            {g.ad}
          </Text>
          <GrupEtiketi etiket={g.etiket} pasif kucuk />
        </View>
        <Text style={[styles.alt, { color: c.textMuted }]} numberOfLines={1}>
          {alt}
        </Text>
      </View>
      {sag}
    </Pressable>
  );
}

/** Şehir seçimi: aramalı liste, alt sayfada. */
export function SehirSecici({ gorunur, secili, onSec, onKapat }: { gorunur: boolean; secili: number | null; onSec: (id: number | null, ad: string | null) => void; onKapat: () => void }) {
  const c = useTheme();
  const [sehirler, setSehirler] = useState<{ id: number; ad: string }[]>([]);
  const [ara, setAra] = useState('');
  useEffect(() => {
    if (gorunur && !sehirler.length) sehirleriGetir().then(setSehirler).catch(() => {});
  }, [gorunur, sehirler.length]);
  const liste = useMemo(() => {
    const q = ara.trim().toLocaleLowerCase('tr');
    return q ? sehirler.filter((s) => s.ad.toLocaleLowerCase('tr').includes(q)) : sehirler;
  }, [sehirler, ara]);
  return (
    <AltSayfa gorunur={gorunur} onKapat={onKapat} baslik="Şehir" kapatSimgesi>
      <View style={[styles.ara, { backgroundColor: c.kartIc }]}>
        <Ikon ad="ara" boyut={18} renk={c.textMuted} />
        <TextInput value={ara} onChangeText={setAra} placeholder="Şehir ara" placeholderTextColor="#7A7A7A" style={[styles.araGirdi, { color: c.text }]} accessibilityLabel="Şehir ara" />
      </View>
      <Pressable onPress={() => onSec(null, null)} accessibilityRole="button" style={[styles.sehirSatir, { borderBottomColor: c.surfaceAlt }]}>
        <Text style={[styles.sehirYazi, { color: c.textMuted }]}>Belirtme</Text>
        {secili === null ? <Ikon ad="tik" boyut={18} renk={c.primary} /> : null}
      </Pressable>
      {liste.map((s) => (
        <Pressable key={s.id} onPress={() => onSec(s.id, s.ad)} accessibilityRole="button" style={[styles.sehirSatir, { borderBottomColor: c.surfaceAlt }]}>
          <Text style={[styles.sehirYazi, { color: c.text }]}>{s.ad}</Text>
          {s.id === secili ? <Ikon ad="tik" boyut={18} renk={c.primary} /> : null}
        </Pressable>
      ))}
    </AltSayfa>
  );
}

/** Küçük durum yazısı (Üyesin, İstek gönderildi, 3 grup sınırı). */
export function DurumYazisi({ metin, vurgu }: { metin: string; vurgu?: boolean }) {
  const c = useTheme();
  return (
    <View style={[styles.durum, { backgroundColor: vurgu ? c.primary + '1F' : c.surfaceAlt }]}>
      <Text style={[styles.durumYazi, { color: vurgu ? c.primary : c.textMuted }]} numberOfLines={1}>
        {metin}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  harfKap: { alignItems: 'center', justifyContent: 'center' },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18 },
  adSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ad: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  alt: { fontSize: 12.5, marginTop: 3 },
  ara: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, paddingHorizontal: 12, marginBottom: 6 },
  araGirdi: { flex: 1, fontSize: 15 },
  sehirSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, borderBottomWidth: 1 },
  sehirYazi: { fontSize: 15.5 },
  durum: { height: 30, paddingHorizontal: 11, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  durumYazi: { fontSize: 12.5, fontWeight: '700' },
});
