export type SkinToneId = 'fair' | 'warm' | 'golden' | 'caramel' | 'espresso' | 'deep';
export type HairStyleId = 'crop' | 'waves' | 'part' | 'curly' | 'bun' | 'bob' | 'taper' | 'swept';
export type HairColorId = 'obsidian' | 'espresso' | 'chestnut' | 'honey' | 'auburn' | 'silver';
export type ExpressionId = 'smile' | 'wink' | 'calm' | 'joy' | 'shades' | 'blush';
export type OutfitId = 'crew' | 'turtleneck' | 'collar' | 'hoodie';
export type AccessoryId = 'none' | 'glasses' | 'studs' | 'blush';
export type AuraId = 'velvet' | 'midnight' | 'champagne' | 'emerald' | 'slate' | 'plum';

export interface AvatarConfig {
  skin: SkinToneId;
  hair: HairStyleId;
  hairColor: HairColorId;
  expression: ExpressionId;
  outfit: OutfitId;
  outfitColor: string;
  accessory: AccessoryId;
  aura: AuraId;
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  skin: 'golden',
  hair: 'waves',
  hairColor: 'espresso',
  expression: 'smile',
  outfit: 'turtleneck',
  outfitColor: '#1f1b24',
  accessory: 'none',
  aura: 'velvet',
};

export const SKIN_TONES: Record<SkinToneId, { label: string; fill: string; shade: string }> = {
  fair: { label: 'Porcelain', fill: '#FBE3D3', shade: '#ECC5AE' },
  warm: { label: 'Warm Ivory', fill: '#F2C6A5', shade: '#DFA782' },
  golden: { label: 'Golden Tan', fill: '#DF9F73', shade: '#C68255' },
  caramel: { label: 'Caramel', fill: '#B8764D', shade: '#9A5B36' },
  espresso: { label: 'Espresso', fill: '#88502D', shade: '#6A3A1E' },
  deep: { label: 'Deep Umber', fill: '#5B3420', shade: '#432213' },
};

export const HAIR_COLORS: Record<HairColorId, { label: string; fill: string; highlight: string }> = {
  obsidian: { label: 'Obsidian', fill: '#18151C', highlight: '#2E2938' },
  espresso: { label: 'Espresso', fill: '#33211B', highlight: '#4F352C' },
  chestnut: { label: 'Chestnut', fill: '#6A3D28', highlight: '#895339' },
  honey: { label: 'Honey', fill: '#C89855', highlight: '#DFB676' },
  auburn: { label: 'Auburn', fill: '#8B3328', highlight: '#AD483B' },
  silver: { label: 'Platinum', fill: '#CBD5E1', highlight: '#E2E8F0' },
};

export const HAIR_STYLES: Array<{ id: HairStyleId; label: string }> = [
  { id: 'waves', label: 'Soft Waves' },
  { id: 'crop', label: 'Modern Crop' },
  { id: 'part', label: 'Sleek Part' },
  { id: 'curly', label: 'Curly Crown' },
  { id: 'bun', label: 'High Bun' },
  { id: 'bob', label: 'Classic Bob' },
  { id: 'taper', label: 'Clean Taper' },
  { id: 'swept', label: 'Side Sweep' },
];

export const EXPRESSIONS: Array<{ id: ExpressionId; label: string }> = [
  { id: 'smile', label: 'Warm Smile' },
  { id: 'joy', label: 'Bright' },
  { id: 'calm', label: 'Serene' },
  { id: 'wink', label: 'Playful Wink' },
  { id: 'blush', label: 'Soft Blush' },
  { id: 'shades', label: 'Sunglasses' },
];

export const OUTFITS: Array<{ id: OutfitId; label: string }> = [
  { id: 'crew', label: 'Crewneck' },
  { id: 'turtleneck', label: 'Turtleneck' },
  { id: 'collar', label: 'Blazer' },
  { id: 'hoodie', label: 'Hoodie' },
];

export const OUTFIT_COLORS = [
  '#1f1b24',
  '#be185d',
  '#4338ca',
  '#0f766e',
  '#9f1239',
  '#e2e8f0',
];

