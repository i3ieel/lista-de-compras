// Paisagem animada de fundo por tema + saudação festiva letra a letra.
// Tudo desenhado com formas vetoriais (react-native-svg) e Animated com
// driver nativo: animações suaves e perceptíveis, sem salto nem piscada.
// Com "reduzir movimento" (prop ou ajuste do sistema) a cena fica estática.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import { paletteFor, type ThemeId } from './theme';

const SCREEN_H = Dimensions.get('window').height;

/* ---------------- utilidades de animação ---------------- */

/** Valor 0→1→0 em loop suave (vai e volta), para balanços e brilhos. */
function useOscillation(reduced: boolean, duration: number, delay = 0) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {
      value.setValue(0.5);
      return;
    }
    value.setValue(0);
    const half = duration / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 1, duration: half,
          easing: Easing.inOut(Easing.sin), useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 0, duration: half,
          easing: Easing.inOut(Easing.sin), useNativeDriver: true,
        }),
      ]),
    );
    const anim = delay > 0
      ? Animated.sequence([Animated.delay(delay), loop])
      : loop;
    anim.start();
    return () => anim.stop();
  }, [reduced, duration, delay, value]);
  return value;
}

/** Valor 0→1 em loop contínuo, começando na fase dada (partículas). */
function useCycle(reduced: boolean, duration: number, phase = 0) {
  const value = useRef(new Animated.Value(phase)).current;
  useEffect(() => {
    if (reduced) {
      value.setValue(phase);
      return;
    }
    let cancelled = false;
    const running: Animated.CompositeAnimation[] = [];
    const loopFromStart = () => {
      if (cancelled) return;
      value.setValue(0);
      const anim = Animated.timing(value, {
        toValue: 1, duration, easing: Easing.linear, useNativeDriver: true,
      });
      running.push(anim);
      anim.start(({ finished }) => { if (finished) loopFromStart(); });
    };
    value.setValue(phase);
    const first = Animated.timing(value, {
      toValue: 1,
      duration: Math.max(1, duration * (1 - phase)),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    running.push(first);
    first.start(({ finished }) => { if (finished) loopFromStart(); });
    return () => {
      cancelled = true;
      running.forEach((a) => a.stop());
    };
  }, [reduced, duration, phase, value]);
  return value;
}

/** Pseudo-aleatório estável por semente: a cena não muda a cada render. */
function seeded(seed: number) {
  let s = (seed * 2654435761) % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/* ---------------- partículas ambiente ---------------- */

type ParticleKind =
  | 'snow' | 'spark' | 'confetti' | 'petal' | 'ember' | 'mist' | 'leaf';

interface ParticleSpec {
  x: number; // % da largura
  top: number; // % da altura (só névoa)
  size: number;
  color: string;
  opacity: number;
  duration: number;
  phase: number;
  drift: number;
  spin: number;
}

function particleSpecs(kind: ParticleKind, colors: string[]): ParticleSpec[] {
  const count = kind === 'mist' ? 6 : kind === 'snow' ? 26 : 20;
  const rnd = seeded(kind.length * 977 + count * 31);
  return Array.from({ length: count }, (_, i) => {
    const base: ParticleSpec = {
      x: rnd() * 100,
      top: 55 + rnd() * 38,
      size: 5,
      color: colors[i % colors.length],
      opacity: 0.7,
      duration: 12000,
      phase: rnd(),
      drift: (rnd() - 0.5) * 44,
      spin: 0,
    };
    switch (kind) {
      case 'snow':
        return { ...base, size: 3 + rnd() * 4.5, opacity: 0.45 + rnd() * 0.5,
          duration: 9000 + rnd() * 7000 };
      case 'spark':
        return { ...base, size: 3 + rnd() * 4, opacity: 0.5 + rnd() * 0.5,
          duration: 7000 + rnd() * 6000 };
      case 'confetti':
        return { ...base, size: 6 + rnd() * 5, opacity: 0.65 + rnd() * 0.35,
          duration: 6500 + rnd() * 4500, spin: (rnd() > 0.5 ? 1 : -1) * (1 + rnd() * 2) };
      case 'petal':
        return { ...base, size: 8 + rnd() * 7, opacity: 0.5 + rnd() * 0.4,
          duration: 11000 + rnd() * 7000, drift: (rnd() - 0.5) * 90,
          spin: (rnd() > 0.5 ? 1 : -1) * (0.5 + rnd()) };
      case 'ember':
        return { ...base, x: 32 + rnd() * 36, size: 3 + rnd() * 4,
          opacity: 0.55 + rnd() * 0.45, duration: 4200 + rnd() * 3800,
          drift: (rnd() - 0.5) * 70 };
      case 'mist':
        return { ...base, size: 130 + rnd() * 130, opacity: 0.16 + rnd() * 0.14,
          duration: 16000 + rnd() * 12000, drift: 70 + rnd() * 60 };
      case 'leaf':
        return { ...base, size: 7 + rnd() * 6, opacity: 0.4 + rnd() * 0.4,
          duration: 12000 + rnd() * 8000, drift: (rnd() - 0.5) * 80,
          spin: (rnd() > 0.5 ? 1 : -1) * (0.6 + rnd()) };
    }
  });
}

function ParticleShape({ kind, spec }: { kind: ParticleKind; spec: ParticleSpec }) {
  const { size, color } = spec;
  if (kind === 'confetti') {
    return <View style={{ width: size, height: size * 1.55, borderRadius: 2, backgroundColor: color }} />;
  }
  if (kind === 'petal' || kind === 'leaf') {
    return (
      <View style={{
        width: size, height: size * 1.35, backgroundColor: color,
        borderTopLeftRadius: size, borderBottomRightRadius: size,
        borderTopRightRadius: size * 0.25, borderBottomLeftRadius: size * 0.25,
      }} />
    );
  }
  if (kind === 'mist') {
    return (
      <View style={{
        width: size, height: size * 0.34, borderRadius: size / 2,
        backgroundColor: color,
      }} />
    );
  }
  if (kind === 'spark') {
    return (
      <View style={{
        width: size, height: size, backgroundColor: color,
        transform: [{ rotate: '45deg' }], borderRadius: 1,
      }} />
    );
  }
  // snow / ember: bolinha
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

function Particle({ kind, spec, reduced }: {
  kind: ParticleKind; spec: ParticleSpec; reduced: boolean;
}) {
  const cycle = useCycle(reduced, spec.duration, spec.phase);
  const rise = kind === 'ember' || kind === 'spark';
  const translateY = kind === 'mist'
    ? cycle.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -10, 0] })
    : cycle.interpolate({
        inputRange: [0, 1],
        outputRange: rise ? [30, -(SCREEN_H + 40)] : [-40, SCREEN_H + 40],
      });
  const translateX = kind === 'mist'
    ? cycle.interpolate({ inputRange: [0, 1], outputRange: [-spec.drift, spec.drift] })
    : cycle.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: [0, spec.drift, 0, -spec.drift, 0],
      });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: `${spec.x}%`,
        ...(kind === 'mist'
          ? { top: `${spec.top}%` }
          : rise ? { bottom: -14 } : { top: -14 }),
        opacity: cycle.interpolate({
          inputRange: [0, 0.08, 0.92, 1],
          outputRange: [0, spec.opacity, spec.opacity, 0],
        }),
        transform: [
          { translateY },
          { translateX },
          ...(spec.spin
            ? [{
                rotate: cycle.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', `${spec.spin * 360}deg`],
                }),
              }]
            : []),
        ],
      }}
    >
      <ParticleShape kind={kind} spec={spec} />
    </Animated.View>
  );
}

