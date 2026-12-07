import type {
  ClipTransform,
  ColorAdjust,
  ExportResolution,
  ProjectAspect,
} from '../types';

export const DEFAULT_ADJUST: ColorAdjust = {
  brightness: 100,
  contrast: 100,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  saturation: 100,
  vibrance: 0,
  warmth: 0,
  tint: 0,
  clarity: 0,
  dehaze: 0,
  sharpen: 0,
  vignette: 0,
  fade: 0,
  grayscale: false,
  presetId: 'original',
};

export const DEFAULT_TRANSFORM: ClipTransform = {
  rotate: 0,
  rotate90: 0,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  flipH: false,
  flipV: false,
};

export type FilterCategory = '经典胶片' | '电影调色' | '风光自然' | '黑白纪实';

export interface FilterPreset {
  id: string;
  name: string;
  category: FilterCategory;
  desc: string;
  swatch: string;
  adjust: ColorAdjust;
}

function makePresetAdjust(id: string, patch: Partial<ColorAdjust>): ColorAdjust {
  return { ...DEFAULT_ADJUST, ...patch, presetId: id };
}

export const FILTER_PRESETS: FilterPreset[] = [
  // ===== 经典胶片 (6) =====
  {
    id: 'original',
    name: '原片自然',
    category: '经典胶片',
    desc: '零偏移还原原色',
    swatch: 'linear-gradient(135deg,#64748b,#cbd5e1)',
    adjust: makePresetAdjust('original', {}),
  },
  {
    id: 'fuji-nc',
    name: '富士 Classic Neg',
    category: '经典胶片',
    desc: '青绿阴影 · 柔和红调',
    swatch: 'linear-gradient(135deg,#2d5e54,#a8bba8)',
    adjust: makePresetAdjust('fuji-nc', {
      brightness: 103,
      contrast: 112,
      highlights: -14,
      shadows: 12,
      saturation: 94,
      vibrance: 14,
      warmth: -6,
      tint: -6,
      fade: 8,
    }),
  },
  {
    id: 'fuji-velvia',
    name: '富士 Velvia 反转',
    category: '经典胶片',
    desc: '浓郁风光 · 高反差通透',
    swatch: 'linear-gradient(135deg,#1d6f5f,#38bdf8)',
    adjust: makePresetAdjust('fuji-velvia', {
      brightness: 102,
      contrast: 118,
      highlights: -10,
      shadows: -6,
      saturation: 124,
      vibrance: 22,
      warmth: -4,
      clarity: 16,
      dehaze: 12,
    }),
  },
  {
    id: 'kodak-portra',
    name: '柯达 Portra 400',
    category: '经典胶片',
    desc: '温柔暖杏 · 奶油高光',
    swatch: 'linear-gradient(135deg,#b5835a,#ebd5b3)',
    adjust: makePresetAdjust('kodak-portra', {
      brightness: 105,
      contrast: 104,
      highlights: -18,
      shadows: 20,
      saturation: 96,
      vibrance: 10,
      warmth: 12,
      tint: 5,
      fade: 10,
    }),
  },
  {
    id: 'kodak-gold',
    name: '柯达 Gold 200',
    category: '经典胶片',
    desc: '复古暖黄 · 午后胶卷',
    swatch: 'linear-gradient(135deg,#a16207,#facc15)',
    adjust: makePresetAdjust('kodak-gold', {
      brightness: 104,
      contrast: 110,
      highlights: -8,
      shadows: 10,
      saturation: 112,
      warmth: 20,
      tint: 4,
      fade: 12,
      vignette: 14,
    }),
  },
  {
    id: 'cinestill-800t',
    name: 'CineStill 800T',
    category: '经典胶片',
    desc: '钨丝冷蓝 · 夜景电影卷',
    swatch: 'linear-gradient(135deg,#1e3a5f,#0ea5e9)',
    adjust: makePresetAdjust('cinestill-800t', {
      brightness: 98,
      contrast: 118,
      highlights: 10,
      shadows: -10,
      saturation: 108,
      warmth: -24,
      tint: -8,
      clarity: 12,
      vignette: 20,
    }),
  },

  // ===== 电影调色 (5) =====
  {
    id: 'cinema-teal-orange',
    name: '好莱坞青橙',
    category: '电影调色',
    desc: '暗部青蓝 · 高光暖金',
    swatch: 'linear-gradient(135deg,#155e75,#d97706)',
    adjust: makePresetAdjust('cinema-teal-orange', {
      brightness: 97,
      contrast: 122,
      highlights: -12,
      shadows: -8,
      saturation: 96,
      vibrance: 18,
      warmth: 8,
      tint: -10,
      clarity: 14,
      vignette: 18,
    }),
  },
  {
    id: 'wong-kar-wai',
    name: '王家卫复古绿',
    category: '电影调色',
    desc: '浓郁暗绿 · 潮湿迷离',
    swatch: 'linear-gradient(135deg,#14532d,#ca8a04)',
    adjust: makePresetAdjust('wong-kar-wai', {
      brightness: 95,
      contrast: 118,
      shadows: -12,
      saturation: 114,
      warmth: 10,
      tint: -24,
      fade: 14,
      vignette: 26,
    }),
  },
  {
    id: 'dune-desert',
    name: '沙丘苍黄史诗',
    category: '电影调色',
    desc: '低饱和沙金 · 压抑大气',
    swatch: 'linear-gradient(135deg,#78552b,#d6b88d)',
    adjust: makePresetAdjust('dune-desert', {
      brightness: 98,
      contrast: 116,
      highlights: -16,
      shadows: 8,
      saturation: 74,
      warmth: 24,
      tint: 4,
      dehaze: 18,
      fade: 8,
    }),
  },
  {
    id: 'blade-noir',
    name: '银翼霓虹夜',
    category: '电影调色',
    desc: '深邃蓝紫 · 高反差赛博',
    swatch: 'linear-gradient(135deg,#1e1b4b,#be185d)',
    adjust: makePresetAdjust('blade-noir', {
      brightness: 94,
      contrast: 128,
      blacks: -18,
      saturation: 116,
      warmth: -18,
      tint: 20,
      clarity: 18,
      vignette: 28,
    }),
  },
  {
    id: 'japanese-airy',
    name: '日系空气清透',
    category: '电影调色',
    desc: '柔和过曝 · 清爽低对比',
    swatch: 'linear-gradient(135deg,#93c5fd,#f1f5f9)',
    adjust: makePresetAdjust('japanese-airy', {
      brightness: 110,
      contrast: 92,
      highlights: -20,
      shadows: 26,
      saturation: 86,
      warmth: -10,
      tint: -4,
      fade: 14,
    }),
  },

  // ===== 风光自然 (4) =====
  {
    id: 'golden-hour',
    name: '日落熔金晚霞',
    category: '风光自然',
    desc: '琥珀晚霞 · 暖阳通透',
    swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
    adjust: makePresetAdjust('golden-hour', {
      brightness: 103,
      contrast: 114,
      highlights: -22,
      shadows: 14,
      saturation: 116,
      vibrance: 20,
      warmth: 26,
      tint: 8,
      dehaze: 12,
    }),
  },
  {
    id: 'iceland-blue',
    name: '冰岛极地蓝调',
    category: '风光自然',
    desc: '冷冽雪山 · 蓝调时刻',
    swatch: 'linear-gradient(135deg,#1e3a5f,#60a5fa)',
    adjust: makePresetAdjust('iceland-blue', {
      brightness: 98,
      contrast: 116,
      highlights: -14,
      shadows: 10,
      saturation: 86,
      warmth: -26,
      tint: -4,
      clarity: 20,
      dehaze: 18,
    }),
  },
  {
    id: 'alpine-crisp',
    name: '阿尔卑斯通透',
    category: '风光自然',
    desc: '强效去雾 · 立体山脉',
    swatch: 'linear-gradient(135deg,#0f766e,#38bdf8)',
    adjust: makePresetAdjust('alpine-crisp', {
      brightness: 101,
      contrast: 114,
      highlights: -26,
      shadows: 24,
      whites: 10,
      saturation: 108,
      vibrance: 24,
      warmth: -4,
      clarity: 26,
      dehaze: 28,
      sharpen: 24,
    }),
  },
  {
    id: 'autumn-forest',
    name: '北欧深秋森林',
    category: '风光自然',
    desc: '沉稳松绿 · 浓郁枫叶',
    swatch: 'linear-gradient(135deg,#3f6212,#b45309)',
    adjust: makePresetAdjust('autumn-forest', {
      brightness: 96,
      contrast: 115,
      highlights: -12,
      shadows: -12,
      saturation: 92,
      vibrance: 12,
      warmth: 14,
      tint: -6,
      clarity: 16,
      vignette: 22,
    }),
  },

  // ===== 黑白纪实 (3) =====
  {
    id: 'leica-mono',
    name: '徕卡高反差黑白',
    category: '黑白纪实',
    desc: '银盐硬调 · 街头纪实',
    swatch: 'linear-gradient(135deg,#09090b,#e5e7eb)',
    adjust: makePresetAdjust('leica-mono', {
      brightness: 102,
      contrast: 132,
      highlights: -10,
      shadows: -16,
      blacks: -12,
      saturation: 0,
      warmth: 0,
      clarity: 24,
      vignette: 20,
      grayscale: true,
    }),
  },
  {
    id: 'ilford-hp5',
    name: '伊尔福 HP5 柔灰',
    category: '黑白纪实',
    desc: '丰富中灰 · 胶片褪黑',
    swatch: 'linear-gradient(135deg,#27272a,#a1a1aa)',
    adjust: makePresetAdjust('ilford-hp5', {
      brightness: 103,
      contrast: 108,
      highlights: -18,
      shadows: 20,
      saturation: 0,
      warmth: 0,
      fade: 18,
      grayscale: true,
    }),
  },
  {
    id: 'ansel-adams',
    name: '亚当斯风光黑白',
    category: '黑白纪实',
    desc: '压暗天空 · 雄伟山岳影调',
    swatch: 'linear-gradient(135deg,#111827,#f4f4f5)',
    adjust: makePresetAdjust('ansel-adams', {
      brightness: 99,
      contrast: 136,
      highlights: -24,
      shadows: 12,
      whites: 18,
      blacks: -22,
      saturation: 0,
      warmth: 0,
      clarity: 34,
      dehaze: 26,
      sharpen: 30,
      vignette: 24,
      grayscale: true,
    }),
  },
];