export const ACCESSORIES: Array<{ id: AccessoryId; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'studs', label: 'Gold Studs' },
  { id: 'blush', label: 'Rosy Glow' },
];

export const AURA_THEMES: Record<AuraId, { label: string; from: string; to: string; accent: string; css: string }> = {
  velvet: {
    label: 'Velvet Rose',
    from: '#e11d48',
    to: '#6d28d9',
    accent: '#e11d48',
    css: 'linear-gradient(135deg, #e11d48, #6d28d9)',
  },
  midnight: {
    label: 'Midnight Blue',
    from: '#1d4ed8',
    to: '#0f172a',
    accent: '#3b82f6',
    css: 'linear-gradient(135deg, #1d4ed8, #0f172a)',
  },
  champagne: {
    label: 'Champagne',
    from: '#d97706',
    to: '#9f1239',
    accent: '#f59e0b',
    css: 'linear-gradient(135deg, #d97706, #9f1239)',
  },
  emerald: {
    label: 'Emerald Dusk',
    from: '#059669',
    to: '#064e3b',
    accent: '#10b981',
    css: 'linear-gradient(135deg, #059669, #064e3b)',
  },
  plum: {
    label: 'Twilight Plum',
    from: '#9333ea',
    to: '#3b0764',
    accent: '#a855f7',
    css: 'linear-gradient(135deg, #9333ea, #3b0764)',
  },
  slate: {
    label: 'Noir Studio',
    from: '#3f3f46',
    to: '#18181b',
    accent: '#71717a',
    css: 'linear-gradient(135deg, #3f3f46, #18181b)',
  },
};

function renderHairBack(hair: HairStyleId, color: string): string {
  switch (hair) {
    case 'waves':
      return `<path d="M54 88 C52 54, 72 34, 100 34 C128 34, 148 54, 146 88 L152 136 C142 146, 130 144, 128 130 L128 96 L72 96 L72 130 C70 144, 58 146, 48 136 Z" fill="${color}"/>`;
    case 'bob':
      return `<path d="M55 86 C55 52, 74 35, 100 35 C126 35, 145 52, 145 86 L149 124 C138 130, 129 126, 128 118 L72 118 C71 126, 62 130, 51 124 Z" fill="${color}"/>`;
    case 'bun':
      return `<circle cx="100" cy="30" r="19" fill="${color}"/><path d="M62 84 C62 54, 78 40, 100 40 C122 40, 138 54, 138 84 Z" fill="${color}"/>`;
    case 'curly':
      return `<g fill="${color}">
        <circle cx="66" cy="60" r="18"/><circle cx="82" cy="44" r="19"/><circle cx="102" cy="40" r="20"/>
        <circle cx="122" cy="46" r="18"/><circle cx="136" cy="62" r="17"/><circle cx="58" cy="82" r="16"/><circle cx="142" cy="82" r="16"/>
      </g>`;
    default:
      return '';
  }
}

