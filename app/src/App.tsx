import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Blend,
  Download,
  Film,
  FolderOpen,
  Gauge,
  Image as ImageIcon,
  Layers,
  Music,
  SlidersHorizontal,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import './App.css';
import './studio-v2.css';
import { EffectControlsPanel } from './components/EffectControlsPanel';
import {
  ExportModal,
  type FrameExportOptions,
  type Mp4ExportOptions,
} from './components/ExportModal';
import { PhotoRetouchPanel } from './components/PhotoRetouchPanel';
import { PreviewPlayer } from './components/PreviewPlayer';
import { ScrubbyValue } from './components/ScrubbyValue';
import { SubtitleInspector } from './components/SubtitleInspector';
import { Timeline } from './components/Timeline';
import { TransitionInspector } from './components/TransitionInspector';
import type {
  AudioClip,
  ClipTransform,
  ClipTransition,
  ColorAdjust,
  ColorAnalysis,
  EffectType,
  GuideType,
  MediaAsset,
  ProjectAspect,
  SubtitleCue,
  TimelineClip,
  TimelineTool,
  TransitionType,
} from './types';
import { extractAudioPeaks } from './utils/audioWave';
import { analyzeMediaFrameColors, renderFrameToDataUrl } from './utils/color';
import {
  createEffectInstance,
  EFFECT_CATALOG,
  getEffectDefinition,
} from './utils/effects';
import { extractVideoFilmstrip } from './utils/filmstrip';
import {
  buildCssFilter,
  DEFAULT_ADJUST,
  DEFAULT_TRANSFORM,
  FILTER_PRESETS,
  formatTime,
  PROJECT_ASPECTS,
} from './utils/filters';
import {
  createSubtitleCue,
  generateCuesFromScript,
  parseSrt,
  serializeSrt,
} from './utils/srt';
import {
  computeTimelineLayout,
  resolvePlaybackAt,
  TRANSITION_CATALOG,
} from './utils/transitions';

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function probeMediaDuration(url: string, kind: 'video' | 'audio'): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement(kind);
    el.preload = 'metadata';
    el.src = url;
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 5;
      resolve(Number(d.toFixed(2)));
    };
    el.onerror = () => resolve(5);
  });
}

const CALIBRATION_BARS = ['#26262a', '#3b526b', '#52736b', '#9c784c', '#7c4a42', '#b8b8be'];

interface HistorySnapshot {
  clips: TimelineClip[];
  audioClips: AudioClip[];
  subtitles: SubtitleCue[];
}

function cloneSnapshot(s: HistorySnapshot): HistorySnapshot {
  return {
    clips: s.clips.map((c) => ({
      ...c,
      adjust: { ...c.adjust },
      transform: c.transform ? { ...c.transform } : undefined,
      effects: c.effects ? c.effects.map((fx) => ({ ...fx, params: { ...fx.params } })) : undefined,
      transitionOut: c.transitionOut ? { ...c.transitionOut } : undefined,
    })),
    audioClips: s.audioClips.map((a) => ({ ...a })),
    subtitles: s.subtitles.map((sub) => ({ ...sub })),
  };
}