export const PROJECT_ASPECTS: Record<
  ProjectAspect,
  { label: string; width: number; height: number }
> = {
  '16:9': { label: '16:9 横屏', width: 1920, height: 1080 },
  '9:16': { label: '9:16 竖屏', width: 1080, height: 1920 },
  '3:2': { label: '3:2 相机', width: 1800, height: 1200 },
  '1:1': { label: '1:1 方形', width: 1080, height: 1080 },
  '21:9': { label: '21:9 电影', width: 1920, height: 822 },
};

/** Compute even-aligned pixel dimensions for any aspect ratio + target resolution tier */
export function resolveExportDimensions(
  aspect: ProjectAspect,
  tier: ExportResolution
): { width: number; height: number } {
  const base = PROJECT_ASPECTS[aspect];
  const scale = tier === '4k' ? 2 : tier === '2k' ? 4 / 3 : 1;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return {
    width: even(base.width * scale),
    height: even(base.height * scale),
  };
}

/** Check if clip has any Lightroom/Darkroom advanced pixel-shader retouch parameters active */
export function hasAdvancedRetouchShader(adjust?: ColorAdjust): boolean {
  if (!adjust) return false;
  return Boolean(
    Math.abs(adjust.highlights ?? 0) >= 1 ||
      Math.abs(adjust.shadows ?? 0) >= 1 ||
      Math.abs(adjust.whites ?? 0) >= 1 ||
      Math.abs(adjust.blacks ?? 0) >= 1 ||
      Math.abs(adjust.tint ?? 0) >= 1 ||
      Math.abs(adjust.warmth ?? 0) >= 1 ||
      Math.abs(adjust.clarity ?? 0) >= 1 ||
      Math.abs(adjust.dehaze ?? 0) >= 1 ||
      (adjust.sharpen ?? 0) >= 1 ||
      (adjust.fade ?? 0) >= 1
  );
}