function renderHairFront(hair: HairStyleId, fill: string, highlight: string): string {
  switch (hair) {
    case 'crop':
      return `<path d="M63 82 C62 50, 79 38, 100 38 C121 38, 138 50, 137 82 C133 65, 118 58, 100 60 C82 58, 67 65, 63 82 Z" fill="${fill}"/>
              <path d="M74 49 C88 42, 110 42, 122 49" stroke="${highlight}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.7"/>`;
    case 'taper':
      return `<path d="M64 80 C64 52, 79 40, 100 40 C121 40, 136 52, 136 80 C132 62, 118 54, 100 54 C82 54, 68 62, 64 80 Z" fill="${fill}"/>`;
    case 'part':
      return `<path d="M62 86 C60 50, 77 36, 100 36 C125 36, 140 52, 138 86 C133 68, 116 58, 88 57 C74 57, 66 68, 62 86 Z" fill="${fill}"/>
              <path d="M84 44 C98 44, 112 49, 124 58" stroke="${highlight}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.65"/>`;
    case 'swept':
      return `<path d="M61 84 C61 48, 79 35, 103 36 C126 37, 139 53, 137 84 C129 66, 115 58, 92 64 C77 68, 67 74, 61 84 Z" fill="${fill}"/>`;
    case 'waves':
      return `<path d="M61 84 C62 51, 78 39, 100 39 C122 39, 138 51, 139 84 C128 65, 113 55, 100 58 C87 55, 72 65, 61 84 Z" fill="${fill}"/>`;
    case 'bob':
      return `<path d="M61 82 C62 52, 78 40, 100 40 C122 40, 138 52, 139 82 C127 64, 114 58, 100 58 C86 58, 73 64, 61 82 Z" fill="${fill}"/>`;
    case 'bun':
      return `<path d="M62 82 C63 53, 79 42, 100 42 C121 42, 137 53, 138 82 C126 63, 112 56, 100 56 C88 56, 74 63, 62 82 Z" fill="${fill}"/>`;
    case 'curly':
      return `<path d="M63 78 C66 56, 82 48, 100 48 C118 48, 134 56, 137 78 C126 64, 114 58, 100 58 C86 58, 74 64, 63 78 Z" fill="${fill}"/>`;
  }
}

function renderOutfit(outfit: OutfitId, color: string, skinShade: string): string {
  switch (outfit) {
    case 'turtleneck':
      return `<path d="M40 198 C42 158, 66 144, 100 144 C134 144, 158 158, 160 198 Z" fill="${color}"/>
              <rect x="83" y="132" width="34" height="22" rx="8" fill="${color}"/>
              <path d="M84 141 Q100 146 116 141" stroke="rgba(255,255,255,0.16)" stroke-width="2" fill="none"/>`;
    case 'collar':
      return `<path d="M38 198 C42 156, 66 144, 100 144 C134 144, 158 156, 162 198 Z" fill="${color}"/>
              <polygon points="84,144 100,174 116,144" fill="#f8fafc" opacity="0.92"/>
              <path d="M76 146 L94 176 L80 178 Z" fill="rgba(255,255,255,0.16)"/>
              <path d="M124 146 L106 176 L120 178 Z" fill="rgba(255,255,255,0.16)"/>`;
    case 'hoodie':
      return `<path d="M38 198 C42 156, 66 142, 100 142 C134 142, 158 156, 162 198 Z" fill="${color}"/>
              <path d="M74 146 Q100 168 126 146" stroke="rgba(255,255,255,0.22)" stroke-width="4" fill="none" stroke-linecap="round"/>
              <line x1="90" y1="158" x2="88" y2="180" stroke="rgba(255,255,255,0.5)" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="110" y1="158" x2="112" y2="180" stroke="rgba(255,255,255,0.5)" stroke-width="2.5" stroke-linecap="round"/>`;
    case 'crew':
    default:
      return `<path d="M40 198 C44 158, 66 146, 100 146 C134 146, 156 158, 160 198 Z" fill="${color}"/>
              <path d="M81 146 Q100 162 119 146" fill="${skinShade}" opacity="0.9"/>
              <path d="M79 146 Q100 165 121 146" stroke="rgba(255,255,255,0.18)" stroke-width="3" fill="none"/>`;
  }
}

