// Ícones vetoriais da Lista de Compras: um conjunto só, mesmo estilo
// (traço arredondado, peso 1.9, grade 24) para a interface não parecer
// remendada. Ícones são estáticos — quem anima é o painel/conteúdo.
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'basket' | 'list' | 'check' | 'checkCircle' | 'tag' | 'camera'
  | 'gear' | 'search' | 'plus' | 'pencil' | 'trash' | 'back'
  | 'chevronDown' | 'chevronRight' | 'close' | 'torch' | 'clock'
  | 'calendar' | 'wallet' | 'cart' | 'user' | 'info' | 'sparkles'
  | 'tree' | 'confetti' | 'egg' | 'bonfire' | 'moon' | 'sun'
  | 'auto' | 'sort' | 'history' | 'mail' | 'lock' | 'google'
  | 'palette' | 'sliders' | 'eye' | 'type' | 'rows' | 'vibrate' | 'restore'
  | 'home' | 'heart' | 'star' | 'coffee' | 'gift' | 'briefcase' | 'bell';

export function Icon({
  name, color, size = 22,
}: { name: IconName; color: string; size?: number }) {
  const s = {
    width: size, height: size, viewBox: '0 0 24 24',
    fill: 'none', stroke: color, strokeWidth: 1.9,
    strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'basket':
      return (<Svg {...s}><Path d="M5 9.5h14l-1.3 9.2a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8L5 9.5Z" /><Path d="M8.5 9.5 12 3.8l3.5 5.7" /><Path d="M9.5 13.5v3.5M14.5 13.5v3.5" /></Svg>);
    case 'list':
      return (<Svg {...s}><Path d="M9 6h11M9 12h11M9 18h11" /><Circle cx="4.5" cy="6" r="1" fill={color} stroke="none" /><Circle cx="4.5" cy="12" r="1" fill={color} stroke="none" /><Circle cx="4.5" cy="18" r="1" fill={color} stroke="none" /></Svg>);
    case 'check':
      return (<Svg {...s}><Path d="m4.5 12.5 5 5 10-11" /></Svg>);
    case 'checkCircle':
      return (<Svg {...s}><Circle cx="12" cy="12" r="9" /><Path d="m8 12.5 2.8 2.8L16.5 9" /></Svg>);
    case 'tag':
      return (<Svg {...s}><Path d="M3.5 3.5H12l8.5 8.5-8.5 8.5L3.5 12Z" /><Circle cx="8" cy="8" r="1.6" fill={color} stroke="none" /></Svg>);
    case 'camera':
      return (<Svg {...s}><Path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2L9.5 4.5h5L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5Z" /><Circle cx="12" cy="13" r="3.6" /></Svg>);
    case 'gear':
      // Engrenagem de verdade: dentes ao redor + furo no meio.
      return (<Svg {...s}><Path d="M10.3 3.1a1.8 1.8 0 0 1 3.4 0l.4 2.2 2.1-.7a1.8 1.8 0 0 1 2.4 2.4l-.7 2.1 2.2.4a1.8 1.8 0 0 1 0 3.4l-2.2.4.7 2.1a1.8 1.8 0 0 1-2.4 2.4l-2.1-.7-.4 2.2a1.8 1.8 0 0 1-3.4 0l-.4-2.2-2.1.7a1.8 1.8 0 0 1-2.4-2.4l.7-2.1-2.2-.4a1.8 1.8 0 0 1 0-3.4l2.2-.4-.7-2.1A1.8 1.8 0 0 1 7.8 4.6l2.1.7Z" /><Circle cx="12" cy="12" r="3.1" /></Svg>);
    case 'search':
      return (<Svg {...s}><Circle cx="11" cy="11" r="6.5" /><Path d="m16 16 4.5 4.5" /></Svg>);
    case 'plus':
      return (<Svg {...s}><Path d="M12 5v14M5 12h14" /></Svg>);
    case 'pencil':
      return (<Svg {...s}><Path d="M16.8 4.2a2.1 2.1 0 0 1 3 3L8 19l-4.2 1.2L5 16Z" /><Path d="m14.5 6.5 3 3" /></Svg>);
    case 'trash':
      return (<Svg {...s}><Path d="M4 6.5h16M9.5 6V4.8A.8.8 0 0 1 10.3 4h3.4a.8.8 0 0 1 .8.8V6M6.5 6.5l1 13h9l1-13" /><Path d="M10 10.5v5.5M14 10.5v5.5" /></Svg>);
    case 'back':
      return (<Svg {...s}><Path d="m14.5 5-7 7 7 7" /></Svg>);
    case 'chevronDown':
      return (<Svg {...s}><Path d="m5.5 9.5 6.5 6.5 6.5-6.5" /></Svg>);
    case 'chevronRight':
      return (<Svg {...s}><Path d="m9.5 5.5 6.5 6.5-6.5 6.5" /></Svg>);
    case 'close':
      return (<Svg {...s}><Path d="m6 6 12 12M18 6 6 18" /></Svg>);
    case 'torch':
      return (<Svg {...s}><Path d="M9 3.5h6l1 5H8Z" /><Path d="M10 8.5v11a1.5 1.5 0 0 0 1.5 1.5h1A1.5 1.5 0 0 0 14 19.5v-11" /><Path d="M12 12.5v2.5" /></Svg>);
    case 'clock':
      return (<Svg {...s}><Circle cx="12" cy="12" r="9" /><Path d="M12 7v5l3.5 2" /></Svg>);
    case 'calendar':
      return (<Svg {...s}><Rect x="3.5" y="5.5" width="17" height="15" rx="2.5" /><Path d="M3.5 10h17M8 3.5v4M16 3.5v4" /></Svg>);
    case 'wallet':
      return (<Svg {...s}><Path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h12V3.8" /><Path d="M4 7.5v10A2.5 2.5 0 0 0 6.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 19.5 8H6.5" /><Circle cx="16.8" cy="14" r="1.1" fill={color} stroke="none" /></Svg>);
    case 'cart':
      return (<Svg {...s}><Path d="M3 4h2.4l2.2 11.2A2 2 0 0 0 9.6 17h8.2a2 2 0 0 0 2-1.6L21 8H6" /><Circle cx="10" cy="20.6" r="1.4" /><Circle cx="17.5" cy="20.6" r="1.4" /></Svg>);
    case 'user':
      return (<Svg {...s}><Circle cx="12" cy="8" r="4" /><Path d="M4.5 20.5c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" /></Svg>);
    case 'info':
      return (<Svg {...s}><Circle cx="12" cy="12" r="9" /><Path d="M12 11v5" /><Circle cx="12" cy="7.8" r="1.1" fill={color} stroke="none" /></Svg>);
    case 'sparkles':
      return (<Svg {...s}><Path d="M12 3.5 13.8 9 19 10.8 13.8 12.6 12 18l-1.8-5.4L5 10.8 10.2 9Z" /><Path d="M19 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7Z" /></Svg>);
    case 'tree':
      return (<Svg {...s}><Path d="M12 3 17.5 10h-3L19 16.5H5L9.5 10h-3Z" /><Path d="M12 16.5v4" /></Svg>);
    case 'confetti':
      return (<Svg {...s}><Path d="M4 20c4-1 12-9 13-13l3-3-1 5C18 14 9 19 4 20Z" /><Path d="M14 4.5h.01M20 9h.01M8 5.5h.01" strokeWidth={2.6} /></Svg>);
    case 'egg':
      return (<Svg {...s}><Path d="M12 3.5c3.2 0 6.5 5.4 6.5 10a6.5 6.5 0 1 1-13 0c0-4.6 3.3-10 6.5-10Z" /><Path d="m7.5 13 2-1.6 2 1.6 2-1.6 2 1.6" /></Svg>);
    case 'bonfire':
      return (<Svg {...s}><Path d="M12 3.5c.8 3.2-3.4 4.8-3.4 8a3.6 3.6 0 0 0 7.2 0c0-1.6-1-2.7-1.9-3.9-.2 1-.8 1.7-1.7 2.1.6-2.2.4-4.4-.2-6.2Z" /><Path d="m4.5 20.5 15-3M19.5 20.5l-15-3" /></Svg>);
    case 'moon':
      return (<Svg {...s}><Path d="M20 15.5A8.5 8.5 0 1 1 8.5 4a7 7 0 0 0 11.5 11.5Z" /></Svg>);
    case 'sun':
      return (<Svg {...s}><Circle cx="12" cy="12" r="4" /><Path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" /></Svg>);
    case 'auto':
      return (<Svg {...s}><Path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" /><Path d="M21 3.5v5h-5" /></Svg>);
    case 'sort':
      return (<Svg {...s}><Path d="M7 4v13M4 14l3 3 3-3M17 20V7M14 10l3-3 3 3" /></Svg>);
    case 'history':
      return (<Svg {...s}><Path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3" /><Path d="M4 21v-5h5M12 8.5V12l2.8 1.8" /></Svg>);
    case 'mail':
      return (<Svg {...s}><Rect x="3" y="5.5" width="18" height="13" rx="2.5" /><Path d="m4 7.5 8 6 8-6" /></Svg>);
    case 'lock':
      return (<Svg {...s}><Rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /><Circle cx="12" cy="15.3" r="1.2" fill={color} stroke="none" /></Svg>);
    case 'palette':
      return (<Svg {...s}><Path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-.8-.6-1.2-.6-2 0-.9.8-1.6 1.9-1.6H17a4 4 0 0 0 4-4c0-4.2-4-7.7-9-7.7Z" /><Circle cx="7.5" cy="10" r="1.15" fill={color} stroke="none" /><Circle cx="11" cy="6.8" r="1.15" fill={color} stroke="none" /><Circle cx="15.5" cy="8.5" r="1.15" fill={color} stroke="none" /></Svg>);
    case 'sliders':
      return (<Svg {...s}><Path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1" /><Circle cx="16" cy="7" r="2.2" /><Circle cx="10" cy="12" r="2.2" /><Circle cx="18" cy="17" r="2.2" /></Svg>);
    case 'eye':
      return (<Svg {...s}><Path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12Z" /><Circle cx="12" cy="12" r="3.2" /></Svg>);
    case 'type':
      return (<Svg {...s}><Path d="M5 6.5V4.8h14v1.7M12 4.8v14.4M9 19.2h6" /></Svg>);
    case 'rows':
      return (<Svg {...s}><Rect x="4" y="4.5" width="16" height="4.4" rx="1.6" /><Rect x="4" y="11" width="16" height="4.4" rx="1.6" /><Path d="M7 19.5h10" /></Svg>);
    case 'vibrate':
      return (<Svg {...s}><Rect x="8.5" y="5" width="7" height="14" rx="2" /><Path d="M4.8 8.5v7M19.2 8.5v7M2.2 10v4M21.8 10v4" /></Svg>);
    case 'restore':
      return (<Svg {...s}><Path d="M4 12a8 8 0 1 0 2.3-5.6" /><Path d="M3.8 3.8v5h5" /></Svg>);
    case 'home':
      return (<Svg {...s}><Path d="m4 11 8-7 8 7" /><Path d="M6 9.5V20h12V9.5" /><Path d="M10 20v-5h4v5" /></Svg>);
    case 'heart':
      return (<Svg {...s}><Path d="M12 20s-7.5-4.6-9.3-9A5 5 0 0 1 12 6.4 5 5 0 0 1 21.3 11C19.5 15.4 12 20 12 20Z" /></Svg>);
    case 'star':
      return (<Svg {...s}><Path d="m12 3.5 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6L3.3 9.9l6-.9Z" /></Svg>);
    case 'coffee':
      return (<Svg {...s}><Path d="M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z" /><Path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8.5 3.5c0 1.2-1 1.6-1 2.8M12.5 3.5c0 1.2-1 1.6-1 2.8" /></Svg>);
    case 'gift':
      return (<Svg {...s}><Rect x="4" y="10" width="16" height="4" rx="1" /><Path d="M6 14v6.5h12V14M12 10v10.5M12 10a3 3 0 1 1 3-3c0 2-3 3-3 3Zm0 0a3 3 0 1 0-3-3c0 2 3 3 3 3Z" /></Svg>);
    case 'briefcase':
      return (<Svg {...s}><Rect x="3.5" y="8" width="17" height="12" rx="2.5" /><Path d="M9 8V6a3 3 0 0 1 6 0v2M3.5 13h17M10.5 13v2h3v-2" /></Svg>);
    case 'bell':
      return (<Svg {...s}><Path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15Z" /><Path d="M10 21a2.2 2.2 0 0 0 4 0" /></Svg>);
    case 'google':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4Z" fill="#4285F4" />
          <Path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" fill="#34A853" />
          <Path d="M6.4 14a6 6 0 0 1 0-4V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" fill="#FBBC05" />
          <Path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 5.9 12 5.9Z" fill="#EA4335" />
        </Svg>
      );
    default:
      return (<Svg {...s}><Circle cx="12" cy="12" r="8" /></Svg>);
  }
}

/** Ícone de cada tema (mesmo conjunto, um por festividade). */
export function themeIconName(themeId: string): IconName {
  switch (themeId) {
    case 'natal': return 'tree';
    case 'ano-novo': return 'sparkles';
    case 'carnaval': return 'confetti';
    case 'pascoa': return 'egg';
    case 'festa-junina': return 'bonfire';
    case 'halloween': return 'moon';
    case 'automatico': return 'auto';
    default: return 'basket';
  }
}