export function App() {
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [audioClips, setAudioClips] = useState<AudioClip[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>([]);
  const [audioPeaksMap, setAudioPeaksMap] = useState<Record<string, number[]>>({});
  const [videoFilmstripMap, setVideoFilmstripMap] = useState<Record<string, string[]>>({});
  const [aspect, setAspect] = useState<ProjectAspect>('16:9');
  const [leftTab, setLeftTab] = useState<
    'media' | 'audio' | 'subtitles' | 'filters' | 'effects' | 'transitions'
  >('media');
  const [rightTab, setRightTab] = useState<'color' | 'fx' | 'edit' | 'meta'>('color');
  const [batchScript, setBatchScript] = useState('');
  const [batchSecPerLine, setBatchSecPerLine] = useState(2.5);

  // Resizable docked panel dimensions
  const [leftWidth, setLeftWidth] = useState(296);
  const [rightWidth, setRightWidth] = useState(304);
  const [timelineHeight, setTimelineHeight] = useState(250);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Timeline Pro Tools & Track Controls
  const [activeTool, setActiveTool] = useState<TimelineTool>('select');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [hideSubtitles, setHideSubtitles] = useState(false);
  const [hideVideo, setHideVideo] = useState(false);
  const [shuttleRate, setShuttleRate] = useState<number>(1);

  // Undo / Redo History Stack (40 steps)
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [selectedTransitionClipId, setSelectedTransitionClipId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [guide, setGuide] = useState<GuideType>('none');
  const [pxPerSec, setPxPerSec] = useState(48);

  const [colorAnalysis, setColorAnalysis] = useState<ColorAnalysis | null>(null);
  const [exportModalMode, setExportModalMode] = useState<'video' | 'frame' | null>(null);
  const [exporting, setExporting] = useState<{ active: boolean; percent: number }>({
    active: false,
    percent: 0,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const activeSourceRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const decodingAudioIdsRef = useRef<Set<string>>(new Set());
  const extractingFilmstripIdsRef = useRef<Set<string>>(new Set());
  const prevAudioPlayingRef = useRef(false);
  const audioTargetRef = useRef(0);
  const isPlayingRef = useRef(false);
  const latestStateRef = useRef<HistorySnapshot>({ clips: [], audioClips: [], subtitles: [] });

  useEffect(() => {
    latestStateRef.current = { clips, audioClips, subtitles };
  }, [clips, audioClips, subtitles]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const pushHistory = useCallback(() => {
    const snap = cloneSnapshot(latestStateRef.current);
    setUndoStack((prev) => [...prev.slice(-39), snap]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      const currentSnap = cloneSnapshot(latestStateRef.current);
      setRedoStack((r) => [...r.slice(-39), currentSnap]);
      setClips(target.clips);
      setAudioClips(target.audioClips);
      setSubtitles(target.subtitles);
      showToast('已撤销上一步操作');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      const currentSnap = cloneSnapshot(latestStateRef.current);
      setUndoStack((u) => [...u.slice(-39), currentSnap]);
      setClips(target.clips);
      setAudioClips(target.audioClips);
      setSubtitles(target.subtitles);
      showToast('已重做操作');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  const toggleSection = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Drag-resize handlers for docked workspace panes
  const startResizeLeft = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const onMove = (ev: PointerEvent) => {
      setLeftWidth(Math.max(196, Math.min(420, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResizeRight = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMove = (ev: PointerEvent) => {
      setRightWidth(Math.max(236, Math.min(430, startW - (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResizeTimeline = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = timelineHeight;
    const onMove = (ev: PointerEvent) => {
      setTimelineHeight(Math.max(150, Math.min(360, startH - (ev.clientY - startY))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  useEffect(() => {
    let alive = true;
    async function hydrate() {
      try {
        if (window.desktopAPI) {
          const saved = await window.desktopAPI.loadStore();
          if (alive && saved) {
            if (Array.isArray(saved.media)) setMedia(saved.media);
            if (Array.isArray(saved.clips)) setClips(saved.clips);
            if (Array.isArray(saved.audioClips)) setAudioClips(saved.audioClips);
            if (Array.isArray(saved.subtitles)) setSubtitles(saved.subtitles);
            if (saved.aspect) setAspect(saved.aspect);
          }
        }
      } finally {
        if (alive) setHydrated(true);
      }
    }
    hydrate();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !window.desktopAPI) return;
    const timer = window.setTimeout(() => {
      window.desktopAPI?.saveStore({ media, clips, audioClips, subtitles, aspect });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [media, clips, audioClips, subtitles, aspect, hydrated]);

  useEffect(() => {
    for (const ac of audioClips) {
      if (!audioPeaksMap[ac.assetId] && !decodingAudioIdsRef.current.has(ac.assetId)) {
        decodingAudioIdsRef.current.add(ac.assetId);
        extractAudioPeaks(ac.url, 120).then((peaks) => {
          setAudioPeaksMap((prev) => ({ ...prev, [ac.assetId]: peaks }));
        });
      }
    }
  }, [audioClips, audioPeaksMap]);

  // Extract real video filmstrip frames for CapCut / Pr style V1 video blocks
  useEffect(() => {
    for (const c of clips) {
      if (
        c.kind === 'video' &&
        !videoFilmstripMap[c.assetId] &&
        !extractingFilmstripIdsRef.current.has(c.assetId)
      ) {
        extractingFilmstripIdsRef.current.add(c.assetId);
        extractVideoFilmstrip(c.url, 8, 52).then((frames) => {
          if (frames.length > 0) {
            setVideoFilmstripMap((prev) => ({ ...prev, [c.assetId]: frames }));
          }
        });
      }
    }
  }, [clips, videoFilmstripMap]);

  useEffect(() => {
    if (!window.desktopAPI) return;
    return window.desktopAPI.onExportProgress(({ percent }) => {
      setExporting((prev) => (prev.active ? { active: true, percent } : prev));
    });
  }, []);

  const { slots: clipSlots, totalDuration } = useMemo(
    () => computeTimelineLayout(clips),
    [clips]
  );

  const safeCurrentTime = Math.min(currentTime, totalDuration);

  const playbackWindow = useMemo(
    () => resolvePlaybackAt(clipSlots, safeCurrentTime),
    [clipSlots, safeCurrentTime]
  );

  const activePlayback = playbackWindow.primary ?? {
    clip: null,
    offset: 0,
    start: 0,
    index: -1,
  };

  const selectedClip =
    clips.find((c) => c.id === selectedClipId) ?? activePlayback.clip;

  const selectedAudio = useMemo(
    () => audioClips.find((a) => a.id === selectedAudioId) ?? null,
    [audioClips, selectedAudioId]
  );

  const selectedSubtitle = useMemo(
    () => subtitles.find((s) => s.id === selectedSubtitleId) ?? null,
    [subtitles, selectedSubtitleId]
  );

  const selectedTransitionSeam = useMemo(() => {
    if (!selectedTransitionClipId) return null;
    const idx = clips.findIndex((c) => c.id === selectedTransitionClipId);
    if (idx === -1 || idx >= clips.length - 1) return null;
    return {
      fromClip: clips[idx],
      toClip: clips[idx + 1],
      index: idx,
    };
  }, [clips, selectedTransitionClipId]);

  const activeSubtitles = useMemo(
    () =>
      subtitles.filter(
        (s) => s.text.trim() && safeCurrentTime >= s.start && safeCurrentTime < s.end
      ),
    [subtitles, safeCurrentTime]
  );

  useEffect(() => {
    if (!isPlaying || totalDuration <= 0) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000) * shuttleRate;
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          setShuttleRate(1);
          return totalDuration;
        }
        if (next <= 0 && shuttleRate < 0) {
          setIsPlaying(false);
          setShuttleRate(1);
          return 0;
        }
        return Math.max(0, next);
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration, shuttleRate]);

  const primaryAudio = audioClips[0] ?? null;
  const audioTargetTime = primaryAudio
    ? Math.min(
        Math.max(0, primaryAudio.sourceDuration - 0.02),
        primaryAudio.trimStart + safeCurrentTime
      )
    : 0;

  useEffect(() => {
    audioTargetRef.current = audioTargetTime;
    isPlayingRef.current = isPlaying;
  }, [audioTargetTime, isPlaying]);

  useEffect(() => {
    const audioEl = bgAudioRef.current;
    const justStarted = isPlaying && !prevAudioPlayingRef.current;
    prevAudioPlayingRef.current = isPlaying;

    if (!audioEl || !primaryAudio) return;
    audioEl.muted = isMuted;
    audioEl.volume = Math.min(1, primaryAudio.volume / 100);

    const withinAudioRange = safeCurrentTime < primaryAudio.duration;

    if (!isPlaying || !withinAudioRange) {
      if (!audioEl.paused) audioEl.pause();
      if (
        !isPlaying &&
        audioEl.readyState >= 1 &&
        !audioEl.seeking &&
        Math.abs(audioEl.currentTime - audioTargetTime) > 0.05
      ) {
        try {
          audioEl.currentTime = audioTargetTime;
        } catch {
          // ignore
        }
      }
      return;
    }

    if (audioEl.readyState >= 1) {
      const drift = Math.abs(audioEl.currentTime - audioTargetTime);
      const shouldSeek = !audioEl.seeking && (justStarted ? drift > 0.08 : drift > 0.6);
      if (shouldSeek) {
        try {
          audioEl.currentTime = audioTargetTime;
        } catch {
          // ignore
        }
      }
      if (audioEl.paused) {
        audioEl.play().catch(() => {});
      }
    }
  }, [primaryAudio, audioTargetTime, safeCurrentTime, isPlaying, isMuted]);

  const refreshAnalysis = useCallback(
    (el: HTMLImageElement | HTMLVideoElement | null, adjust?: ColorAdjust) => {
      if (!el) {
        setColorAnalysis(null);
        return;
      }
      const analysis = analyzeMediaFrameColors(el, adjust, 5);
      if (analysis) setColorAnalysis(analysis);
    },
    []
  );

  const handleSourceReady = useCallback(
    (el: HTMLImageElement | HTMLVideoElement | null) => {
      activeSourceRef.current = el;
      refreshAnalysis(el, activePlayback.clip?.adjust);

      if (
        el instanceof HTMLImageElement &&
        activePlayback.clip &&
        !activePlayback.clip.meta?.width
      ) {
        const nw = el.naturalWidth;
        const nh = el.naturalHeight;
        if (nw && nh) {
          const cid = activePlayback.clip.id;
          setClips((prev) =>
            prev.map((c) =>
              c.id === cid && c.meta
                ? { ...c, meta: { ...c.meta, width: nw, height: nh } }
                : c
            )
          );
        }
      }
    },
    [activePlayback.clip, refreshAnalysis]
  );

  useEffect(() => {
    if (!activeSourceRef.current || !activePlayback.clip) return;
    const timer = window.setTimeout(() => {
      refreshAnalysis(activeSourceRef.current, activePlayback.clip?.adjust);
    }, 55);
    return () => window.clearTimeout(timer);
  }, [activePlayback.clip?.adjust, refreshAnalysis]); // eslint-disable-line react-hooks/exhaustive-deps

  const addAssetToTimeline = useCallback(
    (asset: MediaAsset) => {
      pushHistory();
      if (asset.kind === 'audio') {
        const dur = asset.duration ?? asset.meta?.duration ?? 30;
        const ac: AudioClip = {
          id: createId(),
          assetId: asset.id,
          name: asset.name,
          url: asset.url,
          filePath: asset.filePath,
          duration: dur,
          sourceDuration: dur,
          trimStart: 0,
          volume: 85,
          meta: asset.meta,
        };
        setAudioClips([ac]);
        setSelectedAudioId(ac.id);
        setSelectedClipId(null);
        showToast(`已载入音轨: ${asset.name}`);
        return;
      }

      const fullVideoDur = asset.duration ?? asset.meta?.duration ?? 6;
      const dur = asset.kind === 'image' ? 4.0 : fullVideoDur;
      const newClip: TimelineClip = {
        id: createId(),
        assetId: asset.id,
        name: asset.name,
        kind: asset.kind,
        url: asset.url,
        filePath: asset.filePath,
        duration: dur,
        sourceDuration: asset.kind === 'video' ? fullVideoDur : undefined,
        trimStart: 0,
        fitMode: 'cover',
        adjust: { ...DEFAULT_ADJUST },
        motion: asset.kind === 'image' ? 'zoom-in' : 'none',
        fadeIn: false,
        fadeOut: false,
        watermarkStyle: 'none',
        textOverlay: '',
        textPosition: 'bottom',
        textSize: 44,
        meta: asset.meta,
      };
      setClips((prev) => {
        if (prev.length === 0 && dur > 25) {
          // Auto-fit timeline zoom so long videos fit comfortably in view
          setPxPerSec(Math.max(4, Math.min(48, Math.round(860 / dur))));
        }
        return [...prev, newClip];
      });
      setSelectedClipId(newClip.id);
      setSelectedAudioId(null);
      setSelectedTransitionClipId(null);
      if (asset.kind === 'image') {
        setSelectedSubtitleId(null);
        setRightTab('color');
      }
    },
    [pushHistory, showToast]
  );

  const handleImportMedia = useCallback(
    async (kindFilter: 'all' | 'audio' = 'all') => {
      if (!window.desktopAPI) {
        showToast('请在桌面版可执行文件中使用媒体导入');
        return;
      }
      const picked = await window.desktopAPI.openMedia(kindFilter);
      if (!picked.length) return;

      const assets: MediaAsset[] = [];
      for (const item of picked) {
        let duration = item.meta?.duration;
        if (!duration && (item.kind === 'video' || item.kind === 'audio')) {
          duration = await probeMediaDuration(item.url, item.kind);
        }
        assets.push({
          id: createId(),
          name: item.name,
          kind: item.kind,
          url: item.url,
          filePath: item.filePath,
          duration,
          meta: item.meta,
        });
      }

      setMedia((prev) => [...prev, ...assets]);
      if (clips.length === 0) {
        for (const a of assets) addAssetToTimeline(a);
      }
      showToast(`已导入 ${assets.length} 项媒体文件`);
    },
    [clips.length, addAssetToTimeline, showToast]
  );

  const handleDropFiles = useCallback(
    async (files: FileList) => {
      if (!window.desktopAPI) return;
      const assets: MediaAsset[] = [];
      for (const file of Array.from(files)) {
        const fp = window.desktopAPI.getPathForFile(file);
        if (!fp) continue;
        const info = await window.desktopAPI.toMediaInfo(fp);
        if (!info) continue;
        let duration = info.meta?.duration;
        if (!duration && (info.kind === 'video' || info.kind === 'audio')) {
          duration = await probeMediaDuration(info.url, info.kind);
        }
        assets.push({
          id: createId(),
          name: info.name,
          kind: info.kind,
          url: info.url,
          filePath: info.filePath,
          duration,
          meta: info.meta,
        });
      }
      if (!assets.length) return;
      setMedia((prev) => [...prev, ...assets]);
      for (const a of assets) addAssetToTimeline(a);
      showToast(`已导入 ${assets.length} 项媒体文件`);
    },
    [addAssetToTimeline, showToast]
  );

  const updateSelectedClip = useCallback(
    (updater: (clip: TimelineClip) => TimelineClip) => {
      const targetId = selectedClip?.id;
      if (!targetId) return;
      setClips((prev) => prev.map((c) => (c.id === targetId ? updater(c) : c)));
    },
    [selectedClip?.id]
  );

  const updateAdjust = useCallback(
    (patch: Partial<ColorAdjust>) => {
      updateSelectedClip((c) => ({
        ...c,
        adjust: { ...c.adjust, ...patch, presetId: patch.presetId ?? 'custom' },
      }));
    },
    [updateSelectedClip]
  );

  const updateTransform = useCallback(
    (patch: Partial<ClipTransform>) => {
      updateSelectedClip((c) => ({
        ...c,
        transform: { ...(c.transform ?? DEFAULT_TRANSFORM), ...patch },
      }));
    },
    [updateSelectedClip]
  );

  const handleAutoEnhance = useCallback(() => {
    if (!selectedClip) return;
    pushHistory();
    const luma = colorAnalysis?.brightness ?? 50;
    const expBoost = luma < 42 ? 108 : luma > 68 ? 95 : 102;
    const shLift = luma < 45 ? 24 : 14;
    const hiRecover = luma > 60 ? -24 : -14;
    updateSelectedClip((c) => ({
      ...c,
      adjust: {
        ...DEFAULT_ADJUST,
        ...c.adjust,
        brightness: expBoost,
        contrast: 112,
        highlights: hiRecover,
        shadows: shLift,
        whites: 8,
        blacks: -6,
        vibrance: 18,
        clarity: 16,
        dehaze: 14,
        sharpen: 18,
        presetId: 'auto',
      },
    }));
    showToast('已按画面直方图完成智能影调优化');
  }, [selectedClip, colorAnalysis?.brightness, pushHistory, updateSelectedClip, showToast]);

  const handleSyncAdjustToAll = useCallback(() => {
    if (!selectedClip) return;
    pushHistory();
    const srcAdj = { ...selectedClip.adjust };
    setClips((prev) =>
      prev.map((c) =>
        c.id === selectedClip.id ? c : { ...c, adjust: { ...srcAdj } }
      )
    );
    showToast(`已将当前修图调色同步至全部 ${clips.length} 个片段`);
  }, [selectedClip, clips.length, pushHistory, showToast]);

  // AE Effect Stack handlers
  const handleAddEffect = useCallback(
    (type: EffectType) => {
      if (!selectedClip) {
        showToast('请先在时间线选择要添加效果的片段');
        return;
      }
      const inst = createEffectInstance(type, createId());
      updateSelectedClip((c) => ({
        ...c,
        effects: [...(c.effects || []), inst],
      }));
      setRightTab('fx');
    },
    [selectedClip, updateSelectedClip, showToast]
  );

  const handleToggleEffect = useCallback(
    (fxId: string) => {
      updateSelectedClip((c) => ({
        ...c,
        effects: (c.effects || []).map((fx) =>
          fx.id === fxId ? { ...fx, enabled: !fx.enabled } : fx
        ),
      }));
    },
    [updateSelectedClip]
  );

  const handleUpdateEffectParam = useCallback(
    (fxId: string, key: string, value: number) => {
      updateSelectedClip((c) => ({
        ...c,
        effects: (c.effects || []).map((fx) =>
          fx.id === fxId ? { ...fx, params: { ...fx.params, [key]: value } } : fx
        ),
      }));
    },
    [updateSelectedClip]
  );

  const handleResetEffect = useCallback(
    (fxId: string) => {
      updateSelectedClip((c) => ({
        ...c,
        effects: (c.effects || []).map((fx) => {
          if (fx.id !== fxId) return fx;
          const def = getEffectDefinition(fx.type);
          const defaults: Record<string, number> = {};
          for (const p of def.params) defaults[p.key] = p.defaultValue;
          return { ...fx, params: defaults };
        }),
      }));
    },
    [updateSelectedClip]
  );

  const handleMoveEffect = useCallback(
    (fxId: string, dir: -1 | 1) => {
      updateSelectedClip((c) => {
        const list = [...(c.effects || [])];
        const idx = list.findIndex((fx) => fx.id === fxId);
        const target = idx + dir;
        if (idx === -1 || target < 0 || target >= list.length) return c;
        const [item] = list.splice(idx, 1);
        list.splice(target, 0, item);
        return { ...c, effects: list };
      });
    },
    [updateSelectedClip]
  );

  const handleRemoveEffect = useCallback(
    (fxId: string) => {
      updateSelectedClip((c) => ({
        ...c,
        effects: (c.effects || []).filter((fx) => fx.id !== fxId),
      }));
    },
    [updateSelectedClip]
  );

  const handleClearEffects = useCallback(() => {
    updateSelectedClip((c) => ({ ...c, effects: [] }));
  }, [updateSelectedClip]);

  const handleSyncEffectsToAll = useCallback(() => {
    if (!selectedClip) return;
    const srcEffects = selectedClip.effects || [];
    setClips((prev) =>
      prev.map((c) =>
        c.id === selectedClip.id
          ? c
          : {
              ...c,
              effects: srcEffects.map((fx) => ({
                ...fx,
                id: createId(),
                params: { ...fx.params },
              })),
            }
      )
    );
    showToast(`已将 ${srcEffects.length} 项效果同步至全部片段`);
  }, [selectedClip, showToast]);

  const handleSplitAtTime = useCallback(
    (clipId: string, timeSec: number) => {
      const slot = clipSlots.find((s) => s.clip.id === clipId);
      if (!slot) return;
      const clip = slot.clip;
      const splitOffset = timeSec - slot.startSec;
      if (splitOffset <= 0.3 || splitOffset >= clip.duration - 0.3) {
        showToast('请在片段内部位置下刀分割');
        return;
      }
      pushHistory();
      const speed = clip.speed || 1;
      const firstHalf: TimelineClip = {
        ...clip,
        duration: Number(splitOffset.toFixed(2)),
        transitionOut: undefined,
      };
      const secondHalf: TimelineClip = {
        ...clip,
        id: createId(),
        duration: Number((clip.duration - splitOffset).toFixed(2)),
        trimStart:
          clip.kind === 'video'
            ? Number((clip.trimStart + splitOffset * speed).toFixed(2))
            : 0,
        adjust: { ...clip.adjust },
        effects: (clip.effects || []).map((fx) => ({
          ...fx,
          id: createId(),
          params: { ...fx.params },
        })),
        transitionOut: clip.transitionOut ? { ...clip.transitionOut } : undefined,
      };
      const next = [...clips];
      next.splice(slot.index, 1, firstHalf, secondHalf);
      setClips(next);
      setSelectedClipId(secondHalf.id);
      setSelectedTransitionClipId(null);
      showToast('已分割片段');
    },
    [clipSlots, clips, pushHistory, showToast]
  );

  const handleSplitClip = useCallback(() => {
    const targetId = selectedClipId ?? activePlayback.clip?.id;
    if (!targetId) return;
    handleSplitAtTime(targetId, safeCurrentTime);
  }, [selectedClipId, activePlayback.clip?.id, handleSplitAtTime, safeCurrentTime]);

  const handleDuplicateClip = useCallback(() => {
    if (!selectedClip) return;
    const idx = clips.findIndex((c) => c.id === selectedClip.id);
    if (idx === -1) return;
    pushHistory();
    const copy: TimelineClip = {
      ...selectedClip,
      id: createId(),
      adjust: { ...selectedClip.adjust },
      effects: (selectedClip.effects || []).map((fx) => ({
        ...fx,
        id: createId(),
        params: { ...fx.params },
      })),
      transitionOut: undefined,
    };
    const next = [...clips];
    next.splice(idx + 1, 0, copy);
    setClips(next);
    setSelectedClipId(copy.id);
  }, [selectedClip, clips, pushHistory]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedTransitionClipId) {
      pushHistory();
      setClips((prev) =>
        prev.map((c) =>
          c.id === selectedTransitionClipId ? { ...c, transitionOut: undefined } : c
        )
      );
      setSelectedTransitionClipId(null);
      showToast('已移除转场');
      return;
    }
    if (selectedSubtitleId) {
      pushHistory();
      setSubtitles((prev) => prev.filter((s) => s.id !== selectedSubtitleId));
      setSelectedSubtitleId(null);
      return;
    }
    if (selectedAudioId) {
      pushHistory();
      setAudioClips((prev) => prev.filter((a) => a.id !== selectedAudioId));
      setSelectedAudioId(null);
      return;
    }
    if (!selectedClipId) return;
    pushHistory();
    const nextClips = clips.filter((c) => c.id !== selectedClipId);
    const { totalDuration: nextTotal } = computeTimelineLayout(nextClips);
    setClips(nextClips);
    setSelectedClipId(null);
    setCurrentTime((prev) => Math.min(prev, nextTotal));
    if (nextClips.length === 0) setIsPlaying(false);
  }, [
    selectedTransitionClipId,
    selectedSubtitleId,
    selectedAudioId,
    selectedClipId,
    clips,
    pushHistory,
    showToast,
  ]);

  const handleTrimClip = useCallback(
    (clipId: string, patch: { duration: number; trimStart?: number }) => {
      setClips((prev) =>
        prev.map((c) =>
          c.id === clipId
            ? {
                ...c,
                duration: patch.duration,
                trimStart: patch.trimStart !== undefined ? patch.trimStart : c.trimStart,
              }
            : c
        )
      );
    },
    []
  );

  const handleTrimAudio = useCallback(
    (audioId: string, patch: { duration: number; trimStart: number }) => {
      setAudioClips((prev) =>
        prev.map((a) =>
          a.id === audioId
            ? { ...a, duration: patch.duration, trimStart: patch.trimStart }
            : a
        )
      );
    },
    []
  );

  const handleReorderClip = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      pushHistory();
      setClips((prev) => {
        if (
          fromIndex < 0 ||
          fromIndex >= prev.length ||
          toIndex < 0 ||
          toIndex >= prev.length
        ) {
          return prev;
        }
        const next = [...prev];
        const [item] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, item);
        return next;
      });
      showToast('已调整片段顺序');
    },
    [pushHistory, showToast]
  );

  const handleSetClipSpeed = useCallback(
    (newSpeed: number) => {
      if (!selectedClip || selectedClip.kind !== 'video') return;
      pushHistory();
      const clamped = Math.max(0.25, Math.min(4, Number(newSpeed.toFixed(2))));
      const oldSpeed = selectedClip.speed || 1;
      const sourceSpan = selectedClip.duration * oldSpeed;
      const maxSpan = Math.max(
        0.4,
        (selectedClip.sourceDuration ?? sourceSpan) - selectedClip.trimStart
      );
      const nextDur = Math.max(
        0.4,
        Math.min(maxSpan / clamped, Number((sourceSpan / clamped).toFixed(2)))
      );
      updateSelectedClip((c) => ({
        ...c,
        speed: clamped,
        duration: nextDur,
      }));
    },
    [selectedClip, pushHistory, updateSelectedClip]
  );

  const handleSetTransition = useCallback(
    (clipId: string, trans: ClipTransition | undefined) => {
      pushHistory();
      setClips((prev) =>
        prev.map((c) => (c.id === clipId ? { ...c, transitionOut: trans } : c))
      );
    },
    [pushHistory]
  );

  const handleApplyTransitionToAll = useCallback(
    (trans: ClipTransition) => {
      if (clips.length < 2) {
        showToast('至少需要 2 个片段才能添加转场');
        return;
      }
      pushHistory();
      setClips((prev) =>
        prev.map((c, idx) =>
          idx < prev.length - 1 ? { ...c, transitionOut: { ...trans } } : c
        )
      );
      showToast(`已将转场应用到全部 ${clips.length - 1} 处接缝`);
    },
    [clips.length, pushHistory, showToast]
  );

  const handleQuickApplyTransition = useCallback(
    (type: TransitionType, defaultDur: number) => {
      if (clips.length < 2) {
        showToast('请先在时间线放入至少 2 个片段');
        return;
      }
      const targetId =
        selectedTransitionClipId ??
        (selectedClipId && clips[clips.length - 1]?.id !== selectedClipId
          ? selectedClipId
          : clips[0].id);
      handleSetTransition(targetId, { type, duration: defaultDur });
      setSelectedTransitionClipId(targetId);
      setSelectedSubtitleId(null);
      setSelectedAudioId(null);
      showToast('已添加片段转场');
    },
    [clips, selectedTransitionClipId, selectedClipId, handleSetTransition, showToast]
  );

  const handleFitZoom = useCallback(() => {
    if (totalDuration <= 0) return;
    const fitPx = Math.max(4, Math.min(120, Math.round(780 / Math.max(2, totalDuration))));
    setPxPerSec(fitPx);
  }, [totalDuration]);

  const handleStepFrame = useCallback(
    (dir: -1 | 1, coarse = false) => {
      setIsPlaying(false);
      setShuttleRate(1);
      const delta = coarse ? dir * 1.0 : dir * (1 / 30);
      setCurrentTime((prev) =>
        Math.max(0, Math.min(totalDuration, Number((prev + delta).toFixed(3))))
      );
    },
    [totalDuration]
  );

  // T1 Subtitle handlers
  const handleAddSubtitleAtPlayhead = useCallback(() => {
    const dur = totalDuration > 0 ? Math.min(2.5, Math.max(0.8, totalDuration - safeCurrentTime)) : 2.5;
    const cue = createSubtitleCue(safeCurrentTime, dur, '在此输入字幕');
    setSubtitles((prev) => [...prev, cue].sort((a, b) => a.start - b.start));
    setSelectedSubtitleId(cue.id);
    setSelectedAudioId(null);
    setLeftTab('subtitles');
    showToast(`已在 00:${formatTime(cue.start)} 插入字幕`);
  }, [safeCurrentTime, totalDuration, showToast]);

  const handleUpdateSubtitle = useCallback((id: string, patch: Partial<SubtitleCue>) => {
    setSubtitles((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const handleUpdateSubtitleTiming = useCallback((id: string, start: number, end: number) => {
    setSubtitles((prev) => prev.map((s) => (s.id === id ? { ...s, start, end } : s)));
  }, []);

  const handleSyncSubtitleStyle = useCallback(() => {
    if (!selectedSubtitle) return;
    setSubtitles((prev) =>
      prev.map((s) => ({
        ...s,
        fontSize: selectedSubtitle.fontSize,
        color: selectedSubtitle.color,
        style: selectedSubtitle.style,
        yPercent: selectedSubtitle.yPercent,
      }))
    );
    showToast(`已将样式同步至全部 ${subtitles.length} 条字幕`);
  }, [selectedSubtitle, subtitles.length, showToast]);

  const handleImportSrt = useCallback(async () => {
    if (!window.desktopAPI) return;
    const res = await window.desktopAPI.importSrt();
    if (res.canceled || !res.content) return;
    const parsed = parseSrt(res.content);
    if (parsed.length === 0) {
      showToast('未解析到有效 SRT 时间轴字幕');
      return;
    }
    setSubtitles(parsed);
    setSelectedSubtitleId(parsed[0].id);
    setSelectedAudioId(null);
    showToast(`已导入 ${parsed.length} 条字幕 (${res.name || 'SRT'})`);
  }, [showToast]);

  const handleExportSrt = useCallback(async () => {
    if (!window.desktopAPI || subtitles.length === 0) return;
    const content = serializeSrt(subtitles);
    const res = await window.desktopAPI.exportSrt({
      content,
      defaultName: 'ATELIER_字幕.srt',
    });
    if (!res.canceled && res.filePath) {
      showToast(`SRT 已保存: ${res.filePath}`);
    }
  }, [subtitles, showToast]);

  const handleGenerateBatchSubtitles = useCallback(() => {
    const generated = generateCuesFromScript(batchScript, safeCurrentTime, batchSecPerLine);
    if (generated.length === 0) {
      showToast('请先输入至少一行字幕文案');
      return;
    }
    setSubtitles((prev) => [...prev, ...generated].sort((a, b) => a.start - b.start));
    setSelectedSubtitleId(generated[0].id);
    setSelectedAudioId(null);
    setBatchScript('');
    showToast(`已按序生成 ${generated.length} 条字幕至 T1 轨`);
  }, [batchScript, safeCurrentTime, batchSecPerLine, showToast]);

  const handleRemoveMediaAsset = useCallback((assetId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setMedia((prev) => prev.filter((m) => m.id !== assetId));
  }, []);

  const handleClearMediaByKind = useCallback((tab: 'media' | 'audio') => {
    setMedia((prev) =>
      tab === 'audio'
        ? prev.filter((m) => m.kind !== 'audio')
        : prev.filter((m) => m.kind === 'audio')
    );
  }, []);

  const togglePlayback = useCallback(() => {
    if (totalDuration <= 0) return;
    if (!isPlaying) {
      setShuttleRate(1);
      if (safeCurrentTime >= totalDuration - 0.05) {
        setCurrentTime(0);
      } else if (currentTime > totalDuration) {
        setCurrentTime(safeCurrentTime);
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
      setShuttleRate(1);
    }
  }, [isPlaying, totalDuration, safeCurrentTime, currentTime]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (exportModalMode !== null) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) {
        e.preventDefault();
        handleImportMedia('all');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (tag === 'BUTTON') activeEl?.blur();
        togglePlayback();
      } else if (e.key === 'v' || e.key === 'V') {
        setActiveTool('select');
      } else if (e.key === 'c' || e.key === 'C') {
        setActiveTool('razor');
      } else if (e.key === 'n' || e.key === 'N') {
        setSnapEnabled((s) => !s);
      } else if (e.key === 'k' || e.key === 'K') {
        setIsPlaying(false);
        setShuttleRate(1);
      } else if (e.key === 'l' || e.key === 'L') {
        if (totalDuration > 0) {
          setShuttleRate((r) => (isPlaying && r >= 1 ? Math.min(4, r * 2) : 1));
          setIsPlaying(true);
        }
      } else if (e.key === 'j' || e.key === 'J') {
        if (totalDuration > 0) {
          setShuttleRate((r) => (isPlaying && r <= -1 ? Math.max(-4, r * 2) : -1));
          setIsPlaying(true);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(-1, e.shiftKey);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(1, e.shiftKey);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        setShuttleRate(1);
        setCurrentTime(0);
      } else if (e.key === 't' || e.key === 'T') {
        handleAddSubtitleAtPlayhead();
      } else if (e.key === 's' || e.key === 'S') {
        handleSplitClip();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    exportModalMode,
    isPlaying,
    totalDuration,
    togglePlayback,
    handleUndo,
    handleRedo,
    handleStepFrame,
    handleAddSubtitleAtPlayhead,
    handleSplitClip,
    handleDeleteSelection,
    handleImportMedia,
  ]);

  const handleStartFrameExport = async (opts: FrameExportOptions) => {
    const source = activeSourceRef.current;
    const clip = activePlayback.clip;
    if (!source || !clip) return;
    const dataUrl = renderFrameToDataUrl(
      source,
      clip,
      opts.width,
      opts.height,
      opts.format,
      activeSubtitles
    );
    if (!dataUrl) return;
    const baseName = clip.name.replace(/\.[^.]+$/, '');
    const ext = opts.format === 'image/png' ? 'png' : 'jpg';
    const defaultName = `${baseName}_ATELIER_${opts.resolution}.${ext}`;
    if (window.desktopAPI) {
      const res = await window.desktopAPI.exportImage({ dataUrl, defaultName });
      if (!res.canceled && res.filePath) {
        setExportModalMode(null);
        showToast(`静帧已保存: ${res.filePath}`);
      }
    }
  };

  const handleStartMp4Export = async (opts: Mp4ExportOptions) => {
    if (!window.desktopAPI || clips.length === 0) return;
    setIsPlaying(false);
    setExporting({ active: true, percent: 2 });
    const res = await window.desktopAPI.exportMp4({
      clips,
      audioClips,
      subtitles,
      width: opts.width,
      height: opts.height,
      fps: opts.fps,
      crf: opts.crf,
      defaultName: `ATELIER_${opts.resolution}_${opts.fps}fps_${aspect.replace(':', 'x')}.mp4`,
    });
    setExporting({ active: false, percent: 0 });
    if (res.canceled) return;
    setExportModalMode(null);
    if (res.ok && res.filePath) {
      showToast(`MP4 导出完成: ${res.filePath}`);
    } else {
      showToast(res.error || '导出失败');
    }
  };

  const visualMedia = media.filter((m) => m.kind !== 'audio');
  const audioMedia = media.filter((m) => m.kind === 'audio');
  const meta = selectedClip?.meta;
  const dims = PROJECT_ASPECTS[aspect];

  // Pick a real visual reference source for live LUT preview thumbnails
  const lutPreviewSource = useMemo(() => {
    if (selectedClip) return { kind: selectedClip.kind, url: selectedClip.url };
    const firstVisual = visualMedia[0];
    if (firstVisual && firstVisual.kind !== 'audio') {
      return { kind: firstVisual.kind, url: firstVisual.url };
    }
    return null;
  }, [selectedClip, visualMedia]);

  return (
    <div
      className="studio"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) handleDropFiles(e.dataTransfer.files);
      }}
    >
      {primaryAudio && (
        <audio
          key={primaryAudio.id}
          ref={bgAudioRef}
          src={primaryAudio.url}
          preload="auto"
          onLoadedMetadata={(e) => {
            const a = e.currentTarget;
            if (Math.abs(a.currentTime - audioTargetRef.current) > 0.05) {
              try {
                a.currentTime = audioTargetRef.current;
              } catch {
                // ignore
              }
            }
          }}
          onCanPlay={(e) => {
            const a = e.currentTarget;
            if (isPlayingRef.current && a.paused) {
              a.play().catch(() => {});
            }
          }}
        />
      )}

      {/* CapCut / Pr Pro Studio 40px Topbar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <span className="brand-mark" />
            <span>ATELIER</span>
            <span className="brand-ver">2.1</span>
          </div>
          <div className="topbar-divider" />
          <button className="menu-btn" onClick={() => handleImportMedia('all')}>
            <Upload size={12} />
            导入媒体
          </button>
          <button className="menu-btn" onClick={() => handleImportMedia('audio')}>
            <Music size={12} />
            导入音频
          </button>
          <button className="menu-btn" onClick={handleImportSrt}>
            <Type size={12} />
            导入 SRT
          </button>
        </div>

        <div className="topbar-center">
          <div className="flat-seg-group" role="group" aria-label="项目画幅">
            {(Object.keys(PROJECT_ASPECTS) as ProjectAspect[]).map((key) => {
              const info = PROJECT_ASPECTS[key];
              return (
                <button
                  key={key}
                  className={`flat-seg-btn ${aspect === key ? 'active' : ''}`}
                  onClick={() => setAspect(key)}
                  title={`${info.label} (${info.width}×${info.height})`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>

        <div className="topbar-right">
          <button
            className="flat-btn"
            onClick={() => setExportModalMode('frame')}
            disabled={!activePlayback.clip}
          >
            <ImageIcon size={12} />
            静帧
          </button>
          <button
            className="flat-btn primary export-cta"
            onClick={() => setExportModalMode('video')}
            disabled={clips.length === 0 || exporting.active}
          >
            <Download size={12} />
            导出 MP4
          </button>
        </div>
      </header>

      {/* Docked Workspace with Resizable 1px Splitters */}
      <div className="workspace-shell">
        <main className="upper-workspace">
          {/* Left CapCut-Style Icon Dock + Asset Browser */}
          <aside className="dock-panel" style={{ width: leftWidth }}>
            <div className="capcut-nav">
              {(
                [
                  ['media', '媒体', FolderOpen],
                  ['audio', '音频', Music],
                  ['subtitles', '字幕', Type],
                  ['filters', '滤镜', SlidersHorizontal],
                  ['effects', '特效', Sparkles],
                  ['transitions', '转场', Blend],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  className={`capcut-nav-btn ${leftTab === id ? 'active' : ''}`}
                  onClick={() => setLeftTab(id)}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {leftTab === 'media' && (
              <>
                <div className="bin-toolbar">
                  <span className="bin-count">{visualMedia.length} 项素材</span>
                  <div className="bin-toolbar-btns">
                    {visualMedia.length > 0 && (
                      <button
                        className="flat-tool-btn"
                        onClick={() => handleClearMediaByKind('media')}
                      >
                        清空
                      </button>
                    )}
                    <button
                      className="flat-tool-btn"
                      onClick={() => handleImportMedia('all')}
                    >
                      + 导入
                    </button>
                  </div>
                </div>
                <div className="media-scroll">
                  {visualMedia.length === 0 ? (
                    <div className="empty-hint">无媒体文件 (Ctrl+O)</div>
                  ) : (
                    <div className="media-grid">
                      {visualMedia.map((m) => {
                        const specLine =
                          m.kind === 'video'
                            ? [
                                m.meta?.width && m.meta?.height
                                  ? `${m.meta.width}×${m.meta.height}`
                                  : null,
                                m.meta?.fps ? `${m.meta.fps}p` : null,
                                m.meta?.videoCodec,
                              ]
                                .filter(Boolean)
                                .join(' · ') || m.meta?.fileSizeLabel
                            : [
                                m.meta?.focalLength,
                                m.meta?.aperture,
                                m.meta?.iso ? `ISO${m.meta.iso}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || m.meta?.fileSizeLabel;

                        return (
                          <div
                            key={m.id}
                            className="media-card"
                            onClick={() => addAssetToTimeline(m)}
                            title={`${m.name}\n点击追加至时间线`}
                          >
                            <div className="media-thumb">
                              {m.kind === 'image' ? (
                                <img src={m.url} alt={m.name} />
                              ) : (
                                <video src={m.url} muted preload="metadata" />
                              )}
                              <span className="media-badge">
                                {m.kind === 'video'
                                  ? `${(m.duration ?? 5).toFixed(1)}s`
                                  : m.meta?.format || 'IMG'}
                              </span>
                              <button
                                className="media-remove-btn"
                                onClick={(e) => handleRemoveMediaAsset(m.id, e)}
                                title="从素材库移除"
                              >
                                ×
                              </button>
                              <span className="media-add-btn" title="加入时间线">
                                +
                              </span>
                            </div>
                            <div className="media-info-box">
                              <div className="media-name">{m.name}</div>
                              <div className="media-sub-spec">{specLine || '-'}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {leftTab === 'audio' && (
              <>
                <div className="bin-toolbar">
                  <span className="bin-count">{audioMedia.length} 项音频</span>
                  <div className="bin-toolbar-btns">
                    {audioMedia.length > 0 && (
                      <button
                        className="flat-tool-btn"
                        onClick={() => handleClearMediaByKind('audio')}
                      >
                        清空
                      </button>
                    )}
                    <button
                      className="flat-tool-btn"
                      onClick={() => handleImportMedia('audio')}
                    >
                      + 导入
                    </button>
                  </div>
                </div>
                <div className="media-scroll">
                  {audioMedia.length === 0 ? (
                    <div className="empty-hint">无音频文件</div>
                  ) : (
                    <div className="audio-list">
                      {audioMedia.map((a) => (
                        <div
                          key={a.id}
                          className="audio-card"
                          onClick={() => addAssetToTimeline(a)}
                        >
                          <div className="audio-card-info">
                            <div className="audio-card-name">{a.name}</div>
                            <div className="audio-card-sub">
                              {(a.duration ?? 0).toFixed(1)}s · {a.meta?.audioCodec || 'AUDIO'}
                            </div>
                          </div>
                          <button
                            className="audio-remove-btn"
                            onClick={(e) => handleRemoveMediaAsset(a.id, e)}
                            title="移除"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {leftTab === 'filters' && (
              <div className="media-scroll">
                {(['经典胶片', '电影调色', '风光自然', '黑白纪实'] as const).map((cat) => (
                  <div key={cat} className="fx-catalog-group">
                    <div className="fx-catalog-cat">{cat}</div>
                    <div className="preset-grid">
                      {FILTER_PRESETS.filter((p) => p.category === cat).map((preset) => {
                        const filterStyle = buildCssFilter(preset.adjust);
                        return (
                          <div
                            key={preset.id}
                            className={`preset-card ${
                              selectedClip?.adjust.presetId === preset.id ? 'active' : ''
                            }`}
                            onClick={() => {
                              if (!selectedClip) {
                                showToast('请先在时间线选择片段');
                                return;
                              }
                              pushHistory();
                              updateSelectedClip((c) => ({
                                ...c,
                                adjust: { ...preset.adjust },
                              }));
                            }}
                          >
                            <div className="preset-thumb">
                              {lutPreviewSource ? (
                                lutPreviewSource.kind === 'image' ? (
                                  <img
                                    src={lutPreviewSource.url}
                                    alt={preset.name}
                                    style={{ filter: filterStyle }}
                                  />
                                ) : (
                                  <video
                                    src={lutPreviewSource.url}
                                    muted
                                    preload="metadata"
                                    style={{ filter: filterStyle }}
                                  />
                                )
                              ) : (
                                <div
                                  className="preset-calibration-strip"
                                  style={{ filter: filterStyle }}
                                >
                                  {CALIBRATION_BARS.map((hex) => (
                                    <span key={hex} style={{ background: hex }} />
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="preset-meta">
                              <div className="preset-name">{preset.name}</div>
                              <div className="preset-desc">{preset.desc}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {leftTab === 'effects' && (
              <div className="media-scroll">
                {(['光效与氛围', '色彩与胶片', '光学与细节', '画幅与边框'] as const).map((cat) => (
                  <div key={cat} className="fx-catalog-group">
                    <div className="fx-catalog-cat">{cat}</div>
                    <div className="fx-catalog-list">
                      {EFFECT_CATALOG.filter((d) => d.category === cat).map((def) => (
                        <div
                          key={def.type}
                          className="fx-catalog-item"
                          onClick={() => handleAddEffect(def.type)}
                          title="点击挂载到当前选中片段的效果栈"
                        >
                          <div className="fx-cat-info">
                            <div className="fx-cat-name">{def.name}</div>
                            <div className="fx-cat-desc">{def.desc}</div>
                          </div>
                          <span className="fx-cat-tag">+ {def.shortTag}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {leftTab === 'subtitles' && (
              <>
                <div className="bin-toolbar">
                  <span className="bin-count">{subtitles.length} 条字幕</span>
                  <div className="bin-toolbar-btns">
                    <button className="flat-tool-btn" onClick={handleAddSubtitleAtPlayhead}>
                      + 新建
                    </button>
                    <button className="flat-tool-btn" onClick={handleImportSrt}>
                      导入 SRT
                    </button>
                    {subtitles.length > 0 && (
                      <button className="flat-tool-btn" onClick={handleExportSrt}>
                        导出
                      </button>
                    )}
                  </div>
                </div>

                <div className="sub-batch-box">
                  <textarea
                    className="sub-textarea"
                    rows={3}
                    placeholder="批量粘贴多行台词（每行生成一条字幕）..."
                    value={batchScript}
                    onChange={(e) => setBatchScript(e.target.value)}
                  />
                  <div className="sub-batch-row">
                    <label>
                      每句时长(s){' '}
                      <input
                        type="number"
                        className="sub-batch-dur"
                        min={0.5}
                        max={20}
                        step={0.5}
                        value={batchSecPerLine}
                        onChange={(e) =>
                          setBatchSecPerLine(Math.max(0.5, Number(e.target.value) || 2.5))
                        }
                      />
                    </label>
                    <button
                      className="flat-tool-btn active"
                      onClick={handleGenerateBatchSubtitles}
                      disabled={!batchScript.trim()}
                    >
                      按序铺轨
                    </button>
                  </div>
                </div>

                <div className="media-scroll">
                  {subtitles.length === 0 ? (
                    <div className="empty-hint">
                      暂无 T1 字幕（按 T 在播放头插入，或导入 .srt 文件）
                    </div>
                  ) : (
                    <div className="sub-list">
                      {[...subtitles]
                        .sort((a, b) => a.start - b.start)
                        .map((cue) => (
                          <div
                            key={cue.id}
                            className={`sub-list-row ${
                              cue.id === selectedSubtitleId ? 'active' : ''
                            }`}
                            onClick={() => {
                              setSelectedSubtitleId(cue.id);
                              setSelectedAudioId(null);
                              setIsPlaying(false);
                              setCurrentTime(Math.min(totalDuration || cue.start, cue.start));
                            }}
                          >
                            <div className="sub-list-info">
                              <div className="sub-list-tc">
                                00:{formatTime(cue.start)} → 00:{formatTime(cue.end)}
                              </div>
                              <div className="sub-list-txt">{cue.text.replace(/\n/g, ' / ')}</div>
                            </div>
                            <button
                              className="audio-remove-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSubtitles((prev) => prev.filter((s) => s.id !== cue.id));
                                if (selectedSubtitleId === cue.id) setSelectedSubtitleId(null);
                              }}
                              title="删除字幕"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </>
            )}
            {leftTab === 'transitions' && (
              <>
                <div className="bin-toolbar">
                  <span className="bin-count">
                    {clips.length > 1
                      ? `${clips.length - 1} 处接缝可用`
                      : '需 ≥2 个片段'}
                  </span>
                  {clips.length > 1 && (
                    <button
                      className="flat-tool-btn"
                      onClick={() =>
                        handleApplyTransitionToAll({ type: 'dissolve', duration: 0.8 })
                      }
                      title="为所有片段接缝一键添加 0.8s 电影叠化"
                    >
                      <Layers size={11} /> 全部叠化
                    </button>
                  )}
                </div>
                <div className="media-scroll">
                  {(['基础叠加', '运镜推滑', '光圈几何', '创意切换'] as const).map((cat) => (
                    <div key={cat} className="fx-catalog-group">
                      <div className="fx-catalog-cat">{cat}</div>
                      <div className="trans-catalog-grid">
                        {TRANSITION_CATALOG.filter((t) => t.category === cat).map((t) => (
                          <div
                            key={t.type}
                            className="trans-card"
                            onClick={() =>
                              handleQuickApplyTransition(t.type, t.defaultDuration)
                            }
                            title={`${t.desc}（点击应用到当前接缝）`}
                          >
                            <div
                              className="trans-card-thumb"
                              style={{ background: t.previewGradient }}
                            >
                              <Blend size={15} />
                            </div>
                            <div className="trans-card-name">{t.name}</div>
                            <div className="trans-card-desc">{t.defaultDuration}s</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </aside>

          {/* Left Resizable Splitter */}
          <div className="v-splitter" onPointerDown={startResizeLeft} />

          {/* Center Viewer */}
          <PreviewPlayer
            activeClip={activePlayback.clip}
            incomingClip={
              playbackWindow.incoming
                ? {
                    clip: playbackWindow.incoming.clip,
                    offset: playbackWindow.incoming.offset,
                    transition: playbackWindow.incoming.transition,
                    progress: playbackWindow.incoming.progress,
                  }
                : null
            }
            activeSubtitles={activeSubtitles}
            selectedSubtitleId={selectedSubtitleId}
            hideVideo={hideVideo}
            hideSubtitles={hideSubtitles}
            clipOffset={activePlayback.offset}
            currentTime={safeCurrentTime}
            totalDuration={totalDuration}
            aspect={aspect}
            guide={guide}
            isPlaying={isPlaying}
            isMuted={isMuted}
            playbackSpeedLabel={
              isPlaying && shuttleRate !== 1 ? `${shuttleRate}x` : undefined
            }
            onTogglePlay={togglePlayback}
            onSeekStart={() => {
              setIsPlaying(false);
              setShuttleRate(1);
              setCurrentTime(0);
            }}
            onStepFrame={(dir) => handleStepFrame(dir, false)}
            onToggleMute={() => setIsMuted((m) => !m)}
            onSetGuide={setGuide}
            onSelectSubtitle={(id) => {
              setSelectedSubtitleId(id);
              setSelectedAudioId(null);
              setSelectedTransitionClipId(null);
            }}
            onMoveSubtitleY={(id, yPercent) =>
              handleUpdateSubtitle(id, { yPercent })
            }
            onSourceReady={handleSourceReady}
            onRequestImport={() => handleImportMedia('all')}
          />

          {/* Right Resizable Splitter */}
          <div className="v-splitter" onPointerDown={startResizeRight} />

          {/* Right Docked Inspector */}
          <aside className="dock-panel" style={{ width: rightWidth }}>
            <div className="dock-tabs">
              <button
                className={`dock-tab ${
                  !selectedTransitionSeam && !selectedSubtitle && !selectedAudio && rightTab === 'color'
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setSelectedTransitionClipId(null);
                  setSelectedSubtitleId(null);
                  setSelectedAudioId(null);
                  setRightTab('color');
                }}
              >
                调色修图
              </button>
              <button
                className={`dock-tab ${
                  !selectedTransitionSeam && !selectedSubtitle && !selectedAudio && rightTab === 'fx'
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setSelectedTransitionClipId(null);
                  setSelectedSubtitleId(null);
                  setSelectedAudioId(null);
                  setRightTab('fx');
                }}
              >
                特效
                {selectedClip?.effects?.length ? ` (${selectedClip.effects.length})` : ''}
              </button>
              <button
                className={`dock-tab ${
                  !selectedTransitionSeam && !selectedSubtitle && !selectedAudio && rightTab === 'edit'
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setSelectedTransitionClipId(null);
                  setSelectedSubtitleId(null);
                  setSelectedAudioId(null);
                  setRightTab('edit');
                }}
              >
                变速/变换
              </button>
              <button
                className={`dock-tab ${
                  !selectedTransitionSeam && !selectedSubtitle && !selectedAudio && rightTab === 'meta'
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setSelectedTransitionClipId(null);
                  setSelectedSubtitleId(null);
                  setSelectedAudioId(null);
                  setRightTab('meta');
                }}
              >
                参数
              </button>
            </div>

            <div className="inspector-body">
              {selectedTransitionSeam ? (
                <TransitionInspector
                  fromClipName={selectedTransitionSeam.fromClip.name}
                  toClipName={selectedTransitionSeam.toClip.name}
                  current={selectedTransitionSeam.fromClip.transitionOut}
                  seamCount={Math.max(0, clips.length - 1)}
                  onChange={(next) =>
                    handleSetTransition(selectedTransitionSeam.fromClip.id, next)
                  }
                  onApplyToAllSeams={handleApplyTransitionToAll}
                />
              ) : selectedSubtitle ? (
                <SubtitleInspector
                  cue={selectedSubtitle}
                  totalCount={subtitles.length}
                  currentTime={safeCurrentTime}
                  onUpdate={(patch) => handleUpdateSubtitle(selectedSubtitle.id, patch)}
                  onSyncStyleToAll={handleSyncSubtitleStyle}
                  onDelete={handleDeleteSelection}
                />
              ) : selectedAudio ? (
                <div className="tool-section">
                  <div className="tool-section-header">
                    <span className="disclosure-left">
                      <span className="caret">▾</span>
                      音频电平与裁剪
                    </span>
                  </div>
                  <div className="tool-section-content">
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>音量增益</span>
                        <span className="slider-val">{selectedAudio.volume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={150}
                        value={selectedAudio.volume}
                        onChange={(e) => {
                          const vol = Number(e.target.value);
                          setAudioClips((prev) =>
                            prev.map((a) =>
                              a.id === selectedAudio.id ? { ...a, volume: vol } : a
                            )
                          );
                        }}
                      />
                    </div>
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>入点偏移</span>
                        <span className="slider-val">{selectedAudio.trimStart.toFixed(1)}s</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, selectedAudio.sourceDuration - 1)}
                        step={0.5}
                        value={selectedAudio.trimStart}
                        onChange={(e) => {
                          const ts = Number(e.target.value);
                          setAudioClips((prev) =>
                            prev.map((a) =>
                              a.id === selectedAudio.id
                                ? {
                                    ...a,
                                    trimStart: ts,
                                    duration: Math.max(1, a.sourceDuration - ts),
                                  }
                                : a
                            )
                          );
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : !selectedClip ? (
                <div className="empty-hint">未选择片段</div>
              ) : rightTab === 'fx' ? (
                <EffectControlsPanel
                  effects={selectedClip.effects || []}
                  clipCount={clips.length}
                  onAddEffect={handleAddEffect}
                  onToggleEffect={handleToggleEffect}
                  onUpdateParam={handleUpdateEffectParam}
                  onResetEffect={handleResetEffect}
                  onMoveEffect={handleMoveEffect}
                  onRemoveEffect={handleRemoveEffect}
                  onClearEffects={handleClearEffects}
                  onSyncEffectsToAll={handleSyncEffectsToAll}
                />
              ) : rightTab === 'color' ? (
                <PhotoRetouchPanel
                  adjust={selectedClip.adjust}
                  transform={selectedClip.transform}
                  colorAnalysis={colorAnalysis}
                  clipCount={clips.length}
                  onUpdateAdjust={updateAdjust}
                  onResetAdjust={() =>
                    updateSelectedClip((c) => ({ ...c, adjust: { ...DEFAULT_ADJUST } }))
                  }
                  onUpdateTransform={updateTransform}
                  onResetTransform={() =>
                    updateSelectedClip((c) => ({ ...c, transform: { ...DEFAULT_TRANSFORM } }))
                  }
                  onAutoEnhance={handleAutoEnhance}
                  onSyncAdjustToAll={handleSyncAdjustToAll}
                  onExportFrame={() => setExportModalMode('frame')}
                  onCopyHex={(hex) => {
                    navigator.clipboard?.writeText(hex).catch(() => {});
                    showToast(`已复制 ${hex}`);
                  }}
                />
              ) : rightTab === 'edit' ? (
                <>
                  {selectedClip.kind === 'video' && (
                    <div className="tool-section">
                      <div
                        className="tool-section-header"
                        onClick={() => toggleSection('speed')}
                      >
                        <span className="disclosure-left">
                          <span className="caret">{collapsed.speed ? '▸' : '▾'}</span>
                          <Gauge size={11} className="accent-icon" />
                          常规变速（慢动作 / 延时）
                        </span>
                        {(selectedClip.speed || 1) !== 1 && (
                          <button
                            className="tool-reset-link"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSetClipSpeed(1);
                            }}
                          >
                            1.0x
                          </button>
                        )}
                      </div>
                      {!collapsed.speed && (
                        <div className="tool-section-content">
                          <div className="slider-row">
                            <div className="slider-label">
                              <span>播放倍速</span>
                              <ScrubbyValue
                                value={selectedClip.speed || 1}
                                min={0.25}
                                max={4}
                                step={0.05}
                                format={(v) => `${v.toFixed(2).replace(/\.?0+$/, '')}x`}
                                onChange={handleSetClipSpeed}
                                onReset={() => handleSetClipSpeed(1)}
                              />
                            </div>
                            <input
                              type="range"
                              min={0.25}
                              max={4}
                              step={0.05}
                              value={selectedClip.speed || 1}
                              onChange={(e) => handleSetClipSpeed(Number(e.target.value))}
                            />
                          </div>
                          <div className="speed-pill-row">
                            {[0.5, 0.75, 1, 1.5, 2, 4].map((spd) => (
                              <button
                                key={spd}
                                className={`mini-btn ${
                                  Math.abs((selectedClip.speed || 1) - spd) < 0.02
                                    ? 'active'
                                    : ''
                                }`}
                                onClick={() => handleSetClipSpeed(spd)}
                              >
                                {spd}x
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="tool-section">
                    <div
                      className="tool-section-header"
                      onClick={() => toggleSection('timing')}
                    >
                      <span className="disclosure-left">
                        <span className="caret">{collapsed.timing ? '▸' : '▾'}</span>
                        <Film size={11} />
                        时长与裁切填充
                      </span>
                    </div>
                    {!collapsed.timing && (
                      <div className="tool-section-content">
                        <div className="slider-row">
                          <div className="slider-label">
                            <span>片段时长</span>
                            <span className="slider-val">
                              {selectedClip.duration.toFixed(1)}s
                              {selectedClip.kind === 'video' &&
                                selectedClip.sourceDuration &&
                                selectedClip.duration <
                                  selectedClip.sourceDuration - selectedClip.trimStart - 0.1 && (
                                  <button
                                    className="tool-reset-link"
                                    style={{ marginLeft: 6 }}
                                    onClick={() =>
                                      updateSelectedClip((c) => ({
                                        ...c,
                                        duration: Number(
                                          Math.max(
                                            0.5,
                                            (c.sourceDuration ?? c.duration) - c.trimStart
                                          ).toFixed(2)
                                        ),
                                      }))
                                    }
                                    title="恢复为该视频剩余完整时长"
                                  >
                                    [完整时长]
                                  </button>
                                )}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={
                              selectedClip.kind === 'video'
                                ? Math.max(
                                    1,
                                    (selectedClip.sourceDuration ?? selectedClip.duration) -
                                      selectedClip.trimStart
                                  )
                                : 60
                            }
                            step={0.1}
                            value={selectedClip.duration}
                            onChange={(e) => {
                              const nextDur = Number(e.target.value);
                              updateSelectedClip((c) => ({
                                ...c,
                                duration: nextDur,
                              }));
                            }}
                          />
                        </div>

                        {selectedClip.kind === 'video' && (
                          <div className="slider-row">
                            <div className="slider-label">
                              <span>源入点偏移</span>
                              <span className="slider-val">
                                {selectedClip.trimStart.toFixed(1)}s
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(0, (selectedClip.sourceDuration ?? 10) - 0.5)}
                              step={0.1}
                              value={selectedClip.trimStart}
                              onChange={(e) => {
                                const ts = Number(e.target.value);
                                updateSelectedClip((c) => {
                                  const maxDur = Math.max(
                                    0.5,
                                    (c.sourceDuration ?? 10) - ts
                                  );
                                  return {
                                    ...c,
                                    trimStart: ts,
                                    duration: Math.min(c.duration, maxDur),
                                  };
                                });
                              }}
                            />
                          </div>
                        )}

                        <div className="seg-row">
                          <button
                            className={`mini-btn ${
                              selectedClip.fitMode === 'cover' ? 'active' : ''
                            }`}
                            onClick={() =>
                              updateSelectedClip((c) => ({ ...c, fitMode: 'cover' }))
                            }
                          >
                            填充裁切
                          </button>
                          <button
                            className={`mini-btn ${
                              selectedClip.fitMode === 'contain' ? 'active' : ''
                            }`}
                            onClick={() =>
                              updateSelectedClip((c) => ({ ...c, fitMode: 'contain' }))
                            }
                          >
                            适应留边
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="tool-section">
                    <div
                      className="tool-section-header"
                      onClick={() => toggleSection('motion')}
                    >
                      <span className="disclosure-left">
                        <span className="caret">{collapsed.motion ? '▸' : '▾'}</span>
                        动态缩放与淡入淡出
                      </span>
                    </div>
                    {!collapsed.motion && (
                      <div className="tool-section-content">
                        {selectedClip.kind === 'image' && (
                          <div className="seg-row three">
                            {(
                              [
                                ['none', '固定'],
                                ['zoom-in', '推近'],
                                ['zoom-out', '拉远'],
                              ] as const
                            ).map(([id, label]) => (
                              <button
                                key={id}
                                className={`mini-btn ${
                                  selectedClip.motion === id ? 'active' : ''
                                }`}
                                onClick={() =>
                                  updateSelectedClip((c) => ({ ...c, motion: id }))
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="seg-row">
                          <button
                            className={`mini-btn ${selectedClip.fadeIn ? 'active' : ''}`}
                            onClick={() =>
                              updateSelectedClip((c) => ({ ...c, fadeIn: !c.fadeIn }))
                            }
                          >
                            首部淡入
                          </button>
                          <button
                            className={`mini-btn ${selectedClip.fadeOut ? 'active' : ''}`}
                            onClick={() =>
                              updateSelectedClip((c) => ({ ...c, fadeOut: !c.fadeOut }))
                            }
                          >
                            尾部淡出
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="tool-section">
                    <div
                      className="tool-section-header"
                      onClick={() => toggleSection('overlay')}
                    >
                      <span className="disclosure-left">
                        <span className="caret">{collapsed.overlay ? '▸' : '▾'}</span>
                        参数画框与字幕叠加
                      </span>
                    </div>
                    {!collapsed.overlay && (
                      <div className="tool-section-content">
                        <div className="seg-row three">
                          {(
                            [
                              ['none', '无边框'],
                              ['cinema-badge', '底栏参数'],
                              ['leica-bar', '白边画框'],
                            ] as const
                          ).map(([id, label]) => (
                            <button
                              key={id}
                              className={`mini-btn ${
                                selectedClip.watermarkStyle === id ? 'active' : ''
                              }`}
                              onClick={() =>
                                updateSelectedClip((c) => ({ ...c, watermarkStyle: id }))
                              }
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {selectedClip.watermarkStyle !== 'none' && (
                          <input
                            className="text-input"
                            placeholder="自定义边框文字 (留空默认读取 EXIF)"
                            value={selectedClip.customWatermark || ''}
                            onChange={(e) =>
                              updateSelectedClip((c) => ({
                                ...c,
                                customWatermark: e.target.value,
                              }))
                            }
                          />
                        )}

                        <input
                          className="text-input"
                          placeholder="画面叠加字幕..."
                          value={selectedClip.textOverlay}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              textOverlay: e.target.value,
                            }))
                          }
                        />
                        <div className="seg-row three">
                          {(['top', 'center', 'bottom'] as const).map((pos) => (
                            <button
                              key={pos}
                              className={`mini-btn ${
                                selectedClip.textPosition === pos ? 'active' : ''
                              }`}
                              onClick={() =>
                                updateSelectedClip((c) => ({ ...c, textPosition: pos }))
                              }
                            >
                              {pos === 'top' ? '顶部' : pos === 'center' ? '居中' : '底部'}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Camera Top-LCD Strip + Compact Key-Value EXIF Table */
                <div className="tool-section-content">
                  {selectedClip.kind === 'image' ? (
                    <div className="camera-lcd-strip">
                      <div className="lcd-cell">
                        <span className="lcd-k">FOCAL</span>
                        <span className="lcd-v">{meta?.focalLength || '--'}</span>
                      </div>
                      <div className="lcd-cell">
                        <span className="lcd-k">APERTURE</span>
                        <span className="lcd-v">{meta?.aperture || '--'}</span>
                      </div>
                      <div className="lcd-cell">
                        <span className="lcd-k">SHUTTER</span>
                        <span className="lcd-v">{meta?.shutterSpeed || '--'}</span>
                      </div>
                      <div className="lcd-cell">
                        <span className="lcd-k">ISO</span>
                        <span className="lcd-v">{meta?.iso ?? '--'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="camera-lcd-strip">
                      <div className="lcd-cell">
                        <span className="lcd-k">CODEC</span>
                        <span className="lcd-v">{meta?.videoCodec || '--'}</span>
                      </div>
                      <div className="lcd-cell">
                        <span className="lcd-k">FPS</span>
                        <span className="lcd-v">{meta?.fps || '--'}</span>
                      </div>
                      <div className="lcd-cell">
                        <span className="lcd-k">RATE</span>
                        <span className="lcd-v">
                          {meta?.bitrateKbps
                            ? `${(meta.bitrateKbps / 1000).toFixed(1)}M`
                            : '--'}
                        </span>
                      </div>
                      <div className="lcd-cell">
                        <span className="lcd-k">DUR</span>
                        <span className="lcd-v">
                          {(selectedClip.sourceDuration ?? selectedClip.duration).toFixed(1)}s
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="kv-table">
                    <div className="kv-row">
                      <span className="kv-k">文件名</span>
                      <span className="kv-v" title={selectedClip.name}>
                        {selectedClip.name}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-k">像素尺寸</span>
                      <span className="kv-v">
                        {meta?.width && meta?.height ? `${meta.width} × ${meta.height}` : '-'}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-k">原始比例</span>
                      <span className="kv-v">{meta?.aspectLabel || '-'}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-k">文件大小</span>
                      <span className="kv-v">
                        {meta?.fileSizeLabel || '-'} ({meta?.format || '-'})
                      </span>
                    </div>

                    {selectedClip.kind === 'image' ? (
                      <>
                        <div className="kv-row">
                          <span className="kv-k">相机机身</span>
                          <span className="kv-v">
                            {meta?.cameraModel || meta?.cameraMake || '未记录'}
                          </span>
                        </div>
                        <div className="kv-row">
                          <span className="kv-k">镜头型号</span>
                          <span className="kv-v" title={meta?.lensModel}>
                            {meta?.lensModel || '未记录'}
                          </span>
                        </div>
                        <div className="kv-row">
                          <span className="kv-k">拍摄日期</span>
                          <span className="kv-v">{meta?.dateTaken || '未记录'}</span>
                        </div>
                      </>
                    ) : (
                      <div className="kv-row">
                        <span className="kv-k">音频编码</span>
                        <span className="kv-v">
                          {meta?.audioCodec
                            ? `${meta.audioCodec} ${
                                meta.sampleRate ? `${meta.sampleRate / 1000}kHz` : ''
                              } ${meta.channels || ''}`
                            : '无音频流'}
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    className="flat-btn"
                    onClick={() => {
                      const summary = meta?.watermarkSummary || selectedClip.name;
                      navigator.clipboard?.writeText(summary).catch(() => {});
                      showToast(`已复制: ${summary}`);
                    }}
                  >
                    复制技术参数行
                  </button>
                </div>
              )}
            </div>
          </aside>
        </main>

        {/* Horizontal Resizable Splitter */}
        <div className="h-splitter" onPointerDown={startResizeTimeline} />

        {/* Docked Multi-Track Timeline */}
        <Timeline
          heightPx={timelineHeight}
          clips={clips}
          clipSlots={clipSlots}
          audioClips={audioClips}
          subtitles={subtitles}
          audioPeaksMap={audioPeaksMap}
          videoFilmstripMap={videoFilmstripMap}
          selectedClipId={selectedClipId}
          selectedAudioId={selectedAudioId}
          selectedSubtitleId={selectedSubtitleId}
          selectedTransitionClipId={selectedTransitionClipId}
          currentTime={safeCurrentTime}
          totalDuration={totalDuration}
          pxPerSec={pxPerSec}
          activeTool={activeTool}
          snapEnabled={snapEnabled}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          hideSubtitles={hideSubtitles}
          hideVideo={hideVideo}
          muteAudio={isMuted}
          onToolChange={setActiveTool}
          onToggleSnap={() => setSnapEnabled((s) => !s)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomChange={setPxPerSec}
          onFitZoom={handleFitZoom}
          onToggleHideSubtitles={() => setHideSubtitles((v) => !v)}
          onToggleHideVideo={() => setHideVideo((v) => !v)}
          onToggleMuteAudio={() => setIsMuted((m) => !m)}
          onSelectClip={(id) => {
            setSelectedClipId(id);
            setSelectedAudioId(null);
            setSelectedSubtitleId(null);
            setSelectedTransitionClipId(null);
            if (!isPlaying) {
              const slot = clipSlots.find((s) => s.clip.id === id);
              if (slot && (safeCurrentTime < slot.startSec || safeCurrentTime > slot.endSec)) {
                setCurrentTime(slot.startSec);
              }
            }
          }}
          onSelectAudio={(id) => {
            setSelectedAudioId(id);
            setSelectedClipId(null);
            setSelectedSubtitleId(null);
            setSelectedTransitionClipId(null);
          }}
          onSelectSubtitle={(id) => {
            setSelectedSubtitleId(id);
            setSelectedAudioId(null);
            setSelectedTransitionClipId(null);
            const target = subtitles.find((s) => s.id === id);
            if (target && !isPlaying && (safeCurrentTime < target.start || safeCurrentTime > target.end)) {
              setCurrentTime(Math.min(totalDuration || target.start, target.start));
            }
          }}
          onSelectTransitionSeam={(clipId) => {
            setSelectedTransitionClipId(clipId);
            setSelectedSubtitleId(null);
            setSelectedAudioId(null);
            setLeftTab('transitions');
            const slot = clipSlots.find((s) => s.clip.id === clipId);
            if (slot && !isPlaying) {
              setCurrentTime(Math.max(0, slot.endSec - Math.max(0.25, slot.overlapOut / 2)));
            }
          }}
          onAddSubtitleAtPlayhead={handleAddSubtitleAtPlayhead}
          onUpdateSubtitleTiming={handleUpdateSubtitleTiming}
          onTrimClip={handleTrimClip}
          onTrimAudio={handleTrimAudio}
          onReorderClip={handleReorderClip}
          onSplitAtTime={handleSplitAtTime}
          onSeek={(sec) => {
            setIsPlaying(false);
            setShuttleRate(1);
            setCurrentTime(sec);
          }}
          onSplit={handleSplitClip}
          onDuplicate={handleDuplicateClip}
          onDelete={handleDeleteSelection}
        />

        {/* Native 22px Bottom Status Bar */}
        <div className="statusbar">
          <div className="status-left">
            <span className="status-dot" />
            <span>{exporting.active ? `渲染中 ${exporting.percent}%` : 'ATELIER 2.1 就绪'}</span>
            <span>
              序列: {clips.length} 片段 / {subtitles.length} 字幕 / 00:{formatTime(totalDuration)}
            </span>
            <span>
              画布: {dims.width}×{dims.height} ({aspect})
            </span>
          </div>
          <div className="status-right">
            <span>
              V 选择 · C 剃刀 · S 分割 · N 磁吸 · J/K/L 变速播 · ←/→ 逐帧 · Ctrl+Z 撤销 · Ctrl+滚轮缩放
            </span>
          </div>
        </div>
      </div>

      {exportModalMode && (
        <ExportModal
          mode={exportModalMode}
          aspect={aspect}
          clipCount={clips.length}
          subtitleCount={subtitles.length}
          totalDuration={totalDuration}
          hasAudio={audioClips.length > 0}
          exporting={exporting}
          onClose={() => setExportModalMode(null)}
          onStartMp4={handleStartMp4Export}
          onStartFrame={handleStartFrameExport}
          onCancelRender={() => window.desktopAPI?.cancelExport()}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
