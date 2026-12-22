import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Ikon, type IkonAdi } from '@/components/ikon';
import { ozetMetni, type YanitOzeti } from '@/lib/sohbet';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

const TUR_SIMGE: Partial<Record<YanitOzeti['tur'], IkonAdi>> = { image: 'foto', audio: 'mikrofon', video: 'video', location: 'konum' };

/** Balonun üstündeki alıntı: kime ve neye yanıt verildiği; dokununca asıl mesaja gider. */
export function Alinti({ yanit, ben, benim, onPress, onLongPress }: { yanit?: YanitOzeti; ben?: string; benim: boolean; onPress: () => void; onLongPress: () => void }) {
  const c = useTheme();
  const simge = yanit && !yanit.silindi ? (yanit.tekSefer ? 'tekSefer' : TUR_SIMGE[yanit.tur]) : undefined;
  const ad = benim ? 'rgba(17,17,17,0.85)' : c.primary;
  const yazi = benim ? 'rgba(17,17,17,0.7)' : c.textMuted;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={!yanit}
      accessibilityRole="button"
      accessibilityLabel={yanit ? `${yanit.yazar} adlı sürücünün mesajına yanıt: ${ozetMetni(yanit)}. Mesaja git` : 'Yanıtlanan mesaj görünmüyor'}
      style={[styles.alinti, { backgroundColor: benim ? 'rgba(17,17,17,0.10)' : c.surfaceAlt, borderLeftColor: ad }]}>
      {yanit ? (
        <Text style={[styles.alintiAd, { color: ad }]} numberOfLines={1}>
          {yanit.yazarId === ben ? 'Sen' : yanit.yazar}
        </Text>
      ) : null}
      <View style={styles.alintiSatir}>
        {simge ? <Ikon ad={simge} boyut={13} renk={yazi} /> : null}
        <Text style={[styles.alintiMetin, { color: yazi }, (!yanit || yanit.silindi) && { fontStyle: 'italic' }]} numberOfLines={2}>
          {yanit ? ozetMetni(yanit) : 'Bu mesaj görünmüyor'}
        </Text>
      </View>
    </Pressable>
  );
}

/** Yazı alanının üstündeki "şuna yanıt veriyorsun" şeridi. */
export function YanitSeridi({ yanit, ben, onKapat }: { yanit: YanitOzeti; ben?: string; onKapat: () => void }) {
  const c = useTheme();
  return (
    <View style={styles.serit}>
      <Ikon ad="yanitla" boyut={18} renk={c.primary} />
      <View style={[styles.seritIc, { borderLeftColor: c.primary }]}>
        <Text style={[styles.alintiAd, { color: c.primary }]} numberOfLines={1}>
          {yanit.yazarId === ben ? 'Kendine yanıt' : yanit.yazar}
        </Text>
        <Text style={[styles.alintiMetin, { color: c.textMuted }]} numberOfLines={1}>
          {ozetMetni(yanit)}
        </Text>
      </View>
      <Pressable onPress={onKapat} hitSlop={12} accessibilityRole="button" accessibilityLabel="Yanıttan vazgeç">
        <Ikon ad="kapat" boyut={19} renk={c.textMuted} />
      </Pressable>
    </View>
  );
}

const ESIK = 54;

/** Mesajı sağa kaydırınca yanıt başlatır. Dikey kaydırmayı ve iPhone'un kenardan geri gitmesini engellemez. */
export function KaydirYanitla({ etkin, onYanitla, children }: { etkin: boolean; onYanitla: () => void; children: ReactNode }) {
  const c = useTheme();
  const x = useSharedValue(0);
  const hazir = useSharedValue(false);
  const titret = () => hafifTitresim();
  const yanitla = () => onYanitla();
  const pan = usePanGesture({
    enabled: etkin,
    maxPointers: 1,
    activeOffsetX: 16,
    failOffsetX: -10,
    failOffsetY: [-10, 10],
    onUpdate: (e) => {
      'worklet';
      const t = Math.max(0, e.translationX);
      // Eşikten sonra direnç artar; balon ekrandan çıkıp gitmez.
      x.value = t < ESIK ? t : ESIK + (t - ESIK) * 0.2;
      if (t >= ESIK && !hazir.value) {
        hazir.value = true;
        scheduleOnRN(titret);
      } else if (t < ESIK - 8 && hazir.value) hazir.value = false;
    },
    onFinalize: () => {
      'worklet';
      if (hazir.value) scheduleOnRN(yanitla);
      hazir.value = false;
      x.value = withTiming(0, { duration: 170 });
    },
  });
  const govde = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const simge = useAnimatedStyle(() => ({ opacity: Math.min(1, x.value / ESIK), transform: [{ scale: 0.6 + 0.4 * Math.min(1, x.value / ESIK) }] }));
  return (
    <View>
      <Animated.View style={[styles.kaydirSimge, simge]} pointerEvents="none">
        <Ikon ad="yanitla" boyut={20} renk={c.primary} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={govde}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  alinti: { borderLeftWidth: 3, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6, marginBottom: 5, marginTop: 1, minWidth: 120 },
  alintiAd: { fontSize: 12.5, fontWeight: '800' },
  alintiSatir: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  alintiMetin: { fontSize: 13, lineHeight: 17, flexShrink: 1 },
  serit: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 8 },
  seritIc: { flex: 1, borderLeftWidth: 3, paddingLeft: 9 },
  kaydirSimge: { position: 'absolute', left: 6, top: 0, bottom: 0, justifyContent: 'center' },
});