function Particles({ kind, colors, reduced }: {
  kind: ParticleKind; colors: string[]; reduced: boolean;
}) {
  const specs = useMemo(() => particleSpecs(kind, colors), [kind, colors]);
  if (reduced) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {specs.map((spec, i) => (
        <Particle key={i} kind={kind} spec={spec} reduced={reduced} />
      ))}
    </View>
  );
}

/* ---------------- peças animadas sobre a cena ---------------- */

interface SwayProps {
  reduced: boolean;
  duration: number;
  delay?: number;
  tx?: [number, number];
  ty?: [number, number];
  scale?: [number, number];
  scaleY?: [number, number];
  opacity?: [number, number];
  style?: ViewStyle;
  children: React.ReactNode;
}

/** Envolve uma peça e a faz balançar/pulsar suavemente em loop. */
function Sway({ reduced, duration, delay = 0, tx, ty, scale, scaleY, opacity, style, children }: SwayProps) {
  const v = useOscillation(reduced, duration, delay);
  const range = (r: [number, number]) =>
    v.interpolate({ inputRange: [0, 1], outputRange: r });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        {
          ...(opacity ? { opacity: range(opacity) } : null),
          transform: [
            ...(tx ? [{ translateX: range(tx) }] : []),
            ...(ty ? [{ translateY: range(ty) }] : []),
            ...(scale ? [{ scale: range(scale) }] : []),
            ...(scaleY ? [{ scaleY: range(scaleY) }] : []),
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Bolinha de luz piscando devagar (luzinhas de Natal, brilhos). */
function TwinkleDot({ left, top, color, size, duration, delay, reduced }: {
  left: string; top: string; color: string; size: number;
  duration: number; delay: number; reduced: boolean;
}) {
  return (
    <Sway
      reduced={reduced} duration={duration} delay={delay}
      opacity={[0.3, 1]} scale={[0.75, 1.3]}
      style={{
        position: 'absolute', left: left as ViewStyle['left'],
        top: top as ViewStyle['top'], marginLeft: -size / 2, marginTop: -size / 2,
      }}
    >
      <View style={{
        width: size, height: size, borderRadius: size / 2, backgroundColor: color,
        shadowColor: color, shadowOpacity: 0.9, shadowRadius: 6,
        shadowOffset: { width: 0, height: 0 }, elevation: 3,
      }} />
    </Sway>
  );
}

/** Anel de fogo de artifício expandindo e desvanecendo, em loop. */
function FireworkRing({ left, top, color, size, duration, phase, reduced }: {
  left: string; top: string; color: string; size: number;
  duration: number; phase: number; reduced: boolean;
}) {
  const cycle = useCycle(reduced, duration, phase);
  if (reduced) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: left as ViewStyle['left'],
        top: top as ViewStyle['top'],
        width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2,
        borderRadius: size / 2, borderWidth: 2.5, borderColor: color,
        borderStyle: 'dotted',
        opacity: cycle.interpolate({
          inputRange: [0, 0.12, 0.75, 1], outputRange: [0, 0.95, 0.55, 0],
        }),
        transform: [{
          scale: cycle.interpolate({
            inputRange: [0, 1], outputRange: [0.22, 1.45],
          }),
        }],
      }}
    />
  );
}

