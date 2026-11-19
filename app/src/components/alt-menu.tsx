import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bulanik } from '@/components/bulanik';
import { Ikon, type IkonAdi } from '@/components/ikon';
import { Rozet } from '@/components/rozet';
import { demoSohbetler } from '@/demo/mesajlar';
import { useAkis } from '@/lib/akis';
import { olay } from '@/lib/analitik';
import { useBildirim } from '@/lib/bildirim';
import { odalarim } from '@/lib/sohbet';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/theme';

type Dugme = { rota: string; ikon: IkonAdi; etiket: string; rozet?: number };

/**
 * Yüzen alt menü: içeriğin üstünde duran yuvarlak hap. 4 sekme (Akış · Harita · Mesajlar · Profil & Garaj)
 * ve hapın sağında ayrı duran yuvarlak "Gönderi Paylaş" düğmesi.
 */
// Demo modda sabit sayı; gerçek modda sayı AltMenu içinde canlı hesaplanır (okunmamış mesajlar).
const DEMO_OKUNMAMIS = supabase ? 0 : demoSohbetler.reduce((t, s) => t + s.okunmamis, 0);
const SOL: Dugme[] = [
  { rota: 'akis', ikon: 'ev', etiket: 'Akış' },
  { rota: 'harita', ikon: 'harita', etiket: 'Harita' },
];
const SAG: Dugme[] = [
  { rota: 'mesajlar', ikon: 'mesaj', etiket: 'Mesajlar' },
  { rota: 'garaj', ikon: 'kisi', etiket: 'Profil ve Garaj' },
];

const FAB = 60;
const MENU_YUKSEKLIK = 64;
// Android'de sistem çubuğu payı küçük kaldığı için menü biraz daha yukarıda durur.
const ALT_PAY = Platform.OS === 'android' ? 20 : 0;
const KENAR = 16;

/** Ekranların listelerine eklenecek alt boşluk: yüzen menü son satırı kapatmasın. */
export function useAltMenuBosluk(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 12) + ALT_PAY + MENU_YUKSEKLIK + 20;
}

export function AltMenu() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const yol = usePathname();
  const { canli, yenile } = useAkis();
  const { yenile: bildirimleriYenile } = useBildirim();
  const [okunmamis, setOkunmamis] = useState(DEMO_OKUNMAMIS);
  const [uyandi, setUyandi] = useState(0);

  // Uygulama arka plandan dönünce sayıyı yenile.
  useEffect(() => {
    const abone = AppState.addEventListener('change', (d) => {
      if (d === 'active') setUyandi((n) => n + 1);
    });
    return () => abone.remove();
  }, []);

  // Gerçek mod: yeni mesaj düşünce, sekme/sohbet değişince (okundu işaretlenince) ve uygulama açılınca yenilenir.
  useEffect(() => {
    if (!supabase) return;
    let iptal = false;
    // Art arda gelen olaylar (sohbette mesaj yağmuru, hızlı sekme geçişi) tek sunucu çağrısına indirilir.
    const t = setTimeout(() => {
      odalarim()
        .then((o) => {
          if (!iptal) setOkunmamis(o.reduce((toplam, x) => toplam + x.okunmamis, 0));
        })
        .catch(() => {});
    }, 400);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [canli.mesaj, canli.istek, yol, uyandi]);

  // Hafif analitik (kişisiz sayaç): uygulama açılışı ve sekme gösterimleri.
  useEffect(() => {
    olay('uygulama_acildi');
  }, []);
  useEffect(() => {
    const ad = ({ '/akis': 'ekran_akis', '/harita': 'ekran_harita', '/mesajlar': 'ekran_mesajlar', '/garaj': 'ekran_profil' } as const)[yol as '/akis'];
    if (ad) olay(ad);
  }, [yol]);

  // Sekmeler arasında gezinirken (ya da gönderi/sohbetten geri dönünce) ilgili sayfanın verisi yenilenir.
  const ilkYol = useRef(true);
  const sonYenileme = useRef(0);
  useEffect(() => {
    if (ilkYol.current) {
      ilkYol.current = false;
      return;
    }
    if (!supabase || !['/akis', '/harita', '/garaj'].includes(yol)) return;
    const simdi = Date.now();
    // Canlı güncelleme (realtime) zaten çalıştığı için sekme geçişlerinde art arda yenileme gereksiz yük bindirir.
    if (simdi - sonYenileme.current < 6000) return;
    sonYenileme.current = simdi;
    yenile();
    bildirimleriYenile();
  }, [yol, yenile, bildirimleriYenile]);

  // Uygulama arka plandan öne gelince, arka planda kaçan değişiklikler için akış ve bildirimler yenilenir.
  useEffect(() => {
    if (!uyandi || !supabase) return;
    yenile();
    bildirimleriYenile();
  }, [uyandi, yenile, bildirimleriYenile]);

  const sekme = (d: Dugme) => {
    const secili = yol === `/${d.rota}`;
    const rozet = d.rota === 'mesajlar' ? okunmamis : d.rozet;
    return (
      <Pressable
        key={d.rota}
        onPress={() => router.navigate(`/${d.rota}` as Href)}
        accessibilityRole="button"
        accessibilityLabel={rozet ? `${d.etiket}, ${rozet} okunmamış` : d.etiket}
        accessibilityState={{ selected: secili }}
        hitSlop={8}
        style={styles.sekme}>
        <Ikon ad={d.ikon} boyut={26} renk={secili ? c.primary : c.textMuted} dolu={secili} />
        {rozet ? <Rozet sayi={rozet} style={styles.rozet} /> : null}
      </Pressable>
    );
  };

  return (
    <View style={[styles.dis, { bottom: Math.max(insets.bottom, 12) + ALT_PAY }]} pointerEvents="box-none">
      <View style={[styles.hap, { borderColor: c.border }]}>
        <Bulanik radius={MENU_YUKSEKLIK / 2} />
        {[...SOL, ...SAG].map(sekme)}
      </View>

      <Pressable
        onPress={() => router.push('/yeni-gonderi' as Href)}
        accessibilityRole="button"
        accessibilityLabel="Gönderi Paylaş"
        style={({ pressed }) => [styles.fab, { backgroundColor: c.primary }, pressed && { opacity: 0.85 }]}>
        <Ikon ad="arti" boyut={30} renk={c.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  dis: { position: 'absolute', left: KENAR, right: KENAR, flexDirection: 'row', alignItems: 'center', gap: 12 },
  hap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: MENU_YUKSEKLIK,
    paddingHorizontal: 12,
    borderRadius: MENU_YUKSEKLIK / 2,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
  },
  sekme: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  rozet: { position: 'absolute', top: -4, right: '22%' },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
