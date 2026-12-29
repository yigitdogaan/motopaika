import { Image } from 'expo-image';
import { useCallback, useRef, useState } from 'react';
import { Dimensions, FlatList, Modal, Platform, Pressable, Share, StatusBar, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KartFotoYakinlastir } from '@/components/foto-yakinlastirma';
import { Ikon } from '@/components/ikon';
import { YakinlastirilabilirFoto } from '@/components/yakinlastirilabilir-foto';
import { Avatar } from '@/components/ui/avatar';
import { useTheme } from '@/theme';

export type FotoSahibi = { ad: string; resmi?: boolean; avatarUrl?: string; alt?: string };

/** Gönderi fotoğrafları: tek fotoğrafta düz görsel, birden fazlada kaydırmalı galeri ve sayaç. Dokununca tam ekran açılır. */
export function FotoGalerisi({ adresler, yukseklik = 150, sahip }: { adresler: string[]; yukseklik?: number; sahip?: FotoSahibi }) {
  const c = useTheme();
  const [genislik, setGenislik] = useState(0);
  const [sayfa, setSayfa] = useState(0);
  const [tamEkran, setTamEkran] = useState<number | null>(null);

  const olc = useCallback((e: LayoutChangeEvent) => setGenislik(e.nativeEvent.layout.width), []);
  if (!adresler.length) return null;

  return (
    <View onLayout={olc} style={[styles.kap, { height: yukseklik, backgroundColor: c.kartIc }]}>
      {genislik > 0 ? (
        <FlatList
          data={adresler}
          keyExtractor={(u) => u}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={adresler.length > 1}
          onMomentumScrollEnd={(e) => setSayfa(Math.round(e.nativeEvent.contentOffset.x / genislik))}
          getItemLayout={(_, i) => ({ length: genislik, offset: genislik * i, index: i })}
          renderItem={({ item, index }) => (
            <KartFotoYakinlastir uri={item} yaricap={16}>
              <Pressable onPress={() => setTamEkran(index)} accessibilityRole="imagebutton" accessibilityLabel={`Fotoğraf ${index + 1} / ${adresler.length}, büyüt`}>
                <Image source={{ uri: item }} style={{ width: genislik, height: yukseklik }} contentFit="cover" transition={150} />
              </Pressable>
            </KartFotoYakinlastir>
          )}
        />
      ) : null}
      {adresler.length > 1 ? (
        <View style={styles.sayac} pointerEvents="none">
          <Ikon ad="galeri" boyut={13} renk="#FFFFFF" />
          <Text style={styles.sayacYazi}>{`${sayfa + 1}/${adresler.length}`}</Text>
        </View>
      ) : null}
      <FotoGoruntuleyici adresler={adresler} baslangic={tamEkran} sahip={sahip} onKapat={() => setTamEkran(null)} />
    </View>
  );
}

/** Tam ekran fotoğraf: siyah zemin; üstte kapat, “2 / 3” ve indir; altta paylaşan kişi ve küçük resim şeridi.
 * İki parmakla ve çift dokunuşla yakınlaştırılır; yakınken galeri kaymaz, yakın değilken aşağı çekince kapanır. */
export function FotoGoruntuleyici({ adresler, baslangic, sahip, onKapat }: { adresler: string[]; baslangic: number | null; sahip?: FotoSahibi; onKapat: () => void }) {
  const insets = useSafeAreaInsets();
  const [sira, setSira] = useState(0);
  const [yakin, setYakin] = useState(false);
  const [alan, setAlan] = useState(0);
  const liste = useRef<FlatList<string>>(null);
  const gen = Dimensions.get('window').width;
  const ac = baslangic !== null;
  const git = (i: number) => {
    setSira(i);
    liste.current?.scrollToOffset({ offset: i * gen, animated: true });
  };
  const indir = () => {
    const u = adresler[sira];
    if (!u) return;
    Share.share(Platform.OS === 'ios' ? { url: u } : { message: u }).catch(() => {});
  };
  return (
    <Modal
      visible={ac}
      transparent={false}
      animationType="fade"
      onRequestClose={onKapat}
      onShow={() => {
        setSira(baslangic ?? 0);
        setYakin(false);
      }}
      statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <GestureHandlerRootView style={styles.tam}>
        <View style={[styles.tamUst, { paddingTop: insets.top + 6 }]}>
          <Pressable onPress={onKapat} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.tamSimge}>
            <Ikon ad="kapat" boyut={25} renk="#FFFFFF" />
          </Pressable>
          <Text style={styles.tamSayac}>{adresler.length > 1 ? `${sira + 1} / ${adresler.length}` : ''}</Text>
          <Pressable onPress={indir} hitSlop={12} accessibilityRole="button" accessibilityLabel="Fotoğrafı kaydet ya da paylaş" style={styles.tamSimge}>
            <Ikon ad="indir" boyut={24} renk="#FFFFFF" />
          </Pressable>
        </View>
        {ac ? (
          <FlatList
            ref={liste}
            data={adresler}
            keyExtractor={(u) => u}
            horizontal
            pagingEnabled
            initialScrollIndex={baslangic ?? 0}
            getItemLayout={(_, i) => ({ length: gen, offset: gen * i, index: i })}
            onMomentumScrollEnd={(e) => setSira(Math.round(e.nativeEvent.contentOffset.x / gen))}
            showsHorizontalScrollIndicator={false}
            scrollEnabled={!yakin && adresler.length > 1}
            onLayout={(e) => setAlan(e.nativeEvent.layout.height)}
            style={{ flex: 1 }}
            renderItem={({ item, index }) => (
              <View style={{ width: gen, flex: 1, justifyContent: 'center' }}>
                {alan > 0 ? (
                  <YakinlastirilabilirFoto
                    uri={item}
                    en={gen}
                    boy={alan}
                    sifirla={sira}
                    onYakinlik={setYakin}
                    onKapat={onKapat}
                    erisimEtiketi={`Fotoğraf ${index + 1} / ${adresler.length}`}
                  />
                ) : null}
              </View>
            )}
          />
        ) : null}
        <View style={[styles.tamAlt, { paddingBottom: insets.bottom + 18 }]}>
          {sahip ? (
            <View style={styles.sahip}>
              <Avatar name={sahip.ad} uri={sahip.avatarUrl} size={34} resmi={sahip.resmi} />
              <View>
                <Text style={styles.sahipAd}>{sahip.ad}</Text>
                {sahip.alt ? <Text style={styles.sahipAlt}>{sahip.alt}</Text> : null}
              </View>
            </View>
          ) : null}
          {adresler.length > 1 ? (
            <View style={styles.seritler}>
              {adresler.map((u, i) => (
                <Pressable key={u} onPress={() => git(i)} accessibilityRole="button" accessibilityLabel={`Fotoğraf ${i + 1}`} style={[styles.kucuk, i === sira ? styles.kucukSecili : { opacity: 0.55 }]}>
                  <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  kap: { borderRadius: 16, overflow: 'hidden' },
  sayac: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)' },
  sayacYazi: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  tam: { flex: 1, backgroundColor: '#000000' },
  tamUst: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingBottom: 8 },
  tamSimge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  tamSayac: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  tamAlt: { paddingHorizontal: 18, paddingTop: 12, gap: 16 },
  sahip: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sahipAd: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  sahipAlt: { color: '#BDBDBD', fontSize: 12.5, marginTop: 1 },
  seritler: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  kucuk: { width: 56, height: 56, borderRadius: 10, overflow: 'hidden' },
  kucukSecili: { borderWidth: 2, borderColor: '#FFFFFF' },
});
