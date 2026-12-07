import type { ClipTransition, TimelineClip, TransitionType } from '../types';

export type TransitionCategory = '基础叠加' | '运镜推滑' | '光圈几何' | '创意切换';

export interface TransitionDefinition {
  type: TransitionType;
  name: string;
  desc: string;
  category: TransitionCategory;
  ffmpegName: string;
  previewGradient: string;
  defaultDuration: number;
}

export const TRANSITION_CATALOG: TransitionDefinition[] = [
  // ===== 基础叠加 (3) =====
  {
    type: 'dissolve',
    name: '电影叠化',
    desc: '柔和交叉溶解，风光叙事首选',
    category: '基础叠加',
    ffmpegName: 'fade',
    previewGradient: 'linear-gradient(90deg, #2b2c31 0%, #52535c 50%, #8c8d96 100%)',
    defaultDuration: 0.8,
  },
  {
    type: 'fadeblack',
    name: '黑场过渡',
    desc: '经纯黑短暂停顿切入下一镜',
    category: '基础叠加',
    ffmpegName: 'fadeblack',
    previewGradient: 'linear-gradient(90deg, #4a4b52 0%, #09090b 50%, #4a4b52 100%)',
    defaultDuration: 0.9,
  },
  {
    type: 'fadewhite',
    name: '闪白过渡',
    desc: '高光闪白切场，适合卡点与日出',
    category: '基础叠加',
    ffmpegName: 'fadewhite',
    previewGradient: 'linear-gradient(90deg, #3b3c42 0%, #e4e4e7 50%, #3b3c42 100%)',
    defaultDuration: 0.6,
  },

  // ===== 运镜推滑 (5) =====
  {
    type: 'slideleft',
    name: '左滑切入',
    desc: '下一镜头自右向左推入画面',
    category: '运镜推滑',
    ffmpegName: 'slideleft',
    previewGradient: 'linear-gradient(90deg, #1f2024 0%, #1f2024 49%, #787982 50%, #3c3d44 100%)',
    defaultDuration: 0.7,
  },
  {
    type: 'slideright',
    name: '右滑切入',
    desc: '下一镜头自左向右平滑推入',
    category: '运镜推滑',
    ffmpegName: 'slideright',
    previewGradient: 'linear-gradient(90deg, #3c3d44 0%, #787982 50%, #1f2024 51%, #1f2024 100%)',
    defaultDuration: 0.7,
  },
  {
    type: 'slideup',
    name: '上推切入',
    desc: '自下而上流畅推镜切换',
    category: '运镜推滑',
    ffmpegName: 'slideup',
    previewGradient: 'linear-gradient(180deg, #1f2024 0%, #1f2024 48%, #787982 50%, #3c3d44 100%)',
    defaultDuration: 0.7,
  },
  {
    type: 'slidedown',
    name: '下推切入',
    desc: '自上而下帷幕式推入切换',
    category: '运镜推滑',
    ffmpegName: 'slidedown',
    previewGradient: 'linear-gradient(180deg, #3c3d44 0%, #787982 50%, #1f2024 52%, #1f2024 100%)',
    defaultDuration: 0.7,
  },
  {
    type: 'smoothleft',
    name: '丝滑横移',
    desc: '带柔边的平滑水平推镜过渡',
    category: '运镜推滑',
    ffmpegName: 'smoothleft',
    previewGradient: 'linear-gradient(90deg, #202126 0%, #64656e 56%, #28292f 100%)',
    defaultDuration: 0.8,
  },

  // ===== 光圈几何 (5) =====
  {
    type: 'wipeleft',
    name: '向左擦除',
    desc: '利落竖向分割线自右向左横扫',
    category: '光圈几何',
    ffmpegName: 'wipeleft',
    previewGradient: 'linear-gradient(90deg, #323338 0%, #323338 49.5%, #d4d4d8 50%, #1d1e22 51.5%)',
    defaultDuration: 0.65,
  },
  {
    type: 'wiperight',
    name: '向右擦除',
    desc: '利落竖向分割线自左向右横扫',
    category: '光圈几何',
    ffmpegName: 'wiperight',
    previewGradient: 'linear-gradient(90deg, #1d1e22 0%, #1d1e22 48.5%, #d4d4d8 50%, #323338 50.5%)',
    defaultDuration: 0.65,
  },
  {
    type: 'wipeup',
    name: '向上揭幕',
    desc: '水平分割线向上平滑揭开下一镜',
    category: '光圈几何',
    ffmpegName: 'wipeup',
    previewGradient: 'linear-gradient(180deg, #323338 0%, #323338 49%, #d4d4d8 50%, #1d1e22 52%)',
    defaultDuration: 0.65,
  },
  {
    type: 'circleopen',
    name: '光圈展开',
    desc: '由画面中心向四周圆弧展开',
    category: '光圈几何',
    ffmpegName: 'circleopen',
    previewGradient: 'radial-gradient(circle, #8e8f99 16%, #3f4048 48%, #18181b 78%)',
    defaultDuration: 0.85,
  },
  {
    type: 'circleclose',
    name: '光圈收拢',
    desc: '电影古典圆孔收拢切入下一幕',
    category: '光圈几何',
    ffmpegName: 'circleclose',
    previewGradient: 'radial-gradient(circle, #18181b 22%, #3f4048 56%, #8e8f99 88%)',
    defaultDuration: 0.85,
  },

  // ===== 创意切换 (3) =====
  {
    type: 'zoomin',
    name: '镜头推切',
    desc: '高速推进放大无缝切入下一画面',
    category: '创意切换',
    ffmpegName: 'zoomin',
    previewGradient: 'radial-gradient(circle, #c4c4cc 10%, #52525b 45%, #18181b 85%)',
    defaultDuration: 0.65,
  },
  {
    type: 'radial',
    name: '时钟扫切',
    desc: '顺时针扇形扫描切换，纪录片经典',
    category: '创意切换',
    ffmpegName: 'radial',
    previewGradient: 'conic-gradient(from 0deg, #8a8b94 0deg, #27272c 140deg, #52535c 360deg)',
    defaultDuration: 0.8,
  },
  {
    type: 'pixelize',
    name: '像素溶解',
    desc: '数码像素格化模糊后重塑下一镜',
    category: '创意切换',
    ffmpegName: 'pixelize',
    previewGradient: 'repeating-linear-gradient(45deg, #2a2b30 0 6px, #4e5059 6px 12px)',
    defaultDuration: 0.75,
  },
];