/** Raios de sol girando bem devagar. */
function SunRays({ left, top, size, color, reduced }: {
  left: string; top: string; size: number; color: string; reduced: boolean;
}) {
  const cycle = useCycle(reduced, 60000, 0);
  const rays = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: left as ViewStyle['left'],
        top: top as ViewStyle['top'],
        width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2,
        opacity: 0.55,
        transform: [{
          rotate: cycle.interpolate({
            inputRange: [0, 1], outputRange: ['0deg', '360deg'],
          }),
        }],
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {rays.map((a, i) => (
          <Path
            key={i}
            d={`M${50 + Math.cos(a) * 34} ${50 + Math.sin(a) * 34} L${50 + Math.cos(a) * 47} ${50 + Math.sin(a) * 47}`}
            stroke={color} strokeWidth={4} strokeLinecap="round"
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

function CloudShape({ width, color, opacity }: {
  width: number; color: string; opacity: number;
}) {
  const h = width * 0.42;
  return (
    <Svg width={width} height={h} viewBox="0 0 120 50">
      <Ellipse cx={38} cy={36} rx={30} ry={13} fill={color} opacity={opacity} />
      <Ellipse cx={66} cy={27} rx={26} ry={17} fill={color} opacity={opacity} />
      <Ellipse cx={90} cy={37} rx={24} ry={11} fill={color} opacity={opacity} />
    </Svg>
  );
}

function BatShape({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 0.45} viewBox="0 0 60 27">
      <Path
        d="M2 12 Q14 0 26 8 Q30 4 34 8 Q46 0 58 12 Q47 15 40 20 Q34 15 30 22 Q26 15 20 20 Q13 15 2 12Z"
        fill="#14081f"
      />
    </Svg>
  );
}

/* ---------------- desenho estático da paisagem ---------------- */

interface SceneColors {
  sky1: string; sky2: string; far: string; mid: string; near: string; ground: string;
}

const SCENES: Record<ThemeId, {
  light: SceneColors; dark: SceneColors;
  particles: ParticleKind; particleColors: string[];
}> = {
  padrao: {
    light: { sky1: '#bfe3f2', sky2: '#eef7e8', far: '#a8cfa0', mid: '#7fb873', near: '#4e8f4a', ground: '#3c7a3c' },
    dark: { sky1: '#0a1a24', sky2: '#12301f', far: '#173d28', mid: '#1d4d30', near: '#143a22', ground: '#0f2c19' },
    particles: 'leaf', particleColors: ['#a5d6a7', '#c5e1a5', '#fff59d'],
  },
  natal: {
    light: { sky1: '#a9c8e8', sky2: '#fdeee6', far: '#c9d9ec', mid: '#e8f0f8', near: '#f7fafc', ground: '#ffffff' },
    dark: { sky1: '#081a14', sky2: '#2a1c10', far: '#16324a', mid: '#1d4258', near: '#dbe9f2', ground: '#eef5fa' },
    particles: 'snow', particleColors: ['#ffffff', '#eaf4ff', '#ffd9d9'],
  },
  'ano-novo': {
    light: { sky1: '#8fa3d9', sky2: '#f6e3c5', far: '#6b7bb5', mid: '#46539c', near: '#2c3570', ground: '#1d2450' },
    dark: { sky1: '#05081f', sky2: '#141b45', far: '#1a2150', mid: '#12173c', near: '#0c102c', ground: '#070a20' },
    particles: 'spark', particleColors: ['#ffd54f', '#fff59d', '#ffb300', '#ffffff'],
  },
  carnaval: {
    light: { sky1: '#ffd9ec', sky2: '#fff3d6', far: '#f2a7c3', mid: '#d96ba0', near: '#a63d7d', ground: '#7c2d5e' },
    dark: { sky1: '#1c0a2e', sky2: '#3d1450', far: '#4a1e5e', mid: '#38154a', near: '#2a0f3a', ground: '#1d0a2a' },
    particles: 'confetti', particleColors: ['#e91e63', '#f2b705', '#00acc1', '#7b1fa2', '#43a047'],
  },
  pascoa: {
    light: { sky1: '#bfe6f5', sky2: '#fdf3d8', far: '#c4e3b8', mid: '#9ed08e', near: '#6fae62', ground: '#548c4b' },
    dark: { sky1: '#101a2e', sky2: '#23331f', far: '#27402c', mid: '#1e3524', near: '#16281a', ground: '#101f13' },
    particles: 'petal', particleColors: ['#f8bbd0', '#fff3e0', '#d1c4e9', '#ffffff'],
  },
  'festa-junina': {
    light: { sky1: '#f7b267', sky2: '#fde8c9', far: '#c98a4b', mid: '#9c6b35', near: '#6f4a22', ground: '#4f3416' },
    dark: { sky1: '#140b24', sky2: '#3a1c10', far: '#40260f', mid: '#301b0a', near: '#221207', ground: '#170c04' },
    particles: 'ember', particleColors: ['#ff9800', '#ff5722', '#ffc107'],
  },
  halloween: {
    light: { sky1: '#b8a6d9', sky2: '#f2d7c4', far: '#7d6ba8', mid: '#57457e', near: '#392a57', ground: '#271b3d' },
    dark: { sky1: '#070312', sky2: '#1c0f33', far: '#241243', mid: '#180b30', near: '#100722', ground: '#0a0416' },
    particles: 'mist', particleColors: ['rgba(205,195,235,0.9)'],
  },
};

function Pine({ x, y, s, c }: { x: number; y: number; s: number; c: string }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Polygon points="0,-48 13,-17 -13,-17" fill={c} />
      <Polygon points="0,-35 16,-2 -16,-2" fill={c} />
      <Rect x={-2.5} y={-2} width={5} height={9} fill="#5d4037" />
    </G>
  );
}

function Tree({ x, y, s, c }: { x: number; y: number; s: number; c: string }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Rect x={-2} y={-16} width={4} height={18} fill="#5d4037" />
      <Circle cx={0} cy={-27} r={15} fill={c} />
      <Circle cx={-11} cy={-18} r={10} fill={c} />
      <Circle cx={11} cy={-18} r={10} fill={c} />
    </G>
  );
}

function Palm({ x, y, s, c }: { x: number; y: number; s: number; c: string }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Path d="M0 0 Q-4 -34 4 -58" stroke="#6d4c41" strokeWidth={5} fill="none" strokeLinecap="round" />
      {[-52, -30, -8, 16, 40].map((dx, i) => (
        <Path
          key={i}
          d={`M4 -58 Q${4 + dx * 0.6} ${-74 + Math.abs(dx) * 0.12} ${4 + dx} ${-58 + Math.abs(dx) * 0.42}`}
          stroke={c} strokeWidth={4.5} fill="none" strokeLinecap="round"
        />
      ))}
      <Circle cx={0} cy={-54} r={4} fill="#8d6e63" />
      <Circle cx={9} cy={-52} r={4} fill="#8d6e63" />
    </G>
  );
}

