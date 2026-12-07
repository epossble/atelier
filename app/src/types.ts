export type MediaKind = 'image' | 'video' | 'audio';

export type ProjectAspect = '16:9' | '9:16' | '3:2' | '1:1' | '21:9';

export type GuideType = 'none' | 'thirds' | 'center';

export type FitMode = 'cover' | 'contain';

export type TextPosition = 'bottom' | 'center' | 'top';

export type MotionPreset = 'none' | 'zoom-in' | 'zoom-out';

export type WatermarkStyle = 'none' | 'cinema-badge' | 'leica-bar';

export type EffectType =
  | 'glow'
  | 'halation'
  | 'light-leak'
  | 'grain'
  | 'split-tone'
  | 'fade-film'
  | 'duotone'
  | 'dehaze'
  | 'vignette'
  | 'sharpen'
  | 'soft-blur'
  | 'chromatic'
  | 'letterbox'
  | 'film-border';

export type TransitionType =
  | 'none'
  | 'dissolve'
  | 'fadeblack'
  | 'fadewhite'
  | 'slideleft'
  | 'slideright'
  | 'slideup'
  | 'slidedown'
  | 'smoothleft'
  | 'wipeleft'
  | 'wiperight'
  | 'wipeup'
  | 'circleopen'
  | 'circleclose'
  | 'radial'
  | 'pixelize'
  | 'zoomin';

export interface ClipTransition {
  type: TransitionType;
  duration: number; // 0.3..2.0 seconds
}

export type TimelineTool = 'select' | 'razor';

export type SubtitleStylePreset = 'outline' | 'box' | 'cinema-gold';

export interface SubtitleCue {
  id: string;
  start: number; // seconds on master timeline
  end: number;   // seconds on master timeline
  text: string;  // supports multi-line bilingual text
  fontSize: number; // 24..84 (1080p baseline px)
  color: string;
  style: SubtitleStylePreset;
  yPercent: number; // 8..92 vertical % from top
}

export interface EffectInstance {
  id: string;
  type: EffectType;
  enabled: boolean;
  params: Record<string, number>;
}

export type ExportResolution = '1080p' | '2k' | '4k';

export type ExportFps = 24 | 30 | 60;

export type ExportQuality = 'share' | 'high' | 'master';

export interface MediaMetadata {
  fileSizeBytes: number;
  fileSizeLabel: string;
  format: string;
  width?: number;
  height?: number;
  aspectLabel?: string;
  duration?: number;
  // Photo EXIF
  cameraMake?: string;
  cameraModel?: string;
  lensModel?: string;
  focalLength?: string;
  aperture?: string;
  shutterSpeed?: string;
  iso?: number;
  dateTaken?: string;
  // Video / Audio technical info
  videoCodec?: string;
  fps?: number;
  bitrateKbps?: number;
  audioCodec?: string;
  sampleRate?: number;
  channels?: string;
  /** Compact one-line summary for film/EXIF watermark */
  watermarkSummary: string;
}

export interface ColorAdjust {
  brightness: number; // 50..150 (100 default — 曝光)
  contrast: number; // 50..160 (100 default — 对比度)
  highlights?: number; // -100..100 (0 default — 高光)
  shadows?: number; // -100..100 (0 default — 阴影)
  whites?: number; // -100..100 (0 default — 白色色阶)
  blacks?: number; // -100..100 (0 default — 黑色色阶)
  saturation: number; // 0..200 (100 default — 饱和度)
  vibrance?: number; // -100..100 (0 default — 自然饱和度)
  warmth: number; // -50..50 (0 default — 色温)
  tint?: number; // -50..50 (0 default — 色调 绿↔洋红)
  clarity?: number; // -50..100 (0 default — 清晰度/质感)
  dehaze?: number; // -50..100 (0 default — 去雾)
  sharpen?: number; // 0..100 (0 default — 细节锐化)
  vignette?: number; // -50..100 (0 default — 暗角)
  fade?: number; // 0..60 (0 default — 胶片褪色)
  grayscale: boolean;
  presetId: string;
}