/**
 * Compute a smooth 17-point tonal transfer LUT (0..1) combining:
 * Highlights, Shadows, Whites, Blacks, Dehaze, and Matte Fade.
 */
export function computeToneTableValues(adjust: ColorAdjust): string {
  const hi = (adjust.highlights ?? 0) / 100; // -1..1
  const sh = (adjust.shadows ?? 0) / 100; // -1..1
  const wh = (adjust.whites ?? 0) / 100; // -1..1
  const bl = (adjust.blacks ?? 0) / 100; // -1..1
  const dehaze = (adjust.dehaze ?? 0) / 100; // -0.5..1
  const fade = Math.max(0, Math.min(60, adjust.fade ?? 0)) / 100; // 0..0.6

  const pts: number[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    let y = x;

    // Shadows bell curve centered around 0.25
    const shWeight = Math.pow(1 - x, 2) * x * 4;
    y += sh * 0.28 * shWeight;

    // Highlights bell curve centered around 0.75
    const hiWeight = Math.pow(x, 2) * (1 - x) * 4;
    y += hi * 0.28 * hiWeight;

    // Blacks toe (0..0.35) & Whites shoulder (0.65..1)
    y += bl * 0.16 * Math.pow(1 - x, 3);
    y += wh * 0.16 * Math.pow(x, 3);

    // Dehaze: S-curve contrast + deepen hazy mid-blacks
    if (Math.abs(dehaze) > 0.01) {
      const sCurve = (y - 0.5) * (1 + dehaze * 0.34) + 0.5 - dehaze * 0.06 * (1 - x);
      y = sCurve;
    }

    // Film matte fade: lift black floor gently
    if (fade > 0.005) {
      const lift = fade * 0.32;
      y = lift + y * (1 - lift * 0.85);
    }

    pts.push(Number(Math.max(0, Math.min(1, y)).toFixed(4)));
  }
  return pts.join(' ');
}

