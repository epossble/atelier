import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ClipTransition,
  GuideType,
  ProjectAspect,
  SubtitleCue,
  TimelineClip,
} from '../types';
import { computeLetterboxFraction, hasActiveSvgShaderEffects } from '../utils/effects';
import {
  buildClipTransformCss,
  buildCssFilter,
  formatTime,
  hasAdvancedRetouchShader,
  PROJECT_ASPECTS,
} from '../utils/filters';
import { EffectSvgFilter } from './EffectSvgFilter';

interface IncomingTransitionState {
  clip: TimelineClip;
  offset: number;
  transition: ClipTransition;
  progress: number; // 0..1
}

interface PreviewPlayerProps {
  activeClip: TimelineClip | null;
  incomingClip: IncomingTransitionState | null;
  activeSubtitles: SubtitleCue[];
  selectedSubtitleId: string | null;
  hideVideo: boolean;
  hideSubtitles: boolean;
  clipOffset: number;
  currentTime: number;
  totalDuration: number;
  aspect: ProjectAspect;
  guide: GuideType;
  isPlaying: boolean;
  isMuted: boolean;
  playbackSpeedLabel?: string;
  onTogglePlay: () => void;
  onSeekStart: () => void;
  onStepFrame: (dir: -1 | 1) => void;
  onToggleMute: () => void;
  onSetGuide: (g: GuideType) => void;
  onSelectSubtitle: (id: string) => void;
  onMoveSubtitleY: (id: string, yPercent: number) => void;
  onSourceReady: (el: HTMLImageElement | HTMLVideoElement | null) => void;
  onRequestImport: () => void;
}

function clampVideoTime(video: HTMLVideoElement, t: number): number {
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : Infinity;
  return Math.max(0, Math.min(dur - 0.02, t));
}

