import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { palette } from '@/theme';

/** Roteri logosundaki "R" harfi (iki parça: gövde + bacak). Sınırlar: 437 × 413,5. */
export const R_YOLU =
  'M0,0 H308 A129,129 0 0 1 308,258 H283 V174 H304.5 A43.5,43.5 0 0 0 304.5,87 H87 V413.5 H0 Z M127,128.5 H214 A198,198 0 0 0 437,324.9 V413.5 H412 A285,285 0 0 1 127,128.5 Z';

export function RHarfi({ boyut, renk }: { boyut: number; renk: string }) {
  return (
    <Svg width={(boyut * 437) / 413.5} height={boyut} viewBox="0 0 437 413.5" accessibilityLabel="Roteri">
      <Path d={R_YOLU} fill={renk} fillRule="nonzero" />
    </Svg>
  );
}

const SARI = palette.dark.primary;
const ZEMIN = palette.dark.bg;
const EN_AZ_MS = 2600;
const SURE = 2700; // ana zaman çizelgesi (ms)
const an = (ms: number) => ms / SURE;
const f = (v: number) => v.toFixed(2);

type Nokta = { x: number; y: number };

// ---- Arka plan: 390 × 844 birimlik alanda silik, dolaşan rotalar ----

function kubik(p: Nokta[], t: number): Nokta {
  const u = 1 - t;
  return {
    x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
    y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y,
  };
}

/** [x0, y0, (c1x, c1y, c2x, c2y, x, y)…] → SVG yolu ve yaklaşık uzunluk. */
function rota(n: number[]) {
  let d = `M${n[0]} ${n[1]}`;
  let uzunluk = 0;
  let onceki: Nokta = { x: n[0], y: n[1] };
  for (let i = 2; i + 5 < n.length; i += 6) {
    const p = [onceki, { x: n[i], y: n[i + 1] }, { x: n[i + 2], y: n[i + 3] }, { x: n[i + 4], y: n[i + 5] }];
    d += ` C${n[i]} ${n[i + 1]} ${n[i + 2]} ${n[i + 3]} ${n[i + 4]} ${n[i + 5]}`;
    let a = onceki;
    for (let k = 1; k <= 24; k++) {
      const b = kubik(p, k / 24);
      uzunluk += Math.hypot(b.x - a.x, b.y - a.y);
      a = b;
    }
    onceki = p[3];
  }
  return { d, uzunluk };
}

// gec: çizilmeye başlama, kgec: üstündeki ışığın ilk çıkışı, tur: ışığın bir turu (ms)
const ROTALAR = [
  { ...rota([-30, 70, 60, 40, 120, 150, 210, 120, 300, 90, 340, 40, 420, 90]), gec: 0, kgec: 600, tur: 3400 },
  { ...rota([430, 236, 360, 256, 330, 186, 270, 214, 210, 242, 200, 284, 140, 256, 80, 228, 40, 196, -30, 236]), gec: 150, kgec: 1400, tur: 4000 },
  { ...rota([40, -20, 20, 120, 90, 200, 60, 320, 30, 440, 10, 470, 70, 560, 130, 650, 150, 700, 90, 870]), gec: 50, kgec: 200, tur: 4600 },
  { ...rota([360, -20, 330, 120, 384, 260, 344, 380, 304, 500, 300, 520, 352, 620, 404, 720, 400, 760, 330, 870]), gec: 250, kgec: 1000, tur: 4200 },
  { ...rota([-30, 650, 70, 620, 120, 710, 200, 690, 280, 670, 330, 610, 420, 660]), gec: 300, kgec: 1800, tur: 3600 },
  { ...rota([-30, 792, 90, 762, 170, 822, 250, 792, 330, 762, 360, 742, 420, 772]), gec: 100, kgec: 800, tur: 3800 },
];
/** Aşağıdan gelip R'nin başlangıç noktasına bağlanan yol. */
const GIRIS = rota([214, 880, 204, 770, 100, 716, 112, 610, 124, 504, 132, 530, 132, 478]);
const DURAKLAR: Nokta[] = [{ x: 210, y: 120 }, { x: 140, y: 256 }, { x: 60, y: 320 }, { x: 344, y: 380 }, { x: 200, y: 690 }, { x: 250, y: 792 }];

// ---- R: bir rota gibi sürülerek çizilir ----

const RS = 150 / 413.5;
const RX = 195 - (437 * RS) / 2;
const RY = 317;
const rx = (v: number) => RX + v * RS;
const ry = (v: number) => RY + v * RS;
const R_KALINLIK = 87 * RS;
// Harfin orta çizgileri (R birimleriyle): gövde yukarı, üst çizgi, kavis, geri dönüş; sonra bacak.
const YAY1 = Math.PI * 86;
const YAY2 = (Math.PI / 2) * 241.5;
const P1 = `M${f(rx(43.5))} ${f(ry(413.5))} V${f(ry(43.5))} H${f(rx(308))} A${f(86 * RS)} ${f(86 * RS)} 0 0 1 ${f(rx(308))} ${f(ry(215.5))} H${f(rx(283))}`;
const P2 = `M${f(rx(170.5))} ${f(ry(128.5))} A${f(241.5 * RS)} ${f(241.5 * RS)} 0 0 0 ${f(rx(412))} ${f(ry(370))} H${f(rx(437))}`;
const P1_UZ = (370 + 264.5 + YAY1 + 25) * RS;
const P2_UZ = (YAY2 + 25) * RS;