/** Compute RGB white-balance + tint 4x5 matrix for SVG <feColorMatrix> */
export function computeWhiteBalanceMatrix(warmth: number, tint: number): string {
  const w = Math.max(-50, Math.min(50, warmth)) / 50; // -1..1 (blue <-> amber)
  const t = Math.max(-50, Math.min(50, tint)) / 50; // -1..1 (green <-> magenta)

  const r = Number((1 + w * 0.14 + t * 0.07).toFixed(4));
  const g = Number((1 + w * 0.02 - t * 0.11).toFixed(4));
  const b = Number((1 - w * 0.16 + t * 0.07).toFixed(4));

  return [
    r, 0, 0, 0, 0,
    0, g, 0, 0, 0,
    0, 0, b, 0, 0,
    0, 0, 0, 1, 0,
  ].join(' ');
}

/** Build fast CSS filter string (used both for base pipeline & lightweight thumbnails) */
export function buildCssFilter(adjust: ColorAdjust): string {
  const vib = adjust.vibrance ?? 0;
  const dehaze = adjust.dehaze ?? 0;
  const clarity = adjust.clarity ?? 0;

  // Combine vibrance & dehaze softly into saturation/contrast for instant CSS feedback
  const effectiveSat = adjust.grayscale
    ? 0
    : Math.max(0, Math.round(adjust.saturation + vib * 0.45 + dehaze * 0.18));
  const effectiveContrast = Math.max(
    40,
    Math.round(adjust.contrast + clarity * 0.14 + dehaze * 0.16)
  );
  const effectiveBright = Math.max(
    45,
    Math.round(adjust.brightness + (adjust.whites ?? 0) * 0.06 + (adjust.blacks ?? 0) * 0.04)
  );

  const parts: string[] = [
    `brightness(${effectiveBright}%)`,
    `contrast(${effectiveContrast}%)`,
    `saturate(${effectiveSat}%)`,
  ];
  if (adjust.grayscale) {
    parts.push('grayscale(100%)');
  }
  return parts.join(' ');
}

/** Build CSS transform string for photo/video framing + Ken Burns motion */
export function buildClipTransformCss(
  transform?: ClipTransform,
  motionScale = 1
): string {
  const t = transform ?? DEFAULT_TRANSFORM;
  const totalDeg = (t.rotate90 || 0) + (t.rotate || 0);
  const totalScale = (t.scale || 1) * motionScale;
  const sx = t.flipH ? -totalScale : totalScale;
  const sy = t.flipV ? -totalScale : totalScale;
  const tx = t.offsetX || 0;
  const ty = t.offsetY || 0;

  if (
    Math.abs(totalDeg) < 0.01 &&
    Math.abs(sx - 1) < 0.001 &&
    Math.abs(sy - 1) < 0.001 &&
    Math.abs(tx) < 0.01 &&
    Math.abs(ty) < 0.01
  ) {
    return 'none';
  }
  return `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) rotate(${totalDeg.toFixed(
    2
  )}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

export function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const tenth = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenth}`;
}

export function formatRulerTime(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