export function getTransitionDef(type?: TransitionType): TransitionDefinition | null {
  if (!type || type === 'none') return null;
  return TRANSITION_CATALOG.find((t) => t.type === type) ?? null;
}

export interface ClipLayoutSlot {
  clip: TimelineClip;
  index: number;
  startSec: number;
  endSec: number;
  /** Overlap duration (seconds) with the NEXT clip due to transitionOut */
  overlapOut: number;
  transitionOut: ClipTransition | null;
}

/**
 * Compute exact master timeline start/end slots with xfade transition overlap.
 * Shared across Timeline UI, PreviewPlayer, and FFmpeg export for 100% sync.
 */
export function computeTimelineLayout(clips: TimelineClip[]): {
  slots: ClipLayoutSlot[];
  totalDuration: number;
} {
  const slots: ClipLayoutSlot[] = [];
  let cursor = 0;

  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const nextClip = clips[i + 1];
    const dur = Math.max(0.4, clip.duration);
    const startSec = cursor;
    const endSec = startSec + dur;

    let overlapOut = 0;
    let activeTrans: ClipTransition | null = null;
    if (nextClip && clip.transitionOut && clip.transitionOut.type !== 'none') {
      const maxOverlap = Math.min(dur * 0.45, Math.max(0.4, nextClip.duration) * 0.45);
      const clamped = Math.max(0.2, Math.min(2.0, clip.transitionOut.duration, maxOverlap));
      if (clamped >= 0.2) {
        overlapOut = Number(clamped.toFixed(3));
        activeTrans = { type: clip.transitionOut.type, duration: overlapOut };
      }
    }

    slots.push({
      clip,
      index: i,
      startSec,
      endSec,
      overlapOut,
      transitionOut: activeTrans,
    });

    cursor = endSec - overlapOut;
  }

  const totalDuration = slots.length > 0 ? slots[slots.length - 1].endSec : 0;
  return { slots, totalDuration };
}

export interface PlaybackWindow {
  primary: {
    clip: TimelineClip;
    offset: number;
    start: number;
    index: number;
  } | null;
  incoming: {
    clip: TimelineClip;
    offset: number;
    start: number;
    index: number;
    transition: ClipTransition;
    progress: number; // 0..1
  } | null;
}

/** Resolve active primary clip (and optional overlapping incoming clip during a transition) */
export function resolvePlaybackAt(
  slots: ClipLayoutSlot[],
  timeSec: number
): PlaybackWindow {
  if (slots.length === 0) return { primary: null, incoming: null };
  const t = Math.max(0, timeSec);

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const nextSlot = slots[i + 1];

    if (nextSlot && slot.overlapOut > 0 && slot.transitionOut) {
      const transStart = slot.endSec - slot.overlapOut;
      if (t >= transStart && t < slot.endSec) {
        const progress = Math.max(0, Math.min(1, (t - transStart) / slot.overlapOut));
        return {
          primary: {
            clip: slot.clip,
            offset: Math.max(0, Math.min(slot.clip.duration, t - slot.startSec)),
            start: slot.startSec,
            index: i,
          },
          incoming: {
            clip: nextSlot.clip,
            offset: Math.max(0, Math.min(nextSlot.clip.duration, t - nextSlot.startSec)),
            start: nextSlot.startSec,
            index: i + 1,
            transition: slot.transitionOut,
            progress,
          },
        };
      }
    }

    const effectiveEnd = nextSlot ? slot.endSec - slot.overlapOut : slot.endSec;
    if (t < effectiveEnd || i === slots.length - 1) {
      return {
        primary: {
          clip: slot.clip,
          offset: Math.max(0, Math.min(slot.clip.duration, t - slot.startSec)),
          start: slot.startSec,
          index: i,
        },
        incoming: null,
      };
    }
  }

  const last = slots[slots.length - 1];
  return {
    primary: {
      clip: last.clip,
      offset: last.clip.duration,
      start: last.startSec,
      index: slots.length - 1,
    },
    incoming: null,
  };
}