function p1Nokta(d: number): Nokta {
  if (d <= 370) return { x: 43.5, y: 413.5 - d };
  d -= 370;
  if (d <= 264.5) return { x: 43.5 + d, y: 43.5 };
  d -= 264.5;
  if (d <= YAY1) {
    const a = -Math.PI / 2 + d / 86;
    return { x: 308 + 86 * Math.cos(a), y: 129.5 + 86 * Math.sin(a) };
  }
  return { x: 308 - Math.min(d - YAY1, 25), y: 215.5 };
}
function p2Nokta(d: number): Nokta {
  if (d <= YAY2) {
    const a = Math.PI - d / 241.5;
    return { x: 412 + 241.5 * Math.cos(a), y: 128.5 + 241.5 * Math.sin(a) };
  }
  return { x: 412 + Math.min(d - YAY2, 25), y: 370 };
}
function ornekle(fn: (d: number) => Nokta, uzunluk: number) {
  const giris: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i <= 48; i++) {
    const n = fn((uzunluk * i) / 48);
    giris.push(i / 48);
    x.push(rx(n.x));
    y.push(ry(n.y));
  }
  return { giris, x, y };
}
const O1 = ornekle(p1Nokta, 370 + 264.5 + YAY1 + 25);
const O2 = ornekle(p2Nokta, YAY2 + 25);

const AnimPath = Animated.createAnimatedComponent(Path);
const AnimCircle = Animated.createAnimatedComponent(Circle);
const SUR = Easing.bezier(0.5, 0, 0.3, 1);
const CIZ = Easing.bezier(0.3, 0, 0.2, 1);

/**
 * Açılış katmanı: koyu zeminde silik rotalar çizilir ve üzerlerinde ışıklar dolaşır; aşağıdan gelen yol R'ye bağlanır,
 * R bir rota gibi önde giden bir noktayla sürülerek çizilir, varışta küçük bir halka açılır.
 * Oturum hazır olunca (en az 2,6 sn sonra) yumuşakça kaybolur; gecikirse ışıklar dolaşmayı sürdürür.
 */