function Stars({ n = 26, c = '#ffffff' }: { n?: number; c?: string }) {
  return (
    <G>
      {Array.from({ length: n }, (_, i) => (
        <Circle
          key={i} cx={(i * 83) % 400} cy={(i * 47) % 300}
          r={i % 3 === 0 ? 1.8 : 1.1} fill={c} opacity={0.55 + (i % 4) * 0.12}
        />
      ))}
    </G>
  );
}

function Bunting({ y, colors }: { y: number; colors: string[] }) {
  return (
    <G>
      <Path d={`M-10 ${y} Q200 ${y + 46} 410 ${y}`} stroke="rgba(60,40,20,0.55)" strokeWidth={1.6} fill="none" />
      {Array.from({ length: 13 }, (_, i) => {
        const x = 8 + i * 32;
        const sag = Math.sin((i / 12) * Math.PI) * 34;
        return (
          <Polygon
            key={i}
            points={`${x},${y + sag} ${x + 20},${y + sag + 2} ${x + 10},${y + sag + 22}`}
            fill={colors[i % colors.length]} opacity={0.92}
          />
        );
      })}
    </G>
  );
}

function Hills({ c }: { c: SceneColors }) {
  return (
    <>
      <Path d="M0 560 Q110 500 220 545 T400 530 V800 H0Z" fill={c.far} opacity={0.75} />
      <Path d="M0 640 Q130 575 260 625 T400 610 V800 H0Z" fill={c.mid} opacity={0.9} />
      <Path d="M0 720 Q150 665 290 710 T400 700 V800 H0Z" fill={c.near} />
      <Path d="M0 768 Q200 735 400 762 V800 H0Z" fill={c.ground} />
    </>
  );
}