function computeTransitionStyles(
  trans: ClipTransition,
  p: number
): {
  outgoingStyle: React.CSSProperties;
  incomingStyle: React.CSSProperties;
  flashOverlay?: React.CSSProperties;
} {
  const clamped = Math.max(0, Math.min(1, p));
  switch (trans.type) {
    case 'dissolve':
      return {
        outgoingStyle: { opacity: 1 },
        incomingStyle: { opacity: clamped },
      };
    case 'fadeblack':
      return {
        outgoingStyle: { opacity: clamped < 0.5 ? 1 - clamped * 2 : 0 },
        incomingStyle: { opacity: clamped > 0.5 ? (clamped - 0.5) * 2 : 0 },
      };
    case 'fadewhite': {
      const peak = 1 - Math.abs(clamped - 0.5) * 2;
      return {
        outgoingStyle: { opacity: clamped < 0.5 ? 1 : 0 },
        incomingStyle: { opacity: clamped >= 0.5 ? 1 : 0 },
        flashOverlay: { background: `rgba(255,255,255,${(peak * 0.96).toFixed(3)})` },
      };
    }
    case 'slideleft':
      return {
        outgoingStyle: { transform: `translateX(${(-clamped * 28).toFixed(2)}%)` },
        incomingStyle: { transform: `translateX(${((1 - clamped) * 100).toFixed(2)}%)` },
      };
    case 'slideright':
      return {
        outgoingStyle: { transform: `translateX(${(clamped * 28).toFixed(2)}%)` },
        incomingStyle: { transform: `translateX(${(-(1 - clamped) * 100).toFixed(2)}%)` },
      };
    case 'slideup':
      return {
        outgoingStyle: { transform: `translateY(${(-clamped * 25).toFixed(2)}%)` },
        incomingStyle: { transform: `translateY(${((1 - clamped) * 100).toFixed(2)}%)` },
      };
    case 'slidedown':
      return {
        outgoingStyle: { transform: `translateY(${(clamped * 25).toFixed(2)}%)` },
        incomingStyle: { transform: `translateY(${(-(1 - clamped) * 100).toFixed(2)}%)` },
      };
    case 'smoothleft':
      return {
        outgoingStyle: {
          transform: `translateX(${(-clamped * 18).toFixed(2)}%)`,
          opacity: 1 - clamped * 0.4,
        },
        incomingStyle: {
          transform: `translateX(${((1 - clamped) * 100).toFixed(2)}%)`,
          opacity: Math.min(1, clamped * 1.4),
        },
      };
    case 'wipeleft':
      return {
        outgoingStyle: {},
        incomingStyle: {
          clipPath: `inset(0 0 0 ${((1 - clamped) * 100).toFixed(2)}%)`,
        },
      };
    case 'wiperight':
      return {
        outgoingStyle: {},
        incomingStyle: {
          clipPath: `inset(0 ${((1 - clamped) * 100).toFixed(2)}% 0 0)`,
        },
      };
    case 'wipeup':
      return {
        outgoingStyle: {},
        incomingStyle: {
          clipPath: `inset(${((1 - clamped) * 100).toFixed(2)}% 0 0 0)`,
        },
      };
    case 'circleopen':
      return {
        outgoingStyle: {},
        incomingStyle: {
          clipPath: `circle(${(clamped * 85).toFixed(2)}% at 50% 50%)`,
        },
      };
    case 'circleclose':
      return {
        outgoingStyle: {
          zIndex: 3,
          clipPath: `circle(${((1 - clamped) * 85).toFixed(2)}% at 50% 50%)`,
        },
        incomingStyle: { zIndex: 1 },
      };
    case 'zoomin':
      return {
        outgoingStyle: {
          transform: `scale(${(1 + clamped * 0.45).toFixed(3)})`,
          opacity: 1 - clamped,
        },
        incomingStyle: {
          transform: `scale(${(0.85 + clamped * 0.15).toFixed(3)})`,
          opacity: clamped,
        },
      };
    case 'radial': {
      const deg = (clamped * 360).toFixed(1);
      return {
        outgoingStyle: {},
        incomingStyle: {
          WebkitMaskImage: `conic-gradient(#000 0deg, #000 ${deg}deg, transparent ${deg}deg)`,
          maskImage: `conic-gradient(#000 0deg, #000 ${deg}deg, transparent ${deg}deg)`,
        },
      };
    }
    case 'pixelize': {
      const blurPx = (1 - Math.abs(clamped - 0.5) * 2) * 12;
      return {
        outgoingStyle: {
          filter: `blur(${blurPx.toFixed(1)}px)`,
          opacity: clamped < 0.5 ? 1 : 1 - (clamped - 0.5) * 2,
        },
        incomingStyle: {
          filter: `blur(${blurPx.toFixed(1)}px)`,
          opacity: clamped,
        },
      };
    }
    default:
      return { outgoingStyle: {}, incomingStyle: { opacity: clamped } };
  }
}

