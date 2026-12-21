import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type TextInput, type TextInputSelectionChangeEvent } from 'react-native';

import { Ikon } from '@/components/ikon';
import { Avatar } from '@/components/ui/avatar';
import { etiketiTamamla, imlecBul, yazilanEtiket } from '@/lib/metin';
import { surucuAra } from '@/lib/surucu-ara';
import { useTheme } from '@/theme';

export type EtiketAdayi = { id: string; kullanici: string; ad: string; avatarUrl?: string; /** @herkes satırı. */ herkes?: boolean };

/** Aramada büyük/küçük harf ve Türkçe harf farkı gözetilmez ("ca" yazınca "Çağrı" da gelir). */
const HARF: Record<string, string> = { ı: 'i', ş: 's', ç: 'c', ğ: 'g', ö: 'o', ü: 'u' };
const sade = (s: string) => s.toLocaleLowerCase('tr').replace(/[ışçğöü]/g, (h) => HARF[h]);

/**
 * Yazı alanına @etiketleme ekler: "@" yazılınca `oneriler` dolar, seçilince metin tamamlanır.
 * `yakindakiler`: önce gösterilecek kişiler (sohbet üyeleri, yorum yazanlar). `ara` açıksa tüm sürücülerde de aranır.
 */
export function useEtiketleme({
  metin,
  metinDegis,
  yakindakiler,
  ara,
  kapali,
  benId,
  girdi,
}: {
  metin: string;
  metinDegis: (t: string) => void;
  yakindakiler: EtiketAdayi[];
  ara?: boolean;
  kapali?: boolean;
  benId?: string;
  /** Yazı alanı: kişi seçilince klavye açık kalır, imleç etiketin sonuna gider. */
  girdi?: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  // İmleç olayı platforma göre metinden önce ya da sonra gelir; bu yüzden metin değişince imleç yeri farktan da hesaplanır.
  const [imlec, setImlec] = useState(0);
  const onceki = useRef(metin);
  const [arama, setArama] = useState<{ sorgu: string; sonuc: EtiketAdayi[] }>({ sorgu: '', sonuc: [] });

  const metinYaz = useCallback(
    (t: string) => {
      setImlec(imlecBul(onceki.current, t));
      onceki.current = t;
      metinDegis(t);
    },
    [metinDegis],
  );
  useEffect(() => {
    onceki.current = metin;
  }, [metin]);

  const yazilan = kapali ? null : yazilanEtiket(metin, Math.min(imlec, metin.length));
  const sorgu = yazilan?.sorgu ?? null;

  useEffect(() => {
    if (!ara || !sorgu || sorgu.length < 2) return;
    let iptal = false;
    const t = setTimeout(() => {
      surucuAra(sorgu).then((l) => {
        if (!iptal) setArama({ sorgu, sonuc: l });
      });
    }, 250);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [ara, sorgu]);

  const oneriler = useMemo(() => {
    if (sorgu === null) return [];
    const q = sade(sorgu);
    const uyan = yakindakiler.filter((k) => !q || sade(k.kullanici).startsWith(q) || sade(k.ad).split(' ').some((p) => p.startsWith(q)));
    const bulunan = ara && sorgu.length >= 2 && sade(arama.sorgu).startsWith(q.slice(0, 2)) ? arama.sonuc.filter((k) => sade(k.kullanici).includes(q) || sade(k.ad).includes(q)) : [];
    const gorulen = new Set<string>();
    return [...uyan, ...bulunan].filter((k) => k.id !== benId && !gorulen.has(k.id) && !!gorulen.add(k.id)).slice(0, 8);
  }, [sorgu, yakindakiler, ara, arama, benId]);

  const sec = (k: EtiketAdayi) => {
    const y = etiketiTamamla(metin, Math.min(imlec, metin.length), k.kullanici);
    onceki.current = y.metin;
    metinDegis(y.metin);
    setImlec(y.imlec);
    setTimeout(() => {
      girdi?.current?.focus();
      girdi?.current?.setSelection?.(y.imlec, y.imlec);
    }, 30);
  };
  const imlecDegisti = useCallback((e: TextInputSelectionChangeEvent) => setImlec(e.nativeEvent.selection.end), []);

  return { oneriler, sec, /** TextInput'a verilecekler. */ alan: { onChangeText: metinYaz, onSelectionChange: imlecDegisti } };
}

/** Yazı alanının hemen üstünde açılan kişi listesi. */
export function EtiketOnerileri({ oneriler, onSec, style }: { oneriler: EtiketAdayi[]; onSec: (k: EtiketAdayi) => void; style?: object }) {
  const c = useTheme();
  if (!oneriler.length) return null;
  return (
    <View style={[styles.kutu, { backgroundColor: c.kart, borderColor: c.ayirac }, style]}>
      <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} nestedScrollEnabled>
        {oneriler.map((k) => (
          <Pressable
            key={k.id}
            onPress={() => onSec(k)}
            accessibilityRole="button"
            accessibilityLabel={k.herkes ? 'Herkesi etiketle' : `${k.ad} adlı sürücüyü etiketle`}
            style={({ pressed }) => [styles.satir, pressed && { backgroundColor: c.surfaceAlt }]}>
            {k.herkes ? (
              <View style={[styles.herkes, { backgroundColor: `${c.primary}1F` }]}>
                <Ikon ad="grup" boyut={18} renk={c.primary} />
              </View>
            ) : (
              <Avatar name={k.ad} uri={k.avatarUrl} size={32} />
            )}
            <Text style={[styles.ad, { color: c.text }]} numberOfLines={1}>
              {k.ad}
            </Text>
            <Text style={[styles.kullanici, { color: c.textMuted }]} numberOfLines={1}>
              @{k.kullanici}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  kutu: { maxHeight: 212, borderRadius: 16, borderWidth: 1, overflow: 'hidden', marginBottom: 8 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 48 },
  herkes: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ad: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  kullanici: { fontSize: 13, flexShrink: 1 },
});