function SceneArt({ theme, dark, c }: { theme: ThemeId; dark: boolean; c: SceneColors }) {
  if (theme === 'natal') {
    return (
      <>
        {dark && <Stars />}
        <Circle cx={332} cy={92} r={30} fill={dark ? '#f5eed6' : '#fff6d8'} opacity={0.95} />
        <Circle cx={320} cy={84} r={26} fill={c.sky1} opacity={dark ? 0.35 : 0.18} />
        <Hills c={c} />
        <Pine x={36} y={668} s={1.15} c={dark ? '#14532d' : '#1e6b3a'} />
        <Pine x={76} y={694} s={0.85} c={dark ? '#14532d' : '#257a42'} />
        <Pine x={322} y={696} s={0.8} c={dark ? '#14532d' : '#257a42'} />
        {/* cabana com janelas acesas */}
        <G transform="translate(150 694)">
          <Rect x={-34} y={-26} width={68} height={42} rx={3} fill="#6d4525" />
          <Polygon points="-42,-26 0,-54 42,-26" fill="#8e1414" />
          <Polygon points="-42,-26 0,-54 42,-26 34,-26 0,-47 -34,-26" fill="#ffffff" opacity={0.9} />
          <Rect x={-24} y={-16} width={14} height={14} fill="#ffd54f" />
          <Rect x={12} y={-16} width={14} height={14} fill="#ffd54f" />
          <Rect x={-5} y={-12} width={11} height={28} fill="#4e342e" />
          <Rect x={20} y={-50} width={9} height={18} fill="#795548" />
          <Circle cx={26} cy={-58} r={5} fill="#ffffff" opacity={0.55} />
          <Circle cx={32} cy={-70} r={7} fill="#ffffff" opacity={0.4} />
        </G>
        {/* árvore enfeitada */}
        <G transform="translate(282 716)">
          <Polygon points="0,-118 26,-66 -26,-66" fill={dark ? '#0f4427' : '#17603a'} />
          <Polygon points="0,-92 34,-34 -34,-34" fill={dark ? '#14532d' : '#1e6b3a'} />
          <Polygon points="0,-62 40,-2 -40,-2" fill={dark ? '#14532d' : '#257a42'} />
          <Rect x={-4} y={-2} width={8} height={12} fill="#5d4037" />
          <Polygon points="0,-134 4,-122 16,-122 6,-114 10,-102 0,-109 -10,-102 -6,-114 -16,-122 -4,-122" fill="#ffd54f" />
          {[[-14, -78], [12, -84], [0, -64], [-22, -42], [20, -48], [-8, -26], [14, -18], [-26, -14]].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={4} fill={['#ff5252', '#ffd54f', '#40c4ff', '#ff80ab'][i % 4]} />
          ))}
          <Path d="M-24 -70 Q0 -56 24 -72 M-32 -38 Q0 -22 32 -40" stroke="#ffd54f" strokeWidth={2.4} fill="none" opacity={0.85} />
        </G>
        {/* fio das luzinhas (as bolinhas piscam na camada animada) */}
        <Path d="M-6 150 Q200 208 406 140" stroke="rgba(40,60,40,0.5)" strokeWidth={1.5} fill="none" />
      </>
    );
  }
  if (theme === 'ano-novo') {
    const bursts: [number, number, string][] = [
      [90, 140, '#ffd54f'], [304, 104, '#ff8a80'], [202, 196, '#82b1ff'],
    ];
    const buildings: [number, number][] = [
      [0, 120], [42, 170], [88, 100], [130, 200], [182, 140],
      [228, 185], [278, 110], [322, 165], [364, 130],
    ];
    return (
      <>
        <Stars n={42} c="#fff9c4" />
        {bursts.map(([cx, cy, col], k) => (
          <G key={k}>
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * Math.PI * 2;
              return (
                <Circle
                  key={i} cx={cx + Math.cos(a) * 34} cy={cy + Math.sin(a) * 34}
                  r={2.6} fill={col} opacity={0.9}
                />
              );
            })}
            <Circle cx={cx} cy={cy} r={3.5} fill="#ffffff" />
          </G>
        ))}
        <Hills c={c} />
        {buildings.map(([x, h], i) => (
          <G key={i}>
            <Rect x={x} y={800 - h} width={40} height={h} fill={c.near} />
            {Array.from({ length: 14 }, (_, j) => (
              <Rect
                key={j} x={x + 6 + (j % 3) * 12}
                y={800 - h + 12 + Math.floor(j / 3) * 22}
                width={6} height={8}
                fill={(i + j) % 3 === 0 ? '#263238' : '#ffd54f'} opacity={0.92}
              />
            ))}
          </G>
        ))}
      </>
    );
  }
  if (theme === 'carnaval') {
    const houses: [number, string][] = [
      [8, '#f8bbd0'], [78, '#ffe082'], [286, '#b2dfdb'], [348, '#d1c4e9'],
    ];
    return (
      <>
        <Circle cx={56} cy={86} r={28} fill="#fff59d" opacity={0.95} />
        {/* fitas ondulando */}
        {['#e91e63', '#00acc1', '#f2b705'].map((col, i) => (
          <Path
            key={i}
            d={`M${-20 + i * 26} ${300 + i * 54} Q110 ${262 + i * 54} 210 ${304 + i * 54} T430 ${292 + i * 54}`}
            stroke={col} strokeWidth={7} fill="none" opacity={0.4} strokeLinecap="round"
          />
        ))}
        <Bunting y={70} colors={['#e91e63', '#f2b705', '#00acc1', '#7b1fa2', '#43a047']} />
        <Bunting y={128} colors={['#00acc1', '#fb8c00', '#e91e63', '#fdd835']} />
        <Hills c={c} />
        {houses.map(([x, col], i) => (
          <G key={i} transform={`translate(${x} 704)`}>
            <Rect x={0} y={-58} width={52} height={74} fill={dark ? c.mid : col} opacity={0.95} />
            <Polygon points="-4,-58 26,-82 56,-58" fill={c.near} />
            <Rect x={8} y={-42} width={13} height={16} fill="#fff8e1" />
            <Rect x={31} y={-42} width={13} height={16} fill="#fff8e1" />
            <Rect x={19} y={-16} width={15} height={32} fill="#5d4037" />
          </G>
        ))}
        <Palm x={160} y={724} s={1.05} c={dark ? '#1e5d34' : '#2e8b57'} />
        <Palm x={248} y={732} s={0.85} c={dark ? '#1e5d34' : '#359e63'} />
      </>
    );
  }
  if (theme === 'pascoa') {
    const eggs: [number, string][] = [[108, '#f06292'], [196, '#4fc3f7'], [252, '#ffb74d']];
    return (
      <>
        <Circle cx={338} cy={84} r={30} fill="#fff59d" />
        <Ellipse cx={90} cy={96} rx={46} ry={16} fill="#ffffff" opacity={dark ? 0.25 : 0.8} />
        <Ellipse cx={238} cy={142} rx={56} ry={18} fill="#ffffff" opacity={dark ? 0.18 : 0.65} />
        <Hills c={c} />
        <Tree x={44} y={694} s={1.1} c={dark ? '#2e5d34' : '#7cb668'} />
        <Tree x={362} y={684} s={1.25} c={dark ? '#27522d' : '#6aa85a'} />
        {Array.from({ length: 22 }, (_, i) => (
          <Circle
            key={i} cx={(i * 67) % 400} cy={702 + ((i * 29) % 84)} r={3}
            fill={['#f48fb1', '#fff59d', '#ce93d8', '#ffffff'][i % 4]} opacity={0.95}
          />
        ))}
        {eggs.map(([x, col], i) => (
          <G key={i} transform={`translate(${x} 754)`}>
            <Ellipse cx={0} cy={0} rx={13} ry={17} fill={col} />
            <Path d="M-13 -3 Q0 -11 13 -3" stroke="#ffffff" strokeWidth={3} fill="none" />
            <Path d="M-12 6 Q0 -2 12 6" stroke="#ffffff" strokeWidth={3} fill="none" opacity={0.8} />
          </G>
        ))}
      </>
    );
  }
  if (theme === 'festa-junina') {
    return (
      <>
        {dark && <Stars n={22} />}
        <Circle cx={330} cy={90} r={27} fill={dark ? '#f5eed6' : '#ffb74d'} />
        <Bunting y={76} colors={['#e53935', '#fdd835', '#43a047', '#fb8c00', '#1e88e5']} />
        <Bunting y={140} colors={['#fdd835', '#e53935', '#1e88e5', '#fb8c00']} />
        <Hills c={c} />
        {/* cerca */}
        {Array.from({ length: 9 }, (_, i) => (
          <Rect key={i} x={6 + i * 46} y={730} width={7} height={40} rx={2} fill="#6d4525" opacity={0.9} />
        ))}
        <Rect x={0} y={742} width={400} height={5} fill="#795548" opacity={0.9} />
        <Tree x={40} y={692} s={1} c={dark ? '#1e3a1c' : '#558b2f'} />
        <Tree x={362} y={688} s={1.1} c={dark ? '#1e3a1c' : '#558b2f'} />
        {/* base da fogueira (a chama tremula na camada animada) */}
        <G transform="translate(200 772)">
          <Ellipse cx={0} cy={8} rx={46} ry={10} fill="#000000" opacity={0.22} />
          <Path d="M-34 10 L34 -8 M-34 -8 L34 10" stroke="#5d4037" strokeWidth={9} strokeLinecap="round" />
          {[-40, -20, 0, 20, 40].map((x, i) => (
            <Circle key={i} cx={x} cy={12} r={6} fill="#8d8d8d" opacity={0.9} />
          ))}
        </G>
      </>
    );
  }
  if (theme === 'halloween') {
    const pumpkins: [number, number, number][] = [[204, 764, 17], [246, 774, 13]];
    return (
      <>
        <Stars n={30} />
        {/* lua cheia */}
        <Circle cx={322} cy={96} r={44} fill="#f2e3a1" opacity={0.22} />
        <Circle cx={322} cy={96} r={36} fill="#f2e3a1" />
        <Circle cx={310} cy={86} r={6} fill="#e0cd8a" opacity={0.8} />
        <Circle cx={334} cy={108} r={4.5} fill="#e0cd8a" opacity={0.8} />
        {/* morcegos parados ao longe (os da frente voam na camada animada) */}
        {[[70, 150], [150, 104], [232, 160]].map(([x, y], i) => (
          <Path
            key={i}
            d={`M${x - 18} ${y} Q${x - 7} ${y - 9} ${x} ${y - 2} Q${x + 7} ${y - 9} ${x + 18} ${y} Q${x + 7} ${y + 3} ${x} ${y + 6} Q${x - 7} ${y + 3} ${x - 18} ${y}Z`}
            fill="#14081f" opacity={0.85}
          />
        ))}
        <Hills c={c} />
        {/* casa mal-assombrada */}
        <G transform="translate(96 718)">
          <Rect x={-40} y={-64} width={80} height={72} fill="#1d1030" />
          <Polygon points="-48,-64 0,-104 48,-64" fill="#12081f" />
          <Rect x={24} y={-96} width={26} height={104} fill="#241540" />
          <Polygon points="20,-96 37,-126 54,-96" fill="#12081f" />
          <Rect x={-28} y={-48} width={15} height={19} fill="#ffb300" />
          <Rect x={12} y={-48} width={15} height={19} fill="#ffb300" opacity={0.85} />
          <Rect x={30} y={-80} width={13} height={16} fill="#ff8f00" />
          <Rect x={-8} y={-28} width={17} height={36} fill="#0d0518" />
          <Path d="M-48 -64 L-58 -84 M48 -64 L58 -80" stroke="#12081f" strokeWidth={4} strokeLinecap="round" />
        </G>
        {/* árvore seca */}
        <G transform="translate(338 726)" stroke="#14081f" strokeWidth={6} strokeLinecap="round" fill="none">
          <Path d="M0 24 L-4 -52" />
          <Path d="M-3 -34 L-34 -62 M-34 -62 L-44 -80 M-34 -62 L-22 -76" strokeWidth={4} />
          <Path d="M-4 -46 L26 -74 M26 -74 L36 -92 M26 -74 L14 -90" strokeWidth={4} />
        </G>
        {/* abóboras */}
        {pumpkins.map(([x, y, r], i) => (
          <G key={i}>
            <Ellipse cx={x} cy={y} rx={r} ry={r * 0.82} fill="#ef6c00" />
            <Rect x={x - 2.5} y={y - r - 5} width={5} height={8} fill="#33691e" />
            <Polygon points={`${x - 8},${y - 3} ${x - 2},${y - 3} ${x - 5},${y + 3}`} fill="#3e2723" />
            <Polygon points={`${x + 3},${y - 3} ${x + 9},${y - 3} ${x + 6},${y + 3}`} fill="#3e2723" />
            <Path d={`M${x - 9} ${y + 7} Q${x} ${y + 13} ${x + 9} ${y + 7}`} stroke="#3e2723" strokeWidth={2.6} fill="none" />
          </G>
        ))}
      </>
    );
  }
  // padrao: paisagem verde com sol, nuvens e árvores
  return (
    <>
      <Circle cx={52} cy={88} r={30} fill={dark ? '#e8e3c8' : '#ffd54f'} opacity={0.95} />
      <Ellipse cx={168} cy={104} rx={52} ry={17} fill="#ffffff" opacity={dark ? 0.16 : 0.85} />
      <Ellipse cx={308} cy={154} rx={62} ry={19} fill="#ffffff" opacity={dark ? 0.12 : 0.7} />
      <Hills c={c} />
      <Tree x={42} y={692} s={1.2} c={dark ? '#1e4d2a' : '#3e7d3a'} />
      <Tree x={96} y={718} s={0.85} c={dark ? '#275c34' : '#4e9448'} />
      <Tree x={358} y={686} s={1.3} c={dark ? '#1e4d2a' : '#3e7d3a'} />
      <Tree x={310} y={720} s={0.8} c={dark ? '#275c34' : '#4e9448'} />
      {Array.from({ length: 16 }, (_, i) => (
        <Circle
          key={i} cx={(i * 79) % 400} cy={718 + ((i * 23) % 70)} r={2.6}
          fill={['#fff59d', '#f8bbd0', '#ffffff'][i % 3]} opacity={0.9}
        />
      ))}
    </>
  );
}

