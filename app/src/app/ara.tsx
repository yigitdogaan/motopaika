import { useLocalSearchParams, useRouter } from 'expo-router';

import { AkisArama } from '@/components/akis-arama';
import { useAkis } from '@/lib/akis';
import { filtrePaneliniAc } from '@/lib/akis-olay';

/** Akıştaki büyüteçle açılan arama sayfası. */
export default function Ara() {
  const router = useRouter();
  const { filtre } = useLocalSearchParams<{ filtre?: string }>();
  const { gonderiler } = useAkis();
  return (
    <AkisArama
      gorunur
      onKapat={() => router.back()}
      gonderiler={gonderiler}
      filtreSayisi={Number(filtre) || 0}
      onFiltre={() => {
        router.back();
        setTimeout(filtrePaneliniAc, 320);
      }}
    />
  );
}
