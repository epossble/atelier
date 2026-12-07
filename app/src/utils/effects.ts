import type { EffectInstance, EffectType } from '../types';

export interface EffectParamSchema {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
  choices?: Array<{ value: number; label: string }>;
}

export type EffectCategory = '光效与氛围' | '色彩与胶片' | '光学与细节' | '画幅与边框';

export interface EffectDefinition {
  type: EffectType;
  name: string;
  category: EffectCategory;
  shortTag: string;
  desc: string;
  params: EffectParamSchema[];
}

export const EFFECT_CATALOG: EffectDefinition[] = [
  // ===== 光效与氛围 (4) =====
  {
    type: 'glow',
    name: '高光柔光 (Glow)',
    category: '光效与氛围',
    shortTag: 'GLOW',
    desc: '提取画面亮部柔焦弥散，营造晨雾与逆光氛围',
    params: [
      { key: 'intensity', label: '发光强度', min: 10, max: 100, step: 1, defaultValue: 48, unit: '%' },
      { key: 'radius', label: '弥散半径', min: 4, max: 48, step: 1, defaultValue: 18, unit: 'px' },
      { key: 'threshold', label: '高光阈值', min: 35, max: 85, step: 1, defaultValue: 62, unit: '%' },
    ],
  },
  {
    type: 'halation',
    name: '胶片红晕 (Halation)',
    category: '光效与氛围',
    shortTag: 'HALO',
    desc: '模拟 CineStill 电影胶片高光边缘的红橙光晕',
    params: [
      { key: 'intensity', label: '红晕强度', min: 10, max: 100, step: 1, defaultValue: 52, unit: '%' },
      { key: 'radius', label: '光晕半径', min: 4, max: 40, step: 1, defaultValue: 16, unit: 'px' },
      { key: 'threshold', label: '触发阈值', min: 45, max: 88, step: 1, defaultValue: 68, unit: '%' },
    ],
  },
  {
    type: 'light-leak',
    name: '胶片漏光 (Light Leak)',
    category: '光效与氛围',
    shortTag: 'LEAK',
    desc: '叠加经典暗房侧边暖橙漏光，增添复古故事感',
    params: [
      { key: 'intensity', label: '漏光浓度', min: 10, max: 90, step: 1, defaultValue: 42, unit: '%' },
      {
        key: 'position',
        label: '漏光方位',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 0,
        choices: [
          { value: 0, label: '左侧暖光' },
          { value: 1, label: '右侧暖光' },
          { value: 2, label: '双侧包裹' },
        ],
      },
    ],
  },
  {
    type: 'grain',
    name: '35mm 胶片颗粒 (Grain)',
    category: '光效与氛围',
    shortTag: 'GRAIN',
    desc: '叠加单色银盐动态胶片颗粒，消除数码生硬感',
    params: [
      { key: 'amount', label: '颗粒浓度', min: 5, max: 80, step: 1, defaultValue: 26, unit: '%' },
      { key: 'size', label: '颗粒粗细', min: 1, max: 3, step: 0.5, defaultValue: 1.5 },
    ],
  },

  // ===== 色彩与胶片 (4) =====
  {
    type: 'split-tone',
    name: '高光阴影分离 (Split Tone)',
    category: '色彩与胶片',
    shortTag: 'TONE',
    desc: '独立偏移高光暖金与暗部冷青，塑造电影层次',
    params: [
      { key: 'highlightWarmth', label: '高光冷暖', min: -50, max: 50, step: 1, defaultValue: 26 },
      { key: 'shadowCool', label: '阴影青蓝', min: -50, max: 50, step: 1, defaultValue: 24 },
      { key: 'strength', label: '分离浓度', min: 10, max: 100, step: 1, defaultValue: 55, unit: '%' },
    ],
  },
  {
    type: 'fade-film',
    name: '复古褪黑 (Matte Fade)',
    category: '色彩与胶片',
    shortTag: 'FADE',
    desc: '轻柔抬升黑位与暗部灰阶，打造高级胶片空气感',
    params: [
      { key: 'amount', label: '褪色程度', min: 5, max: 65, step: 1, defaultValue: 28, unit: '%' },
    ],
  },
  {
    type: 'duotone',
    name: '艺术双色调 (Duotone)',
    category: '色彩与胶片',
    shortTag: 'DUO',
    desc: '将明暗映射到双色影调，适合极简海报与概念片',
    params: [
      {
        key: 'scheme',
        label: '双色配色',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 0,
        choices: [
          { value: 0, label: '青金电影' },
          { value: 1, label: '复古棕褐' },
          { value: 2, label: '靛蓝绯红' },
        ],
      },
      { key: 'strength', label: '混合强度', min: 15, max: 100, step: 1, defaultValue: 70, unit: '%' },
    ],
  },
  {
    type: 'dehaze',
    name: '风景去雾通透 (Dehaze)',
    category: '色彩与胶片',
    shortTag: 'HAZE',
    desc: '消除远山薄雾灰蒙感，瞬间提升风光层次与对比',
    params: [
      { key: 'amount', label: '去雾强度', min: 10, max: 100, step: 1, defaultValue: 45, unit: '%' },
    ],
  },

  // ===== 光学与细节 (4) =====
  {
    type: 'vignette',
    name: '光学暗角 (Vignette)',
    category: '光学与细节',
    shortTag: 'VIG',
    desc: '模拟大光圈定焦镜头边缘自然失光，聚拢视觉重心',
    params: [
      { key: 'amount', label: '压暗程度', min: 10, max: 100, step: 1, defaultValue: 50, unit: '%' },
      { key: 'midpoint', label: '中心范围', min: 25, max: 80, step: 1, defaultValue: 52, unit: '%' },
    ],
  },
  {
    type: 'sharpen',
    name: '细节锐化 (Unsharp)',
    category: '光学与细节',
    shortTag: 'SHARP',
    desc: '卷积增强山石、林木与建筑边缘微反差',
    params: [
      { key: 'amount', label: '锐化强度', min: 10, max: 100, step: 1, defaultValue: 45, unit: '%' },
    ],
  },
  {
    type: 'soft-blur',
    name: '梦幻柔焦 (Soft Focus)',
    category: '光学与细节',
    shortTag: 'BLUR',
    desc: '模拟黑柔镜或高斯景深柔化，适合空镜与背景衬底',
    params: [
      { key: 'radius', label: '柔焦半径', min: 1, max: 20, step: 0.5, defaultValue: 3.5, unit: 'px' },
    ],
  },
  {
    type: 'chromatic',
    name: '棱镜色差 (RGB Shift)',
    category: '光学与细节',
    shortTag: 'RGB',
    desc: '红蓝通道水平微距分离，呈现复古光学畸变或故障感',
    params: [
      { key: 'shift', label: '通道偏移', min: 1, max: 16, step: 1, defaultValue: 4, unit: 'px' },
    ],
  },

  // ===== 画幅与边框 (2) =====
  {
    type: 'letterbox',
    name: '宽银幕遮幅 (Letterbox)',
    category: '画幅与边框',
    shortTag: 'BAR',
    desc: '在不改变项目输出尺寸下叠加电影上下黑边遮幅',
    params: [
      {
        key: 'aspect',
        label: '目标遮幅比',
        min: 185,
        max: 239,
        step: 1,
        defaultValue: 239,
        choices: [
          { value: 239, label: '2.39:1' },
          { value: 200, label: '2.00:1' },
          { value: 185, label: '1.85:1' },
        ],
      },
      { key: 'opacity', label: '黑边不透明度', min: 60, max: 100, step: 1, defaultValue: 100, unit: '%' },
    ],
  },
  {
    type: 'film-border',
    name: '画廊留白相框 (Frame)',
    category: '画幅与边框',
    shortTag: 'FRAME',
    desc: '为风光作品四周叠加极简画廊白边或暗黑相框',
    params: [
      { key: 'thickness', label: '边框宽度', min: 2, max: 12, step: 1, defaultValue: 5, unit: '%' },
      {
        key: 'tone',
        label: '边框色系',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 0,
        choices: [
          { value: 0, label: '画廊白' },
          { value: 1, label: '宣纸米' },
          { value: 2, label: '暗房黑' },
        ],
      },
    ],
  },
];