function renderEyesAndMouth(expression: ExpressionId, hairColor: string): string {
  const brows = `<path d="M74 84 Q83 80 91 83" stroke="${hairColor}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
                 <path d="M109 83 Q117 80 126 84" stroke="${hairColor}" stroke-width="2.8" stroke-linecap="round" fill="none"/>`;

  if (expression === 'shades') {
    return `${brows}
      <rect x="70" y="88" width="26" height="16" rx="6" fill="#111827" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
      <rect x="104" y="88" width="26" height="16" rx="6" fill="#111827" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
      <line x1="96" y1="94" x2="104" y2="94" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <path d="M90 120 Q100 127 110 120" stroke="#7c2d12" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
  }

  const eyes =
    expression === 'wink'
      ? `<circle cx="83" cy="94" r="4.2" fill="#18181b"/><circle cx="84.5" cy="92.5" r="1.3" fill="#fff"/>
         <path d="M109 94 Q116 89 123 94" stroke="#18181b" stroke-width="3" stroke-linecap="round" fill="none"/>`
      : expression === 'calm'
      ? `<path d="M76 94 Q83 98 90 94" stroke="#18181b" stroke-width="2.8" stroke-linecap="round" fill="none"/>
         <path d="M110 94 Q117 98 124 94" stroke="#18181b" stroke-width="2.8" stroke-linecap="round" fill="none"/>`
      : `<circle cx="83" cy="94" r="4.3" fill="#18181b"/><circle cx="84.5" cy="92.5" r="1.4" fill="#fff"/>
         <circle cx="117" cy="94" r="4.3" fill="#18181b"/><circle cx="118.5" cy="92.5" r="1.4" fill="#fff"/>`;

  const mouth =
    expression === 'joy'
      ? `<path d="M88 117 Q100 131 112 117 Z" fill="#9f1239"/>
         <path d="M91 118 Q100 121 109 118" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/>`
      : expression === 'calm'
      ? `<path d="M92 120 Q100 124 108 120" stroke="#7c2d12" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
      : `<path d="M89 118 Q100 128 111 118" stroke="#7c2d12" stroke-width="2.8" stroke-linecap="round" fill="none"/>`;

  const blush =
    expression === 'blush'
      ? `<ellipse cx="75" cy="106" rx="7" ry="4" fill="#fb7185" opacity="0.38"/>
         <ellipse cx="125" cy="106" rx="7" ry="4" fill="#fb7185" opacity="0.38"/>`
      : '';

  return `${brows}${blush}${eyes}<path d="M98 103 Q100 108 103 107" stroke="rgba(0,0,0,0.18)" stroke-width="2" stroke-linecap="round" fill="none"/>${mouth}`;
}

export function buildAvatarSvgDataUrl(config: AvatarConfig): string {
  const skin = SKIN_TONES[config.skin] ?? SKIN_TONES.golden;
  const hair = HAIR_COLORS[config.hairColor] ?? HAIR_COLORS.espresso;
  const aura = AURA_THEMES[config.aura] ?? AURA_THEMES.velvet;

  const accessorySvg =
    config.accessory === 'glasses'
      ? `<circle cx="83" cy="94" r="11" fill="none" stroke="#e4e4e7" stroke-width="2"/>
         <circle cx="117" cy="94" r="11" fill="none" stroke="#e4e4e7" stroke-width="2"/>
         <line x1="94" y1="94" x2="106" y2="94" stroke="#e4e4e7" stroke-width="2"/>`
      : config.accessory === 'studs'
      ? `<circle cx="62" cy="104" r="2.6" fill="#fbbf24"/>
         <circle cx="138" cy="104" r="2.6" fill="#fbbf24"/>`
      : config.accessory === 'blush'
      ? `<ellipse cx="74" cy="107" rx="7.5" ry="4.2" fill="#f43f5e" opacity="0.32"/>
         <ellipse cx="126" cy="107" rx="7.5" ry="4.2" fill="#f43f5e" opacity="0.32"/>`
      : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${aura.from}"/>
        <stop offset="100%" stop-color="${aura.to}"/>
      </linearGradient>
    </defs>
    <rect width="200" height="200" rx="100" fill="url(#bg)"/>
    <circle cx="100" cy="100" r="96" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2"/>
    ${renderHairBack(config.hair, hair.fill)}
    <rect x="87" y="122" width="26" height="28" rx="12" fill="${skin.shade}"/>
    ${renderOutfit(config.outfit, config.outfitColor, skin.shade)}
    <circle cx="63" cy="98" r="8" fill="${skin.shade}"/>
    <circle cx="137" cy="98" r="8" fill="${skin.shade}"/>
    <path d="M66 86 C66 56, 134 56, 134 86 C134 118, 118 136, 100 136 C82 136, 66 118, 66 86 Z" fill="${skin.fill}"/>
    ${renderHairFront(config.hair, hair.fill, hair.highlight)}
    ${renderEyesAndMouth(config.expression, hair.fill)}
    ${accessorySvg}
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