export interface ClipTransform {
  rotate: number; // -45..45 fine horizon straighten degrees
  rotate90: 0 | 90 | 180 | 270;
  scale: number; // 1.0..2.5
  offsetX: number; // -50..50 %
  offsetY: number; // -50..50 %
  flipH: boolean;
  flipV: boolean;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  url: string;
  filePath?: string;
  duration?: number;
  meta?: MediaMetadata;
}

export interface TimelineClip {
  id: string;
  assetId: string;
  name: string;
  kind: 'image' | 'video';
  url: string;
  filePath?: string;
  duration: number;
  sourceDuration?: number;
  trimStart: number;
  speed?: number; // 0.25..4.0 (default 1.0)
  fitMode: FitMode;
  adjust: ColorAdjust;
  transform?: ClipTransform;
  effects?: EffectInstance[];
  transitionOut?: ClipTransition;
  motion: MotionPreset;
  fadeIn: boolean;
  fadeOut: boolean;
  watermarkStyle: WatermarkStyle;
  customWatermark?: string;
  textOverlay: string;
  textPosition: TextPosition;
  textSize: number;
  meta?: MediaMetadata;
}

export interface AudioClip {
  id: string;
  assetId: string;
  name: string;
  url: string;
  filePath?: string;
  duration: number;
  sourceDuration: number;
  trimStart: number;
  volume: number; // 0..150
  meta?: MediaMetadata;
}

export interface Swatch {
  hex: string;
  rgb: [number, number, number];
  ratio: number;
}

export interface HistogramData {
  r: number[]; // 64 bins normalized 0..1
  g: number[];
  b: number[];
  luma: number[];
}

export interface ColorAnalysis {
  swatches: Swatch[];
  warmth: number;
  warmthLabel: string;
  brightness: number;
  brightnessLabel: string;
  histogram: HistogramData;
}

export interface ExportMp4Payload {
  clips: TimelineClip[];
  audioClips: AudioClip[];
  subtitles?: SubtitleCue[];
  width: number;
  height: number;
  fps: number;
  crf?: number;
  defaultName: string;
}

export interface DesktopAPI {
  isDesktop: boolean;
  openMedia: (
    kindFilter?: 'all' | 'audio'
  ) => Promise<
    Array<{
      filePath: string;
      name: string;
      kind: MediaKind;
      url: string;
      meta?: MediaMetadata;
    }>
  >;
  toMediaInfo: (filePath: string) => Promise<{
    filePath: string;
    name: string;
    kind: MediaKind;
    url: string;
    meta?: MediaMetadata;
  } | null>;
  getPathForFile: (file: File) => string;
  importSrt: () => Promise<{ canceled: boolean; content?: string; name?: string }>;
  exportSrt: (payload: {
    content: string;
    defaultName: string;
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  exportImage: (payload: {
    dataUrl: string;
    defaultName: string;
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  exportMp4: (
    payload: ExportMp4Payload
  ) => Promise<{ ok: boolean; canceled?: boolean; filePath?: string; error?: string }>;
  cancelExport: () => Promise<{ canceled: boolean }>;
  onExportProgress: (cb: (data: { percent: number }) => void) => () => void;
  loadStore: () => Promise<{
    media: MediaAsset[];
    clips: TimelineClip[];
    audioClips: AudioClip[];
    subtitles?: SubtitleCue[];
    aspect: ProjectAspect;
  } | null>;
  saveStore: (state: {
    media: MediaAsset[];
    clips: TimelineClip[];
    audioClips: AudioClip[];
    subtitles: SubtitleCue[];
    aspect: ProjectAspect;
  }) => Promise<{ ok: boolean; error?: string }>;
}

declare global {
  interface Window {
    desktopAPI?: DesktopAPI;
  }
}
