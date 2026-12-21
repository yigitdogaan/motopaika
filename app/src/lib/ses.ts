import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';

/**
 * Sesli mesaj oynatıcısı: uygulamada tek oynatıcı vardır, yeni ses başlayınca önceki durur.
 * Balonlar `useSes` ile ortak durumu izler; böylece uzun sohbette her balon için ayrı oynatıcı açılmaz.
 */
export type SesDurumu = { id: string | null; yukleniyor: boolean; caliyor: boolean; /** Çalınan yer (ms). */ konumMs: number; hiz: number };
const HIZLAR = [1, 1.5, 2];

let durum: SesDurumu = { id: null, yukleniyor: false, caliyor: false, konumMs: 0, hiz: 1 };
const dinleyenler = new Set<() => void>();
const yaz = (d: Partial<SesDurumu>) => {
  durum = { ...durum, ...d };
  dinleyenler.forEach((f) => f());
};
const abone = (f: () => void) => {
  dinleyenler.add(f);
  return () => {
    dinleyenler.delete(f);
  };
};

let oynatici: AudioPlayer | null = null;
let abonelik: { remove: () => void } | null = null;

export function useSes(): SesDurumu {
  return useSyncExternalStore(abone, () => durum, () => durum);
}

function birak() {
  abonelik?.remove();
  abonelik = null;
  try {
    oynatici?.pause();
    oynatici?.remove();
  } catch {}
  oynatici = null;
}

/** Çalan sesi durdurur ve bırakır (sohbetten çıkınca, kayda başlarken). */
export function sesDurdur(): void {
  birak();
  yaz({ id: null, yukleniyor: false, caliyor: false, konumMs: 0 });
}

/** Balondaki düğme: çalmıyorsa başlatır, çalıyorsa duraklatır. Adres yalnız ilk çalmada istenir. Açılamazsa false. */
export async function sesCal(id: string, adresAl: () => Promise<string | null>, basMs = 0): Promise<boolean> {
  if (durum.id === id && oynatici) {
    if (durum.caliyor) oynatici.pause();
    else oynatici.play();
    return true;
  }
  if (durum.id === id && durum.yukleniyor) return true;
  birak();
  yaz({ id, yukleniyor: true, caliyor: false, konumMs: basMs });
  try {
    const adres = await adresAl();
    if (durum.id !== id) return true; // Bu arada başka bir ses başlatıldı.
    if (!adres) throw new Error('adres yok');
    // Sessiz modda da duyulsun; kaskta çalan müzik kısılıp sonra devam etsin.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'duckOthers' });
    if (durum.id !== id) return true;
    const p = createAudioPlayer({ uri: adres }, { updateInterval: 100 });
    oynatici = p;
    p.shouldCorrectPitch = true;
    abonelik = p.addListener('playbackStatusUpdate', (s) => {
      if (oynatici !== p) return;
      if (s.didJustFinish) {
        p.pause();
        p.seekTo(0).catch(() => {});
        yaz({ caliyor: false, yukleniyor: false, konumMs: 0 });
        return;
      }
      yaz({ caliyor: s.playing, yukleniyor: !s.isLoaded, konumMs: s.isLoaded ? s.currentTime * 1000 : durum.konumMs });
    });
    p.setPlaybackRate(durum.hiz, 'high');
    if (basMs > 0) await p.seekTo(basMs / 1000);
    p.play();
    return true;
  } catch {
    if (durum.id === id) sesDurdur();
    return false;
  }
}

/** Dalgaya dokununca o ana gider (yalnız açık olan seste). */
export function sesSar(id: string, ms: number): void {
  if (durum.id !== id || !oynatici) return;
  oynatici.seekTo(ms / 1000).catch(() => {});
  yaz({ konumMs: ms });
}

/** 1x → 1,5x → 2x → 1x. Seçim sonraki seslerde de geçerlidir. */
export function sesHiziDegistir(): void {
  const hiz = HIZLAR[(HIZLAR.indexOf(durum.hiz) + 1) % HIZLAR.length];
  try {
    oynatici?.setPlaybackRate(hiz, 'high');
  } catch {}
  yaz({ hiz });
}