export function getEffectDefinition(type: EffectType): EffectDefinition {
  return EFFECT_CATALOG.find((d) => d.type === type) || EFFECT_CATALOG[0];
}

export function createEffectInstance(type: EffectType, id: string): EffectInstance {
  const def = getEffectDefinition(type);
  const params: Record<string, number> = {};
  for (const p of def.params) {
    params[p.key] = p.defaultValue;
  }
  return {
    id,
    type,
    enabled: true,
    params,
  };
}

/** Check whether an effects array has any active SVG pixel-shader effect */
export function hasActiveSvgShaderEffects(effects?: EffectInstance[]): boolean {
  if (!effects?.length) return false;
  return effects.some(
    (fx) =>
      fx.enabled &&
      (fx.type === 'glow' ||
        fx.type === 'halation' ||
        fx.type === 'split-tone' ||
        fx.type === 'fade-film' ||
        fx.type === 'duotone' ||
        fx.type === 'dehaze' ||
        fx.type === 'sharpen' ||
        fx.type === 'soft-blur' ||
        fx.type === 'chromatic')
  );
}

/** Compute color matrix (20 numbers) for Split Toning in SVG <feColorMatrix> */
export function computeSplitToneMatrix(
  highlightWarmth: number,
  shadowCool: number,
  strength: number
): string {
  const s = (strength / 100) * 0.22;
  const hw = highlightWarmth / 50;
  const sc = shadowCool / 50;

  const dsR = -sc * s * 0.55;
  const dsG = sc * s * 0.08;
  const dsB = sc * s * 0.65;

  const dhR = hw * s * 0.75;
  const dhG = hw * s * 0.18;
  const dhB = -hw * s * 0.75;

  const rScale = Number((1 + dhR - dsR).toFixed(4));
  const gScale = Number((1 + dhG - dsG).toFixed(4));
  const bScale = Number((1 + dhB - dsB).toFixed(4));

  return [
    rScale, 0, 0, 0, Number(dsR.toFixed(4)),
    0, gScale, 0, 0, Number(dsG.toFixed(4)),
    0, 0, bScale, 0, Number(dsB.toFixed(4)),
    0, 0, 0, 1, 0,
  ].join(' ');
}