/* ---------------- camada animada por tema ---------------- */

function AnimatedLayer({ theme, dark, reduced }: {
  theme: ThemeId; dark: boolean; reduced: boolean;
}) {
  if (theme === 'natal') {
    const colors = ['#ff5252', '#ffd54f', '#69f0ae', '#40c4ff'];
    return (
      <>
        {Array.from({ length: 13 }, (_, i) => {
          const left = 4 + i * 7.7;
          const top = 18.6 + Math.sin((i / 12) * Math.PI) * 4.6 - i * 0.12;
          return (
            <TwinkleDot
              key={i} left={`${left}%`} top={`${top}%`}
              color={colors[i % colors.length]} size={8}
              duration={1500 + (i % 4) * 420} delay={i * 190} reduced={reduced}
            />
          );
        })}
      </>
    );
  }
  if (theme === 'ano-novo') {
    return (
      <>
        <FireworkRing left="22%" top="17%" color="#ffd54f" size={96} duration={3400} phase={0} reduced={reduced} />
        <FireworkRing left="76%" top="13%" color="#ff8a80" size={84} duration={4100} phase={0.45} reduced={reduced} />
        <FireworkRing left="51%" top="25%" color="#82b1ff" size={76} duration={3800} phase={0.72} reduced={reduced} />
        <TwinkleDot left="38%" top="10%" color="#fff59d" size={6} duration={1800} delay={300} reduced={reduced} />
        <TwinkleDot left="64%" top="30%" color="#ffffff" size={5} duration={2200} delay={800} reduced={reduced} />
        <TwinkleDot left="12%" top="32%" color="#ffe082" size={5} duration={2000} delay={500} reduced={reduced} />
      </>
    );
  }
  if (theme === 'carnaval') {
    // guarda-chuva de frevo balançando sobre as casinhas
    return (
      <Sway
        reduced={reduced} duration={3200} ty={[0, -12]} tx={[-6, 6]}
        style={{ position: 'absolute', left: '50%', bottom: '8%', marginLeft: -48 }}
      >
        <Svg width={96} height={86} viewBox="0 0 96 86">
          <Path d="M48 6 L94 44 Q71 33 48 44 Q25 33 2 44Z" fill="#e91e63" />
          <Path d="M48 6 L71 38 Q59 33 48 44 Q37 33 25 38Z" fill="#f2b705" />
          <Path d="M48 40 L48 80" stroke="#6d4c41" strokeWidth={4} strokeLinecap="round" />
          <Circle cx={48} cy={5} r={4} fill="#00acc1" />
        </Svg>
      </Sway>
    );
  }
  if (theme === 'pascoa') {
    // orelhas de coelho espiando atrás da colina
    return (
      <Sway
        reduced={reduced} duration={3800} ty={[12, -8]}
        style={{ position: 'absolute', right: '13%', bottom: '5.5%' }}
      >
        <Svg width={78} height={98} viewBox="0 0 78 98">
          <Ellipse cx={24} cy={30} rx={11} ry={29} fill="#f5f0ea" transform="rotate(-9 24 30)" />
          <Ellipse cx={24} cy={32} rx={5.5} ry={20} fill="#f8bbd0" transform="rotate(-9 24 32)" />
          <Ellipse cx={54} cy={30} rx={11} ry={29} fill="#f5f0ea" transform="rotate(9 54 30)" />
          <Ellipse cx={54} cy={32} rx={5.5} ry={20} fill="#f8bbd0" transform="rotate(9 54 32)" />
          <Ellipse cx={39} cy={84} rx={27} ry={19} fill="#f5f0ea" />
          <Circle cx={29} cy={78} r={3} fill="#37474f" />
          <Circle cx={49} cy={78} r={3} fill="#37474f" />
          <Ellipse cx={39} cy={86} rx={4} ry={3} fill="#f48fb1" />
        </Svg>
      </Sway>
    );
  }
  if (theme === 'festa-junina') {
    // chama da fogueira tremulando
    return (
      <Sway
        reduced={reduced} duration={950} scaleY={[0.9, 1.12]} scale={[0.97, 1.05]}
        opacity={[0.92, 1]}
        style={{ position: 'absolute', left: '50%', bottom: '4.2%', marginLeft: -36 }}
      >
        <Svg width={72} height={104} viewBox="0 0 72 104">
          <Path d="M36 2 Q58 38 50 70 Q44 94 36 94 Q28 94 22 70 Q14 38 36 2Z" fill="#ff7043" opacity={0.95} />
          <Path d="M36 30 Q50 52 45 72 Q41 88 36 88 Q31 88 27 72 Q22 52 36 30Z" fill="#ffb300" />
          <Path d="M36 56 Q43 68 40 79 Q38 86 36 86 Q34 86 32 79 Q29 68 36 56Z" fill="#fff59d" />
        </Svg>
      </Sway>
    );
  }
  if (theme === 'halloween') {
    return (
      <>
        {/* brilho da lua pulsando */}
        <Sway
          reduced={reduced} duration={5200} opacity={[0.1, 0.24]} scale={[0.94, 1.08]}
          style={{
            position: 'absolute', left: '80.5%', top: '12%',
            width: 120, height: 120, marginLeft: -60, marginTop: -60,
            borderRadius: 60, backgroundColor: '#f2e3a1',
          }}
        >
          <View />
        </Sway>
        {/* morcegos voando de um lado para o outro */}
        <Sway
          reduced={reduced} duration={6800} tx={[-52, 52]} ty={[8, -14]}
          style={{ position: 'absolute', left: '26%', top: '15%' }}
        >
          <BatShape width={52} />
        </Sway>
        <Sway
          reduced={reduced} duration={8400} delay={1400} tx={[44, -44]} ty={[-6, 10]}
          style={{ position: 'absolute', left: '58%', top: '23%' }}
        >
          <BatShape width={40} />
        </Sway>
      </>
    );
  }
  // padrao: nuvens derivando e raios do sol girando devagar
  return (
    <>
      {!dark && <SunRays left="13%" top="11%" size={118} color="#f9a825" reduced={reduced} />}
      <Sway
        reduced={reduced} duration={15000} tx={[-26, 26]}
        style={{ position: 'absolute', left: '8%', top: '19%' }}
      >
        <CloudShape width={128} color="#ffffff" opacity={dark ? 0.14 : 0.55} />
      </Sway>
      <Sway
        reduced={reduced} duration={19000} delay={2000} tx={[30, -30]}
        style={{ position: 'absolute', right: '4%', top: '28%' }}
      >
        <CloudShape width={156} color="#ffffff" opacity={dark ? 0.1 : 0.45} />
      </Sway>
    </>
  );
}

