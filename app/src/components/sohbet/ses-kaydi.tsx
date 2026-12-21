import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState, type RecordingOptions } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Dalga } from '@/components/sohbet/ses-balonu';
import { Ikon } from '@/components/ikon';
import { dalgaOzetle, duzey } from '@/lib/dalga';
import { sesDurdur } from '@/lib/ses';
import { sureYazi } from '@/lib/sohbet';
import { hafifTitresim } from '@/lib/titresim';
import { useTheme } from '@/theme';

/** Bir sesli mesajın en uzun süresi (sunucu 130 saniyeye kadar kabul eder). */
export const SES_SINIRI_MS = 120_000;
const EN_KISA_MS = 700;
// Konuşma için tek kanal 64 kb/sn yeterli: 2 dakikalık kayıt yaklaşık 1 MB.
const AYAR: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000, isMeteringEnabled: true };
const CANLI_CUBUK = 34;

export type SesKaydiSonucu = { uri: string; sureMs: number; dalga: number[] };

/**
 * Yazı alanının yerine geçen kayıt çubuğu: açılınca kayda başlar; çöp kutusu siler, sarı düğme gönderir.
 * Basılı tutmak yerine dokunarak çalışır (eldivenle ve tek elle kullanılabilsin).
 */
export function SesKaydi({ onGonder, onKapat }: { onGonder: (s: SesKaydiSonucu) => void; onKapat: () => void }) {
  const c = useTheme();
  const kayitci = useAudioRecorder(AYAR);
  const d = useAudioRecorderState(kayitci, 100);
  const [asama, setAsama] = useState<'hazirlik' | 'kayit' | 'durdu' | 'bitiyor'>('hazirlik');
  const [ornekler, setOrnekler] = useState<number[]>([]);
  const [sure, setSure] = useState(0);
  const kapatRef = useRef(onKapat);
  useEffect(() => {
    kapatRef.current = onKapat;
  }, [onKapat]);

  useEffect(() => {
    let iptal = false;
    (async () => {
      const izin = await requestRecordingPermissionsAsync();
      if (iptal) return;
      if (!izin.granted) {
        Alert.alert('Mikrofon izni gerekli', 'Sesli mesaj göndermek için mikrofon iznini aç.', [
          { text: 'Vazgeç', style: 'cancel' },
          ...(izin.canAskAgain ? [] : [{ text: 'Ayarları aç', onPress: () => Linking.openSettings() }]),
        ]);
        return kapatRef.current();
      }
      sesDurdur();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await kayitci.prepareToRecordAsync();
      if (iptal) return;
      kayitci.record();
      hafifTitresim();
      setAsama('kayit');
    })().catch(() => {
      if (iptal) return;
      Alert.alert('Kayıt başlatılamadı', 'Mikrofonu başka bir uygulama kullanıyor olabilir. Tekrar dene.');
      kapatRef.current();
    });
    return () => {
      iptal = true;
      // Kayıt modu açık kalırsa iPhone'da sesler ahizeden çıkar.
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    };
  }, [kayitci]);

  const duraklat = useCallback(() => {
    try {
      kayitci.pause();
    } catch {}
    setAsama((a) => (a === 'kayit' ? 'durdu' : a));
  }, [kayitci]);

  // Süre ve dalga örnekleri; sınır dolunca kayıt durur, gönderilmeyi bekler.
  const ms = d.durationMillis;
  const olcum = d.metering;
  useEffect(() => {
    if (asama !== 'kayit' || !d.isRecording || !ms) return;
    setSure(Math.min(ms, SES_SINIRI_MS));
    setOrnekler((o) => [...o, duzey(olcum)]);
    if (ms >= SES_SINIRI_MS) {
      hafifTitresim();
      duraklat();
    }
  }, [ms, olcum, d.isRecording, asama, duraklat]);

  // Uygulama arka plana geçince ya da arama gelince kayıt durur; eldeki kayıt kaybolmaz.
  useEffect(() => {
    const a = AppState.addEventListener('change', (x) => {
      if (x === 'background') duraklat();
    });
    return () => a.remove();
  }, [duraklat]);

  const sil = async () => {
    hafifTitresim();
    setAsama('bitiyor');
    await kayitci.stop().catch(() => {});
    onKapat();
  };
  const gonder = async () => {
    if (asama !== 'kayit' && asama !== 'durdu') return;
    setAsama('bitiyor');
    hafifTitresim();
    try {
      await kayitci.stop();
      const uri = kayitci.uri;
      if (!uri || sure < EN_KISA_MS) {
        Alert.alert('Kayıt çok kısa', 'Konuşman bitince gönder düğmesine dokun.');
        return onKapat();
      }
      onGonder({ uri, sureMs: sure, dalga: dalgaOzetle(ornekler) });
    } catch {
      Alert.alert('Kayıt alınamadı', 'Tekrar dene.');
      onKapat();
    }
  };

  const son = ornekler.slice(-CANLI_CUBUK);
  const canli = [...Array.from({ length: CANLI_CUBUK - son.length }, () => 0), ...son];
  const kalanAz = SES_SINIRI_MS - sure <= 10_000;
  return (
    <View style={[styles.kutu, { backgroundColor: c.kart }]}>
      <Pressable onPress={sil} disabled={asama === 'bitiyor'} hitSlop={8} accessibilityRole="button" accessibilityLabel="Kaydı sil" style={[styles.yuvarlak, { backgroundColor: c.surfaceAlt }]}>
        <Ikon ad="cop" boyut={20} renk={c.kirmizi} />
      </Pressable>
      <View style={[styles.nokta, { backgroundColor: asama === 'kayit' ? c.kirmizi : c.textMuted }]} />
      <Text style={[styles.sure, { color: kalanAz ? c.kirmizi : c.text }]} accessibilityLabel={`Kayıt süresi ${sureYazi(sure)}`}>
        {sureYazi(sure)}
      </Text>
      <View style={{ flex: 1 }}>
        {asama === 'durdu' ? (
          <Text style={[styles.bilgi, { color: c.textMuted }]} numberOfLines={1}>
            {sure >= SES_SINIRI_MS ? '2 dakika doldu' : 'Kayıt durdu'}
          </Text>
        ) : (
          <Dalga degerler={canli} oran={1} renk={c.primary} soluk={c.primary} />
        )}
      </View>
      <Pressable onPress={gonder} disabled={asama === 'hazirlik' || asama === 'bitiyor'} accessibilityRole="button" accessibilityLabel="Sesli mesajı gönder" style={[styles.gonder, { backgroundColor: c.primary, opacity: asama === 'hazirlik' ? 0.55 : 1 }]}>
        {asama === 'bitiyor' ? <ActivityIndicator size="small" color="#111111" /> : <Ikon ad="gonder" boyut={19} renk="#111111" />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  kutu: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 54, borderRadius: 27, paddingLeft: 9, paddingRight: 7, paddingVertical: 6 },
  yuvarlak: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  nokta: { width: 9, height: 9, borderRadius: 5 },
  sure: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 36 },
  bilgi: { fontSize: 13.5 },
  gonder: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