export function AcilisKatmani({ hazir }: { hazir: boolean }) {
  const [zaman] = useState(() => new Animated.Value(0));
  const [isiklar] = useState(() => ROTALAR.map(() => new Animated.Value(0)));
  const [cikis] = useState(() => new Animated.Value(1));
  const [sureDoldu, setSureDoldu] = useState(false);
  const [bitti, setBitti] = useState(false);
  const { width, height } = useWindowDimensions();

  // Katman kaybolunca (bitti) tüm döngüler durdurulur: aksi halde ışıklar arka planda sonsuza dek döner.
  useEffect(() => {
    if (bitti) return;
    const anim = Animated.parallel([
      Animated.timing(zaman, { toValue: 1, duration: SURE, easing: Easing.linear, useNativeDriver: false }),
      ...isiklar.map((v, i) =>
        Animated.sequence([
          Animated.delay(400 + ROTALAR[i].kgec),
          Animated.loop(Animated.timing(v, { toValue: 1, duration: ROTALAR[i].tur, easing: Easing.linear, useNativeDriver: false })),
        ]),
      ),
    ]);
    anim.start();
    const t = setTimeout(() => setSureDoldu(true), EN_AZ_MS);
    return () => {
      anim.stop();
      clearTimeout(t);
    };
  }, [zaman, isiklar, bitti]);

  useEffect(() => {
    if (!hazir || !sureDoldu) return;
    Animated.timing(cikis, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => setBitti(true));
  }, [hazir, sureDoldu, cikis]);

  if (bitti) return null;

  const ara = (a: number, b: number, cikti: number[], easing?: (v: number) => number) =>
    zaman.interpolate({ inputRange: [an(a), an(b)], outputRange: cikti, easing, extrapolate: 'clamp' });
  const ciz1 = ara(350, 1500, [0, 1], SUR);
  const ciz2 = ara(1250, 2050, [0, 1], SUR);
  const dolu = ara(2050, 2300, [0, 1]);
  const izSonuk = ara(2050, 2300, [1, 0]);
  const gorun = (ciz: Animated.AnimatedInterpolation<number>) => ciz.interpolate({ inputRange: [0, 0.02, 0.92, 1], outputRange: [0, 1, 1, 0] });
  const nokta = (ciz: Animated.AnimatedInterpolation<number>, o: typeof O1) => ({
    cx: ciz.interpolate({ inputRange: o.giris, outputRange: o.x }),
    cy: ciz.interpolate({ inputRange: o.giris, outputRange: o.y }),
    op: gorun(ciz),
  });
  const n1 = nokta(ciz1, O1);
  const n2 = nokta(ciz2, O2);

  return (
    <Animated.View style={[styles.kap, { opacity: cikis }]} pointerEvents={hazir && sureDoldu ? 'none' : 'auto'} accessible accessibilityLabel="Roteri">
      <Svg width={width} height={height} viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        {/* Silik rotalar ve üzerlerinde dolaşan ışıklar */}
        {ROTALAR.map((r, i) => (
          <AnimPath
            key={`y${i}`}
            d={r.d}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.06}
            strokeWidth={1.5}
            strokeDasharray={[r.uzunluk, r.uzunluk]}
            strokeDashoffset={ara(r.gec, r.gec + 1400, [r.uzunluk, 0], CIZ)}
          />
        ))}
        {ROTALAR.map((r, i) => (
          <AnimPath
            key={`i${i}`}
            d={r.d}
            fill="none"
            stroke={SARI}
            strokeOpacity={0.38}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={[r.uzunluk * 0.07, r.uzunluk * 1.07]}
            strokeDashoffset={isiklar[i].interpolate({ inputRange: [0, 1], outputRange: [r.uzunluk * 0.07, -r.uzunluk] })}
          />
        ))}
        {DURAKLAR.map((d, i) => (
          <AnimCircle
            key={`d${i}`}
            cx={d.x}
            cy={d.y}
            r={3.2}
            fill={ZEMIN}
            stroke="#FFFFFF"
            strokeOpacity={0.14}
            strokeWidth={1.5}
            opacity={ara(600 + i * 100, 1200 + i * 100, [0, 1])}
          />
        ))}
        <AnimPath
          d={GIRIS.d}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.06}
          strokeWidth={1.5}
          strokeDasharray={[GIRIS.uzunluk, GIRIS.uzunluk]}
          strokeDashoffset={ara(0, 600, [GIRIS.uzunluk, 0], CIZ)}
        />
        <AnimPath
          d={GIRIS.d}
          fill="none"
          stroke={SARI}
          strokeOpacity={0.5}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={[GIRIS.uzunluk * 0.16, GIRIS.uzunluk * 1.2]}
          strokeDashoffset={ara(0, 420, [GIRIS.uzunluk * 0.16, -GIRIS.uzunluk], Easing.in(Easing.quad))}
        />

        {/* R'nin planı: kesikli gri rota ve başlangıç halkası */}
        <AnimPath d={P1} fill="none" stroke="#3A3A3A" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={[0.1, 9]} opacity={ara(0, 350, [0, 1])} />
        <AnimPath d={P2} fill="none" stroke="#3A3A3A" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={[0.1, 9]} opacity={ara(0, 350, [0, 1])} />
        <AnimCircle cx={rx(43.5)} cy={ry(413.5)} r={7} fill={ZEMIN} stroke="#8A8A8A" strokeWidth={2.5} opacity={ara(1600, 1900, [1, 0])} />

        {/* R'nin izi */}
        <AnimPath
          d={P1}
          fill="none"
          stroke={SARI}
          strokeWidth={R_KALINLIK}
          strokeLinejoin="miter"
          strokeDasharray={[P1_UZ + 1, P1_UZ + 1]}
          strokeDashoffset={ciz1.interpolate({ inputRange: [0, 1], outputRange: [P1_UZ + 1, 0] })}
          opacity={izSonuk}
        />
        <AnimPath
          d={P2}
          fill="none"
          stroke={SARI}
          strokeWidth={R_KALINLIK}
          strokeDasharray={[P2_UZ + 1, P2_UZ + 1]}
          strokeDashoffset={ciz2.interpolate({ inputRange: [0, 1], outputRange: [P2_UZ + 1, 0] })}
          opacity={izSonuk}
        />
        <AnimPath d={R_YOLU} transform={`translate(${f(RX)} ${RY}) scale(${RS.toFixed(5)})`} fill={SARI} opacity={dolu} />

        {/* Önde giden noktalar */}
        {[n1, n2].map((n, i) => (
          <AnimCircle key={`n${i}`} cx={n.cx} cy={n.cy} r={12} fill={SARI} fillOpacity={0.28} opacity={n.op} />
        ))}
        {[n1, n2].map((n, i) => (
          <AnimCircle key={`m${i}`} cx={n.cx} cy={n.cy} r={7} fill="#F5F5F5" opacity={n.op} />
        ))}

        {/* Varış halkası */}
        <AnimCircle
          cx={rx(424.5)}
          cy={ry(370)}
          r={ara(1950, 2650, [4, 32], Easing.out(Easing.quad))}
          fill="none"
          stroke={SARI}
          strokeWidth={2}
          strokeOpacity={zaman.interpolate({ inputRange: [an(1950), an(2090), an(2650)], outputRange: [0, 1, 0], extrapolate: 'clamp' })}
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kap: { ...StyleSheet.absoluteFill, backgroundColor: ZEMIN, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
});
