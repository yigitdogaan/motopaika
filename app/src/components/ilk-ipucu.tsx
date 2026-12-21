import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ikon';
import { ZaferIsareti } from '@/components/zafer-isareti';
import { Degrade } from '@/components/zemin';
import { useTema, useTheme } from '@/theme';

const ANAHTAR = 'roteri.ipucu.akis.v1';

/**
 * Yeni kullanıcıya akışın içinde tek seferlik kısa tanıtım: selam, “Ben de geliyorum” ve harita.
 * ✕ ya da “Anladım” ile kapanır ve bir daha gösterilmez; depolama okunamazsa hiç gösterilmez (rahatsız etmesin).
 */
export function IlkIpucu() {
  const c = useTheme();
  const { koyu } = useTema();
  const [goster, setGoster] = useState(false);
  useEffect(() => {
    let iptal = false;
    AsyncStorage.getItem(ANAHTAR)
      .then((v) => {
        if (!iptal && v !== '1') setGoster(true);
      })
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, []);
  if (!goster) return null;
  const kapat = () => {
    setGoster(false);
    AsyncStorage.setItem(ANAHTAR, '1').catch(() => {});
  };
  const ton = koyu ? '#262012' : '#FFF4D6';
  return (
    <View style={[styles.kart, { backgroundColor: c.kart }]}>
      <Degrade renkler={[ton, c.kart]} aci={160} />
      <View style={styles.ust}>
        <Text style={[styles.etiket, { color: c.primary }]}>İLK KEZ Mİ?</Text>
        <Pressable onPress={kapat} hitSlop={12} accessibilityRole="button" accessibilityLabel="İpucunu kapat">
          <Ikon ad="kapat" boyut={17} renk="#8A8A8A" />
        </Pressable>
      </View>
      <Text style={[styles.baslik, { color: c.text }]}>Roteri’de üç şey</Text>
      <Satir ikon={<ZaferIsareti boyut={18} renk={c.primary} fon={koyu ? '#2A2410' : '#FFF1CC'} dolu />} baslik="Selam ver" aciklama="Beğeni yerine selam; gönderi sahibine bildirim gider." />
      <Satir ikon={<Ikon ad="motor" boyut={19} renk={c.primary} />} baslik="Birlikte sür" aciklama="Sürüşlerde “Ben de geliyorum” ile katılma isteği gönder." />
      <Satir ikon={<Ikon ad="harita" boyut={18} renk={c.primary} />} baslik="Haritadan bak" aciklama="Aktif sürüşler ve uyarılar Harita sekmesinde." />
      <View style={styles.alt}>
        <Pressable onPress={kapat} accessibilityRole="button" accessibilityLabel="Anladım" style={({ pressed }) => [styles.dugme, { backgroundColor: c.primary }, pressed && { opacity: 0.85 }]}>
          <Text style={[styles.dugmeYazi, { color: c.onPrimary }]}>Anladım</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Satir({ ikon, baslik, aciklama }: { ikon: ReactNode; baslik: string; aciklama: string }) {
  const c = useTheme();
  return (
    <View style={styles.satir}>
      <View style={[styles.ikonKap, { backgroundColor: `${c.primary}1A` }]}>{ikon}</View>
      <View style={styles.yazi}>
        <Text style={[styles.satirBaslik, { color: c.text }]}>{baslik}</Text>
        <Text style={[styles.aciklama, { color: c.textMuted }]}>{aciklama}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kart: { borderRadius: 22, paddingTop: 15, paddingHorizontal: 16, paddingBottom: 14, overflow: 'hidden', marginBottom: 10 },
  ust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  etiket: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  baslik: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3, marginTop: 4 },
  satir: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 13 },
  ikonKap: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  yazi: { flex: 1, gap: 2 },
  satirBaslik: { fontSize: 14.5, fontWeight: '700' },
  aciklama: { fontSize: 13, lineHeight: 18 },
  alt: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  dugme: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 99 },
  dugmeYazi: { fontSize: 13.5, fontWeight: '800' },
});