/** Compute Duotone 4x5 color matrix blended with original by strength (0..100) */
export function computeDuotoneMatrix(scheme: number, strength: number): string {
  const t = Math.max(0, Math.min(1, strength / 100));
  // Shadow RGB -> Highlight RGB in 0..1
  const palettes: Array<[[number, number, number], [number, number, number]]> = [
    [[0.06, 0.17, 0.24], [0.96, 0.80, 0.54]], // Teal-Gold
    [[0.12, 0.08, 0.05], [0.95, 0.86, 0.72]], // Warm Sepia
    [[0.09, 0.11, 0.28], [0.94, 0.42, 0.52]], // Indigo-Crimson
  ];
  const [dark, light] = palettes[scheme] || palettes[0];
  const lR = 0.299;
  const lG = 0.587;
  const lB = 0.114;

  const dR = light[0] - dark[0];
  const dG = light[1] - dark[1];
  const dB = light[2] - dark[2];

  const m = [
    (1 - t) + t * dR * lR, t * dR * lG, t * dR * lB, 0, t * dark[0],
    t * dG * lR, (1 - t) + t * dG * lG, t * dG * lB, 0, t * dark[1],
    t * dB * lR, t * dB * lG, (1 - t) + t * dB * lB, 0, t * dark[2],
    0, 0, 0, 1, 0,
  ];
  return m.map((n) => Number(n.toFixed(4))).join(' ');
}

/** Compute letterbox single bar height fraction (0..0.35) relative to content height */
export function computeLetterboxFraction(
  frameWidth: number,
  frameHeight: number,
  targetAspectCode: number
): number {
  const targetRatio = (targetAspectCode || 239) / 100;
  const currentRatio = frameWidth / Math.max(1, frameHeight);
  if (targetRatio <= currentRatio + 0.01) return 0;
  const visibleH = frameWidth / targetRatio;
  const barH = (frameHeight - visibleH) / 2;
  return Math.max(0, Math.min(0.35, barH / frameHeight));
}