/* ---------------- fundo completo ---------------- */

export function SceneryBackground({ theme, dark, reducedMotion }: {
  theme: ThemeId; dark: boolean; reducedMotion?: boolean;
}) {
  const [systemReduced, setSystemReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => { if (alive) setSystemReduced(v); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (v: boolean) => setSystemReduced(v),
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const reduced = reducedMotion ?? systemReduced;
  const scene = SCENES[theme] ?? SCENES.padrao;
  const c = dark ? scene.dark : scene.light;
  const pal = paletteFor(theme, dark);
  const skyId = `sky-${theme}-${dark ? 'd' : 'l'}`;
  const veilId = `veil-${theme}-${dark ? 'd' : 'l'}`;

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
      <Svg
        width="100%" height="100%" viewBox="0 0 400 800"
        preserveAspectRatio="xMidYMax slice"
      >
        <Defs>
          <LinearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.sky1} />
            <Stop offset="0.62" stopColor={c.sky2} />
            <Stop offset="1" stopColor={c.ground} />
          </LinearGradient>
          <LinearGradient id={veilId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={pal.bg} stopOpacity={0.96} />
            <Stop offset="0.55" stopColor={pal.bg} stopOpacity={0.55} />
            <Stop offset="1" stopColor={pal.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={400} height={800} fill={`url(#${skyId})`} />
        <SceneArt theme={theme} dark={dark} c={c} />
        {/* véu desvanecido no topo para os títulos respirarem */}
        <Rect x={0} y={0} width={400} height={300} fill={`url(#${veilId})`} />
      </Svg>
      <AnimatedLayer theme={theme} dark={dark} reduced={reduced} />
      <Particles
        kind={scene.particles}
        colors={scene.particleColors}
        reduced={reduced}
      />
      {/* véu geral bem leve: a paisagem fica discreta atrás do conteúdo */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: pal.bg, opacity: dark ? 0.2 : 0.16 },
        ]}
        pointerEvents="none"
      />
    </View>
  );
}