export const PreviewPlayer: React.FC<PreviewPlayerProps> = ({
  activeClip,
  incomingClip,
  activeSubtitles,
  selectedSubtitleId,
  hideVideo,
  hideSubtitles,
  clipOffset,
  currentTime,
  totalDuration,
  aspect,
  guide,
  isPlaying,
  isMuted,
  playbackSpeedLabel,
  onTogglePlay,
  onSeekStart,
  onStepFrame,
  onToggleMute,
  onSetGuide,
  onSelectSubtitle,
  onMoveSubtitleY,
  onSourceReady,
  onRequestImport,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const incomingVideoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const contentAreaRef = useRef<HTMLDivElement>(null);
  const [bypassGrade, setBypassGrade] = useState(false);
  const [viewerZoom, setViewerZoom] = useState<'fit' | '75' | '100' | '135'>('fit');
  const [draggingSubId, setDraggingSubId] = useState<string | null>(null);

  const clipId = activeClip?.id ?? null;
  const clipKind = activeClip?.kind ?? null;
  const clipTrimStart = activeClip?.trimStart ?? 0;
  const clipSpeed = activeClip?.speed || 1;
  const targetTime = clipTrimStart + clipOffset * clipSpeed;

  const targetTimeRef = useRef(targetTime);
  const isPlayingRef = useRef(isPlaying);
  const prevIsPlayingRef = useRef(isPlaying);
  const prevClipIdRef = useRef<string | null>(clipId);

  useEffect(() => {
    targetTimeRef.current = targetTime;
    isPlayingRef.current = isPlaying;
  }, [targetTime, isPlaying]);

  const dims = PROJECT_ASPECTS[aspect];
  const aspectCss = `${dims.width} / ${dims.height}`;

  useEffect(() => {
    const video = videoRef.current;
    const justStartedPlaying = isPlaying && !prevIsPlayingRef.current;
    const clipChanged = clipId !== prevClipIdRef.current;
    prevIsPlayingRef.current = isPlaying;
    prevClipIdRef.current = clipId;

    if (!video || clipKind !== 'video') return;
    if (Math.abs(video.playbackRate - clipSpeed) > 0.01) {
      video.playbackRate = clipSpeed;
    }

    if (!isPlaying) {
      if (!video.paused) video.pause();
      if (video.readyState >= 1 && !video.seeking) {
        const clamped = clampVideoTime(video, targetTime);
        if (Math.abs(video.currentTime - clamped) > 0.04) {
          try {
            video.currentTime = clamped;
          } catch {
            // ignore before metadata
          }
        }
      }
      return;
    }

    if (video.readyState >= 1) {
      const clamped = clampVideoTime(video, targetTime);
      const drift = Math.abs(video.currentTime - clamped);
      const shouldSeek =
        !video.seeking && (justStartedPlaying || clipChanged ? drift > 0.08 : drift > 0.6);

      if (shouldSeek) {
        try {
          video.currentTime = clamped;
        } catch {
          // ignore
        }
      }

      if (video.paused) {
        video.play().catch(() => {});
      }
    }
  }, [clipId, clipKind, clipTrimStart, clipSpeed, targetTime, isPlaying]);

  // Keep incoming transition video synced if present
  const incClipId = incomingClip?.clip.id ?? null;
  const incClipKind = incomingClip?.clip.kind ?? null;
  const incSpeed = incomingClip?.clip.speed || 1;
  const incTarget = incomingClip
    ? (incomingClip.clip.trimStart || 0) + incomingClip.offset * incSpeed
    : 0;

  useEffect(() => {
    const v = incomingVideoRef.current;
    if (!v || incClipKind !== 'video') return;
    if (Math.abs(v.playbackRate - incSpeed) > 0.01) v.playbackRate = incSpeed;
    if (!isPlaying) {
      if (!v.paused) v.pause();
      if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - incTarget) > 0.05) {
        try {
          v.currentTime = clampVideoTime(v, incTarget);
        } catch {
          // ignore
        }
      }
    } else if (v.readyState >= 1) {
      if (v.paused) v.play().catch(() => {});
    }
  }, [incClipId, incClipKind, incSpeed, incTarget, isPlaying]);

  useEffect(() => {
    if (!activeClip) onSourceReady(null);
  }, [activeClip, onSourceReady]);

  const activeEffects =
    activeClip && !bypassGrade
      ? (activeClip.effects || []).filter((fx) => fx.enabled)
      : [];
  const svgFilterId = 'atelier-active-fx-filter';
  const useSvgShader =
    Boolean(activeClip && !bypassGrade) &&
    (hasActiveSvgShaderEffects(activeEffects) ||
      hasAdvancedRetouchShader(activeClip?.adjust));
  const filterCss =
    activeClip && !bypassGrade
      ? `${buildCssFilter(activeClip.adjust)}${useSvgShader ? ` url(#${svgFilterId})` : ''}`
      : 'none';
  const grainSeed = Math.floor(currentTime * 18) % 97;

  let mediaScale = 1;
  let fadeOpacity = 1;
  if (activeClip) {
    const progress =
      activeClip.duration > 0 ? Math.min(1, Math.max(0, clipOffset / activeClip.duration)) : 0;
    if (activeClip.kind === 'image') {
      if (activeClip.motion === 'zoom-in') mediaScale = 1 + 0.12 * progress;
      else if (activeClip.motion === 'zoom-out') mediaScale = 1.12 - 0.12 * progress;
    }
    const fadeDur = Math.min(0.6, activeClip.duration / 3);
    if (activeClip.fadeIn && clipOffset < fadeDur) {
      fadeOpacity = Math.max(0.05, clipOffset / fadeDur);
    } else if (activeClip.fadeOut && activeClip.duration - clipOffset < fadeDur) {
      fadeOpacity = Math.max(0.05, (activeClip.duration - clipOffset) / fadeDur);
    }
  }

  const transStyles = incomingClip
    ? computeTransitionStyles(incomingClip.transition, incomingClip.progress)
    : null;

  const isLeica = activeClip?.watermarkStyle === 'leica-bar';
  const wmText =
    activeClip?.customWatermark?.trim() ||
    activeClip?.meta?.watermarkSummary ||
    activeClip?.name ||
    '';

  const startCanvasSubtitleDrag = (e: React.PointerEvent, cue: SubtitleCue) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectSubtitle(cue.id);
    setDraggingSubId(cue.id);

    const area = contentAreaRef.current;
    if (!area) return;

    const updateFromClientY = (clientY: number) => {
      const rect = area.getBoundingClientRect();
      if (rect.height <= 0) return;
      const rawPct = ((clientY - rect.top) / rect.height) * 100;
      // Gentle snap to classic 50% (center) and 88% (subtitle baseline)
      let pct = Math.max(8, Math.min(92, rawPct));
      if (Math.abs(pct - 50) < 2) pct = 50;
      else if (Math.abs(pct - 88) < 2) pct = 88;
      onMoveSubtitleY(cue.id, Math.round(pct));
    };

    const onMove = (ev: PointerEvent) => updateFromClientY(ev.clientY);
    const onUp = () => {
      setDraggingSubId(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const frameScale =
    viewerZoom === '75' ? 0.75 : viewerZoom === '100' ? 1 : viewerZoom === '135' ? 1.35 : 1;

  const mediaTransformCss = buildClipTransformCss(activeClip?.transform, mediaScale);
  const retouchVignette = !bypassGrade ? (activeClip?.adjust.vignette ?? 0) : 0;

  return (
    <section className="preview-stage">
      <EffectSvgFilter
        filterId={svgFilterId}
        adjust={bypassGrade ? undefined : activeClip?.adjust}
        effects={activeEffects}
      />

      {/* CapCut / Pr Viewer Header Bar */}
      <div className="viewer-topbar">
        <div className="viewer-meta-left">
          <span className="viewer-badge">播放器</span>
          {activeClip ? (
            <>
              <span className="viewer-clip-name">{activeClip.name}</span>
              <span className="viewer-clip-spec">
                {activeClip.meta?.watermarkSummary || ''}
              </span>
            </>
          ) : (
            <span className="viewer-clip-spec">无活动片段</span>
          )}
        </div>

        <div className="viewer-tools-right">
          <div className="flat-seg-group" title="画布缩放比例">
            {(
              [
                ['fit', '适应'],
                ['75', '75%'],
                ['100', '100%'],
                ['135', '135%'],
              ] as const
            ).map(([zId, label]) => (
              <button
                key={zId}
                className={`flat-seg-btn ${viewerZoom === zId ? 'active' : ''}`}
                onClick={() => setViewerZoom(zId)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flat-seg-group">
            {(
              [
                ['none', '无格'],
                ['thirds', '三分'],
                ['center', '十字'],
              ] as const
            ).map(([gId, label]) => (
              <button
                key={gId}
                className={`flat-seg-btn ${guide === gId ? 'active' : ''}`}
                onClick={() => onSetGuide(gId)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            className={`flat-tool-btn ${bypassGrade ? 'active' : ''}`}
            disabled={!activeClip}
            onPointerDown={() => setBypassGrade(true)}
            onPointerUp={() => setBypassGrade(false)}
            onPointerLeave={() => setBypassGrade(false)}
            title="按住临时对比原片"
          >
            对比原片
          </button>
        </div>
      </div>

      {/* Calibrated Darkroom Viewport */}
      <div className="preview-viewport">
        {!activeClip ? (
          <div className="empty-viewer" onClick={onRequestImport}>
            <div className="reticle-cross" />
            <div className="empty-viewer-text">
              拖入照片 / 视频到此开始剪辑，或按 <kbd>Ctrl+O</kbd> 导入媒体
            </div>
          </div>
        ) : (
          <div
            className={`monitor-frame ${isLeica ? 'with-leica' : ''}`}
            style={{
              aspectRatio: aspectCss,
              transform: viewerZoom === 'fit' ? undefined : `scale(${frameScale})`,
            }}
          >
            <div
              className="monitor-content-area"
              ref={contentAreaRef}
              style={{ opacity: fadeOpacity }}
            >
              {/* Primary Clip Layer */}
              {!hideVideo && (
                <div
                  className="monitor-layer"
                  style={transStyles?.outgoingStyle}
                >
                  {activeClip.kind === 'image' ? (
                    <img
                      ref={imgRef}
                      key={activeClip.id}
                      src={activeClip.url}
                      alt={activeClip.name}
                      crossOrigin="anonymous"
                      className="monitor-media"
                      style={{
                        objectFit: activeClip.fitMode,
                        filter: filterCss,
                        transform: mediaTransformCss,
                      }}
                      onLoad={(e) => onSourceReady(e.currentTarget)}
                    />
                  ) : (
                    <video
                      ref={videoRef}
                      key={activeClip.id}
                      src={activeClip.url}
                      preload="auto"
                      crossOrigin="anonymous"
                      muted={isMuted}
                      playsInline
                      className="monitor-media"
                      style={{
                        objectFit: activeClip.fitMode,
                        filter: filterCss,
                        transform: mediaTransformCss,
                      }}
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        v.playbackRate = clipSpeed;
                        const clamped = clampVideoTime(v, targetTimeRef.current);
                        if (Math.abs(v.currentTime - clamped) > 0.04) {
                          try {
                            v.currentTime = clamped;
                          } catch {
                            // ignore
                          }
                        }
                        onSourceReady(v);
                      }}
                      onCanPlay={(e) => {
                        const v = e.currentTarget;
                        if (isPlayingRef.current && v.paused) {
                          v.play().catch(() => {});
                        }
                      }}
                      onLoadedData={(e) => onSourceReady(e.currentTarget)}
                    />
                  )}
                </div>
              )}

              {/* Incoming Transition Clip Layer (Real-time CapCut/Pr transition preview!) */}
              {!hideVideo && incomingClip && transStyles && (
                <div
                  className="monitor-layer incoming"
                  style={transStyles.incomingStyle}
                >
                  {incomingClip.clip.kind === 'image' ? (
                    <img
                      key={incomingClip.clip.id}
                      src={incomingClip.clip.url}
                      alt={incomingClip.clip.name}
                      crossOrigin="anonymous"
                      className="monitor-media"
                      style={{
                        objectFit: incomingClip.clip.fitMode,
                        filter: bypassGrade
                          ? 'none'
                          : buildCssFilter(incomingClip.clip.adjust),
                      }}
                    />
                  ) : (
                    <video
                      ref={incomingVideoRef}
                      key={incomingClip.clip.id}
                      src={incomingClip.clip.url}
                      preload="auto"
                      crossOrigin="anonymous"
                      muted
                      playsInline
                      className="monitor-media"
                      style={{
                        objectFit: incomingClip.clip.fitMode,
                        filter: bypassGrade
                          ? 'none'
                          : buildCssFilter(incomingClip.clip.adjust),
                      }}
                    />
                  )}
                </div>
              )}

              {/* Transition Flash Overlay (e.g. Fade White) */}
              {transStyles?.flashOverlay && (
                <div className="monitor-fx-layer" style={transStyles.flashOverlay} />
              )}

              {/* Retouch Vignette Overlay (Darkroom Panel) */}
              {!hideVideo && Math.abs(retouchVignette) >= 2 && (
                <div
                  className="monitor-fx-layer"
                  style={{
                    background:
                      retouchVignette > 0
                        ? `radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,${(
                            (retouchVignette / 100) *
                            0.85
                          ).toFixed(2)}) 100%)`
                        : `radial-gradient(ellipse at center, transparent 45%, rgba(255,255,255,${(
                            (-retouchVignette / 50) *
                            0.35
                          ).toFixed(2)}) 100%)`,
                  }}
                />
              )}

              {/* Stackable AE Optical Overlay Layers */}
              {!hideVideo &&
                activeEffects.map((fx) => {
                  if (fx.type === 'vignette') {
                    const amt = Math.max(0, Math.min(1, (fx.params.amount ?? 50) / 100));
                    const innerStop = Math.round(
                      32 + (1 - (fx.params.midpoint ?? 52) / 100) * 26
                    );
                    return (
                      <div
                        key={fx.id}
                        className="monitor-fx-layer"
                        style={{
                          background: `radial-gradient(ellipse at center, transparent ${innerStop}%, rgba(0,0,0,${(
                            amt * 0.88
                          ).toFixed(2)}) 100%)`,
                        }}
                      />
                    );
                  }
                  if (fx.type === 'light-leak') {
                    const op = Math.max(0.08, Math.min(0.85, (fx.params.intensity ?? 42) / 100));
                    const pos = fx.params.position ?? 0;
                    const grad =
                      pos === 1
                        ? `linear-gradient(270deg, rgba(255,112,48,${op.toFixed(2)}) 0%, rgba(255,180,75,${(
                            op * 0.45
                          ).toFixed(2)}) 22%, transparent 52%)`
                        : pos === 2
                        ? `linear-gradient(90deg, rgba(255,105,40,${op.toFixed(2)}) 0%, transparent 32%, transparent 68%, rgba(255,155,60,${(
                            op * 0.85
                          ).toFixed(2)}) 100%)`
                        : `linear-gradient(90deg, rgba(255,112,48,${op.toFixed(2)}) 0%, rgba(255,180,75,${(
                            op * 0.45
                          ).toFixed(2)}) 22%, transparent 52%)`;
                    return (
                      <div
                        key={fx.id}
                        className="monitor-fx-layer"
                        style={{ background: grad, mixBlendMode: 'screen' }}
                      />
                    );
                  }
                  if (fx.type === 'film-border') {
                    const pct = Math.max(2, Math.min(12, fx.params.thickness ?? 5));
                    const tone = fx.params.tone ?? 0;
                    const col = tone === 1 ? '#ece4d4' : tone === 2 ? '#0c0c0e' : '#f4f4f2';
                    return (
                      <div
                        key={fx.id}
                        className="monitor-fx-layer"
                        style={{
                          boxShadow: `inset 0 0 0 ${pct}vmin ${col}`,
                          border: `${Math.round(pct * 2.2)}px solid ${col}`,
                        }}
                      />
                    );
                  }
                  if (fx.type === 'grain') {
                    const amt = Math.max(0, Math.min(1, (fx.params.amount ?? 26) / 100));
                    const size = Math.max(1, Math.min(3, fx.params.size ?? 1.4));
                    const baseFreq = (0.95 / size).toFixed(3);
                    const gId = `atelier-grain-${fx.id}`;
                    return (
                      <svg
                        key={fx.id}
                        className="monitor-fx-layer"
                        style={{ opacity: amt * 0.48, mixBlendMode: 'overlay' }}
                        preserveAspectRatio="none"
                      >
                        <filter id={gId}>
                          <feTurbulence
                            type="fractalNoise"
                            baseFrequency={baseFreq}
                            numOctaves={2}
                            seed={grainSeed}
                          />
                          <feColorMatrix type="saturate" values="0" />
                        </filter>
                        <rect width="100%" height="100%" filter={`url(#${gId})`} />
                      </svg>
                    );
                  }
                  if (fx.type === 'letterbox') {
                    const frac = computeLetterboxFraction(
                      dims.width,
                      dims.height,
                      fx.params.aspect || 239
                    );
                    if (frac <= 0.002) return null;
                    const pct = `${(frac * 100).toFixed(2)}%`;
                    const op = Math.max(0.1, Math.min(1, (fx.params.opacity ?? 100) / 100));
                    return (
                      <React.Fragment key={fx.id}>
                        <div
                          className="monitor-letterbox top"
                          style={{ height: pct, background: `rgba(0,0,0,${op})` }}
                        />
                        <div
                          className="monitor-letterbox bottom"
                          style={{ height: pct, background: `rgba(0,0,0,${op})` }}
                        />
                      </React.Fragment>
                    );
                  }
                  return null;
                })}

              {activeClip.watermarkStyle === 'cinema-badge' && (
                <div className="wm-cinema-badge">{wmText}</div>
              )}

              {activeClip.textOverlay.trim() && (
                <div
                  className={`monitor-text pos-${activeClip.textPosition}`}
                  style={{ fontSize: `${Math.max(14, activeClip.textSize * 0.45)}px` }}
                >
                  {activeClip.textOverlay}
                </div>
              )}

              {/* T1 Subtitle Track Overlays — Directly Draggable on Canvas! */}
              {!hideSubtitles &&
                activeSubtitles.map((sub) => {
                  const isSel = sub.id === selectedSubtitleId;
                  const isDragging = sub.id === draggingSubId;
                  return (
                    <div
                      key={sub.id}
                      className={`monitor-subtitle style-${sub.style} ${
                        isSel ? 'selected' : ''
                      } ${isDragging ? 'dragging' : ''}`}
                      style={{
                        top: `${sub.yPercent}%`,
                        fontSize: `${Math.max(12, Math.round(sub.fontSize * 0.42))}px`,
                        color: sub.style === 'cinema-gold' ? '#facc15' : sub.color,
                      }}
                      onPointerDown={(e) => startCanvasSubtitleDrag(e, sub)}
                      title="在画布上直接上下拖动调整字幕位置"
                    >
                      {sub.text}
                    </div>
                  );
                })}

              {/* Center Snap Reference Guide while dragging subtitle */}
              {draggingSubId && <div className="canvas-center-guide" />}

              {guide === 'thirds' && <div className="monitor-thirds" />}
              {guide === 'center' && (
                <svg className="monitor-guide-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.28)" strokeWidth="0.28" />
                  <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.28)" strokeWidth="0.28" />
                </svg>
              )}
            </div>

            {isLeica && (
              <div className="wm-leica-bar">
                <span className="wm-leica-dot" />
                <span className="wm-leica-text">{wmText}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CapCut / Premiere Pro Precision Transport Bar */}
      <div className="transport-bar">
        <div className="transport-left">
          <span className="tc-cur">00:{formatTime(currentTime)}</span>
          <span className="tc-sep">/</span>
          <span className="tc-tot">00:{formatTime(totalDuration)}</span>
          {playbackSpeedLabel && (
            <span className="tc-speed-badge">{playbackSpeedLabel}</span>
          )}
        </div>

        <div className="transport-center">
          <button
            className="tr-btn"
            onClick={onSeekStart}
            disabled={totalDuration === 0}
            title="跳回开头 (Home)"
          >
            <SkipBack size={13} />
          </button>
          <button
            className="tr-btn"
            onClick={() => onStepFrame(-1)}
            disabled={totalDuration === 0}
            title="后退一帧 (←)"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            className="tr-btn play"
            onClick={onTogglePlay}
            disabled={totalDuration === 0}
            title="播放 / 暂停 (Space)"
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            className="tr-btn"
            onClick={() => onStepFrame(1)}
            disabled={totalDuration === 0}
            title="前进一帧 (→)"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="transport-right">
          <button
            className={`tr-btn ${isMuted ? 'muted' : ''}`}
            onClick={onToggleMute}
            title={isMuted ? '取消静音' : '静音'}
          >
            {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <span className="aspect-readout">
            {aspect} · {dims.width}×{dims.height}
          </span>
        </div>
      </div>
    </section>
  );
};