/* ---------------- saudação letra a letra ---------------- */

export function AnimatedGreeting({ text, color, animated = true }: {
  text: string; color: string; animated?: boolean;
}) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => { if (alive) setReduced(v); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (v: boolean) => setReduced(v),
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  // Um único ciclo de ~4s: cada letra tem seu pico dentro do ciclo,
  // formando a onda; piso de opacidade 0.85 (letra nunca apaga,
  // bug beta.4: parecia texto quebrado), subida curta e suave.
  const progress = useCycle(reduced || !animated, 5200, 0);
  const chars = useMemo(() => text.split(''), [text]);

  if (!text) return null;
  if (reduced || !animated) {
    return (
      <Text
        style={[styles.greeting, { color }]}
        accessibilityLabel={text}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {text}
      </Text>
    );
  }
  const n = Math.max(1, chars.length);
  return (
    <View
      style={styles.greetingRow}
      accessible
      accessibilityLabel={text}
      accessibilityRole="text"
    >
      {chars.map((ch, i) => {
        const center = 0.18 + (i / n) * 0.64;
        const width = 0.24;
        const wave = progress.interpolate({
          inputRange: [0, center - width, center, center + width, 1],
          outputRange: [0, 0, 1, 0, 0],
          extrapolate: 'clamp',
        });
        return (
          <Animated.Text
            key={i}
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[
              styles.greetingChar,
              {
                color,
                opacity: wave.interpolate({
                  inputRange: [0, 1], outputRange: [0.85, 1],
                }),
                transform: [{
                  translateY: wave.interpolate({
                    inputRange: [0, 1], outputRange: [0, -2],
                  }),
                }],
              },
            ]}
          >
            {ch === ' ' ? ' ' : ch}
          </Animated.Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexWrap: 'nowrap',
  },
  greetingChar: { fontSize: 16.5, fontWeight: '800', letterSpacing: 0.2 },
  greeting: {
    fontSize: 16.5, fontWeight: '800', letterSpacing: 0.2, textAlign: 'left',
  },
});
